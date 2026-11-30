# Claude Code prompt — Midsem Radar (Team ByteMe, Hack After Hours 2026)

Paste everything below the line into Claude Code, run from the root of the `hah26-byteme` repo with this starter pack already copied in.

---

## Goal

Build **Midsem Radar**, a working web prototype for the EdTech / Future of Learning track of ACM-W BPDC's Hack After Hours hackathon. It has to be finished, tested and pushed **tonight**.

Pitch line: *"Early-warning systems tell universities who is struggling. Midsem Radar finds out why, and fixes the week that's breaking them."*

The prototype must deliver these features end to end:

1. **Risk radar**: for each student in a class, a probability of a poor midsem result with plain-English reasons (for example "attendance dropped after week 4, 2 missed submissions, Quiz 1 below class average"), plus a predicted score range.
2. **What-if simulator**: the student adjusts sliders (upcoming attendance, next quiz score, submissions on time, LMS activity) and sees the risk recalculate live from the real model.
3. **AI check-in call**: one click places a real outbound phone call through ElevenLabs Conversational AI. The agent talks to the student, works out *why* they're struggling (overload / topic gap / health / personal / other), and the result comes back to the dashboard as a reason tag, a short summary and a suggested next action (TA slot, tutor, counsellor, extension request).
4. **Clash detector**: combines every course's evaluation schedule for a student and flags heavy weeks. Professors see a class-level view, for example "x% of your class has 3+ other evaluations that week".
5. **Self-Advocate**: drafts a polite, evidence-backed extension or make-up request email to the instructor from the clash data. The student reviews it before sending; nothing is sent automatically.
6. **Marks at Stake**: combines past-paper topic weightage for a course with the student's own weak topics, and ranks topics by estimated marks the student is likely to lose.
7. **Grade forecaster**: from the course's evaluation scheme and the student's marks so far, estimates what they need in the remaining components for each grade band, given BITS relative grading and the "40% of class median" NC rule.

## Context

- **Judging criteria** (from the event brief): Innovation and problem fit 25, AI/data component 25, Technical execution 20, Impact and feasibility 15, Pitch and demo 15. The AI component must be central and the README must explain what it does, why it was chosen and how it was tested.
- **Starter pack in this repo** (read it before planning):
  - `data/evaluation_schedule_2026-27.json`: real 2026-27 evaluation schemes for CS F342, CS F351, CS F372 and MGTS F211, including dates, weightages, CLO mapping and the policies. It contains a real clash: four midsems in 19–23 Oct 2026. This is the demo's opening hook.
  - `data/course_plans_2026-27.json`: week-by-week topics per course.
  - `data/past_papers_tagged.json`: question-level tags (marks, topic, our own short summary) for past CA, OS and ToC papers, with topic shares per paper. The 2025-26 ToC midsem includes **official CLO and Bloom-level tags per question**, which act as ground truth for evaluating any AI question tagger.
  - `voice/checkin_agent.md`: system prompt, first message, dynamic variables and reason categories for the ElevenLabs check-in agent.
  - `README.md`: the required README skeleton. Fill it in with real numbers at the end.
  - `docs/`: team split and demo script, for reference only.
- **Training data**: Open University Learning Analytics Dataset (OULAD), about 32,593 students across 22 module-presentations, with assessments, submissions and daily VLE clicks. The official hosts are blocked in some environments. A mirror of the full dataset as `.RData` files is at `https://raw.githubusercontent.com/ehoward1/oulad_data/main/<table>.RData` for the tables `studentInfo`, `assessments`, `studentAssessment`, `courses`, `studentRegistration`, `vle` and `studentVle` (`studentVle` is about 23 MB). These files load in Python with `pyreadr`. Licence: CC BY 4.0, credit Kuzilek et al. 2017.
- **The model must predict early**: use only information available in roughly the first third of each module-presentation, to mirror "weeks before the midsem". The model's features must be expressible for a BITS student (attendance or engagement, quiz scores relative to class, submission timeliness, LMS activity), because the same model scores the demo class and powers the what-if sliders.
- **There is no real BITS student data.** The demo class is a realistic synthetic class of about 60 students taking the four courses above. Say so clearly in the UI footer and the README.
- **ElevenLabs**: the team already runs ElevenLabs outbound agents on a Twilio number. Outbound calls go through the ElevenLabs Conversational AI outbound-call API (Twilio), using an agent ID, an agent phone number ID and per-call dynamic variables. Transcripts and analysis are fetched afterwards via the conversations API. Check current endpoints and payloads against the ElevenLabs docs rather than assuming.
- **LLM features** (reason classification from the transcript, Self-Advocate drafting, question tagging) use the Anthropic API when `ANTHROPIC_API_KEY` is set.
- **Team**: two developers (comfortable with ML, frontend and backend) and two presenters. The developers want a polished, demo-ready UI. Choose whatever stack gets a good-looking, reliable app built fastest.

## Constraints

- **Hackathon rules:** one repo named `hah26-byteme`; all commits made now (no pre-built code); a runnable prototype with clear setup instructions; pitch deck as a PDF in `/pitch` (leave a placeholder, the presenters will add it); **never commit API keys, passwords or other secrets**. Use `.env` (gitignored) and keep `.env.example` up to date.
- **The README must cover, in this order:** problem and track; solution and architecture; the AI/data component (what, why, how tested, with real metrics); datasets, models, libraries and APIs with credit and licences; team members and roles. The skeleton is already in `README.md`.
- **Required evaluation, with numbers reported in the README:**
  - **Risk model:** test on held-out OULAD module-presentations or students that weren't used for training. Report ROC-AUC, F1 and recall for at-risk students, compared against a simple rule baseline (e.g. low engagement or a low first-assessment score). Prefer recall over precision and explain why: a missed struggling student costs more than an extra check-in.
  - **Question tagger** (if built): score agreement with the official CLO tags in the ToC 2025-26 midsem.
  - **Reason classifier:** a small set of scripted check-in transcripts (about 30–40, covering every category), reporting accuracy.
  - Save the metrics to a file the app can show on an "About the model" panel.
  - Run a fairness check on the risk model across OULAD's gender and disability fields and report it briefly.
- **The live demo must never depend on luck.** Every feature that calls an external service (ElevenLabs, Anthropic) needs a clearly labelled demo or fallback mode that still works offline with pre-recorded or seeded results, switchable by an environment flag. The full demo flow has to run end to end on one laptop.
- **Privacy:** students opt in, risk is framed as an offer of help and never a label, and no real student names. Don't commit the raw past papers or handouts (they contain staff contact details, and one scan contains a student's name). Only the derived JSON in `data/` is committed. Raw files, if used, go in a gitignored `data/raw/`.
- **Demo path, in this order:** the professor dashboard opens on the 19–23 Oct clash alert → click a high-risk student → reasons and predicted score → what-if sliders → "Check in" places a live call to a teammate's phone → reason tag and summary appear → Self-Advocate email drafted → Marks at Stake for that student. It must look polished on a projector.
- **Deadline is tonight.** Prioritise a working, tested, demo-ready path over breadth. If something has to be cut, cut breadth, never the evaluation numbers or the live call.
- **Git:** commit in small meaningful steps with clear messages, and push to `hah26-byteme` when done.
