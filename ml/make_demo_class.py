"""Generate the synthetic demo class: ~60 students taking CS F342, CS F351, CS F372, MGTS F211.

No real student data is used anywhere. Students are sampled from latent traits (ability,
engagement, trend, submission discipline) with a fixed seed, so the class is reproducible.
The backend computes class-relative percentiles from these raw values and scores every
student with the OULAD-trained model — the same features, computed the same way.

Demo "today" is 2026-10-12: one week before the 19-23 Oct midsem clash.
"""
from __future__ import annotations

import json
import random
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SEED = 7
N = 60
WEEKS = 7  # teaching weeks completed by 2026-10-12 (semester started ~25 Aug)

COURSES = ["CS F342", "CS F351", "CS F372", "MGTS F211"]

# Topics covered so far (midsem syllabus), aligned with course_plans_2026-27.json weeks 1-9
TOPICS = {
    "CS F342": ["MIPS ISA (programming, encoding, addressing)", "Performance & Amdahl's law",
                 "Floating point", "Single-cycle datapath & control",
                 "Pipeline data hazards & forwarding"],
    "CS F351": ["Languages & strings basics", "Finite automata (DFA/NFA, conversion, minimisation)",
                 "Regular expressions", "Regular language closure & regularity",
                 "Context-free grammars"],
    "CS F372": ["OS structures & system calls", "Processes & IPC", "CPU scheduling",
                 "Synchronisation & semaphores", "Deadlocks"],
    "MGTS F211": ["Approaches to management", "Planning", "Organising", "Staffing / HR"],
}

# Components already graded by 2026-10-12 (from evaluation_schedule_2026-27.json)
DONE_COMPONENTS = {
    "CS F342": [{"name": "Lab Evaluation I", "weight_pct": 10, "out_of": 20}],
    "CS F351": [{"name": "Quiz 1", "weight_pct": 15, "out_of": 30}],
    "CS F372": [{"name": "Quiz I", "weight_pct": 15, "out_of": 30}],
    "MGTS F211": [{"name": "Quiz 1", "weight_pct": 10, "out_of": 20}],
}

NAMES = [
    "Aisha", "Rohan", "Fatima", "Arjun", "Zara", "Vikram", "Layla", "Aditya", "Noor", "Karan",
    "Mariam", "Rahul", "Sana", "Dev", "Hiba", "Nikhil", "Amal", "Siddharth", "Rania", "Kabir",
    "Yusra", "Ishaan", "Dana", "Varun", "Lina", "Aryan", "Salma", "Manav", "Iman", "Tarun",
    "Reem", "Akash", "Noura", "Pranav", "Hala", "Rishi", "Jana", "Ansh", "Mira", "Dhruv",
    "Alya", "Kunal", "Farah", "Yash", "Leen", "Advait", "Dina", "Sameer", "Ruqaya", "Neel",
    "Shaikha", "Harsh", "Tala", "Ravi", "Aya", "Omar", "Priya", "Zaid", "Ananya", "Faris",
]


def clamp(x, lo=0.0, hi=1.0):
    return float(min(hi, max(lo, x)))


def main() -> None:
    rng = np.random.default_rng(SEED)
    random.seed(SEED)

    students = []
    for i in range(N):
        ability = rng.beta(5, 2.2)            # most students are fine
        engagement = clamp(0.35 * ability + 0.65 * rng.beta(4, 2))
        trend = rng.normal(1.0, 0.18)         # <1 = fading since week 4
        discipline = clamp(0.5 * engagement + 0.5 * rng.beta(5, 2))

        # A handful of archetypes to make the demo story crisp
        if i == 0:   # "Aisha": capable but overloaded, fading attendance, weak on pipelining
            ability, engagement, trend, discipline = 0.62, 0.45, 0.62, 0.55
        elif i == 1:  # quietly disengaged everywhere
            ability, engagement, trend, discipline = 0.30, 0.22, 0.75, 0.35
        elif i == 2:  # strong but one bad quiz
            ability, engagement, trend, discipline = 0.80, 0.78, 0.98, 0.9

        courses = {}
        for course in COURSES:
            c_eng = clamp(engagement + rng.normal(0, 0.08))
            c_trend = clamp(trend + rng.normal(0, 0.08), 0.3, 1.6)
            # attendance per week: early weeks near engagement+0.15, later scaled by trend
            att_week = []
            for w in range(1, WEEKS + 1):
                base = c_eng + 0.18
                if w >= 4:
                    base *= c_trend ** ((w - 3) / 3)
                att_week.append(round(clamp(base + rng.normal(0, 0.07)), 2))
            att_frac = float(np.mean(att_week))
            trend_ratio = float((np.mean(att_week[3:]) + 0.02) / (np.mean(att_week[:3]) + 0.02))

            lms_week = [max(0, int(rng.normal(28 * clamp(c_eng * (c_trend if w >= 4 else 1.0)), 6)))
                        for w in range(1, WEEKS + 1)]

            comp = DONE_COMPONENTS[course][0]
            score_frac = clamp(0.55 * ability + 0.25 * c_eng + 0.2 * rng.beta(4, 2.5), 0.05, 0.98)
            if i == 2 and course == "CS F351":
                score_frac = 0.38  # the one bad quiz
            quiz_score = round(score_frac * comp["out_of"], 1)

            n_sub = 3  # tutorial/lab submissions due so far
            p_on_time = clamp(discipline * c_trend)
            on_time = int(rng.binomial(n_sub, p_on_time))
            missed = int(rng.binomial(n_sub - on_time, 0.45)) if on_time < n_sub else 0
            if i == 0 and course in ("CS F342", "CS F372"):
                on_time, missed = 1, 2  # Aisha's two missed submissions

            # weak topics: lower ability + course-specific noise; Aisha weak on pipelining
            weak = []
            for t in TOPICS[course]:
                prof = clamp(0.25 + 0.6 * ability + rng.normal(0, 0.16))
                if i == 0 and t == "Pipeline data hazards & forwarding":
                    prof = 0.25
                if i == 0 and t == "Single-cycle datapath & control":
                    prof = 0.45
                weak.append({"topic": t, "proficiency": round(prof, 2)})

            courses[course] = {
                "attendance_weekly": att_week,
                "attendance_frac": round(att_frac, 3),
                "trend_ratio": round(trend_ratio, 3),
                "lms_weekly": lms_week,
                "lms_total": int(sum(lms_week)),
                "graded": [{**comp, "score": quiz_score,
                            "score_pct_of_max": round(100 * quiz_score / comp["out_of"], 1)}],
                "mean_score": round(100 * quiz_score / comp["out_of"], 1),
                "on_time": on_time, "missed": missed, "n_submissions_due": n_sub,
                "on_time_frac": round(on_time / n_sub, 3),
                "missed_frac": round(missed / n_sub, 3),
                "topics": weak,
            }

        students.append({
            "id": f"s{i+1:02d}",
            "name": NAMES[i],
            "opted_in": True,
            "courses": courses,
        })

    out = {
        "_note": "Fully synthetic class for demo purposes. No real student data. Generated by ml/make_demo_class.py with a fixed seed.",
        "as_of": "2026-10-12",
        "teaching_weeks_completed": WEEKS,
        "students": students,
    }
    path = ROOT / "data" / "demo_class.json"
    path.write_text(json.dumps(out, indent=1))
    print(f"wrote {path} ({len(students)} students)")


if __name__ == "__main__":
    main()
