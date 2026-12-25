import type { ParsedPage } from '@llamaindex/liteparse';
import type { ExtractedTable } from '../extraction.types.js';
import { continuation, forward } from './boundary-decoration.js';

/**
 * Checks alignment and continuation evidence before joining adjacent PDF tables.
 * @param previous Last physical page of the open table.
 * @param next Page containing the potential continuation.
 * @param table Logical table accumulated so far.
 * @param fragment First table on the next page.
 * @param repeated Whether both fragments have matching headings.
 */
export function continuesTable(
  previous: ParsedPage,
  next: ParsedPage,
  table: ExtractedTable,
  fragment: ExtractedTable,
  repeated: boolean,
) {
  const width = table.columns.length;

  if (width < 2 || fragment.columns.length !== width || !fragment.rows.length) {
    return false;
  }

  if (fragment.headerRows && table.headerRows && !repeated) {
    return false;
  }

  const left = previous.blocks?.findLast((block) => block.rows);
  const right = next.blocks?.find((block) => block.rows);
  const a = left?.bbox;
  const b = right?.bbox;

  if (!a || !b || Math.abs(a.x - b.x) > 8 || Math.abs(a.width - b.width) > 12) {
    return false;
  }

  // Equal outer widths alone are common in documents with several distinct tables.
  const last = left.rows?.at(-1);
  const first = right.rows?.[0];

  if (last?.length === width && first?.length === width) {
    for (const [i, cell] of last.entries()) {
      const from = cell.bbox;
      const to = first[i].bbox;

      if (
        from &&
        to &&
        Math.abs(from.x - to.x) > 8 &&
        Math.abs(from.x + from.width - to.x - to.width) > 8
      ) {
        return false;
      }
    }
  }

  const before =
    previous.blocks
      ?.slice(-4)
      .map((block) => block.text)
      .join(' ') ?? '';
  const after =
    next.blocks
      ?.slice(0, 4)
      .map((block) => block.text)
      .join(' ') ?? '';
  const previousId = before.match(/\btable\s+(\d+)\b/i)?.[1];
  const nextId = after.match(/\btable\s+(\d+)\b/i)?.[1];

  if (previousId && nextId && previousId !== nextId) {
    return false;
  }

  // A caption saying "continued" on the previous page describes the earlier
  // boundary. Only a forward reference there supports another merge.
  const explicit = forward.test(before) || continuation.test(after);
  const atEdges =
    a.y + a.height >= previous.height * 0.75 && b.y <= next.height * 0.25;

  if (!explicit && !atEdges) {
    return false;
  }

  const tail = table.rows.at(-1);

  if (!explicit && /^(grand\s+)?total\b/i.test(tail?.[0] ?? '')) {
    return false;
  }

  if (repeated || explicit) {
    return true;
  }

  // Without a caption or repeated heading require matching numeric and text columns.
  const head = fragment.rows[0];
  const numeric = /^[($€£+\-−\s]*\d/;

  return (
    !!tail &&
    head.some((value) => value && numeric.test(value)) &&
    head.every(
      (value, i) =>
        !value || !tail[i] || numeric.test(value) === numeric.test(tail[i]),
    )
  );
}
