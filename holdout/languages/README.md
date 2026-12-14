# Multilingual API benchmark

Run from holdout/languages with the API built, the development db container running and dependencies installed. The commands overwrite benchmark outputs and use paid Gemini calls. Adjust the env path if using an isolated worktree.

```sh
node download.ts
node generate.ts
node photos.ts
node --env-file=../../.env ../run.ts --languages
cd photos
node --env-file=../../../.env ../../run.ts --photos
```

The runner creates temporary PostgreSQL databases, uses an in-memory object store and calls Nest over HTTP, including upload completion and SSE chat. The text folder contains ten target facts, each with eight similar distractors. Each fact is queried in its own language and English. Two additional questions lack evidence. These are short synthetic documents with numeric answers, so this measures simple lookups only. Inspect results.json for source order, references and full replies. A retrieval hit means the known file is among the returned sources. Each text file has one passage.

The separate scan folder contains OpenCV handwritten digits, Tesseract eurotext and eight synthetic rotated, blurred images with JPEG compression. One uses a handwriting-style font. The separate photos run uses two Azure sample photos of handwriting on a whiteboard and a printed nutrition label. All images are wrapped in PDFs without text layers. See download.ts for image attribution and source URLs. PDF creation timestamps, fonts and upstream assets can vary between builds. Results include observed HTTP 409 checks for the failed folders. Revisit those expectations when OCR is introduced.

## Observed results

All 90 text documents indexed. The correct document ranked first for all 20 answerable questions. All ten local-language and ten English responses contained the expected value and cited the right file. Both unsupported questions received refusals. All 12 image-only PDFs failed extraction and both scan folders returned HTTP 409. Run `node summary.ts` for the text responses. These findings do not address earlier table and identifier failures.
