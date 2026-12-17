import { z } from 'zod';

export const tableFilter = z.object({
  fileName: z.string().trim().max(255).optional(),
  tableNumber: z.number().int().positive().optional(),
  pageNumber: z.number().int().positive().optional(),
});
export type TableFilter = z.infer<typeof tableFilter>;

const metadata = z.object({
  markdown: z.string().optional(),
  pageNumber: z.number().nullish(),
  firstPage: z.number().nullish(),
});

export function renderTables(
  file: {
    id: string;
    name: string;
    embeddings: { position: number; metadata: unknown }[];
  },
  show: boolean,
  filter: TableFilter,
) {
  const count = file.embeddings.length;
  const description =
    '**' +
    file.name.replace(/[\\`*_\[\]<>]/g, '\\$&') +
    '** contains **' +
    count +
    ' extracted ' +
    (count === 1 ? 'table' : 'tables') +
    '**.';
  const rows = file.embeddings
    .map((row, i) => {
      const data = metadata.parse(row.metadata);
      return {
        number: i + 1,
        position: row.position,
        page: data.pageNumber ?? data.firstPage ?? null,
        markdown: data.markdown,
      };
    })
    .filter(
      (row) =>
        (!filter.tableNumber || row.number === filter.tableNumber) &&
        (!filter.pageNumber || row.page === filter.pageNumber),
    );
  const citations = rows.map((row, i) => ({
    id: i + 1,
    fileId: file.id,
    fileName: file.name,
    position: row.position,
    kind: 'table' as const,
    pageNumber: row.page,
  }));
  const sections = rows.map((row, i) => {
    const label =
      'Table ' +
      row.number +
      (row.page ? ' · Page ' + row.page : '') +
      ' [' +
      (i + 1) +
      ']';
    if (!show) return '- ' + label;
    const table = row.markdown
      ?.split(/\r?\n/)
      .filter((line) => line.trimStart().startsWith('|'))
      .join('\n');
    return (
      '### ' + label + '\n\n' + (table || 'The original rows are unavailable.')
    );
  });
  const body = sections.length
    ? sections.join(show ? '\n\n' : '\n')
    : count
      ? 'No table matches that selection.'
      : '';
  return {
    answer: [description, body].filter(Boolean).join('\n\n'),
    citations,
  };
}
