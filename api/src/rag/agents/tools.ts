import { tableQuery } from '../retrieval/table-query.js';
import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import { tableFilter } from '../ingestion/document-tables.js';
import type { Session } from './session.js';
import { documentActions } from './documents.js';
import { createSearch, lookup } from './search.js';

/** Expose only the capabilities supported by the current folder. */
export function createTools<T>(session: Session<T>): ToolSet {
  const { documents, question } = session;
  const { resolveFile, readTables, listFiles, summarize } =
    documentActions(session);
  const retrieve = createSearch(session, resolveFile);
  const flexibleLookup = lookup.extend({
    query: lookup.shape.query.default(question),
  });
  return {
    ...(documents?.catalog && documents.tables
      ? {
          describe_tables: tool({
            description:
              'Get table numbers, column names and row counts before querying.',
            inputSchema: tableFilter.pick({ fileName: true }),
            execute: async ({ fileName }) => {
              const file = await resolveFile(fileName);
              return 'status' in file ? file : documents.catalog!(file.name);
            },
          }),
          query_table: tool({
            description:
              'Query one structured table. Use exact column names. eq compares text, inequalities use numbers. For rows with numeric order specify column. Count counts rows.',
            inputSchema: tableQuery,
            execute: async (q) => {
              const file = await resolveFile(q.fileName);
              if ('status' in file) return file;
              if (session.finished() || session.state.searchSteps)
                return { status: 'Already answered' };
              session.status('Querying table');
              const result = await documents.tables!(
                file.name,
                true,
                { tableNumber: q.tableNumber },
                q,
              );
              if (!result)
                return {
                  status: 'Check table number, columns and numeric filters',
                };
              session.state.result = result;
              session.state.tableRequested = true;
              return { status: 'ready' };
            },
          }),
        }
      : {}),
    calculate_from_documents: tool({
      description:
        'Retrieve and verify two document values, then compute the requested result with exact decimal arithmetic. For two operands only. Use query_table for aggregations.',
      inputSchema: flexibleLookup.pick({
        query: true,
        queries: true,
        fileName: true,
      }),
      execute: (args) => retrieve({ ...args, calculate: true }),
    }),
    gather_evidence: tool({
      description:
        'Retrieve multiple independent facts before answering one question.',
      inputSchema: lookup
        .pick({ query: true, queries: true, fileName: true })
        .partial({ query: true })
        .required({ queries: true }),
      execute: (args) => retrieve({ ...args, query: args.query ?? question }),
    }),
    ...(documents?.tables
      ? {
          list_tables: tool({
            description:
              'Get the exact extracted table count and page list for one file.',
            inputSchema: tableFilter.pick({ fileName: true }),
            execute: (filter) => readTables(false, filter),
          }),
          get_tables: tool({
            description:
              'Show original table rows and exact count. Includes all tables by default.',
            inputSchema: tableFilter,
            execute: (filter) => readTables(true, filter),
          }),
        }
      : {}),
    ...(documents
      ? {
          list_files: tool({
            description:
              'Read the live file count and file metadata in this folder.',
            inputSchema: z.object({}),
            execute: listFiles,
          }),
          summarize_document: tool({
            description:
              'Give an overview of a specific file, or the only file in the current folder.',
            inputSchema: z.object({
              fileName: z.string().trim().max(255).optional(),
            }),
            execute: ({ fileName }) => summarize(fileName),
          }),
        }
      : {}),

    search_folder: tool({
      description:
        'Search selected documents for a grounded answer. Preserve identifiers and constraints.',
      inputSchema: flexibleLookup,
      execute: retrieve,
    }),
    search_table: tool({
      description:
        'Find a specific table row or column value using the ledger title and exact row and column labels.',
      inputSchema: flexibleLookup.omit({ kind: true }),
      execute: (args) => retrieve({ ...args, kind: 'table' }),
    }),
    read_page: tool({
      description:
        'Read evidence on an explicitly numbered page of a document.',
      inputSchema: flexibleLookup.required({ pageNumber: true }),
      execute: retrieve,
    }),
  };
}
