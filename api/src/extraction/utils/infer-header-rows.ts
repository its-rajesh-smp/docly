import type { TableRow } from '../extraction.types.js';

const number = /^[($+\s\u20ac\u00a3-]*\d/;
const label =
  /^(id|name|date|product|department|amount|revenue|salary|price|quantity|total|email|status|category|description|city|country|year|employee|role|title|value|code|region)$/i;

/**
 * Infers a header only when labels or a change in value type support it.
 * Ambiguous first rows must stay available as data for header recovery.
 * @param grid Aligned source rows without an explicit header.
 */
export function inferHeaderRows([first, ...rows]: TableRow[]) {
  if (
    !first?.length ||
    !rows.length ||
    first.some((value) => value && number.test(value))
  ) {
    return 0;
  }

  const sample = rows.slice(0, 10);

  const hasNumericData = first.some(
    (value, index) =>
      value?.trim() &&
      sample.every((row) => number.test(row[index]?.trim() ?? '')),
  );

  const knownLabels = first.filter((value) => label.test(value?.trim() ?? ''));

  return hasNumericData || knownLabels.length >= Math.min(2, first.length)
    ? 1
    : 0;
}
