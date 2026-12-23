# Docly persistence

[Review the nine-table diagram](../../docly-schema.png) alongside [schema.prisma](schema.prisma).
The single baseline targets an empty PostgreSQL database with pgvector available.
It replaces the previous migration history and has no data conversion step.

## Local setup

From the API directory, point DATABASE_URL at the empty development database and run

```sh
pnpm exec prisma generate
pnpm exec prisma migrate deploy
pnpm test
```

Set TEST_DATABASE_URL to a separate migrated database to include the PostgreSQL integration tests.
Those tests create temporary users and exercise pgvector, JSONB, source invalidation and chat history.
They stub storage and model calls.

## Ownership

A folder belongs to one user. Files, versions, embeddings, threads and messages also store
the user and folder IDs. Composite foreign keys enforce agreement with the parent.
Use the authenticated user ID for reads and writes. A folder must be empty of files
before removal so the file service can clean up storage.

## File identity

Use a private, unversioned S3 bucket. Docly assigns a separate object key to every file version.
Image cleanup requires s3:ListBucket for the users/ prefix.

- A file owns the display name. A file version owns the S3 key, summary and embeddings.
- Upload and file list responses use `id` for the file and `versionId` for the upload.
  Use the stable file ID for `replaceId`, rename and deletion. The folder list returns only active versions.
  A pending replacement leaves the current version visible until processing succeeds.
- Complete uploads with `POST /file-versions/:versionId/complete` and request downloads with
  `GET /file-versions/:versionId/download-url`.
- Send `DELETE /files/:fileId` to remove the entire file. The service removes storage objects for
  all uploads, including pending ones. PostgreSQL cascades deletion to versions, embeddings and rows.
- The baseline enforces case-insensitive file names within a folder and at most one active version per file.
  Keep these SQL indexes when changing the schema.
- Upload completion activates the newest successful version.
  Older versions remain downloadable. A replaced source marks dependent AI messages outdated.
- Each table embedding owns one JSONB record per data row. Chunk indexes start at zero and data rows start at one.

## Conversations

A thread read returns `messages` in ascending `orderIndex`.
The chat stream ends with `{ threadId, messages }` containing the saved HUMAN and AI pair.
Generation happens outside the transaction. The question and reply are saved together.

- Send `editId` with a HUMAN message ID to replace that question and discard later messages.
- Send `regenerateId` with the latest AI message ID to replace only that reply.
- Send `{ messageId, isPositive, feedback? }` to the feedback endpoint. Only AI messages accept ratings.
- AI messages track logical file IDs in `source_file_ids`. Replacement keeps the ID and marks prior replies outdated.
  Deletion marks affected replies outdated and keeps all original file IDs for historical tracking.
  Both operations preserve conversation history and feedback. Outdated replies are excluded from future context.
