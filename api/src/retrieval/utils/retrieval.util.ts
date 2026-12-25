import type { RetrievalHit } from '../retrieval.types.js';

/**
 * Keep user punctuation out of PostgreSQL's query syntax. Matching any term
 * lets a short identifier surface even in a long natural-language question.
 * @param query Standalone question or keywords supplied by the agent.
 * @returns A bounded list of alternatives for the simple text dictionary.
 */
export function searchTerms(query: string) {
  const tokens = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

  return [...new Set(tokens)].slice(0, 48).join(' | ');
}

/**
 * Return only evidence the model can use. Internal metadata includes S3 keys,
 * and a single spreadsheet row can otherwise exhaust the model context.
 * @param hit Indexed passage with a bounded selection of original rows.
 * @param pageNumber Requested page when reading a continued table.
 */
export function excerpt(hit: RetrievalHit, pageNumber?: number) {
  const { fileId, fileName, chunkIndex, kind, content, metadata } = hit;
  const { sheetName, headingPath, columns, rowCount, sources } = metadata;

  const rows = hit.rows.map(({ rowNumber, data }) => {
    // Merged tables use zero-based offsets while stored rows start at one.
    const source = sources?.find(
      ({ rowOffset, rowCount }) =>
        rowNumber > rowOffset && rowNumber <= rowOffset + rowCount,
    );

    const cells = JSON.stringify(data);

    return {
      rowNumber,
      pageNumber: source?.pageNumber ?? metadata.pageNumber,
      data: cells.length > 2000 ? cells.slice(0, 2000) + '… [truncated]' : data,
    };
  });

  return {
    fileId,
    fileName,
    chunkIndex,
    kind,
    pageNumber: pageNumber ?? metadata.pageNumber,
    sheetName,
    headingPath,
    content:
      content.length > 4000
        ? content.slice(0, 4000) + '… [truncated]'
        : content,
    ...(kind === 'TABLE' && {
      columns: columns?.slice(0, 100),
      rowCount,
      rows,
      partial: rows.length < (rowCount ?? 0),
      tableStartsOnPage: metadata.pageNumber,
    }),
  };
}
