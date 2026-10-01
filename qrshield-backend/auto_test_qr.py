"""Run local QR regression checks and write a report without decoded URLs."""

import argparse
from collections import Counter, defaultdict
import csv
import hashlib
import json
from pathlib import Path
from time import perf_counter

from app import app


def check(client, root, row, ocr):
    path = (root / row["file"]).resolve()
    if not path.is_relative_to(root):
        raise ValueError("Image path must remain inside the dataset.")
    controlled = row["source"] == "mô phỏng cục bộ"
    web = row["payload_type"] == "web_url"
    with path.open("rb") as image:
        start = perf_counter()
        response = client.post(
            "/api/analyze-image" if ocr else "/api/analyze-image?phase=url",
            data={"image": (image, path.name)},
        )
        elapsed = round((perf_counter() - start) * 1000)
    data = response.get_json(silent=True) or {}
    analysis = data.get("analysis", {})
    context = data.get("context", {})
    expected_hash = row.get("payload_sha256")
    success = response.status_code == 200 and data.get("success") is True
    actual_hash = hashlib.sha256(data["url"].encode()).hexdigest() if success else None

    if web:
        expected = "HTTP 200 và URL đúng"
        valid = success and bool(analysis) and len(data.get("qr_polygon", [])) == 4
        if expected_hash:
            valid = valid and actual_hash == expected_hash
    elif controlled:
        expected = "HTTP 422 vì QR không chứa URL"
        valid = response.status_code == 422 and "không chứa liên kết" in data.get("error", "")
    else:
        expected = "Quan sát khả năng xử lý, chưa có đáp án đủ mạnh"
        valid = None if response.status_code in {200, 422} else False

    if ocr and controlled and web:
        expected_context = "Đáng kiểm tra" if row["sticker_overlay"] == "có (mô phỏng)" else "Khớp cấu hình"
        expected += f"; Trường A; {expected_context}"
        valid = valid and context.get("don_vi") == "Trường A" and context.get("trang_thai") == expected_context

    return {
        "file": row["file"], "group": row["group"], "origin": row["origin"],
        "expected": expected, "outcome": "observe" if valid is None else "pass" if valid else "fail",
        "http": response.status_code, "error": data.get("error"),
        "risk_status": analysis.get("status"), "risk_score": analysis.get("risk_score"),
        "scoring_source": analysis.get("source"), "organization": context.get("don_vi"),
        "context_status": context.get("trang_thai"), "context_reason": context.get("ly_do"),
        "payload_sha256": actual_hash, "elapsed_ms": elapsed, "timings": data.get("timings", {}),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--ocr", action="store_true", help="Also check context. Select a small group first.")
    parser.add_argument("--group", action="append", help="Exact group name; can be repeated.")
    parser.add_argument("--limit", type=int, help="Maximum number of images per selected group.")
    args = parser.parse_args()
    root = args.dataset.resolve()
    with (root / "nhan.csv").open(encoding="utf-8-sig", newline="") as file:
        rows = list(csv.DictReader(file))
    counts = Counter()
    results = []
    client = app.test_client()
    health = client.get("/health").get_json()
    if not health["ml_model_loaded"]:
        parser.error("Checkpoint chưa nạp. Kiểm tra /health trước khi chấm.")
    for row in rows:
        group = row["group"]
        if args.group and group not in args.group:
            continue
        if args.limit is not None and counts[group] >= args.limit:
            continue
        counts[group] += 1
        results.append(check(client, root, row, args.ocr))
    if not results:
        parser.error("Không có ảnh phù hợp với bộ lọc.")

    stats = defaultdict(Counter)
    for row in results:
        stats[row["group"]][row["outcome"]] += 1
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(
        {"ocr_enabled": args.ocr, "total": len(results), "groups": stats, "images": results},
        ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(stats, ensure_ascii=False, indent=2))
    print(args.output)
    return int(any(row["outcome"] == "fail" for row in results))


if __name__ == "__main__":
    raise SystemExit(main())
