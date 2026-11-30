"""Score the demo class with the OULAD-trained model and run what-if simulations.

The same six class-relative features the model was trained on are computed here from the
synthetic class's raw values (attendance fractions, quiz scores, submissions, LMS clicks).
A what-if changes a student's raw values, re-ranks them against the whole class and
re-runs the real model — no canned numbers anywhere.
"""
from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
FUTURE_WEEKS = 2  # weeks between "today" (12 Oct) and the midsem clash week

_bundle = joblib.load(ROOT / "models" / "risk_model.joblib")
CLF = _bundle["classifier"]
QUANTILES = _bundle["quantiles"]
FEATURES = _bundle["features"]
THRESHOLD = _bundle["threshold"]

_demo = json.loads((ROOT / "data" / "demo_class.json").read_text())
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
            "attendance_frac": c["attendance_frac"],
            "trend_ratio": c["trend_ratio"],
            "lms_total": c["lms_total"],
            "mean_score": c["mean_score"],
            "on_time_frac": c["on_time_frac"],
            "missed_frac": c["missed_frac"],
        })
    df = pd.DataFrame(rows)
    df["att_pct"] = _pct(df.attendance_frac)
    df["trend_pct"] = _pct(df.trend_ratio)
    df["lms_pct"] = _pct(df.lms_total)
    df["score_pct"] = _pct(df.mean_score)
    return df


def score_course(course: str, overrides: dict[str, dict] | None = None) -> pd.DataFrame:
    df = class_frame(course, overrides)
    X = df[FEATURES]
    df["risk"] = CLF.predict_proba(X)[:, 1]
    for q, name in [(0.1, "score_lo"), (0.5, "score_mid"), (0.9, "score_hi")]:
        df[name] = np.clip(QUANTILES[q].predict(X), 0, 100)
    return df


def reasons_for(student: dict, course: str, row: pd.Series) -> list[str]:
    """Plain-English reasons, from the actual feature values driving the prediction."""
    c = student["courses"][course]
    out = []
    att = c["attendance_weekly"]
    early, late = float(np.mean(att[:3])), float(np.mean(att[3:]))
    if row.trend_pct <= 0.35 and late < early - 0.08:
        out.append(f"Attendance dropped after week 3 ({early:.0%} → {late:.0%})")
    elif row.att_pct <= 0.3:
        out.append(f"Attendance around {c['attendance_frac']:.0%}, in the bottom third of the class")
    if c["missed"] > 0:
        out.append(f"{c['missed']} of {c['n_submissions_due']} submissions missed")
    elif row.on_time_frac < 0.7:
        out.append("Submissions arriving late")
    g = c["graded"][0]
    class_avg = float(np.mean([s["courses"][course]["mean_score"] for s in STUDENTS]))
    if row.score_pct <= 0.4:
        out.append(f"{g['name']} {g['score']}/{g['out_of']} — below the class average "
                   f"({class_avg * g['out_of'] / 100:.1f})")
    if row.lms_pct <= 0.25:
        out.append("LMS activity well below the class")
    if not out:
        out.append("No single red flag; overall engagement slightly below the class")
    return out[:4]


def weak_topics(student: dict, course: str, k: int = 3) -> list[dict]:
    ts = sorted(student["courses"][course]["topics"], key=lambda t: t["proficiency"])
    return [t for t in ts if t["proficiency"] < 0.55][:k]


def apply_whatif(course: str, student_id: str, sliders: dict) -> dict:
    """sliders: future_attendance_pct 0-100, next_quiz_pct 0-100 | None,
    submissions_on_time bool, lms_activity 0-2 (multiple of current weekly rate)."""
    s = next(x for x in STUDENTS if x["id"] == student_id)
    c = s["courses"][course]
    att = list(c["attendance_weekly"])
    fut = float(sliders.get("future_attendance_pct", 100 * float(np.mean(att[3:])))) / 100
    new_att = att + [fut] * FUTURE_WEEKS
    attendance_frac = float(np.mean(new_att))
    trend_ratio = float((np.mean(new_att[3:]) + 0.02) / (np.mean(new_att[:3]) + 0.02))

    mean_score = c["mean_score"]
    if sliders.get("next_quiz_pct") is not None:
        mean_score = float(np.mean([c["mean_score"], float(sliders["next_quiz_pct"])]))

    n_due, on, miss = c["n_submissions_due"] + 2, c["on_time"], c["missed"]
    if sliders.get("submissions_on_time", True):
        on += 2
    else:
        miss += 2
    lms_mult = float(sliders.get("lms_activity", 1.0))
    weekly = c["lms_total"] / WEEKS
    lms_total = c["lms_total"] + lms_mult * weekly * FUTURE_WEEKS

    overrides = {student_id: {
        "attendance_frac": attendance_frac, "trend_ratio": trend_ratio,
        "mean_score": mean_score, "lms_total": lms_total,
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
