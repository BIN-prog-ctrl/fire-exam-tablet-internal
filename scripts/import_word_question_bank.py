"""Convert the standard Word question-bank layout into app JSON."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

from docx import Document


TYPE_MAP = {
    "\u5355\u9009": "single",
    "\u591a\u9009": "multiple",
    "\u5224\u65ad": "judge",
}
HEADER = re.compile(
    "^\u7b2c\\s*(\\d+)\\s*\u9898[\u3010\\[]\\s*("
    + "|".join(TYPE_MAP)
    + ")\\s*[\u3011\\]]"
)
OPTION = re.compile(r"^([A-E])[\.\uFF0E\u3001]\s*(.+)$")
STEM_PREFIX = "\u9898\u5e72\uff1a"
ANSWER_PREFIX = "\u6b63\u786e\u7b54\u6848\uff1a"
ANALYSIS_PREFIX = "\u89e3\u6790\uff1a"


def canonical_option(value: str) -> str:
    match = OPTION.match(value.strip())
    if not match:
        return value.strip()
    return f"{match.group(1)}. {match.group(2).strip()}"


def option_for_letter(letter: str, options: list[str]) -> str | None:
    return next((item for item in options if item.startswith(f"{letter}. ")), None)


def answer_from_raw(raw: str, question_type: str, options: list[str]):
    normalized_options = [canonical_option(option) for option in options]
    upper = raw.upper().strip()
    if question_type == "multiple":
        letters = re.findall(r"([A-E])(?:[\.\uFF0E\u3001])", upper)
        if not letters:
            letters = re.findall(r"[A-E]", upper)
        if not letters:
            raise ValueError("multiple answer has no option letters")
        selected = []
        for letter in dict.fromkeys(letters):
            option = option_for_letter(letter, normalized_options)
            if not option:
                raise ValueError(f"multiple answer option {letter} is missing")
            selected.append(option)
        return selected

    exact = canonical_option(raw)
    if exact in normalized_options:
        return exact
    if question_type == "judge":
        if raw.strip() in {"\u6b63\u786e", "\u5bf9"}:
            return option_for_letter("A", normalized_options)
        if raw.strip() in {"\u9519\u8bef", "\u9519"}:
            return option_for_letter("B", normalized_options)
    letter_match = re.search(r"([A-E])(?:[\.\uFF0E\u3001])?", upper)
    if letter_match:
        option = option_for_letter(letter_match.group(1), normalized_options)
        if option:
            return option
    raise ValueError("answer does not match any option")


def finalize(block: dict | None, questions: list[dict], problems: list[str]) -> None:
    if not block:
        return
    label = f"source question {block['source_id']}"
    if not block.get("stem"):
        problems.append(f"{label}: missing stem")
        return
    if not block.get("options"):
        problems.append(f"{label}: missing options")
        return
    if not block.get("answer"):
        problems.append(f"{label}: missing answer")
        return
    try:
        correct = answer_from_raw(block["answer"], block["type"], block["options"])
    except ValueError as error:
        problems.append(f"{label}: {error}")
        return
    questions.append({
        "id": block["source_id"],
        "type": block["type"],
        "sectionId": block["type"],
        "stem": block["stem"],
        "options": [canonical_option(option) for option in block["options"]],
        "correct": correct,
        "analysis": block.get("analysis", ""),
    })


def parse_document(path: Path) -> list[dict]:
    doc = Document(path)
    questions: list[dict] = []
    problems: list[str] = []
    block: dict | None = None
    for paragraph in doc.paragraphs:
        line = paragraph.text.strip()
        if not line:
            continue
        header = HEADER.match(line)
        if header:
            finalize(block, questions, problems)
            block = {"source_id": int(header.group(1)), "type": TYPE_MAP[header.group(2)], "options": []}
            continue
        if not block:
            continue
        if line.startswith(STEM_PREFIX):
            block["stem"] = line.removeprefix(STEM_PREFIX).strip()
        elif OPTION.match(line):
            block["options"].append(line)
        elif line.startswith(ANSWER_PREFIX):
            block["answer"] = line.removeprefix(ANSWER_PREFIX).strip()
        elif line.startswith(ANALYSIS_PREFIX):
            block["analysis"] = line.removeprefix(ANALYSIS_PREFIX).strip()
        elif block.get("analysis"):
            block["analysis"] += line
        elif block.get("stem") and not block["options"]:
            block["stem"] += line

    finalize(block, questions, problems)
    ids = [question["id"] for question in questions]
    if len(ids) != len(set(ids)):
        problems.append("duplicate source question id")
    if problems:
        raise ValueError(json.dumps({"ok": False, "problems": problems}, ensure_ascii=True))
    return questions


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", required=True)
    parser.add_argument("--glob", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    matches = sorted(Path(args.source_dir).glob(args.glob))
    if len(matches) != 1:
        raise SystemExit(f"expected one source document, found {len(matches)}")
    try:
        questions = parse_document(matches[0])
    except ValueError as error:
        raise SystemExit(str(error)) from error

    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(questions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    counts = {kind: sum(question["type"] == kind for question in questions) for kind in ("single", "multiple", "judge")}
    print(json.dumps({"ok": True, "source": matches[0].name, "count": len(questions), "counts": counts}, ensure_ascii=True))


if __name__ == "__main__":
    main()
