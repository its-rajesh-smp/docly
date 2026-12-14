CREATE EXTENSION IF NOT EXISTS vector;
ALTER TABLE files ADD COLUMN "indexStatus" TEXT NOT NULL DEFAULT 'NOT_INDEXED', ADD COLUMN "indexError" TEXT;
CREATE TABLE chunks (
  "fileId" UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  locator TEXT NOT NULL,
  content TEXT NOT NULL,
  embedding vector(768) NOT NULL,
  PRIMARY KEY ("fileId", position)
);
