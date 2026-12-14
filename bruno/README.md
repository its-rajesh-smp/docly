# Docly API

Open this directory in Bruno and select Local. Set email and the secret password variable. Sign up once, sign in, then create a folder. The requests store the access token and resource IDs in runtime variables.

## Files

Requests 9 through 16 use your configured S3 bucket. The sample uploads the five ASCII bytes `hello` without a newline. For another file, change the metadata and send the raw bytes as a binary body. Use the exact size in bytes, Content-Type and If-None-Match headers. Do not send a Docly bearer token to S3.

1. Request an upload URL. It expires in five minutes. Each request creates a new pending file.
2. PUT the bytes directly to S3, then call Complete upload. A null uploadedAt means the file is pending.
3. Request a download URL and GET it within one minute. Treat signed URLs as private and do not save them in the collection.
4. Delete the file before deleting the folder. Delete abandoned pending entries explicitly.

Allowed types are PDF, DOCX, XLSX, TXT and CSV up to 50 MiB. Content type is declared metadata. The API does not inspect file contents.

Configure AWS_ACCESS_KEY, AWS_SECRET_KEY, AWS_REGION and AWS_BUCKET_NAME in the root .env. Keep the bucket private. The API needs S3 GetObject, PutObject and DeleteObject under users/*. With bucket versioning, deleting a key can leave previous versions. Unexpired signed URLs can remain usable until expiry.

## Document chat

Run the API with Docker Compose and set GEMINI_API_KEY in the root .env. Use request 19 after file completion and before deleting the files. Check the file list until all uploaded documents show READY. Request 18 queues an older file or retries FAILED indexing. New uploads are queued automatically.

POST /folders/{folderId}/chat accepts one question. The response is text/event-stream. Each data frame contains JSON with sources, text, done or error. Numbers in brackets refer to the one-based source order. No conversation history is stored.
