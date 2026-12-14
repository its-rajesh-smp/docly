# Multi-question routing trial

Run test.ts with Node and GEMINI_API_KEY from this directory after building the API. The first 68 questions reuse previous labels. The final 16 are fresh. One live Decisions call per question combines scope with three additional checks. The 0.8 cutoff is experimental.

Observed 31/32, 12/12, 24/24 and 16/16. Median request time was 442 ms. Kazan cafe count triggered wider coverage than labeled. Only the solar set was also tested end to end. Generate its files here with node ../solar/generate.ts then run node --env-file=../../.env ../run.ts --solar and node ../solar/inspect.ts. Paid calls overwrite results. Manual review found all 24 outcomes correct including two refusals. The 40-chunk cap remains.
