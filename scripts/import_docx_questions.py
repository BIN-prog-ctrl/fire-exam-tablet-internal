"""Import the fixed 100/40/60 exam DOCX structure into the web question bank."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from docx import Document


QUESTION_HEADING = re.compile(r"^第\s*(\d+)\s*题$")
OPTION = re.compile(r"^([A-E])[\.．、]\s*(.+)$")
ANSWER_PREFIX = "正确答案"
ANALYSIS_PREFIX = "解析"


def split_value(value: str) -> str:
    """Return text after either the Chinese or ASCII colon."""
    for separator in ("：", ":"):
        if separator in value:
            return value.split(separator, 1)[1].strip()
    return ""


def get_section(question_id: int) -> tuple[str, str]:
    if question_id <= 100:
        return "single", "single"
    if question_id <= 140:
        return "multiple", "multiple"
    return "judge", "judge"


def parse_question(question_id: int, lines: list[str]) -> dict:
    answer_line_index = next((index for index, line in enumerate(lines) if line.startswith(ANSWER_PREFIX)), None)
    analysis_line_index = next((index for index, line in enumerate(lines) if line.startswith(ANALYSIS_PREFIX)), None)
    if answer_line_index is None or analysis_line_index is None:
        raise ValueError(f"第 {question_id} 题缺少正确答案或解析")

    content = lines[:answer_line_index]
    option_start = next((index for index, line in enumerate(content) if OPTION.match(line)), None)
    if option_start is None:
        raise ValueError(f"第 {question_id} 题缺少选项")

    stem = "\n".join(content[:option_start]).strip()
    option_text = "\n".join(content[option_start:])
    option_matches = list(re.finditer(r"(?:^|[\n/])([A-E])[\.．、]\s*(.*?)(?=(?:[\n/][A-E][\.．、])|$)", option_text, re.S))
    if not option_matches:
        raise ValueError(f"第 {question_id} 题选项无法识别")
    parsed_options = [(match.group(1), f"{match.group(1)}. {match.group(2).strip(' /')}") for match in option_matches]

    answer_letters = re.findall(r"[A-E]", split_value(lines[answer_line_index]).upper())
    if not answer_letters:
        raise ValueError(f"第 {question_id} 题答案无法识别")
    option_map = dict(parsed_options)
    if any(letter not in option_map for letter in answer_letters):
        raise ValueError(f"第 {question_id} 题答案与选项不匹配")

    section_id, question_type = get_section(question_id)
    if question_type == "single" and (len(parsed_options) != 4 or len(answer_letters) != 1):
        raise ValueError(f"第 {question_id} 题不符合单选题格式")
    if question_type == "multiple" and len(answer_letters) < 2:
        raise ValueError(f"第 {question_id} 题不符合多选题格式")
    if question_type == "judge" and ([item[0] for item in parsed_options] != ["A", "B"] or len(answer_letters) != 1):
        raise ValueError(f"第 {question_id} 题不符合判断题格式")

    analysis = "\n".join(lines[analysis_line_index:]).strip()
    analysis = split_value(analysis)
    correct_options = [option_map[letter] for letter in answer_letters]
    return {
        "id": question_id,
        "type": question_type,
        "sectionId": section_id,
        "stem": stem,
        "options": [option for _, option in parsed_options],
        "correct": correct_options if question_type == "multiple" else correct_options[0],
        "analysis": analysis,
    }


def import_questions(source_path: Path, output_path: Path) -> None:
    paragraphs = [paragraph.text.strip() for paragraph in Document(source_path).paragraphs]
    headings = [(int(match.group(1)), index) for index, value in enumerate(paragraphs) if (match := QUESTION_HEADING.match(value))]
    if [number for number, _ in headings] != list(range(1, 201)):
        raise ValueError("DOCX 必须包含连续的第 1 题至第 200 题")

    questions = []
    for position, (question_id, start) in enumerate(headings):
        end = headings[position + 1][1] if position + 1 < len(headings) else len(paragraphs)
        lines = [line for line in paragraphs[start + 1:end] if line]
        questions.append(parse_question(question_id, lines))

    if len(questions) != 200:
        raise ValueError("题库数量必须为 200 道")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(questions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"已导入 {len(questions)} 道题：{output_path}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("用法：python import_docx_questions.py <源 DOCX> <输出 JSON>")
    import_questions(Path(sys.argv[1]), Path(sys.argv[2]))
