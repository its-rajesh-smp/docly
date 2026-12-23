import { Prisma } from '../../generated/prisma/client.js';
import { z } from 'zod';

export const tableQuery = z.object({
  fileName: z.string().optional(),
  tableNumber: z.number().int().positive(),
  operation: z.enum(['rows', 'count', 'sum', 'avg', 'min', 'max']),
  column: z
    .string()
    .optional()
    .describe('Numeric column for aggregation or sorting'),
  groupBy: z.string().optional(),
  order: z.enum(['asc', 'desc']).optional(),
  filters: z
    .array(
      z.object({
        column: z.string(),
        operator: z.enum(['eq', 'gt', 'lt', 'gte', 'lte']),
        value: z.string(),
      }),
    )
    .max(8)
    .optional(),
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).max(10000000).optional(),
});
export type TableQuery = z.infer<typeof tableQuery> & {
  labels?: [string, string];
  expectedRows?: number;
};
const sql = Prisma.sql;
function numeric(column: string) {
  const value = sql`trim(data->>${column}::text)`;
  return sql`CASE WHEN ${value} ~ '^[+-]?[$��?]?([0-9]{1,50}|[0-9]{1,3}(,[0-9]{3}){1,15})([.][0-9]{1,30})?$'
 THEN translate(${value}, ',$��?','')::numeric END`;
}

export function buildTableQuery(
  fileId: string,
  position: number,
  columns: string[],
  q: TableQuery,
) {
  const {
    operation,
    column,
    groupBy,
    filters = [],
    order,
    limit = 50,
    offset = 0,
  } = q;
  const rows = operation === 'rows';
  const required = (!rows && operation !== 'count') || (rows && order);
  if (
    (required && !column) ||
    (rows && groupBy) ||
    [column, groupBy, ...filters.map((f) => f.column)].some(
      (c) => c !== undefined && !columns.includes(c),
    )
  )
    return null;
  const conditions = [
    sql`"fileId"=${fileId}::uuid AND position=${position}::int`,
  ];
  for (const f of filters) {
    if (f.operator === 'eq')
      conditions.push(
        sql`lower(trim(data->>${f.column}::text))=lower(${f.value.trim()}::text)`,
      );
    else {
      if (!/^[+-]?\d{1,50}(\.\d{1,30})?$/.test(f.value)) return null;
      const op = { gt: sql`>`, lt: sql`<`, gte: sql`>=`, lte: sql`<=` }[
        f.operator
      ];
      conditions.push(sql`${numeric(f.column)} ${op} ${f.value}::numeric`);
    }
  }
  if (q.labels) {
    const label = sql`lower(trim(data->>${columns[0]}::text))`;
    conditions.push(
      sql`${label} IN (${Prisma.join(q.labels.map((s) => s.toLowerCase()))})`,
    );
  }
  const where = Prisma.join(conditions, ' AND ');
  const direction = order === 'desc' ? sql`DESC` : sql`ASC`;
  const page = sql`LIMIT ${limit + 1} OFFSET ${offset}`;
  if (rows) {
    const sort =
      order && column
        ? sql`${numeric(column)} ${direction} NULLS LAST,`
        : Prisma.empty;
    return sql`SELECT data FROM document_table_rows WHERE ${where} ORDER BY ${sort} "rowNumber" ${page}`;
  }
  const group = groupBy ? sql`data->>${groupBy}::text` : sql`NULL::text`;
  const value = column ? numeric(column) : sql`NULL::numeric`;
  const fn = {
    count: sql`count(*)`,
    avg: sql`avg(v)`,
    sum: sql`sum(v)`,
    min: sql`min(v)`,
    max: sql`max(v)`,
  }[operation];
  const grouping = groupBy ? sql`GROUP BY label` : Prisma.empty;
  const label = groupBy ? sql`label` : sql`NULL::text`;
  const distinctRows = q.labels
    ? sql`HAVING count(DISTINCT label)=2`
    : Prisma.empty;
  const key = q.labels ? sql`lower(trim(data->>${columns[0]}::text))` : group;
  return sql`WITH selected AS (SELECT ${key} AS label,${value} AS v FROM document_table_rows WHERE ${where})
 SELECT ${label} AS label, ${fn}::text AS result, count(*)::int AS matched,count(v)::int AS used
 FROM selected ${grouping} ${distinctRows} ORDER BY ${fn} ${direction} NULLS LAST,1 ${page}`;
}
