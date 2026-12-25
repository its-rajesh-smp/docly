import type { ParsedPage } from '@llamaindex/liteparse';
import type { ExtractedContent, ExtractedTable } from '../extraction.types.js';
import { appendFragment } from '../utils/append-fragment.js';
import { boundaryDecoration } from '../utils/boundary-decoration.js';
import { continuesTable } from '../utils/continues-table.js';

/**
 * Combines a PDF table split across consecutive pages into one table on its first page.
 *
 * Only the last table on one page and the first table on the next can join.
 * A new section or intervening prose breaks the chain. When the boundary is
 * clear, `continuesTable` checks column alignment, headings and continuation cues.
 *
 * The first table keeps the combined rows and records each page's row range
 * in `sources`. Later pages keep a `table_continuation` block in reading order
 * so a report can point back to the table without printing its rows twice.
 *
 * @param contents Normalized pages to update in place, in document order.
 * @param pages Original LiteParse pages in the same order, used for coordinates and captions.
 * @example
 * If page 5 has three rows and page 6 continues with eight more, page 5
 * ends up with eleven rows. Page 6 points back to the table on page 5.
 */
export function mergePdfTables(
  contents: ExtractedContent[],
  pages: ParsedPage[],
) {
  // Keep the original table across page breaks, even when it spans three or more pages.
  let open:
    | { table: ExtractedTable; sourcePage: number; sourceTableIndex: number }
    | undefined;

  for (const [index, content] of contents.entries()) {
    const { tables, blocks } = content;
    const page = pages[index];
    const firstTableBlock = blocks.findIndex((block) => block.type === 'table');
    const previous = pages[index - 1];

    if (firstTableBlock < 0) {
      open = undefined;
      continue;
    }

    if (
      open &&
      previous.pageNum + 1 === page.pageNum &&
      blocks.slice(0, firstTableBlock).every(boundaryDecoration)
    ) {
      const { table, sourcePage, sourceTableIndex } = open;
      const fragment = tables[0];

      // LiteParse can classify the same heading as a header on one page and data on the next.
      const labels = fragment.headerRows ? fragment.columns : fragment.rows[0];
      const hasRepeatedHeader =
        table.headerRows > 0 &&
        table.columns.every(
          (name, i) => name.toLowerCase() === labels?.[i]?.trim().toLowerCase(),
        );

      if (continuesTable(previous, page, table, fragment, hasRepeatedHeader)) {
        // Normalization already removed any header that LiteParse recognized.
        const rowsToSkip = hasRepeatedHeader && !fragment.headerRows ? 1 : 0;

        appendFragment(table, fragment, sourcePage, page.pageNum, rowsToSkip);

        tables.shift();
        blocks[firstTableBlock] = {
          type: 'table_continuation',
          sourcePage,
          sourceTableIndex,
          bounds: fragment.bounds,
        };

        // Local references after the removed fragment must still point at their own grids.
        for (const block of blocks) {
          if (block.type === 'table') {
            block.tableIndex--;
          }
        }
      }
    }

    const lastTableBlock = blocks.findLastIndex(
      (block) => block.type === 'table' || block.type === 'table_continuation',
    );

    // A continuation-only page keeps the original table open unless prose follows it.
    if (!blocks.slice(lastTableBlock + 1).every(boundaryDecoration)) {
      open = undefined;
    } else if (tables.length) {
      open = {
        table: tables[tables.length - 1],
        sourcePage: page.pageNum,
        sourceTableIndex: tables.length - 1,
      };
    }
  }
}
