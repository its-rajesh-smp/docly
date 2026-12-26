# Docly persistence

Run these commands from the API directory with the PostgreSQL connection configured.
The initial migration requires pgvector.

```sh
pnpm exec prisma generate
pnpm exec prisma migrate deploy
```

## Files

Each file has one row in `files` and one key in a private S3 bucket.
The folder and user together establish ownership. A unique index on the folder
and lowercase file name prevents duplicate uploads, even during concurrent requests.

1. Request a signed PUT URL at `POST /folders/:folderId/files/upload-url`.
   The file is pending while `uploadedAt` is null.
2. Upload directly to S3 with the returned headers.
3. Call `POST /folders/:folderId/files/:fileId/complete` to verify size and content type.
4. Request a signed URL at `GET /folders/:folderId/files/:fileId/download-url`.

The folder list includes pending uploads. Delete an abandoned upload or rename it
to free its name. Renaming leaves the storage key unchanged.

## Migrating existing files

The single-file migration keeps the active upload, falling back to the newest
completed upload or the latest pending attempt. It retains the file ID and S3 key.
If older uploads, summaries or embeddings exist, their original tables are copied
to the separate docly_archive schema for manual recovery. The application does
not manage these copies or the old S3 objects. No objects are deleted by migration.
