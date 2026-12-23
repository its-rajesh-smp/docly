import { z } from 'zod';
import type { PrismaService } from '../../database/prisma.service.js';
import { buildTableQuery, type TableQuery } from '../retrieval/table-query.js';

export const tableFilter = z.object({
  fileName: z.string().trim().max(255).optional(),
  tableNumber: z.number().int().positive().optional(),
  pageNumber: z.number().int().positive().optional(),
  offset: z.number().int().nonnegative().max(10000000).optional(),
});
export type TableFilter = z.infer<typeof tableFilter>;
const metadata = z.object({
  columns: z.array(z.string()),
  rowCount: z.number(),
  pageNumber: z.number().nullish(),
});
type Row = {
  data: Record<string, string | null>;
  label: string | null;
  result: string | null;
  matched: number;
  used: number;
};
function line(values: unknown[]) {
  return (
    '| ' +
    values
      .map((v) =>
        String(v ?? '')
          .replaceAll('|', '\\|')
          .replace(/\r?\n/g, '<br>'),
      )
      .join(' | ') +
    ' |'
  );
}
export async function tableCatalog(
  db: PrismaService,
  userId: string,
  folderId: string,
  name: string,
) {
  const file = await db.file.findFirst({
    where: {
      folderId,
      folder: { userId },
      name,
      active: true,
      uploadedAt: { not: null },
    },
    select: {
      id: true,
      name: true,
      embeddings: {
        where: { kind: 'table' },
        orderBy: { position: 'asc' },
        select: { position: true, metadata: true },
      },
    },
  });
  if (!file) return null;
  const tables = file.embeddings.flatMap((e, i) => {
    const m = metadata.safeParse(e.metadata);
    return m.success
      ? [{ ...m.data, position: e.position, tableNumber: i + 1 }]
      : [];
  });
  return { id: file.id, name, tables };
}

export async function renderTables(
  db: PrismaService,
  file: NonNullable<Awaited<ReturnType<typeof tableCatalog>>>,
  show: boolean,
  filter: TableFilter,
  query?: TableQuery,
) {
  const citations = [];
  const sections = [
    file.name +
      ' contains **' +
      file.tables.length +
      ' extracted ' +
      (file.tables.length === 1 ? 'table' : 'tables') +
      '**.',
  ];
  for (const table of file.tables) {
    const { columns, position, pageNumber, tableNumber, rowCount } = table;
    if (
      (filter.tableNumber && tableNumber !== filter.tableNumber) ||
      (filter.pageNumber && pageNumber !== filter.pageNumber)
    )
      continue;
    const id: number = citations.length + 1;
    citations.push({
      id,
      fileId: file.id,
      fileName: file.name,
      position,
      kind: 'table' as const,
      pageNumber: pageNumber ?? null,
    });
    sections.push(
      '### Table ' +
        tableNumber +
        (pageNumber ? ' � Page ' + pageNumber : '') +
        ' � ' +
        rowCount +
        ' rows [' +
        id +
        ']',
    );
    if (!show) continue;
    const q: TableQuery = query ?? {
      operation: 'rows',
      tableNumber,
      offset: filter.offset,
      limit: 100,
    };
    const stmt = buildTableQuery(file.id, position, columns, q);
    if (!stmt) return null;
    const results = await db.$queryRaw<Row[]>(stmt);
    if (
      q.expectedRows !== undefined &&
      (results[0]?.used !== q.expectedRows ||
        results[0]?.matched !== q.expectedRows)
    ) {
      sections.push('Could not verify every requested numeric row.');
      continue;
    }
    if (q.labels) sections.push('Rows: ' + q.labels.join(', '));
    const limit = q.limit ?? 50;
    const rows = results.slice(0, limit);
    const agg = q.operation !== 'rows';
    const count = q.operation === 'count';
    const headers = agg
      ? [
          ...(q.groupBy ? [q.groupBy] : []),
          q.operation + (count ? '' : ' ' + q.column),
          ...(count ? [] : ['Numeric rows', 'Matched rows']),
        ]
      : columns;
    if (q.filters?.length)
      sections.push(
        'Filters: ' +
          q.filters
            .map((f) => [f.column, f.operator, f.value].join(' '))
            .join(', '),
      );
    if (!rows.length) sections.push('No matching rows.');
    else
      sections.push(
        [
          line(headers),
          line(headers.map(() => '---')),
          ...rows.map((r) =>
            line(
              agg
                ? [
                    ...(q.groupBy ? [r.label] : []),
                    r.result ?? 'No numeric values',
                    ...(count ? [] : [r.used, r.matched]),
                  ]
                : columns.map((c) => r.data[c]),
            ),
          ),
        ].join('\n'),
      );
    if (rows.some((r) => agg && !count && r.used < r.matched))
      sections.push('Some blank or non-numeric values were excluded.');
    if (results.length > limit)
      sections.push(
        'More results available at offset ' + ((q.offset ?? 0) + limit) + '.',
      );
  }
  if (!citations.length && file.tables.length)
    sections.push('No table matches that selection.');
  return { answer: sections.join('\n\n'), citations };
}
