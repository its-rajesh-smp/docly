CREATE EXTENSION IF NOT EXISTS vector;

CREATE TYPE "ChunkType" AS ENUM ('TEXT', 'TABLE', 'IMAGE');

CREATE TABLE "document_embeddings" (
    "id" UUID NOT NULL PRIMARY KEY,
    "file_id" UUID NOT NULL,
    "page_number" INTEGER NOT NULL,
    "chunk_index" INTEGER NOT NULL,
    "chunk_type" "ChunkType" NOT NULL,
    "content" TEXT NOT NULL,
    "token_count" INTEGER NOT NULL,
    "metadata" JSONB NOT NULL,
    "model" TEXT,
    "embedding" vector(768),
    CONSTRAINT "document_embeddings_file_id_page_number_fkey"
        FOREIGN KEY ("file_id", "page_number")
        REFERENCES "document_pages"("file_id", "page_number")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "document_embeddings_file_id_chunk_index_key"
    ON "document_embeddings"("file_id", "chunk_index");
CREATE INDEX "document_embeddings_file_id_page_number_idx"
    ON "document_embeddings"("file_id", "page_number");
