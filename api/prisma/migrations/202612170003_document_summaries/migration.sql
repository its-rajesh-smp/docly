CREATE TABLE "document_summaries" (
  "fileId" UUID PRIMARY KEY REFERENCES "files"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "answer" TEXT NOT NULL,
  "citations" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
