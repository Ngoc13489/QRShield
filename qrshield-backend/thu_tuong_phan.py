"""Thử phục hồi chữ trên các ảnh thiếu sáng của lượt đánh giá 01."""

import argparse
import csv
import json
from pathlib import Path
from time import perf_counter

from PIL import ImageOps

from anh_qr import doc_anh, doc_chu, doc_qr
from doi_chieu import chuan_hoa_chu, doi_chieu, lay_ten_mien


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path)
    args = parser.parse_args()
    root = args.dataset
    config = json.loads(Path(__file__).with_name("don_vi_mau.json").read_text(encoding="utf-8"))
    with (root / "ket_qua.csv").open(encoding="utf-8-sig", newline="") as stream:
        baseline = {row["anh"]: row for row in csv.DictReader(stream)}

    targets = [row for row in baseline.values() if row["dieu_kien"] == "thiếu sáng"]
    output = root / "thu_tuong_phan"
    output.mkdir(exist_ok=True)
    results = []
    for row in targets:
        name = row["anh"]
        with (root / "anh_mo_phong" / name).open("rb") as stream:
            raw = doc_anh(stream)
        url, _ = doc_qr(raw)
        if lay_ten_mien(url) != row["ten_mien_that"]:
            raise ValueError(f"{name}: tên miền QR không khớp đáp án.")

        enhanced = ImageOps.autocontrast(ImageOps.grayscale(raw), cutoff=1).convert("RGB")
        enhanced.save(output / name)
        start = perf_counter()
        lines = doc_chu(enhanced)
        elapsed = perf_counter() - start
        context = doi_chieu(url, lines, config)
        expected = {"khớp": "Khớp cấu hình", "lệch": "Đáng kiểm tra"}[row["dap_an"]]
        organization_correct = bool(
            context.don_vi and chuan_hoa_chu(context.don_vi) == chuan_hoa_chu(row["chu_tren_anh"])
        )
        result = {
            "anh": name,
            "ten_mien_qr_dung": True,
            "don_vi_mong_doi": row["chu_tren_anh"],
            "don_vi_ocr_cu": row["don_vi_ocr"] or None,
            "don_vi_ocr_moi": context.don_vi,
            "dong_chu_ocr_moi": lines,
            "don_vi_dung": organization_correct,
            "trang_thai_mong_doi": expected,
            "doi_chieu_cu": row["url_cung_ocr"],
            "doi_chieu_moi": context.trang_thai,
            "ca_dung_hoan_toan": organization_correct and context.trang_thai == expected,
            "giay_ocr_bo_sung": round(elapsed, 3),
        }
        results.append(result)
        print(name, context.don_vi, context.trang_thai, result["giay_ocr_bo_sung"], flush=True)
    (output / "ket_qua.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
