import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { FolderScope } from './rag.types.js';
import type { TableQuery } from './table.schema.js';

const operators = {
  gt: Prisma.sql`>`,
  lt: Prisma.sql`<`,
  gte: Prisma.sql`>=`,
  lte: Prisma.sql`<=`,
};

@Injectable()
export class TableRepository {
  constructor(private readonly db: PrismaService) {}

  /**
   * Loads table metadata in source order without transferring vectors or row contents.
   * @param scope Verified thread owner and folder.
   * @param fileId File whose active tables are requested.
   */
  catalog(scope: FolderScope, fileId: string) {
    return this.db.fileVersion.findFirst({
      where: { ...scope, fileId, isActive: true, uploadedAt: { not: null } },
      select: {
        file: { select: { name: true } },
        embeddings: {
          where: { chunkType: 'TABLE' },
          orderBy: { chunkIndex: 'asc' },
          select: {
            id: true,
            metadata: true,
            _count: { select: { tableRows: true } },
          },
        },
      },
    });
  }

  /**
   * Reads a page of original rows from one or more verified tables.
   * @param ids Embedding IDs from the active file catalog.
   * @param offset Number of rows to skip.
   * @param take Number of rows including a lookahead for pagination.
   */
  rows(ids: string[], offset: number, take: number) {
    return this.db.documentTableRow.findMany({
      where: {
        embeddingId: { in: ids },
        embedding: {
          fileVersion: { isActive: true, uploadedAt: { not: null } },
        },
      },
      orderBy: [{ embedding: { chunkIndex: 'asc' } }, { rowNumber: 'asc' }],
      select: { embeddingId: true, rowNumber: true, data: true },
      skip: offset,
      take,
    });
  }

  /**
   * Converts plain numbers and currency values to decimals, leaving other cells null.
   * @param column Validated header bound as a SQL parameter.
   */
  private numeric(column: string) {
    const value = Prisma.sql`trim(r.data->>${column}::text)`;

    return Prisma.sql`CASE WHEN ${value} ~ '^[+-]?[$£€₹]?([0-9]+|[0-9]{1,3}(,[0-9]{3})+)([.][0-9]+)?$'
      THEN translate(${value}, ',$£€₹', '')::numeric END`;
  }

  /**
   * Filters and aggregates JSON cells across every chunk of one logical table.
   * @param ids Embedding IDs resolved from the verified file catalog.
   * @param query Column names, filters and operation validated by the service.
   */
  query(ids: string[], query: TableQuery) {
    const {
      operation,
      column,
      groupBy,
      filters = [],
      order,
      offset = 0,
      limit = 50,
    } = query;

    const conditions = [
      Prisma.sql`r.embedding_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb)::uuid)`,
      Prisma.sql`v.is_active AND v.uploaded_at IS NOT NULL`,
    ];

    for (const filter of filters) {
      const { column, operator, value } = filter;

      conditions.push(
        operator === 'eq'
          ? Prisma.sql`lower(trim(r.data->>${column}::text)) = lower(${value}::text)`
          : Prisma.sql`${this.numeric(column)} ${operators[operator]} ${value}::numeric`,
      );
    }

    const from = Prisma.sql`FROM document_table_rows r
      JOIN document_embeddings e ON e.id = r.embedding_id
      JOIN file_versions v ON v.id = e.file_version_id
      WHERE ${Prisma.join(conditions, ' AND ')}`;

    const value = column ? this.numeric(column) : Prisma.sql`NULL::numeric`;
    const direction = order === 'desc' ? Prisma.sql`DESC` : Prisma.sql`ASC`;

    // Fetch one extra result to detect another page without a separate count query.
    const page = Prisma.sql`LIMIT ${limit + 1} OFFSET ${offset}`;

    if (operation === 'rows') {
      const sort = order
        ? Prisma.sql`${value} ${direction} NULLS LAST,`
        : Prisma.empty;

      return this.db.$queryRaw<Record<string, unknown>[]>`
        SELECT r.row_number AS "rowNumber", r.data ${from}
        ORDER BY ${sort} r.row_number ${page}`;
    }

    const group = groupBy
      ? Prisma.sql`r.data->>${groupBy}::text`
      : Prisma.sql`NULL::text`;

    const aggregate = {
      count: Prisma.sql`count(*)`,
      sum: Prisma.sql`sum(${value})`,
      avg: Prisma.sql`avg(${value})`,
      min: Prisma.sql`min(${value})`,
      max: Prisma.sql`max(${value})`,
    }[operation];

    // Numeric aggregates ignore nulls. Report how many matched rows had no usable number.
    const skipped =
      operation === 'count'
        ? Prisma.sql`0`
        : Prisma.sql`(count(*) - count(${value}))::int`;

    return this.db.$queryRaw<Record<string, unknown>[]>`
      SELECT ${group} AS "group", ${aggregate}::text AS value,
             count(*)::int AS "matchedRows", ${skipped} AS "skippedRows"
      ${from}
      ${groupBy ? Prisma.sql`GROUP BY 1 ORDER BY ${aggregate} ${direction} NULLS LAST, 1` : Prisma.empty}
      ${page}`;
  }
}
