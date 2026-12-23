import type { Session } from './session.js';
import { namedFiles, explicitPage } from '../retrieval/search-scope.js';
import type { TableFilter } from '../ingestion/document-tables.js';

export function documentActions({
  question,
  options,
  documents,
  state,
  files,
  status,
}: Session) {
  async function resolveFile(fileName?: string) {
    const rows = await files();
    state.emptyFolder = rows.length === 0;
    if (!rows.length)
      return {
        status:
          'No files in this folder. The requested document cannot be verified.',
      };
    const named = namedFiles(question, rows);
    if (!named || named.length > 1)
      return {
        status:
          'Missing, pending or ambiguous document. Ask for clarification.',
      };
    fileName = named[0]?.name ?? fileName;
    const exact = rows.filter((f) => f.name === fileName);
    const matches = !fileName
      ? rows
      : exact.length
        ? exact
        : rows.filter((f) => f.name.toLowerCase() === fileName.toLowerCase());
    if (matches.length !== 1)
      return {
        status: matches.length ? 'ambiguous' : 'not found',
        available: rows.map((f) => f.name),
      };
    const file = matches[0];
    if (!file.ready) return { status: 'pending', fileName: file.name };

    return file;
  }

  const readTables = async (show: boolean, filter: TableFilter) => {
    if (state.summaryRequested || state.searchSteps || state.tableRequested)
      return { status: 'One document request per step' };
    state.tableRequested = true;
    status(show ? 'Reading tables' : 'Counting tables');
    const file = await resolveFile(filter.fileName);
    if ('status' in file) return file;
    options.signal?.throwIfAborted();
    state.result = await documents!.tables!(
      file.name,
      show,
      explicitPage(question)
        ? { ...filter, pageNumber: explicitPage(question) }
        : filter,
    );
    return { status: state.result ? 'ready' : 'Document unavailable' };
  };

  async function listFiles() {
    status('Listing files');
    const rows = await files();
    state.emptyFolder = rows.length === 0;
    options.onInventory?.(rows.flatMap((row) => (row.id ? [row.id] : [])));
    status('Preparing answer');
    return {
      total: rows.length,
      ready: rows.filter((f) => f.ready).length,
      files: rows.map(({ name, size, ready }) => ({
        name,
        size,
        ready,
      })),
    };
  }
  async function summarize(fileName?: string) {
    if (state.tableRequested || state.summaryRequested || state.searchSteps)
      return { status: 'Only one document overview per request' };
    state.summaryRequested = true;
    status('Checking files');
    const file = await resolveFile(fileName);
    if ('status' in file) return file;
    options.signal?.throwIfAborted();
    status('Reading summary for ' + file.name);
    state.result = await documents!.summarize(file.name);
    return state.result
      ? { answer: state.result.answer, fileName: file.name }
      : {
          status: 'No saved summary available for this file',
          fileName: file.name,
        };
  }
  return { resolveFile, readTables, listFiles, summarize };
}
