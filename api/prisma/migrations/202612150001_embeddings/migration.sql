CREATE TABLE document_embeddings (
  "fileId" uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  position integer NOT NULL,
  kind text NOT NULL CHECK (kind IN ('text','image','table')),
  content text NOT NULL,
  metadata jsonb NOT NULL,
  embedding vector(768) NOT NULL,
  PRIMARY KEY ("fileId", position)
);
