# Solar station holdout

12 synthetic one-passage reports, 24 preassigned cases in five languages. Live Nest HTTP, temporary PostgreSQL and local storage, live Gemini. No OCR or router changes. Run node generate.ts then node --env-file=../../.env ../run.ts --solar and node inspect.ts here. A rerun makes paid calls and replaces results.json.

Observed scope matched 20/24, inferred from 8 versus 12 returned sources. Manual review found 21/24 correct outcomes including two refusals, but only 20/24 with the required evidence. All ten direct lookups were correctly cited. Full scope was requested by the test for 12 questions and achieved for eight. Case numbers are one-based.

- 14 omitted four stations from the outage list.
- 16 returned Larch (38 minutes) instead of Hazel (41).
- 17 counted three instead of four fields above 500 MWh, missing Willow.
- 21 returned the correct three names but never checked four stations.

All four cases retrieved eight passages. Results measure effective retrieval scope, not raw model probabilities. Two named comparisons were labeled full under the current binary policy.
