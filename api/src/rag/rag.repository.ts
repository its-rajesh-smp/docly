import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type {
  ChunkBatch,
  FolderScope,
  IndexedChunk,
  SearchResult,
  VersionScope,
} from './rag.types.js';
import { prepareChunkBatch } from './utils/rag.util.js';

const EMBEDDING_BATCH_SIZE = 100;
const TABLE_ROW_BATCH_SIZE = 500;

@Injectable()
export class RagRepository {
  constructor(private readonly db: PrismaService) {}

  /**
   * Ranks text and table chunks by cosine distance within active uploads.
   * @param scope Authenticated owner and folder from the thread.
   * @param vector Query embedding produced by the document embedding model.
   * @param fileId Optional file to search within the folder.
   * @param tablesOnly Restrict the search to extracted table content.
   */
  search(
    scope: FolderScope,
    vector: number[],
    fileId?: string,
    tablesOnly = false,
  ) {
    const kinds = tablesOnly
      ? Prisma.sql`'TABLE'`
      : Prisma.sql`'TEXT', 'TABLE'`;

    const fileFilter = fileId
      ? Prisma.sql`AND v.file_id = ${fileId}::uuid`
      : Prisma.empty;

    return this.db.$queryRaw<SearchResult[]>`
      SELECT v.file_id AS "fileId", f.name, e.chunk_index AS "chunkIndex",
             e.content, e.metadata
      FROM document_embeddings e
      JOIN file_versions v ON v.id = e.file_version_id
      JOIN files f ON f.id = v.file_id
      WHERE e.user_id = ${scope.userId}::uuid
        AND e.folder_id = ${scope.folderId}::uuid
        AND v.is_active AND v.uploaded_at IS NOT NULL
        AND e.chunk_type IN (${kinds})
        ${fileFilter}
      ORDER BY e.embedding <=> ${JSON.stringify(vector)}::vector, v.file_id, e.chunk_index
      LIMIT 8
    `;
  }

  /**
   * Looks up the active document passage cited by a calculation.
   * @param scope Verified thread owner and folder.
   * @param fileId Source document ID.
   * @param chunkIndex Position returned by a search or page read.
   */
  findPassage(scope: FolderScope, fileId: string, chunkIndex: number) {
    return this.db.documentEmbedding.findFirst({
      where: {
        userId: scope.userId,
        folderId: scope.folderId,
        chunkIndex,
        fileVersion: { fileId, isActive: true, uploadedAt: { not: null } },
        chunkType: { in: ['TEXT', 'TABLE'] },
      },
      select: {
        content: true,
        metadata: true,
        fileVersion: { select: { file: { select: { name: true } } } },
      },
    });
  }

  /**
   * Reads a bounded section of a page in source order without semantic ranking.
   * @param scope Authenticated owner and folder from the thread.
   * @param fileId File whose active version contains the page.
   * @param pageNumber One-based PDF page number.
   * @param limit Maximum number of chunks to retrieve.
   */
  readPage(
    scope: FolderScope,
    fileId: string,
    pageNumber: number,
    limit: number,
  ) {
    return this.db.documentEmbedding.findMany({
      where: {
        ...scope,
        fileVersion: { fileId, isActive: true, uploadedAt: { not: null } },
        chunkType: { in: ['TEXT', 'TABLE'] },
        metadata: { path: ['pageNumber'], equals: pageNumber },
      },
      select: {
        content: true,
        chunkIndex: true,
        fileVersion: { select: { file: { select: { name: true } } } },
      },
      orderBy: { chunkIndex: 'asc' },
      take: limit,
    });
  }

  /**
   * Writes pgvector batches and links structured rows to their table embeddings.
   * @param scope Owner, folder and file version for every chunk.
   * @param chunks Ordered document chunks with 768-dimensional vectors.
   * @param tx File completion transaction.
   */
  async store(
    scope: VersionScope,
    chunks: IndexedChunk[],
    tx: Prisma.TransactionClient,
  ) {
    for (let start = 0; start < chunks.length; start += EMBEDDING_BATCH_SIZE) {
      const batch = chunks.slice(start, start + EMBEDDING_BATCH_SIZE);
      const { embeddings, rows } = prepareChunkBatch(batch, start);

      // Each table row references an embedding, so insert the parent records first.
      await this.insertEmbeddings(scope, embeddings, tx);
      await this.insertTableRows(rows, tx);
    }
  }

  /**
   * Uses parameterized SQL because Prisma cannot write the pgvector column.
   * @param scope Owner, folder and version shared by the batch.
   * @param embeddings Prepared vectors with their source content and metadata.
   * @param tx File completion transaction.
   */
  private async insertEmbeddings(
    scope: VersionScope,
    embeddings: ChunkBatch['embeddings'],
    tx: Prisma.TransactionClient,
  ) {
    const { userId, folderId, versionId } = scope;

    const values = embeddings.map(
      (chunk) => Prisma.sql`(
      ${chunk.id}::uuid, ${versionId}::uuid, ${userId}::uuid, ${folderId}::uuid,
      ${chunk.chunkIndex}, ${chunk.kind}::"ChunkType", ${chunk.content},
      ${JSON.stringify(chunk.metadata)}::jsonb, ${JSON.stringify(chunk.embedding)}::vector
    )`,
    );

    await tx.$executeRaw`
      INSERT INTO document_embeddings (
        id, file_version_id, user_id, folder_id, chunk_index,
        chunk_type, content, metadata, embedding
      ) VALUES ${Prisma.join(values)}
    `;
  }

  /**
   * Inserts structured rows after their parent embeddings have been stored.
   * @param rows Table rows with their assigned embedding IDs.
   * @param tx File completion transaction.
   */
  private async insertTableRows(
    rows: ChunkBatch['rows'],
    tx: Prisma.TransactionClient,
  ) {
    for (let start = 0; start < rows.length; start += TABLE_ROW_BATCH_SIZE) {
      await tx.documentTableRow.createMany({
        data: rows.slice(start, start + TABLE_ROW_BATCH_SIZE),
      });
    }
  }
}
