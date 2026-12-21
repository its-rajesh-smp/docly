import type { ChatOptions, Result } from '../rag.types.js';
import type { SearchScope } from '../retrieval/search-scope.js';
import type { Documents, Search } from './agent.types.js';

/** Each turn owns its inventory cache, search budget and evidence. */
export function createSession<T>(
  question: string,
  search: Search<T>,
  options: ChatOptions,
  documents?: Documents<T>,
) {
  const state = {
    summaryRequested: false,
    tableRequested: false,
    searchSteps: 0,
    attempts: new Set<string>(),
    originalSearch: '',
    result: null as Result<T> | null,
    locked: undefined as SearchScope | undefined,
    emptyFolder: false,
    unavailable: false,
    failed: false,
  };

  let inventory: ReturnType<Documents<T>['list']> | undefined;
  function files() {
    if (!documents) throw new Error('Document listing is unavailable');
    return (inventory ??= documents.list());
  }

  const status = (value: string) => options.emit?.('status', value);
  const finished = () =>
    state.failed ||
    state.unavailable ||
    state.tableRequested ||
    state.summaryRequested ||
    !!state.result ||
    state.searchSteps >= 3;

  return {
    question,
    search,
    options,
    documents,
    state,
    files,
    status,
    finished,
  };
}

export type Session<T> = ReturnType<typeof createSession<T>>;
