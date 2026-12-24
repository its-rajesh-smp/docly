import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { embedMany } from 'ai';
import type { Env } from '../config/env.js';
import { documentBatches, type DocumentInput } from './utils/llm.util.js';

const MODEL = 'gemini-embedding-2';
const DIMENSIONS = 768;

@Injectable()
export class LlmService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  /**
   * Embeds document text and images in order, sending large images individually.
   * @param inputs Text or base64-encoded images in document order.
   * @returns The stored model identifier and one vector per input.
   * @throws ServiceUnavailableException if Gemini is unavailable or returns invalid vectors.
   */
  async embedDocuments(inputs: DocumentInput[]) {
    const apiKey = this.config.get('GEMINI_API_KEY', { infer: true });
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'GEMINI_API_KEY is required for ingestion',
      );
    }

    const google = createGoogleGenerativeAI({ apiKey });
    const model = google.embedding(MODEL);
    const vectors: number[][] = [];

    for (const { values, image } of documentBatches(inputs)) {
      try {
        const { embeddings } = await embedMany({
          model,
          values,
          dimensions: DIMENSIONS,
          abortSignal: AbortSignal.timeout(45000),
          providerOptions: image
            ? { google: { content: [[{ inlineData: image }]] } }
            : undefined,
        });
        if (
          embeddings.length !== values.length ||
          embeddings.some(
            (vector) =>
              vector.length !== DIMENSIONS || !vector.every(Number.isFinite),
          )
        ) {
          throw new Error('Invalid embedding batch');
        }
        vectors.push(...embeddings);
      } catch {
        throw new ServiceUnavailableException('Document embedding failed');
      }
    }
    return { model: 'models/' + MODEL, vectors };
  }
}
