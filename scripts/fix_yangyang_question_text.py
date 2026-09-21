"""Apply reviewed text corrections to the internal Yangyang question batch."""

from __future__ import annotations

import json
from pathlib import Path


DATA_FILE = Path(__file__).resolve().parents[1] / "src" / "data" / "yangyang-questions.json"


def main() -> None:
    items = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    by_id = {item["id"]: item for item in items}

    by_id[60]["stem"] = "\u4e25\u7981\u7cfb\u7edf\u8bef\u55b7\u7684\u573a\u6240\u5e94\u91c7\u7528\uff08 \uff09"
    by_id[108]["stem"] = "\u521d\u8d77\u706b\u707e\u6251\u6551\u7684\u57fa\u672c\u539f\u5219\u662f\uff08 \uff09"
    by_id[120]["stem"] = "\u6c34\u7cfb\u706d\u706b\u5242\u7684\u706d\u706b\u539f\u7406\u662f\uff08 \uff09"

    by_id[102]["stem"] = "\u9884\u4f5c\u7528\u7cfb\u7edf\u7684\u9002\u7528\u8303\u56f4\u662f\uff08 \uff09"
    by_id[102]["analysis"] = by_id[102]["analysis"].replace("(\u3002", "\uff08 \uff09")

    by_id[69]["options"] = [
        "A. \u7532\u3001\u4e59",
        "B. \u7532\u3001\u4e59\u3001\u4e19",
        "C. \u7532\u3001\u4e59\u3001\u4e19\u3001\u4e01",
        "D. \u7532\u3001\u4e59\u3001\u4e19\u3001\u4e01\u3001\u620a",
    ]

    by_id[36]["options"] = [
        "A. \u201c\u542f\u52a8\u201d\u3001\u7184\u706d",
        "B. \u201c\u53cd\u9988\u201d\u3001\u5e38\u4eae",
        "C. \u201c\u542f\u52a8\u201d\u3001\u95ea\u70c1",
        "D. \u201c\u53cd\u9988\u201d\u3001\u95ea\u70c1",
    ]
    by_id[36]["correct"] = "B. \u201c\u53cd\u9988\u201d\u3001\u5e38\u4eae"
    by_id[36]["analysis"] = " ".join(by_id[36]["analysis"].replace("\u25cb", "").split())

    DATA_FILE.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"ok": True, "changed_ids": [36, 60, 69, 102, 108, 120]}, ensure_ascii=True))


if __name__ == "__main__":
    main()
