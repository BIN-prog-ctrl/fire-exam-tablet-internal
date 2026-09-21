"""Build Yang Yang's independent 100/40/60 question bank from the supplied DOCX files."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from docx import Document


OPTION_PATTERN = re.compile(r"^([A-E])[.\uFF0E\u3001]\s*(.+)$")
SIMPLE_HEADING_PATTERN = re.compile(r"^(\d+)[.\uFF0E\u3001]\s*(.+)$")
JUDGE_HEADING_PATTERN = re.compile(r"^\u7B2C\s*(\d+)\s*\u9898$")
ANSWER_PATTERN = re.compile(r"^(?:\u7B54\u6848|\u6B63\u786E\u7B54\u6848)\s*[:\uFF1A]")
ANALYSIS_PATTERN = re.compile(r"^\u89E3\u6790\s*[:\uFF1A]")


def compact_lines(path: Path) -> list[str]:
    return [paragraph.text.strip() for paragraph in Document(path).paragraphs if paragraph.text.strip()]


def text_after_colon(value: str) -> str:
    return re.split(r"[:\uFF1A]", value, maxsplit=1)[1].strip()


def split_blocks(lines: list[str], heading_pattern: re.Pattern[str]) -> list[tuple[int, list[str]]]:
    headings = [(int(match.group(1)), index) for index, line in enumerate(lines) if (match := heading_pattern.match(line))]
    if not headings:
        raise ValueError("No question headings found")

    blocks = []
    for position, (question_id, start) in enumerate(headings):
        end = headings[position + 1][1] if position + 1 < len(headings) else len(lines)
        blocks.append((question_id, lines[start:end]))
    return blocks


def option_letters(answer_text: str) -> list[str]:
    letters = re.findall(r"(?:^|[;\uFF1B\s])([A-E])(?=[.\uFF0E\u3001\s]|$)", answer_text.upper())
    return list(dict.fromkeys(letters))


def parse_options(lines: list[str]) -> list[tuple[str, str]]:
    options = []
    for line in lines:
        normalized = re.sub(r"([A-E])(?=[\u6B63\u786E\u9519\u8BEF])", r"\1. ", line)
        normalized = normalized.strip().strip("/")
        matches = re.findall(r"(?:^|\s)([A-E])[.\uFF0E\u3001]\s*(.*?)(?=(?:\s+[A-E][.\uFF0E\u3001])|$)", normalized)
        options.extend((letter, f"{letter}. {value.strip()}") for letter, value in matches if value.strip())
    return options


def parse_block(question_id: int, block: list[str], question_type: str, section_id: str) -> dict:
    answer_index = next((index for index, line in enumerate(block) if ANSWER_PATTERN.match(line)), None)
    analysis_index = next((index for index, line in enumerate(block) if ANALYSIS_PATTERN.match(line)), None)
    if answer_index is None or analysis_index is None or answer_index >= analysis_index:
        raise ValueError(f"Question {question_id}: missing answer or analysis")

    heading_match = SIMPLE_HEADING_PATTERN.match(block[0])
    body = ([heading_match.group(2)] if heading_match else []) + block[1:answer_index]
    first_option = next((index for index, line in enumerate(body) if OPTION_PATTERN.match(line)), None)
    if first_option is None:
        raise ValueError(f"Question {question_id}: no options")

    stem_lines = [line for line in body[:first_option] if not re.match(r"^\u9009\u9879\s*[:\uFF1A]?$", line)]
    stem = "\n".join(stem_lines).strip()
    options = parse_options(body[first_option:])

    answer_letters = option_letters(text_after_colon(block[answer_index]))
    option_map = dict(options)
    if not stem or not answer_letters or any(letter not in option_map for letter in answer_letters):
        raise ValueError(f"Question {question_id}: invalid stem, answer, or option mapping")
    if question_type == "single" and (len(options) < 2 or len(answer_letters) != 1):
        raise ValueError(f"Question {question_id}: invalid single-choice shape")
    if question_type == "multiple" and len(answer_letters) < 2:
        raise ValueError(f"Question {question_id}: invalid multiple-choice answer")
    if question_type == "judge" and ([letter for letter, _ in options] != ["A", "B"] or len(answer_letters) != 1):
        raise ValueError(f"Question {question_id}: invalid judge shape")

    analysis = "\n".join(block[analysis_index:])
    analysis = text_after_colon(analysis)
    correct_options = [option_map[letter] for letter in answer_letters]
    return {
        "id": question_id,
        "type": question_type,
        "sectionId": section_id,
        "stem": stem,
        "options": [option for _, option in options],
        "correct": correct_options if question_type == "multiple" else correct_options[0],
        "analysis": analysis,
    }


def parse_source(path: Path, question_type: str, section_id: str, heading_pattern: re.Pattern[str]) -> list[dict]:
    return [parse_block(question_id, block, question_type, section_id) for question_id, block in split_blocks(compact_lines(path), heading_pattern)]


def main(single_path: Path, multiple_path: Path, judge_path: Path, output_path: Path) -> None:
    single = parse_source(single_path, "single", "single", SIMPLE_HEADING_PATTERN)
    multiple = parse_source(multiple_path, "multiple", "multiple", SIMPLE_HEADING_PATTERN)
    judge = parse_source(judge_path, "judge", "judge", JUDGE_HEADING_PATTERN)

    if (len(single), len(multiple), len(judge)) != (100, 40, 60):
        raise ValueError(f"Expected 100/40/60, received {len(single)}/{len(multiple)}/{len(judge)}")

    questions = []
    for new_id, question in enumerate(single + multiple + judge, start=1):
        questions.append({**question, "id": new_id})
    output_path.write_text(json.dumps(questions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {len(questions)} questions into {output_path}")


if __name__ == "__main__":
    if len(sys.argv) != 5:
        raise SystemExit("Usage: import_yangyang_questions.py <single.docx> <multiple.docx> <judge.docx> <output.json>")
    main(*(Path(value) for value in sys.argv[1:]))
