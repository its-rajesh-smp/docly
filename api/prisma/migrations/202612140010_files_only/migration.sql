BEGIN;
DROP TABLE "chunks";
DROP FUNCTION docly_identifiers(text);
ALTER TABLE "files" DROP COLUMN "indexStatus", DROP COLUMN "indexError";
COMMIT;
