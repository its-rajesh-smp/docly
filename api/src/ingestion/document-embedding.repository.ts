import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class DocumentEmbeddingRepository {
  constructor(private readonly db: PrismaService) {}

  /**
   * Save the text with its source page before calling Gemini.
   * @param chunks New chunks with IDs assigned by this ingestion run.
   * @param tx Transaction that replaces the file's pages and their old chunks.
   */
  async insert(
    chunks: Prisma.DocumentEmbeddingCreateManyInput[],
    tx: Prisma.TransactionClient,
  ) {
    if (!chunks.length) return;

    await tx.documentEmbedding.createMany({ data: chunks });
  }

  /**
   * Image and table analysis run after the pages are saved. Check that a newer run
   * hasn't replaced them, then keep that page in place until the insert finishes.
   * @param pageId First page ID assigned by the original transaction.
   * @param chunks Image and table chunks from that run.
   * @returns Whether these pages still belong to the current extraction.
   */
  async insertForCurrentPages(
    pageId: string,
    chunks: Prisma.DocumentEmbeddingCreateManyInput[],
  ) {
    return this.db.$transaction(async (tx) => {
      const pages = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM document_pages WHERE id = ${pageId}::uuid FOR KEY SHARE
      `;

      if (!pages.length) return false;

      await this.insert(chunks, tx);

      return true;
    });
  }

  /**
   * Save one batch of vectors. IDs from an older run cannot update newer chunks.
   * @param model Gemini model used to generate these vectors.
   * @param rows Chunk IDs paired with validated vectors.
   */
  async saveVectors(model: string, rows: { id: string; vector: number[] }[]) {
    if (!rows.length) return;

    // Prisma cannot write pgvector columns through its generated update method.
    const values = rows.map(
      ({ id, vector }) =>
        Prisma.sql`(${id}::uuid, ${JSON.stringify(vector)}::vector)`,
    );

    await this.db.$executeRaw`
      UPDATE document_embeddings AS chunk
      SET embedding = batch.embedding, model = ${model}
      FROM (VALUES ${Prisma.join(values)}) AS batch(id, embedding)
      WHERE chunk.id = batch.id
    `;
  }
}
