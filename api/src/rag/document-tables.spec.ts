import { it, expect } from 'vitest';
import { renderTables } from './document-tables.js';
const markdown = '| Metric | Value |\n| --- | --- |\n| Cost | 42 |';
const file = {
  id: 'a',
  name: 'report.pdf',
  embeddings: Array.from({ length: 12 }, (_, position) => ({
    position,
    metadata: { pageNumber: position + 1, markdown: 'Context\n\n' + markdown },
  })),
};
it('counts all indexed tables beyond the retrieval limit', () => {
  const result = renderTables(file, false, {});
  expect(result.citations).toHaveLength(12);
  expect(result.answer).toContain('12 extracted tables');
  expect(result.answer).not.toContain(markdown);
});
it('preserves rows and source pages when displaying tables', () => {
  const result = renderTables(file, true, {});
  expect(result.answer.split(markdown)).toHaveLength(13);
  expect(result.answer).not.toContain('Context');
  expect(result.citations[11].pageNumber).toBe(12);
});
it('filters by number or page without changing table numbers', () => {
  const result = renderTables(file, true, { tableNumber: 7 });
  expect(result).toEqual(renderTables(file, true, { pageNumber: 7 }));
  expect(result.answer).toContain('Table 7');
  expect(result.citations).toHaveLength(1);
});
it('reports empty documents accurately', () => {
  expect(renderTables({ ...file, embeddings: [] }, false, {}).answer).toContain(
    '0 extracted tables',
  );
});
