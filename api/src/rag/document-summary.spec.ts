import { expect, it, vi } from 'vitest';
import { buildDocumentSummary } from './document-summary.js';
import { generate } from './image-caption.js';
vi.mock('./image-caption.js', () => ({ generate: vi.fn() }));
const model = vi.mocked(generate);
it('does not call Gemini for empty documents', async () => {
  expect(await buildDocumentSummary([])).toBeNull();
  expect(model).not.toHaveBeenCalled();
});
it('keeps original positions and pages, omitting unsupported claims', async () => {
  model.mockResolvedValueOnce(
    JSON.stringify([
      { claim: 'Expansion in 2027 [1] [2].' },
      { claim: null, topic: 'purpose' },
      { claim: 'Not supported [3].' },
    ]),
  );
  expect(
    await buildDocumentSummary([
      { kind: 'text', content: ' ', metadata: {} },
      { kind: 'table', content: 'Expansion plan', metadata: { pageNumber: 4 } },
      { kind: 'image', content: '2027', metadata: { firstPage: 5 } },
    ]),
  ).toEqual({
    answer: 'Expansion in 2027 [1] [2].',
    citations: [
      { id: 1, kind: 'table', position: 1, pageNumber: 4 },
      { id: 2, kind: 'image', position: 2, pageNumber: 5 },
    ],
  });
});
it('includes both ends of a long document', async () => {
  model.mockResolvedValueOnce('[{"claim":"Overview [1] [64]."}]');
  const summary = await buildDocumentSummary(
    Array.from({ length: 100 }, (_, i) => ({
      kind: 'text',
      content: 'Section ' + i,
      metadata: {},
    })),
  );
  expect(summary?.citations.map((c) => c.position)).toEqual([0, 99]);
});
it('does not store ungrounded output', async () => {
  model.mockResolvedValueOnce('[{"claim":"No citation."}]');
  expect(
    await buildDocumentSummary([
      { kind: 'text', content: 'test', metadata: {} },
    ]),
  ).toBeNull();
});
