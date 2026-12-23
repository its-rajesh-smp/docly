import { v4 as uuidv4 } from 'uuid';
import type { Prisma } from '../generated/prisma/client.js';
import type { RagService } from '../rag/rag.service.js';

type Ingestion = Awaited<ReturnType<RagService['process']>>;

export async function storeChunks(
  tx: Prisma.TransactionClient,
  { id, userId, folderId }: { id: string; userId: string; folderId: string },
  { rows, tables }: Pick<Ingestion, 'rows' | 'tables'>,
) {
  // Assign embedding IDs before batching so table rows can reference them directly.
  const chunks = rows.map((row) => ({ ...row, id: uuidv4() }));
  for (let i = 0; i < chunks.length; i += 100) {
    const batch = JSON.stringify(chunks.slice(i, i + 100));
    await tx.$executeRaw`INSERT INTO document_embeddings
          (id,file_version_id,user_id,folder_id,chunk_index,chunk_type,content,metadata,embedding)
          SELECT id,${id}::uuid,${userId}::uuid,${folderId}::uuid,position,
            upper(kind)::"ChunkType",content,metadata,embedding::vector
          FROM jsonb_to_recordset(${batch}::jsonb)
          AS r(id uuid,position integer,kind text,content text,metadata jsonb,embedding text)`;
  }
  for (const { position, data } of tables) {
    const embeddingId = chunks[position].id;
    for (let start = 0; start < data.length; start += 500) {
      await tx.documentTableRow.createMany({
        data: data.slice(start, start + 500).map((row, index) => ({
          embeddingId,
          rowNumber: start + index + 1,
          data: row,
        })),
      });
    }
  }
}
