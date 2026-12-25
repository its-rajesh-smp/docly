import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { DocumentTableRowService } from '../document-table-row/document-table-row.service.js';
import type { FileVersion, Prisma } from '../generated/prisma/client.js';
import type { EmbeddedPart } from '../rag/rag.types.js';
import { DocumentEmbeddingRepository } from './document-embedding.repository.js';

const BATCH_SIZE = 100;

@Injectable()
export class DocumentEmbeddingService {
  constructor(
    private readonly repository: DocumentEmbeddingRepository,
    private readonly tableRows: DocumentTableRowService,
  ) {}

  /**
   * Saves embeddings and their table rows in the same transaction as file activation.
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
      // Assign IDs before insertion so row ownership never depends on SQL result order.
      const batch = embeddings.slice(start, start + BATCH_SIZE).map((part) => ({
        ...part,
        id: uuidv4(),
      }));

      await this.repository.insertBatch(version, batch, tx);

      for (const { id, table } of batch) {
        if (table) {
          await this.tableRows.storeRows(id, table, tx);
        }
      }
    }
  }
}
