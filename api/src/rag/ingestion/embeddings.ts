import { geminiApiKey } from '../../config/env.js';
import type { DocumentPart } from '../rag.types.js';
import { ServiceUnavailableException } from '@nestjs/common';

export async function embed(
  parts: DocumentPart[],
  taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY' = 'RETRIEVAL_DOCUMENT',
) {
  const model = 'models/gemini-embedding-001';
  const key = geminiApiKey();
  if (!key) throw new ServiceUnavailableException('Gemini is not configured');
  const rows = [];
  for (let start = 0; start < parts.length; start += 32) {
    const batch = parts.slice(start, start + 32);
    const embeddings = await requestEmbeddings(batch, model, key, taskType);
    for (const [i, part] of batch.entries()) {
      const vector = embeddings[i]?.values;
      if (
        !Array.isArray(vector) ||
        vector.length !== 768 ||
        !vector.every(Number.isFinite)
      )
        throw new ServiceUnavailableException('Invalid embedding');
      rows.push({
        ...part,
        position: start + i,
        embedding: JSON.stringify(vector),
      });
    }
  }
  return rows;
}

/** Validate batch cardinality before assigning vectors to document positions. */
async function requestEmbeddings(
  batch: DocumentPart[],
  model: string,
  key: string,
  taskType: string,
) {
  const requests = batch.map(({ content }) => ({
    model,
    content: { parts: [{ text: content }] },
    taskType,
    outputDimensionality: 768,
  }));
  let response: Response;
  try {
    response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/' +
        model +
        ':batchEmbedContents',
      {
        method: 'POST',
        signal: AbortSignal.timeout(45000),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ requests }),
      },
    );
  } catch {
    throw new ServiceUnavailableException('Embedding request failed.');
  }
  if (!response.ok)
    throw new ServiceUnavailableException('Embedding request failed.');
  const { embeddings } = (await response.json()) as {
    embeddings?: { values: number[] }[];
  };
  if (embeddings?.length !== batch.length)
    throw new ServiceUnavailableException('Incomplete embedding batch');
  return embeddings;
}
