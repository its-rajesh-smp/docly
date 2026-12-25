import type { TableQuery } from '../retrieval/table.schema.js';
import type { QueryRow } from '../retrieval/retrieval.types.js';
import { markdownRow } from './utils/agent.util.js';

export interface TableResult {
  fileId?: string;
  fileName?: string;
  tableCount?: number;
  nextOffset?: number | null;
  results: {
    fileId: string;
    tableNumber: number;
    columns?: string[];
    rowCount?: number;
    rows?: QueryRow[];
    query?: Omit<TableQuery, 'fileId'>;
    nextRowOffset?: number | null;
  }[];
}

/**
 * Render original rows and computed decimals directly. Passing them through a
 * second text generation step can silently change values or omit rows.
 * @param result Verified table selection or aggregate for one active file.
 */
export function tableAnswer(result: TableResult) {
  const { tableCount, fileName, fileId } = result;

  if (!fileId || tableCount === undefined) return null;

  const sections = [
    fileName +
      ' contains **' +
      tableCount +
      ' extracted ' +
      (tableCount === 1 ? 'table' : 'tables') +
      '**.',
  ];

  for (const table of result.results) {
    const { tableNumber, rowCount, rows, query, columns = [] } = table;

    sections.push('### Table ' + tableNumber + ' - ' + rowCount + ' rows');

    if (!rows) continue;

    const operation = query?.operation ?? 'rows';
    const count = operation === 'count';
    const headers =
      operation === 'rows'
        ? columns
        : [
            ...(query?.groupBy ? [query.groupBy] : []),
            operation + (count ? '' : ' ' + query?.column),
            ...(count ? [] : ['Numeric rows', 'Matched rows']),
          ];

    if (query?.filters?.length) {
      sections.push(
        'Filters: ' +
          query.filters
            .map((f) => [f.column, f.operator, f.value].join(' '))
            .join(', '),
      );
    }

    const lines = rows.map((row) => {
      if ('data' in row) {
        return markdownRow(columns.map((column) => row.data[column]));
      }

      return markdownRow([
        ...(query?.groupBy ? [row.label] : []),
        row.result ?? 'No numeric values',
        ...(count ? [] : [row.used, row.matched]),
      ]);
    });

    if (lines.length) {
      sections.push(
        [
          markdownRow(headers),
          markdownRow(headers.map(() => '---')),
          ...lines,
        ].join('\n'),
      );
    } else {
      sections.push('No matching rows.');
    }

    if (rows.some((row) => 'used' in row && row.used < row.matched)) {
      {
        sections.push('Some blank or non-numeric values were excluded.');
      }
    }

    if (table.nextRowOffset != null) {
      sections.push(
        'More results available at offset ' + table.nextRowOffset + '.',
      );
    }
  }

  if (!result.results.length && tableCount) {
    sections.push('No table matches that selection.');
  }

  if (result.nextOffset != null) {
    sections.push('More tables available at offset ' + result.nextOffset + '.');
  }

  return { answer: sections.join('\n\n'), sourceFileIds: [fileId] };
}
