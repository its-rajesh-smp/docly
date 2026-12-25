import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type {
  CatalogTable,
  FolderScope,
  PageInput,
  RetrievalHit,
  SearchInput,
  TableInput,
} from './retrieval.types.js';
import { searchTerms } from './utils/retrieval.util.js';

const chunkFields = {
  id: true,
  chunkIndex: true,
  chunkType: true,
  content: true,
  metadata: true,
  fileVersion: { select: { fileId: true, file: { select: { name: true } } } },
} satisfies Prisma.DocumentEmbeddingSelect;

type Chunk = Prisma.DocumentEmbeddingGetPayload<{ select: typeof chunkFields }>;

@Injectable()
export class RetrievalRepository {
  constructor(private readonly db: PrismaService) {}

  /**
   * Isolate pgvector ranking here because the Prisma schema marks embedding
   * unsupported. Keep lexical ranking in the same query to avoid loading
   * every document and spreadsheet cell into the API for each search.
   * @param scope Owner and folder verified by the chat service.
   * @param fileId Optional restriction within that folder.
   */
  private activeChunks(scope: FolderScope, fileId?: string) {
    return Prisma.sql`
      SELECT e.id, f.id AS "fileId", f.name AS "fileName",
             e.chunk_index AS "chunkIndex", e.chunk_type::text AS kind,
             e.content, e.metadata, e.embedding
      FROM document_embeddings e
      JOIN file_versions v ON v.id = e.file_version_id
      JOIN files f ON f.id = v.file_id
      WHERE e.user_id = ${scope.userId}::uuid
        AND e.folder_id = ${scope.folderId}::uuid
        AND v.is_active AND v.uploaded_at IS NOT NULL
        ${fileId ? Prisma.sql`AND f.id = ${fileId}::uuid` : Prisma.empty}
    `;
  }

  /**
   * Score values separately from their column names so a repeated header
   * cannot hide a matching value deep in a spreadsheet.
   * @param terms Sanitized query alternatives for structured cells.
   * @returns A lateral join that keeps one result per chunk.
   */
  private tableRows(terms: string) {
    const score = terms
      ? Prisma.sql`
      ts_rank_cd(jsonb_to_tsvector('simple', r.data, '["string","numeric"]'),
                 to_tsquery('simple', ${terms}))
    `
      : Prisma.sql`0::real`;

    return Prisma.sql`
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_object('rowNumber', n, 'data', data)
                         ORDER BY n) AS rows, max(score) AS best
        FROM (
          SELECT r.row_number AS n, r.data, ${score} AS score
          FROM document_table_rows r
          WHERE r.embedding_id = c.id
          ORDER BY score DESC, r.row_number
          LIMIT 10
        ) selected
      ) evidence ON true
    `;
  }

  /**
   * Fuse ranks because cosine distance and text relevance use different scales.
   * Exact terms in original cells can surface a table even if its summary
   * omitted them. Keyword lookup still works during an embedding outage.
   * @param scope Verified chat folder.
   * @param input Question and optional file or content filter.
   * @param vector Query embedding when available.
   * @returns Up to eight excerpts without stored vectors.
   */
  search(scope: FolderScope, input: SearchInput, vector?: number[]) {
    const terms = searchTerms(input.query);
    const distance = vector
      ? Prisma.sql`c.embedding <=> ${JSON.stringify(vector)}::vector`
      : Prisma.sql`NULL::float8`;

    const textScore = terms
      ? Prisma.sql`
      ts_rank_cd(to_tsvector('simple', concat_ws(' ', c.content,
        c.metadata->>'headingPath', c.metadata->>'columns', c."fileName")),
        to_tsquery('simple', ${terms}))
    `
      : Prisma.sql`0::real`;

    return this.db.$queryRaw<RetrievalHit[]>`
      WITH chunks AS (${this.activeChunks(scope, input.fileId)}),
      scores AS (
        SELECT c."fileId", c."fileName", c."chunkIndex", c.kind, c.content, c.metadata,
               coalesce(evidence.rows, '[]') AS rows, ${distance} AS distance,
               ${textScore} + coalesce(evidence.best, 0) AS relevance
        FROM chunks c
        ${this.tableRows(terms)}
        ${input.kind ? Prisma.sql`WHERE c.kind = ${input.kind}` : Prisma.empty}
      )
      SELECT "fileId", "fileName", "chunkIndex", kind, content, metadata, rows
      FROM scores
      WHERE distance IS NOT NULL OR relevance > 0
      ORDER BY
        (CASE WHEN distance IS NOT NULL THEN 1.0 / (60 + rank() OVER (ORDER BY distance)) ELSE 0 END
        + CASE WHEN relevance > 0 THEN 1.0 / (60 + rank() OVER (ORDER BY relevance DESC)) ELSE 0 END) DESC,
        relevance DESC, "fileId", "chunkIndex"
      LIMIT 8
    `;
  }

  /**
   * Prisma can filter page metadata directly. A table continuation also
   * belongs to the requested page even when its header lives earlier.
   * @param scope Verified owner and folder.
   * @param input File and page with an optional continuation offset.
   */
  async readPage(scope: FolderScope, input: PageInput) {
    const page = input.pageNumber;
    const chunks = await this.db.documentEmbedding.findMany({
      where: {
        ...this.active(scope, input.fileId),
        OR: [
          { metadata: { path: ['pageNumber'], equals: page } },
          {
            metadata: {
              path: ['sources'],
              array_contains: [{ pageNumber: page }],
            },
          },
        ],
      },
      orderBy: { chunkIndex: 'asc' },
      skip: input.offset ?? 0,
      take: 9,
      select: chunkFields,
    });

    return Promise.all(
      chunks.map(async (chunk) => {
        const metadata = chunk.metadata as RetrievalHit['metadata'];
        const range = metadata.sources?.find(
          (source) => source.pageNumber === page,
        );
        const rows =
          chunk.chunkType === 'TABLE'
            ? await this.rows(
                chunk.id,
                range?.rowOffset ?? 0,
                Math.min(10, range?.rowCount ?? 10),
              )
            : [];

        return this.hit(chunk, rows);
      }),
    );
  }

  /**
   * Read a contiguous range within one active table.
   * @param scope Verified chat folder.
   * @param input File, chunk position and starting row.
   */
  async readTable(scope: FolderScope, input: TableInput) {
    const chunk = await this.db.documentEmbedding.findFirst({
      where: {
        ...this.active(scope, input.fileId),
        chunkType: 'TABLE',
        chunkIndex: input.chunkIndex,
      },
      select: chunkFields,
    });

    if (!chunk) return [];

    const rows = await this.rows(chunk.id, (input.startRow ?? 1) - 1, 10);

    return [this.hit(chunk, rows)];
  }

  /**
   * Resolve table numbers in ingestion order within one completed version.
   * @param scope Verified chat folder.
   * @param fileId File selected by the agent.
   */
  async catalog(scope: FolderScope, fileId: string) {
    const version = await this.db.fileVersion.findFirst({
      where: { ...scope, fileId, isActive: true, uploadedAt: { not: null } },
      select: {
        file: { select: { name: true } },
        embeddings: {
          where: { chunkType: 'TABLE' },
          orderBy: { chunkIndex: 'asc' },
          select: { id: true, chunkIndex: true, metadata: true },
        },
      },
    });

    if (!version) return null;

    const fileName = version.file.name;
    const tables = version.embeddings.map<CatalogTable>((entry, index) => ({
      ...entry,
      fileId,
      fileName,
      tableNumber: index + 1,
      metadata: entry.metadata as RetrievalHit['metadata'],
    }));

    return { fileName, fileId, tables };
  }

  /**
   * Page by the indexed row number so large tables can be processed in batches.
   * @param embeddingId Table ID resolved from a scoped catalog or chunk.
   * @param after Last consumed row number, zero at the beginning.
   * @param take Maximum rows to read in this batch.
   */
  async rows(embeddingId: string, after: number, take: number) {
    const records = await this.db.documentTableRow.findMany({
      where: {
        embeddingId,
        rowNumber: { gt: after },
        embedding: {
          fileVersion: { isActive: true, uploadedAt: { not: null } },
        },
      },
      select: { rowNumber: true, data: true },
      orderBy: { rowNumber: 'asc' },
      take,
    });

    return records as RetrievalHit['rows'];
  }

  /**
   * Keep direct lookup scopes aligned with the vector search boundary.
   * @param scope Verified chat folder.
   * @param fileId Requested file in this folder.
   */
  private active(scope: FolderScope, fileId: string) {
    return {
      ...scope,
      fileVersion: { fileId, isActive: true, uploadedAt: { not: null } },
    };
  }

  /**
   * Normalize Prisma results to the same evidence shape used by search.
   * @param chunk Selected fields without the unsupported vector column.
   * @param rows Original table rows for this excerpt.
   */
  private hit(chunk: Chunk, rows: RetrievalHit['rows']): RetrievalHit {
    const { fileId, file } = chunk.fileVersion;

    return {
      fileId,
      fileName: file.name,
      chunkIndex: chunk.chunkIndex,
      kind: chunk.chunkType,
      content: chunk.content,
      metadata: chunk.metadata as RetrievalHit['metadata'],
      rows,
    };
  }

  /**
   * Resolve the image from the active file instead of accepting an object
   * key from model input or earlier turns.
   * @param scope Verified owner and folder.
   * @param input Image reference returned by search.
   */
  image(scope: FolderScope, input: Pick<TableInput, 'fileId' | 'chunkIndex'>) {
    return this.db.documentEmbedding.findFirst({
      where: {
        ...this.active(scope, input.fileId),
        chunkType: 'IMAGE',
        chunkIndex: input.chunkIndex,
      },
      select: { ...chunkFields, fileVersionId: true },
    });
  }
}
