import { PrismaService } from '../database/prisma.service.js';

export interface Source {
  fileId: string;
  name: string;
  locator: string;
  content: string;
}

/** Retrieve exact codes first, then fill the remaining slots by cosine distance. */
export function retrieve(
  db: PrismaService,
  userId: string,
  folderId: string,
  question: string,
  vector: number[],
  full = false,
) {
  // One extra row detects overflow without sending a partial set to Gemini.
  if (full)
    return db.$queryRaw<Source[]>`
    SELECT c."fileId", f.name, c.locator, c.content
    FROM chunks c JOIN files f ON f.id=c."fileId"
    JOIN folders d ON d.id=f."folderId"
    WHERE d.id=${folderId}::uuid AND d."userId"=${userId}::uuid AND f."indexStatus"='READY'
    ORDER BY f.name,c."fileId",c.position LIMIT 41
  `;
  return db.$queryRaw<Source[]>`
    WITH scoped AS NOT MATERIALIZED (
      SELECT c."fileId", c.position, f.name, c.locator, c.content, c.identifiers,
             c.embedding <=> ${JSON.stringify(vector)}::vector AS distance
      FROM chunks c
      JOIN files f ON f.id = c."fileId"
      JOIN folders d ON d.id = f."folderId"
      WHERE d.id = ${folderId}::uuid AND d."userId" = ${userId}::uuid
        AND f."indexStatus" = 'READY'
    ), codes AS MATERIALIZED (
      SELECT docly_identifiers(${question}) AS ids
    ), exact AS MATERIALIZED (
      SELECT s.* FROM scoped s
      WHERE cardinality((SELECT ids FROM codes)) > 0
        AND s.identifiers && (SELECT ids FROM codes)
      ORDER BY distance, "fileId", position LIMIT 8
    ), candidates AS (
      SELECT "fileId", name, locator, content, distance, 0 AS priority FROM exact
      UNION ALL
      (SELECT s."fileId", s.name, s.locator, s.content, s.distance, 1 AS priority
       FROM scoped s
       WHERE NOT EXISTS (
         SELECT 1 FROM exact e WHERE e."fileId"=s."fileId" AND e.position=s.position
       )
       ORDER BY s.distance LIMIT (SELECT 8-count(*) FROM exact))
    )
    SELECT "fileId", name, locator, content FROM candidates ORDER BY priority, distance
  `;
}
