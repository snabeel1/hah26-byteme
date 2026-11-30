"""LLM features: reason classification from a transcript and the Self-Advocate email draft.

Both work offline. When ANTHROPIC_API_KEY is set, Claude does the classification and the
drafting; otherwise a transparent keyword classifier and a deterministic template take over
(and the UI labels the result accordingly). Nothing is ever sent automatically.
"""
from __future__ import annotations

import json
import os
import re

CATEGORIES = ["overload", "topic_gap", "health", "personal", "other"]
MODEL = "claude-haiku-5-5"

KEYWORDS = {
    "overload": ["midsem", "midsems", "exams", "deadline", "deadlines", "same week", "one week",
                  "too many", "too much", "clash", "back to back", "back-to-back", "overloaded",
                  "no time", "four", "three evaluations", "club", "work shift", "juggling"],
    "topic_gap": ["lost on", "don't understand", "dont understand", "confused", "stuck",
                   "struggling with", "makes no sense", "can't solve", "cant solve", "weak in",
                   "pipelining", "hazards", "automata", "dfa", "nfa", "semaphore", "deadlock",
                   "scheduling", "cache", "datapath", "topic", "concept", "lecture moved too fast"],
    "health": ["sick", "ill", "illness", "fever", "flu", "injury", "injured", "hospital",
                "surgery", "migraine", "recovering", "medical", "doctor", "unwell"],
    "personal": ["family", "home", "parents", "personal", "visa", "homesick", "roommate",
                  "relationship", "anxious", "anxiety", "overwhelmed emotionally", "grieving",
                  "passed away", "financial", "money trouble"],
}
URGENT = ["hurt myself", "self harm", "self-harm", "end it", "suicide", "don't want to be here",
          "dont want to be here", "no way out"]


def classify_keywords(text: str) -> dict:
    t = text.lower()
    scores = {c: sum(1 for kw in kws if kw in t) for c, kws in KEYWORDS.items()}
    best = max(scores, key=scores.get)
    primary = best if scores[best] > 0 else "other"
    secondary = [c for c, s in scores.items() if s > 0 and c != primary]
    return {"reason_category": primary, "secondary": secondary,
            "urgent": any(u in t for u in URGENT),
            "method": "keyword fallback (offline)"}


def classify_claude(text: str) -> dict | None:
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return None
    import anthropic
    client = anthropic.Anthropic()
    msg = client.messages.create(
        model=MODEL, max_tokens=300,
        system=("You label university check-in call transcripts. Reply with JSON only: "
                '{"reason_category": one of ' + str(CATEGORIES) + ', '
                '"secondary": list of other applicable categories, '
                '"urgent": true only if the student mentions self-harm or danger, '
                '"summary": two short sentences}. '
                "overload = too many deadlines/evaluations at once; topic_gap = lost on specific "
                "topics; health = illness/injury; personal = family or personal circumstances; "
                "other = anything else."),
        messages=[{"role": "user", "content": text[:6000]}],
    )
    raw = msg.content[0].text
    m = re.search(r"\{.*\}", raw, re.S)
    out = json.loads(m.group(0))
    out["method"] = f"Claude ({MODEL})"
    if out.get("reason_category") not in CATEGORIES:
        out["reason_category"] = "other"
    return out


def classify(text: str) -> dict:
    try:
        out = classify_claude(text)
        if out:
            return out
    except Exception as e:  # never let a live demo die on an API hiccup
        print("claude classify failed, falling back:", e)
    return classify_keywords(text)


# ---------------------------------------------------------------- Self-Advocate
NEXT_ACTION = {
    "overload": "Help drafting an extension / make-up request (below) and a planning session with the TA",
    "topic_gap": "A TA consultation slot on the weak topic, plus the peer study group",
    "health": "A make-up request with a medical note, and notes shared from missed classes",
    "personal": "A confidential chat with the campus counsellor — at the student's pace",
    "other": "A short chat with the course TA to figure out the right support",
}


def advocate_template(student_name: str, course: str, clash: dict, evidence: list[str]) -> str:
    lines = "\n".join(f"  • {e['course']} {e['name']} ({e['weight_pct']}%) on {e['date']}"
                      for e in clash["events"])
    ev = "\n".join(f"  • {x}" for x in evidence) if evidence else "  • (add your own context here)"
    return f"""Subject: Request regarding the {course} midsem week ({clash['window_start']} to {clash['window_end']})

Dear Professor,

I am writing about the evaluation schedule in the week of {clash['window_start']}. According to the published handouts, I have {clash['n_events']} evaluations worth {clash['total_weight_pct']}% of my total grade within {clash['n_events'] + 1} days:

{lines}

Alongside this, in {course} specifically:
{ev}

I want to do well in this course, and I would be grateful if you could consider either a short extension on the submission components that week, or guidance on how best to prioritise. I am not asking for any change to the exam itself, and I understand if the schedule cannot move.

Thank you for your time and for considering this.

Kind regards,
{student_name}"""


def advocate_draft(student_name: str, course: str, clash: dict, evidence: list[str]) -> dict:
    template = advocate_template(student_name, course, clash, evidence)
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return {"draft": template, "method": "template (offline)"}
    try:
        import anthropic
        client = anthropic.Anthropic()
        msg = client.messages.create(
            model=MODEL, max_tokens=700,
            system=("Polish this student email to an instructor. Keep it under 180 words, polite, "
                    "specific and non-demanding. Keep every factual detail (dates, weights) exactly. "
                    "Keep the Subject: line. Reply with the email only."),
            messages=[{"role": "user", "content": template}],
        )
        return {"draft": msg.content[0].text.strip(), "method": f"Claude ({MODEL})"}
    except Exception as e:
        print("claude draft failed, falling back:", e)
        return {"draft": template, "method": "template (offline fallback)"}
