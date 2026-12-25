import { Injectable } from '@nestjs/common';
import type { FileVersion, Prisma } from '../generated/prisma/client.js';
import type { EmbeddedPart } from '../rag/rag.types.js';
import { DocumentEmbeddingRepository } from './document-embedding.repository.js';

const BATCH_SIZE = 100;

@Injectable()
export class DocumentEmbeddingService {
  constructor(private readonly repository: DocumentEmbeddingRepository) {}

  /**
   * Bounds the size of each insert while keeping every batch in the caller's transaction.
   * @param version File version and verified ownership identifiers.
   * @param embeddings Validated vectors in document order.
   * @param tx Activation transaction shared by all batches.
   * @throws If any batch fails, allowing the caller to roll back file activation.
   */
  async storeEmbeddings(
    version: Pick<FileVersion, 'id' | 'userId' | 'folderId'>,
    embeddings: EmbeddedPart[],
    tx: Prisma.TransactionClient,
  ) {
    for (let start = 0; start < embeddings.length; start += BATCH_SIZE) {
      const batch = embeddings.slice(start, start + BATCH_SIZE);

      await this.repository.insertBatch(version, batch, tx);
    }
  }
}
