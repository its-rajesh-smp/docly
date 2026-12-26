BEGIN;

ALTER TABLE files
  ADD COLUMN s3_key TEXT,
  ADD COLUMN content_type TEXT,
  ADD COLUMN size INTEGER,
  ADD COLUMN uploaded_at TIMESTAMP(3);

-- Preserve the currently visible object. For pending-only files, keep the newest attempt.
WITH chosen AS (
  SELECT DISTINCT ON (file_id) file_id, s3_key, content_type, size, uploaded_at
  FROM file_versions
  ORDER BY file_id, is_active DESC, (uploaded_at IS NOT NULL) DESC, version DESC
)
UPDATE files AS f
SET s3_key = c.s3_key, content_type = c.content_type,
    size = c.size, uploaded_at = c.uploaded_at
FROM chosen AS c WHERE f.id = c.file_id;

-- A file without any upload metadata should stop the migration rather than disappear.
ALTER TABLE files
  ALTER COLUMN s3_key SET NOT NULL,
  ALTER COLUMN content_type SET NOT NULL,
  ALTER COLUMN size SET NOT NULL;
CREATE UNIQUE INDEX files_s3_key_key ON files(s3_key);

-- Preserve historical object keys and ingestion data outside the application schema
-- on installations that used these features. No S3 objects are removed.
DO $$
BEGIN
  IF EXISTS (SELECT FROM file_versions v JOIN files f ON f.id = v.file_id
             WHERE v.s3_key <> f.s3_key OR v.summary IS NOT NULL)
     OR EXISTS (SELECT FROM document_embeddings) THEN
    CREATE SCHEMA docly_archive;
    CREATE TABLE docly_archive.file_versions AS TABLE file_versions;
    CREATE TABLE docly_archive.document_embeddings AS TABLE document_embeddings;
    CREATE TABLE docly_archive.document_table_rows AS TABLE document_table_rows;
  END IF;
END $$;

DROP TABLE document_table_rows, document_embeddings, file_versions;
DROP TYPE "ChunkType";
DROP INDEX files_id_user_id_folder_id_key;

COMMIT;
