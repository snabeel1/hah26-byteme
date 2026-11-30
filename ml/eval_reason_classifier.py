"""Evaluate the reason classifier on the scripted check-in transcripts.

Always evaluates the offline keyword fallback. If GROQ_API_KEY is set, also evaluates the
Groq LLM classifier (the one the live path uses). Writes models/reason_metrics.json.
"""
from __future__ import annotations

import json
import os
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(ROOT / ".env")

from backend import llm  # noqa: E402

DATA = json.loads((ROOT / "data" / "checkin_transcripts.json").read_text())["transcripts"]


def evaluate(fn, name: str) -> dict:
    per_class: dict[str, Counter] = {c: Counter() for c in llm.CATEGORIES}
    errors = []
    correct = 0
    for t in DATA:
        pred = fn(t["text"])["reason_category"]
        per_class[t["label"]][pred] += 1
        if pred == t["label"]:
            correct += 1
        else:
            errors.append({"id": t["id"], "label": t["label"], "pred": pred})
    acc = correct / len(DATA)
    print(f"{name}: {correct}/{len(DATA)} = {acc:.1%}  errors: {errors}")
    return {
        "name": name,
        "n": len(DATA),
        "accuracy": round(acc, 4),
        "per_class_recall": {c: round(per_class[c][c] / sum(per_class[c].values()), 3)
                             for c in llm.CATEGORIES if sum(per_class[c].values())},
        "confusions": errors,
    }


def main() -> None:
    out = {"dataset": "38 scripted check-in transcripts written by the team, all 5 categories "
                       "+ mixed/tricky cases (data/checkin_transcripts.json)"}
    out["keyword_fallback"] = evaluate(llm.classify_keywords, "keyword fallback")
    if os.environ.get("GROQ_API_KEY"):
        out["llm"] = evaluate(llm.classify_llm, f"Groq ({llm.model_name()})")
    else:
        print("GROQ_API_KEY not set: skipping the LLM classifier run")
    (ROOT / "models" / "reason_metrics.json").write_text(json.dumps(out, indent=2))
    print("wrote models/reason_metrics.json")


if __name__ == "__main__":
    main()
