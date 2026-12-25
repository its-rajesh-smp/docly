import type { TableRow } from '../extraction.types.js';

/**
 * Combines header levels and disambiguates duplicate names without changing data.
 * @param headers Source header rows with parent labels expanded across columns.
 * @param width Widest row, including columns missing from the header.
 */
export function columnNames(headers: TableRow[], width: number) {
  const used = new Set<string>();
  const nextSuffix = new Map<string, number>();

  return Array.from({ length: width }, (_, column) => {
    const labels = headers.map((row) => row[column]?.trim()).filter(Boolean);
    const base = labels.join(' / ') || `Column ${column + 1}`;
    let name = base;
    let suffix = nextSuffix.get(base) ?? 2;

    while (used.has(name)) {
      name = `${base} (${suffix++})`;
    }

    used.add(name);
    nextSuffix.set(base, suffix);

    return name;
  });
}
