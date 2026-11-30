"""Generate the synthetic demo class: 60 students taking CS F342, CS F351, CS F372, MGTS F211.

No real student data is used anywhere. Students are sampled from latent traits (ability,
engagement, trend, submission discipline) with a fixed seed, so the class is reproducible.
The backend computes class-relative percentiles from these raw values and scores every
student with the OULAD-trained model: the same features, computed the same way.

Demo "today" is 2026-11-02, the Monday after the 19-23 Oct midsem week. Midsems are graded,
so each student has per-topic midsem marks (which is where their weak topics come from),
plus the quizzes/labs before the midsem, nine teaching weeks of attendance and LMS activity,
and tutorial submissions. Topics taught after the midsem have no proficiency yet.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SEED = 11
N = 60
WEEKS = 9  # teaching weeks with classes by 2026-11-02 (25 Aug start; midsem week excluded)
N_SUB = 8  # tutorial / lab submissions due so far

COURSES = ["CS F342", "CS F351", "CS F372", "MGTS F211"]

# Graded components by 2026-11-02 (evaluation_schedule_2026-27.json). Midsem marked kind="midsem".
DONE = {
    "CS F342": [{"name": "Lab Evaluation I", "weight_pct": 10, "out_of": 20, "kind": "other"},
                {"name": "Midsem", "weight_pct": 25, "out_of": 50, "kind": "midsem"}],
    "CS F351": [{"name": "Quiz 1", "weight_pct": 15, "out_of": 30, "kind": "other"},
                {"name": "Midsem", "weight_pct": 30, "out_of": 60, "kind": "midsem"}],
    "CS F372": [{"name": "Quiz I", "weight_pct": 15, "out_of": 30, "kind": "other"},
                {"name": "Midsem", "weight_pct": 25, "out_of": 60, "kind": "midsem"}],
    "MGTS F211": [{"name": "Quiz 1", "weight_pct": 10, "out_of": 20, "kind": "other"},
                  {"name": "Midsem", "weight_pct": 30, "out_of": 60, "kind": "midsem"}],
}

# Topic -> share of the 2026-27 midsem (from the handout CLO weights), or how it is assessed so far.
# Topic names match past_papers_tagged.json so Marks at Stake can join on them.
TOPICS = {
    "CS F342": [("Performance & Amdahl's law", 25), ("MIPS ISA (programming, encoding, addressing)", 20),
                ("Fixed-point arithmetic (Booth)", 15), ("Floating point", 15),
                ("Single-cycle datapath & control", 25),
                ("Pipelining design & timing", "tutorial"), ("Pipeline data hazards & forwarding", "tutorial"),
                ("Branch prediction / control hazards", None), ("Cache mapping & simulation", None),
                ("Cache performance & optimisation", None)],
    "CS F351": [("Languages & strings basics", 15), ("Finite automata (DFA/NFA, conversion, minimisation)", 40),
                ("Regular expressions", 15), ("Regular language closure & regularity", 10),
                ("Context-free grammars", 20), ("Pushdown automata", "tutorial"),
                ("CFL closure & classification", None), ("Turing machines", None),
                ("Decidability & recursive languages", None)],
    "CS F372": [("OS basics & structure", 10), ("Processes & system calls", 20), ("CPU scheduling", 45),
                ("Synchronisation", 25), ("Deadlocks", "tutorial"), ("Memory management & paging", None),
                ("Virtual memory & page replacement", None), ("Disk scheduling & storage", None)],
    "MGTS F211": [("Approaches to management", 20), ("Planning", 30), ("Organising", 30),
                  ("Staffing / HR", 20), ("Directing", "tutorial"), ("Controlling", None)],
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
    students = []
    for i in range(N):
        ability = rng.beta(6, 2.2)
        engagement = clamp(0.35 * ability + 0.65 * rng.beta(5, 2))
        trend = rng.normal(1.02, 0.15)        # <1 = fading in the second half of the term
        discipline = clamp(0.5 * engagement + 0.5 * rng.beta(6, 2))
        if i == 0:   # "Aisha": capable, overloaded around midsems, fading, weak on pipelining
            ability, engagement, trend, discipline = 0.6, 0.6, 0.74, 0.62
        elif i == 1:  # quietly disengaged everywhere
            ability, engagement, trend, discipline = 0.32, 0.25, 0.8, 0.35
        elif i == 2:  # strong student with one bad midsem
            ability, engagement, trend, discipline = 0.82, 0.8, 1.0, 0.9

        courses = {}
        for course in COURSES:
            c_eng = clamp(engagement + rng.normal(0, 0.07))
            c_trend = clamp(trend + rng.normal(0, 0.07), 0.3, 1.5)
            att = []
            for w in range(1, WEEKS + 1):
                base = c_eng + 0.18
                if w >= 5:
                    base *= c_trend ** ((w - 4) / 4)
                att.append(round(clamp(base + rng.normal(0, 0.06)), 2))
            half = WEEKS // 2
            trend_ratio = float((np.mean(att[half:]) + 0.02) / (np.mean(att[:half]) + 0.02))
            lms = [max(0, int(rng.normal(30 * clamp(c_eng * (c_trend if w >= 5 else 1.0)), 6)))
                   for w in range(1, WEEKS + 1)]

            # topic proficiency: midsem topics + tutorial-assessed topics; untaught topics = None
            topics, by_topic = [], []
            mid_spec = next(c for c in DONE[course] if c["kind"] == "midsem")
            for topic, share in TOPICS[course]:
                if share is None:
                    topics.append({"topic": topic, "proficiency": None, "assessed_in": None})
                    continue
                prof = clamp(0.22 + 0.62 * ability + rng.normal(0, 0.15), 0.05, 0.98)
                if i == 0 and course == "CS F342":
                    prof = {"Performance & Amdahl's law": 0.56, "MIPS ISA (programming, encoding, addressing)": 0.58,
                            "Fixed-point arithmetic (Booth)": 0.5, "Floating point": 0.62,
                            "Single-cycle datapath & control": 0.3, "Pipelining design & timing": 0.35,
                            "Pipeline data hazards & forwarding": 0.22}.get(topic, prof)
                if i == 2 and course == "CS F351" and share != "tutorial":
                    prof = clamp(prof - 0.35, 0.1)
                assessed = "midsem" if isinstance(share, int) else "tutorials"
                topics.append({"topic": topic, "proficiency": round(prof, 2), "assessed_in": assessed})
                if isinstance(share, int):
                    out = share / 100 * mid_spec["out_of"]
                    by_topic.append({"topic": topic, "out_of": round(out, 1), "marks": round(prof * out, 1)})

            graded = []
            for comp in DONE[course]:
                if comp["kind"] == "midsem":
                    score = round(sum(t["marks"] for t in by_topic), 1)
                else:
                    frac = clamp(0.55 * ability + 0.25 * c_eng + 0.2 * rng.beta(4, 2.5), 0.08, 0.98)
                    score = round(frac * comp["out_of"], 1)
                graded.append({**comp, "score": score, "pct": round(100 * score / comp["out_of"], 1)})
            mid = next(g for g in graded if g["kind"] == "midsem")
            others = [g["pct"] for g in graded if g["kind"] == "other"]

            p_on_time = clamp(discipline * min(c_trend, 1.05))
            on_time = int(rng.binomial(N_SUB, p_on_time))
            missed = int(rng.binomial(N_SUB - on_time, 0.45)) if on_time < N_SUB else 0
            if i == 0 and course == "CS F342":
                on_time, missed = 5, 2

            courses[course] = {
                "attendance_weekly": att,
                "attendance_frac": round(float(np.mean(att)), 3),
                "trend_ratio": round(trend_ratio, 3),
                "lms_weekly": lms,
                "lms_total": int(sum(lms)),
                "graded": graded,
                "midsem_by_topic": by_topic,
                "mid_score": mid["pct"],
                "other_score": round(float(np.mean(others)), 1),
                "on_time": on_time, "missed": missed, "n_submissions_due": N_SUB,
                "on_time_frac": round(on_time / N_SUB, 3),
                "missed_frac": round(missed / N_SUB, 3),
                "topics": topics,
            }
        students.append({"id": f"s{i+1:02d}", "name": NAMES[i], "opted_in": True, "courses": courses})

    out = {
        "_note": "Fully synthetic class for demo purposes. No real student data. Generated by ml/make_demo_class.py with a fixed seed.",
        "as_of": "2026-11-02",
        "teaching_weeks_completed": WEEKS,
        "students": students,
    }
    path = ROOT / "data" / "demo_class.json"
    path.write_text(json.dumps(out, indent=1), encoding="utf-8")
    print(f"wrote {path} ({len(students)} students)")


if __name__ == "__main__":
    main()
