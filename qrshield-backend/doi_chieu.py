"""Đối chiếu tên miền với cấu hình một đơn vị, hoàn toàn cục bộ."""

from dataclasses import dataclass
import re
import unicodedata
from urllib.parse import urlsplit


@dataclass(frozen=True)
class KetQua:
    trang_thai: str
    ten_mien: str | None
    don_vi: str | None
    ly_do: str


def chuan_hoa_chu(text):
    text = unicodedata.normalize("NFD", text.casefold().replace("đ", "d"))
    text = "".join(char for char in text if not unicodedata.combining(char))
    return " ".join(re.findall(r"[^\W_]+", text))


def lay_ten_mien(payload):
    if any(char.isspace() or ord(char) < 32 or char == "\\" for char in payload):
        return None
    try:
        url = urlsplit(payload)
        if url.scheme not in {"http", "https"} or url.username is not None or not url.hostname:
            return None
        _ = url.port
        return url.hostname.lower().removesuffix(".")
    except ValueError:
        return None


def doi_chieu(payload, dong_chu, cau_hinh):
    ten_mien = lay_ten_mien(payload)
    if not ten_mien:
        return KetQua("Chưa đủ căn cứ", None, None, "QR không chứa URL web hợp lệ.")

    da_chuan_hoa = [f" {chuan_hoa_chu(dong)} " for dong in dong_chu]
    ung_vien = [
        ten for ten, quy_tac in cau_hinh.items()
        if any(
            f" {chuan_hoa_chu(biet_danh)} " in dong
            for dong in da_chuan_hoa
            for biet_danh in quy_tac["aliases"]
        )
    ]
    if len(ung_vien) != 1:
        ly_do = ("Có nhiều đơn vị xuất hiện trong ảnh." if ung_vien
                 else "Chưa nhận ra đơn vị có trong cấu hình.")
        return KetQua("Chưa đủ căn cứ", ten_mien, None, ly_do)

    don_vi = ung_vien[0]
    ly_do = cau_hinh[don_vi]["domains"].get(ten_mien)
    if ly_do is not None:
        return KetQua("Khớp cấu hình", ten_mien, don_vi, ly_do)
    if ten_mien in {"forms.gle", "docs.google.com", "q.me-qr.com"}:
        return KetQua("Chưa đủ căn cứ", ten_mien, don_vi, "Dịch vụ dùng chung. Cần đối chiếu liên kết cụ thể với thông báo của đơn vị.")
    return KetQua("Đáng kiểm tra", ten_mien, don_vi, "Tên miền chưa được ghi nhận cho đơn vị này.")
