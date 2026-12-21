import {
  CALCULATION_PROMPT,
  ROW_SELECTION_PROMPT,
  CALCULATION_CHECK_PROMPT,
} from '../rag.prompts.js';
import { z } from 'zod';
import { generate } from '../ingestion/image-caption.js';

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
const formula = z.object({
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

function split(value: string) {
  const [whole, fraction = ''] = decimal.parse(value).split('.');
  return [BigInt(whole + fraction), 10n ** BigInt(fraction.length)];
}
function abs(n: bigint) {
  return n < 0n ? -n : n;
}

// Keep decimal inputs as rational numbers. Round only once, half away from zero.
export function calculate(
  op: Operation,
  left: string,
  right: string,
  precision: number,
) {
  if (!Number.isInteger(precision) || precision < 0 || precision > 10)
    return null;
  const [a, b] = split(left),
    [c, d] = split(right);
  let n: bigint, den: bigint;
  switch (op) {
    case 'add':
      n = a * d + c * b;
      den = b * d;
      break;
    case 'subtract':
      n = a * d - c * b;
      den = b * d;
      break;
    case 'multiply':
      n = a * c;
      den = b * d;
      break;
    case 'divide':
      n = a * d;
      den = b * c;
      break;
    case 'percent':
      n = 100n * a * d;
      den = b * c;
      break;
    case 'growth':
      n = 100n * (a * d - c * b);
      den = b * c;
      break;
  }
  if (!den) return null;
  const scale = 10n ** BigInt(precision);
  const rounded = (abs(n) * scale + abs(den) / 2n) / abs(den);
  const sign = rounded !== 0n && n < 0n !== den < 0n ? '-' : '';
  return (
    sign +
    (rounded / scale).toString() +
    (precision
      ? '.' + (rounded % scale).toString().padStart(precision, '0')
      : '')
  );
}

// Require the signed amount itself, not just its absolute digits.
// Normalize accounting parentheses and grouping without using floating point.
export function hasAmount(text: string, value: string) {
  const [n, d] = split(value);
  const normalized = text
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/\u2212/g, '-');
  for (const m of normalized.matchAll(
    /(\(\s*|-\s*)?[$\u20ac\u00a3]?\s*(\d{1,24}(?:\.\d{1,12})?)(?![\d.]\d)/g,
  )) {
    const negative =
      m[1]?.startsWith('-') ||
      (m[1]?.startsWith('(') &&
        /^\s*\)/.test(normalized.slice(m.index + m[0].length)));
    const [x, y] = split((negative ? '-' : '') + m[2]);
    if (n * y === x * d) return true;
  }
  return false;
}

// Select rows independently so a large second statement cannot obscure
// the first. The model selects indices only; values always come from the page.
async function relevantRows(text: string, question: string) {
  const rows = text
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
  if (rows.length <= 18) return text;
  const result = await generate(
    [
      {
        text: JSON.stringify({
          question,
          rows: rows.map((text, i) => ({ i, text })),
        }),
      },
    ],
    'Find source rows',
    ROW_SELECTION_PROMPT,
  );
  const ids = Array.from(result.matchAll(/\b\d+\b/g), (m) => Number(m[0]))
    .filter((n) => n < rows.length)
    .slice(0, 12);
  if (!ids.length) return text;
  return rows.filter((_, i) => i < 7 || ids.includes(i)).join('\n');
}

export async function calculateFromEvidence<T extends { id: number }>(
  parts: object[],
  sources: T[],
  question: string,
) {
  const input = await Promise.all(
    parts.map(async (part, index) => {
      const text = (part as { text?: string }).text;
      if (!index || !text) return part;
      return {
        text:
          '\n' + (index % 2 ? text : await relevantRows(text, question)) + '\n',
      };
    }),
  );
  const raw = await generate(
    [
      ...input.slice(1),
      {
        text:
          '\nEnd of sources. Select exact values from the rows above. Respond only with the JSON formula for ' +
          JSON.stringify({ question }),
      },
    ],
    'Extract calculation inputs',
    CALCULATION_PROMPT,
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''));
  } catch {
    return null;
  }
  const plan = formula.safeParse(parsed);
  if (!plan.success) return null;
  const { left, right, operation, title, precision, unit } = plan.data;
  const used = new Set([left.source, right.source]);
  const citations = sources.filter((s) => used.has(s.id));
  if (citations.length !== used.size) return null;
  for (const item of [left, right]) {
    const evidence = parts[2 * item.source] as { text?: string };
    if (!evidence?.text) return null;
    if (!hasAmount(evidence.text, item.value)) {
      if (
        !item.magnitude &&
        plan.data.operation === 'subtract' &&
        item === right &&
        /\bmagnitude\b/i.test(question.split('\n')[0])
      )
        item.magnitude = true;
      if (
        !item.magnitude ||
        item.value.startsWith('-') ||
        !hasAmount(evidence.text, '-' + item.value)
      )
        return null;
      item.value = '-' + item.value;
    }
  }
  const check = await generate(
    [
      ...citations.flatMap((s) => input.slice(2 * s.id - 1, 2 * s.id + 1)),
      {
        text:
          '\nEnd of sources. Verify this plan. Answer YES or NO. ' +
          JSON.stringify({ question, plan: plan.data }),
      },
    ],
    'Verify calculation inputs',
    CALCULATION_CHECK_PROMPT,
  );
  if (!/^yes\.?$/i.test(check.trim())) return null;
  const value = (x: typeof left) =>
    x.magnitude ? x.value.replace(/^-/, '') : x.value;
  const result = calculate(operation, value(left), value(right), precision);
  if (result === null) return null;
  const pct = operation === 'growth' || operation === 'percent';
  const suffix = pct ? '%' : unit ? ' ' + unit : '';
  const a = value(left),
    b = value(right);
  const expression =
    operation === 'growth'
      ? '(' + a + ' - ' + b + ') / ' + b + ' × 100'
      : operation === 'percent'
        ? a + ' / ' + b + ' × 100'
        : a +
          ' ' +
          { add: '+', subtract: '-', multiply: '×', divide: '/' }[operation] +
          ' ' +
          b;
  const refs = citations.map((c) => '[' + c.id + ']').join(' ');
  return {
    answer:
      title +
      ' **' +
      result +
      suffix +
      '** ' +
      refs +
      '\n\n' +
      left.label +
      ' ' +
      a +
      ' [' +
      left.source +
      ']  \n' +
      right.label +
      ' ' +
      b +
      ' [' +
      right.source +
      ']\n\n' +
      expression +
      ' = ' +
      result +
      (pct ? '%' : ''),
    citations,
  };
}
