# Independent retrieval holdout

This is a separate synthetic evaluation. It does not change the API, UI or the original benchmark. The implementation under test was committed at 6070297. The new generator, SHA-256 manifest, question labels and selection flags were committed at 95d375a before uploading or scoring. The generator has since been formatted. No question is copied from the original benchmark. We knew the retrieval approach when designing this set, so this is not an independent human-authored blind evaluation.

## Design

A single library contains 100 documents. It contains no previous benchmark files.

- 12 transit PDFs with 600 pages in total, including one 160-page book. Lookups target different pages, fee paragraphs, boarding platforms and seat tables. Codes use slashes, dots, no separator or digits only.
- 20 museum charters in DOCX with rescheduling exceptions and paraphrased questions.
- 20 swimming workbooks with separate Spring and Autumn sheets. The same swimmers have different results across seasons.
- 20 festival CSVs with mixed-case ticket codes. Reserved tickets, capacity and waiting lists are separate fields.
- 24 local radio briefs and 4 distracting TXT policies. Twelve questions need both a charter and a radio brief.

The 120 answerable queries cover 132 facts. Retrieval compares both methods on identical embeddings. Every required document must appear with its evidence among eight returned passages. PDF matches require the right page, code and value. Spreadsheet matches require the right worksheet and swimmer row, and CSV matches use the ticket and reserved column. The answer grader accepts grouped citations. It can still count a response containing a correct number alongside another incorrect statement. Inspect REPORT.md before using the numbers.

Four questions per category were selected for answer generation in advance. These include 36 positive and 4 absent-information examples. The vector control feeds the original SQL results into GeminiService.answer. The hybrid variant goes through the live NestJS chat route. Both use real Gemini. Multiple trials would be needed to quantify model variance. No evaluation of OCR, security or version replacement is implied.

## Rerun

Use Node 24+, pnpm and a running local Docly PostgreSQL service with pgvector. Run in this directory after building the API. Set GEMINI_API_KEY in the ignored worktree root .env. Alternatively pass a path to an existing ignored environment file in the node command below. Repeating this test consumes Gemini quota.

```sh
pnpm --dir ../api install --frozen-lockfile
pnpm --dir ../api exec prisma generate
pnpm --dir ../api build
pnpm install --frozen-lockfile
pnpm generate
pnpm typecheck
pnpm test
```

The generator writes files under files/ and updates the manifest. Office archive metadata can change hashes across rebuilds. The runner checks the manifest and creates a separate temporary database on the local Compose service. It uploads through the API using an in-memory substitute for S3 and drops only its scratch database on exit. Run pnpm report to render existing measurements without additional Gemini usage. To use a different environment file run pnpm audit:files, then node --env-file=PATH run.ts and pnpm report. A successful run means the evaluation completed, not that all answers passed.

## Evidence

- [Report](REPORT.md)
- [Questions and expected values](questions.json)
- [All file metadata and SHA-256 hashes](manifest.json)
- [Extraction audit](audit.json)
- [Paired ranks, raw answers, citations and timings](results.json)

## Findings from the frozen run

Hybrid recovered 13 searches without losing any vector top-eight hits. All gains came from the slash-separated transit codes and underscore-separated ticket blocks. Compact, numeric and dotted service codes showed no improvement. Several replies volunteered details about other services despite acknowledging a missing reference.

The workbook tests exposed a handoff problem. The Spring or Autumn sheet label survives in the source locator, but ChatService sends only chunk content to Gemini. All four sampled workbook answers failed. For multi-document answers the missing museum rule in the Briarwick reply illustrates incomplete evidence coverage.

Do not use this score as an estimate of accuracy on arbitrary user documents. The sample weights difficult categories equally, questions within categories share templates, and only four generation trials per group were run. Once used to guide changes, this set becomes a regression suite and another blind set is needed.
