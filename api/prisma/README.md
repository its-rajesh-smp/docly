# Docly persistence

[Review the nine-table diagram](../../docly-schema.png) alongside [schema.prisma](schema.prisma).
The single baseline targets an empty PostgreSQL database with pgvector available.
It replaces the previous migration history and has no data conversion step.

## Local setup

From the API directory, point DATABASE_URL at the empty development database and run

```sh
pnpm exec prisma generate
pnpm exec prisma migrate deploy
```

The schema retains the conversation and document indexing tables for later development.
The current API handles authentication, folders and versioned files.

## Ownership

A folder belongs to one user. Files, versions, embeddings, threads and messages also store
the user and folder IDs. Composite foreign keys enforce agreement with the parent.
Use the authenticated user ID for reads and writes. A folder must be empty of files
before removal so the file service can clean up storage.

## File identity

Use a private, unversioned S3 bucket. Docly assigns a separate object key to every file version.

- A file owns the display name. A file version owns the S3 key and upload metadata.
- Upload and file list responses use `id` for the file and `versionId` for the upload.
  Use the stable file ID for `replaceId`, rename and deletion. The folder list returns only active versions.
  A pending replacement leaves the current version visible until the new upload is confirmed.
- Complete uploads with `POST /folders/:folderId/files/:fileId/versions/:versionId/complete` and request downloads with
  `GET /folders/:folderId/files/:fileId/versions/:versionId/download-url`.
- Send `DELETE /folders/:folderId/files/:fileId` to remove the entire file. The service removes storage objects for
  all uploads, including pending ones. PostgreSQL cascades deletion to versions, embeddings and rows.
- The baseline enforces case-insensitive file names within a folder and at most one active version per file.
  Keep these SQL indexes when changing the schema.
- Upload completion activates the newest successful version.
  Older versions remain downloadable.
