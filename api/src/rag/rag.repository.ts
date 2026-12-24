import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { ChunkBatch, IndexedChunk, VersionScope } from './rag.types.js';
import { prepareChunkBatch } from './utils/rag.util.js';

const EMBEDDING_BATCH_SIZE = 100;
const TABLE_ROW_BATCH_SIZE = 500;

@Injectable()
export class RagRepository {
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
