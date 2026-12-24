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

The initial migration includes the vector and structured row tables used by document ingestion.

## Document ingestion

Set `GEMINI_API_KEY` in the root `.env` for Docker Compose or in the API environment
when running directly. Rebuild the API container after installing the parser dependencies.
Upload completion sends extracted text, table contents and supported images to Google's
Gemini Embedding 2 API. In parallel, Gemini generates a plain-text summary from
up to 64 text or table chunks and four images sampled across the document.
The summary can omit details in long documents. Only use documents you are
authorized to process there.

Completion runs synchronously. It verifies the upload, reads the S3 object and prepares
768-dimensional embeddings before opening the write transaction. Text chunks contain
up to 1,500 Unicode characters with 150 characters of overlap. CSV and worksheet
tables use the first nonempty row as headers. DOCX and PDF tables are extracted
where possible. PDF table detection uses column alignment and can miss complex layouts.
Visual chunks use the original image or a page rendering, without OCR or captions.

The transaction stores vectors, source locations, structured rows and the version's
`summary` together. If indexing or summarization fails, the version stays pending and the prior active version
remains available. Retry the same completion request after resolving the failure.
Already completed versions are returned unchanged, including uploads from before
indexing was enabled. Older versions keep their own indexes until the file is deleted.

## Chat retrieval

The agent can list active files, search for the eight nearest text or table chunks
by cosine distance, and read up to 12 chunks from a specific PDF page. Page results
indicate when more content exists. Queries use the signed-in user's thread folder
and only completed, active versions. Image-only pages have no searchable text.
AI messages store the distinct file IDs returned by evidence tools in
`sourceFileIds`. This includes retrieved files even if the final answer omits them.

The agent can read a stored summary and gather evidence for up to four questions.
Table discovery groups chunks by sheet, PDF page and local table number. A table
that crosses PDF pages may appear as separate tables. Row reads return up to 100
rows at a time. Counts, sums, averages, minima and maxima cover all matching rows
of the selected table before pagination. Numeric aggregates report skipped cells.

For arithmetic on two values, the agent supplies the source file and chunk for
each number. The server checks that the values occur in the active passages and
calculates with decimal arithmetic. The agent must still check labels and units.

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
