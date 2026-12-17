CREATE TABLE "chat_threads" (
  "id" UUID PRIMARY KEY,
  "folderId" UUID NOT NULL REFERENCES "folders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" VARCHAR(150) NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "chat_threads_folderId_updatedAt_idx" ON "chat_threads"("folderId","updatedAt");
CREATE TABLE "chat_turns" (
  "id" UUID PRIMARY KEY,
  "threadId" UUID NOT NULL REFERENCES "chat_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "position" INTEGER NOT NULL,
  "question" TEXT NOT NULL,
  "answer" TEXT NOT NULL,
  "citations" JSONB NOT NULL
);
CREATE UNIQUE INDEX "chat_turns_threadId_position_key" ON "chat_turns"("threadId","position");
ALTER TABLE "chat_feedback" ADD COLUMN "turnId" UUID REFERENCES "chat_turns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "chat_feedback_turnId_key" ON "chat_feedback"("turnId");
