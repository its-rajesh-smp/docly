import { tableAnswer, type TableResult } from './table-answer.js';
import { calculate, hasAmount } from './utils/agent.util.js';
import type { Formula } from './calculation.schema.js';

export interface EvidenceItem {
  fileId?: string;
  fileName?: string;
  pageNumber?: number;
  sheetName?: string;
  tableNumber?: number;
  rows?: {
    rowNumber?: number;
    pageNumber?: number;
    data?: unknown;
    result?: string | null;
    skipped?: number;
  }[];
  content?: string;
  summary?: string;
}

export class Evidence {
  fileIds: string[] = [];
  inventory: ReturnType<typeof tableAnswer> = null;
  tableResult: ReturnType<typeof tableAnswer> = null;

  /**
   * Search the named file even if the model omits it in a follow-up lookup.
   * @param input Model-generated query and optional file restriction.
   */
  restrict<T extends { fileId?: string }>(input: T) {
    if (this.fileIds.length === 1) return { ...input, fileId: this.fileIds[0] };

    return input;
  }

  /**
   * Preserve exact formatted results for direct streaming without model edits.
   * @param result Table operation or an error the model can correct.
   */
  table(result: TableResult) {
    if (
      result.fileId &&
      this.fileIds.length &&
      !this.fileIds.includes(result.fileId)
    ) {
      return { error: 'Use the requested file.' };
    }

    this.tableResult = tableAnswer(result);

    return this.tableResult ? { status: 'ready' } : result;
  }

  readonly items: EvidenceItem[] = [];
  readonly calculations: (Formula & { result: string })[] = [];

  /**
   * Assign request-local references so tool arguments cannot cite earlier turns.
   * @param item Retrieved evidence with location information.
   */
  add<T extends EvidenceItem>(item: T) {
    if (
      item.fileId &&
      this.fileIds.length &&
      !this.fileIds.includes(item.fileId)
    ) {
      return { error: 'Use the requested file.' };
    }

    const source = this.items.push(item);

    return { ...item, source };
  }

  /**
   * Expose the same reference in search, table and page results.
   * @param result One tool response with optional pagination information.
   */
  record<T extends { results: EvidenceItem[] }>(result: T) {
    const results = result.results.map((item) => this.add(item));

    return { ...result, results };
  }

  /**
   * Only allow values that occur in the cited source, excluding identifiers,
   * page numbers and filter arguments from the set of valid operands.
   * @param input Two source references and the requested operation.
   */
  compute(input: Formula) {
    const { left, right, operation, precision } = input;

    for (const operand of [left, right]) {
      const item = this.items[operand.source - 1];

      if (!item) return { error: 'Retrieve both values first.' };

      const values = item.rows?.map((row) => row.data ?? row.result) ?? [];
      const text = [
        item.content,
        item.summary,
        ...values.map((value) => JSON.stringify(value)),
      ].join('\n');

      if (!hasAmount(text, operand.value)) {
        return {
          error: 'The signed value is missing from the cited evidence.',
        };
      }
    }

    const a = left.magnitude ? left.value.replace(/^-/, '') : left.value;
    const b = right.magnitude ? right.value.replace(/^-/, '') : right.value;
    const result = calculate(operation, a, b, precision);

    if (result === null) return { error: 'Undefined calculation.' };

    const calculation = { ...input, result };

    this.calculations.push(calculation);

    return calculation;
  }
}
