import type { Formula, Operation } from '../calculation.schema.js';
import type { TextStreamPart, ToolSet } from 'ai';
import type { AgentStream } from '../agent.service.js';

/**
 * Forwards generated text and tool progress to the chat client.
 * @param parts Events from the agent's full stream.
 * @param stream Listener for chat progress and text updates.
 * @throws Error if generation fails or is aborted.
 */
export async function forwardAgentEvents<Tools extends ToolSet>(
  parts: AsyncIterable<TextStreamPart<Tools>>,
  stream: AgentStream,
) {
  let usingTools = false;

  for await (const part of parts) {
    if (part.type === 'text-delta' && !usingTools) {
      stream.emit('delta', part.text);
    } else if (part.type === 'tool-call') {
      // Document answers stream only after each claim passes verification.
      usingTools = true;
      stream.emit('status', 'Checking documents');
    } else if (part.type === 'error' || part.type === 'abort') {
      throw new Error('Generation interrupted');
    }
  }
}

/**
 * Keep the decimal scale so conversion never passes through floating point.
 * @param value Normalized signed amount.
 */
function split(value: string) {
  const [whole, fraction = ''] = value.split('.');
  return [BigInt(whole + fraction), 10n ** BigInt(fraction.length)];
}
/**
 * Obtain a positive magnitude for rounding signed fractions.
 * @param n Exact numerator or denominator.
 */
function abs(n: bigint) {
  return n < 0n ? -n : n;
}

/**
 * Round the final rational result once, half away from zero.
 * @param op Requested operation, with the old value on the right for growth.
 * @param left First signed decimal.
 * @param right Second signed decimal.
 * @param precision Number of fractional digits in the final display.
 * @returns Null for invalid precision or division by zero.
 */
export function calculate(
  op: Operation,
  left: string,
  right: string,
  precision: number,
) {
  if (!Number.isInteger(precision) || precision < 0 || precision > 10) {
    return null;
  }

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

/**
 * Check signed amounts in retrieved content, including accounting parentheses.
 * @param text Actual document text or cells from an evidence reference.
 * @param value Decimal selected by the agent.
 */
export function hasAmount(text: string, value: string) {
  const [n, d] = split(value);
  const normalized = text
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/\u2212/g, '-');

  for (const m of normalized.matchAll(
    /(\(\s*|-\s*)?[$₹\u20ac\u00a3]?\s*(\d{1,24}(?:\.\d{1,12})?)(?![\d.]\d)/g,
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

/**
 * Reject a mismatched reporting period for a single-quarter question.
 * @param question Original wording, including the requested period.
 * @param claim Proposed answer text.
 */
export function conflictsWithQuarter(question: string, claim: string) {
  const quarter = question.match(/\bQ([1-4])\s*(?:FY\s*)?((?:19|20)\d{2})\b/i);
  if (
    !quarter ||
    /\b(compare|versus|vs|between|from|through)\b/i.test(question)
  ) {
    return false;
  }

  const years = (text: string) => text.match(/\b(?:19|20)\d{2}\b/g) ?? [];
  const quarters = (text: string) =>
    Array.from(text.matchAll(/\bQ([1-4])\b/gi), (m) => m[1]);
  if (
    new Set(years(question)).size !== 1 ||
    new Set(quarters(question)).size !== 1
  ) {
    return false;
  }

  return (
    years(claim).some((y) => y !== quarter[2]) ||
    quarters(claim).some((q) => q !== quarter[1])
  );
}

/**
 * Preserve original labels and cells when rendering Markdown, including pipes
 * and line breaks that would otherwise change the table shape.
 * @param values Headers or one row of cell values in column order.
 */
export function markdownRow(values: (string | number | null)[]) {
  const cells = values.map((value) =>
    String(value ?? '')
      .replaceAll('|', '\\|')
      .replace(/\r?\n/g, '<br>'),
  );

  return '| ' + cells.join(' | ') + ' |';
}

/**
 * Prevent tool names or reference markers leaking through a model answer.
 * @param text Generated answer paragraph.
 */
export function publicAnswer(text: string) {
  return text
    .replace(
      /`*(?:functions\.)?(?:list_files|summarize_document|gather_evidence|calculate_from_documents|search_folder|read_page|read_table|list_tables|describe_tables|get_tables|query_table|search_table)(?:\(\))?`*/gi,
      'document analysis',
    )
    .replace(/\s*\[(?:sources?\s*)?\d+(?:,\s*\d+)*\]/gi, '')
    .trim();
}

/**
 * Show the exact result, inputs and equation in recovery's calculation format.
 * @param calculation Verified operation and its decimal result.
 */
export function calculationAnswer(calculation: Formula & { result: string }) {
  const { title, left, right, operation, unit, result } = calculation;
  const a = left.magnitude ? left.value.replace(/^-/, '') : left.value;
  const b = right.magnitude ? right.value.replace(/^-/, '') : right.value;
  const percent = operation === 'growth' || operation === 'percent';
  const suffix = percent ? '%' : unit ? ' ' + unit : '';
  const expressions = {
    growth: '(' + a + ' - ' + b + ') / ' + b + ' × 100',
    percent: a + ' / ' + b + ' × 100',
    add: a + ' + ' + b,
    subtract: a + ' - ' + b,
    multiply: a + ' × ' + b,
    divide: a + ' / ' + b,
  };

  return [
    title + ' **' + result + suffix + '**',
    left.label + ' ' + a + '  \n' + right.label + ' ' + b,
    expressions[operation] + ' = ' + result + (percent ? '%' : ''),
  ].join('\n\n');
}
