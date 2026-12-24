import { Injectable } from '@nestjs/common';
import { LlmService } from '../llm/llm.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { ExtractionService } from './extraction.service.js';
import { RagRepository } from './rag.repository.js';
import type { IndexedChunk, VersionScope } from './rag.types.js';

@Injectable()
export class RagService {
  constructor(
    private readonly extraction: ExtractionService,
    private readonly llm: LlmService,
    private readonly repository: RagRepository,
  ) {}

  /**
   * Parses and embeds the document before the file completion transaction begins.
   * @param bytes Verified S3 object bytes.
   * @param contentType MIME type recorded for the upload.
   * @returns Ordered chunks with their embedding vectors.
   * @throws UnprocessableEntityException if the document cannot be parsed.
   * @throws ServiceUnavailableException if embedding fails.
   */
  async prepare(bytes: Buffer, contentType: string): Promise<IndexedChunk[]> {
    const chunks = await this.extraction.extract(bytes, contentType);
    const { model, vectors } = await this.llm.embedDocuments(
      chunks.map((chunk) => chunk.image ?? chunk.content),
    );

    return chunks.map(({ kind, content, metadata, rows }, index) => ({
      kind,
      content,
      metadata: { ...metadata, model },
      rows,
      embedding: vectors[index],
    }));
  }

  /**
   * Saves the index in the same transaction as file version activation.
   * @param scope Owner, folder and version of the confirmed upload.
   * @param chunks Ordered chunks with validated vectors.
   * @param tx File completion transaction.
   */
  store(
    scope: VersionScope,
    chunks: IndexedChunk[],
    tx: Prisma.TransactionClient,
  ) {
    return this.repository.store(scope, chunks, tx);
  }
}
