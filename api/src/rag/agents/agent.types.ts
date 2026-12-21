import type { Result } from '../rag.types.js';
import type { SearchScope } from '../retrieval/search-scope.js';
import type { TableFilter } from '../ingestion/document-tables.js';

export type Search<T> = (
  query: string,
  scope?: SearchScope,
) => Promise<Result<T> | null>;
export interface Documents<T> {
  verified?: boolean;
  list: () => Promise<
    { id?: string; name: string; size: number; ready: boolean }[]
  >;
  tables?: (
    name: string,
    show: boolean,
    filter: TableFilter,
  ) => Promise<Result<T> | null>;
  summarize: (name: string) => Promise<Result<T> | null>;
}
