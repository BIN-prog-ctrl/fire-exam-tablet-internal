"""Convert a reviewed prepared-question JSON file to the tablet app schema."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path


TYPE_MAP = {
    "\u5355\u9009\u9898": "single",
    "\u591a\u9009\u9898": "multiple",
    "\u5224\u65ad\u9898": "judge",
}


def compact(value: object) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()


def normalize_stem(value: object) -> str:
    stem = compact(value)
    for source in ("( )", "(  )", "()", "\uff08\uff09", "(\u3002"):
        stem = stem.replace(source, "\uff08 \uff09")
    return stem


def convert_question(item: dict, source_name: str) -> dict:
    question_id = item.get("id")
    question_type = TYPE_MAP.get(item.get("type"))
    if not isinstance(question_id, int) or question_id <= 0:
        raise ValueError(f"{source_name}: invalid id {question_id!r}")
    if not question_type:
        raise ValueError(f"{source_name} question {question_id}: unsupported type {item.get('type')!r}")

    stem = normalize_stem(item.get("stem"))
    raw_options = item.get("options")
    raw_answers = item.get("answers")
    if not stem or not isinstance(raw_options, list) or len(raw_options) < 2:
        raise ValueError(f"{source_name} question {question_id}: missing stem or options")
    if len(raw_options) > 26:
        raise ValueError(f"{source_name} question {question_id}: too many options")

    options = [f"{chr(65 + index)}. {compact(option)}" for index, option in enumerate(raw_options)]
    if not isinstance(raw_answers, list) or not raw_answers:
        raise ValueError(f"{source_name} question {question_id}: missing answers")
    if any(not isinstance(index, int) or index < 0 or index >= len(options) for index in raw_answers):
        raise ValueError(f"{source_name} question {question_id}: answer index is out of range")

    selected = list(dict.fromkeys(options[index] for index in raw_answers))
    if question_type in {"single", "judge"} and len(selected) != 1:
        raise ValueError(f"{source_name} question {question_id}: {question_type} must have one answer")
    if question_type == "multiple" and len(selected) < 2:
        raise ValueError(f"{source_name} question {question_id}: multiple choice needs at least two answers")

    return {
        "id": question_id,
        "type": question_type,
        "sectionId": question_type,
        "stem": stem,
        "options": options,
        "correct": selected if question_type == "multiple" else selected[0],
        "analysis": compact(item.get("analysis")),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()

    raw = json.loads(args.input.read_text(encoding="utf-8-sig"))
    if not isinstance(raw, list) or not raw:
        raise ValueError("input must be a non-empty JSON array")
    converted = [convert_question(item, args.input.name) for item in raw]
    ids = [item["id"] for item in converted]
    if len(ids) != len(set(ids)):
        raise ValueError(f"{args.input.name}: duplicate question ids")

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(converted, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    counts = {kind: sum(item["type"] == kind for item in converted) for kind in ("single", "multiple", "judge")}
    print(json.dumps({"ok": True, "count": len(converted), "counts": counts}, ensure_ascii=True))


if __name__ == "__main__":
    main()
