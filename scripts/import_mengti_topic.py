"""Convert the Mengti topic DOCX into the tablet-library import JSON schema."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

from docx import Document


OPTION_START = re.compile(r"^([A-D])[\.\u3001]\s*(.*)$")
INLINE_OPTIONS = re.compile(r"([A-D])[\.\u3001]\s*")
ANSWER_LINE = re.compile(r"^\u7b54\u6848\uff1a\s*([A-D])\b")
ANALYSIS_PREFIX = "\u89e3\u6790\uff1a"


def compact(value: str) -> str:
    return re.sub(r"\s+", " ", value.replace("\u00a0", " ")).strip()


def normalized_stem(value: str) -> str:
    result = compact(value)
    for source in ("()", "( )", "\uff08\uff09", "\uff08 \uff09"):
        result = result.replace(source, "\uff08 \uff09")
    return result


def split_options(value: str) -> list[tuple[str, str]]:
    matches = list(INLINE_OPTIONS.finditer(value))
    if not matches:
        return []
    parts: list[tuple[str, str]] = []
    for index, match in enumerate(matches):
        end = matches[index + 1].start() if index + 1 < len(matches) else len(value)
        parts.append((match.group(1), compact(value[match.end():end])))
    return parts


def flatten_document(path: Path) -> list[str]:
    lines: list[str] = []
    for paragraph in Document(path).paragraphs:
        for raw_line in paragraph.text.splitlines():
            line = compact(raw_line)
            if line:
                lines.append(line)
    return lines


def starts_question(lines: list[str], index: int) -> bool:
    current = lines[index]
    if ANSWER_LINE.match(current) or OPTION_START.match(current) or current.startswith(ANALYSIS_PREFIX):
        return False
    if len(split_options(current)) >= 2:
        return True
    return index + 1 < len(lines) and OPTION_START.match(lines[index + 1]) is not None


def parse(path: Path) -> list[dict]:
    lines = flatten_document(path)
    start_indices = [index for index in range(len(lines)) if starts_question(lines, index)]
    questions: list[dict] = []

    for source_no, start in enumerate(start_indices, start=1):
        end = start_indices[source_no] if source_no < len(start_indices) else len(lines)
        block = lines[start:end]
        answer_position = next((index for index, line in enumerate(block) if ANSWER_LINE.match(line)), None)
        if answer_position is None:
            raise ValueError(f"question {source_no}: answer line not found")

        question_lines: list[str] = []
        options: dict[str, str] = {}
        for line in block[:answer_position]:
            inline = split_options(line)
            if inline:
                for letter, text in inline:
                    if text:
                        options[letter] = text
            elif options:
                last_letter = sorted(options)[-1]
                options[last_letter] = compact(f"{options[last_letter]} {line}")
            else:
                question_lines.append(line)

        expected_letters = [chr(code) for code in range(ord("A"), ord("A") + len(options))]
        if list(options) != expected_letters:
            raise ValueError(f"question {source_no}: invalid option sequence {list(options)}")

        answer_match = ANSWER_LINE.match(block[answer_position])
        assert answer_match is not None
        answer_letter = answer_match.group(1)
        if answer_letter not in options:
            raise ValueError(f"question {source_no}: answer {answer_letter} not found in options")

        analysis_lines = block[answer_position + 1:]
        if analysis_lines:
            analysis_lines[0] = re.sub(r"^\u89e3\u6790[\uff1a:]\s*", "", analysis_lines[0])
        question_type = "\u5224\u65ad\u9898" if len(options) == 2 else "\u5355\u9009\u9898"
        questions.append({
            "id": 349 + source_no,
            "sourceNo": source_no,
            "sourceSection": "\u8499\u9898\u6280\u5de7\u4e13\u9898\u7b2c1\u201414\u9898",
            "sourceFile": path.name,
            "type": question_type,
            "stem": normalized_stem(" ".join(question_lines)),
            "options": [options[letter] for letter in expected_letters],
            "answers": [ord(answer_letter) - ord("A")],
            "analysis": compact(" ".join(analysis_lines)),
            "category": "\u4e2d\u7ea7\u6d88\u9632\u00b7\u8499\u9898\u6280\u5de7\u4e13\u9898",
        })
    return questions


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()

    questions = parse(args.input)
    if len(questions) != 14:
        raise ValueError(f"expected 14 questions, extracted {len(questions)}")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(questions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    counts = {kind: sum(question["type"] == kind for question in questions) for kind in ("\u5355\u9009\u9898", "\u5224\u65ad\u9898")}
    print(json.dumps({"ok": True, "count": len(questions), "counts": counts}, ensure_ascii=True))


if __name__ == "__main__":
    main()
