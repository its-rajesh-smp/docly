# Shelter mixed-format API holdout

Generate with node generate.ts from this directory, then run node --env-file=../../.env ../run.ts --solar (shared 12-document runner reads local cases and manifest). Paid calls overwrite results.json. Run node inspect.ts and manually compare with cases.json.

All 12 files indexed into 21 passages. All 22 answerable questions and two abstentions matched the expected outcomes. Effective scope matched 23/24 predefined labels. Case 19 retrieved eight passages including both required records. It correctly calculated 31 minus 13 as 18. The full-coverage label for that comparison was conservative. No OCR or folders above 40 passages tested.
