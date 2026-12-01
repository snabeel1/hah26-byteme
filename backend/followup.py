"""After the call: turn a check-in transcript into something the teacher can act on.

A reason label alone does not tell the teacher what to do. This module reads the call and
returns:
  * a one-line headline and what the student asked for, in plain words;
  * the student's words mapped to the course's own topic list. A student says "coding";
    the course calls it "MIPS ISA (programming, encoding, addressing)";
  * every promise the voice agent made, because each one has to be kept;
  * a short list of concrete actions with owners, due dates and a status the teacher ticks
    off: book the TA slot, share past-paper practice, a study plan to the end-sem exam,
    and a follow-up check;
  * notes on the call itself (for example, the student had to ask which course it was about);
  * the message the student sees on their own dashboard.

Groq extracts the wording (headline, needs, mood, promises, topic mapping). The actions are
built by rules from that output, so their shape, dates and statuses stay predictable.
Without a Groq key, a rules-based reader fills in the same fields.
"""
from __future__ import annotations

import json
import re
from datetime import date, timedelta

from . import domain, llm, scoring

# ---------------------------------------------------------------- topic vocabulary
# Everyday words students use, mapped to the topic names in the course plans.
TOPIC_WORDS: dict[str, dict[str, list[str]]] = {
    "CS F342": {
        "MIPS ISA (programming, encoding, addressing)": [
            "coding", "code", "programming", "program", "assembly", "mips", "instruction",
            "encoding", "addressing", "registers"],
        "Pipelining design & timing": ["pipeline", "pipelining", "pipelined", "stages"],
        "Pipeline data hazards & forwarding": ["hazard", "hazards", "forwarding", "stall", "stalls"],
        "Single-cycle datapath & control": ["datapath", "data path", "control unit", "control signals",
                                            "single cycle", "single-cycle"],
        "Fixed-point arithmetic (Booth)": ["booth", "multiplication", "fixed point", "fixed-point"],
        "Floating point": ["floating", "ieee", "float"],
        "Performance & Amdahl's law": ["amdahl", "performance", "cpi", "speedup", "clock rate"],
        "Branch prediction / control hazards": ["branch prediction", "branch", "control hazard"],
        "Cache mapping & simulation": ["cache", "caches", "mapping", "associative"],
        "Cache performance & optimisation": ["miss rate", "amat", "cache performance"],
    },
    "CS F372": {
        "CPU scheduling": ["scheduling", "scheduler", "round robin", "sjf", "cpu scheduling"],
        "Synchronisation": ["semaphore", "semaphores", "mutex", "synchronisation", "synchronization",
                            "race condition", "monitor"],
        "Deadlocks": ["deadlock", "deadlocks", "banker"],
        "Memory management & paging": ["paging", "page table", "memory management"],
        "Virtual memory & page replacement": ["virtual memory", "page replacement", "lru", "page fault"],
        "Processes & system calls": ["process", "processes", "fork", "system call", "system calls",
                                     "coding", "programming", "code"],
        "Disk scheduling & storage": ["disk", "storage"],
    },
    "CS F351": {
        "Finite automata (DFA/NFA, conversion, minimisation)": ["dfa", "nfa", "automata", "automaton",
                                                               "minimisation", "minimization"],
        "Regular expressions": ["regex", "regular expression", "regular expressions"],
        "Regular language closure & regularity": ["pumping", "pumping lemma", "closure", "regularity"],
        "Context-free grammars": ["grammar", "grammars", "cfg"],
        "Pushdown automata": ["pda", "pushdown"],
        "Turing machines": ["turing"],
        "Decidability & recursive languages": ["decidable", "decidability", "halting", "undecidable"],
    },
}

HELP_WORDS = {
    "ta": ["teaching assistant", "ta slot", "ta consultation", "consultation", "one-on-one", "tutor"],
    "extension": ["extension", "make-up", "makeup", "flexibility", "postpone", "deadline moved"],
    "counsellor": ["counsellor", "counselor", "wellbeing", "talk to someone"],
    "study_group": ["study group", "peer group"],
}

CONFUSION = [
    (r"which (subject|course|class)", "The student had to ask which course the call was about. "
                                      "Name the course in the agent's first line."),
    (r"(sorry,? what did you say|what did you say|say that again|pardon|come again|you're gonna do what)",
     "The student missed a line (line noise or the agent spoke too fast). Confirm the agreed help in writing."),
    (r"(who is this|who's this|is this a bot|are you a robot|are you real)",
     "The student was unsure who was calling. Introduce the course team first."),
]
WORRY = ["screwed", "fail", "failing", "worried", "scared", "stress", "stressed", "panic", "sucks",
         "lost", "behind", "don't know what", "dont know what", "not sure how", "hopeless", "overwhelmed"]


SHORT = {
    "MIPS ISA (programming, encoding, addressing)": "MIPS assembly programming",
    "Pipeline data hazards & forwarding": "pipeline hazards",
    "Pipelining design & timing": "pipelining",
    "Finite automata (DFA/NFA, conversion, minimisation)": "finite automata",
}


def cap(text: str) -> str:
    return text[:1].upper() + text[1:]


def short(topic: str) -> str:
    return SHORT.get(topic) or re.sub(r"\s*\(.*?\)", "", topic)


def _topics_for(course: str) -> list[str]:
    s = scoring.STUDENTS[0]
    return [t["topic"] for t in s["courses"][course]["topics"]]


def _proficiency(student: dict, course: str) -> dict[str, float | None]:
    return {t["topic"]: t["proficiency"] for t in student["courses"][course]["topics"]}


def _student_turns(transcript: list[dict]) -> list[str]:
    return [t["text"] for t in transcript if t.get("role") == "user" and t.get("text")]


def _agent_turns(transcript: list[dict]) -> list[str]:
    return [t["text"] for t in transcript if t.get("role") == "agent" and t.get("text")]


# ---------------------------------------------------------------- rules reader (offline)
def _map_words(course: str, text: str) -> list[tuple[str, str]]:
    """(word the student used, course topic) pairs, in order of first mention."""
    t = text.lower()
    hits: list[tuple[int, str, str]] = []
    for topic, words in TOPIC_WORDS.get(course, {}).items():
        best = None
        for w in words:
            m = re.search(r"\b" + re.escape(w) + r"\b", t)
            if m and (best is None or m.start() < best[0]):
                best = (m.start(), w)
        if best:
            hits.append((best[0], best[1], topic))
    hits.sort()
    seen, out = set(), []
    for _, w, topic in hits:
        if topic not in seen:
            seen.add(topic)
            out.append((w, topic))
    return out


def _promises_rules(course: str, agent_turns: list[str]) -> list[str]:
    """Commitments the agent made, read from its last few turns."""
    out = []
    text = " ".join(agent_turns[-3:]).lower()
    if any(w in text for w in HELP_WORDS["ta"]):
        named = [w for w, _ in _map_words(course, text)]
        out.append("A one-to-one teaching assistant slot" + (f" on {' and '.join(named[:2])}" if named else ""))
    if any(w in text for w in ("student app", "your app", "on your dashboard", "summary on")):
        out.append("A written summary on the student's own dashboard")
    if any(w in text for w in ["draft", "request to your instructor", "extension", "flexibility"]):
        out.append("Help drafting a request to the instructor about the heavy exam weeks")
    if any(w in text for w in ["counsellor", "counselor"]):
        out.append("An introduction to the campus counsellor")
    if any(w in text for w in ["study group", "peer group"]):
        out.append("A place in the peer study group")
    return out


def _key_quote(student_turns: list[str]) -> str:
    def score(s: str) -> float:
        low = s.lower()
        return sum(2 for w in WORRY if w in low) + sum(1 for w in ["need", "help", "exam", "stuck"] if w in low) \
            + min(len(s), 160) / 160
    best = max(student_turns, key=score, default="")
    return best.strip()


def read_call_rules(course: str, transcript: list[dict], parsed: dict) -> dict:
    you = _student_turns(transcript)
    them = _agent_turns(transcript)
    said = " ".join(you)
    mapped = [{"said": w, "topic": t} for w, t in _map_words(course, said)]
    low = said.lower()
    wants = []
    help_ = (parsed.get("requested_help") or "").strip()
    if help_ and help_.lower() not in ("none", "no"):
        wants.append(f"{help_[0].upper()}{help_[1:]}")
    if any(p in low for p in ["what do you suggest", "how to pick up", "not sure how", "don't know what",
                              "dont know what", "where to start", "how do i catch up"]):
        wants.append("A clear plan for catching up before the end-sem exam")
    if mapped:
        wants.insert(0, "Help with " + ", ".join(m["said"] for m in mapped))
    feel = []
    if any(w in low for w in ["screwed", "fail", "worried", "scared", "exam"]):
        feel.append("worried about the end-sem exam")
    if any(w in low for w in ["not sure how", "don't know what", "dont know what", "where to start"]):
        feel.append("unsure how to catch up")
    if any(w in low for w in ["sucks", "hopeless", "bad at"]):
        feel.append("low on confidence")
    notes = []
    for pattern, note in CONFUSION:
        if re.search(pattern, low):
            notes.append(note)
    return {
        "headline": None,  # filled in by build() from the pieces
        "student_wants": wants or ["Nothing specific: a check-back later is enough"],
        "how_they_feel": (", ".join(feel) or "calm").capitalize(),
        "key_quote": _key_quote(you),
        "topics_said": mapped,
        "promises": _promises_rules(course, them),
        "call_notes": notes,
        "method": "rules (offline)",
    }


# ---------------------------------------------------------------- Groq reader
SYSTEM = """You read a short check-in phone call between a university course's voice assistant
and a student, and write notes for the course teacher. Reply with ONE JSON object only:
{
 "headline": one sentence, under 20 words, starting with the student's first name: what they
             need (no labels like "at risk"),
 "student_wants": list of 1-3 short plain phrases: what the student asked for or agreed to,
 "how_they_feel": a few words on their mood, e.g. "Worried about the end-sem exam, low on confidence",
 "key_quote": the student's single most telling sentence, copied word for word,
 "topics_said": list of {"said": the STUDENT's own word or short phrase for a topic, 1-4 words
                 (only words the student actually said, never the assistant's), "topic": the closest
                 name from COURSE TOPICS, copied exactly, or null if none fits},
 "promises": list of every concrete thing the ASSISTANT promised or arranged, as short phrases
             (for example "A one-to-one TA slot on MIPS programming", "A summary on the student app"),
 "call_notes": list of 0-2 short notes about how the call went that the teacher should know
               (confusion, the student missing a line, a topic raised only by the assistant)
}
Write in plain English for a teacher. Do not invent facts that are not in the call.
Words such as "coding", "programming" or "assembly" in a computer architecture course mean
the MIPS programming topic."""


def read_call_llm(course: str, transcript: list[dict], student_name: str) -> dict | None:
    if not llm.llm_available() or not transcript:
        return None
    topics = _topics_for(course)
    text = "\n".join(f"{'ASSISTANT' if t['role'] == 'agent' else 'STUDENT'}: {t['text']}" for t in transcript)
    user = (f"COURSE: {course}\nCOURSE TOPICS: {json.dumps(topics)}\nSTUDENT FIRST NAME: {student_name}\n\n"
            f"CALL:\n{text}")
    out = llm.parse_json(llm.groq_chat(SYSTEM, user, max_tokens=1800, timeout=40))
    # Keep only topics that exist in the course plan
    mapped = []
    for m in out.get("topics_said") or []:
        if isinstance(m, dict) and m.get("topic") in topics:
            mapped.append({"said": str(m.get("said") or m["topic"]), "topic": m["topic"]})
    out["topics_said"] = mapped
    for k in ("student_wants", "promises", "call_notes"):
        out[k] = [str(x) for x in (out.get(k) or []) if str(x).strip()]
    out["method"] = f"Groq · {llm.model_name()}"
    return out


# ---------------------------------------------------------------- plan builder
def _practice(course: str, topic: str, k: int = 3) -> list[dict]:
    """Past exam questions on this topic, newest end-sem first."""
    qs = []
    for p in domain.PAPERS:
        if p["course"] != course:
            continue
        label = f"{p['year']} {domain.display_name(p['component'])}"
        for q in p.get("questions") or []:
            if q.get("topic") == topic:
                qs.append({"paper": label, "q": q["id"], "marks": q["marks"], "summary": q["summary"],
                           "_rank": (p["component"].startswith("Compre"), p["year"], q["marks"])})
    qs.sort(key=lambda x: x["_rank"], reverse=True)
    for q in qs:
        q.pop("_rank")
    return qs[:k]


def _endsem_date(course: str) -> date | None:
    for e in domain.all_events():
        if e["course"] == course and e["name"] == "End-sem exam":
            return date.fromisoformat(e["date"])
    return None


def _fmt(d: date) -> str:
    return f"{d.strftime('%a')} {d.day} {d.strftime('%b')}"


def build(student: dict, course: str, result: dict, called_on: date | None = None) -> dict:
    """The full follow-up for one call. `result` is the parsed call (transcript, reason, ...)."""
    transcript = result.get("transcript") or []
    reader = None
    try:
        reader = read_call_llm(course, transcript, student["name"])
    except Exception:  # network, quota or bad JSON: the rules reader takes over
        reader = None
    if reader is None:
        reader = read_call_rules(course, transcript, result)

    prof = _proficiency(student, course)
    weak = scoring.weak_topics(student, course)
    marks = domain.marks_at_stake(student, course) or {"topics": [], "still_to_learn": []}
    stake = {t["topic"]: t for t in marks["topics"] + marks["still_to_learn"]}

    # Topics: first what the student named, then the Radar's weakest topic if the student did not
    topics, seen = [], set()
    student_text = " ".join(_student_turns(transcript)).lower()
    for m in reader["topics_said"]:
        if m["topic"] in seen:
            continue
        seen.add(m["topic"])
        words = [w for w in re.findall(r"[a-z]{4,}", m["said"].lower())
                 if w not in ("part", "parts", "topic", "topics")]
        own = any(w in student_text for w in words) if words else False
        topics.append({"topic": m["topic"], "said": m["said"] if own else None,
                       "source": "student" if own else "assistant",
                       "proficiency": prof.get(m["topic"]),
                       "endsem_marks": (stake.get(m["topic"]) or {}).get("expected_marks")})
    # The Radar's weakest topic, unless the call already covered a topic the student did not name
    for w in weak[:1] if not any(t["source"] != "student" for t in topics) else []:
        if w["topic"] not in seen:
            seen.add(w["topic"])
            topics.append({"topic": w["topic"], "said": None, "source": "radar",
                           "proficiency": w["proficiency"],
                           "endsem_marks": (stake.get(w["topic"]) or {}).get("expected_marks")})

    today = called_on or date.today()
    endsem = _endsem_date(course)
    days_left = (endsem - today).days if endsem else None
    reason = result.get("reason_category") or "other"
    wants_text = " ".join(reader["student_wants"] + reader["promises"]).lower()
    topic_names = [t["topic"] for t in topics]

    actions: list[dict] = []

    def add(kind, title, detail, owner, due, student_sees):
        actions.append({"id": f"a{len(actions) + 1}", "kind": kind, "title": title, "detail": detail,
                        "owner": owner, "due": due.isoformat() if due else None,
                        "status": "todo", "note": "", "student_sees": student_sees})

    if result.get("urgent"):
        add("escalate", "Call the student today and loop in the counsellor",
            "The call raised a safety concern. A person should speak to the student today.",
            "Teacher", today, "Someone from your course team will call you today")
    if any(w in wants_text for w in HELP_WORDS["ta"]) or reason == "topic_gap":
        focus = " and ".join(short(t) for t in topic_names[:2]) or "the weak topics"
        add("book_ta", f"Book a one-to-one TA slot on {focus}",
            f"Promised on the call. Pick a slot before {_fmt(today + timedelta(days=3))} and add it below; "
            f"the student sees it on their dashboard.",
            "TA", today + timedelta(days=2), f"A one-to-one session with a TA on {focus}")
    if topics:
        first = topics[0]
        qs = _practice(course, first["topic"])
        if qs:
            listed = "; ".join(f"{q['paper']} {q['q']} ({q['marks']} marks)" for q in qs)
            add("share_practice", f"Share practice on {short(first['topic'])}",
                f"Past exam questions on this topic: {listed}.",
                "Teacher", today + timedelta(days=1),
                f"Practice questions on {short(first['topic'])} from past exams")
    if days_left is not None and days_left > 0 and topics:
        steps = []
        ordered = sorted(topics, key=lambda t: -(t["endsem_marks"] or 0))
        for t in ordered[:3]:
            bits = []
            if t["endsem_marks"]:
                bits.append(f"about {t['endsem_marks']:.0f} of 80 end-sem marks")
            if t["proficiency"] is not None:
                bits.append(f"{round(100 * t['proficiency'])}% so far")
            steps.append(cap(short(t['topic'])) + (f" ({', '.join(bits)})" if bits else ""))
        add("study_plan", "Agree a study plan to the end-sem exam",
            f"{days_left} days to the end-sem exam on {_fmt(endsem)}. In order of marks: " + "; ".join(steps) + ".",
            "Teacher + student", today + timedelta(days=3),
            f"A plan for the {days_left} days to the end-sem exam, topic by topic")
    if reason == "overload" or any(w in wants_text for w in HELP_WORDS["extension"]):
        add("advocate", "Review the student's request about the heavy exam weeks",
            "The student may send a request drafted with Self-Advocate. Reply with what is possible.",
            "Teacher", today + timedelta(days=5), "Help writing to your instructor about the heavy weeks")
    if reason in ("health", "personal") and not result.get("urgent"):
        add("support", "Offer a confidential chat with the counsellor",
            "At the student's pace; do not share the details beyond the counsellor.",
            "Teacher", today + timedelta(days=2), "A confidential chat with the campus counsellor, if you want it")
    follow = today + timedelta(days=7)
    if endsem and (endsem - timedelta(days=5)) < follow:
        follow = max(today + timedelta(days=1), endsem - timedelta(days=5))
    add("follow_up", "Check in again",
        "Ask how the TA slot went and whether the plan is working. A second call or a short message is enough.",
        "Teacher", follow, f"A quick check-back on {_fmt(follow)}")

    first_name = student["name"]
    if reader.get("headline"):
        headline = reader["headline"]
    else:
        named = [t for t in topics if t["source"] == "student"]
        if named:
            headline = f"{first_name} is stuck on {short(named[0]['topic'])} and wants help before the end-sem exam."
        elif topics:
            headline = (f"{first_name} says some topics have not clicked; the midsem points to "
                        f"{short(topics[0]['topic'])}.")
        else:
            headline = f"{first_name} talked it through and is open to help before the end-sem exam."
    rules_notes = read_call_rules(course, transcript, result)["call_notes"] if reader["method"] != "rules (offline)" else []
    notes = list(rules_notes)
    for n in reader["call_notes"]:
        low = n.lower()
        if rules_notes and any(w in low for w in ("which course", "which subject", "purpose", "clarify", "confused"))                 and any("which course" in r for r in rules_notes):
            continue
        if any(w in low for w in ("missed", "repeat", "didn't hear", "did not hear")) and any("missed a line" in r for r in rules_notes):
            continue
        notes.append(n)
    not_said = [t for t in topics if t["source"] != "student"]
    if not_said:
        notes.append(f"{cap(short(not_said[0]['topic']))} came from the midsem data; the student "
                     "did not name it. Check it in the TA slot.")
    student_message = (f"Thanks for talking to us, {first_name}. Here's what we agreed on the call, "
                       "and where each part stands.")
    return {
        "headline": headline,
        "student_wants": reader["student_wants"],
        "how_they_feel": reader["how_they_feel"],
        "key_quote": reader["key_quote"],
        "topics": topics,
        "promises": reader["promises"],
        "actions": actions,
        "call_notes": notes[:4],
        "student_message": student_message,
        "called_on": today.isoformat(),
        "endsem": endsem.isoformat() if endsem else None,
        "method": reader["method"],
    }
