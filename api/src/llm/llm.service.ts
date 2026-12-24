import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  embed,
  embedMany,
  generateText,
  type LanguageModel,
  type UserContent,
} from 'ai';
import type { Env } from '../config/env.js';
import { documentBatches, type DocumentInput } from './utils/llm.util.js';

const CHAT_MODEL = 'gemini-3.5-flash-lite';
const EMBEDDING_MODEL = 'gemini-embedding-2';
const DIMENSIONS = 768;

@Injectable()
export class LlmService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  /**
   * Creates the Google provider on demand so startup can proceed without a key.
   * @throws ServiceUnavailableException if Gemini is not configured.
   */
  private googleProvider() {
    const apiKey = this.config.get('GEMINI_API_KEY', { infer: true });
    if (!apiKey)
      throw new ServiceUnavailableException('GEMINI_API_KEY is required');
    return createGoogleGenerativeAI({ apiKey });
  }

  /**
   * Returns the configured language model for chat responses.
   * @throws ServiceUnavailableException if Gemini is not configured.
   */
  chatModel(): LanguageModel {
    const google = this.googleProvider();
    return google(CHAT_MODEL);
  }

  /**
   * Generates a document summary without chat history or tools.
   * @param instructions System prompt defining what the summary should cover.
   * @param content Selected text, tables and images from the document.
   * @throws ServiceUnavailableException if the model fails or returns an empty summary.
   */
  async summarizeDocument(instructions: string, content: UserContent) {
    const model = this.chatModel();
    try {
      const { text } = await generateText({
        model,
        system: instructions,
        messages: [{ role: 'user', content }],
        abortSignal: AbortSignal.timeout(45000),
      });
      const summary = text.trim();
      if (!summary) throw new Error('Empty summary');
      return summary;
    } catch {
      throw new ServiceUnavailableException('Document summarization failed');
    }
  }

  /**
   * Embeds a question in the same vector space as the indexed documents.
   * @param query Standalone question for document retrieval.
   * @throws ServiceUnavailableException if the provider cannot return a valid vector.
   */
  async embedQuery(query: string): Promise<number[]> {
    const google = this.googleProvider();
    try {
      const { embedding } = await embed({
        model: google.embedding(EMBEDDING_MODEL),
        value: 'task: question answering | query: ' + query,
        dimensions: DIMENSIONS,
        abortSignal: AbortSignal.timeout(15000),
      });
      if (
        embedding.length !== DIMENSIONS ||
        !embedding.every(Number.isFinite)
      ) {
        throw new Error('Invalid query embedding');
      }
      return embedding;
    } catch {
      throw new ServiceUnavailableException('Unable to embed the question');
    }
  }

  /**
   * Embeds document text and images in order, sending large images individually.
   * @param inputs Text or base64-encoded images in document order.
   * @returns The stored model identifier and one vector per input.
   * @throws ServiceUnavailableException if Gemini is unavailable or returns invalid vectors.
   */
  async embedDocuments(inputs: DocumentInput[]) {
    const google = this.googleProvider();
    const model = google.embedding(EMBEDDING_MODEL);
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
    return { model: 'models/' + EMBEDDING_MODEL, vectors };
  }
}
