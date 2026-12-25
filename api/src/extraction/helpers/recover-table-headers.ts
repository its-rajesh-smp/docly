import type { ParsedContent } from '../extraction.types.js';
import { columnNames } from '../utils/column-names.js';
import { tableContext } from '../utils/table-context.js';

/**
 * Keeps nearby prose for later retrieval even for fully named tables.
 * Replaces generated column names using text near each table.
 *
 * An ordered list must match the table width. A numbered description can
 * identify a single column. If neither supplies the first label, a mention
 * of departments and rows of names followed by numbers can suggest "Department".
 *
 * Only positions in `missingColumns` are candidates. The helper records the
 * recovered positions in `recoveredColumns` and leaves unresolved positions
 * in `missingColumns`. All indices are zero-based. Data rows stay intact.
 *
 * @param content Extracted page, sheet or document whose tables are updated in place.
 * @example
 * Given ["Name", "Column 2", "Column 3"] and the sentence "Column 2 is Salary.",
 * the result is ["Name", "Salary", "Column 3"]. Index 1 is recovered and
 * index 2 remains missing.
 */
export function recoverTableHeaders(content: ParsedContent) {
  const { blocks, tables } = content;

  for (const [index, block] of blocks.entries()) {
    if (block.type !== 'table') {
      continue;
    }

    const table = tables[block.tableIndex];
    const { columns, rows } = table;

    const nearby = tableContext(blocks, index);
    table.context = nearby;
    table.headingPath = block.headingPath;

    if (!table.missingColumns.length) {
      continue;
    }

    const missing = new Set(table.missingColumns);
    const labels = columns.map(() => '');

    // An ordered list gives labels by position, while a numbered description names one column.
    const orderedLabels =
      /\b(?:columns?|headers?)(?:\s+(?:are|include|from left to right))?\s*[:：]\s*([^\n]+)/i;
    const numberedLabel =
      /\bcolumn\s+(\d+)\s*(?:is\b|means\b|represents\b|:|=)\s*([^.;,\n]+)/gi;

    for (const text of nearby) {
      const list = text
        .match(orderedLabels)?.[1]
        .replace(/\.$/, '')
        .split(/\s*[,;|]\s*/);

      // A partial list could shift labels onto the wrong columns. Keep the first match per position.
      if (list?.length === columns.length) {
        list.forEach((label, i) => {
          labels[i] ||= label.trim();
        });
      }

      for (const match of text.matchAll(numberedLabel)) {
        // Documents count columns from one, while our arrays start at zero.
        const i = Number(match[1]) - 1;

        if (i >= 0 && i < columns.length) {
          labels[i] ||= match[2].trim();
        }
      }
    }

    // Department names can identify the grouping, but numeric values do not
    // establish which measure or year each of the other columns represents.
    if (
      !labels[0] &&
      missing.has(0) &&
      columns.length > 1 &&
      rows.length > 1 &&
      nearby.some((text) => /\bdepartments?\b/i.test(text)) &&
      rows.every(
        ([name, ...values]) =>
          name &&
          /^\p{L}/u.test(name) &&
          values.every((value) => value && /^[$£€+-]?\d/.test(value)),
      )
    ) {
      labels[0] = 'Department';
    }

    const recovered = table.missingColumns.filter((i) => labels[i]);

    if (recovered.length) {
      const names = columns.map((name, i) =>
        missing.has(i) && labels[i] ? labels[i] : name,
      );

      table.columns = columnNames([names], names.length);
      table.recoveredColumns = recovered;
      table.missingColumns = table.missingColumns.filter((i) => !labels[i]);
    }
  }
}
