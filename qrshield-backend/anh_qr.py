import json
from functools import lru_cache
from pathlib import Path
from threading import Lock

from PIL import Image, ImageOps, UnidentifiedImageError
import zxingcpp

from doi_chieu import doi_chieu, lay_ten_mien

MAX_PIXELS = 20_000_000
_ocr_lock = Lock()
_config = json.loads(Path(__file__).with_name("don_vi_mau.json").read_text(encoding="utf-8"))


def doc_anh(stream):
    try:
        with Image.open(stream) as source:
            if source.format not in {"JPEG", "PNG"}:
                raise ValueError("Chỉ hỗ trợ ảnh JPG hoặc PNG.")
            if source.width * source.height > MAX_PIXELS:
                raise ValueError("Ảnh vượt quá 20 triệu pixel.")
            return ImageOps.exif_transpose(source).convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise ValueError("Không đọc được ảnh JPG hoặc PNG.") from error


def doc_qr(image):
    codes = zxingcpp.read_barcodes(image, formats=zxingcpp.BarcodeFormat.QRCode)
    if len(codes) != 1:
        message = "Không tìm thấy mã QR." if not codes else "Hãy chọn ảnh chỉ có một mã QR."
        raise ValueError(message)

    code = codes[0]
    if not lay_ten_mien(code.text):
        raise ValueError("Mã QR không chứa liên kết HTTP hoặc HTTPS hợp lệ.")
    position = code.position
    corners = [position.top_left, position.top_right, position.bottom_right, position.bottom_left]
    polygon = [[100 * point.x / image.width, 100 * point.y / image.height] for point in corners]
    return code.text, polygon


@lru_cache(maxsize=1)
def _ocr():
    from paddleocr import PaddleOCR

    return PaddleOCR(
        text_detection_model_name="PP-OCRv5_server_det",
        text_recognition_model_name="latin_PP-OCRv5_mobile_rec",
        device="cpu",
        cpu_threads=2,
        enable_mkldnn=False,
        use_doc_orientation_classify=False,
        use_doc_unwarping=False,
        use_textline_orientation=False,
    )


def doc_chu(image):
    import numpy as np

    bgr = np.asarray(image)[:, :, ::-1].copy()
    with _ocr_lock:
        results = _ocr().predict(bgr)
    return [line for result in results for line in result["rec_texts"]]


def doi_chieu_anh(image, url):
    return doi_chieu(url, doc_chu(image), _config)
