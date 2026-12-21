CREATE TABLE document_table_rows (
  "fileId" uuid NOT NULL,
  position integer NOT NULL,
  "rowNumber" integer NOT NULL,
  data jsonb NOT NULL,
  PRIMARY KEY ("fileId", position, "rowNumber"),
  FOREIGN KEY ("fileId", position) REFERENCES document_embeddings("fileId", position)
    ON DELETE CASCADE ON UPDATE CASCADE
);
