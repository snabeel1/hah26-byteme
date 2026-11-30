# Midsem Radar 🎯
**Team ByteMe · Hack After Hours 2026 (ACM-W BPDC) · Track: EdTech / Future of Learning**

> Early-warning systems tell universities *who* is struggling. Midsem Radar finds out *why*, and fixes the week that's breaking them.

---

## 1. The problem and our track
**Track:** EdTech / Future of Learning

Students fall behind quietly: a few missed classes, a weak Quiz 1, a late submission. Each instructor only sees their own course, so nobody sees the full picture. At BITS Pilani Dubai in Semester I 2026-27, the official handouts schedule **four midsems in five days** (CS F351 on 19 Oct, CS F342 on 21 Oct, CS F372 on 22 Oct and MGTS F211 on 23 Oct). Existing early-alert systems flag *who* is at risk, usually from instructor reports, but they don't find out *why*, and they don't look across courses.

## 2. Our solution and architecture

Midsem Radar scores every student's probability of a poor midsem **weeks before it happens**, explains the score in plain English, lets the student simulate their way out of it, and — the part no early-warning system does — **phones the student** with a friendly AI check-in that finds out *why* they're struggling and routes them to the right help.

```
OULAD (32k students) ──train──▶ risk model (gradient boosting, monotonic)
                                      │ scores
data/demo_class.json (synthetic) ──▶  │                       ElevenLabs ConvAI + Twilio
data/evaluation_schedule_2026-27 ──▶ FastAPI backend ◀──────▶ outbound check-in call
data/past_papers_tagged.json    ──▶   │      │                Groq LLM (reason
                                      ▼      ▼                classification, drafting)
                             React + Vite dashboard
            (risk radar · what-if · clash alert · Self-Advocate · marks at stake · forecaster)
```

| Feature | What it does |
|---|---|
| Risk radar | Probability of a poor midsem, with reasons and a predicted score range |
| What-if simulator | Sliders re-run the model live against the whole class |
| AI check-in call | ElevenLabs voice agent finds the *reason* and routes the student to the right help |
| Clash detector | Combines all course schedules and flags heavy weeks |
| Self-Advocate | Drafts an evidence-backed extension request for the student to review |
| Marks at Stake | Past-paper topic weightage × the student's weak topics → estimated marks at risk |
| Grade forecaster | Marks needed in the remaining components for each grade band (relative grading, NC rule) |
| Radar Assistant (AI chat) | Ask in plain English ("who needs help first?", "what should I revise?"); answers are grounded in the class's or student's own risk, reasons, clash, Marks at Stake and forecast (Groq, with an offline fallback) |

### Setup
Prerequisites: Python 3.12+, Node 20+.

```bash
# backend
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt           # (Linux/mac: .venv/bin/pip)
cp backend/keys.example.py backend/keys.py              # fill in your keys (gitignored); or use .env
.venv/Scripts/python -m uvicorn backend.app:app --port 8000

# frontend (second terminal)
cd frontend && npm install && npm run dev                # opens http://localhost:5173
```

To retrain from scratch (downloads ~40 MB of OULAD into gitignored `data/raw/`):
```bash
.venv/Scripts/python ml/download_oulad.py
.venv/Scripts/python ml/train_risk_model.py              # writes models/risk_model.joblib + metrics.json
.venv/Scripts/python ml/make_demo_class.py               # regenerates the synthetic class
.venv/Scripts/python ml/eval_reason_classifier.py        # reason-classifier numbers
.venv/Scripts/python ml/eval_question_tagger.py          # needs GROQ_API_KEY
```

**Where keys go.** Put API keys and the demo phone number in `backend/keys.py` (copied from `backend/keys.example.py`) or in `.env` (copied from `.env.example`). Both are gitignored; `keys.py` wins where both set a value. Never put keys in any other file: this repo is public.

**Phone calls (Twilio).** Calls go out from your Twilio number through ElevenLabs. Import the number once in ElevenLabs (Phone Numbers > Import from Twilio); ElevenLabs keeps the Twilio credentials, so the app needs no Twilio SID or token. Then set `TWILIO_PHONE_NUMBER` to that number and the backend looks up its ElevenLabs ID (`GET /v1/convai/phone-numbers`), or set `ELEVENLABS_AGENT_PHONE_NUMBER_ID` directly. `DEMO_STUDENT_PHONE` is the phone that gets called.

**Demo vs live mode.** `DEMO_MODE=1` (or missing keys) keeps everything offline: the check-in call "rings" and returns a seeded result, clearly badged *DEMO MODE* in the UI. With ElevenLabs keys set and `DEMO_MODE=0`, "Check in" places a real phone call to `DEMO_STUDENT_PHONE` through the ElevenLabs Conversational AI outbound-call API (Twilio), and the dashboard polls the conversations API for the transcript and analysis. LLM features (reason classification, Self-Advocate polish, question tagger) run on **Groq** when `GROQ_API_KEY` is set (model `openai/gpt-oss-120b` by default, override with `GROQ_MODEL`) and fall back to offline implementations otherwise: a keyword classifier and a fixed email template, both labelled in the UI.

## 3. The AI / data component

**What it does:** a gradient-boosting classifier predicts, for each student in a class, the probability of a poor midsem (*score < 40% or not submitted*) using **only information available in the first third of the course**: attendance/engagement percentile, engagement trend, quiz scores relative to the class, submission timeliness, missed submissions, and LMS activity percentile. Quantile regressors (10th/50th/90th) add a predicted score range. All features are class-relative percentiles, so the model trained on Open University students transfers to scoring a BITS class, and the what-if sliders re-rank the student against their own class and re-run the same model — nothing in the demo is canned.

**Why we chose it:** gradient boosting on tabular engagement data is the strongest simple baseline for this kind of problem; with **monotonic constraints** (more attendance can never raise predicted risk) the what-if simulator is guaranteed to behave sensibly, and the model stays explainable enough to generate plain-English reasons from its own inputs. A voice check-in (ElevenLabs) closes the loop that dashboards leave open: the *reason* behind the numbers — overload, topic gap, health, personal — comes from a two-minute conversation, classified into a routing decision.

**How we tested it:** temporal hold-out — trained on the 2013B/2013J/2014B presentations of OULAD (17,186 students), tested on all seven 2014J module-presentations (**8,534 students the model never saw, from a later academic term**). The decision threshold (0.14) was picked on grouped out-of-fold predictions from the training set only, maximising F2.

| Test | Data | Metric | Result | Baseline |
|---|---|---|---|---|
| Risk model (early prediction) | OULAD 2014J hold-out, n=8,534 | ROC-AUC | **0.895** | rule: n/a · logistic reg.: 0.889 |
| | | Recall (at-risk) | **0.906** | rule: 0.737 |
| | | F1 / F2 | 0.597 / **0.751** | rule: 0.606 / 0.678 |
| Same flag budget (3,064 flags) | same | recall | **0.825** | rule: 0.737 |
| Predicted score range | 2014J students who sat the TMA | MAE (median) | **10.3 marks** | predict class median: 13.6 |
| Fairness check | OULAD gender / disability | recall gap | gender 0.055 · disability 0.022 | — |
| Reason classifier (Groq, openai/gpt-oss-120b) | 38 scripted check-in transcripts, all 5 categories | accuracy | **94.7%** (36/38) | offline keyword fallback: 86.8% |
| Question tagger (Groq, openai/gpt-oss-120b) | ToC 2025-26 midsem, 15 questions with official CLO tags | agreement | **93.3%** (14/15); 96.7% marks-weighted | — |

**LLM evaluations:** both misses of the reason classifier are honest edge cases: a student taking extra tutoring work for money (labelled *personal*, predicted *overload*) and one who "lost motivation" (labelled *other*, predicted *personal*). The tagger's one miss (B9a, closure under reversal) went to CLO1, whose description literally mentions closure; the official tag is CLO2. Single runs at temperature 0; full outputs in `models/reason_metrics.json` and `models/tagger_metrics.json`.

**Why recall over precision:** a missed struggling student costs a failed midsem; a false positive costs one friendly, optional phone call. We tuned the threshold for F2 (recall weighted double) and report that at the same flag budget as the rule baseline, the model still finds 82.5% of struggling students vs the rule's 73.7% — so the gain is real ranking skill, not just flagging more people.

**Fairness:** on the held-out set the recall gap is 0.055 across gender (F 0.872 / M 0.927) and 0.022 across disability (N 0.909 / Y 0.887); the false-positive-rate gap across disability is 0.102 (students with disabilities get somewhat more check-in offers, which — given the intervention is an offer of help — we consider acceptable for a prototype but would calibrate per group in a pilot). Full numbers in `models/metrics.json`, surfaced in the app under **About the model**.

**Honest limitations:** trained on OULAD (UK Open University distance-learning data), not BITS data; "midsem" is proxied by the first TMA after the first third of the module; the demo class is fully synthetic (`ml/make_demo_class.py`, fixed seed). Next step: a consented pilot with real LMS data.

## 4. Datasets, models, libraries and APIs
| Resource | Use | Credit / licence |
|---|---|---|
| OULAD (Kuzilek, Hlosta & Zdrahal, 2017) | Training and evaluating the risk model | CC BY 4.0; *Scientific Data* 4, 170171 |
| OULAD `.RData` mirror (ehoward1/oulad_data) | Data access | Mirror of the above |
| BITS Pilani Dubai 2026-27 course handouts | Evaluation schedules, CLO maps (derived JSON only) | Used with team access; raw files not redistributed |
| Past BITS papers (CA, OS, ToC) | Topic weightage (our own summaries only) | Raw papers not redistributed |
| ElevenLabs Conversational AI + Twilio | Check-in phone calls | ElevenLabs / Twilio terms |
| Groq API (openai/gpt-oss-120b, Apache 2.0 weights) | Reason classification, drafting, tagging | Groq terms; model by OpenAI |
| scikit-learn 1.6, pandas, numpy, pyarrow, pyreadr | Model + data pipeline | BSD/MIT-style |
| FastAPI, uvicorn, httpx, python-dotenv | Backend | MIT/BSD |
| React 19, Vite 6, Tailwind 4, Recharts, lucide-react | Frontend | MIT/ISC |

## 5. Team ByteMe
| Member | Role |
|---|---|
| Nabeel | Voice check-in (ElevenLabs agent + outbound call), Self-Advocate, demo mode, GitHub |
| Vishal | Risk model on OULAD, evaluation numbers, what-if API, fairness check, Marks at Stake, forecaster |
| _Presenter 1_ | Pitch, demo, testing, README; plays the student on the live call |
| _Presenter 2_ | Pitch, demo, deck, backup video |

**Privacy:** students opt in; risk is framed as an offer of help, never a label; only the student sees their own detail; nothing is sent without the student's review; no real student data anywhere in the repo.

Pitch deck: [`/pitch`](pitch/)
