"""Import the three reviewed Li Di DOCX question files into app JSON."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

from docx import Document


QUESTION = re.compile(r"^\s*(\d+)[\.\uFF0E\u3001]\s*(.+)$")
BARE_QUESTION = re.compile(r"^\s*(\d{1,3})(?![\d\.])\s*(.+)$")
JUDGE_HEADER = re.compile("^\u7b2c\\s*(\\d+)\\s*\u9898$")
OPTION = re.compile(r"^([A-E])[\.\uFF0E\u3001]\s*(.+)$")
OPTION_LABEL = "\u9009\u9879\uff1a"
ANSWER_PREFIXES = ("\u7b54\u6848\uff1a", "\u6b63\u786e\u7b54\u6848\uff1a")
BRACKETED_ANSWER = re.compile("^[\u3010\\[]\u6b63\u786e\u7b54\u6848[\u3011\\]]\\s*(.+)$")
ANALYSIS_PREFIX = "\u89e3\u6790\uff1a"


def compact(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def normalize_stem(value: str) -> str:
    value = compact(value)
    for source in ("( )", "(  )", "()", "\uff08\uff09", "(\u3002"):
        value = value.replace(source, "\uff08 \uff09")
    return value


def normalize_option(value: str) -> str:
    cleaned = compact(value.strip().strip("/"))
    match = OPTION.match(cleaned)
    if not match:
        raise ValueError(f"invalid option: {value!r}")
    option_text = re.sub(r"\s*[\u25CB\u25EF]\s*$", "", compact(match.group(2)))
    return f"{match.group(1)}. {option_text}"


def split_inline_options(value: str) -> list[str]:
    cleaned = compact(value.strip().strip("/"))
    matches = list(re.finditer(r"(?:^|\s)([A-E])[\.\uFF0E\u3001]\s*", cleaned))
    if not matches:
        return []
    parts = []
    for index, match in enumerate(matches):
        start = match.start(1)
        end = matches[index + 1].start(1) if index + 1 < len(matches) else len(cleaned)
        parts.append(cleaned[start:end].strip())
    return parts


def answer_letters(raw: str) -> list[str]:
    contiguous = re.sub(r"\s+", "", raw.upper())
    if re.fullmatch(r"[A-E]{1,5}", contiguous):
        return list(dict.fromkeys(contiguous))
    chunks = re.split(r"[\uff1b;,\uff0c]", raw.upper())
    letters = []
    for chunk in chunks:
        match = re.match(r"\s*([A-E])(?:[\.\uFF0E\u3001]|\s|$)", chunk)
        if match and match.group(1) not in letters:
            letters.append(match.group(1))
    if not letters:
        match = re.match(r"\s*([A-E])", raw.upper())
        if match:
            letters.append(match.group(1))
    return letters


def resolve_correct(raw: str, options: list[str], multiple: bool):
    letters = answer_letters(raw)
    option_map = {option[0]: option for option in options}
    if not letters:
        normalized_answer = compact(raw)
        matching = [option for option in options if compact(option[3:]) == normalized_answer]
        if len(matching) == 1:
            return [matching[0]] if multiple else matching[0]
        raise ValueError(f"answer has no option letter: {raw!r}")
    missing = [letter for letter in letters if letter not in option_map]
    if missing:
        raise ValueError(f"answer option is missing: {missing}")
    selected = [option_map[letter] for letter in letters]
    return selected if multiple else selected[0]


def finish_question(block: dict | None, kind: str, id_offset: int, output: list[dict], errors: list[str]) -> None:
    if not block:
        return
    source_id = block["source_id"]
    label = f"{kind} source question {source_id}"
    for field in ("stem", "options", "answer"):
        if not block.get(field):
            errors.append(f"{label}: missing {field}")
            return
    try:
        options = [normalize_option(option) for option in block["options"]]
        correct = resolve_correct(block["answer"], options, kind == "multiple")
    except ValueError as error:
        errors.append(f"{label}: {error}")
        return
    output.append({
        "id": source_id + id_offset,
        "type": kind,
        "sectionId": kind,
        "stem": normalize_stem(block["stem"]),
        "options": options,
        "correct": correct,
        "analysis": compact(block.get("analysis", "")),
    })


def parse_choice_file(path: Path, kind: str, id_offset: int) -> list[dict]:
    output: list[dict] = []
    errors: list[str] = []
    block: dict | None = None
    for paragraph in Document(path).paragraphs:
        for raw_line in paragraph.text.splitlines():
            line = raw_line.strip()
            if not line:
                continue
            question = QUESTION.match(line) or BARE_QUESTION.match(line)
            candidate_id = int(question.group(1)) if question else None
            is_next_question = (
                candidate_id == 1 and block is None
                or block is not None and candidate_id == block["source_id"] + 1
                or kind == "single" and block is not None and candidate_id == block["source_id"] == 98 and block.get("answer")
            )
            if question and is_next_question:
                finish_question(block, kind, id_offset, output, errors)
                block = {"source_id": int(question.group(1)), "stem": question.group(2), "options": []}
                continue
            if not block:
                continue
            if line.startswith(OPTION_LABEL):
                line = line.removeprefix(OPTION_LABEL).strip()
                if not line:
                    continue
            answer_prefix = next((prefix for prefix in ANSWER_PREFIXES if line.startswith(prefix)), None)
            bracketed_answer = BRACKETED_ANSWER.match(line)
            if answer_prefix:
                block["answer"] = line.removeprefix(answer_prefix).strip()
                continue
            if bracketed_answer:
                block["answer"] = bracketed_answer.group(1).strip()
                continue
            if line.startswith(ANALYSIS_PREFIX):
                block["analysis"] = line.removeprefix(ANALYSIS_PREFIX).strip()
                continue
            # After the answer begins, every remaining non-heading line belongs
            # to the explanation. This prevents explanation bullets such as
            # "A. ... B. ..." from being imported as extra answer options.
            if block.get("answer"):
                if block.get("analysis"):
                    block["analysis"] += " " + line
                else:
                    block["analysis"] = line
                continue
            inline_options = split_inline_options(line)
            if inline_options:
                block["options"].extend(inline_options)
                continue
            if block.get("analysis"):
                block["analysis"] += " " + line
            elif block["options"]:
                block["options"][-1] += " " + line
            else:
                block["stem"] += " " + line
    finish_question(block, kind, id_offset, output, errors)
    if errors:
        raise ValueError(json.dumps({"file": path.name, "errors": errors}, ensure_ascii=True))
    by_id = {question["id"]: question for question in output}
    return [by_id[question_id] for question_id in sorted(by_id)]


def parse_judge_file(path: Path) -> list[dict]:
    output: list[dict] = []
    errors: list[str] = []
    block: dict | None = None
    for paragraph in Document(path).paragraphs:
        line = paragraph.text.strip()
        if not line:
            continue
        header = JUDGE_HEADER.match(line)
        if header:
            finish_question(block, "judge", 0, output, errors)
            block = {"source_id": int(header.group(1)), "options": []}
            continue
        if not block:
            continue
        if OPTION.match(line.strip().strip("/")):
            block["options"].append(line)
            continue
        answer_prefix = next((prefix for prefix in ANSWER_PREFIXES if line.startswith(prefix)), None)
        if answer_prefix:
            block["answer"] = line.removeprefix(answer_prefix).strip()
            continue
        if line.startswith(ANALYSIS_PREFIX):
            block["analysis"] = line.removeprefix(ANALYSIS_PREFIX).strip()
            continue
        if block.get("analysis"):
            block["analysis"] += " " + line
        elif not block.get("stem"):
            block["stem"] = line
        elif block.get("answer"):
            block["answer"] += " " + line
        elif block["options"]:
            block["options"][-1] += " " + line
        else:
            block["stem"] += " " + line
    finish_question(block, "judge", 0, output, errors)
    if errors:
        raise ValueError(json.dumps({"file": path.name, "errors": errors}, ensure_ascii=True))
    return output


def require_one(paths: list[Path], marker: str) -> Path:
    matches = [path for path in paths if marker in path.name]
    if len(matches) != 1:
        raise ValueError(f"expected one source file for {marker!r}, found {len(matches)}")
    return matches[0]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--desktop", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()

    source_dir = Path(args.desktop) / "\u674e\u8fea"
    files = sorted(source_dir.glob("*.docx"))
    single_file = require_one(files, "\u5355\u9009")
    multiple_file = require_one(files, "\u591a\u9009")
    judge_file = require_one(files, "\u5224\u65ad")

    questions = (
        parse_choice_file(single_file, "single", 0)
        + parse_choice_file(multiple_file, "multiple", 100)
        + parse_judge_file(judge_file)
    )
    expected = {"single": list(range(1, 101)), "multiple": list(range(101, 141)), "judge": list(range(141, 201))}
    problems = []
    for kind, expected_ids in expected.items():
        actual_ids = [question["id"] for question in questions if question["type"] == kind]
        if actual_ids != expected_ids:
            problems.append({"type": kind, "expected": expected_ids, "actual": actual_ids})
    if problems:
        raise SystemExit(json.dumps({"ok": False, "problems": problems}, ensure_ascii=True))

    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(questions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "ok": True,
        "source_files": [single_file.name, multiple_file.name, judge_file.name],
        "count": len(questions),
        "counts": {kind: sum(question["type"] == kind for question in questions) for kind in expected},
    }, ensure_ascii=True))


if __name__ == "__main__":
    main()
