# Midsem Radar 🎯
**Team ByteMe · Hack After Hours 2026 (ACM-W BPDC) · Track: EdTech / Future of Learning**

> Early-warning systems tell universities *who* is struggling. Midsem Radar finds out *why*, and fixes the week that's breaking them.

---

## 1. The problem and our track
**Track:** EdTech / Future of Learning

Students fall behind quietly: a few missed classes, a weak Quiz 1, a late submission. Each instructor only sees their own course, so nobody sees the full picture. At BITS Pilani Dubai in Semester I 2026-27, the official handouts schedule **four midsems in five days** (CS F351 on 19 Oct, CS F342 on 21 Oct, CS F372 on 22 Oct and MGTS F211 on 23 Oct). Existing early-alert systems flag *who* is at risk, usually from instructor reports, but they don't find out *why*, and they don't look across courses.

## 2. Our solution and architecture
_TODO (fill in after the build): a short description, an architecture diagram, and screenshots._

| Feature | What it does |
|---|---|
| Risk radar | Probability of a poor midsem, with reasons and a predicted score range |
| What-if simulator | Sliders re-run the model live |
| AI check-in call | ElevenLabs voice agent finds the *reason* and routes the student to the right help |
| Clash detector | Combines all course schedules and flags heavy weeks |
| Self-Advocate | Drafts an evidence-backed extension request for the student to review |
| Marks at Stake | Past-paper topic weightage × the student's weak topics → estimated marks at risk |
| Grade forecaster | Marks needed in the remaining components for each grade band (relative grading, NC rule) |

### Setup
_TODO: prerequisites, `.env` from `.env.example`, install, run, demo mode._

## 3. The AI / data component
**What it does:** _TODO_
**Why we chose it:** _TODO (e.g. gradient boosting on tabular engagement data, explainable reasons, fast what-if)_
**How we tested it:**

| Test | Data | Metric | Result | Baseline |
|---|---|---|---|---|
| Risk model (early prediction) | OULAD held-out presentations/students | ROC-AUC / F1 / recall | _TODO_ | _TODO (rule baseline)_ |
| Fairness check | OULAD gender / disability | recall gap | _TODO_ | – |
| Reason classifier | ~40 scripted check-in transcripts | accuracy | _TODO_ | – |
| Question tagger (if built) | ToC 2025-26 midsem with official CLO tags | agreement | _TODO_ | – |

**Limitations we're open about:** the model is trained on OULAD (UK Open University) rather than BITS data, and the demo class is synthetic. The next step is a pilot with real LMS data, with consent.

## 4. Datasets, models, libraries and APIs
| Resource | Use | Credit / licence |
|---|---|---|
| OULAD (Kuzilek, Hlosta & Zdrahal, 2017) | Training and evaluating the risk model | CC BY 4.0; *Scientific Data* 4, 170171 |
| OULAD `.RData` mirror (ehoward1/oulad_data) | Data access | Mirror of the above |
| BITS Pilani Dubai 2026-27 course handouts | Evaluation schedules, CLO maps (derived JSON only) | Used with team access; raw files not redistributed |
| Past BITS papers (CA, OS, ToC) | Topic weightage (our own summaries only) | Raw papers not redistributed |
| ElevenLabs Conversational AI + Twilio | Check-in phone calls | ElevenLabs / Twilio terms |
| Anthropic Claude API | Reason classification, drafting, tagging | Anthropic terms |
| _TODO: libraries_ | | _licences_ |

## 5. Team ByteMe
| Member | Role |
|---|---|
| Nabeel | _TODO_ |
| Vishal | _TODO_ |
| _Presenter 1_ | Pitch, demo, testing, README |
| _Presenter 2_ | Pitch, demo, testing, deck |

Pitch deck: [`/pitch`](pitch/)
