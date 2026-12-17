import { expect, it, vi } from 'vitest';
import { groundedAnswer, conflictsWithQuarter } from './grounded-answer.js';
import { generate } from './image-caption.js';
vi.mock('./image-caption.js', () => ({ generate: vi.fn() }));
it('keeps Q3 revenue but reports the unsupported growth separately', async () => {
  vi.mocked(generate).mockResolvedValueOnce(
    JSON.stringify([
      { topic: 'revenue', claim: 'Q3 2025 revenue was USD 31.4 million [1].' },
      { topic: 'growth rate', claim: 'Q3 2026 growth was 21 percent [1].' },
    ]),
  );
  const answer = await groundedAnswer(
    [],
    1,
    'what is the Q3 2025 revenue and growth rate?',
  );
  expect(answer).toContain('31.4');
  expect(answer).toContain('growth rate');
  expect(answer).not.toContain('2026');
});
it('allows explicit period comparisons', () => {
  expect(
    conflictsWithQuarter('Compare Q3 2025 and Q3 2026', 'Q3 2026 grew 21%'),
  ).toBe(false);
});
