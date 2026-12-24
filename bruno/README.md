# Docly API

Open this directory in Bruno and select Local. Set email and the secret password variable. Sign up once, sign in, then create a folder. The requests store the access token and resource IDs in runtime variables.

## Threads

After creating a folder, run request 17 to create a thread titled `New Thread`. It saves `threadId` for request 18, which updates the title. Titles must contain 1–150 characters after trimming. Request 22 deletes the folder and its threads.

## Chat

Request 19 sends the last 12 messages in the selected thread and the current question to Gemini. Set `GEMINI_API_KEY` on the API. The question must contain 1–2,000 characters after trimming. A successful response contains `threadId` and `messages` with the saved question followed by the reply. Bruno saves the reply ID for feedback. Request 20 lists the full thread in conversation order.

For a document question, complete an upload in the same folder first. The agent
can list files, search text and tables, and read PDF pages. Retrieved excerpts
and file names can be sent to Gemini. The reply includes `sourceFileIds` for the
documents retrieved during that request.

## Chat feedback

Request 21 requires an existing AI reply. Set `folderId`, `threadId` and `messageId` to the matching IDs for that reply. Send a boolean `isPositive` and an optional `feedback` comment. Each PUT replaces the previous rating and clears the comment if omitted, null or blank.

## Files

Requests 9 through 16 use your configured S3 bucket. The sample uploads the five ASCII bytes `hello` without a newline. For another file, change the metadata and send the raw bytes as a binary body. Use the exact size in bytes, Content-Type and If-None-Match headers. Do not send a Docly bearer token to S3.

Set `GEMINI_API_KEY` on the API before completing uploads. Completion sends document content to Gemini for embedding and waits for indexing to finish.

1. Request an upload URL. It expires in five minutes. Each request creates a pending version. Same-name uploads reuse the file ID.
2. PUT the bytes directly to S3, then call Complete upload. A null uploadedAt means the file is pending.
3. Request a download URL and GET it within one minute. Treat signed URLs as private and do not save them in the collection.
4. Delete the file before deleting the folder. Deleting a file removes every version, including any pending uploads.

Allowed types are PDF, DOCX, XLSX, TXT and CSV up to 50 MiB. Content type is declared metadata. The API does not inspect file contents.

Configure AWS_ACCESS_KEY, AWS_SECRET_KEY, AWS_REGION and AWS_BUCKET_NAME in the root .env. Use a private bucket that has never had S3 Versioning enabled. Allow s3:GetObject, s3:PutObject and s3:DeleteObject on users/* objects. Unexpired signed URLs can remain usable until expiry.
