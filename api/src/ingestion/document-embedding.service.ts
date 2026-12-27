import { Injectable, Logger } from '@nestjs/common';
import { embedMany } from 'ai';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.js';
import { LlmService } from '../llm/llm.service.js';
import { DocumentEmbeddingRepository } from './document-embedding.repository.js';
import type { ImageChunk } from './image-chunking.service.js';
import type { TextChunk } from './text-chunking.service.js';

const DIMENSIONS = 768;
const BATCH_SIZE = 32;

@Injectable()
export class DocumentEmbeddingService {
  private readonly logger = new Logger(DocumentEmbeddingService.name);

  constructor(
    private readonly repository: DocumentEmbeddingRepository,
    private readonly llm: LlmService,
  ) {}

  /**
   * Assign a stable position within this file and save each text chunk.
   * @param fileId PDF that owns the source pages.
   * @param chunks Text in page order, with its source block numbers.
   * @param tx Transaction that saves the extracted pages.
   * @returns IDs and text for embedding once the transaction commits.
   */
  async saveText(
    fileId: string,
    chunks: TextChunk[],
    tx: Prisma.TransactionClient,
  ) {
    const records = chunks.map((chunk, chunkIndex) => ({
      ...chunk,
      id: randomUUID(),
      fileId,
      chunkIndex,
      chunkType: 'TEXT' as const,
    }));

    await this.repository.insert(records, tx);

    return records;
  }

  /**
   * Append image chunks after the file's text chunks so their indices stay unique.
   * @param fileId PDF that owns the images.
   * @param pageId First saved page ID for this extraction.
   * @param chunks Descriptions and transcripts ready for embedding.
   * @param startIndex Next free chunk index in this file.
   * @returns Saved records, or an empty list if the file was reprocessed.
   */
  async saveImages(
    fileId: string,
    pageId: string,
    chunks: ImageChunk[],
    startIndex: number,
  ) {
    if (!chunks.length) return [];

    const records = chunks.map((chunk, index) => ({
      ...chunk,
      id: randomUUID(),
      fileId,
      chunkIndex: startIndex + index,
      chunkType: 'IMAGE' as const,
    }));

    const saved = await this.repository.insertImages(pageId, records);

    return saved ? records : [];
  }

  /**
   * Embed batches sequentially. If Gemini fails, keep that batch's text for later.
   * @param chunks Saved chunk IDs and content in matching order.
   */
  async generate(chunks: { id: string; content: string }[]) {
    const model = this.llm.embeddingModel;

    if (!model) return;

    for (let start = 0; start < chunks.length; start += BATCH_SIZE) {
      const batch = chunks.slice(start, start + BATCH_SIZE);

      try {
        // Gemini Embedding 2 uses a document prefix for retrieval tasks.
        const values = batch.map(
          ({ content }) => `title: none | text: ${content}`,
        );
        const { embeddings } = await embedMany({
          model,
          values,
          dimensions: DIMENSIONS,
          maxParallelCalls: 1,
          maxRetries: 0,
          abortSignal: AbortSignal.timeout(30000),
        });

        const valid =
          embeddings.length === batch.length &&
          embeddings.every(
            (vector) =>
              vector.length === DIMENSIONS && vector.every(Number.isFinite),
          );

        if (!valid) {
          throw new Error('Unexpected embedding count or dimensions');
        }

        const rows = batch.map(({ id }, index) => ({
          id,
          vector: embeddings[index],
        }));

        await this.repository.saveVectors(model.modelId, rows);
      } catch (error) {
        // Provider errors can include the full document text.
        const reason = error instanceof Error ? error.name : 'Unknown error';

        this.logger.warn(
          `Embedding batch starting at ${batch[0].id} failed (${reason})`,
        );
      }
    }
  }
}
