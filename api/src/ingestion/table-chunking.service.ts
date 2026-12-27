import { Injectable } from '@nestjs/common';
import type { ExtractedPage, ExtractedTable } from './ingestion.types.js';
import { MAX_TOKENS, TextChunkingService } from './text-chunking.service.js';

export interface TableChunk {
  pageNumber: number;
  content: string;
  tokenCount: number;
  metadata: {
    tableIndex: number;
    rowCount: number;
    columnCount: number;
    startRow: number;
    endRow: number;
    headerRow: number | null;
    partIndex?: number;
  };
}

@Injectable()
export class TableChunkingService {
  constructor(private readonly text: TextChunkingService) {}

  /**
   * Include every table row in the search index, even when Gemini was unavailable.
   * @param pages Extracted pages with their original rows and any generated summaries.
   * @returns Chunks in page, table and row order.
   */
  chunk(pages: ExtractedPage[]): TableChunk[] {
    return pages.flatMap((page) =>
      page.tables.flatMap((table, index) =>
        this.chunkTable(page.pageNumber, index, table),
      ),
    );
  }

  /**
   * Repeat the summary and headings for context, but never overlap data rows.
   * Row numbers match the one-based numbers in document_table_rows.
   * @param pageNumber Source PDF page.
   * @param tableIndex Zero-based table position on this page.
   * @param table Extracted table whose original cells stay unchanged.
   */
  private chunkTable(
    pageNumber: number,
    tableIndex: number,
    table: ExtractedTable,
  ) {
    const chunks: TableChunk[] = [];
    const { rows } = table;

    if (!rows.length) return chunks;

    const { prefix, headerRow } = this.context(table);
    const rowCount = rows.length;
    const columnCount = rows[0].length;
    let startRow = headerRow ? 2 : 1;
    let content = prefix;

    const append = (value: string, endRow: number, partIndex?: number) => {
      chunks.push({
        pageNumber,
        content: value,
        tokenCount: this.text.tokens(value),
        metadata: {
          tableIndex,
          rowCount,
          columnCount,
          headerRow,
          startRow,
          endRow,
          ...(partIndex === undefined ? {} : { partIndex }),
        },
      });
    };

    for (let number = startRow; number <= rowCount; number++) {
      const row = rows[number - 1].join(' | ');
      const next = content === prefix ? prefix + row : content + '\n' + row;

      if (this.text.tokens(next) <= MAX_TOKENS) {
        content = next;
        continue;
      }

      if (number > startRow) {
        append(content, number - 1);
        startRow = number;
      }

      content = prefix + row;

      if (this.text.tokens(content) > MAX_TOKENS) {
        this.splitRow(prefix, row).forEach((part, index) =>
          append(part, number, index),
        );
        content = prefix;
        startRow = number + 1;
      }
    }

    if (startRow <= rowCount) {
      append(content, rowCount);
    }

    return chunks;
  }

  /**
   * Use the first row as headings only when it was identified as a header.
   * Keep unusually wide headings in the data so their full text is still indexed.
   * @param table Original rows and optional suggestions aligned by column.
   */
  private context(table: ExtractedTable) {
    const original =
      table.hasHeader && table.rows.length > 1 ? table.rows[0] : null;
    const labels = table.rows[0].map((_, index) => {
      const label = original?.[index]?.trim();
      const suggestion = table.suggestedHeaders?.[index];

      if (label && suggestion && label !== suggestion) {
        return `${label} (${suggestion})`;
      }

      return suggestion || label || '';
    });

    const headings = labels.some(Boolean) ? labels.join(' | ') : '';
    const summary = table.summary?.trim() ?? '';
    const headerRow =
      original && headings && this.text.tokens(headings) <= 300 ? 1 : null;
    const prefix = [this.shorten(summary, 200), this.shorten(headings, 300)]
      .filter(Boolean)
      .map((line) => line + '\n')
      .join('');

    return { prefix, headerRow };
  }

  /**
   * Leave room for actual data if the repeated context is unusually long.
   * @param value Summary or headings to repeat.
   * @param budget Maximum tokens reserved for this part of the context.
   */
  private shorten(value: string, budget: number) {
    if (this.text.tokens(value) <= budget) return value;

    const characters = Array.from(value);
    const length = this.text.fittingLength(characters, 0, budget - 2);

    return characters.slice(0, length).join('') + '…';
  }

  /**
   * Split a row only when it cannot fit by itself. Every part keeps the same row number.
   * @param prefix Summary and headings included in each part.
   * @param row Full row text, including cell separators.
   */
  private splitRow(prefix: string, row: string) {
    const characters = Array.from(row);
    const budget = MAX_TOKENS - this.text.tokens(prefix) - 2;
    const parts: string[] = [];
    let offset = 0;

    while (offset < characters.length) {
      const length = this.text.fittingLength(characters, offset, budget);
      const segment = characters.slice(offset, offset + length);
      let end = length;

      if (offset + length < characters.length) {
        const space = segment.lastIndexOf(' ');

        if (space > length / 2) end = space + 1;
      }

      parts.push(prefix + segment.slice(0, end).join(''));
      offset += end;
    }

    return parts;
  }
}
