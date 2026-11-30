"""Score the demo class with the OULAD-trained model and run what-if simulations.

Midsem Radar runs right after the midsems. The same seven class-relative features the model
was trained on are computed here from the synthetic class's raw values (midsem score, other
scores so far, attendance, its trend, submissions, LMS clicks). A what-if changes a student's
raw values for the coming weeks, re-ranks them against the whole class and re-runs the real
model; no canned numbers anywhere.
"""
from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
FUTURE_WEEKS = 3  # 2 Nov -> the mid-November quiz cluster

_bundle = joblib.load(ROOT / "models" / "risk_model.joblib")
CLF = _bundle["classifier"]
QUANTILES = _bundle["quantiles"]
FEATURES = _bundle["features"]
THRESHOLD = _bundle["threshold"]

_demo = json.loads((ROOT / "data" / "demo_class.json").read_text(encoding="utf-8"))
STUDENTS = _demo["students"]
AS_OF = _demo["as_of"]
WEEKS = _demo["teaching_weeks_completed"]
COURSES = list(STUDENTS[0]["courses"].keys())


def _pct(series: pd.Series) -> pd.Series:
    return series.rank(pct=True)


def class_frame(course: str, overrides: dict[str, dict] | None = None) -> pd.DataFrame:
    """Raw values for every student in a course; `overrides` replaces one student's raws."""
    rows = []
    for s in STUDENTS:
        c = dict(s["courses"][course])
        if overrides and s["id"] in overrides:
            c.update(overrides[s["id"]])
        rows.append({
            "id": s["id"], "name": s["name"],
            "mid_score": c["mid_score"], "other_score": c["other_score"],
            "attendance_frac": c["attendance_frac"], "trend_ratio": c["trend_ratio"],
            "lms_total": c["lms_total"], "on_time_frac": c["on_time_frac"],
            "missed_frac": c["missed_frac"],
        })
    df = pd.DataFrame(rows)
    df["mid_pct"] = _pct(df.mid_score)
    df["score_pct"] = _pct(df.other_score)
    df["att_pct"] = _pct(df.attendance_frac)
    df["trend_pct"] = _pct(df.trend_ratio)
    df["lms_pct"] = _pct(df.lms_total)
    return df


def score_course(course: str, overrides: dict[str, dict] | None = None) -> pd.DataFrame:
    df = class_frame(course, overrides)
    X = df[FEATURES]
    df["risk"] = CLF.predict_proba(X)[:, 1]
    for q, name in [(0.1, "score_lo"), (0.5, "score_mid"), (0.9, "score_hi")]:
        df[name] = np.clip(QUANTILES[q].predict(X), 0, 100)
    return df


def _class_avg(course: str, comp_name: str) -> float:
    return float(np.mean([next(g["score"] for g in s["courses"][course]["graded"] if g["name"] == comp_name)
                          for s in STUDENTS]))


def reasons_for(student: dict, course: str, row: pd.Series) -> list[str]:
    """Plain-English reasons, from the actual values driving the prediction."""
    c = student["courses"][course]
    out = []
    mid = next(g for g in c["graded"] if g["kind"] == "midsem")
    if row.mid_pct <= 0.4:
        out.append(f"Midsem {mid['score']}/{mid['out_of']}, below the class average "
                   f"({_class_avg(course, mid['name']):.1f})")
        worst = min(c["midsem_by_topic"], key=lambda t: t["marks"] / t["out_of"])
        out.append(f"Lost most midsem marks on {worst['topic']} "
                   f"({worst['marks']}/{worst['out_of']})")
    att = c["attendance_weekly"]
    half = len(att) // 2
    early, late = float(np.mean(att[:half])), float(np.mean(att[half:]))
    if row.trend_pct <= 0.35 and late < early - 0.08:
        out.append(f"Attendance dropped after week {half} ({early:.0%} → {late:.0%})")
    elif row.att_pct <= 0.3:
        out.append(f"Attendance around {c['attendance_frac']:.0%}, in the bottom third of the class")
    if c["missed"] > 0:
        out.append(f"{c['missed']} of {c['n_submissions_due']} tutorial submissions missed")
    elif row.on_time_frac < 0.7:
        out.append("Submissions arriving late")
    other = next((g for g in c["graded"] if g["kind"] == "other"), None)
    if other and row.score_pct <= 0.35 and len(out) < 4:
        out.append(f"{other['name']} {other['score']}/{other['out_of']}, below the class average "
                   f"({_class_avg(course, other['name']):.1f})")
    if row.lms_pct <= 0.25 and len(out) < 4:
        out.append("Rarely on the course website, well below the class")
    if not out:
        out.append("No single red flag; overall engagement slightly below the class")
    return out[:4]


def weak_topics(student: dict, course: str, k: int = 3) -> list[dict]:
    ts = [t for t in student["courses"][course]["topics"] if t["proficiency"] is not None]
    ts.sort(key=lambda t: t["proficiency"])
    return [t for t in ts if t["proficiency"] < 0.55][:k]


def apply_whatif(course: str, student_id: str, sliders: dict) -> dict:
    """sliders: future_attendance_pct 0-100, next_quiz_pct 0-100 | None,
    submissions_on_time bool, lms_activity 0-2 (multiple of current weekly rate).
    The midsem is done and stays fixed; the sliders describe the next three weeks."""
    s = next(x for x in STUDENTS if x["id"] == student_id)
    c = s["courses"][course]
    att = list(c["attendance_weekly"])
    half = len(att) // 2
    fut = float(sliders.get("future_attendance_pct", 100 * float(np.mean(att[half:])))) / 100
    new_att = att + [fut] * FUTURE_WEEKS
    attendance_frac = float(np.mean(new_att))
    h2 = len(new_att) // 2
    trend_ratio = float((np.mean(new_att[h2:]) + 0.02) / (np.mean(new_att[:h2]) + 0.02))

    others = [g["pct"] for g in c["graded"] if g["kind"] == "other"]
    if sliders.get("next_quiz_pct") is not None:
        others = others + [float(sliders["next_quiz_pct"])]
    other_score = float(np.mean(others))

    n_due, on, miss = c["n_submissions_due"] + FUTURE_WEEKS, c["on_time"], c["missed"]
    if sliders.get("submissions_on_time", True):
        on += FUTURE_WEEKS
    else:
        miss += FUTURE_WEEKS
    lms_mult = float(sliders.get("lms_activity", 1.0))
    weekly = c["lms_total"] / WEEKS
    lms_total = c["lms_total"] + lms_mult * weekly * FUTURE_WEEKS

    overrides = {student_id: {
        "attendance_frac": attendance_frac, "trend_ratio": trend_ratio,
        "other_score": other_score, "lms_total": lms_total,
        "on_time_frac": on / n_due, "missed_frac": miss / n_due,
    }}
    before = score_course(course)
    after = score_course(course, overrides)
    b = before[before.id == student_id].iloc[0]
    a = after[after.id == student_id].iloc[0]
    return {
        "risk_before": round(float(b.risk), 3), "risk_after": round(float(a.risk), 3),
        "range_before": [round(float(b.score_lo)), round(float(b.score_mid)), round(float(b.score_hi))],
        "range_after": [round(float(a.score_lo)), round(float(a.score_mid)), round(float(a.score_hi))],
        "at_risk_after": bool(a.risk >= THRESHOLD),
    }
