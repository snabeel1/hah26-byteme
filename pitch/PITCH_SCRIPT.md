# Midsem Radar · pitch script

**Team ByteMe · Hack After Hours 2026 · EdTech / Future of Learning**
Deck: `MidsemRadar_Pitch.pptx` (the same script is in each slide's speaker notes). PDF: `MidsemRadar_Pitch.pdf`.

**Speakers:** P1 = **Rithik Subramanium** (opens, AI/data, impact, and plays Aisha on the call) · P2 = **Mohamed Muzammil** (runs the live demo) · Nabeel and Vishal handle the laptop, backend and judge questions on the tech.

**One line:** *Early-warning systems tell universities who is struggling. Midsem Radar reads the midsem, finds out why, and fixes the weeks that are left.*

Target: **about 4:55** for a 5-minute slot. Every slide builds itself automatically; presenters click only to move to the next slide.

| Time | Slide | Who | What happens |
|---|---|---|---|
| 0:00 | 1 Title | P1 | Radar sweeps in |
| 0:15 | 2 Hook | P1 | Hands up, 4 midsems in 5 days |
| 0:40 | 3 Problem | P1 | Three problems |
| 1:05 | 4 Why after the midsem | P1 | Timeline, 35% / 65% / 8× |
| 1:25 | 5 Solution | P2 | Find who, ask why, fix the weeks left |
| 1:40 | 6–10 Live demo | P2 (+ P1 on the phone) | Switch to the app; slides 6–10 are the backup |
| 3:30 | 11 AI / data | P1 | Model numbers |
| 4:00 | 12 Trust | P1 | Fairness, classifier, privacy (one breath) |
| — | 13 Architecture | P2 | **Skip** in the timed run; keep for Q&A |
| 4:15 | 14 Impact | P1 | Roadmap |
| 4:45 | 15 Close | P1 | Tagline, questions |

The demo has **1:50**. The call is the part that can run long: if it's still going at 2:55, P2 narrates the result card as it lands and moves on. Rehearse with a timer at least twice.

---

## The script

### 1 · Title (P1, 0:00)
"Hi, we're Team ByteMe, and this is Midsem Radar."
*(let the radar sweep for a beat)*
"Early-warning systems tell universities **who** is struggling. We read the midsem, find out **why**, and fix the weeks that are left."

### 2 · Hook (P1, 0:15)
"Quick show of hands: who here has had three evaluations in one week?" *(pause)*
"This is real, from our own 2026-27 handouts: four midsems in five days, 19 to 23 October. And the compres? Four in nine days in December."
"And each professor only ever sees their own course. Nobody sees the whole week."

### 3 · Problem (P1, 0:40)
"Students fall behind quietly: a few missed classes, a weak quiz, a late submission. Three problems.
One: every professor sees just their course.
Two: alert tools say **who** is at risk, never **why**, and overload needs very different help from a topic gap or a family problem.
Three: timing. Before the midsem there's almost nothing graded to predict from."

### 4 · Why after the midsem (P1, 1:05)
"So when should you act? Not before the midsem, because there's nothing to go on. Right after it.
By 2 November about 35% of the grade is decided and 65% is still open. And in the data we trained on, the midsem is by far the strongest signal: about eight times any other feature.
That's the moment Midsem Radar is built for."

### 5 · Solution (P2, 1:25)
"Midsem Radar does three things. It finds **who**, with a risk score and plain-English reasons. It asks **why**, with a real phone call. And it fixes the weeks that are left. Let me show you."
→ **switch to the app** (browser already open on the CS F342 dashboard).

### 6–10 · Live demo (P2, 1:40–3:30)
See the run-sheet below. Spoken lines:

- **Dashboard:** "This is the professor's view for Computer Architecture on 2 November, right after the midsems. At the top, the next heavy window across all four courses: four compres in nine days. Below, six students need attention, ranked by the risk of a poor final result, and every flag explains itself. Let's open Aisha."
- **Aisha:** "78% risk. Why? Her midsem was 25 out of 50, and the marks by topic show exactly where: single-cycle datapath. Attendance dropped after week 4, and she missed two tutorials.
We don't just label her, we show her the way out." *(drag sliders: attendance 95%, next quiz 75%)* "The real model re-scores her against the whole class: 78 down to 59.
But numbers don't tell us why. So we ask."
- **Check-in call:** *(click "Check in with a call"; Rithik's phone rings on speaker)*
  Rithik as Aisha: *"Honestly, not great. I had four midsems in one week and I'm completely lost on pipelining hazards. And the compres are four in nine days again."*
  P2 while it processes: "That's an ElevenLabs voice agent calling from our Twilio number. It never mentions a risk score; it just asks what's getting in the way."
  When the card updates: "Overload plus topic gap. Next step: a TA slot on pipelining, and help asking for flexibility."
- **Fix the weeks left:** "Compre Marks at Stake: past compre papers times her own topic scores. 21 of 80 compre marks are at stake on topics she's already been taught, and 44 more on topics still to come. The grade forecaster knows relative grading and the NC rule: a B is a big jump from her predicted score, a C is a stretch. And Self-Advocate drafts a polite, evidence-backed email that she reviews and sends herself."
- **Radar Assistant:** *(open Ask Radar, click "Which topics cost the most marks in the compre?")* "And anyone can just ask. It answers from Aisha's own data in about a second."
→ back to the deck, slide 11.

### 11 · AI / data (P1, 3:30)
"Is any of this real? The model is trained on the Open University dataset: 25,263 real students, cut at the midsem, predicting whether they'll fail or withdraw. We test on a later term it never saw, 8,344 students. ROC-AUC 0.88. It catches 92% of struggling students; the obvious rule, 'flag whoever failed the midsem', catches 69%.
We tune for recall on purpose: a missed student costs a failed course, a false alarm costs one friendly phone call. And even flagging the same number of students as the rule, we catch more, with better precision."

### 12 · Trust (P1, 4:00)
"We measured more than the model. The recall gap is about two points across gender and one across disability. The reason classifier gets 94.7% on 38 scripted calls. And privacy is built in: opt-in only, risk is an offer of help and never a label, and the student sends every email."

### 13 · Architecture (P2, skip in the timed run)
"A scikit-learn model trained on OULAD, a FastAPI backend, a React dashboard, ElevenLabs and Twilio for the call, Groq for the language work. Every external call has an offline fallback, so the demo never depends on luck."

### 14 · Impact (P1, 4:15)
"Every university has a midsem, and a compre week. Everything Midsem Radar needs, from attendance and marks to LMS logs and the calendar, already exists. Next: a consented pilot with one BITS Dubai batch, then an LMS plug-in with WhatsApp nudges. And we close the loop by measuring whether the TA slot or the extension actually lifted the compre score. It doesn't replace counsellors; it gets students to them faster."

### 15 · Close (P1, 4:45)
"Midsem Radar. Read the midsem. Find out why. Fix the weeks that are left. Thank you, we'd love your questions."

---

## Demo run-sheet

**30 minutes before**
1. Backend: `.venv\Scripts\python -m uvicorn backend.app:app --port 8000` (live calls need ElevenLabs keys in `backend/keys.py`).
2. Frontend: `cd frontend; npm run dev`, then open `http://localhost:5173/?course=CS+F342` full-screen, zoomed so the table is readable on the projector.
3. Rithik's phone: charged, ringer **on**, not on Do Not Disturb, and its number set as `DEMO_STUDENT_PHONE`.
4. Twilio: Geo permissions allow calling the UAE.
5. Do one full rehearsal call. Restarting the backend clears the result.

**If something breaks**
| Problem | Do this |
|---|---|
| Call doesn't ring / errors | Restart the backend with `$env:DEMO_MODE=1` set first: the call "rings" and returns the seeded result, badged DEMO MODE |
| Rithik hangs up early | The result comes back as "Other". Say "a short call gets tagged Other, so here's a full one" and use demo mode, or narrate slide 8 |
| No internet | Demo mode + the chat's offline fallback still work; Self-Advocate uses its template |
| App won't load | Present slides 6–10; they are screenshots of the same app |

**Do not** click "Check in" in rehearsal without a phone ready: in live mode it places a real call.

---

## Likely judge questions

- **Why after the midsem and not before?** Before it there are too few graded components to say anything reliable. Right after, a third of the grade is in, the midsem is the strongest single signal (about 8× any other feature), and two thirds of the grade can still change.
- **Isn't this EAB Navigate or Starfish?** Those flag *who*, mostly from instructor reports. We find out *why* with a conversation, look across all courses at once, and hand the student tools: what-if, Marks at Stake, the forecaster, Self-Advocate.
- **Where's the BITS data?** We trained and tested on about 25,000 real students from the Open University. The demo class is synthetic because real student data needs consent. The next step is a consented pilot.
- **62% of students flagged sounds like a lot.** That's the recall-first operating point; the dashboard's red tier is only 70%+ risk, about 6 students in a class of 60. At the same number of flags as the rule, we catch more students with better precision.
- **How do you know the model is fair?** We checked recall and false-positive rates across OULAD's gender and disability fields on the held-out term: gaps of 2.1 and 1.4 points. Students with disabilities get somewhat more check-in offers, which we'd calibrate per group in a pilot.
- **Privacy?** Opt-in only. Only the student and their course team see the detail, the call is framed as help, and nothing is sent without the student's review.
- **What if they don't pick up or don't want to talk?** The agent ends politely; a WhatsApp or app nudge is on the roadmap.
- **What if a student mentions self-harm?** The agent gives the counsellor and emergency contacts, ends with care, and the call is flagged urgent on the dashboard.
- **Does it replace counsellors?** No. It routes students to TAs and counsellors faster.
- **How accurate is the reason classifier?** 94.7% (36/38) on scripted calls; both misses were genuine edge cases.
