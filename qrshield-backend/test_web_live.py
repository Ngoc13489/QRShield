"""Measure the running QR Shield HTTP API without opening decoded links."""

import argparse
import csv
import hashlib
import json
from collections import Counter
from math import sqrt
from pathlib import Path
from time import perf_counter
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4


def upload(base, image, ocr):
    boundary = uuid4().hex
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="sample{image.suffix}"\r\n\r\n'.encode()
        + image.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
    )
    url = base + "/api/analyze-image" + ("" if ocr else "?phase=url")
    req = Request(url, data=body, headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    start = perf_counter()
    try:
        response = urlopen(req, timeout=180)
    except HTTPError as error:
        response = error
    with response:
        try:
            data = json.loads(response.read())
        except ValueError:
            data = {}
        return response.status, data, round(perf_counter() - start, 3)


def interval(correct, n):
    if not n:
        return None
    proportion = correct / n
    z = 1.96
    denominator = 1 + z*z/n
    center = (proportion + z*z/(2*n))/denominator
    margin = z*sqrt(proportion*(1-proportion)/n + z*z/(4*n*n))/denominator
    return {"correct": correct, "n": n, "rate": proportion,
            "wilson_95": [max(0, center-margin), min(1, center+margin)]}


def run(base, project, output, ocr_count):
    with urlopen(base + "/health", timeout=5) as response:
        assert json.load(response)["ml_model_loaded"], "Checkpoint unavailable"
    corpus = project / "bo_500_qr"
    with (corpus / "nhan.csv").open(encoding="utf-8-sig", newline="") as stream:
        samples = list(csv.DictReader(stream))
    field = project / "test_tay_100_theo_loai/01_doc_qr_anh_thuc_dia"
    rows = [(corpus / row["file"], row) for row in samples]
    rows += [(field / row["file"], {"group": "thuc_dia_100"})
             for row in json.loads((field / "nguon_va_nhan.json").read_text(encoding="utf-8"))]
    output.mkdir(parents=True, exist_ok=True)
    results = []
    distinct = {}
    counts = Counter()
    for image, label in rows:
        status, data, elapsed = upload(base, image, False)
        analysis = data.get("analysis", {})
        digest = hashlib.sha256(data["url"].encode()).hexdigest() if data.get("url") else None
        group = label["group"]
        expected_hash = label.get("payload_sha256")
        url_match = digest == expected_hash if expected_hash and label["payload_type"] == "web_url" else None
        counts[group, str(status), data.get("error") or ""] += 1
        if url_match and group.startswith(("01_", "02_")):
            truth = group.startswith("01_")
            alert = analysis["status"] in {"Malicious", "Suspicious"}
            distinct.setdefault((digest, truth), (truth, alert))
        results.append({"file": image.name, "group": group, "http": status,
                        "error": data.get("error"), "url_match": url_match,
                        "risk": analysis.get("status"), "score": analysis.get("risk_score"),
                        "scoring_source": analysis.get("source"), "seconds": elapsed})
    values = list(distinct.values())
    metrics = {
        "images": len(rows),
        "http_by_group": [{"group": key[0], "http": key[1], "reason": key[2], "count": count}
                          for key, count in counts.items()],
        "url_decode_with_reference": interval(sum(x["url_match"] is True for x in results),
                                              sum(x["url_match"] is not None for x in results)),
        "accuracy_by_distinct_decoded_url": interval(sum(t == a for t, a in values), len(values)),
        "sensitivity": interval(sum(t and a for t, a in values), sum(t for t, _ in values)),
        "specificity": interval(sum(not t and not a for t, a in values), sum(not t for t, _ in values)),
        "ocr": [],
    }
    print(json.dumps(metrics, ensure_ascii=False), flush=True)
    for name in ("results", "summary"):
        (output / f"{name}.json").write_text(json.dumps(
            results if name == "results" else metrics, ensure_ascii=False, indent=2), encoding="utf-8")

    ocr_cases = [
        ("01-dung-don-vi.png", "Khớp cấu hình", "Trường A"),
        ("02-sai-don-vi.png", "Đáng kiểm tra", "Trường A"),
        ("03-dung-doi-tac.png", "Khớp cấu hình", "Trường A"),
    ]
    for name, expected, organization in ocr_cases[:ocr_count]:
        status, data, elapsed = upload(base, project / "anh_mau" / name, True)
        context = data.get("context", {})
        metrics["ocr"].append({
            "file": name, "expected": expected, "http": status, "actual": context.get("trang_thai"),
            "organization": context.get("don_vi"), "pass": status == 200 and
            context.get("trang_thai") == expected and context.get("don_vi") == organization,
            "seconds": elapsed,
        })
        print(metrics["ocr"][-1], flush=True)
        (output / "summary.json").write_text(
            json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:5000")
    parser.add_argument("--project", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--ocr-count", type=int, choices=range(4), default=0)
    args = parser.parse_args()
    run(args.base, args.project, args.output, args.ocr_count)
