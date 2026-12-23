CREATE EXTENSION IF NOT EXISTS vector;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "MessageRole" AS ENUM ('HUMAN', 'AI');

-- CreateEnum
CREATE TYPE "ChunkType" AS ENUM ('TEXT', 'TABLE', 'IMAGE');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "folders" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" VARCHAR(500) NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "folders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "files" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "folder_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "file_versions" (
    "id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "folder_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "s3_key" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "summary" TEXT,
    "uploaded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "file_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_threads" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "folder_id" UUID NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" UUID NOT NULL,
    "thread_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "folder_id" UUID NOT NULL,
    "role" "MessageRole" NOT NULL,
    "body" TEXT NOT NULL,
    "order_index" INTEGER NOT NULL,
    "source_file_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
    "is_outdated" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_feedback" (
    "id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "is_positive" BOOLEAN NOT NULL,
    "feedback" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_embeddings" (
    "id" UUID NOT NULL,
    "file_version_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "folder_id" UUID NOT NULL,
    "chunk_index" INTEGER NOT NULL,
    "chunk_type" "ChunkType" NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "embedding" vector(768) NOT NULL,

    CONSTRAINT "document_embeddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_table_rows" (
    "id" UUID NOT NULL,
    "embedding_id" UUID NOT NULL,
    "row_number" INTEGER NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "document_table_rows_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "folders_user_id_created_at_idx" ON "folders"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "folders_id_user_id_key" ON "folders"("id", "user_id");

-- CreateIndex
CREATE INDEX "files_user_id_folder_id_idx" ON "files"("user_id", "folder_id");

-- CreateIndex
CREATE UNIQUE INDEX "files_id_user_id_folder_id_key" ON "files"("id", "user_id", "folder_id");

-- CreateIndex
CREATE UNIQUE INDEX "file_versions_s3_key_key" ON "file_versions"("s3_key");

-- CreateIndex
CREATE INDEX "file_versions_user_id_folder_id_is_active_idx" ON "file_versions"("user_id", "folder_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "file_versions_id_user_id_folder_id_key" ON "file_versions"("id", "user_id", "folder_id");

-- CreateIndex
CREATE UNIQUE INDEX "file_versions_file_id_version_key" ON "file_versions"("file_id", "version");

-- CreateIndex
CREATE INDEX "chat_threads_user_id_folder_id_updated_at_idx" ON "chat_threads"("user_id", "folder_id", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "chat_threads_id_user_id_folder_id_key" ON "chat_threads"("id", "user_id", "folder_id");

-- CreateIndex
CREATE INDEX "chat_messages_user_id_folder_id_idx" ON "chat_messages"("user_id", "folder_id");

-- CreateIndex
CREATE INDEX "chat_messages_source_file_ids_idx" ON "chat_messages" USING GIN ("source_file_ids");

-- CreateIndex
CREATE UNIQUE INDEX "chat_messages_thread_id_order_index_key" ON "chat_messages"("thread_id", "order_index");

-- CreateIndex
CREATE UNIQUE INDEX "chat_feedback_message_id_key" ON "chat_feedback"("message_id");

-- CreateIndex
CREATE INDEX "document_embeddings_user_id_folder_id_chunk_type_idx" ON "document_embeddings"("user_id", "folder_id", "chunk_type");

-- CreateIndex
CREATE UNIQUE INDEX "document_embeddings_file_version_id_chunk_index_key" ON "document_embeddings"("file_version_id", "chunk_index");

-- CreateIndex
CREATE UNIQUE INDEX "document_table_rows_embedding_id_row_number_key" ON "document_table_rows"("embedding_id", "row_number");

-- AddForeignKey
ALTER TABLE "folders" ADD CONSTRAINT "folders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "files" ADD CONSTRAINT "files_folder_id_user_id_fkey" FOREIGN KEY ("folder_id", "user_id") REFERENCES "folders"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_file_id_user_id_folder_id_fkey" FOREIGN KEY ("file_id", "user_id", "folder_id") REFERENCES "files"("id", "user_id", "folder_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_threads" ADD CONSTRAINT "chat_threads_folder_id_user_id_fkey" FOREIGN KEY ("folder_id", "user_id") REFERENCES "folders"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_thread_id_user_id_folder_id_fkey" FOREIGN KEY ("thread_id", "user_id", "folder_id") REFERENCES "chat_threads"("id", "user_id", "folder_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_feedback" ADD CONSTRAINT "chat_feedback_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "chat_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_embeddings" ADD CONSTRAINT "document_embeddings_file_version_id_user_id_folder_id_fkey" FOREIGN KEY ("file_version_id", "user_id", "folder_id") REFERENCES "file_versions"("id", "user_id", "folder_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_table_rows" ADD CONSTRAINT "document_table_rows_embedding_id_fkey" FOREIGN KEY ("embedding_id") REFERENCES "document_embeddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- An upload stays pending until ingestion finishes.
CREATE UNIQUE INDEX file_versions_one_active ON file_versions(file_id) WHERE is_active;
ALTER TABLE file_versions ADD CHECK (version > 0 AND (NOT is_active OR uploaded_at IS NOT NULL));
CREATE UNIQUE INDEX files_unique_name ON files(folder_id, lower(name));

ALTER TABLE document_embeddings ADD CHECK (chunk_index >= 0);
ALTER TABLE document_table_rows ADD CHECK (row_number > 0);
ALTER TABLE chat_messages ADD CHECK (order_index > 0);
