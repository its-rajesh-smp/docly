# Docly UI

Run `docker compose up -d --build` from the repository root, then `pnpm install` and `pnpm dev` in this directory. Open http://localhost:5173 and create an account.

Vite proxies /api to the API_PORT configured at the repository root (default 8080). For deployment, proxy /api to NestJS with that prefix stripped, or set VITE_API_URL to a reachable API origin with appropriate CORS. Keep AWS credentials on the server.

The Redux session uses per-tab sessionStorage. Signing out clears the token and TanStack Query cache. Chat displays one question at a time. New completed uploads are automatically indexed with Gemini. For older files, click Index for chat. Wait until all confirmed files in the folder show Ready.

## Uploads

Configure the private bucket to allow browser PUT requests from the exact UI origin. A minimal local S3 CORS rule follows. Merge it with any existing rules.

```json
[
  {
    "AllowedOrigins": ["http://localhost:5173"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type", "If-None-Match"]
  }
]
```

The browser uploads raw bytes directly to the signed URL. The API confirms the object before enabling downloads. For pending files, select Verify to retry confirmation. If the bytes never arrived, remove the pending entry and upload again. Empty a folder before deleting it.
