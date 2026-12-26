-- CreateTable
CREATE TABLE "document_pages" (
    "id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "page_number" INTEGER NOT NULL,
    "bounds" JSONB NOT NULL,
    "text" TEXT NOT NULL,
    "text_blocks" JSONB NOT NULL,
    "vectors" JSONB NOT NULL,
    "images" JSONB NOT NULL,
    "tables" JSONB NOT NULL,

    CONSTRAINT "document_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_images" (
    "id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "hash" VARCHAR(64) NOT NULL,
    "s3_key" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "analysis" JSONB,

    CONSTRAINT "document_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_table_rows" (
    "id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "table_index" INTEGER NOT NULL,
    "row_number" INTEGER NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "document_table_rows_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_pages_file_id_page_number_key" ON "document_pages"("file_id", "page_number");

-- CreateIndex
CREATE UNIQUE INDEX "document_images_file_id_hash_key" ON "document_images"("file_id", "hash");

-- CreateIndex
CREATE UNIQUE INDEX "document_table_rows_page_id_table_index_row_number_key" ON "document_table_rows"("page_id", "table_index", "row_number");

-- AddForeignKey
ALTER TABLE "document_pages" ADD CONSTRAINT "document_pages_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_images" ADD CONSTRAINT "document_images_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_table_rows" ADD CONSTRAINT "document_table_rows_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "document_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
