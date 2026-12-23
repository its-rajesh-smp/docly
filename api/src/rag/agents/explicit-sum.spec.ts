import { expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createSession } from './session.js';
import { createTools } from './tools.js';
import { explicitSum } from './explicit-sum.js';

it('accepts alternative phrases without losing the original page query', () => {
  const session = createSession('Check page 4', async () => null, {});
  const schema = createTools(session).read_page.inputSchema as z.ZodType;
  expect(schema.parse({ pageNumber: 4, queries: ['East'] })).toEqual({
    query: 'Check page 4',
    pageNumber: 4,
    queries: ['East'],
  });
});

it.each([
  ['add East for Lane 9 and Lane 10.', 2, ['Lane 9', 'Lane 10']],
  ['sum all 12 lanes in the East column.', 12, undefined],
] as const)(
  'routes %s to one matching table',
  async (task, expectedRows, labels) => {
    const tables = vi.fn(async () => null);
    const table = {
      columns: ['Route', 'East'],
      pageNumber: 49,
      tableNumber: 3,
      rowCount: 12,
    };
    const catalog = vi.fn(async () => [table]);
    const session = createSession(
      'In Audit.pdf page 49 dispatch ledger, ' + task,
      async () => null,
      {},
      {
        list: async () => [{ name: 'Audit.pdf', ready: true, size: 1 }],
        catalog,
        tables,
        summarize: async () => null,
      },
    );
    await explicitSum(session);
    expect(tables).toHaveBeenCalledWith(
      'Audit.pdf',
      true,
      { pageNumber: 49, tableNumber: 3 },
      {
        operation: 'sum',
        column: 'East',
        tableNumber: 3,
        expectedRows,
        labels,
      },
    );
    catalog.mockResolvedValue([table, { ...table, tableNumber: 4 }]);
    await explicitSum(session);
    expect(tables).toHaveBeenCalledTimes(1);
  },
);
