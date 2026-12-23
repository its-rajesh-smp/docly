import type { TableQuery } from '../retrieval/table-query.js';
import type { Result } from '../rag.types.js';
import type { SearchScope } from '../retrieval/search-scope.js';
import type { TableFilter } from '../ingestion/document-tables.js';

export type Search = (
  query: string,
  scope?: SearchScope,
) => Promise<Result | null>;
export interface Documents {
  verified?: boolean;
  list: () => Promise<
    { id?: string; name: string; size: number; ready: boolean }[]
  >;
  catalog?: (name: string) => Promise<unknown>;
  tables?: (
    name: string,
    show: boolean,
    filter: TableFilter,
    query?: TableQuery,
  ) => Promise<Result | null>;
  summarize: (name: string) => Promise<Result | null>;
}
