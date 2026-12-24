import { z } from 'zod';

const OperandSchema = z.strictObject({
  fileId: z.uuid(),
  chunkIndex: z.int().min(0).max(2147483647),
  value: z
    .string()
    .trim()
    .regex(/^-?\d{1,24}(?:\.\d{1,12})?$/),
});

export const CalculationSchema = z.strictObject({
  operation: z.enum([
    'add',
    'subtract',
    'multiply',
    'divide',
    'percent',
    'growth',
  ]),
  left: OperandSchema,
  right: OperandSchema,
  precision: z.int().min(0).max(10).optional(),
});

export type Calculation = z.infer<typeof CalculationSchema>;
