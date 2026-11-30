"""AI question tagger: predict the CLO for each ToC 2025-26 midsem question, scored against
the official CLO tags from the marking scheme (the ground truth in past_papers_tagged.json).

Needs ANTHROPIC_API_KEY. Writes models/tagger_metrics.json.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(ROOT / ".env")

import anthropic  # noqa: E402

MODEL = "claude-haiku-5-5"

PAPERS = json.loads((ROOT / "data" / "past_papers_tagged.json").read_text())["papers"]
SCHEDULE = json.loads((ROOT / "data" / "evaluation_schedule_2026-27.json").read_text())


def main() -> None:
    paper = next(p for p in PAPERS if p["course"] == "CS F351" and p["component"] == "Midsem"
                 and p["year"] == "2025-26")
    questions = [q for q in paper["questions"] if q.get("official_clo")]
    clos = next(c for c in SCHEDULE["courses"] if c["code"] == "CS F351")["clos"]
    clo_text = "\n".join(f"{k}: {v}" for k, v in clos.items())

    client = anthropic.Anthropic()
    listing = "\n".join(f"{q['id']}: ({q['marks']} marks, topic: {q['topic']}) {q['summary']}"
                        for q in questions)
    msg = client.messages.create(
        model=MODEL, max_tokens=800,
        system=("You map exam questions to Course Learning Outcomes (CLOs) for a Theory of "
                "Computation course. The CLOs are:\n" + clo_text +
                "\nReply with JSON only: an object mapping each question id to its single most "
                "fitting CLO id (e.g. {\"S1-1\": \"CLO1\"})."),
        messages=[{"role": "user", "content": listing}],
    )
    raw = msg.content[0].text
    preds = json.loads(re.search(r"\{.*\}", raw, re.S).group(0))

    rows, correct, marks_correct, total_marks = [], 0, 0, 0
    for q in questions:
        pred = preds.get(q["id"])
        ok = pred == q["official_clo"]
        correct += ok
        marks_correct += q["marks"] * ok
        total_marks += q["marks"]
        rows.append({"id": q["id"], "marks": q["marks"], "official": q["official_clo"],
                     "predicted": pred, "correct": ok})
        print(f"{q['id']:>5} official={q['official_clo']} pred={pred} {'OK' if ok else 'X'}")

    out = {
        "model": MODEL,
        "paper": "CS F351 (ToC) 2025-26 midsem, official CLO tags from the marking scheme",
        "n_questions": len(questions),
        "agreement": round(correct / len(questions), 4),
        "marks_weighted_agreement": round(marks_correct / total_marks, 4),
        "rows": rows,
    }
    (ROOT / "models" / "tagger_metrics.json").write_text(json.dumps(out, indent=2))
    print(f"agreement {correct}/{len(questions)} = {correct/len(questions):.1%}; "
          f"marks-weighted {marks_correct}/{total_marks} = {marks_correct/total_marks:.1%}")


if __name__ == "__main__":
    main()
