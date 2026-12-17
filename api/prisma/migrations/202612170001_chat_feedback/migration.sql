CREATE TABLE "chat_feedback" (
  "id" UUID PRIMARY KEY,
  "folderId" UUID NOT NULL REFERENCES "folders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "positive" BOOLEAN NOT NULL,
  "details" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "answer" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "chat_feedback_folderId_idx" ON "chat_feedback"("folderId");
