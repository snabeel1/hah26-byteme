"""LLM features: reason classification from a transcript and the Self-Advocate email draft.

Both work offline. When GROQ_API_KEY is set, an LLM served by Groq does the classification
and the drafting; otherwise a transparent keyword classifier and a deterministic template take
over (and the UI labels the result accordingly). Nothing is ever sent automatically.

Groq exposes an OpenAI-compatible API:
  POST https://api.groq.com/openai/v1/chat/completions  (Authorization: Bearer $GROQ_API_KEY)
The model defaults to openai/gpt-oss-120b (Groq's recommended production model after the
Llama 3.x shutdown in Aug 2026); override with GROQ_MODEL. List live models with
GET https://api.groq.com/openai/v1/models.
"""
from __future__ import annotations

import json
import os
import re

import httpx

CATEGORIES = ["overload", "topic_gap", "health", "personal", "other"]
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"


def model_name() -> str:
    return os.environ.get("GROQ_MODEL") or "openai/gpt-oss-120b"


def llm_available() -> bool:
    return bool(os.environ.get("GROQ_API_KEY"))


def groq_chat_messages(system: str, messages: list[dict], max_tokens: int = 1500,
                       timeout: float = 30, temperature: float = 0) -> str:
    """Chat completion on Groq with a full message history. Raises on HTTP errors."""
    r = httpx.post(
        GROQ_URL,
        headers={"Authorization": f"Bearer {os.environ['GROQ_API_KEY']}"},
        json={
            "model": model_name(),
            "messages": [{"role": "system", "content": system}, *messages],
            "temperature": temperature,
            # gpt-oss models spend part of this budget on reasoning, so keep it generous
            "max_completion_tokens": max_tokens,
        },
        timeout=timeout,
    )
    r.raise_for_status()
    return r.json()["choices"][0]["message"]["content"] or ""


def groq_chat(system: str, user: str, max_tokens: int = 1500, timeout: float = 30) -> str:
    """One chat completion on Groq. Raises on HTTP errors so callers can fall back."""
    return groq_chat_messages(system, [{"role": "user", "content": user}], max_tokens, timeout)


def parse_json(raw: str) -> dict:
    m = re.search(r"\{.*\}", raw, re.S)
    if not m:
        raise ValueError(f"no JSON object in model reply: {raw[:200]!r}")
    return json.loads(m.group(0))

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


CLASSIFY_SYSTEM = (
    "You label university check-in call transcripts. Reply with a single JSON object only, no "
    'prose: {"reason_category": one of ' + json.dumps(CATEGORIES) + ', '
    '"secondary": list of other applicable categories, '
    '"urgent": true only if the student mentions self-harm or danger, '
    '"summary": two short sentences}. '
    "Pick reason_category as the MAIN obstacle the student describes. "
    "overload = too many deadlines/evaluations at once, other courses, clubs or work; "
    "topic_gap = lost on specific topics or concepts; health = illness, injury, recovering, "
    "medical; personal = family or personal circumstances, emotional wellbeing; "
    "other = anything else (logistics, motivation, travel, equipment).")


def classify_llm(text: str) -> dict | None:
    if not llm_available():
        return None
    out = parse_json(groq_chat(CLASSIFY_SYSTEM, text[:6000]))
    out["method"] = f"Groq ({model_name()})"
    if out.get("reason_category") not in CATEGORIES:
        out["reason_category"] = "other"
    out["secondary"] = [s for s in out.get("secondary") or [] if s in CATEGORIES
                        and s != out["reason_category"]]
    return out


def classify(text: str) -> dict:
    try:
        out = classify_llm(text)
        if out:
            return out
    except Exception as e:  # never let a live demo die on an API hiccup
        print("groq classify failed, falling back:", e)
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
    from datetime import date
    days = (date.fromisoformat(clash["window_end"]) - date.fromisoformat(clash["window_start"])).days + 1
    lines ="\n".join(f"  • {e['course']} {e['name']} ({e['weight_pct']}%) on {e['date']}"
                      for e in clash["events"])
    ev = "\n".join(f"  • {x}" for x in evidence) if evidence else "  • (add your own context here)"
    return f"""Subject: Request regarding the week of {clash['window_start']} to {clash['window_end']} ({course})

Dear Professor,

I am writing about the evaluation schedule from {clash['window_start']} to {clash['window_end']}. According to the published handouts, I have {clash['n_events']} evaluations within {days} days, each worth {clash['weight_range']} of its course grade:

{lines}

Alongside this, in {course} specifically:
{ev}

My midsem did not go the way I wanted, and I want to recover in this course. I would be grateful if you could consider a short extension on any submission due around that window, or guidance on how best to prioritise the remaining components. I am not asking for any change to the exams themselves, and I understand if the schedule cannot move.

Thank you for your time and for considering this.

Kind regards,
{student_name}"""


def advocate_draft(student_name: str, course: str, clash: dict, evidence: list[str]) -> dict:
    template = advocate_template(student_name, course, clash, evidence)
    if not llm_available():
        return {"draft": template, "method": "template (offline)"}
    try:
        draft = groq_chat(
            "Polish this student email to an instructor. Keep it under 180 words, polite, "
            "specific and non-demanding. Keep every factual detail (dates, weights) exactly. "
            "Keep the Subject: line. Reply with the email only, no commentary.",
            template).strip()
        if "Subject:" not in draft:  # model drifted; the template is safer than a bad draft
            raise ValueError("draft lost its Subject line")
        return {"draft": draft, "method": f"Groq ({model_name()})"}
    except Exception as e:
        print("groq draft failed, falling back:", e)
        return {"draft": template, "method": "template (offline fallback)"}
