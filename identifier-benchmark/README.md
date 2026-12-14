# Identifier retrieval experiment

PostgreSQL computes identifiers on every chunk write, including pre-existing rows during migration. The tokenizer recognizes mixed letter and digit codes with hyphens, slashes or underscores. It folds ASCII case and preserves leading zeroes. Plain numbers, dates, alphabetic compounds and codes longer than 96 characters are excluded.

Both branches of the query share the same folder, user and file state restrictions. The first retrieves at most eight passages sharing at least one identifier and orders them by cosine distance. Semantic search fills unused slots, excluding exact hits. The question uses one embedding and the chat model still receives at most eight passages. The semantic search remains linear over eligible chunks.

This is intended for a single local PostgreSQL 16 instance. Adding a stored generated column rewrites an existing table and the GIN index adds write and storage costs. Test in a scratch database first. Starting the API container applies migrations automatically, so do not point this experimental worktree at a shared development database. The benchmark applies migrations only to its temporary database.

## Test library

All documents are fictional. The generator writes 100 uploadable files under files/. Keep the manifest, questions and reports outside the upload folder.

| Type | Count | Coverage |
|---|---:|---|
| Searchable PDF | 30 | 870 pages in total. One 240-page report, four 120-page reports and 25 six-page reports. Tables have similar cost centre codes and competing amounts. |
| Image-only PDF | 1 | An inspection date rendered into an image. Used to check what happens without OCR. |
| DOCX | 15 | Supplier agreements with different cancellation periods |
| XLSX | 15 | Inventory sheets with similar stock codes |
| CSV | 20 | Shipping data, destinations and crate counts |
| TXT | 19 | Maintenance manuals, two policy revisions, an untrusted note, a private control and a removable record |

## Files to open

- [REPORT.md](REPORT.md) contains measured results for the last run.
- [results.json](results.json) contains file status, ranks, excerpts' locations, replies, citations and timings. The harness deliberately records synthetic test responses. This does not enable product chat history.
- [manifest.json](manifest.json) records byte counts, SHA-256 hashes, content types and folder assignments.
- [questions.json](questions.json) contains 94 expected lookups. Each PDF question targets the penultimate page of a report.
- [checks.ts](checks.ts) defines the scenarios and the subset of questions sent to the chat API.

## Reproduce from the repository root

Use Node 24 or newer, pnpm and Docker Compose. Set GEMINI_API_KEY in the ignored root .env. The run sends the synthetic text and questions to Gemini and consumes API quota. The database account must be able to create a temporary database in the local Compose PostgreSQL service.

```sh
docker compose up -d --wait db
pnpm --dir api install --frozen-lockfile
pnpm --dir api exec prisma generate
pnpm --dir api build
pnpm --dir identifier-benchmark install --frozen-lockfile
pnpm --dir identifier-benchmark generate
pnpm --dir identifier-benchmark test
```

Generation replaces the named fixtures and manifest. The document contents are repeatable, though Office archives can include changing metadata. Run `pnpm --dir identifier-benchmark report` to render the saved measurements again without calling Gemini.

## What runs

The runner starts a separate compiled NestJS instance, applies the real migrations to a uniquely named scratch database and uses a local in-memory object server. No production S3 objects are created. All uploads go through the signed URL and completion APIs. The runner polls the real indexing worker and retries transient embedding failures up to twice. It closes the instance and drops only its scratch database in a finally block.

The main library has 98 files. The image-only scan is deliberately isolated because the API blocks chat if any uploaded file in the folder fails indexing. The second account holds the private control document. Do not upload all 100 files to a single folder if reproducing those checks manually.

The runner exercises HTTP and SSE for the end-to-end sample. It also embeds 94 questions in batches and runs the previous vector query and the new retrieval function side by side to distinguish retrieval misses from generation errors. Exact number and citation matching are proxies for correctness. Verify the raw answers before drawing conclusions. These are workload and quality checks, not a certification of privacy, a production traffic benchmark or a test of live AWS deletion.

The test command completes even when quality checks miss their targets so that the full report is available for review. HTTP and infrastructure failures can abort the run. Gemini output and timings can vary.

## Review of the recorded comparison

The strict grader recognized 13 of 14 answers with single-number citations. In lookup 71 the model returned 1,303 crates and cited [1, 2]. The CSV row confirms 1,303 and the top source contains the answer, but the existing parser only recognizes individual brackets like [1]. The saved score preserves the original scoring rule. Both obsolete-version checks still fail. No versioning or OCR change is part of this experiment.

The SQL plan used a bitmap scan of chunks_identifiers_idx for the identifier and a sequential scan for the vector fallback. The 94 questions test simple lookups, not free-form analysis. One small local timing sample cannot predict production performance or token billing. No additional model requests are made per user query.
