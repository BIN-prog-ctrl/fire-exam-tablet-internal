import json
import sys
from pathlib import Path

from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph


def iter_blocks(document):
    for child in document.element.body.iterchildren():
        if child.tag.endswith("}p"):
            yield Paragraph(child, document)
        elif child.tag.endswith("}tbl"):
            yield Table(child, document)


def paragraph_record(paragraph):
    text = paragraph.text.replace("\u00a0", " ").strip()
    p_pr = paragraph._p.pPr
    num_id = None
    level = None
    if p_pr is not None and p_pr.numPr is not None:
        if p_pr.numPr.numId is not None:
            num_id = p_pr.numPr.numId.val
        if p_pr.numPr.ilvl is not None:
            level = p_pr.numPr.ilvl.val
    return {
        "kind": "paragraph",
        "text": text,
        "style": paragraph.style.name if paragraph.style else None,
        "num_id": num_id,
        "level": level,
        "runs": [
            {
                "text": run.text,
                "bold": bool(run.bold),
                "italic": bool(run.italic),
                "underline": bool(run.underline),
            }
            for run in paragraph.runs
            if run.text
        ],
    }


def table_record(table):
    return {
        "kind": "table",
        "rows": [[cell.text.strip() for cell in row.cells] for row in table.rows],
    }


def inspect(path):
    document = Document(path)
    blocks = []
    for block in iter_blocks(document):
        if isinstance(block, Paragraph):
            record = paragraph_record(block)
            if record["text"]:
                blocks.append(record)
        else:
            blocks.append(table_record(block))
    return {
        "source": str(path),
        "paragraph_count": sum(1 for item in blocks if item["kind"] == "paragraph"),
        "table_count": sum(1 for item in blocks if item["kind"] == "table"),
        "blocks": blocks,
    }


def main():
    if len(sys.argv) < 4:
        raise SystemExit("usage: inspect_docx_structure.py OUTPUT.json INPUT1.docx INPUT2.docx")
    output = Path(sys.argv[1])
    output.parent.mkdir(parents=True, exist_ok=True)
    documents = [inspect(Path(value)) for value in sys.argv[2:]]
    output.write_text(json.dumps(documents, ensure_ascii=False, indent=2), encoding="utf-8")
    for item in documents:
        print(f"{Path(item['source']).name}: paragraphs={item['paragraph_count']}, tables={item['table_count']}")
        for index, block in enumerate(item["blocks"][:30], start=1):
            if block["kind"] == "paragraph":
                print(f"  P{index:03d} [{block['style']}] {block['text']}")
            else:
                print(f"  T{index:03d} rows={len(block['rows'])} {block['rows'][:2]}")


if __name__ == "__main__":
    main()
