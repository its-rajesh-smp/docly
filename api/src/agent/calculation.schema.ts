import { z } from 'zod';

const decimal = z.string().regex(/^-?\d{1,24}(?:\.\d{1,12})?$/);
const label = z
  .string()
  .trim()
  .min(1)
  .max(140)
  .regex(/^[^\r\n[\]<>*`]+$/);
const operand = z.object({
  label,
  value: z
    .string()
    .transform((v) =>
      v
        .trim()
        .replace(/^\(\s*([\d.,]+)\s*\)$/, '-$1')
        .replace(/^(-?\d{1,3}(?:,\d{3})+)(\.\d+)?$/, (m) =>
          m.replaceAll(',', ''),
        ),
    )
    .pipe(decimal),
  source: z.number().int().positive(),
  magnitude: z.boolean().optional(),
});
export const formula = z.object({
  title: label,
  operation: z.enum([
    'add',
    'subtract',
    'multiply',
    'divide',
    'percent',
    'growth',
  ]),
  left: operand,
  right: operand,
  unit: z
    .string()
    .max(40)
    .regex(/^[\p{L}\p{Sc} ./%]*$/u),
  precision: z.number().int().min(0).max(10),
});
export type Operation = z.infer<typeof formula>['operation'];

export type Formula = z.infer<typeof formula>;
