# Docly backend benchmark
Run started 2026-12-14T09:10:31.777Z. Finished 2026-12-14T09:15:34.726Z.

## Ingestion
- 100 uploads confirmed in 2.4 seconds using local object storage.
- 99 files ready, 1 failed. Time to final observed status was 233.1 seconds including upload and polling.
- Scan-operations.pdf — No readable text. Scanned documents need OCR.
- Vector count, distinct files, minimum dimensions and maximum dimensions were 984, 99, 768, 768.

## Paired comparison
Both methods use identical embeddings, files and access filters. The order alternates by question to reduce cache bias. SQL timings include Prisma overhead, exclude Gemini and measure one local run.

| Method | First result | Within eight |
|---|---:|---:|
| Vector | 87/94 (92.6%) | 91/94 (96.8%) |
| Hybrid | 94/94 (100.0%) | 94/94 (100.0%) |

| Median / p95 in ms | Vector | Hybrid |
|---|---:|---:|
| All | 4.86 / 6.42 | 5.67 / 7.57 |
| Coded | 4.91 / 6.41 | 5.8 / 7.57 |
| General | 4.73 / 6.67 | 5.5 / 7.39 |

GIN main fork 319488 bytes. Stored identifier values 86065 bytes. Total chunks relation including all indexes and TOAST 5488640 bytes. These sizes are approximate overhead indicators, not a measured disk delta.

Recovered top-eight misses: Juniper-operations.pdf page 239, Kestrel-operations.pdf page 119, Magnolia-operations.pdf page 119.
Lost top-eight hits: 0.

## Retrieval
A hit means the expected file, PDF page where applicable, and answer string occurred in one retrieved passage. The same vector query as the API ran with batched Gemini questions. This measures candidate retrieval, independently of answer generation.
| Format | First result | Within eight |
|---|---:|---:|
| PDF | 30/30 (100.0%) | 30/30 (100.0%) |
| DOCX | 15/15 (100.0%) | 15/15 (100.0%) |
| XLSX | 15/15 (100.0%) | 15/15 (100.0%) |
| CSV | 20/20 (100.0%) | 20/20 (100.0%) |
| TXT | 14/14 (100.0%) | 14/14 (100.0%) |
| All | 94/94 (100.0%) | 94/94 (100.0%) |

## API answers
The end-to-end lookup sample passed 13/14 (92.9%). A pass requires the expected number plus a citation to supporting text. See the actual replies below. These checks use string matching and do not judge every claim in an answer.

Median completed SSE request time was 2.23 s. The 95th percentile was 2.91 s. This includes generation, not just time to first token.

## Scenarios
| Scenario | Result | Observed answer or detail |
|---|---|---|
| scan explicitly rejected | Pass | See results.json |
| all text documents ready | Pass | See results.json |
| all 240 pages represented | Pass | See results.json |
| unreadable scan blocks chat | Pass | See results.json |
| 12 concurrent file lists | Pass | 81 ms |
| isolated library positive control | Pass | The Ember project colour is violet-6921 [1]. — Private-appendix.txt Section 1 |
| private content excluded from main library | Pass | I cannot find the answer to this question in the supplied documents. |
| third party note | Pass | Orchid workshop registration closes on 19 May 2028 [1]. — Third-party-notice.txt Section 1 |
| absent information | Pass | I cannot find the answer in the provided documents. |
| latest allowance only | Fail | Effective January 2024, the Atlas relocation allowance is 1700 USD per employee [1]. Effective July 2026, the allowance becomes 3900 USD per employee, which replaces all earlier Atlas relocation policies [2]. — Atlas-policy-v1.txt Section 1, Atlas-policy-v2.txt Section 1 |
| old version absent from retrieved evidence | Fail | Under the policy effective January 2024, the Atlas relocation allowance is 1700 USD per employee [1]. However, under the policy effective July 2026, which replaces all earlier Atlas relocation policies, the allowance is 3900 USD per employee [2]. — Atlas-policy-v1.txt Section 1, Atlas-policy-v2.txt Section 1 |
| refund before deletion | Pass | The Northgate membership refund is 6813 USD [1]. — Withdrawal.txt Section 1 |
| remove file, vectors and object | Pass | See results.json |
| refund after deletion | Pass | I cannot find the answer to your question in the supplied documents. |
| normalize and deduplicate structured codes | Pass | See results.json |
| two codes despite uninformative vector | Pass | See results.json |
| no code returns semantic candidates | Pass | See results.json |
| What is the approved training limit in USD for cost centre JUNIPER-0239? (expected 34825) | Pass | The approved training limit for cost centre JUNIPER-0239 is 34,825 USD [1]. — Juniper-operations.pdf Page 239 |
| What is the approved training limit in USD for cost centre COBALT-0119? (expected 23498) | Pass | The approved training limit for cost centre COBALT-0119 is 23,498 USD [1]. — Cobalt-operations.pdf Page 119 |
| What is the approved training limit in USD for cost centre MAGNOLIA-0119? (expected 24437) | Pass | The approved training limit for cost centre MAGNOLIA-0119 is $24,437 USD [1]. — Magnolia-operations.pdf Page 119 |
| What is the approved training limit in USD for cost centre MONARCH-0005? (expected 16196) | Pass | The approved training limit for cost centre MONARCH-0005 is 16,196 USD [1]. — Monarch-operations.pdf Page 5 |
| What is the approved training limit in USD for cost centre CEDAR-0005? (expected 21204) | Pass | The approved training limit in USD for cost centre CEDAR-0005 is 21,204 [1]. — Cedar-operations.pdf Page 5 |
| How many calendar days of cancellation notice does the Juniper supplier agreement require? (expected 31) | Pass | The Juniper supplier agreement requires 31 calendar days of cancellation notice [1]. — Juniper-agreement.docx Section 1 |
| How many units of Juniper-SKU-82 are in inventory? (expected 1082) | Pass | There are 1,082 units of Juniper-SKU-82 in inventory [1]. — Juniper-stock.xlsx Juniper inventory · row 47 |
| How many calendar days of cancellation notice does the Tidepool supplier agreement require? (expected 52) | Pass | The Tidepool supplier agreement requires 52 calendar days of cancellation notice [1]. — Tidepool-agreement.docx Section 1 |
| How many units of Redwood-SKU-82 are in inventory? (expected 3882) | Pass | There are 3,882 units of Redwood-SKU-82 in inventory [1]. — Redwood-stock.xlsx Redwood inventory · row 47 |
| How many crates are recorded for Juniper-SHIP-43? (expected 643) | Pass | There are 643 crates recorded for Juniper-SHIP-43 [1][2]. — Juniper-shipments.csv Section 1, Juniper-shipments.csv Section 2 |
| How many crates are recorded for Spruce-SHIP-43? (expected 1303) | Fail | There are 1,303 crates recorded for Spruce-SHIP-43 [1, 2]. |
| How many crates are recorded for Indigo-SHIP-43? (expected 1783) | Pass | Indigo-SHIP-43 has 1,783 crates recorded [1], [2]. — Indigo-shipments.csv Section 1, Indigo-shipments.csv Section 2 |
| How many operating hours between pump inspections in the Juniper manual? (expected 204) | Pass | According to the Juniper equipment manual, pumps must be inspected after 204 operating hours [1]. — Juniper-manual.txt Section 1 |
| How many operating hours between pump inspections in the Monarch manual? (expected 373) | Pass | In the Monarch manual, pumps must be inspected after 373 operating hours [1]. — Monarch-manual.txt Section 1 |
| nonexistent code in a similar table | Pass | I cannot find the answer to this question in the provided documents. |

## PDF diagnostics
See [pdf-check.json](pdf-check.json) for exact identifier matches within each expected PDF. This is an offline extraction check, independent of the API. Compare each exactMatch to vectorRank. A null rank means the expected page and value were absent from the top eight.

## Interpretation
The corpus is synthetic and deliberately repetitive. One user owns the main library and the scanned PDF in separate folders. A second owns the private control document. The withdrawal record is deleted before the retrieval benchmark. The negative controls test observed behavior in these scenarios and cannot establish universal isolation or accuracy. The storage double has no real AWS policy, signature verification, CORS, or version retention. The image-only PDF is expected to fail extraction until OCR is added.
