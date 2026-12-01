# QRShield

**Đề tài**

Kiểm tra liên kết trong mã QR từ ảnh tải lên và qua camera bằng Random Forest, kết hợp OCR để đối chiếu tên miền với đơn vị trên ảnh thông báo

[Báo cáo nghiên cứu](01_BaoCao/Kiem_tra_lien_ket_QR_bang_Random_Forest_va_OCR.docx) và [slide thuyết trình](01_BaoCao/QRShield_Thuyet_trinh_nghien_cuu_cap_nhat.pptx).

QRShield là nguyên mẫu hỗ trợ kiểm tra liên kết trong mã QR trước khi mở. Người dùng tải ảnh hoặc quét bằng camera để xem tên miền, mức cảnh báo và lý do. Với luồng tải ảnh, hệ thống dùng OCR để đọc chữ trên ảnh và đối chiếu tên đơn vị với danh sách tên miền đã cấu hình. Điểm rủi ro là tín hiệu sàng lọc. Người dùng quyết định có mở liên kết hay không.

![Minh họa QRShield](qrshield-frontend/public/hero-illustration.png)

## Chạy demo trên Windows

Chuẩn bị **Python 3.13**, **Node.js 24** và **VS Code**. Trong VS Code, chọn **File → Open Folder** rồi mở thư mục chứa README này. Kiểm tra Explorer hiển thị trực tiếp cả `qrshield-backend` và `qrshield-frontend`. Mở hai terminal PowerShell qua **Terminal → New Terminal**. Các lệnh dưới đây bắt đầu tại thư mục gốc dự án.

### Terminal 1 — Backend

```powershell
Set-Location .\qrshield-backend
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m flask --app app run --host 127.0.0.1 --port 5000
```

Giữ terminal này chạy. Mở [địa chỉ kiểm tra backend](http://127.0.0.1:5000/health) và kiểm tra `"status": "ok"` cùng `"ml_model_loaded": true`. Mô hình được nạp từ [url_model.pkl](qrshield-backend/url_model.pkl). Lần chạy sau có thể bỏ qua hai lệnh tạo môi trường và cài gói nếu đã cài thành công. Lượt OCR đầu tiên có thể cần tải mô hình nhận dạng chữ.

### Terminal 2 — Frontend

Mở terminal mới tại thư mục gốc hoặc trở về thư mục gốc trước khi chạy:

```powershell
Set-Location .\qrshield-frontend
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Mở **[giao diện QRShield](http://127.0.0.1:5173/)** trên máy chạy dự án. Cổng 5000 phục vụ API, còn cổng 5173 hiển thị giao diện. Nếu cổng 5173 đang bận, dừng phiên Vite cũ rồi chạy lại lệnh. Nếu cổng backend thay đổi, đặt biến `VITE_API_URL` trong terminal frontend trước khi khởi động Vite.

## Thao tác demo

1. Chọn **Tải ảnh mã QR** và đưa vào một ảnh JPG hoặc PNG có một mã QR chứa liên kết HTTP hoặc HTTPS. Giới hạn tải ảnh là 10 MB. Nếu dùng thông báo có tên đơn vị, xem thêm phần đối chiếu OCR bên cạnh kết quả rủi ro URL.
2. Chọn **Quét mã QR**, bật camera và cho phép trình duyệt sử dụng camera. Hiển thị mã trên màn hình thứ hai hoặc giấy in rồi đưa mã vào khung. Luồng camera phân tích URL đọc được.
3. Xem tên miền và mức cảnh báo. Với mẫu kiểm thử được gắn nhãn không mở, chỉ quan sát kết quả trong QRShield.
4. Trên giao diện hẹp, chọn **Quay lại** để đóng màn hình thao tác và trở về trang chính.

Các địa chỉ ở trên là địa chỉ cục bộ của máy chạy dự án. Để thử trên điện thoại thật, cần một địa chỉ HTTPS mà điện thoại truy cập được, cùng backend có thể truy cập từ frontend. Có thể dùng webcam trên máy tính để chạy demo cục bộ.

## Tệp chính

| Tệp hoặc thư mục | Vai trò |
|---|---|
| [qrshield-frontend/](qrshield-frontend/) | Giao diện React, Vite, luồng tải ảnh, camera và kết quả. |
| [app.py](qrshield-backend/app.py) | API Flask cho phân tích URL và ảnh QR. |
| [anh_qr.py](qrshield-backend/anh_qr.py) và [doi_chieu.py](qrshield-backend/doi_chieu.py) | Đọc QR từ ảnh, OCR và đối chiếu tên đơn vị với tên miền. |
| [don_vi_mau.json](qrshield-backend/don_vi_mau.json) | Cấu hình minh họa cho đơn vị, tên miền và đối tác. |
| [requirements.txt](qrshield-backend/requirements.txt) | Phụ thuộc Python, gồm phiên bản scikit-learn tương thích với mô hình. |
| [test_analyze_image.py](qrshield-backend/test_analyze_image.py) | Kiểm thử endpoint nhận ảnh bằng Flask test client. |
| [test_web_live.py](qrshield-backend/test_web_live.py) | Kiểm thử gửi ảnh qua HTTP tới backend đang chạy. |

## Chạy kiểm thử

Xem [minh chứng kiểm thử](02_KiemThu/README.md) để đối chiếu số liệu, ảnh theo ca và nhật ký đã dùng trong báo cáo.

Từ thư mục gốc, sau khi cài phụ thuộc backend:

```powershell
Set-Location .\qrshield-backend
.\.venv\Scripts\python.exe -X utf8 -m unittest -v test_analyze_image
```

Để tái chạy lô ảnh HTTP, đặt bộ dữ liệu `DuAnKiemTraQR` **cùng cấp** với thư mục kho mã QRShield:

```text
ThuMucLamViec/
├── QRShield/
│   ├── qrshield-backend/
│   └── qrshield-frontend/
└── DuAnKiemTraQR/
    ├── anh_mau/
    ├── bo_500_qr/
    └── test_tay_100_theo_loai/
        └── 01_doc_qr_anh_thuc_dia/
```

Giữ backend chạy. Từ một terminal khác, mở thư mục `QRShield\qrshield-backend` và chạy:

```powershell
.\.venv\Scripts\python.exe -X utf8 -u .\test_web_live.py --project ..\..\DuAnKiemTraQR --output ..\..\DuAnKiemTraQR\kiem_thu_web_live_luot_moi --ocr-count 3
```

Kết quả mới gồm `results.json` cho từng ảnh và `summary.json` cho các thống kê tổng hợp. Trong hồ sơ nghiên cứu, đối chiếu hai tệp này với bảng Excel của cùng lượt chạy.

## Nguồn và phần cải tiến

Dự án kế thừa giao diện quét QR và mô hình Random Forest phân tích URL của Ashwani Sharma. Phần cải tiến của nhóm gồm phân tích ảnh phía backend, OCR và đối chiếu đơn vị với tên miền, giao diện tiếng Việt cho máy tính và điện thoại, cùng chương trình kiểm thử theo lô. [Dự án nguồn](https://github.com/AshwaniSharma06/AI-Based-QR-Code-Quishing-Detection-System) · [Giấy phép MIT](LICENSE)

