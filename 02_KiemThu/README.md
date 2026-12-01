# Minh chứng kiểm thử QRShield

Thư mục này lưu dữ liệu gốc của các bảng kết quả trong [báo cáo Word](../01_BaoCao/Bao_cao_nghien_cuu_QRShield.docx). Để chạy ứng dụng, xem [hướng dẫn ở trang chính](../README.md).

| Nội dung cần kiểm tra | Tệp đối chiếu |
|---|---|
| Xử lý ảnh, OCR và quy tắc đối chiếu ở mục 3 | [API](../qrshield-backend/app.py), [xử lý ảnh](../qrshield-backend/anh_qr.py), [quy tắc đối chiếu](../qrshield-backend/doi_chieu.py) và [cấu hình mẫu](../qrshield-backend/don_vi_mau.json) |
| 34 ảnh theo kịch bản ở mục 4.1 và Bảng 2 | [Ảnh đầu vào](thong_bao_34/anh/), [đáp án](thong_bao_34/dap_an.json), [kết quả từng ảnh](thong_bao_34/ket_qua.csv), [tổng hợp](thong_bao_34/tong_hop.json) và [chương trình thực nghiệm](../qrshield-backend/danh_gia_qr.py) |
| Ba ảnh ở Phụ lục C | [Ca khớp 02.png](thong_bao_34/anh/02.png), [ca lệch 09.png](thong_bao_34/anh/09.png), [ca chưa đủ căn cứ 01.png](thong_bao_34/anh/01.png) |
| Lượt 600 ảnh ở mục 4.2, Hình 3 và Bảng 3 | [Nhật ký 600 lượt](http_600/results.json), [số đếm và khoảng tin cậy](http_600/summary.json), [Excel và biểu đồ](http_600/Bao_cao_kiem_thu_QRShield.xlsx) và [chương trình kiểm thử HTTP](../qrshield-backend/test_web_live.py) |
| Ba lượt gửi ảnh OCR bổ trợ | [Ảnh mẫu OCR](http_600/anh_ocr/) và trường `ocr` trong [bảng tổng hợp HTTP](http_600/summary.json) |
| Nguồn và nhãn của lô 600 ảnh | [Danh mục 500 ảnh](http_600/nhan_500.csv) và [danh mục 100 ảnh BoofCV](http_600/nguon_100_anh_boofcv.json) |

## Kiểm tra số liệu đã ghi trong báo cáo

- Trong `thong_bao_34/ket_qua.csv`, nhóm theo cột `dap_an` và đối chiếu với `url_only` hoặc `url_cung_ocr`. Kết quả `chưa rõ` trong CSV tương ứng với trạng thái **Chưa đủ căn cứ** trong bài.
- Trong `http_600/results.json`, đếm `http` theo từng `group` để đối chiếu Hình 3. Trường `url_match` có giá trị đúng hoặc sai ở các lượt có căn cứ đối chiếu. Những lượt có giá trị rỗng nằm ngoài mẫu số của phép đo này.
- Xem các trường `accuracy_by_distinct_decoded_url`, `sensitivity`, `specificity` và `wilson_95` trong `http_600/summary.json` để đối chiếu Bảng 3.

## Chạy lại

Bộ 34 ảnh dùng tên miền `.test`. Chương trình thực nghiệm có thể tạo và chạy lại kịch bản theo [hướng dẫn chạy backend](../README.md#terminal-1--backend). Từ thư mục backend, dùng một thư mục đầu ra riêng cho lượt mới.

```powershell
.\.venv\Scripts\python.exe -X utf8 -u .\danh_gia_qr.py --output ..\..\DuAnKiemTraQR\danh_gia_luot_moi
```

Để chạy lại cả lô HTTP cần thư mục dữ liệu `DuAnKiemTraQR` với cấu trúc trong [hướng dẫn kiểm thử](../README.md#chạy-kiểm-thử). Hai danh mục trong thư mục này ghi nguồn, đường dẫn gốc và mã băm tương ứng để đối chiếu bộ ảnh. Lô dùng 400 mẫu có nhãn từ kho công bố, 100 mẫu mô phỏng cục bộ và 100 ảnh BoofCV. [Kho dữ liệu QR theo nhãn nguồn](https://github.com/KyleVincentPino/qr-threat-detection-dataset) · [Benchmark BoofCV](https://boofcv.org/index.php?title=Performance:QrCode)

## Bộ ảnh đại diện để kiểm thử thủ công

- [Ảnh tải lên](KiemThu/anh) gồm 11 ảnh theo loại, có poster thật và các ca đối chiếu tên miền.
- [Ảnh quét camera](KiemThu/cam) gồm 10 ca từ CAM01 đến CAM10. Hiển thị ảnh trên màn hình khác hoặc in ra để quét.
- Với ảnh có tên chứa `KHONG_MO`, dừng ở màn hình kết quả của QRShield và không mở liên kết.
