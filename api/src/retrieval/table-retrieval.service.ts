import { Injectable } from '@nestjs/common';
import { RetrievalRepository } from './retrieval.repository.js';
import type {
  CatalogTable,
  FolderScope,
  TableSelection,
} from './retrieval.types.js';
import type { TableQuery } from './table.schema.js';
import { TableQueryProcessor } from './table-query.js';

@Injectable()
export class TableRetrievalService {
  constructor(private readonly repository: RetrievalRepository) {}

  /**
   * Hide storage identifiers and retain every source page of a merged table.
   * @param table Catalog entry in the active version.
   * @param detailed Include headers when planning a structured query.
   */
  private describe(table: CatalogTable, detailed = true) {
    const { fileId, fileName, tableNumber, metadata } = table;
    const { pageNumber, sheetName, columns, rowCount, sources } = metadata;
    const pages =
      sources?.map((source) => source.pageNumber) ??
      (pageNumber ? [pageNumber] : []);

    return {
      fileId,
      fileName,
      tableNumber,
      pageNumber,
      sheetName,
      pages,
      rowCount,
      ...(detailed && { columns }),
    };
  }

  /**
   * Count the full catalog before paging so search limits never affect totals.
   * @param scope Verified owner and folder.
   * @param input Optional page and table restrictions.
   * @param mode Level of detail needed for discovery or display.
   */
  async catalog(
    scope: FolderScope,
    input: TableSelection,
    mode: 'list' | 'describe' | 'rows',
  ) {
    const catalog = await this.repository.catalog(scope, input.fileId);

    if (!catalog) return { results: [], error: 'File unavailable.' };

    const { tables, fileName, fileId } = catalog;
    const matches = tables.filter((table) => {
      const { tableNumber, pages } = this.describe(table, false);

      return (
        (!input.tableNumber || tableNumber === input.tableNumber) &&
        (!input.pageNumber || pages.includes(input.pageNumber))
      );
    });

    const offset = input.offset ?? 0;
    const limit = mode === 'rows' ? 4 : 50;
    const selected = matches.slice(offset, offset + limit);

    const results = await Promise.all(
      selected.map(async (table) => {
        const info = {
          ...this.describe(table, mode !== 'list'),
          tableCount: tables.length,
          matchingTables: matches.length,
        };

        if (mode !== 'rows') return info;

        const offset = (input.startRow ?? 1) - 1;
        const page = await this.execute(table, {
          fileId: input.fileId,
          tableNumber: table.tableNumber,
          operation: 'rows',
          limit: 100,
          offset,
        });

        return { ...info, ...page };
      }),
    );

    return {
      fileId,
      fileName,
      tableCount: tables.length,
      matchingTables: matches.length,
      results,
      nextOffset: offset + limit < matches.length ? offset + limit : null,
    };
  }

  /**
   * Resolve the model's table number inside the authorized version before
   * running the operation across all matching rows.
   * @param scope Verified owner and folder.
   * @param input Structured operation using exact catalog headers.
   */
  async query(scope: FolderScope, input: TableQuery) {
    const catalog = await this.repository.catalog(scope, input.fileId);
    const table = catalog?.tables.find(
      (item) => item.tableNumber === input.tableNumber,
    );

    if (!catalog || !table) {
      return {
        results: [],
        error: 'Table unavailable. Check describe_tables.',
      };
    }

    const page = await this.execute(table, input);

    if (!page) {
      return {
        results: [],
        error: 'Check column names, grouping and numeric filters.',
      };
    }

    const { fileId: _fileId, ...query } = input;

    return {
      fileId: table.fileId,
      fileName: table.fileName,
      tableCount: catalog.tables.length,
      results: [{ ...this.describe(table), query, ...page }],
    };
  }

  /**
   * Fetch one extra record to detect incomplete pages. Keep counts for
   * numeric aggregates so skipped cells are visible to the answer verifier.
   * @param table Scoped catalog entry.
   * @param input Validated filters and operation.
   */
  private async execute(table: CatalogTable, input: TableQuery) {
    const processor = new TableQueryProcessor(input);

    if (!processor.valid(table.metadata.columns ?? [])) return null;

    const batchSize = 500;
    let after = 0;

    // A version's rows are immutable. Keyset pagination keeps memory bounded
    // for totals while still covering every matching row.
    while (after < (table.metadata.rowCount ?? 0)) {
      const batch = await this.repository.rows(table.id, after, batchSize);

      if (!batch.length) return null;
      if (processor.consume(batch)) break;

      after = batch[batch.length - 1].rowNumber;
    }

    const records = processor.results();
    const limit = input.limit ?? 50;
    const offset = input.offset ?? 0;

    const rows = records.slice(0, limit).map((record) => {
      if (!('rowNumber' in record)) {
        return { ...record, skipped: record.matched - record.used };
      }

      const source = table.metadata.sources?.find(
        ({ rowOffset, rowCount }) =>
          record.rowNumber > rowOffset &&
          record.rowNumber <= rowOffset + rowCount,
      );

      return {
        ...record,
        pageNumber: source?.pageNumber ?? table.metadata.pageNumber,
      };
    });

    return {
      rows,
      nextRowOffset: records.length > limit ? offset + limit : null,
    };
  }
}
