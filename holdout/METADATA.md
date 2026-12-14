# Gemini metadata replay

Replayed 40 questions with live Gemini using the original retrieved passages in order after verifying all 100 file hashes. This isolates generation and skips HTTP, ingestion and retrieval. Model output can vary.

Cited answers improved from 22/36 to 26/36. All four changes were worksheet passes. All four missing-answer checks still passed. Ten answerable questions still failed.

| Spring workbook | Actual row | Verified reply (ms) | Cited passage starts at row |
|---|---:|---:|---:|
| Elmhurst | 28 | 36511 | 1 |
| Jarrow | 29 | 34791 | 1 |
| Oakleigh | 42 | 41053 | 30 |
| Upton | 56 | 51942 | 32 |

The Upton reply also included stray text ("reached") before the correct answer. See metadata-results.json for raw comparisons.

Run node --env-file=../.env replay.ts from holdout with the original generated files and Gemini credentials. This makes paid model calls.
