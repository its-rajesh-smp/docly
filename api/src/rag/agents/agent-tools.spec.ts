import { expect, it, vi } from 'vitest';
import { createSession } from './session.js';
import { createTools } from './tools.js';
import { documentActions } from './documents.js';
import { createSearch } from './search.js';
import { validateAnswer } from './response.js';

it('exposes inventory and table tools only when their handlers exist', () => {
  const tools = createTools(createSession('Hi', async () => null, {}));
  expect(tools.search_folder).toBeDefined();
  expect(tools.list_files).toBeUndefined();
  expect(tools.get_tables).toBeUndefined();
});

it('keeps the requested page and file across retries and stops after three attempts', async () => {
  const list = vi
    .fn()
    .mockResolvedValue([
      { name: 'report.pdf', id: 'report', size: 1, ready: true },
    ]);
  const search = vi.fn().mockResolvedValue(null);
  const session = createSession(
    'Read report.pdf page 4',
    search,
    {},
    { list, summarize: async () => null },
  );
  const retrieve = createSearch(session, documentActions(session).resolveFile);
  for (const query of ['first', 'second', 'third', 'fourth']) {
    await retrieve({ query, pageNumber: 9 });
  }
  expect(list).toHaveBeenCalledTimes(1);
  expect(search).toHaveBeenCalledTimes(3);
  expect(search).toHaveBeenLastCalledWith(
    'third',
    expect.objectContaining({ fileIds: ['report'], pageNumber: 4 }),
  );
  expect(session.finished()).toBe(true);
});

it('does not broaden a missing file request to the whole folder', async () => {
  const search = vi.fn();
  const session = createSession(
    'Read missing.pdf',
    search,
    {},
    { list: async () => [], summarize: async () => null },
  );
  const retrieve = createSearch(session, documentActions(session).resolveFile);
  await retrieve({ query: 'summary' });
  expect(search).not.toHaveBeenCalled();
  expect(session.finished()).toBe(true);
});

it('retains the verified answer when synthesis changes the quarter', () => {
  const verified = {
    answer: 'Q1 2025 total',
    sourceFileIds: ['report'],
  };
  expect(
    validateAnswer(
      'Q2 2025 total',
      'What is the Q1 2025 total?',
      'total',
      verified,
    ),
  ).toEqual(verified);
});
