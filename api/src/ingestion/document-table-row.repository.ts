import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class DocumentTableRowRepository {
  /**
   * Insert rows after the new parent pages have been written.
   * @param rows Ordered source values and their page references.
   * @param tx Transaction shared with page replacement.
   */
  async insert(
    rows: Prisma.DocumentTableRowCreateManyInput[],
    tx: Prisma.TransactionClient,
  ) {
    if (!rows.length) return;

    await tx.documentTableRow.createMany({ data: rows });
  }
}
