"""So sánh phân tích URL và đối chiếu OCR trên ảnh thông báo mô phỏng."""

import argparse
import csv
import json
from pathlib import Path
from statistics import median
from time import perf_counter

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont
import zxingcpp


DOMAINS = {
    "a": "congthongtin.truong-a.test",
    "b": "congthongtin.truong-b.test",
    "partner": "thanhtoan.doitac.test",
}
LAYOUTS = ("rõ", "nền màu", "chữ nhỏ", "thiếu sáng", "nghiêng", "hơi mờ")
CASES = (
    ("TRƯỜNG A", "a", "khớp"),
    ("TRƯỜNG A", "partner", "khớp"),
    ("TRƯỜNG B", "b", "khớp"),
    ("TRƯỜNG A", "b", "lệch"),
    ("TRƯỜNG B", "a", "lệch"),
)
CONTEXT_LABELS = {"Khớp cấu hình": "khớp", "Đáng kiểm tra": "lệch"}


def render_sample(title, domain, layout, path):
    background = "#deebf6" if layout == "nền màu" else "white"
    image = Image.new("RGB", (650, 430), background)
    draw = ImageDraw.Draw(image)
    font_path = Path("C:/Windows/Fonts/segoeui.ttf")
    font = ImageFont.truetype(str(font_path), 22 if layout == "chữ nhỏ" else 32)
    indent = 85 if layout == "nền màu" else 35
    if title:
        for offset, line in enumerate(title.split("\n")):
            draw.text((indent, 18 + offset * 40), line, fill="#112233", font=font)
    draw.text((indent, 103), "Thông báo đăng ký", fill="#112233", font=font)
    qr = zxingcpp.create_barcode(f"https://{domain}", zxingcpp.BarcodeFormat.QRCode)
    image.paste(Image.fromarray(qr.to_image(scale=7)).convert("RGB"), (indent, 151))
    if layout == "thiếu sáng":
        image = ImageEnhance.Brightness(image).enhance(0.52)
    if layout == "nghiêng":
        image = image.rotate(12, resample=Image.Resampling.BICUBIC, expand=True, fillcolor="#ececec")
    if layout == "hơi mờ":
        image = image.filter(ImageFilter.GaussianBlur(radius=1.25))
    image.save(path)


def create_dataset(output):
    images = output / "anh_mo_phong"
    images.mkdir(parents=True, exist_ok=True)
    rows = []
    cases = [(title, key, truth, layout) for layout in LAYOUTS for title, key, truth in CASES]
    cases.extend([
        ("", "a", "chưa rõ", "rõ"),
        ("TRƯỜNG C", "b", "chưa rõ", "rõ"),
        ("TRƯỜNG A\nTRƯỜNG B", "a", "chưa rõ", "rõ"),
        ("THÔNG TIN SỰ KIỆN", "partner", "chưa rõ", "nền màu"),
    ])
    for number, (title, key, truth, layout) in enumerate(cases, 1):
        filename = f"{number:02d}.png"
        render_sample(title, DOMAINS[key], layout, images / filename)
        rows.append({
            "anh": filename, "dieu_kien": layout, "chu_tren_anh": title,
            "ten_mien_that": DOMAINS[key], "dap_an": truth,
        })
    (output / "dap_an.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
    return rows


def evaluate(output, rows):
    from app import app

    client = app.test_client()
    if not client.get("/health").get_json()["ml_model_loaded"]:
        raise RuntimeError("Chưa nạp được checkpoint Random Forest.")
    for row in rows:
        start = perf_counter()
        with (output / "anh_mo_phong" / row["anh"]).open("rb") as image:
            response = client.post("/api/analyze-image", data={"image": (image, row["anh"])})
        row["giay_anh"] = round(perf_counter() - start, 3)
        data = response.get_json(silent=True) or {}
        if response.status_code != 200:
            row.update(url_only="chưa rõ", url_cung_ocr="chưa rõ", diem_url=None,
                       don_vi_ocr=None, ly_do=data.get("error", f"HTTP {response.status_code}"),
                       nguon_diem=None, giay_url=None)
        else:
            start = perf_counter()
            baseline = client.post("/api/analyze", json={"url": data["url"]}).get_json()["analysis"]
            row["giay_url"] = round(perf_counter() - start, 3)
            if baseline != data["analysis"]:
                raise RuntimeError(f"Điểm URL không khớp: {row['anh']}")
            row.update(
                url_only="khớp" if baseline["status"] == "Safe" else "lệch",
                url_cung_ocr=CONTEXT_LABELS.get(data["context"]["trang_thai"], "chưa rõ"),
                diem_url=baseline["risk_score"], don_vi_ocr=data["context"]["don_vi"],
                ly_do=data["context"]["ly_do"], nguon_diem=baseline["source"],
            )
        print(row["anh"], row["dap_an"], row["url_only"], row["url_cung_ocr"], flush=True)

    with (output / "ket_qua.csv").open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)

    known = [row for row in rows if row["dap_an"] != "chưa rõ"]
    summary = {"tong_anh": len(rows), "anh_co_dap_an_khop_lech": len(known)}
    for method in ("url_only", "url_cung_ocr"):
        summary[method] = {
            "phat_hien_lech": sum(row[method] == row["dap_an"] == "lệch" for row in known),
            "bao_nham_anh_khop": sum(row[method] == "lệch" and row["dap_an"] == "khớp" for row in known),
            "khop_dung": sum(row[method] == row["dap_an"] == "khớp" for row in known),
            "chua_ro_tren_anh_da_biet": sum(row[method] == "chưa rõ" for row in known),
            "tu_choi_ket_luan_anh_mo_ho": sum(row[method] == "chưa rõ" and row["dap_an"] == "chưa rõ" for row in rows),
        }
    summary["giay_anh_trung_vi_bo_luot_dau"] = median(row["giay_anh"] for row in rows[1:])
    (output / "tong_hop.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--generate-only", action="store_true")
    args = parser.parse_args()
    rows = create_dataset(args.output)
    if not args.generate_only:
        evaluate(args.output, rows)
