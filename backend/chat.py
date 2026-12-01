"""Radar Assistant: a chat assistant grounded in what the dashboard already knows.

Every answer is built from a compact, factual context (risk scores, reasons, the clash, Marks
at Stake, the grade forecast, the check-in result) so the model talks about *this* class or
*this* student, not generic study advice. Groq runs the model; without a key, or if Groq
errors, a rule-based fallback answers the common questions from the same context so the demo
never stalls.
"""
from __future__ import annotations

import re

from . import domain, llm, scoring

MAX_TURNS = 12  # keep the prompt small and fast

SYSTEM = """You are Radar Assistant inside Midsem Radar, a tool that helps university course teams and \
students recover after the midsems and get through the heavy weeks still ahead (quizzes, \
end-sem exams). Risk means the chance of a poor final result. You are talking to {audience}.

Rules:
- Answer ONLY from the CONTEXT below. If something is not in it, say you don't have that data.
- Be warm, concrete and brief: at most 90 words, at most 4 bullets, no headings, no tables. Use \
the real numbers. Don't repeat advice you already gave earlier in the conversation.
- Risk is an offer of help, never a label. Don't call anyone a "failing" or "weak" student; talk \
about what is getting in the way and what would help.
- Suggest at most two next steps, only ones that exist: the what-if simulator (sliders for \
attendance, next quiz, on-time submissions, time on the course website), the AI check-in (a short, optional PHONE \
call from a voice agent that asks what is getting in the way), a Self-Advocate extension request \
(the student reviews and sends it), a TA slot on a weak topic, Marks at Stake to prioritise revision.
- Never promise an extension or a grade. Grade bands are estimates (the course is graded on a curve).
- Say 'end-sem exam', never 'compre'; say 'course website', never 'LMS'.
- If anyone mentions self-harm or being in danger, gently point them to the campus counsellor and \
local emergency services, and nothing else.
- All students here are synthetic demo data; never invent personal details.

CONTEXT
{context}"""


def _pct(x: float) -> str:
    return f"{round(x * 100)}%"


def class_context(course: str) -> str:
    df = scoring.score_course(course)
    rows = []
    for s in scoring.STUDENTS:
        r = df[df.id == s["id"]].iloc[0]
        rows.append((float(r.risk), s, r))
    rows.sort(key=lambda t: -t[0])
    high = [t for t in rows if t[0] >= 0.7]
    watch = [t for t in rows if 0.3 <= t[0] < 0.7]
    clash = domain.detect_clashes()[0]
    lines = [
        f"Course: {course}. Date: {scoring.AS_OF}. Class size: {len(rows)} (synthetic).",
        f"High risk (>=70%): {len(high)}; watch (30-70%): {len(watch)}; on track: {len(rows) - len(high) - len(watch)}.",
        f"Heavy week: {clash['window_start']} to {clash['window_end']}, {clash['note']}: "
        + "; ".join(f"{e['course']} {e['name']} {e['weight_pct']}% on {e['date']}" for e in clash["events"])
        + f". {clash['class_share_pct']}% of the class sits all of them.",
        "Highest-risk students (risk of a poor final result, predicted average on the remaining work with 80% range, reasons):",
    ]
    for risk, s, r in rows[:10]:
        reasons = "; ".join(scoring.reasons_for(s, course, r)[:3])
        lines.append(f"- {s['name']} ({s['id']}): {_pct(risk)}, score ~{round(r.score_mid)} "
                     f"({round(r.score_lo)}-{round(r.score_hi)}). {reasons}")
    common = {}
    for risk, s, r in high + watch:
        for reason in scoring.reasons_for(s, course, r):
            key = re.sub(r"\(.*?\)|\d+(\.\d+)?%?|/\d+", "", reason).split("—")[0].strip().lower()
            common[key] = common.get(key, 0) + 1
    top = sorted(common.items(), key=lambda kv: -kv[1])[:4]
    lines.append("Most common reasons among high/watch students: "
                 + "; ".join(f"{k} ({v} students)" for k, v in top))
    return "\n".join(lines)


def student_context(course: str, sid: str, checkin: dict | None) -> str:
    s = next(x for x in scoring.STUDENTS if x["id"] == sid)
    lines = [f"Student: {s['name']} ({sid}), synthetic. Selected course: {course}. Date: {scoring.AS_OF}."]
    for code in scoring.COURSES:
        df = scoring.score_course(code)
        r = df[df.id == sid].iloc[0]
        c = s["courses"][code]
        g = c["graded"][0]
        lines.append(
            f"- {code}: risk of a poor final result {_pct(float(r.risk))}, predicted average on the remaining work ~{round(r.score_mid)} "
            f"({round(r.score_lo)}-{round(r.score_hi)}). {g['name']} {g['score']}/{g['out_of']}. "
            f"Attendance by week: {', '.join(_pct(a) for a in c['attendance_weekly'])}. "
            f"Submissions: {c['on_time']} on time, {c['missed']} missed of {c['n_submissions_due']}. "
            f"Reasons: {'; '.join(scoring.reasons_for(s, code, r)[:3])}. "
            f"Weakest topics: {', '.join(t['topic'] + ' (' + _pct(t['proficiency']) + ')' for t in scoring.weak_topics(s, code)) or 'none flagged'}."
        )
    clash = domain.detect_clashes()[0]
    lines.append(f"Heavy week: {clash['window_start']} to {clash['window_end']}, {clash['note']}: "
                 + "; ".join(f"{e['course']} {e['name']} {e['weight_pct']}% on {e['date']}" for e in clash["events"]))
    m = domain.marks_at_stake(s, course)
    if m:
        lines.append(f"End-sem exam marks at stake in {course} (share of past end-sem exams x weakness from midsem/tutorials, out of {m['compre_total_marks']}): "
                     + "; ".join(f"{t['topic']} {t['marks_at_stake']} marks ({t['avg_share_pct']}% of past "
                                 f"end-sem exams, student proficiency {_pct(t['proficiency'])})"
                                 for t in m["topics"][:4] if t["marks_at_stake"] is not None))
    df_c = scoring.score_course(course)
    rr = df_c[df_c.id == sid].iloc[0]
    f = domain.grade_forecast(s, course, scoring.STUDENTS,
                              (round(rr.score_lo), round(rr.score_mid), round(rr.score_hi)))
    if m and m["still_to_learn"]:
        lines.append(f"Not assessed yet (taught after the midsem), share of past end-sem exams: "
                     + "; ".join(f"{t['topic']} {t['avg_share_pct']}%" for t in m["still_to_learn"]))
    mids = s["courses"][course]["midsem_by_topic"]
    lines.append(f"Midsem marks by topic in {course}: " + "; ".join(f"{t['topic']} {t['marks']}/{t['out_of']}" for t in mids))
    lines.append(f"Grade forecast {course}: {f['completed_weight_pct']}% of the grade done; needed average on the "
                 f"remaining {f['remaining_weight_pct']}%: "
                 + ", ".join(f"{b['grade']} {b['needed_avg_pct_remaining']}% ({b['status']})" for b in f["bands"] if b["reachable"])
                 + f". Stay above {f['nc_floor_avg_pct_remaining']}% to stay clear of the fail line (NC, estimate).")
    if checkin:
        lines.append(f"Check-in call result: reason {checkin.get('reason_category')}"
                     f"{' + ' + ', '.join(checkin.get('secondary') or []) if checkin.get('secondary') else ''}. "
                     f"Summary: {checkin.get('summary')} Suggested next step: {checkin.get('next_action')}")
        f = checkin.get("followup")
        if f:
            lines.append("Agreed after the call (status in brackets): " + "; ".join(
                f"{a['title']} [{a['status']}{', ' + a['note'] if a.get('note') else ''}, due {a.get('due')}]"
                for a in f["actions"]))
    else:
        lines.append("No check-in call has happened yet.")
    return "\n".join(lines)


# ---------------------------------------------------------------- offline fallback
def fallback_answer(question: str, course: str, sid: str | None, checkin: dict | None,
                    you: bool = False) -> str:
    """Offline answers. you=True: the student on their own dashboard ("you", never "risk")."""
    q = question.lower()
    clash = domain.detect_clashes()[0]
    if sid:
        s = next(x for x in scoring.STUDENTS if x["id"] == sid)
        df = scoring.score_course(course)
        r = df[df.id == sid].iloc[0]
        reasons = scoring.reasons_for(s, course, r)
        m = domain.marks_at_stake(s, course)
        if any(w in q for w in ["topic", "revise", "study", "focus", "first", "prioriti", "marks", "cover"]) and m:
            top = [t for t in m["topics"] if t["marks_at_stake"] is not None][:3]
            return ("Start where the most marks are at stake:\n" +
                    "\n".join(f"- **{t['topic']}**: about {t['marks_at_stake']} marks "
                              f"({t['avg_share_pct']}% of past end-sem exams)" for t in top) +
                    ("\nA TA slot on the first one this week is the fastest win." if you
                     else "\nPut the first one at the top of the TA slot's agenda."))
        if any(w in q for w in ["grade", "need", "pass", "nc", "score"]):
            f = domain.grade_forecast(s, course, scoring.STUDENTS,
                                      (round(r.score_lo), round(r.score_mid), round(r.score_hi)))
            bands = [b for b in f["bands"] if b["reachable"]][:4]
            return (f"{f['remaining_weight_pct']}% of {course} is still to play for. Estimated average needed "
                    "on the remaining work: " + ", ".join(f"{b['grade']} {b['needed_avg_pct_remaining']}%" for b in bands)
                    + f". To stay clear of the fail line (NC), keep above {f['nc_floor_avg_pct_remaining']}%.")
        if any(w in q for w in ["week", "clash", "extension", "exam", "schedule"]):
            return (f"{clash['window_start']} to {clash['window_end']} has {clash['note']}. "
                    + ("The Self-Advocate card can draft a polite extension request with that evidence; "
                       "you review it and send it yourself." if you else
                       "The student can draft a request from their own dashboard; it will cite these dates."))
        if checkin and any(w in q for w in ["call", "check", "said", "talk", "agreed", "promise", "ta slot"]):
            f = checkin.get("followup")
            if f:
                return ("From the check-in call: " + f["headline"] + "\nAgreed:\n" + "\n".join(
                    f"- {a['title']}: {'done' if a['status'] == 'done' else 'due ' + str(a.get('due'))}"
                    + (f" ({a['note']})" if a.get("note") else "") for a in f["actions"]))
            return f"From the check-in call: {checkin.get('summary')} Suggested next step: {checkin.get('next_action')}"
        if you:
            return (f"Your chance of a poor finish in {course} is {_pct(float(r.risk))} if nothing changes, mainly because:\n" +
                    "\n".join(f"- {x}" for x in reasons[:3]) +
                    "\nTry the what-if sliders: going to class and handing work in on time brings it down.")
        return (f"{s['name']} is flagged in {course} ({_pct(float(r.risk))} chance of a poor final result), mainly because:\n" +
                "\n".join(f"- {x}" for x in reasons[:3]) +
                "\nA check-in call finds out what is behind it.")
    # professor / class view
    df = scoring.score_course(course)
    high = df[df.risk >= 0.7].sort_values("risk", ascending=False)
    if any(w in q for w in ["week", "clash", "exam", "schedule"]):
        return (f"Coming up: {clash['window_start']} to {clash['window_end']}, {clash['note']}. "
                f"{clash['class_share_pct']}% of this class sits all of them.")
    names = ", ".join(f"{row['name']} ({_pct(row['risk'])})" for _, row in high.head(5).iterrows())
    return (f"{len(high)} students in {course} are above 70% risk of a poor final result: {names}. "
            "Open any of them for reasons, what-if and a one-click check-in call.")


# ---------------------------------------------------------------- entry point
def answer(messages: list[dict], course: str, sid: str | None, checkin: dict | None,
           audience_kind: str = "staff") -> dict:
    question = next((m["content"] for m in reversed(messages) if m["role"] == "user"), "")
    if llm.llm_available():
        try:
            context = student_context(course, sid, checkin) if sid else class_context(course)
            name = next(x["name"] for x in scoring.STUDENTS if x["id"] == sid) if sid else None
            if sid and audience_kind == "student":
                audience = (f"{name}, the student, on their own private dashboard. Speak to them directly as "
                            "'you', warmly, like a supportive senior. Never say 'risk', 'at risk' or 'failing': call "
                            "it their 'chance of a poor finish'. Their check-in button is called 'Call me now'")
            elif sid:
                audience = f"a course team member looking at {name}'s page"
            else:
                audience = "a professor looking at their class"
            system = SYSTEM.format(audience=audience, context=context)
            convo = [{"role": m["role"], "content": str(m["content"])[:2000]}
                     for m in messages[-MAX_TURNS:] if m["role"] in ("user", "assistant")]
            reply = llm.groq_chat_messages(system, convo, max_tokens=1500).strip()
            if reply:
                return {"reply": reply, "method": f"Groq ({llm.model_name()})"}
        except Exception as e:  # never let the demo stall on an API hiccup
            print("groq chat failed, falling back:", e)
    return {"reply": fallback_answer(question, course, sid, checkin, you=bool(sid) and audience_kind == "student"),
            "method": "offline assistant"}
