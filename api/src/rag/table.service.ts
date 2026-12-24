import { Injectable } from '@nestjs/common';
import type { Chunk, FolderScope } from './rag.types.js';
import { TableRepository } from './table.repository.js';
import type { TableQuery, TableRequest } from './table.schema.js';

type Table = {
  tableNumber: number;
  pageNumber?: number;
  sheet?: string;
  columns: string[];
  rowCount: number;
  ids: string[];
};

@Injectable()
export class TableService {
  constructor(private readonly repository: TableRepository) {}

  /**
   * Merges storage chunks belonging to the same sheet or page-local table.
   * @param scope Verified thread owner and folder.
   * @param fileId File containing the tables.
   */
  private async catalog(scope: FolderScope, fileId: string) {
    const version = await this.repository.catalog(scope, fileId);

    if (!version) return null;

    const tables = new Map<string, Table>();

    for (const chunk of version.embeddings) {
      const {
        sheet,
        pageNumber,
        table,
        columns = [],
      } = chunk.metadata as Chunk['metadata'];

      // Table numbers can repeat on different pages or worksheets.
      const key = JSON.stringify([sheet, pageNumber, table]);

      const entry: Table = tables.get(key) ?? {
        tableNumber: tables.size + 1,
        sheet,
        pageNumber,
        columns,
        rowCount: 0,
        ids: [],
      };

      entry.ids.push(chunk.id);
      entry.rowCount += chunk._count.tableRows;

      tables.set(key, entry);
    }

    return { name: version.file.name, tables: [...tables.values()] };
  }

  /**
   * Lists logical tables with source locations and optional column details.
   * @param scope Verified thread owner and folder.
   * @param fileId File containing the tables.
   * @param describe Include column names and exact row counts.
   */
  async list(scope: FolderScope, fileId: string, describe: boolean) {
    const catalog = await this.catalog(scope, fileId);

    if (!catalog) return null;

    const tables = catalog.tables.map(
      ({ tableNumber, pageNumber, sheet, columns, rowCount }) => ({
        tableNumber,
        pageNumber,
        sheet,
        ...(describe ? { columns, rowCount } : {}),
      }),
    );

    return { fileId, name: catalog.name, tableCount: tables.length, tables };
  }

  /**
   * Returns a bounded page of original rows, or evaluates a structured table query.
   * @param scope Verified thread owner and folder.
   * @param request File, table selection and optional query operations.
   */
  async read(scope: FolderScope, request: TableRequest | TableQuery) {
    const { fileId, tableNumber, limit = 50, offset = 0 } = request;

    const catalog = await this.catalog(scope, fileId);

    if (!catalog) return null;

    const tables = catalog.tables.filter(
      (t) => !tableNumber || t.tableNumber === tableNumber,
    );

    if (!tables.length) {
      return { error: 'No matching table. Check list_tables.' };
    }

    const ids = tables.flatMap((t) => t.ids);
    let results: Record<string, unknown>[];

    if ('operation' in request) {
      const error = this.validate(request, tables[0].columns);

      if (error) return { error };

      results = await this.repository.query(ids, request);
    } else {
      // Map each chunk back to the table number the agent saw in the catalog.
      const numbers = new Map(
        tables.flatMap((t) => t.ids.map((id) => [id, t.tableNumber] as const)),
      );

      const rows = await this.repository.rows(ids, offset, limit + 1);

      results = rows.map(({ embeddingId, rowNumber, data }) => ({
        tableNumber: numbers.get(embeddingId),
        rowNumber,
        data,
      }));
    }

    // Both queries fetch one extra result to check whether another page exists.
    return {
      fileId,
      name: catalog.name,
      tableNumber,
      results: results.slice(0, limit),
      nextOffset: results.length > limit ? offset + limit : null,
    };
  }

  /**
   * Rejects unknown headers and ambiguous numeric requests before querying.
   * @param query Requested table operation.
   * @param columns Headers extracted from the selected table.
   */
  private validate(query: TableQuery, columns: string[]) {
    const { operation, column, groupBy, order, filters = [] } = query;

    const needsColumn = operation === 'rows' ? !!order : operation !== 'count';

    if (needsColumn && !column) return 'Specify a numeric column.';

    if (operation === 'rows' && groupBy) {
      return 'Grouping requires an aggregate operation.';
    }

    const keys = [column, groupBy, ...filters.map((filter) => filter.column)];

    if (keys.some((key) => key && !columns.includes(key))) {
      return 'Unknown column. Check describe_tables.';
    }

    if (
      filters.some(
        (f) =>
          f.operator !== 'eq' &&
          !/^[+-]?\d{1,50}(?:\.\d{1,30})?$/.test(f.value),
      )
    ) {
      return 'Numeric filters require plain decimals.';
    }
  }
}
