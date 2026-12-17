BEGIN;
ALTER TABLE folders ADD COLUMN "fileRevision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE files ADD COLUMN "documentId" UUID, ADD COLUMN version INTEGER NOT NULL DEFAULT 1, ADD COLUMN active BOOLEAN NOT NULL DEFAULT false;
WITH ranked AS (
 SELECT id,first_value(id) OVER w AS document,row_number() OVER w AS seq
 FROM files WINDOW w AS (PARTITION BY "folderId",lower(name) ORDER BY "createdAt",id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)
)
UPDATE files f SET "documentId"=r.document,version=r.seq FROM ranked r WHERE r.id=f.id;
UPDATE files SET active=true WHERE id IN (SELECT DISTINCT ON ("documentId") id FROM files WHERE "uploadedAt" IS NOT NULL ORDER BY "documentId",version DESC);
ALTER TABLE files ALTER COLUMN "documentId" SET NOT NULL;
CREATE UNIQUE INDEX "files_documentId_version_key" ON files("documentId",version);
CREATE UNIQUE INDEX files_one_active ON files("documentId") WHERE active;
ALTER TABLE chat_turns ADD COLUMN "sourceIds" UUID[] NOT NULL DEFAULT '{}', ADD COLUMN outdated BOOLEAN NOT NULL DEFAULT false;
UPDATE chat_turns t SET "sourceIds"=ARRAY(SELECT DISTINCT (c->>'fileId')::uuid FROM jsonb_array_elements(t.citations) c WHERE c->>'fileId' IS NOT NULL);
-- Legacy uncited follow-ups may paraphrase one of the preceding six turns.
UPDATE chat_turns t SET "sourceIds"=ARRAY(
 SELECT DISTINCT unnest(prior."sourceIds") FROM chat_turns prior
 WHERE prior."threadId"=t."threadId" AND prior.position BETWEEN t.position-6 AND t.position-1
) WHERE cardinality(t."sourceIds")=0;
UPDATE chat_turns t SET outdated=true WHERE EXISTS (SELECT 1 FROM unnest(t."sourceIds") ref WHERE NOT EXISTS (SELECT 1 FROM files f WHERE f.id=ref AND f.active));
COMMIT;
