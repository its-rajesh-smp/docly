import { z } from 'zod';
import { explicitPage } from '../retrieval/search-scope.js';
import { documentActions } from './documents.js';
import type { Session } from './session.js';

const catalog = z.array(
  z.object({
    pageNumber: z.number().nullish(),
    tableNumber: z.number(),
    columns: z.array(z.string()),
    rowCount: z.number(),
  }),
);

export async function explicitSum<T>(session: Session<T>) {
  const { question, documents, options } = session;
  const page = explicitPage(question);
  if (!page || !documents?.catalog || !documents.tables) return;
  const total = question.match(
    /\bsum all (?:([1-9]\d*) [\w-]+ )?in the ([\w -]+?) column[.?!]?\s*$/i,
  );
  const pair = question.match(
    /\badd ([\w -]+?) for ([a-z]+ \d+) and ([a-z]+ \d+)[.?!]?\s*$/i,
  );
  const column = total?.[2] ?? pair?.[1];
  if (!column) return;
  const file = await documentActions(session).resolveFile();
  if ('status' in file) return;
  const parsed = catalog.safeParse(await documents.catalog(file.name));
  const matches = parsed.data?.filter(
    (t) =>
      t.pageNumber === page &&
      t.columns.some((c) => c.toLowerCase() === column.toLowerCase()),
  );
  if (matches?.length !== 1) return;
  const table = matches[0];
  const { tableNumber, columns } = table;
  options.signal?.throwIfAborted();
  session.status('Querying table');
  return documents.tables(
    file.name,
    true,
    { tableNumber, pageNumber: page },
    {
      tableNumber,
      operation: 'sum',
      column: columns.find((c) => c.toLowerCase() === column.toLowerCase()),
      labels: pair ? [pair[2], pair[3]] : undefined,
      expectedRows: pair ? 2 : total?.[1] ? Number(total[1]) : table.rowCount,
    },
  );
}
