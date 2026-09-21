import json
import re
import sys
from pathlib import Path


HEADING_RE = re.compile(r"^第\s*(\d+)\s*题$")
SPACE_RE = re.compile(r"[\t \u3000]+")


def normalize_text(value):
    value = value.replace("\u00a0", " ").replace("\r", "\n")
    value = SPACE_RE.sub(" ", value)
    value = re.sub(r"\s*\n\s*", "", value)
    return value.strip()


def parse_options(value):
    text = normalize_text(value)
    if text.startswith("选项："):
        text = text[3:].strip()
    elif text.startswith("选项:"):
        text = text[3:].strip()

    text = re.sub(r"[○●]\s*(?=[A-Ha-h][.．、:：])", " ", text)
    candidates = list(re.finditer(r"(?<!\S)([A-Ha-h])(?:[.．、:：])?\s*", text))
    markers = []
    expected = ord("A")
    for match in candidates:
        if ord(match.group(1).upper()) == expected:
            markers.append(match)
            expected += 1
    if len(markers) < 2:
        return []

    options = []
    for index, marker in enumerate(markers):
        end = markers[index + 1].start() if index + 1 < len(markers) else len(text)
        option = text[marker.end():end].strip(" \t；;")
        options.append(option)
    return options


def parse_answer(value):
    value = value.split("：", 1)[-1] if "：" in value else value.split(":", 1)[-1]
    return [ord(letter) - ord("A") for letter in re.findall(r"[A-H]", value.upper())]


def collect_questions(raw_documents):
    parsed = []
    errors = []
    for document in raw_documents:
        current = None
        for block in document["blocks"]:
            if block["kind"] != "paragraph":
                continue
            text = normalize_text(block["text"])
            heading = HEADING_RE.match(text)
            if heading:
                if current:
                    parsed.append(current)
                current = {
                    "sourceFile": Path(document["source"]).name,
                    "sourceNo": int(heading.group(1)),
                    "stemParts": [],
                    "optionParts": [],
                    "answerParts": [],
                    "analysisParts": [],
                }
                continue
            if not current:
                continue
            if text.startswith(("题干：", "题干:")):
                current["stemParts"].append(text.split("：", 1)[-1] if "：" in text else text.split(":", 1)[-1])
            elif text.startswith(("选项：", "选项:")):
                current["optionParts"].append(text)
            elif text.startswith(("答案：", "答案:")):
                current["answerParts"].append(text)
            elif text.startswith("课堂讲解"):
                continue
            else:
                current["analysisParts"].append(text)
        if current:
            parsed.append(current)

    questions = []
    for new_id, item in enumerate(parsed, start=1):
        stem = normalize_text("".join(item["stemParts"]))
        option_text = " ".join(item["optionParts"])
        embedded_option = re.search(r"[○●]?\s*A[.．、:：]", stem, flags=re.IGNORECASE)
        if embedded_option:
            option_text = f"选项：{stem[embedded_option.start():]} {option_text.replace('选项：', '', 1)}"
            stem = stem[:embedded_option.start()].strip()
        options = parse_options(option_text)
        answers = parse_answer(" ".join(item["answerParts"]))
        analysis = normalize_text("".join(item["analysisParts"]))
        if not analysis:
            analysis = "原文未提供解析。"
        if len(options) == 2 and set(options) <= {"正确", "错误"}:
            question_type = "判断题"
        elif len(answers) > 1:
            question_type = "多选题"
        else:
            question_type = "单选题"
        question = {
            "id": new_id,
            "sourceNo": item["sourceNo"],
            "sourceFile": item["sourceFile"],
            "type": question_type,
            "stem": stem,
            "options": options,
            "answers": answers,
            "analysis": analysis,
            "category": "中级消防",
        }
        issue_list = []
        if not stem:
            issue_list.append("missing stem")
        if len(options) < 2:
            issue_list.append(f"only {len(options)} options")
        if not answers:
            issue_list.append("missing answer")
        if any(answer >= len(options) for answer in answers):
            issue_list.append(f"answer outside option range: {answers} vs {len(options)}")
        if issue_list:
            errors.append({"id": new_id, "sourceNo": item["sourceNo"], "issues": issue_list, "raw": item})
        questions.append(question)
    return questions, errors


def main():
    if len(sys.argv) != 4:
        raise SystemExit("usage: parse_question_bank.py RAW.json QUESTIONS.json REPORT.json")
    raw_path, output_path, report_path = map(Path, sys.argv[1:])
    raw_documents = json.loads(raw_path.read_text(encoding="utf-8"))
    questions, errors = collect_questions(raw_documents)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(questions, ensure_ascii=False, indent=2), encoding="utf-8")

    source_numbers = [question["sourceNo"] for question in questions]
    duplicates = sorted({number for number in source_numbers if source_numbers.count(number) > 1})
    gaps = []
    if source_numbers:
        for number in range(min(source_numbers), max(source_numbers) + 1):
            if number not in source_numbers:
                gaps.append(number)
    report = {
        "questionCount": len(questions),
        "sourceRange": [min(source_numbers), max(source_numbers)] if source_numbers else None,
        "singleChoice": sum(question["type"] == "单选题" for question in questions),
        "multipleChoice": sum(question["type"] == "多选题" for question in questions),
        "trueFalse": sum(question["type"] == "判断题" for question in questions),
        "duplicateSourceNumbers": duplicates,
        "missingSourceNumbers": gaps,
        "parseErrors": errors,
    }
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
