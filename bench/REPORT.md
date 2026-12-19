# Benchmark report

93 runs. Tokens total = fresh input + cached input + output: everything the model processed.

## By task

| Group              | Runs | Pass  | Tokens total (median) | Fresh in | Out | Turns | Tool calls | Wall s (median / p90) | Model s | Cost (median / total) |
| ------------------ | ---- | ----- | --------------------- | -------- | --- | ----- | ---------- | --------------------- | ------- | --------------------- |
| docx_redlines      | 8    | 8/8   | 253k                  | 27k      | 4k  | 7.5   | 5.5        | 29 / 38               | 24      | $0.17 / $1.51         |
| docx_redlines_hard | 8    | 8/8   | 258k                  | 29k      | 4k  | 7     | 5          | 28 / 33               | 26      | $0.18 / $1.43         |
| pdf_flat_form      | 8    | 7/8   | 249k                  | 27k      | 2k  | 9     | 7          | 14 / 17               | 12      | $0.15 / $1.30         |
| pdf_flat_form_hard | 8    | 8/8   | 305k                  | 31k      | 2k  | 9     | 7          | 20 / 22               | 17      | $0.17 / $1.44         |
| pdf_form           | 8    | 8/8   | 636k                  | 34k      | 3k  | 16.5  | 14.5       | 27 / 40               | 24      | $0.23 / $1.85         |
| pdf_form_hard      | 21   | 21/21 | 2715k                 | 365k     | 4k  | 11    | 9          | 29 / 45               | 26      | $1.74 / $35.84        |
| pptx_template      | 8    | 8/8   | 320k                  | 30k      | 2k  | 8     | 6          | 22 / 24               | 13      | $0.17 / $1.46         |
| pptx_template_hard | 8    | 8/8   | 258k                  | 36k      | 2k  | 6.5   | 4.5        | 20 / 25               | 13      | $0.19 / $1.52         |
| xlsx_inputs        | 8    | 8/8   | 191k                  | 23k      | 2k  | 6     | 4          | 21 / 30               | 13      | $0.13 / $1.12         |
| xlsx_inputs_hard   | 8    | 8/8   | 185k                  | 21k      | 2k  | 4.5   | 3.5        | 17 / 26               | 15      | $0.12 / $1.00         |
| **all**            | 93   | 92/93 | 283k                  | 29k      | 3k  | 8     | 6          | 22 / 37               | 18      | $0.17 / $48.47        |

## Skill loaded vs not (same tasks)

| Group                        | Runs | Pass  | Tokens total (median) | Fresh in | Out | Turns | Tool calls | Wall s (median / p90) | Model s | Cost (median / total) |
| ---------------------------- | ---- | ----- | --------------------- | -------- | --- | ----- | ---------- | --------------------- | ------- | --------------------- |
| docx_redlines_hard: skill    | 7    | 7/7   | 261k                  | 29k      | 4k  | 7     | 5          | 29 / 33               | 26      | $0.18 / $1.27         |
| docx_redlines_hard: no skill | 1    | 1/1   | 193k                  | 25k      | 4k  | 4     | 3          | 26 / 26               | 24      | $0.16 / $0.16         |
| pdf_form: skill              | 7    | 7/7   | 669k                  | 34k      | 4k  | 17    | 15         | 30 / 40               | 26      | $0.24 / $1.75         |
| pdf_form: no skill           | 1    | 1/1   | 178k                  | 18k      | 2k  | 5     | 4          | 16 / 16               | 13      | $0.11 / $0.11         |
| pdf_form_hard: skill         | 11   | 11/11 | 4726k                 | 381k     | 5k  | 19    | 17         | 41 / 49               | 37      | $2.01 / $20.49        |
| pdf_form_hard: no skill      | 10   | 10/10 | 1928k                 | 361k     | 3k  | 7     | 6          | 24 / 30               | 21      | $1.63 / $15.35        |
| xlsx_inputs: skill           | 7    | 7/7   | 192k                  | 23k      | 2k  | 6     | 4          | 21 / 30               | 12      | $0.13 / $1.01         |
| xlsx_inputs: no skill        | 1    | 1/1   | 182k                  | 20k      | 2k  | 4     | 3          | 16 / 16               | 13      | $0.12 / $0.12         |
| xlsx_inputs_hard: skill      | 2    | 2/2   | 240k                  | 23k      | 2k  | 7     | 5          | 22 / 26               | 17      | $0.14 / $0.28         |
| xlsx_inputs_hard: no skill   | 6    | 6/6   | 159k                  | 19k      | 2k  | 3.5   | 2.5        | 17 / 24               | 14      | $0.12 / $0.72         |
| **all: skill**               | 74   | 73/74 | 292k                  | 30k      | 3k  | 8     | 6          | 23 / 39               | 18      | $0.18 / $32.02        |
| **all: no skill**            | 19   | 19/19 | 227k                  | 21k      | 3k  | 7     | 6          | 20 / 29               | 18      | $0.13 / $16.45        |

## Starting context and skill installed (controlled)

| Group                                 | Runs | Pass | Tokens total (median) | Fresh in | Out | Turns | Tool calls | Wall s (median / p90) | Model s | Cost (median / total) |
| ------------------------------------- | ---- | ---- | --------------------- | -------- | --- | ----- | ---------- | --------------------- | ------- | --------------------- |
| pdf_form_hard @ 250k, no skill        | 3    | 3/3  | 1930k                 | 361k     | 3k  | 7     | 6          | 26 / 30               | 24      | $1.64 / $5.00         |
| pdf_form_hard @ 250k, skill installed | 4    | 4/4  | 4754k                 | 381k     | 5k  | 19    | 17         | 40 / 45               | 36      | $2.02 / $7.87         |
| pdf_form_hard @ 500k, no skill        | 3    | 3/3  | 3778k                 | 731k     | 3k  | 8     | 7          | 25 / 29               | 23      | $3.27 / $9.84         |
| pdf_form_hard @ 500k, skill installed | 3    | 3/3  | 9977k                 | 748k     | 6k  | 22    | 20         | 49 / 54               | 44      | $3.99 / $11.67        |
