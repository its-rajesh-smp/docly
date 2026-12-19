export type SearchScope = {
  fileIds: string[];
  pages?: number[];
  queries?: string[];
  calculate?: boolean;
  pageNumber?: number;
  kind?: 'table' | 'image';
};

type FileRow = { id?: string; name: string; ready: boolean };

// Resolve actual inventory names before trusting a rewritten query. Prefer the
// longest matching name so "report.pdf" cannot capture "annual report.pdf".
export function namedFiles(text: string, rows: FileRow[]) {
  let rest = text.normalize().toLowerCase();
  const matched: FileRow[] = [];
  for (const row of [...rows].sort((a, b) => b.name.length - a.name.length)) {
    const name = row.name.normalize().toLowerCase();
    if (!name || !rest.includes(name)) continue;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(
      '(?<![\\p{L}\\p{N}_.-])' + escaped + '(?![\\p{L}\\p{N}_-])',
      'gu',
    );
    if (!pattern.test(rest)) continue;
    if (
      rows.filter((r) => r.name.normalize().toLowerCase() === name).length !== 1
    )
      return null;
    rest = rest.replace(pattern, ' ');
    matched.push(row);
  }
  if (
    /\S\.(?:pdf|docx|xlsx|csv|txt)\b/i.test(rest) ||
    matched.some((r) => !r.ready)
  )
    return null;
  return matched;
}

export function explicitPage(text: string) {
  const matches = [...text.matchAll(/\b(?:page|p\.)\s*#?\s*(\d+)\b/gi)];
  if (
    matches.length !== 1 ||
    /\bpage\s*\d+\s*(?:[-\u2013\u2014]|to\b|and\s+\d)/i.test(text)
  )
    return;
  const n = Number(matches[0][1]);
  return Number.isSafeInteger(n) && n > 0 && n <= 2147483647 ? n : undefined;
}

/** Capture explicit page lists; never interpret a financial period as a page. */
export function requestedPages(text: string) {
  const pages = new Set<number>();
  for (const m of text.matchAll(
    /\b(?:pages?|pp?\.)\s*#?\s*(\d+(?:\s*(?:,\s*(?:and\s+)?|and\s+|&\s*|to\s+|[-\u2013\u2014])\d+)*)/gi,
  )) {
    const ids = m[1].match(/\d+/g)!.map(Number);
    if (ids.some((n) => !Number.isSafeInteger(n) || n < 1 || n > 2147483647))
      return [];
    if (/[-\u2013\u2014]|\bto\b/i.test(m[1]) && ids.length === 2) {
      if (ids[1] < ids[0] || ids[1] - ids[0] >= 8) return [];
      for (let i = ids[0]; i <= ids[1]; i++) pages.add(i);
    } else for (const n of ids) pages.add(n);
  }
  return [...pages];
}
