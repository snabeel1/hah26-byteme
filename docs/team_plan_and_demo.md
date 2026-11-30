# Tonight's plan — Team ByteMe

## Who does what
| Person | Owns | Also |
|---|---|---|
| **Nabeel** | Voice check-in (ElevenLabs agent + outbound call + result back to the dashboard), Self-Advocate, demo/fallback mode | Pushes to GitHub, final integration |
| **Vishal** | Risk model on OULAD, the evaluation numbers, what-if API, fairness check | Marks at Stake + grade forecaster logic |
| **Both, with Claude Code** | Dashboard UI and polish | |
| **Presenter 1** | Writes ~40 scripted check-in transcripts (all 5 reason categories) for the classifier test; tests every screen and logs bugs | Plays the "student" on the live call |
| **Presenter 2** | Pitch deck (PDF in `/pitch`), README sections 1, 4 and 5, rehearses the 5-minute pitch with a timer | Records a backup demo video once the app works |

## Rough timeline (adjust to your start time)
| When | Milestone |
|---|---|
| Hour 0–1 | Repo set up, starter pack committed, Claude Code running, ElevenLabs agent created |
| Hour 1–3 | Model trained and evaluated; dashboard skeleton with clash alert and student list |
| Hour 3–4 | What-if, check-in call working end to end, Self-Advocate |
| Hour 4–5 | Marks at Stake, grade forecaster, polish |
| Hour 5–6 | README with real numbers, deck PDF, backup video, two full rehearsals, final push |

## 2-minute demo script
1. **Hook (dashboard opens):** "This is real data from our own handouts: four midsems in five days, 19 to 23 October."
2. **Click a red student:** "Aisha: 78% risk. Why? Attendance dropped after week 4, two late submissions, Quiz 1 below class average."
3. **What-if:** drag "attend next 4 classes" and "Quiz 2: 6/10" → risk falls live. "We don't just label her, we show her the way out."
4. **Check in:** click it, and the presenter's phone rings on speaker. They say: "I've got four midsems that week and I'm lost on pipelining hazards." The dashboard updates: **Overload + Topic gap**, TA slot offered.
5. **Self-Advocate:** the extension request appears with the clash evidence attached. "She reviews it and sends it herself."
6. **Marks at Stake:** "Pipelining has been 17–24% of the last two CA midsems, and she's weak on it. About 9 marks at stake, so fix this first."

## 5-minute pitch (matches the judging format)
| Segment | Time | Content |
|---|---|---|
| Problem | ~1 min | "Raise your hand if you've ever had three evaluations in one week." Four midsems in five days. Each professor sees only their own course. |
| Demo | ~2 min | The script above |
| AI / data | ~1 min | Model trained on about 32k real students (OULAD), early prediction, ROC-AUC and recall against the baseline; reason classifier accuracy; fairness check |
| Impact | ~1 min | Every university; LMS integration; tracking whether each intervention actually helped; tested with consent first |

## Likely judge questions
- **"Isn't this EAB Navigate or Starfish?"** Those flag *who* is at risk, mostly from instructor reports. We find out *why* with a conversation, see across all courses, and give the student tools: what-if, Self-Advocate, Marks at Stake.
- **"Where's the BITS data?"** We trained and tested on about 32k real students from the Open University. The demo class is synthetic because real student data needs consent. The next step is a pilot with consent.
- **"Privacy?"** Opt-in only, only the student sees their own score, the call is framed as help, and nothing is sent without the student's approval.
- **"What if they don't pick up or don't want to talk?"** The agent ends politely, and a WhatsApp or app nudge is the fallback (roadmap).
- **"Doesn't this replace counsellors?"** No. It routes students *to* TAs and counsellors faster, and it's never a replacement.
- **"How accurate is it?"** Quote the numbers from the README. Emphasise recall and why it matters more than precision here.
