import { z } from 'zod';
import {
  namedFiles,
  explicitPage,
  requestedPages,
} from '../retrieval/search-scope.js';
import type { Session } from './session.js';
import type { documentActions } from './documents.js';

export const lookup = z.object({
  query: z.string().trim().min(1).max(2000),
  fileName: z.string().trim().min(1).max(255).optional(),
  pageNumber: z.number().int().positive().max(2147483647).optional(),
  queries: z.array(z.string().trim().min(1).max(500)).min(1).max(4).optional(),
  kind: z.enum(['image', 'table']).optional(),
});

/** Keep the original document and page scope across alternative search phrases. */
export function createSearch(
  { question, search, options, documents, state, files, status }: Session,
  resolveFile: ReturnType<typeof documentActions>['resolveFile'],
) {
  const retrieve = async ({
    query,
    fileName,
    pageNumber,
    kind,
    queries,
    calculate,
  }: z.infer<typeof lookup> & { calculate?: boolean }) => {
    options.signal?.throwIfAborted();
    if (
      state.tableRequested ||
      state.summaryRequested ||
      state.result ||
      state.unavailable ||
      state.searchSteps >= 3
    )
      return { status: 'Use the existing result' };
    state.searchSteps++;
    if (state.attempts.has(query.toLowerCase()))
      return { evidence: false, reason: 'Use a different search phrase' };
    state.originalSearch ||= query;
    state.attempts.add(query.toLowerCase());
    status(
      state.attempts.size === 1
        ? 'Searching files'
        : 'Retrying search (' + state.attempts.size + '/3)',
    );

    if (documents && !state.locked) {
      const rows = await files();
      state.emptyFolder = rows.length === 0;
      let targets = namedFiles(question, rows);
      if (targets && !targets.length) {
        if (fileName) {
          const match = await resolveFile(fileName);
          targets = 'status' in match ? null : [match];
        } else targets = namedFiles(query, rows);
      }
      if (!targets || targets.some((t) => !t.id)) {
        state.unavailable = true;
        return {
          status: rows.length
            ? 'Requested file unavailable, pending or ambiguous. Explain that its contents cannot be verified and ask for clarification.'
            : 'No files in this folder. State that the requested file could not be found and its contents cannot be verified.',
        };
      }
      const pages = requestedPages(question);
      state.locked = {
        ...(pages.length > 1 ? { pages } : {}),
        ...(queries ? { queries } : {}),
        ...(calculate ? { calculate: true } : {}),
        fileIds: targets.map((t) => t.id!),
        pageNumber: explicitPage(question) ?? pageNumber,
        kind,
      };
    }

    if (state.locked && queries) state.locked.queries = queries;
    if (state.locked && calculate) state.locked.calculate = true;
    try {
      state.result = state.locked
        ? await search(query, state.locked)
        : await search(query);
    } catch (error) {
      state.failed = true;
      throw error;
    }
    if (!state.result && !documents?.verified) status('Checking evidence');
    return state.result
      ? { answer: state.result.answer }
      : {
          evidence: false,
          status: 'Search completed. No matching evidence for this question.',
        };
  };
  return retrieve;
}
