import { z } from 'zod';

export const TableRequestSchema = z.strictObject({
  fileId: z.uuid(),
  tableNumber: z.int().positive().optional(),
  offset: z.int().nonnegative().max(10000000).optional(),
  limit: z.int().min(1).max(100).optional(),
});

export const TableQuerySchema = TableRequestSchema.extend({
  tableNumber: z.int().positive(),
  operation: z.enum(['rows', 'count', 'sum', 'avg', 'min', 'max']),
  column: z.string().trim().min(1).optional(),
  groupBy: z.string().trim().min(1).optional(),
  order: z.enum(['asc', 'desc']).optional(),
  filters: z
    .array(
      z.strictObject({
        column: z.string().trim().min(1),
        operator: z.enum(['eq', 'gt', 'lt', 'gte', 'lte']),
        value: z.string().trim().max(500),
      }),
    )
    .max(8)
    .optional(),
});

export type TableRequest = z.infer<typeof TableRequestSchema>;
export type TableQuery = z.infer<typeof TableQuerySchema>;
