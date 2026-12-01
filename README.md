# Midsem Radar 🎯
**Team ByteMe · Hack After Hours 2026 (ACM-W BPDC) · Track: EdTech / Future of Learning**

> Early-warning systems tell universities *who* is struggling. Midsem Radar reads the midsem, finds out *why*, and fixes the weeks that are left.

---

## 1. The problem and our track
**Track:** EdTech / Future of Learning

Students fall behind quietly: a few missed classes, a weak Quiz 1, a late submission. Each instructor only sees their own course, so nobody sees the full picture. At BITS Pilani Dubai in Semester I 2026-27, the official handouts schedule **four midsems in five days** (CS F351 on 19 Oct, CS F342 on 21 Oct, CS F372 on 22 Oct and MGTS F211 on 23 Oct), and then **four end-of-semester exams in nine days** (16–24 Dec; BITS calls these the *compre*). Existing early-alert systems flag *who* is at risk, usually from instructor reports, but they don't find out *why*, and they don't look across courses.

*Terms used here:* **midsem** = mid-semester exam (about week 8 of 16); **end-sem** = the final exam; **course website** = the learning platform where notes, quizzes and submissions live (Moodle at BITS; often called an LMS); **NC** = "not cleared", a fail.

**Why after the midsem:** before the midsems there are too few graded components to say anything reliable about a student. Right after them, the midsem result is in, about a third of the grade is decided, and two thirds (the quizzes, labs and the end-sem exam) can still be changed. That is the moment Midsem Radar is built for.

## 2. Our solution and architecture

Midsem Radar is for **both sides**, with a dashboard for each, connected by a phone call:

- **Class dashboard (professors and TAs):** right after the midsems, every student's probability of a **poor final result**, ranked, with plain-English reasons (starting with what the midsem marks per topic say), and a one-click **AI phone check-in**: the part no early-warning system does. The call finds out *why* the student is struggling and routes them to the right help.
- **Student dashboard (the student's own login):** only their own data, written to "you": their courses at a glance, the heavy weeks still ahead across all their courses, a what-if simulator, the end-sem marks at stake, the grade still reachable, a polite email to ask for flexibility, a "Call me now" check-in, and a chat assistant.

Switch between the two with the toggle in the header (the "Signed in as" picker stands in for a real student login in the demo).

```
OULAD (32k students) ──train──▶ risk model (gradient boosting, monotonic)
                                      │ scores
data/demo_class.json (synthetic) ──▶  │                       ElevenLabs ConvAI + Twilio
data/evaluation_schedule_2026-27 ──▶ FastAPI backend ◀──────▶ outbound check-in call
data/past_papers_tagged.json    ──▶   │      │                Groq LLM (reason
                                      ▼      ▼                classification, drafting)
              React + Vite: class dashboard (professors)  +  student dashboard (students)
            (risk radar · what-if · clash alert · Self-Advocate · marks at stake · forecaster · chat)
```

| Feature | What it does |
|---|---|
| Risk radar (class dashboard) | Probability of a poor final result, with reasons (midsem marks by topic, attendance trend, missed work) and a predicted score range for the rest of the course |
| What-if simulator | Sliders for the next three weeks (attendance, next quiz or lab, on-time tutorials, time on the course website) re-run the model live against the whole class |
| AI check-in call | ElevenLabs voice agent finds the *reason* and routes the student to the right help. The professor starts it from the class dashboard, or the student taps "Call me now" on their own. Type any number into the card to call it (blank = the default `DEMO_STUDENT_PHONE`) |
| After the call | Groq reads the transcript and writes the teacher's follow-up: what the student wants, their words mapped to the course's topics ("coding" → MIPS assembly programming), every promise the agent made, and a dated to-do list (book the TA slot, share past-exam practice, a study plan to the end-sem exam, a check-back). The teacher ticks items off; the student sees each one, and the booked slot, on their own dashboard. The class dashboard lists every call with what is still open. Offline, a rules-based reader fills in the same plan. Calls are saved in the gitignored `data/runtime/` |
| Clash detector | Combines all course schedules and flags the heavy windows still ahead (3 quizzes in 10 days in November; 4 end-sem exams in 9 days in December) |
| Self-Advocate | Drafts a polite, evidence-backed email asking the professor for flexibility; the student edits and sends it themselves |
| Marks at Stake | Topic weightage in past end-sem exam papers × the student's own midsem and tutorial score per topic → end-sem marks at risk, plus the marks on topics still to come |
| Grade forecaster | Average needed on the remaining components for each grade band (BITS grades on a curve; the official fail line is 40% of the class median), compared with the model's predicted score: on track / stretch / big jump |
| Radar Assistant (AI chat) | Ask in plain English ("who needs help first?" for professors, "what should I revise first?" for students); answers are grounded in the class's or student's own risk, reasons, clash, Marks at Stake and forecast (Groq, with an offline fallback) |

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

**Phone calls (Twilio).** Calls go out from your Twilio number through ElevenLabs. Import the number once in ElevenLabs (Phone Numbers > Import from Twilio); ElevenLabs keeps the Twilio credentials, so the app needs no Twilio SID or token. Then set `TWILIO_PHONE_NUMBER` to that number and the backend looks up its ElevenLabs ID (`GET /v1/convai/phone-numbers`), or set `ELEVENLABS_AGENT_PHONE_NUMBER_ID` directly. `DEMO_STUDENT_PHONE` is the default phone to call; any number typed into the check-in card overrides it (with its country code, e.g. `+971 50 123 4567`).

**Demo vs live mode.** `DEMO_MODE=1` (or missing keys) keeps everything offline: the check-in call "rings" and returns a seeded result, clearly badged *DEMO MODE* in the UI. With ElevenLabs keys set and `DEMO_MODE=0`, "Check in" places a real phone call to `DEMO_STUDENT_PHONE` through the ElevenLabs Conversational AI outbound-call API (Twilio), and the dashboard polls the conversations API for the transcript and analysis. LLM features (reason classification, Self-Advocate polish, question tagger) run on **Groq** when `GROQ_API_KEY` is set (model `openai/gpt-oss-120b` by default, override with `GROQ_MODEL`) and fall back to offline implementations otherwise: a keyword classifier and a fixed email template, both labelled in the UI.

## 3. The AI / data component

**What it does:** right after the midsems, a gradient-boosting classifier predicts, for each student in a class, the probability of a **poor final result** (in OULAD: fail or withdraw, the analogue of a poor end-sem result or an NC). It uses only what is known by the midsem: the **midsem score**, the other scores so far (quizzes, labs), attendance/engagement, its trend, on-time and missed submissions, and activity on the course website — each as a percentile within the class. Quantile regressors (10th/50th/90th) predict the student's average on the remaining components. Because every feature is class-relative, the model trained on Open University students transfers to scoring a BITS class, and the what-if sliders re-rank the student against their own class and re-run the same model — nothing in the demo is canned.

**Why after the midsem:** before it there are too few graded components to say anything reliable. The data agrees: the midsem score is by far the strongest signal (permutation importance: AUC drop 0.120, vs 0.015 for the next feature).

**Why we chose it:** gradient boosting on tabular engagement data is the strongest simple baseline for this kind of problem; with **monotonic constraints** (more attendance can never raise predicted risk) the what-if simulator is guaranteed to behave sensibly, and the model stays explainable enough to generate plain-English reasons from its own inputs. A voice check-in (ElevenLabs) closes the loop that dashboards leave open: the *reason* behind the numbers — overload, topic gap, health, personal — comes from a two-minute conversation, classified into a routing decision.

**How we tested it:** temporal hold-out. In every OULAD module-presentation the "midsem" is the first tutor-marked assessment after the first third of the module (it falls 34–49% of the way through, like a BITS midsem around week 8 of 16), and the timeline is cut on its due date. Trained on the 2013B/2013J/2014B presentations (16,919 students), tested on all seven 2014J module-presentations (**8,344 students the model never saw, from a later academic term**). The decision threshold (0.16) was picked on grouped out-of-fold predictions from the training set only, maximising F2.

| Test | Data | Metric | Result | Baseline |
|---|---|---|---|---|
| Risk model (right after the midsem) | OULAD 2014J hold-out, n=8,344 | ROC-AUC | **0.879** | logistic reg.: 0.860 |
| | | Recall (poor final result) | **0.921** | rule: 0.685 |
| | | F1 / F2 | 0.657 / **0.793** | rule: 0.683 / 0.685 |
| Same flag budget (2,905 flags) | same | recall / precision | **0.738** / **0.733** | rule: 0.685 / 0.681 |
| Predicted score on the remaining work | 2014J students with later scores | MAE (median) | **10.1 marks** | predict class median: 13.72 |
| Fairness check | OULAD gender / disability | recall gap | gender 0.021 · disability 0.014 | — |
| Reason classifier (Groq, openai/gpt-oss-120b) | 38 scripted check-in transcripts, all 5 categories | accuracy | **94.7%** (36/38) | offline keyword fallback: 86.8% |
| Question tagger (Groq, openai/gpt-oss-120b) | ToC 2025-26 midsem, 15 questions with official course-learning-outcome (CLO) tags | agreement | **93.3%** (14/15); 96.7% marks-weighted | — |

The rule baseline is what a department would do after midsems anyway: *flag anyone who failed (<40) or missed the midsem, or is in the bottom quartile of engagement.*

**LLM evaluations:** both misses of the reason classifier are honest edge cases: a student taking extra tutoring work for money (labelled *personal*, predicted *overload*) and one who "lost motivation" (labelled *other*, predicted *personal*). The tagger's one miss (B9a, closure under reversal) went to CLO1, whose description literally mentions closure; the official tag is CLO2. Single runs at temperature 0; full outputs in `models/reason_metrics.json` and `models/tagger_metrics.json`.

**Why recall over precision:** a missed struggling student costs a failed course or an NC; a false positive costs one friendly, optional phone call. We tuned the threshold for F2 (recall weighted double). The price is a high flag rate (62% of students at the operating threshold, where 35% actually end in fail/withdraw), so the dashboard's red tier is reserved for 70%+ risk and the professor sees a short list. At the **same** flag budget as the rule, the model still catches more struggling students (73.8% vs 68.5%) with better precision (73.3% vs 68.1%) — the gain is ranking skill, not just flagging more people.

**Fairness:** on the held-out set the recall gap is 0.021 across gender (F 0.909 / M 0.930) and 0.014 across disability (N 0.920 / Y 0.934); the false-positive-rate gap across disability is 0.080 (students with disabilities get somewhat more check-in offers, which — given the intervention is an offer of help — we consider acceptable for a prototype but would calibrate per group in a pilot). Full numbers in `models/metrics.json`, surfaced in the app under **About the model**.

**Honest limitations:** trained on OULAD (UK Open University distance-learning data), not BITS data; the "midsem" is proxied by the first tutor-marked assignment (TMA) after the first third of the module and "poor final result" by fail/withdraw; grade bands under relative grading are estimates; the demo class is fully synthetic (`ml/make_demo_class.py`, fixed seed, dated 2 Nov 2026). Next step: a consented pilot with real LMS data.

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
| Rithik Subramanium | Presenter 1: opens the pitch, AI/data and impact; plays the student on the live call; scripted check-in transcripts, testing |
| Mohamed Muzammil | Presenter 2: runs the live demo; deck, backup video |

**Privacy:** students opt in; risk is framed as an offer of help, never a label; only the student sees their own detail; nothing is sent without the student's review; no real student data anywhere in the repo.

Pitch deck: [`/pitch`](pitch/)
