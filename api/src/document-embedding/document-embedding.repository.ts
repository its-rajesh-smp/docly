import { Injectable } from '@nestjs/common';
import type { FileVersion, Prisma } from '../generated/prisma/client.js';
import type { EmbeddedPart } from '../rag/rag.types.js';

@Injectable()
export class DocumentEmbeddingRepository {
  /**
   * Uses parameterized SQL because Prisma's createMany cannot write pgvector columns.
   * @param version File version and ownership identifiers shared by all rows.
   * @param embeddings One batch of vectors with their source metadata.
   * @param tx Transaction that also records the version's completion.
   * @throws If PostgreSQL rejects any vector or its version reference.
   */
  async insertBatch(
    version: Pick<FileVersion, 'id' | 'userId' | 'folderId'>,
    embeddings: (EmbeddedPart & { id: string })[],
    tx: Prisma.TransactionClient,
  ) {
    // Keep full table data out of the vector insert, especially for large spreadsheets.
    const batch = JSON.stringify(
      embeddings.map(({ table: _table, ...part }) => part),
    );

    await tx.$executeRaw`
      INSERT INTO document_embeddings (
        id, file_version_id, user_id, folder_id, chunk_index,
        chunk_type, content, metadata, embedding
      )
      SELECT id, ${version.id}::uuid, ${version.userId}::uuid,
        ${version.folderId}::uuid, "chunkIndex", "chunkType"::"ChunkType",
        content, metadata, embedding::vector
      FROM jsonb_to_recordset(${batch}::jsonb) AS part(
        id uuid, "chunkIndex" integer, "chunkType" text, content text,
        metadata jsonb, embedding text
      )
    `;
  }
}
