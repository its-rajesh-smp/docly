/** Keep source strings (including leading zeros) and cast only for numeric operations. */
export function structureTable([header = [], ...rows]: string[][]) {
  const width = rows.reduce((n, row) => Math.max(n, row.length), header.length);
  const used = new Set<string>();
  const columns = Array.from({ length: width }, (_, i) => {
    const base = header[i]?.trim() || 'Column ' + (i + 1);
    let key = base;
    for (let n = 2; used.has(key); n++) key = base + ' (' + n + ')';
    used.add(key);
    return key;
  });
  const data = rows.map((row) =>
    Object.fromEntries(columns.map((key, i) => [key, row[i] ?? null])),
  );
  return { columns, data };
}
