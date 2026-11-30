"""Clash detector, Marks at Stake and grade forecaster: pure functions over the committed data.

Midsem Radar runs right after the midsems, so everything here looks forward from the demo's
"today": the clashes still ahead, the compre marks still at stake, the grade still reachable.
"""
from __future__ import annotations

import json
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SCHEDULE = json.loads((ROOT / "data" / "evaluation_schedule_2026-27.json").read_text(encoding="utf-8"))
PAPERS = json.loads((ROOT / "data" / "past_papers_tagged.json").read_text(encoding="utf-8"))["papers"]
AS_OF = json.loads((ROOT / "data" / "demo_class.json").read_text(encoding="utf-8"))["as_of"]


# Plain-English names for outside readers; the data keeps the handout names.
DISPLAY = {"Compre": "End-sem exam", "Lab Compre": "Final lab exam"}


def display_name(component: str) -> str:
    return DISPLAY.get(component, component)


# ---------------------------------------------------------------- clash detector
def all_events() -> list[dict]:
    evts = []
    for c in SCHEDULE["courses"]:
        for comp in c["components"]:
            if comp.get("date"):
                evts.append({"course": c["code"], "title": c["title"], "name": display_name(comp["name"]),
                             "date": comp["date"], "weight_pct": comp["weight_pct"],
                             "mode": comp.get("mode")})
    return sorted(evts, key=lambda e: e["date"])


def _windows(evts: list[dict], window_days: int, min_events: int) -> list[dict]:
    seen, out = set(), []
    for d0 in sorted({e["date"] for e in evts}):
        start = date.fromisoformat(d0)
        end = start + timedelta(days=window_days - 1)
        inside = [e for e in evts if start <= date.fromisoformat(e["date"]) <= end]
        key = tuple(sorted(f"{e['course']}|{e['name']}" for e in inside))
        if len(inside) < min_events or key in seen or any(set(key) < set(k) for k in seen):
            continue
        seen.add(key)
        span = (date.fromisoformat(max(e["date"] for e in inside)) - start).days + 1
        kinds = {e["name"] for e in inside}
        label = (f"{len(inside)} end-sem exams" if kinds == {"End-sem exam"} else
                 f"{len(inside)} midsems" if kinds == {"Midsem"} else
                 f"{len(inside)} quizzes" if all(e["name"].lower().startswith("quiz") for e in inside) else
                 f"{len(inside)} evaluations")
        lo, hi = min(e["weight_pct"] for e in inside), max(e["weight_pct"] for e in inside)
        weight = f"{lo}%" if lo == hi else f"{lo}–{hi}%"
        out.append({
            "window_start": start.isoformat(),
            "window_end": max(e["date"] for e in inside),
            "events": inside,
            "n_events": len(inside),
            "span_days": span,
            "label": f"{label} in {span} days",
            "kind_label": label.split(" ", 1)[1],
            "weight_range": weight,
            "total_weight_pct": sum(e["weight_pct"] for e in inside),
            "class_share_pct": 100,  # demo class: all 60 students take all four courses
            "note": f"{label} in {span} days, each worth {weight} of its course grade",
        })
    return out


def detect_clashes(window_days: int = 10, min_events: int = 3, upcoming_only: bool = True) -> list[dict]:
    """Every heavy window in a student's combined calendar, biggest first.

    With upcoming_only, only windows that start after the demo's "today" (right after the
    midsems) are returned: the weeks that can still be fixed.
    """
    evts = all_events()
    if upcoming_only:
        evts = [e for e in evts if e["date"] > AS_OF]
    clashes = _windows(evts, window_days, min_events)
    clashes.sort(key=lambda c: (-c["total_weight_pct"], c["window_start"]))
    return clashes


def past_clash() -> dict | None:
    """The heavy window just survived (the 19-23 Oct midsems), for context in the UI and pitch."""
    past = _windows([e for e in all_events() if e["date"] <= AS_OF], 7, 3)
    return max(past, key=lambda c: c["n_events"]) if past else None


# ---------------------------------------------------------------- marks at stake
COMPRE_MARKS = 80  # every past CS compre in the set is out of 80


def marks_at_stake(student: dict, course: str) -> dict | None:
    """Average past-compre topic share x (1 - proficiency) x compre marks.

    Proficiency comes from the student's own midsem marks per topic (and tutorials for topics
    taught since). Topics not assessed yet are listed separately as "still to learn" with their
    share of past compres, so the student can plan time for them.
    """
    compres = [p for p in PAPERS if p["course"] == course and p["component"].startswith("Compre")]
    if not compres:
        return None
    # ToC 2023-24 compre came as two 40-mark papers: merge them into one paper's shares
    by_year: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    marks_by_year: dict[str, float] = defaultdict(float)
    for p in compres:
        for topic, pct in p["topic_share_pct"].items():
            by_year[p["year"]][topic] += pct / 100 * p["total_marks"]
        marks_by_year[p["year"]] += p["total_marks"]
    shares: dict[str, list[float]] = defaultdict(list)
    for year, topics in by_year.items():
        for topic, m in topics.items():
            shares[topic].append(100 * m / marks_by_year[year])
    n_years = len(by_year)
    avg_share = {t: float(np.sum(v) / n_years) for t, v in shares.items()}  # absent = 0 that year

    comp = next(c for c in SCHEDULE["courses"] if c["code"] == course)
    compre = next(x for x in comp["components"] if x["name"] == "Compre")
    known = {t["topic"]: t for t in student["courses"][course]["topics"]}

    weak, to_learn = [], []
    for topic, pct in sorted(avg_share.items(), key=lambda kv: -kv[1]):
        expected = pct / 100 * COMPRE_MARKS
        t = known.get(topic)
        prof = t["proficiency"] if t else None
        item = {"topic": topic, "avg_share_pct": round(pct, 1), "expected_marks": round(expected, 1),
                "proficiency": prof, "assessed_in": t["assessed_in"] if t else None,
                "n_papers": len(shares[topic])}
        if prof is None:
            item["marks_at_stake"] = None
            to_learn.append(item)
        else:
            item["marks_at_stake"] = round(expected * (1 - prof), 1)
            weak.append(item)
    weak.sort(key=lambda i: -i["marks_at_stake"])
    top = weak[0] if weak else None
    at_stake_total = round(sum(i["marks_at_stake"] for i in weak), 1)
    to_learn_marks = round(sum(i["expected_marks"] for i in to_learn), 1)
    headline = None
    if top:
        headline = (f"About {at_stake_total:.0f} of {COMPRE_MARKS} end-sem exam marks are at stake on topics already "
                    f"taught, led by {top['topic']} ({top['marks_at_stake']:.0f} marks)")
        if to_learn:
            headline += f"; another {to_learn_marks:.0f} marks are on topics still to come"
    return {
        "course": course, "compre_total_marks": COMPRE_MARKS,
        "compre_weight_pct": compre["weight_pct"], "compre_date": compre.get("date"),
        "based_on": sorted({f"{p['year']} end-sem" for p in compres}),
        "topics": weak,
        "still_to_learn": to_learn,
        "still_to_learn_share_pct": round(sum(i["avg_share_pct"] for i in to_learn), 1),
        "at_stake_total": at_stake_total,
        "still_to_learn_marks": to_learn_marks,
        "headline": headline,
    }


# ---------------------------------------------------------------- grade forecaster
GRADE_BANDS = [("A", 1.25), ("A-", 1.15), ("B", 1.05), ("B-", 0.95), ("C", 0.85), ("C-", 0.75), ("D", 0.60)]


def grade_forecast(student: dict, course: str, all_students: list[dict],
                   predicted: tuple[float, float, float] | None = None) -> dict:
    """What the student needs on the remaining components for each grade band.

    Relative grading: band cut-offs are estimated as multiples of the projected class median
    total (a stated simplification, shown in the UI). The NC rule is the real one from the
    handouts: below 40% of the class median total risks an NC. If the model's predicted range
    for the remaining work is given, each band is marked on track / stretch / big jump.
    """
    comp = next(c for c in SCHEDULE["courses"] if c["code"] == course)
    done = student["courses"][course]["graded"]
    done_names = {g["name"] for g in done}
    earned = sum(g["weight_pct"] * g["score"] / g["out_of"] for g in done)
    done_weight = sum(g["weight_pct"] for g in done)
    remaining = [c_ for c_ in comp["components"] if c_["name"] not in done_names]
    rem_weight = sum(c_["weight_pct"] for c_ in remaining)

    # projected class median total: class median weighted % so far, assumed to hold for the rest
    class_earned = [sum(g["weight_pct"] * g["score"] / g["out_of"] for g in s["courses"][course]["graded"])
                    for s in all_students]
    class_pct = float(np.median(class_earned)) / done_weight * 100
    med_total = class_pct / 100 * (done_weight + rem_weight)

    bands = []
    for grade, mult in GRADE_BANDS:
        need_pct = (mult * med_total - earned) / rem_weight * 100 if rem_weight else 0
        status = "out of reach" if need_pct > 100 else None
        if predicted and need_pct <= 100:
            lo, mid, hi = predicted
            status = "on track" if need_pct <= mid else "stretch" if need_pct <= hi else "big jump"
        bands.append({"grade": grade, "needed_avg_pct_remaining": round(float(np.clip(need_pct, 0, 150)), 1),
                      "reachable": need_pct <= 100, "status": status})
    nc_pct = (0.4 * med_total - earned) / rem_weight * 100 if rem_weight else 0
    return {
        "course": course,
        "earned_weighted_pct": round(earned, 1),
        "completed_weight_pct": done_weight,
        "remaining": [{"name": display_name(r["name"]), "weight_pct": r["weight_pct"], "date": r.get("date")}
                      for r in remaining],
        "remaining_weight_pct": rem_weight,
        "projected_class_median_total": round(med_total, 1),
        "predicted_remaining_pct": list(predicted) if predicted else None,
        "bands": bands,
        "nc_floor_avg_pct_remaining": round(float(max(nc_pct, 0)), 1),
        "nc_rule": SCHEDULE["policies_common"]["nc_rule"],
        "method_note": ("BITS grades on a curve, so band cut-offs are estimated from the projected class "
                        "median. The fail line is the official rule: under 40% of the class median total means "
                        "NC (no credit). Status compares each band with the model's predicted score on the rest."),
    }
