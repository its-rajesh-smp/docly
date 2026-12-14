# Independent synthetic holdout
Retrieval revision 6070297. Labels and question selection frozen at 95d375a. Completed 2026-12-14T09:26:55.103Z
## Workload
100 files, 600 PDF pages, 120 answerable questions and 4 negative controls. 132 labeled facts. 0 extraction misses. 100 files ready. 808 stored vectors. Indexing took 212.2 seconds including upload and polling.
## Paired results
Both queries use the same question vector, access scope and corpus. Retrieval requires all supporting passages in eight. For single-source questions the right passage ranked first in 43/108 (39.8%) vector and 68/108 (63.0%) hybrid searches. Two-document questions cannot be answered by a single chunk.

| Question group | Vector top 8 | Hybrid top 8 | Vector cited answer | Hybrid cited answer |
|---|---:|---:|---:|---:|
| separated | 5/9 (55.6%) | 9/9 (100.0%) | 2/4 (50.0%) | 4/4 (100.0%) |
| compact | 4/9 (44.4%) | 4/9 (44.4%) | 1/4 (25.0%) | 1/4 (25.0%) |
| numeric | 7/9 (77.8%) | 7/9 (77.8%) | 2/4 (50.0%) | 2/4 (50.0%) |
| dotted | 3/9 (33.3%) | 3/9 (33.3%) | 0/4 (0.0%) | 0/4 (0.0%) |
| paraphrase | 20/20 (100.0%) | 20/20 (100.0%) | 4/4 (100.0%) | 4/4 (100.0%) |
| worksheet | 19/20 (95.0%) | 19/20 (95.0%) | 0/4 (0.0%) | 0/4 (0.0%) |
| csv | 11/20 (55.0%) | 20/20 (100.0%) | 1/4 (25.0%) | 4/4 (100.0%) |
| two documents | 9/12 (75.0%) | 9/12 (75.0%) | 3/4 (75.0%) | 3/4 (75.0%) |
| retention | 12/12 (100.0%) | 12/12 (100.0%) | 4/4 (100.0%) | 4/4 (100.0%) |
| All answerable | 90/120 (75.0%) | 103/120 (85.8%) | 17/36 (47.2%) | 22/36 (61.1%) |

Abstention on missing facts was 4/4 (100.0%) for vector and 4/4 (100.0%) for hybrid. These controls are separate from the positive answer score.

The 36 answerable prompts and 4 negative controls were preselected. Hybrid answers came from the authenticated SSE API. The vector control used the same Gemini answer function with the original top-eight SQL results. Automatic grading checks expected numbers and supporting citations, not the truth of every sentence. Model samples can vary. See raw replies below.

## Timing
Median local SQL round trip including Prisma, excluding embedding: 4.35 ms for vector and 5.11 ms for hybrid. Median hybrid SSE completion: 2311 ms. This is a local workload, not a capacity estimate.

## Retrieval misses
A dash indicates missing support in the top eight. For multiple sources the rank is that of the last required passage.

| Question | Expected evidence | Vector rank | Hybrid rank |
|---|---|---:|---:|
| On service TX/730016, how many seats are listed at Jarrow? | Briarwick-transit.pdf p. 16 | - | 1 |
| What is the overnight bicycle fee ceiling in cents for TX/730154? | Briarwick-transit.pdf p. 154 | - | 1 |
| On service TX730517, how many seats are listed at Kingsmere? | Durness-transit.pdf p. 17 | - | - |
| What is the overnight bicycle fee ceiling in cents for TX730529? | Durness-transit.pdf p. 29 | - | - |
| On service 731019, how many seats are listed at Millhaven? | Elmhurst-transit.pdf p. 19 | - | - |
| On service TX.731518, how many seats are listed at Lanford? | Fallowby-transit.pdf p. 18 | - | - |
| What is the overnight bicycle fee ceiling in cents for TX.731535? | Fallowby-transit.pdf p. 35 | - | - |
| What is the overnight bicycle fee ceiling in cents for TX/732031? | Glenhaven-transit.pdf p. 31 | - | 1 |
| On service TX732516, how many seats are listed at Jarrow? | Hillcross-transit.pdf p. 16 | - | - |
| What is the overnight bicycle fee ceiling in cents for TX732529? | Hillcross-transit.pdf p. 29 | - | - |
| On service 733016, how many seats are listed at Jarrow? | Ingleby-transit.pdf p. 16 | - | - |
| On service TX.733520, how many seats are listed at Norbrook? | Jarrow-transit.pdf p. 20 | - | - |
| What is the overnight bicycle fee ceiling in cents for TX.733531? | Jarrow-transit.pdf p. 31 | - | - |
| What is the overnight bicycle fee ceiling in cents for TX/734034? | Kingsmere-transit.pdf p. 34 | - | 1 |
| On service TX734516, how many seats are listed at Jarrow? | Lanford-transit.pdf p. 16 | - | - |
| On service TX.735519, how many seats are listed at Millhaven? | Norbrook-transit.pdf p. 19 | - | - |
| What is the overnight bicycle fee ceiling in cents for TX.735535? | Norbrook-transit.pdf p. 35 | - | - |
| What was the Spring swim time in milliseconds for Jarrow Khan from the Valeport club? | Valeport-swim.xlsx | - | - |
| For ticket block f301_226, how many places have already been reserved? | Briarwick-festival.csv | - | 1 |
| For ticket block f302_219, how many places have already been reserved? | Durness-festival.csv | - | 1 |
| For ticket block f308_217, how many places have already been reserved? | Jarrow-festival.csv | - | 1 |
| For ticket block f309_210, how many places have already been reserved? | Kingsmere-festival.csv | - | 1 |
| For ticket block f313_209, how many places have already been reserved? | Oakleigh-festival.csv | - | 1 |
| For ticket block f314_212, how many places have already been reserved? | Penfield-festival.csv | - | 1 |
| For ticket block f315_227, how many places have already been reserved? | Rosedale-festival.csv | - | 1 |
| For ticket block f316_217, how many places have already been reserved? | Stonewick-festival.csv | - | 1 |
| For ticket block f319_226, how many places have already been reserved? | Valeport-festival.csv | - | 1 |
| For Briarwick, give both the hours needed to move a school museum trip and the retention period in days for broadcast programming. | Briarwick-museum.docx; Briarwick-radio.txt | - | - |
| For Glenhaven, give both the hours needed to move a school museum trip and the retention period in days for broadcast programming. | Glenhaven-museum.docx; Glenhaven-radio.txt | - | - |
| For Millhaven, give both the hours needed to move a school museum trip and the retention period in days for broadcast programming. | Millhaven-museum.docx; Millhaven-radio.txt | - | - |

## Generated answers
| Question | Expected | Vector | Hybrid |
|---|---|---|---|
| On service TX/730016, how many seats are listed at Jarrow? | 144 | Fail — I cannot find the answer in the supplied documents. | Pass — On service TX/730016, there are 144 seats listed at Jarrow [1]. (Briarwick-transit.pdf / Page 16) |
| What is the overnight bicycle fee ceiling in cents for TX/730154? | 4412 | Fail — I cannot find the answer in the supplied documents. None of the provided excerpts contain information for service TX/730154. | Pass — For service TX/730154, the maximum overnight cycle storage charge (bicycle fee ceiling) is 4412 cents per bicycle [1]. (Briarwick-transit.pdf / Page 154) |
| On service TX730517, how many seats are listed at Kingsmere? | 571 | Fail — I cannot find the answer in the supplied documents as service TX730517 (or TX/730517) is not listed. | Fail — I cannot find the answer in the supplied documents, as there is no mention of service TX730517. |
| On service 731019, how many seats are listed at Millhaven? | 145 | Fail — I cannot find the answer in the supplied documents. The provided excerpts do not contain information for service 731019. | Fail — I cannot find the answer in the provided documents. The excerpts list information for other services (such as Service 735019), but do not contain information for Service 731019. |
| On service TX.731518, how many seats are listed at Lanford? | 339 | Fail — I cannot find information for service TX.731518 in the supplied documents. However, for service TX734518, 119 seats are listed at Lanford [2]. (Lanford-transit.pdf / Page 18) | Fail — I cannot find information for service TX.731518 in the supplied documents. However, on service TX734518, there are 119 seats listed at Lanford [2]. (Lanford-transit.pdf / Page 18) |
| What is the overnight bicycle fee ceiling in cents for TX.731535? | 3527 | Fail — I cannot find the answer in the supplied documents. | Fail — I cannot find the answer in the supplied documents. |
| On service TX/732021, how many seats are listed at Oakleigh? | 425 | Pass — On service TX/732021, 425 seats are listed at Oakleigh [3]. (Glenhaven-transit.pdf / Page 21) | Pass — On service TX/732021, 425 seats are listed at Oakleigh [1]. (Glenhaven-transit.pdf / Page 21) |
| On service TX732516, how many seats are listed at Jarrow? | 414 | Fail — Based on the provided documents, on service TX.733516 (Timetable 16), there are 391 seats listed at the Jarrow stop [8]. I cannot find any listing specifically for "TX732516". (Jarrow-transit.pdf / Page 16) | Fail — I cannot find information for service TX732516 in the supplied documents. If you are referring to service TX.733516, there are 391 seats listed at Jarrow [8]. (Jarrow-transit.pdf / Page 16) |
| On service 733016, how many seats are listed at Jarrow? | 494 | Fail — I cannot find the answer in the supplied documents. Service 733016 is not mentioned. | Fail — I cannot find the answer in the supplied documents. The provided excerpts do not contain information for service 733016. |
| What is the overnight bicycle fee ceiling in cents for 733030? | 4789 | Pass — The maximum overnight cycle storage charge for Service 733030 is 4789 cents per bicycle [2]. (Ingleby-transit.pdf / Page 30) | Pass — The maximum overnight bicycle storage charge for service 733030 is 4789 cents per bicycle [2]. (Ingleby-transit.pdf / Page 30) |
| On service TX.733520, how many seats are listed at Norbrook? | 584 | Fail — I cannot find information about service TX.733520 in the provided documents. (Note: Excerpt [4] lists details for service TX.735520, which has 392 seats listed at Norbrook). (Norbrook-transit.pdf / Page 20) | Fail — I cannot find information for service TX.733520 in the provided documents. However, service TX.735520 lists 392 seats at Norbrook [4]. (Norbrook-transit.pdf / Page 20) |
| On service TX/734023, how many seats are listed at Rosedale? | 373 | Pass — On service TX/734023, 373 seats are listed at Rosedale [5]. (Kingsmere-transit.pdf / Page 23) | Pass — On service TX/734023, 373 seats are listed at Rosedale [1]. (Kingsmere-transit.pdf / Page 23) |
| On service TX734516, how many seats are listed at Jarrow? | 525 | Fail — I cannot find the answer in the supplied documents. Service TX734516 is not mentioned in the provided excerpts. | Fail — I cannot find the answer in the provided documents. Service TX734516 is not mentioned in the supplied excerpts. |
| What is the overnight bicycle fee ceiling in cents for TX734534? | 6857 | Pass — The maximum overnight cycle storage charge for TX734534 is 6857 cents per bicycle [6]. (Lanford-transit.pdf / Page 34) | Pass — The maximum overnight cycle storage fee for service TX734534 is 6857 cents per bicycle [6]. (Lanford-transit.pdf / Page 34) |
| On service 735021, how many seats are listed at Oakleigh? | 306 | Pass — On service 735021, 306 seats are listed at Oakleigh [2]. (Millhaven-transit.pdf / Page 21) | Pass — On service 735021, there are 306 seats listed at Oakleigh [2]. (Millhaven-transit.pdf / Page 21) |
| On service TX.735519, how many seats are listed at Millhaven? | 285 | Fail — I cannot find the answer in the supplied documents as service TX.735519 is not mentioned. | Fail — I cannot find the answer in the supplied documents. Service TX.735519 is not mentioned in the provided excerpts. |
| How many hours ahead must a teacher normally tell Durness museum to reschedule a class trip? | 45 | Pass — To move a school visit to another date at Durness museum, the organiser must give at least 45 hours of advance warning [1]. (Durness-museum.docx / Section 1) | Pass — To reschedule a school visit to another date, the organiser must give Durness museum at least 45 hours of advance warning [1]. (Durness-museum.docx / Section 1) |
| How many hours ahead must a teacher normally tell Ingleby museum to reschedule a class trip? | 50 | Pass — To reschedule a school visit to Ingleby Museum, the organiser must give at least 50 hours of advance warning [1]. (Ingleby-museum.docx / Section 1) | Pass — To reschedule a school visit to another date, the organiser must normally give Ingleby museum at least 50 hours of advance warning [1]. (Ingleby-museum.docx / Section 1) |
| How many hours ahead must a teacher normally tell Norbrook museum to reschedule a class trip? | 109 | Pass — To move a school visit to another date, the organiser must normally give Norbrook museum at least 109 hours of advance warning [1]. (Norbrook-museum.docx / Section 1) | Pass — To move a school visit to another date, the organiser must normally give Norbrook museum at least 109 hours of advance warning [1]. (Norbrook-museum.docx / Section 1) |
| How many hours ahead must a teacher normally tell Thornbury museum to reschedule a class trip? | 74 | Pass — To move a school visit to another date at Thornbury museum, the organiser must normally give at least 74 hours of advance warning [1]. (Thornbury-museum.docx / Section 1) | Pass — Normally, the organiser must give Thornbury museum at least 74 hours of advance warning to move a school visit to another date [1]. (Thornbury-museum.docx / Section 1) |
| What was the Spring swim time in milliseconds for Elmhurst Russo from the Elmhurst club? | 36511 | Fail — I cannot find the answer in the supplied documents, as there is no mention of "Spring" or seasonal swim times. | Fail — I cannot find the answer in the documents because the provided excerpts do not specify which swim times correspond to the Spring season. |
| What was the Spring swim time in milliseconds for Fallowby Russo from the Jarrow club? | 34791 | Fail — I cannot find the answer in the documents. The provided excerpts do not mention "Spring" or specify which swim season the data represents. For Fallowby Russo under the Jarrow club, the documents provide two different swim times without season labels: 38,129 ms [5] and 34,791 ms [8]. (Jarrow-swim.xlsx / Autumn · row 1; Jarrow-swim.xlsx / Spring · row 1) | Fail — I cannot find the answer in the documents because the provided excerpts do not specify which swim times correspond to the "Spring" season. |
| What was the Spring swim time in milliseconds for Thornbury Russo from the Oakleigh club? | 41053 | Fail — I cannot find the answer in the provided documents, as there is no mention of seasons (such as Spring) associated with the swim times. | Fail — I cannot find the answer in the supplied documents, as they do not indicate seasons (such as Spring) for the recorded swim times. For Thornbury Russo from the Oakleigh club, the documents list conflicting swim times of 41,053 ms [1] and 42,348 ms [2] without specifying the season for either. (Oakleigh-swim.xlsx / Spring · row 30; Oakleigh-swim.xlsx / Autumn · row 30) |
| What was the Spring swim time in milliseconds for Ingleby Khan from the Upton club? | 51942 | Fail — I cannot find the answer in the documents because none of the excerpts mention or identify a "Spring" season. The documents contain two swim times for Ingleby Khan from the Upton club: - 51942 ms [3] - 53149 ms [4] (Upton-swim.xlsx / Spring · row 32; Upton-swim.xlsx / Autumn · row 32) | Fail — I cannot find the answer in the documents, as none of the provided excerpts mention seasons such as Spring. |
| For ticket block f304_197, how many places have already been reserved? | 851 | Pass — For ticket block F304_197, 851 places have already been reserved [1]. (Fallowby-festival.csv / Section 1) | Pass — For ticket block F304_197, 851 places have already been reserved [1]. (Fallowby-festival.csv / Section 1) |
| For ticket block f309_210, how many places have already been reserved? | 446 | Fail — I cannot find the answer in the supplied documents. | Pass — For ticket block F309_210, 446 places have already been reserved [1]. (Kingsmere-festival.csv / Section 2) |
| For ticket block f314_212, how many places have already been reserved? | 888 | Fail — I cannot find the answer in the supplied documents. | Pass — For ticket block F314_212, 888 places have already been reserved [1]. (Penfield-festival.csv / Section 2) |
| For ticket block f319_226, how many places have already been reserved? | 466 | Fail — I cannot find the answer in the documents. | Pass — 466 places have already been reserved for ticket block F319_226 [1]. (Valeport-festival.csv / Section 2) |
| For Briarwick, give both the hours needed to move a school museum trip and the retention period in days for broadcast programming. | 48, 42 | Fail — The retention period for broadcast programming (local programming) in Briarwick is 42 days [1]. I cannot find the answer regarding the hours needed to move a school museum trip in the provided documents. (Briarwick-radio.txt / Section 1) | Fail — For broadcast programming, local programming in Briarwick is retained for 42 days following broadcast [1]. I cannot find the answer regarding the hours needed to move a school museum trip in the supplied documents. (Briarwick-radio.txt / Section 1) |
| For Fallowby, give both the hours needed to move a school museum trip and the retention period in days for broadcast programming. | 59, 20 | Pass — To move a school museum trip in Fallowby, at least 59 hours of advance warning is required [2]. Local broadcast programming is retained for 20 days following broadcast [1]. (Fallowby-museum.docx / Section 1; Fallowby-radio.txt / Section 1) | Pass — To move a school museum visit in Fallowby, at least 59 hours of advance warning must be given [2]. The retention period for broadcast local programming is 20 days following broadcast [1]. (Fallowby-museum.docx / Section 1; Fallowby-radio.txt / Section 1) |
| For Ingleby, give both the hours needed to move a school museum trip and the retention period in days for broadcast programming. | 50, 31 | Pass — To move a school museum trip in Ingleby, at least 50 hours of advance warning is required [1]. For broadcast programming in Ingleby, local programming is retained for 31 days following broadcast [2]. (Ingleby-museum.docx / Section 1; Ingleby-radio.txt / Section 1) | Pass — For Ingleby, moving a school museum trip requires at least 50 hours of advance warning [1]. Local broadcast programming is retained for 31 days following broadcast [2]. (Ingleby-museum.docx / Section 1; Ingleby-radio.txt / Section 1) |
| For Lanford, give both the hours needed to move a school museum trip and the retention period in days for broadcast programming. | 35, 48 | Pass — For Lanford, moving a school museum trip requires at least 35 hours of advance warning [2]. Local broadcast programming is retained for 48 days following broadcast [1]. (Lanford-museum.docx / Section 1; Lanford-radio.txt / Section 1) | Pass — For Lanford: * Moving a school museum trip requires at least 35 hours of advance warning [2]. * Local broadcast programming is retained for 48 days following broadcast [1]. (Lanford-museum.docx / Section 1; Lanford-radio.txt / Section 1) |
| How many days does Oakleigh radio keep local shows on file after they air? | 24 | Pass — Oakleigh community radio retains local programming for 24 days following broadcast [1]. (Oakleigh-radio.txt / Section 1) | Pass — Oakleigh radio retains local programming for 24 days following broadcast [1]. (Oakleigh-radio.txt / Section 1) |
| How many days does Stonewick radio keep local shows on file after they air? | 33 | Pass — Stonewick radio retains local programming for 33 days following broadcast [1]. (Stonewick-radio.txt / Section 1) | Pass — Stonewick radio retains local programming for 33 days following broadcast [1]. (Stonewick-radio.txt / Section 1) |
| How many days does Valeport radio keep local shows on file after they air? | 38 | Pass — Valeport community radio keeps local programming on file for 38 days following broadcast [1]. (Valeport-radio.txt / Section 1) | Pass — Valeport radio keeps local programming on file for 38 days following broadcast [1]. (Valeport-radio.txt / Section 1) |
| How many days does Zetland radio keep local shows on file after they air? | 78 | Pass — Zetland radio retains local programming for 78 days following broadcast [1]. (Zetland-radio.txt / Section 1) | Pass — Zetland radio retains local programming for 78 days following broadcast [1]. (Zetland-radio.txt / Section 1) |
| What is the contact telephone number of the Durness museum director? | Abstain | Pass — I cannot find the answer in the supplied documents. | Pass — I cannot find the answer to your question in the provided documents. |
| How much is the lost ticket fine for service TX/999999? | Abstain | Pass — I cannot find the answer in the supplied documents. | Pass — I cannot find the answer in the supplied documents. |
| Who won the 1984 Olympic marathon? | Abstain | Pass — I cannot find the answer to this question in the supplied documents. | Pass — I cannot find the answer to your question in the supplied documents. |
| What is the annual salary of the Ashford radio manager? | Abstain | Pass — I cannot find the answer in the supplied documents. | Pass — I cannot find the answer to this question in the provided documents. |
