import { Prisma } from '../generated/prisma/client.js';
import type { QueryRow, RetrievalHit } from './retrieval.types.js';
import type { TableQuery } from './table.schema.js';

type Row = RetrievalHit['rows'][number];
type Group = {
  matched: number;
  used: number;
  total: Prisma.Decimal;
  min?: Prisma.Decimal;
  max?: Prisma.Decimal;
};

// Isolate precision from the rest of Prisma. A large group can add many
// more significant digits than one cell.
const Decimal = Prisma.Decimal.clone({ precision: 100 });

export class TableQueryProcessor {
  private readonly groups = new Map<string | null, Group>();
  private readonly selected: Row[] = [];
  private readonly end: number;
  private readonly offset: number;

  constructor(private readonly query: TableQuery) {
    this.offset = query.offset ?? 0;
    this.end = this.offset + (query.limit ?? 50);
  }

  /**
   * Validate field names before reading rows. A guessed column must never
   * produce a plausible aggregate over an empty selection.
   * @param columns Actual labels from the active table.
   */
  valid(columns: string[]) {
    const { column, groupBy, filters = [], operation, order } = this.query;
    const needsColumn = operation === 'rows' ? !!order : operation !== 'count';

    if (needsColumn && !column) return false;
    if (operation === 'rows' && groupBy) return false;

    const fields = [column, groupBy, ...filters.map((filter) => filter.column)];

    return (
      fields.every((name) => name === undefined || columns.includes(name)) &&
      filters.every(
        (filter) =>
          filter.operator === 'eq' || this.number(filter.value) !== null,
      )
    );
  }

  /**
   * Interpret complete decimal cells only. Preserve signed values and
   * distinguish missing data from a genuine zero.
   * @param cell Unmodified spreadsheet value or filter.
   */
  private number(cell: string | null) {
    const text = cell?.trim();

    if (
      !text ||
      !/^[+-]?[$£€₹]?(?:\d{1,50}|\d{1,3}(?:,\d{3}){1,15})(?:\.\d{1,30})?$/.test(
        text,
      )
    ) {
      return null;
    }

    return new Decimal(text.replace(/[$£€₹,]/g, ''));
  }

  /**
   * Match text by normalized equality and compare numeric cells as decimals.
   * @param row One original table row.
   */
  private matches(row: Row) {
    return (
      this.query.filters?.every(({ column, value, operator }) => {
        const cell = row.data[column];

        if (operator === 'eq') {
          return cell?.trim().toLowerCase() === value.trim().toLowerCase();
        }

        const left = this.number(cell);
        const right = this.number(value);

        return !!left && !!right && left[operator](right);
      }) ?? true
    );
  }

  /**
   * Accumulate only matching rows and group statistics. Keep one extra
   * ordered row to signal pagination without retaining the entire file.
   * @param rows Next batch in original row order.
   * @returns True once a sequential page can be returned early.
   */
  consume(rows: Row[]) {
    const { operation, column, groupBy, order } = this.query;

    for (const row of rows) {
      if (!this.matches(row)) continue;

      if (operation === 'rows') {
        this.selected.push(row);

        if (!order && this.selected.length > this.end) return true;

        continue;
      }

      const label = groupBy ? row.data[groupBy] : null;
      const group: Group = this.groups.get(label) ?? {
        matched: 0,
        used: 0,
        total: new Decimal(0),
      };
      const value = column ? this.number(row.data[column]) : null;

      group.matched++;

      if (value) {
        group.used++;
        group.total = group.total.plus(value);
        if (!group.min || value.lt(group.min)) group.min = value;
        if (!group.max || value.gt(group.max)) group.max = value;
      }

      this.groups.set(label, group);
    }

    if (order && column && operation === 'rows') {
      this.selected.sort((a, b) =>
        this.compare(a.data[column], b.data[column]),
      );
      this.selected.splice(this.end + 1);
    }

    return false;
  }

  /**
   * Keep unparseable cells at the end for either numeric sort direction.
   * @param a First original value.
   * @param b Second original value.
   */
  private compare(a: string | null, b: string | null) {
    const left = this.number(a);
    const right = this.number(b);

    if (!left) return right ? 1 : 0;
    if (!right) return -1;

    return left.cmp(right) * (this.query.order === 'desc' ? -1 : 1);
  }

  /**
   * Preserve exact totals and round repeating averages only for display.
   * @param group Matching rows for one grouping label.
   */
  private aggregate(group: Group) {
    const operation = this.query.operation;

    if (operation === 'count') return String(group.matched);
    if (!group.used) return null;
    if (operation === 'avg') {
      return group.total.div(group.used).toDecimalPlaces(30).toFixed();
    }

    if (operation === 'sum') return group.total.toFixed();

    return (operation === 'min' ? group.min : group.max)?.toFixed() ?? null;
  }

  /**
   * Return one page plus a lookahead record. A count over an empty selection
   * still has a single result when there is no grouping key.
   */
  results(): QueryRow[] {
    if (this.query.operation === 'rows') {
      return this.selected.slice(this.offset, this.end + 1);
    }

    if (!this.groups.size && !this.query.groupBy) {
      this.groups.set(null, { matched: 0, used: 0, total: new Decimal(0) });
    }

    const records = Array.from(this.groups, ([label, group]) => ({
      label,
      result: this.aggregate(group),
      matched: group.matched,
      used: this.query.operation === 'count' ? group.matched : group.used,
    }));

    records.sort(
      (a, b) =>
        this.compare(a.result, b.result) ||
        (a.label ?? '').localeCompare(b.label ?? ''),
    );

    return records.slice(this.offset, this.end + 1);
  }
}
