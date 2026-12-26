# Docly API

Open this directory in Bruno and select Local. Set email and the secret password variable. Sign up once, sign in, then create a folder. The requests store the access token and resource IDs in runtime variables.

## Files

Requests 9 through 16 use your configured S3 bucket. The sample uploads the five ASCII bytes `hello` without a newline. For another file, change the metadata and send the raw bytes as a binary body. Use the exact size in bytes, Content-Type and If-None-Match headers. Do not send a Docly bearer token to S3.

Completion checks the S3 object size and content type, then marks the file as uploaded. The API does not download or process the file.

1. Request an upload URL. It expires in five minutes. Each request reserves a file name. Duplicate names in a folder return HTTP 409, including pending uploads.
2. PUT the bytes directly to S3, then call Complete upload. A null uploadedAt means the file is pending.
3. Request a download URL and GET it within five minutes. Treat signed URLs as private and do not save them in the collection.
4. Delete the file before deleting the folder with request 22. Delete an abandoned pending file before reusing its name.

Allowed types are PDF, DOCX, XLSX, TXT and CSV up to 50 MiB. Content type is declared metadata. The API does not inspect file contents.

Configure AWS_ACCESS_KEY, AWS_SECRET_KEY, AWS_REGION and AWS_BUCKET_NAME in the root .env. Use a private bucket that has never had S3 Versioning enabled. Allow s3:GetObject, s3:PutObject and s3:DeleteObject on users/* objects. Unexpired signed URLs can remain usable until expiry.

Skip requests 17–21. The thread, chat and feedback endpoints are disabled in this upload-only build.
