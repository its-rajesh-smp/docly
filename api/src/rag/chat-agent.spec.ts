import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runAgent } from './chat-agent.js';

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', 'test');
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fetchMock.mockReset();
});
function respond(part: object) {
  fetchMock.mockResolvedValueOnce(
    new Response(
      'data: ' +
        JSON.stringify({
          candidates: [
            {
              index: 0,
              content: { role: 'model', parts: [part] },
              finishReason: 'STOP',
            },
          ],
        }) +
        '\n\n',
      { headers: { 'Content-Type': 'text/event-stream' } },
    ),
  );
}
const call = {
  thoughtSignature: 'dGVzdA==',
  functionCall: { name: 'search_folder', args: { query: 'Revenue?' } },
};
const data = { answer: 'Revenue was $10 [1].', citations: [{ id: 1 }] };
it('sends greetings through Gemini without searching', async () => {
  const search = vi.fn();
  respond({ text: 'Welcome!' });
  expect(await runAgent('Hello', search)).toEqual({
    answer: 'Welcome!',
    citations: [],
  });
  expect(search).not.toHaveBeenCalled();
});
it('executes folder retrieval and sends its result back to Gemini', async () => {
  respond(call);
  respond({ text: 'It was $10 [1].' });
  const search = vi.fn().mockResolvedValue(data);
  expect(await runAgent('Hello, what was revenue?', search)).toEqual({
    ...data,
    answer: 'It was $10 [1].',
  });
  expect(search).toHaveBeenCalledWith('Revenue?');
  expect(fetchMock.mock.calls[1][1].body).toContain(data.answer);
});
it('lets Gemini explain missing evidence', async () => {
  respond(call);
  respond({
    ...call,
    functionCall: { ...call.functionCall, args: { query: 'Sales' } },
  });
  respond({
    ...call,
    functionCall: { ...call.functionCall, args: { query: 'Earnings' } },
  });
  respond({ text: 'Which report should I check?' });
  expect((await runAgent('Revenue?', async () => null)).answer).toBe(
    'Which report should I check?',
  );
});
it('keeps validated citations', async () => {
  respond(call);
  respond({ text: 'Revenue [9]' });
  expect(await runAgent('Revenue?', async () => data)).toEqual(data);
});
it('does not invent a local answer on failure', async () => {
  fetchMock.mockRejectedValueOnce(new Error('offline'));
  await expect(runAgent('Hello', vi.fn())).rejects.toThrow(
    'Folder chat failed',
  );
});
it('includes session context, retries with a new query, and streams the cited answer', async () => {
  respond(call);
  respond({
    ...call,
    functionCall: {
      name: 'search_folder',
      args: { query: 'Acme annual sales' },
    },
  });
  respond({ text: data.answer });
  const search = vi
    .fn()
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(data);
  const emit = vi.fn();
  const result = await runAgent('How much?', search, {
    history: [{ question: 'Which company?', answer: 'Acme Robotics [1]' }],
    emit,
  });
  expect(fetchMock.mock.calls[0][1].body).toContain('Acme Robotics');
  expect(search.mock.calls).toEqual([['Revenue?'], ['Acme annual sales']]);
  expect(emit).toHaveBeenCalledWith('status', 'Thinking');
  expect(emit).toHaveBeenCalledWith('status', 'Searching files');
  expect(emit).toHaveBeenCalledWith('status', 'Retrying search (2/3)');
  expect(emit).toHaveBeenCalledWith('delta', data.answer);
  expect(result).toEqual(data);
});
it('does not run the same failed search indefinitely', async () => {
  respond(call);
  respond(call);
  respond(call);
  respond({ text: 'Please specify the year.' });
  const search = vi.fn().mockResolvedValue(null);
  await runAgent('Revenue?', search);
  expect(search).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledTimes(4);
});
it('propagates tool failures instead of reporting missing evidence', async () => {
  respond(call);
  respond({ text: 'No evidence.' });
  await expect(
    runAgent('Revenue?', async () => {
      throw new Error('offline');
    }),
  ).rejects.toThrow('Folder chat failed');
});
const inventory = [
  { name: 'abc.pdf', size: 125, ready: true },
  { name: 'pending.csv', size: 20, ready: false },
];
const documentCall = (args: object) => ({
  ...call,
  functionCall: { name: 'summarize_document', args },
});
it('reports live folder totals without a vector search', async () => {
  respond({ ...call, functionCall: { name: 'list_files', args: {} } });
  respond({ text: '2 files, 1 pending.' });
  const search = vi.fn();
  const docs = {
    list: vi.fn().mockResolvedValue(inventory),
    summarize: vi.fn(),
  };
  const result = await runAgent('How many files?', search, {}, docs);
  expect(result.citations).toEqual([]);
  expect(fetchMock.mock.calls[1][1].body).toContain('"total":2');
  expect(fetchMock.mock.calls[1][1].body).toContain('"ready":1');
  expect(search).not.toHaveBeenCalled();
});
it('uses the named document and returns validated citations', async () => {
  respond(documentCall({ fileName: 'ABC.PDF' }));
  respond({ text: data.answer });
  const docs = {
    list: async () => inventory,
    summarize: vi.fn().mockResolvedValue(data),
  };
  expect(await runAgent('What is ABC.PDF about?', vi.fn(), {}, docs)).toEqual(
    data,
  );
  expect(docs.summarize).toHaveBeenCalledWith('abc.pdf');
});
it('can follow a file listing with an implicit single-document overview', async () => {
  respond({ ...call, functionCall: { name: 'list_files', args: {} } });
  respond(documentCall({}));
  respond({ text: data.answer });
  const docs = {
    list: vi.fn().mockResolvedValue(inventory.slice(0, 1)),
    summarize: vi.fn().mockResolvedValue(data),
  };
  await runAgent('What is this about?', vi.fn(), {}, docs);
  expect(docs.list).toHaveBeenCalledTimes(1);
  expect(docs.summarize).toHaveBeenCalledWith('abc.pdf');
});
it.each([{}, { fileName: 'missing.pdf' }, { fileName: 'pending.csv' }])(
  'does not summarize a different file for %j',
  async (args) => {
    respond(documentCall(args));
    respond({ text: 'Please select a ready document.' });
    const docs = { list: async () => inventory, summarize: vi.fn() };
    const search = vi.fn();
    await runAgent('What does this contain?', search, {}, docs);
    expect(docs.summarize).not.toHaveBeenCalled();
    expect(search).not.toHaveBeenCalled();
  },
);
it('ends an exhausted search with a tool-free request for the follow-up', async () => {
  for (const query of [
    'Q3 2024 revenue and growth',
    '2024 third quarter',
    '2024 quarterly financials',
  ]) {
    respond({
      ...call,
      functionCall: { name: 'search_folder', args: { query } },
    });
  }
  respond({ text: 'I could not verify Q3 2024 revenue or growth.' });
  const search = vi.fn().mockResolvedValue(null);
  const result = await runAgent('and what was in 2024?', search, {
    history: [
      {
        question: 'Q3 2025 revenue and growth?',
        answer: 'USD 31.4 million [1].',
      },
    ],
  });
  expect(search).toHaveBeenCalledTimes(3);
  const final = JSON.parse(fetchMock.mock.calls[3][1].body);
  expect(final.tools).toBeUndefined();
  expect(final.toolConfig).toBeUndefined();
  expect(result.answer).toContain('Q3 2024');
  expect(result.citations).toEqual([]);
});
it('rejects a rewrite that substitutes next year growth', async () => {
  respond({
    ...call,
    functionCall: {
      name: 'search_folder',
      args: { query: 'Q3 2025 revenue and growth' },
    },
  });
  respond({
    text: 'Q3 2025 revenue was $31.4 million, with Q3 2026 growth of 21% [1].',
  });
  const evidence = {
    answer: 'Q3 2025 revenue was $31.4 million [1]. Growth was unavailable.',
    citations: [{ id: 1 }],
  };
  expect(
    await runAgent('Q3 2025 revenue and growth?', async () => evidence),
  ).toEqual(evidence);
});
it('filters direct replies before both streaming and saving', async () => {
  respond({ text: 'Check using `list_files` for Rajesh.' });
  const emit = vi.fn();
  const reply = await runAgent('Do you know Rajesh?', vi.fn(), { emit });
  expect(reply.answer).toBe('Check using the file list for Rajesh.');
  expect(
    emit.mock.calls
      .filter(([type]) => type === 'delta')
      .map(([, text]) => text)
      .join(''),
  ).toBe(reply.answer);
});
it('filters final replies after retrieval', async () => {
  respond(call);
  respond({ text: 'According to `search_folder`, revenue was $10 [1].' });
  const reply = await runAgent('Revenue?', async () => data);
  expect(reply.answer).not.toContain('search_folder');
});
it('passes the accepted offer and established language to both model stages', async () => {
  const history = [
    {
      question: 'Do you know Rajesh?',
      answer: 'Would you like me to search the files for Rajesh?',
    },
  ];
  respond({
    ...call,
    functionCall: {
      name: 'search_folder',
      args: { query: 'Mentions of Rajesh' },
    },
  });
  respond({ text: 'Rajesh is listed as a reviewer [1].' });
  const search = vi.fn().mockResolvedValue({
    answer: 'Rajesh is listed as a reviewer [1].',
    citations: [{ id: 1 }],
  });
  await runAgent('please', search, { history });
  expect(search).toHaveBeenCalledWith('Mentions of Rajesh');
  for (const [, init] of fetchMock.mock.calls) {
    expect(init.body).toContain(history[0].answer);
    expect(init.body).toContain(history[0].question);
    expect(init.body).toContain('please');
  }
});
it.each(['list_tables', 'get_tables'])(
  'returns %s output without rewriting rows',
  async (name) => {
    respond({ ...call, functionCall: { name, args: {} } });
    const tables = vi.fn().mockResolvedValue(data);
    const docs = {
      list: async () => inventory.slice(0, 1),
      summarize: vi.fn(),
      tables,
    };
    const search = vi.fn();
    expect(await runAgent('Show tables', search, {}, docs)).toEqual(data);
    expect(tables).toHaveBeenCalledWith('abc.pdf', name === 'get_tables', {});
    expect(search).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  },
);
