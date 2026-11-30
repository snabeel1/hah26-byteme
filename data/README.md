# data/

| File | What it is | Source |
|---|---|---|
| `evaluation_schedule_2026-27.json` | Evaluation components, dates, weightage, CLO mapping and policies for CS F342, CS F351, CS F372, MGTS F211 | 2026-27 course handouts (Part II) |
| `course_plans_2026-27.json` | Week → topic for each course | Same handouts |
| `past_papers_tagged.json` | Question-level marks, topic and our own one-line summary, plus topic shares per paper | Past papers: CA 2024-25 and 2025-26; OS 2024-25 and 2025-26; ToC 2023-24 and 2025-26 |

## Notes
- **Ground truth for testing AI tagging:** the CS F351 2025-26 midsem entries include `official_clo` and `official_bloom_level` from the official marking scheme.
- **Known quirks:** the CA 2025-26 midsem prints the date "29-10-2024" (a misprint). The OS 2025-26 compre header says "Mid Sem" but it is the compre. The OS 2025-26 midsem file is missing Part A. Some OS compre marks are approximate because the scan is poor quality.
- **Format changes worth showing:** the CA midsem was open book (25%, 50 marks) in 2024-25 and closed book (30%, 60 marks) in 2025-26. 2026-27 is open book 25% again, so the 2024-25 paper is the closer guide. The ToC 2026-27 midsem maps 20% to CLO3 (CFG/PDA), but the 2025-26 midsem had none.
- **Not committed:** raw PDFs of handouts or papers (staff contact details; one scan contains a student's name). If needed locally, keep them in `data/raw/` (gitignored).

## OULAD (training data)
Mirror: `https://raw.githubusercontent.com/ehoward1/oulad_data/main/<table>.RData` for the tables studentInfo, assessments, studentAssessment, courses, studentRegistration, vle, studentVle.
```python
import pyreadr
df = pyreadr.read_r("studentInfo.RData")["studentInfo"]
```
Licence CC BY 4.0. Cite: Kuzilek J., Hlosta M., Zdrahal Z. (2017) Open University Learning Analytics dataset. *Sci. Data* 4:170171.
