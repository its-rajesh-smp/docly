# Decision routing experiment

The first scope prompt and confidence fallback matched 20/32 labels (first.json). The revised prompt matched 31/32 on the same set (decisions.json) and 11/12 on a fresh set (fresh.json). Misroutes were invoice count and shortest notice period. Run benchmark.ts from this directory with GEMINI_API_KEY set, optionally with --fresh.

The original eight-source limit omitted two scans. In final/results.json both collection questions retrieved ten scans and the targeted boat question retrieved eight passages and answered 9406. Exclude the fourth API request in both runs because shell encoding corrupted its Hindi question. The runner now contains the correct Unicode. The earlier results.json used the first prompt.

For live HTTP replay copy the ten original scan PDFs from languages/files into routing/files matching manifest.json and run node --env-file=../../.env ../run.ts --routing here. This overwrites results.json and uses paid OCR, embedding, routing and generation calls. Full coverage is capped at 40 chunks. Overflow asks for narrower scope. This experiment does not implement arithmetic or repair OCR.
