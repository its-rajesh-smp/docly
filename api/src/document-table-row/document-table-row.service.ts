import { Injectable } from '@nestjs/common';
import type { ExtractedTable } from '../extraction/extraction.types.js';
import type { Prisma } from '../generated/prisma/client.js';
import { DocumentTableRowRepository } from './document-table-row.repository.js';

const BATCH_SIZE = 500;

@Injectable()
export class DocumentTableRowService {
  constructor(private readonly repository: DocumentTableRowRepository) {}

  /**
   * Maps the full normalized grid to JSONB in batches. One-based numbering
   * continues across merged pages and batches, then restarts for each table.
   * @param embeddingId Parent TABLE embedding for this logical grid.
   * @param table Unique column labels and all data rows, excluding headers.
   * @param tx Shared transaction so incomplete tables cannot become active.
   * @throws If any batch cannot be stored.
   */
  async storeRows(
    embeddingId: string,
    table: Pick<ExtractedTable, 'columns' | 'rows'>,
    tx: Prisma.TransactionClient,
  ) {
    const { columns, rows } = table;

    for (let start = 0; start < rows.length; start += BATCH_SIZE) {
      const batch = rows.slice(start, start + BATCH_SIZE).map((row, index) => {
        // Preserve identifiers and decimal precision. Only absent cells become null.
        const data = Object.fromEntries(
          columns.map((column, i) => [column, row[i] ?? null]),
        );

        return { embeddingId, rowNumber: start + index + 1, data };
      });

      await this.repository.insertBatch(batch, tx);
    }
  }
}
