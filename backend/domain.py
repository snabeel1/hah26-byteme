"""Clash detector, Marks at Stake and grade forecaster — pure functions over the committed data."""
from __future__ import annotations

import json
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SCHEDULE = json.loads((ROOT / "data" / "evaluation_schedule_2026-27.json").read_text())
PAPERS = json.loads((ROOT / "data" / "past_papers_tagged.json").read_text())["papers"]


# ---------------------------------------------------------------- clash detector
def all_events() -> list[dict]:
    evts = []
    for c in SCHEDULE["courses"]:
        for comp in c["components"]:
            if comp.get("date"):
                evts.append({"course": c["code"], "title": c["title"], "name": comp["name"],
                             "date": comp["date"], "weight_pct": comp["weight_pct"],
                             "mode": comp.get("mode")})
    return sorted(evts, key=lambda e: e["date"])


def detect_clashes(window_days: int = 7, min_events: int = 3) -> list[dict]:
    """Slide a window over every student's combined calendar (demo: everyone takes all 4)."""
    evts = all_events()
    dates = sorted({e["date"] for e in evts})
    seen = set()
    clashes = []
    for d0 in dates:
        start = date.fromisoformat(d0)
        end = start + timedelta(days=window_days - 1)
        inside = [e for e in evts if start <= date.fromisoformat(e["date"]) <= end]
        if len(inside) >= min_events:
            key = tuple(sorted(f"{e['course']}|{e['name']}" for e in inside))
            if key in seen:
                continue
            seen.add(key)
            clashes.append({
                "window_start": start.isoformat(),
                "window_end": max(e["date"] for e in inside),
                "events": inside,
                "n_events": len(inside),
                "total_weight_pct": sum(e["weight_pct"] for e in inside),
            })
    clashes.sort(key=lambda c: (-c["n_events"], -c["total_weight_pct"]))
    # Demo class: all 60 students take all four courses, so class share is 100%.
    for c in clashes:
        c["class_share_pct"] = 100
        c["note"] = f"{c['n_events']} evaluations worth {c['total_weight_pct']}% in "\
                    f"{(date.fromisoformat(c['window_end']) - date.fromisoformat(c['window_start'])).days + 1} days"
    return clashes


# ---------------------------------------------------------------- marks at stake
def marks_at_stake(student: dict, course: str) -> dict | None:
    """Average past midsem topic share x (1 - proficiency) x this year's midsem marks."""
    mids = [p for p in PAPERS if p["course"] == course and p["component"].startswith("Midsem")]
    if not mids:
        return None
    share: dict[str, list] = defaultdict(list)
    for p in mids:
        for topic, pct in p["topic_share_pct"].items():
            share[topic].append(pct)
    avg_share = {t: float(np.mean(v)) for t, v in share.items()}

    comp = next(c for c in SCHEDULE["courses"] if c["code"] == course)
    mid = next(x for x in comp["components"] if x["name"] == "Midsem")
    total_marks = {"CS F342": 50, "CS F351": 60, "CS F372": 60}.get(course, 60)

    prof = {t["topic"]: t["proficiency"] for t in student["courses"][course]["topics"]}
    items = []
    for topic, pct in sorted(avg_share.items(), key=lambda kv: -kv[1]):
        p = prof.get(topic)
        expected_marks = pct / 100 * total_marks
        at_stake = expected_marks * (1 - p) if p is not None else None
        items.append({
            "topic": topic,
            "avg_share_pct": round(pct, 1),
            "expected_marks": round(expected_marks, 1),
            "proficiency": p,
            "marks_at_stake": round(at_stake, 1) if at_stake is not None else None,
            "n_papers": len(share[topic]),
        })
    ranked = sorted((i for i in items if i["marks_at_stake"] is not None),
                    key=lambda i: -i["marks_at_stake"])
    return {
        "course": course, "midsem_total_marks": total_marks,
        "midsem_weight_pct": mid["weight_pct"],
        "based_on": [f"{p['year']} {p['component']}" for p in mids],
        "topics": ranked + [i for i in items if i["marks_at_stake"] is None],
        "headline": (f"{ranked[0]['topic']} has averaged {ranked[0]['avg_share_pct']:.0f}% of past "
                     f"{course} midsems — about {ranked[0]['marks_at_stake']:.0f} of "
                     f"{total_marks} marks at stake") if ranked else None,
    }


# ---------------------------------------------------------------- grade forecaster
GRADE_BANDS = [("A", 1.25), ("A-", 1.15), ("B", 1.05), ("B-", 0.95), ("C", 0.85), ("C-", 0.75), ("D", 0.60)]


def grade_forecast(student: dict, course: str, class_scores: list[float]) -> dict:
    """Estimate what the student needs in the remaining components for each grade band.

    Relative grading: band cut-offs are estimated as multiples of the projected class median
    total (a stated simplification, shown in the UI). The NC rule is the real one from the
    handouts: below 40% of the class median total risks an NC.
    """
    comp = next(c for c in SCHEDULE["courses"] if c["code"] == course)
    done = student["courses"][course]["graded"]
    done_names = {g["name"] for g in done}
    earned = sum(g["weight_pct"] * g["score"] / g["out_of"] for g in done)
    done_weight = sum(g["weight_pct"] for g in done)
    remaining = [c_ for c_ in comp["components"] if c_["name"] not in done_names]
    rem_weight = sum(c_["weight_pct"] for c_ in remaining)

    class_now = float(np.mean(class_scores))  # class mean % on graded work so far
    med_total = done_weight * class_now / 100 + rem_weight * class_now / 100  # projected class median

    bands = []
    for grade, mult in GRADE_BANDS:
        need_total = mult * med_total
        need_pct = (need_total - earned) / rem_weight * 100 if rem_weight else 0
        bands.append({"grade": grade,
                      "needed_avg_pct_remaining": round(float(np.clip(need_pct, 0, 150)), 1),
                      "reachable": need_pct <= 100})
    nc_total = 0.4 * med_total
    nc_pct = (nc_total - earned) / rem_weight * 100 if rem_weight else 0
    return {
        "course": course,
        "earned_weighted_pct": round(earned, 1),
        "completed_weight_pct": done_weight,
        "remaining": [{"name": r["name"], "weight_pct": r["weight_pct"], "date": r.get("date")}
                      for r in remaining],
        "remaining_weight_pct": rem_weight,
        "projected_class_median_total": round(med_total, 1),
        "bands": bands,
        "nc_floor_avg_pct_remaining": round(float(max(nc_pct, 0)), 1),
        "nc_rule": SCHEDULE["policies_common"]["nc_rule"],
        "method_note": ("Band cut-offs estimated as multiples of the projected class median under "
                        "relative grading; the NC floor (40% of class median) is the handout rule."),
    }
