import { Prisma } from '../../generated/prisma/client.js';

// Keep semantic evidence bounded, even when the table spans thousands of rows.
// The outer query scopes embedding e to the caller's active files.
export function evidenceMetadata(lexical: string) {
  return Prisma.sql`CASE WHEN e.chunk_type='TABLE' THEN
 e.metadata || jsonb_build_object('evidence',(
 SELECT string_agg(matches.data::text,chr(10) ORDER BY matches.row_number)
 FROM (SELECT r.row_number,r.data FROM document_table_rows r
 WHERE r.embedding_id=e.id
 ORDER BY ts_rank_cd(to_tsvector('simple',left(r.data::text,100000)),to_tsquery('simple',${lexical})) DESC,r.row_number
 LIMIT 30) matches
 )) ELSE e.metadata END`;
}
