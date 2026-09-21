"""Convert the reviewed Koujue CSV draft into the tablet import JSON format."""

from __future__ import annotations

import argparse
import csv
import json
import re
from pathlib import Path


TYPE_NAMES = {
    "\u5355\u9009\u9898": "\u5355\u9009\u9898",
    "\u591a\u9009\u9898": "\u591a\u9009\u9898",
    "\u5224\u65ad\u9898": "\u5224\u65ad\u9898",
}


def compact(value: object) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()


def normalize_stem(value: object) -> str:
    stem = compact(value)
    for source in ("( )", "(  )", "()", "\uff08\uff09", "(\u3002"):
        stem = stem.replace(source, "\uff08 \uff09")
    return stem


def answer_indexes(value: object, option_count: int) -> list[int]:
    letters = re.findall(r"[A-E]", compact(value).upper())
    result = list(dict.fromkeys(ord(letter) - 65 for letter in letters))
    if not result or any(index >= option_count for index in result):
        raise ValueError(f"invalid answer {value!r}")
    return result


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--start-id", type=int, default=364)
    args = parser.parse_args()

    rows = list(csv.DictReader(args.input.read_text(encoding="utf-8-sig").splitlines()))
    if not rows:
        raise ValueError("CSV contains no questions")

    prepared: list[dict] = []
    source_nos: set[int] = set()
    for position, row in enumerate(rows):
        source_no = int(compact(row.get("\u9898\u53f7")))
        if source_no in source_nos:
            raise ValueError(f"duplicate source question number: {source_no}")
        source_nos.add(source_no)

        question_type = compact(row.get("\u9898\u578b"))
        if question_type not in TYPE_NAMES:
            raise ValueError(f"question {source_no}: unsupported type {question_type!r}")

        options = [compact(row.get(letter)) for letter in "ABCDE"]
        options = [option for option in options if option]
        if len(options) < 2:
            raise ValueError(f"question {source_no}: fewer than two options")
        answers = answer_indexes(row.get("\u6b63\u786e\u7b54\u6848"), len(options))
        if question_type == "\u5355\u9009\u9898" and len(answers) != 1:
            raise ValueError(f"question {source_no}: single choice needs one answer")
        if question_type == "\u591a\u9009\u9898" and len(answers) < 2:
            raise ValueError(f"question {source_no}: multiple choice needs two or more answers")
        if question_type == "\u5224\u65ad\u9898" and len(answers) != 1:
            raise ValueError(f"question {source_no}: judgment needs one answer")

        stem = normalize_stem(row.get("\u9898\u5e72"))
        if not stem:
            raise ValueError(f"question {source_no}: empty stem")

        prepared.append(
            {
                "id": args.start_id + position,
                "sourceNo": source_no,
                "sourceSection": "\u53e3\u8bc0\u7b54\u6848\u51fa\u98989.2 \u7b2c1\u201449\u9898",
                "sourceFile": compact(row.get("\u6765\u6e90\u6587\u4ef6")),
                "type": TYPE_NAMES[question_type],
                "stem": stem,
                "options": options,
                "answers": answers,
                "analysis": "",
                "category": "\u4e2d\u7ea7\u6d88\u9632\u00b7\u53e3\u8bc0\u7b54\u6848\u4e13\u9898",
            }
        )

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(prepared, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    counts = {kind: sum(item["type"] == kind for item in prepared) for kind in TYPE_NAMES}
    print(json.dumps({"ok": True, "count": len(prepared), "counts": counts}, ensure_ascii=False))


if __name__ == "__main__":
    main()
