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
  return {
    calculate_from_documents: tool({
      description:
        'Retrieve and verify two document values, then compute the requested result with exact decimal arithmetic. Use for any derived figure.',
      inputSchema: lookup.pick({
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
      inputSchema: lookup,
      execute: retrieve,
    }),
    search_table: tool({
      description:
        'Find a specific table row or column value using the ledger title and exact row and column labels.',
      inputSchema: lookup.omit({ kind: true }),
      execute: (args) => retrieve({ ...args, kind: 'table' }),
    }),
    read_page: tool({
      description:
        'Read evidence on an explicitly numbered page of a document.',
      inputSchema: lookup.required({ pageNumber: true }),
      execute: retrieve,
    }),
  };
}
