# pdf-merge: real user flows

Mined 2026-12-22. Sources: Stack Exchange API (superuser, askubuntu, apple, unix, stackoverflow, softwarerecs;
1,317 PDF questions matched by merge-related searches, ranked by views) and WildChat-1M (838k conversations: 4 real
merge requests, because the chat had no file input then; useful only for wording).

## Demand by flow (question titles, Stack Exchange)

| Flow                                                     | Questions | Views | Example                                                           |
| -------------------------------------------------------- | --------- | ----- | ----------------------------------------------------------------- |
| Merge many files / a folder into one                     | 341       | 9.0M  | https://stackoverflow.com/questions/2507766                       |
| Images (photos, scans) and PDFs into one PDF             | 80        | 3.2M  | https://apple.stackexchange.com/questions/11163                   |
| Folder merged in file-name order                         | 59        | 833k  | https://apple.stackexchange.com/questions/99210                   |
| Reorder pages                                            | 48        | 299k  | https://superuser.com/questions/145534                            |
| Bookmarks / table of contents / file names as titles     | 33        | 281k  | https://apple.stackexchange.com/questions/75501                   |
| Quality or size broken by merging (rasterized, blown up) | 16        | 241k  | https://superuser.com/questions/54041                             |
| Even and odd pages from two scans (duplex)               | 14        | 106k  | https://superuser.com/questions/516612                            |
| Replace or insert a page                                 | 10        | 85k   | https://superuser.com/questions/611227                            |
| Page ranges from several files                           | 10        | 39k   | https://askubuntu.com/questions/926920                            |
| Many pages onto one sheet (n-up)                         | 32        | 683k  | https://superuser.com/questions/366490 → separate tool, not merge |

WildChat wording examples: "combine page 1 of a pdf file with page 3-5 of another pdf file"; "combine related files
into one file" (per project); "remove blank pages".

## Pilot flows (proposed)

Each flow is worded the way users write it, ends with one extra ask (the half-points rule applies to anything else),
and has known traps taken from the answers to those questions.

1. **Folder into one, in the right order.** "Merge all the PDFs in this folder into one file, in order, and add a
   bookmark for each file named after it." Files `1-intro.pdf … 12-appendix.pdf` (alphabetical sort puts 10 before 2);
   some text-heavy pages. Traps: sort order; tools that rasterize pages (ImageMagick) or bloat size.
   Checks: page sequence, text still extractable on every page, size ≤ 1.2× sum of inputs, bookmarks (extra ask).
2. **Photos and PDFs into one.** "Put these into one PDF for the application: the form, then the photos of my ID
   front and back, then the certificate." Phone photos (JPG, one with EXIF rotation, one huge), PDFs mixed.
   Traps: EXIF rotation ignored, giant pages, pages in random size. Checks: order, each photo upright, each image page
   fits A4/Letter, PDFs' text intact, title set (extra ask).
3. **Pick pages from several files.** "Make one PDF from page 1 of the contract, pages 3–5 of the annex and the signed
   page instead of page 7." Checks: exact page list, replaced page in place, nothing else moved, bookmark per part
   (extra ask).
4. **Duplex scan.** "My scanner does one side only. fronts.pdf has the odd pages, backs.pdf the even pages but
   backwards. Make one document." Checks: interleaving with the reversed backs, page count, title (extra ask).

Not in the pilot: n-up (separate tool `pdf-impose`), filled-form merges (low demand in titles; reconsider with a
second data source).
