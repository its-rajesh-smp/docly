import { expect, it } from 'vitest';
import { structureTable } from '../ingestion/structure-table.js';
import { buildTableQuery, tableQuery } from './table-query.js';

it('preserves leading zeros, literal pipes and duplicate or missing column names', () => {
  const { columns, data } = structureTable([
    ['ID', 'Name', 'Name'],
    ['001', 'A|B', 'C', 'extra'],
    ['002'],
  ]);
  expect(columns).toEqual(['ID', 'Name', 'Name (2)', 'Column 4']);
  expect(data[0]).toEqual({
    ID: '001',
    Name: 'A|B',
    'Name (2)': 'C',
    'Column 4': 'extra',
  });
  expect(data[1].Name).toBeNull();
});

it('binds table filters and rejects unknown columns and unsupported operations', () => {
  const input = {
    tableNumber: 1,
    operation: 'sum',
    column: 'Salary',
    filters: [{ column: 'Name', operator: 'eq', value: "O'Brien" }],
  };
  const q = tableQuery.parse(input);
  const stmt = buildTableQuery('embedding', ['Name', 'Salary'], q)!;
  expect(stmt.values).toContain("O'Brien");
  expect(stmt.text).not.toContain("O'Brien");
  expect(buildTableQuery('embedding', ['Name'], q)).toBeNull();
  expect(tableQuery.safeParse({ ...input, operation: 'other' }).success).toBe(
    false,
  );
});
