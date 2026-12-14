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

## Vision regression

After generating the fixtures above, run from holdout/languages.

```sh
node vision.ts
node routing.ts
cd vision
node --env-file=../../../.env ../../run.ts --vision
```

Routing uses a mock OCR callback. The API test uses paid live Gemini requests. Compare the four replies and cited passages in vision/results.json with the initial transcription-only run in vision/first-run.json. The photo and language results above are historical pre-OCR baselines.

## Full OCR regression

All 102 original files indexed across two isolated API runs. See ocr-results.json and photos/ocr-results.json. The main 100 took 242 seconds through indexing. The original results.json files remain pre-OCR baselines.

- The text grader passed 18/20 factual checks. Both remaining answers cited the correct file and used valid local numerals (German 1.682 for 1682, Bengali ১৭৫৫ for 1755). Both unsupported questions were refused.
- All eight targeted scan lookups and both photo lookups gave the correct value or quote with the correct citation.
- The broad question across ten scans returned eight sources, missing scans 4 and 8. The dense handwritten digit grid produced nonsense that chat repeated. The nutrition label also had letter O substitutions for zero, though the sodium value was correct.

These are targeted checks, not a measure of full-page transcription accuracy.
