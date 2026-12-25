import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class DocumentTableRowRepository {
  /**
   * Writes one batch through the transaction that created the parent embedding.
   * @param rows Numbered rows with column names as JSON keys.
   * @param tx File activation transaction shared with the embedding insert.
   * @throws If a row violates its parent reference or row number constraint.
   */
  async insertBatch(
    rows: Prisma.DocumentTableRowCreateManyInput[],
    tx: Prisma.TransactionClient,
  ) {
    await tx.documentTableRow.createMany({ data: rows });
  }
}
