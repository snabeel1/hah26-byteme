"""Midsem Radar API.

Runs right after the midsems: scores each student's risk of a poor final result from the
midsem and everything else graded so far, and looks ahead to the weeks that are left.

DEMO_MODE=1 (or missing ElevenLabs keys) -> the check-in call returns a seeded result after a
short "ringing" delay, so the whole demo runs offline. With keys set and DEMO_MODE=0 the call
goes out through ElevenLabs/Twilio to the configured phone and the real analysis comes back.
"""
from __future__ import annotations

import json
import os
import re
import time
from datetime import date
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")

from . import domain, followup, llm, scoring  # noqa: E402  (need .env first)

app = FastAPI(title="Midsem Radar API")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"],
                   allow_methods=["*"], allow_headers=["*"])

SEEDS = json.loads((ROOT / "data" / "demo_seeds.json").read_text())

# Calls are kept on disk so a finished call (and the teacher's ticks on its follow-up actions)
# survives a restart. data/runtime/ is gitignored: it holds transcripts, which stay local.
RUNTIME = ROOT / "data" / "runtime" / "calls.json"


def _load_calls() -> dict[str, dict]:
    try:
        return json.loads(RUNTIME.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def save_calls() -> None:
    RUNTIME.parent.mkdir(parents=True, exist_ok=True)
    tmp = RUNTIME.with_suffix(".tmp")
    tmp.write_text(json.dumps(CALLS, indent=1), encoding="utf-8")
    tmp.replace(RUNTIME)


CALLS: dict[str, dict] = _load_calls()  # student_id -> {mode, course, started, conversation_id?, result?}


def demo_mode() -> bool:
    if os.environ.get("DEMO_MODE") == "1":
        return True
    has_number = bool(os.environ.get("ELEVENLABS_AGENT_PHONE_NUMBER_ID")
                      or os.environ.get("TWILIO_PHONE_NUMBER"))
    return not (has_number and os.environ.get("ELEVENLABS_API_KEY")
                and os.environ.get("ELEVENLABS_AGENT_ID"))


def _spoken_date(iso: str) -> str:
    d = date.fromisoformat(iso)
    return f"{d.day} {d.strftime('%B')}"


def student_by_id(sid: str) -> dict:
    for s in scoring.STUDENTS:
        if s["id"] == sid:
            return s
    raise HTTPException(404, f"no student {sid}")


def _result_for(sid: str, course: str | None = None) -> dict | None:
    call = CALLS.get(sid) or {}
    if course and call.get("course") not in (None, course):
        return None
    return call.get("result")


def course_or_400(course: str) -> str:
    if course not in scoring.COURSES:
        raise HTTPException(400, f"unknown course {course}")
    return course


@app.get("/api/meta")
def meta():
    default = os.environ.get("DEMO_STUDENT_PHONE", "")
    try:
        hint = mask_phone(normalize_phone(default)) if default and "X" not in default.upper() else None
    except HTTPException:
        hint = None
    return {"as_of": scoring.AS_OF, "courses": scoring.COURSES,
            "threshold": scoring.THRESHOLD, "demo_mode": demo_mode(),
            "default_phone_hint": hint,
            "weeks_completed": scoring.WEEKS,
            "synthetic_note": "All students are synthetic; the model is trained on OULAD (CC BY 4.0)."}


@app.get("/api/class/{course}")
def class_view(course: str):
    course = course_or_400(course)
    df = scoring.score_course(course)
    out = []
    for s in scoring.STUDENTS:
        row = df[df.id == s["id"]].iloc[0]
        risk = float(row.risk)
        out.append({
            "id": s["id"], "name": s["name"],
            "risk": round(risk, 3),
            "at_risk": bool(risk >= scoring.THRESHOLD),
            "tier": "high" if risk >= 0.7 else "watch" if risk >= 0.3 else "ok",
            "score_range": [round(float(row.score_lo)), round(float(row.score_mid)),
                            round(float(row.score_hi))],
            "reasons": scoring.reasons_for(s, course, row),
            "checkin": _result_for(s["id"], course),
        })
    out.sort(key=lambda x: -x["risk"])
    n_at_risk = sum(1 for x in out if x["at_risk"])
    clashes_ahead = domain.detect_clashes()
    return {"course": course, "students": out, "n_at_risk": n_at_risk,
            "clash": clashes_ahead[0], "clashes": clashes_ahead,
            "past_clash": domain.past_clash()}


@app.get("/api/student/{sid}")
def student_view(sid: str):
    s = student_by_id(sid)
    per_course = {}
    for course in scoring.COURSES:
        df = scoring.score_course(course)
        row = df[df.id == sid].iloc[0]
        c = s["courses"][course]
        per_course[course] = {
            "risk": round(float(row.risk), 3),
            "at_risk": bool(row.risk >= scoring.THRESHOLD),
            "score_range": [round(float(row.score_lo)), round(float(row.score_mid)),
                            round(float(row.score_hi))],
            "reasons": scoring.reasons_for(s, course, row),
            "attendance_weekly": c["attendance_weekly"],
            "lms_weekly": c["lms_weekly"],
            "graded": c["graded"],
            "midsem_by_topic": c["midsem_by_topic"],
            "on_time": c["on_time"], "missed": c["missed"],
            "n_submissions_due": c["n_submissions_due"],
            "weak_topics": scoring.weak_topics(s, course),
        }
    return {"id": sid, "name": s["name"], "courses": per_course,
            "checkin": CALLS.get(sid, {}).get("result"),
            "clashes": domain.detect_clashes()}


class WhatIf(BaseModel):
    course: str
    future_attendance_pct: float = 80
    next_quiz_pct: float | None = None
    submissions_on_time: bool = True
    lms_activity: float = 1.0


@app.post("/api/whatif/{sid}")
def whatif(sid: str, body: WhatIf):
    student_by_id(sid)
    return scoring.apply_whatif(course_or_400(body.course), sid, body.model_dump())


@app.get("/api/clashes")
def clashes():
    return {"clashes": domain.detect_clashes(), "events": domain.all_events()}


@app.get("/api/marks-at-stake/{sid}/{course}")
def marks(sid: str, course: str):
    out = domain.marks_at_stake(student_by_id(sid), course_or_400(course))
    if out is None:
        raise HTTPException(404, f"no past papers for {course}")
    return out


@app.get("/api/grade-forecast/{sid}/{course}")
def forecast(sid: str, course: str):
    course = course_or_400(course)
    df = scoring.score_course(course)
    row = df[df.id == sid].iloc[0]
    predicted = (round(float(row.score_lo)), round(float(row.score_mid)), round(float(row.score_hi)))
    return domain.grade_forecast(student_by_id(sid), course, scoring.STUDENTS, predicted)


@app.get("/api/metrics")
def metrics():
    out = json.loads((ROOT / "models" / "metrics.json").read_text())
    reason_path = ROOT / "models" / "reason_metrics.json"
    tagger_path = ROOT / "models" / "tagger_metrics.json"
    if reason_path.exists():
        out["reason_classifier"] = json.loads(reason_path.read_text())
    if tagger_path.exists():
        out["question_tagger"] = json.loads(tagger_path.read_text())
    return out


# ---------------------------------------------------------------- check-in call
class CheckinStart(BaseModel):
    course: str
    to_number: str | None = None  # typed in the dashboard; defaults to DEMO_STUDENT_PHONE


def normalize_phone(raw: str) -> str:
    """'+971 50-123 4567', '00971501234567' -> '+971501234567' (E.164), or raise 400."""
    s = re.sub(r"[\s\-().]", "", raw or "")
    if s.startswith("00"):
        s = "+" + s[2:]
    elif re.fullmatch(r"[1-9]\d{9,14}", s):  # country code typed without the '+', e.g. 971501234567
        s = "+" + s
    if not re.fullmatch(r"\+[1-9]\d{7,14}", s):
        raise HTTPException(400, "Enter the number with its country code, e.g. +971 50 123 4567")
    return s


def mask_phone(e164: str) -> str:
    return f"{e164[:4]} ••• {e164[-3:]}"


@app.post("/api/checkin/{sid}")
def checkin_start(sid: str, body: CheckinStart):
    s = student_by_id(sid)
    course = course_or_400(body.course)
    df = scoring.score_course(course)
    row = df[df.id == sid].iloc[0]
    weak = scoring.weak_topics(s, course)
    clash = domain.detect_clashes()[0]
    # These are spoken by the voice agent, so keep them conversational (no ISO dates, arrows)
    spoken_reasons = [re.sub(r"\s*\([^)]*\)", "", r).replace("→", "to")
                      for r in scoring.reasons_for(s, course, row)[:2]]
    words = {3: "three", 4: "four", 5: "five"}
    dyn = {
        "student_name": s["name"],
        "course": f"{course} {next(c['title'] for c in domain.SCHEDULE['courses'] if c['code'] == course)}",
        "top_reasons": "; ".join(spoken_reasons),
        "heavy_week": (f"{_spoken_date(clash['window_start'])} to {_spoken_date(clash['window_end'])}, "
                       f"with {words.get(clash['n_events'], clash['n_events'])} "
                       f"{clash['kind_label']} in {clash['span_days']} days"),
        "weak_topic": weak[0]["topic"] if weak else "none in particular",
    }
    typed = (body.to_number or "").strip()
    default = os.environ.get("DEMO_STUDENT_PHONE", "")
    has_default = bool(default) and "X" not in default.upper()
    if demo_mode():
        # Nothing is dialled in demo mode, so a number is optional (offline backup on stage).
        # A typed number is still validated so the live and demo flows behave the same.
        to = normalize_phone(typed or default) if (typed or has_default) else None
        CALLS[sid] = {"mode": "demo", "course": course, "started": time.time(), "dynamic_variables": dyn}
        save_calls()
        return {"mode": "demo", "status": "ringing", "to": mask_phone(to) if to else None,
                "note": "DEMO MODE: no real call; seeded result will arrive in a few seconds"}
    if not typed and not has_default:
        raise HTTPException(400, "Type a phone number to call (with its country code)")
    to = normalize_phone(typed or default)
    from . import elevenlabs_client as el
    try:
        resp = el.place_call(to, dyn)
    except Exception as e:
        raise HTTPException(502, f"ElevenLabs call failed: {e}")
    CALLS[sid] = {"mode": "live", "course": course, "started": time.time(),
                  "conversation_id": resp.get("conversation_id"), "dynamic_variables": dyn}
    save_calls()
    return {"mode": "live", "status": "ringing", "to": mask_phone(to),
            "conversation_id": resp.get("conversation_id")}


@app.get("/api/checkin/{sid}/result")
def checkin_result(sid: str):
    call = CALLS.get(sid)
    if not call:
        raise HTTPException(404, "no call for this student")
    if call.get("result"):
        return {"status": "done", "result": call["result"]}

    if call["mode"] == "demo":
        if time.time() - call["started"] < 6:  # pretend it is ringing / talking
            return {"status": "in-progress"}
        seed = SEEDS["checkin_results"].get(sid) or SEEDS["checkin_results"]["default"]
        result = {**seed, "mode": "demo", "next_action": llm.NEXT_ACTION[seed["reason_category"]]}
        return {"status": "done", "result": _finish(sid, call, result)}

    from . import elevenlabs_client as el
    convo = el.get_conversation(call["conversation_id"])
    if convo.get("status") not in ("done", "failed"):
        return {"status": convo.get("status", "in-progress")}
    if convo.get("status") == "failed":
        return {"status": "failed"}
    return {"status": "done", "result": _finish(sid, call, _from_conversation(convo))}


def _from_conversation(convo: dict) -> dict:
    from . import elevenlabs_client as el
    parsed = el.parse_result(convo)
    # If the agent's analysis did not return a category, classify the transcript ourselves
    if parsed["reason_category"] in (None, "", "other") and parsed["transcript"]:
        text = "\n".join(f"{t['role']}: {t['text']}" for t in parsed["transcript"])
        cls = llm.classify(text)
        parsed["reason_category"] = cls["reason_category"]
        parsed["secondary"] = cls.get("secondary", [])
        parsed["urgent"] = parsed["urgent"] or cls.get("urgent", False)
        if not parsed["summary"]:
            parsed["summary"] = cls.get("summary")
    parsed["mode"] = "live"
    parsed["next_action"] = llm.NEXT_ACTION.get(parsed["reason_category"], llm.NEXT_ACTION["other"])
    return parsed


def _finish(sid: str, call: dict, result: dict) -> dict:
    """Attach the teacher's follow-up plan to a finished call and save it."""
    course = call.get("course") or "CS F342"
    called_on = None
    if result.get("called_at"):
        called_on = date.fromisoformat(result["called_at"][:10])
    else:
        result["called_at"] = time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime(call.get("started") or time.time()))
    result["course"] = course
    result["followup"] = followup.build(student_by_id(sid), course, result, called_on)
    call["result"] = result
    save_calls()
    return result


class ImportCall(BaseModel):
    course: str
    conversation_id: str


@app.post("/api/checkin/{sid}/import")
def checkin_import(sid: str, body: ImportCall):
    """Attach a call that already happened (by its ElevenLabs conversation ID) to a student."""
    student_by_id(sid)
    course = course_or_400(body.course)
    if not os.environ.get("ELEVENLABS_API_KEY"):
        raise HTTPException(400, "Needs ELEVENLABS_API_KEY")
    from . import elevenlabs_client as el
    try:
        convo = el.get_conversation(body.conversation_id)
    except Exception as e:
        raise HTTPException(502, f"Could not fetch the conversation: {e}")
    if convo.get("status") != "done":
        raise HTTPException(409, f"The call is not finished yet ({convo.get('status')})")
    call = {"mode": "live", "course": course, "started": time.time(), "conversation_id": body.conversation_id}
    CALLS[sid] = call
    return {"status": "done", "result": _finish(sid, call, _from_conversation(convo))}


class ActionUpdate(BaseModel):
    status: str | None = None  # "todo" | "done"
    note: str | None = None    # e.g. the booked TA slot: "Thu 3 Dec, 4 pm, Lab 2"


@app.patch("/api/checkin/{sid}/actions/{aid}")
def update_action(sid: str, aid: str, body: ActionUpdate):
    result = (CALLS.get(sid) or {}).get("result")
    if not result or not result.get("followup"):
        raise HTTPException(404, "no follow-up for this student")
    action = next((a for a in result["followup"]["actions"] if a["id"] == aid), None)
    if not action:
        raise HTTPException(404, f"no action {aid}")
    if body.status is not None:
        if body.status not in ("todo", "done"):
            raise HTTPException(400, "status is todo or done")
        action["status"] = body.status
        action["done_at"] = date.today().isoformat() if body.status == "done" else None
    if body.note is not None:
        action["note"] = body.note.strip()[:200]
    save_calls()
    return result["followup"]


@app.get("/api/checkins")
def checkins(course: str):
    """The class's inbox: every finished call for this course, open actions first."""
    course = course_or_400(course)
    out = []
    for sid, call in CALLS.items():
        r = call.get("result")
        if not r or call.get("course") not in (None, course):
            continue
        f = r.get("followup") or {}
        acts = f.get("actions") or []
        open_ = [a for a in acts if a["status"] != "done"]
        nxt = min(open_, key=lambda a: a.get("due") or "9999") if open_ else None
        out.append({
            "student_id": sid, "name": student_by_id(sid)["name"],
            "called_at": r.get("called_at"), "mode": r.get("mode"),
            "reason_category": r.get("reason_category"), "urgent": bool(r.get("urgent")),
            "headline": f.get("headline") or r.get("summary"),
            "how_they_feel": f.get("how_they_feel"),
            "n_actions": len(acts), "n_open": len(open_),
            "next": {"title": nxt["title"], "due": nxt.get("due")} if nxt else None,
        })
    out.sort(key=lambda x: (not x["urgent"], x["n_open"] == 0, (x["next"] or {}).get("due") or "9999"))
    return {"course": course, "calls": out}


@app.get("/api/checkin/{sid}/audio")
def checkin_audio(sid: str):
    call = CALLS.get(sid) or {}
    if call.get("mode") != "live" or not call.get("conversation_id"):
        raise HTTPException(404, "no recording (demo calls have none)")
    from . import elevenlabs_client as el
    try:
        audio = el.get_audio(call["conversation_id"])
    except Exception as e:
        raise HTTPException(502, f"Could not fetch the recording: {e}")
    return Response(audio, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=3600"})


class AdvocateReq(BaseModel):
    course: str


@app.post("/api/advocate/{sid}")
def advocate(sid: str, body: AdvocateReq):
    s = student_by_id(sid)
    course = course_or_400(body.course)
    clash = domain.detect_clashes()[0]
    df = scoring.score_course(course)
    row = df[df.id == sid].iloc[0]
    evidence = scoring.reasons_for(s, course, row)[:2]
    checkin = CALLS.get(sid, {}).get("result")
    if checkin and checkin.get("summary"):
        evidence.append(f"From my check-in call: {checkin['summary']}")
    out = llm.advocate_draft(s["name"], course, clash, evidence)
    out["note"] = "Draft only. The student reviews and sends it; nothing is sent automatically."
    return out


class ChatReq(BaseModel):
    course: str
    student_id: str | None = None
    messages: list[dict]
    audience: str = "staff"  # "student" on the student's own dashboard


@app.post("/api/chat")
def chat_endpoint(body: ChatReq):
    from . import chat
    course = course_or_400(body.course)
    if body.student_id:
        student_by_id(body.student_id)
    checkin = CALLS.get(body.student_id, {}).get("result") if body.student_id else None
    return chat.answer(body.messages, course, body.student_id, checkin,
                       "student" if body.audience == "student" else "staff")
