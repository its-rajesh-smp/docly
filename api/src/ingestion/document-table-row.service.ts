import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { DocumentTableRowRepository } from './document-table-row.repository.js';
import type { ExtractedTable } from './ingestion.types.js';

@Injectable()
export class DocumentTableRowService {
  constructor(private readonly repository: DocumentTableRowRepository) {}

  /**
   * Keep every row, including possible headers, with its original cell order.
   * @param pages Newly assigned page IDs and their extracted tables.
   * @param tx Transaction shared with page replacement.
   */
  async save(
    pages: { pageId: string; tables: ExtractedTable[] }[],
    tx: Prisma.TransactionClient,
  ) {
    const rows = pages.flatMap(({ pageId, tables }) =>
      tables.flatMap((table, tableIndex) =>
        table.rows.map((data, index) => ({
          pageId,
          tableIndex,
          rowNumber: index + 1,
          data,
        })),
      ),
    );

    await this.repository.insert(rows, tx);
  }
}
