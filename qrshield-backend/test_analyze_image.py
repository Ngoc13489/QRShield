from io import BytesIO
import unittest
from unittest.mock import patch

from PIL import Image
import zxingcpp

from app import app
from doi_chieu import KetQua


def image_file(payload=None):
    buffer = BytesIO()
    image = Image.new("L", (200, 200), 255)
    if payload:
        qr = zxingcpp.create_barcode(payload, zxingcpp.BarcodeFormat.QRCode)
        image.paste(Image.fromarray(qr.to_image(scale=4)), (20, 20))
    image.save(buffer, format="PNG")
    buffer.seek(0)
    return {"image": (buffer, "sample.png")}


class TestAnalyzeImage(unittest.TestCase):
    client = app.test_client()
    url = "https://congthongtin.truong-a.test"

    def test_same_risk_score_as_url_analysis(self):
        context = KetQua("Khớp cấu hình", "congthongtin.truong-a.test", "Trường A", "Tên miền của đơn vị")
        baseline = self.client.post("/api/analyze", json={"url": self.url}).get_json()
        with patch("app.doi_chieu_anh", return_value=context) as ocr:
            response = self.client.post("/api/analyze-image", data=image_file(self.url))
        self.assertEqual(response.status_code, 200)
        result = response.get_json()
        self.assertEqual(result["analysis"], baseline["analysis"])
        self.assertEqual(result["url"], self.url)
        self.assertEqual(result["context"]["trang_thai"], "Khớp cấu hình")
        self.assertEqual(len(result["qr_polygon"]), 4)
        self.assertEqual(ocr.call_args.args[1], self.url)

    def test_ocr_failure_keeps_url_analysis(self):
        with patch("app.doi_chieu_anh", side_effect=RuntimeError("OCR unavailable")):
            with self.assertLogs("app", level="ERROR"):
                response = self.client.post("/api/analyze-image", data=image_file(self.url))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["context"]["trang_thai"], "Chưa đủ căn cứ")
        self.assertIn("risk_score", response.get_json()["analysis"])

    def test_non_url_and_missing_qr_do_not_call_ocr(self):
        with patch("app.doi_chieu_anh") as ocr:
            for payload in (None, "Văn bản thử"):
                with self.subTest(payload=payload):
                    response = self.client.post("/api/analyze-image", data=image_file(payload))
                    self.assertEqual(response.status_code, 422)
                    self.assertIn("error", response.get_json())
            ocr.assert_not_called()
