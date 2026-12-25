import { z } from 'zod';

export const tableQuery = z.strictObject({
  fileId: z.uuid(),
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
        value: z.string().max(500),
      }),
    )
    .max(8)
    .optional(),
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).max(10000000).optional(),
});
export type TableQuery = z.infer<typeof tableQuery>;
