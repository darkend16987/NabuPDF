# PLAN 2026-12-22 — Bóc khối lượng trên bản vẽ PDF

> **Trạng thái: ĐỢT 1–4 đã làm xong mã và test (2026-12-25), chưa phát hành.** Đợt 5, 6 chờ duyệt riêng. Việc còn lại và kết quả đợt 4 ở [HANDOFF-boc-khoi-luong.md](HANDOFF-boc-khoi-luong.md); kết quả đợt 1–3 ở mục 14. Mức quy trình: **L**, vì số liệu dùng để ra quyết định.
> Tên tính năng và tên nút trong tài liệu này là tên tạm.

## 1. Tóm tắt

- **Thứ tự người dùng đã chọn:** cột và móng trước, sàn và tường sau.
- **Hồ sơ kết cấu thật không có chữ để đếm.** Tên cấu kiện (C-1, ĐC-4…) đã thành nét vẽ; chỉ còn số kích thước là chữ. Vì vậy đọc nhãn dạng nét phải nằm ngay trong đợt 1, không để cuối như bản trước.
- **Đếm hình khép kín đúng kích thước chạy tốt trên hồ sơ này:** đủ 8 cột, 44 cọc, 8 đài. Cách này không cần OCR nên dùng được cả trong bản Lite.
- **Đài cọc bị vát góc**, nên phải tính theo diện tích hình thật. Tính dài × rộng sẽ dư 18,9%.
- **Tìm hình tương tự bất kỳ** (có xoay, nét rời) để cuối, chỉ làm nếu hai cách trên không đủ.
- **Còn thiếu:** số bóc tay của một người trong nghề để nghiệm thu. DWG chỉ thay được phần nhãn và hình học.

## 2. Mục tiêu và người dùng

**Người dùng (giả định, chờ xác nhận):** kỹ sư và nhân viên dự toán nhận hồ sơ PDF, cần đếm cấu kiện, đo diện tích/chiều dài, tính bê tông sơ bộ rồi đưa sang Excel.

**Thành công nghĩa là:**
1. Mỗi con số trong bảng truy ngược được về từng vị trí trên bản vẽ.
2. Mở lại file vẫn sửa được tag, thuộc tính và tỷ lệ.
3. Khớp số bóc tay trong dung sai đã thống nhất.

**Thất bại dù chạy đúng kỹ thuật:** app ra một tổng trông chắc chắn nhưng đã bỏ sót cấu kiện mà không báo.

## 3. Hai bản phân tích video nói gì

Đây là lời kể gián tiếp, tôi không xem video.

| Tính năng | Mức xác nhận |
|---|---|
| Đếm chữ theo tên trong vùng, lọc, tích chọn, chèn bảng có đường dẫn tới vị trí | Cả hai |
| Tìm hình giống mẫu, chịu xoay và khác tỷ lệ, chỉnh độ giống, lọc kích thước, khớp kèm tên bằng OCR | Cả hai |
| Tag đếm có kiểu dáng, bảng đếm | Cả hai |
| Hiệu chỉnh tỷ lệ riêng theo X và Y | Cả hai |
| Gán tầng, zone, cao độ/chiều cao, vật liệu; bảng trên bản vẽ; xuất Excel/CSV | Cả hai |
| Quét thêm, vẽ thêm cột bị sót, đánh dấu cụm sai để loại trừ | Chỉ agent 1 |
| Bê tông m³ theo dài × rộng × cao; sửa thuộc tính hàng loạt | Chỉ agent 1 (agent 2 có thấy bảng bê tông cột) |
| Độ giống 80%, xoay 0–360°, tỷ lệ 0,25–4 lần; danh sách có % giống, mm, góc; diện tích tự tính lại khi đổi tỷ lệ | Chỉ agent 2 |
| Đo/vẽ đủ loại, bắt điểm, ghi chú, sàn/dầm/vách, XFDF, file dự án riêng | Chỉ thấy trên giao diện (agent 1) |
| Cốt thép, OCR Engine, Hiển thị; Cắt/Ghép | Chỉ thấy tên tab, không rõ làm gì |

- **Độ chính xác của tìm hình trong video chưa được chứng minh.** Không có đáp án để đối chiếu.
- Chi tiết "C7 từ 0,06 về 0,05 m²" cho thấy một bẫy: ở hai số lẻ, một bước làm tròn trên tiết diện cột đã là khoảng 20%.

## 4. Đối chiếu với mã hiện có

| Nhóm | Trạng thái | Đã đọc trong mã |
|---|---|---|
| Tìm chữ toàn tài liệu có vị trí | **Dùng lại được** | `api.py`: `_find_build_index`, `_find_scan_index`, `/text-find-bin`; `code_boundary` đã tránh lẫn C7 với C70 |
| Đếm theo tên, lọc theo vùng | Chưa có | Chỉ tìm một từ khoá, chưa liệt kê mọi tên |
| Hiệu chuẩn tỷ lệ | **Có một phần** | `editor.js`: `ed.measureCal`, `applyDim`. Một tỷ lệ dùng chung mọi trang, một hệ số cho cả X và Y, mất khi vào lại chế độ Chú thích. Hiệu chuẩn lại không cập nhật các số đã ghi |
| Đo chiều dài | **Có một phần** | Loại `dim`: chỉ đoạn thẳng, bị ép phẳng khi Áp dụng nên mở lại không sửa được; giá trị chỉ là chữ |
| Đo diện tích, chu vi, đường gấp khúc | Chưa có | Có thể dùng hình học của `poly` trong `annot-geom.js` |
| Chú thích mở lại vẫn sửa được | **Dùng lại được** | `managed-codec.js`: `serializeManaged`, `/NabuData`; `editor-bake.js` |
| Danh sách theo trang, bấm để nhảy tới | **Dùng lại được** | `side-panels.js`: `annotRow`, `goToRect` |
| Chọn vùng bằng chuột | Dùng lại mẫu | `capture.js` |
| Xuất Excel/CSV | **Phải viết mới** | `ExcelWriter` ghi mọi giá trị thành chữ (đã thử: ô ra `'1.25'` kiểu chuỗi), nên Excel không cộng được |
| Xử lý ảnh bản vẽ | Dùng lại được một phần | `src/compare/drawing.py` (OpenCV + numpy), có trong cả bản Lite |
| Việc nặng chạy tiến trình con, có nút Hủy | **Dùng lại được** | Mẫu BI-121, BI-126 |
| Tìm hình tương tự, tag đếm, thuộc tính, tính khối | Chưa có | — |

## 5. Thử khả thi

Script và cách chạy lại nằm ở thư mục ghi chú chung của nhóm phiên, `takeoff-spike/`.

### 5.1 Đếm chữ (mỗi ca có đúng 20 nhãn "C7")

| Cách chữ nằm trong PDF | Máy đếm được | Việc phải làm |
|---|---|---|
| Chữ thật; xoay nhiều góc; tách từng ký tự sát nhau hoặc hở 0,8 pt | 20 | Không |
| Có C70, BC7, "C7 (300x500)" đứng cạnh | 20 | Không, nhờ khớp nguyên mã |
| Tách ký tự, hở 2,5 pt | **0** (đọc thành "C 7") | Gộp khoảng trắng khi nhóm tên |
| Vẽ trùng hai lần | **40** | Khử trùng theo vị trí, có báo |
| Chữ đã thành nét | **0** | Cần OCR |
| Font SHX, có chú thích do AutoCAD kèm theo | **0**; đọc chú thích thì được 20 | Đọc thêm chú thích "AutoCAD SHX Text" |

- AutoCAD mặc định kèm chú thích này cho chữ SHX ([Autodesk, biến PDFSHX](https://help.autodesk.com/cloudhelp/2022/ENU/AutoCAD-LT/files/GUID-56EA988C-A1DA-4E85-8765-B3F31A01AB02.htm)). Tôi mới thử trên file mô phỏng.
- **OCR trên bản quét A1 giả lập 200 dpi, 88 nhãn:** đúng 70 (80%, không phân biệt hoa thường), sai 3, không thấy 15. Chia ô nhỏ không hơn rõ rệt: 59/72 (82%) trên phần tờ đã chạy; phần bên phải quá giờ nên chưa có số.
- Kết luận: OCR chỉ dùng để gợi ý, phải có người rà.

### 5.2 Tìm hình tương tự

Bản vẽ kết cấu A1 tự dựng, tỷ lệ 1:100, 88 cấu kiện, 7 loại (cột vuông, chữ nhật, tròn, chữ L; hai loại móng), có góc xoay và hình gây nhiễu. Có cột 300×450 cạnh 300×500 để thử phân biệt kích thước. Kết quả ở ngưỡng giống 0,8:

| Bản vẽ | Cách tìm | Đúng / sót / nhầm | Tìm được | Độ đúng |
|---|---|---|---|---|
| A. Khối khép kín | Nét vector | 176 / 0 / 40 | 100% | 81% |
| B. Nét rời, hatch, dầm chạm cột | Nét vector | 154 / 22 / 2 | 88% | 99% |
| C. Như B, nét dầm chạy xuyên cột | Nét vector | 121 / 55 / 1 | 69% | 99% |
| B | So ảnh | 85 / 3 / 71 | 97% | 54% |
| Bản quét của A | So ảnh | 78 / 10 / 36 | 89% | 68% |
| Bản quét của B | So ảnh | 73 / 15 / 15 | 83% | 83% |

Nét vector dùng 2 mẫu mỗi loại (176 lượt đối chiếu), so ảnh dùng 1 mẫu mỗi loại (88 lượt).

**Đọc bảng này thế nào:**
- 38 trong 40 ca nhầm của bản A là hình cột 300×300 vẽ bên trong móng. Hình giống thật, máy không thể tự biết; phải lọc theo vùng hoặc theo tên.
- **Mẫu được chọn quyết định kết quả.** Trên bản B, 7 trong 8 mẫu C1 tìm được 16/18; mẫu còn lại xoay trùng góc hatch, tìm được 0/18.
- Bản quét lẫn 300×450 với 300×500 (chênh 0,5 mm trên giấy). Đường vector phân biệt được.
- **Thời gian:** vector chuẩn bị 5,8 s mỗi trang, mỗi lần tìm 0,1–0,4 s. Ảnh chuẩn bị 4–7 s, mỗi lần tìm 5–15 s. Đo khi nhiều tiến trình chạy cùng lúc.
- Trang 102.000 nét: đọc nét mất 4,4 s. Chưa thử tìm trên trang này.

**Giới hạn của phép thử:**
- Bản vẽ tự dựng, và tôi chỉnh thuật toán trên chính bộ này, nên số có thể đẹp hơn thực tế.
- Chỉ thử cùng tỷ lệ, chưa thử tìm hình khác tỷ lệ.
- Bản thử đầu chỉ kiểm "nét mẫu có mặt không" cho độ đúng 42% trên bản A (ngưỡng 0,9). Bắt buộc phải kiểm đủ mọi phía của hình.

**Chọn hướng:** nét vector là chính; so ảnh chỉ dành cho bản quét và luôn ở chế độ gợi ý.

### 5.3 Dữ liệu có sống qua các thao tác trang không

| Nơi lưu | Ghép/sắp trang (pdf-lib `copyPages`) | Tách file (PyMuPDF `insert_pdf`) |
|---|---|---|
| Trong chú thích (`/NabuData`) | Còn | Còn |
| Khoá riêng trên trang | Còn | **Mất** |
| Khoá ở cấp tài liệu | **Mất** | Chưa thử |

### 5.4 Thử trên hồ sơ thật

Một bộ kết cấu nhà liền kề (53 trang A3, vector), DWG gốc của nó và bộ kiến trúc đi kèm (63 trang). DWG được xuất từ bản sao và dùng làm đáp án. Không ghi tên dự án ở đây; script nằm ở `takeoff-spike/real/`.

**a) Đếm theo hình khép kín cùng kích thước**

| Cấu kiện | Trang | Đáp án | Máy đếm | Ghi chú |
|---|---|---|---|---|
| Cọc 200×200 | 5 và 7 | 44 | 44 và 44 | |
| Đài cọc 6 cạnh | 7 | 8 | 8 | |
| Cột 220×400 | 7, 16, 17, 18, 21, 22 | 8 mỗi trang | 8 mỗi trang | |
| Cột 220×400 | 19, 20 | 8 mỗi trang | 9 mỗi trang | Dư 1: mặt cắt dầm vẽ ngay trên mặt bằng |

**b) Đọc nhãn dạng nét** (gom nét thành nhãn, rồi VietOCR đọc từng nhãn)

| Trang | Đọc đúng mã cấu kiện | Đọc trọn cả "(22x45)" |
|---|---|---|
| 6 tờ không dùng để chỉnh (8, 18–22), nhãn trên mặt bằng | **61/65, không nhầm mã nào** | 34/65 |

- 31 nhãn không đọc trọn chủ yếu do mã và "(22x45)" bị tách làm hai. Phải ghép lại theo vị trí.
- 4 mã sót đều do đọc sai chữ (GT-I, DMF1, 04/8, ĐM-4); hai trong số đó nằm đè lên nét mái ngói.
- Nhãn hai ký tự (P1–P9) bị luật gom hiện tại bỏ qua; P10–P44 đọc đủ 35/35.
- Tên không thống nhất trong chính hồ sơ (C-3 và C3), nên phải chuẩn hoá khi gom nhóm.
- Nạp mô hình lần đầu 43 s khi máy đang bận; sau đó 0,4–2,8 s mỗi trang.

**c) Diện tích đài đo trên PDF so với DWG**

| Đài | PDF (m²) | DWG (m²) | Lệch |
|---|---|---|---|
| ĐC-4 | 1,6451 | 1,6457 | −0,04% |
| ĐC-5 | 1,8762 | 1,8767 | −0,03% |
| ĐC-6 | 2,3619 | 2,3657 | −0,16% |
| ĐC-7 | 2,5957 | 2,5967 | −0,04% |

Tỷ lệ lập từ cạnh 1200; kiểm bằng bề rộng 5480 thì lệch 0,03%.

**d) Khối lượng tính thử** (chưa có số bóc tay để đối chiếu)

| Hạng mục | m³ | Cách tính |
|---|---|---|
| 8 đài cọc | **11,870** | Diện tích thật × dày 700 theo tờ chi tiết; chưa trừ đầu cọc ngàm 100 |
| — nếu lấy dài × rộng | 14,112 | Dư 18,9% |
| — nếu hiểu nhầm số thứ ba trong bảng là chiều cao | 21,226 | Dư 78,8% |
| 8 cột, từ −0,700 đến +13,450 | **9,962** | 220×400, tính suốt qua dầm |
| 6 cột từ Tum lên Mái | khoảng 1,26–1,29 | Chiều cao 2,39 hoặc 2,44 m, hồ sơ chưa thống nhất |
| — nếu trừ bốn lần dầm cao 450 | giảm 1,267 | Khoảng 13% tổng bê tông cột |

**e) Những bẫy chỉ lộ ra trên hồ sơ thật**

1. Bảng đài ghi "1200x1800x370". Số thứ ba khớp với **cạnh ngắn sau khi vát** (đo được 365, 1046, 965, 1646), không phải chiều cao. App không được tự hiểu "×" thứ ba là chiều cao.
2. Tờ chi tiết ghi TL 1/25, nhưng đo theo tỷ lệ đó thì cạnh 1200 chỉ ra 1175 mm, thiếu 2,1% chiều dài và khoảng 4% diện tích. **Không lấy tỷ lệ từ chữ ghi trên tờ.**
3. Mặt bằng Tum–Mái vẫn vẽ đủ 8 ô cột, nhưng 2 ô gạch chéo là "cột kết thúc". Đếm theo tờ sẽ dư 2 cột ở tầng đó.
4. Với dầm, **số nhãn khác số cấu kiện**: GM-5 có 6 nhãn nhưng bảng ghi 2, có vẻ là 2 dầm liên tục, mỗi dầm 3 nhãn.
5. Bảng thống kê trong hồ sơ không đáng tin tuyệt đối: ĐC-5 bảng ghi 01, mặt bằng và tờ chi tiết là 2; ĐC-5A có trong bảng nhưng không có trên mặt bằng; GM-3 có trên mặt bằng nhưng thiếu trong bảng.

**f) Sàn và tường (mới xem nhanh)**

- Bộ kiến trúc còn giữ lớp CAD, kể cả lớp tường. Lọc theo lớp sẽ giúp nhiều cho đo tường. Bộ kết cấu thì không còn lớp nào.
- Tờ mặt bằng tầng 1 có ghi sẵn diện tích, dùng được làm số đối chiếu cho đợt 4.
- Trên bộ kết cấu, đường bao sàn không có sẵn thành một hình khép kín; người dùng phải vẽ bao và bắt điểm.
- Một số phông chữ của bộ kiến trúc bị hỏng bảng mã, chép ra chữ vô nghĩa. Cần nhận biết và chuyển sang đọc bằng hình.

**Giới hạn:** một công trình nhỏ, của một đơn vị thiết kế, cùng cách xuất PDF. Chưa đại diện cho nhà cao tầng, bản quét hoặc file xuất từ Revit. Cách chấm riêng phần mã được chọn sau khi thấy lỗi tách nhãn.

## 6. Phạm vi

**Làm:** thống kê nhãn (chữ thật và chữ đã thành nét); đếm hình khép kín cùng kích thước; tag đếm; thuộc tính; bảng trên PDF; Excel/CSV; bê tông cột, móng đơn và đài cọc; tỷ lệ theo trang và theo vùng; đo dài, chu vi, diện tích cho sàn và tường; tìm hình tương tự ở chế độ có người duyệt.

**Không làm trong kế hoạch này:**
- Cốt thép: chưa đủ thông tin.
- File dự án riêng, đọc/ghi `.lhbx`, XFDF.
- Tự nhận ra dầm để trừ giao (app trừ theo chiều cao dầm người dùng khai), ván khuôn, đơn giá và dự toán.
- Vẽ kiểu CAD ngoài những gì cần để đo.
- Tự nhận diện toàn bộ cấu kiện không cần mẫu.

**Không được đổi:** Ctrl+F và Tìm & Thay thế; file chưa dùng tính năng này phải lưu ra byte như cũ; luồng bảo vệ file đã ký.

## 7. Kiến trúc

> Đây là kiến trúc **dự kiến**. Mã thật khác: tag là `/Stamp` mang khóa `/NabuTakeoff`, không có loại chú thích mới trong `editor.js`. Bản đồ mã thật ở [HANDOFF-boc-khoi-luong.md](HANDOFF-boc-khoi-luong.md) §4.

| Phần | Ở đâu | Việc |
|---|---|---|
| `renderer/takeoff-core.js` | Renderer, thuần, test bằng node | Tỷ lệ, chiều dài, diện tích, làm tròn, gom nhóm, công thức khối. **Nơi duy nhất tính số** |
| `renderer/takeoff-panel.js` | Renderer | Bảng kết quả, chọn vùng, tích chọn, sửa hàng loạt |
| `editor.js`, `editor-bake.js`, `managed-codec.js`, `annot-geom.js` | Renderer | Loại chú thích mới: `count`, `measure`, `qtable` |
| `src/takeoff/text_stats.py` | Sidecar | Liệt kê tên và vị trí, khử trùng, đọc chú thích SHX. Dùng lại chỉ mục của `/text-find-bin` |
| `src/takeoff/outline_labels.py` | Sidecar, chỉ bản Full | Gom nét chữ thành nhãn, đọc bằng VietOCR có sẵn, ghép mã với kích thước |
| `src/takeoff/shapes.py` | Sidecar | Lấy hình khép kín, kích thước, diện tích; tìm hình cùng kích thước. Chỉ dùng PyMuPDF |
| `src/takeoff/export.py` | Sidecar | Excel/CSV với ô số thật |
| `src/takeoff/similar.py` | Sidecar, tiến trình con, có Hủy | Tìm hình. Chỉ dùng PyMuPDF + OpenCV + numpy để chạy được trong bản Lite |

**Luật của repo phải theo:**
- BI-3, BI-14: `commitBytes`, không thêm tên toàn cục trần.
- BI-9, BI-26: khoá bản quyền ở cả nút lẫn hàm. BI-10: phần tử có chữ động vào danh sách bỏ qua của i18n.
- BI-24, BI-49: PDF gửi sidecar bằng nhị phân.
- BI-40, BI-45, BI-65: hình trên màn hình khớp file đã lưu, kể cả trang xoay.
- BI-50: kết quả quét gắn với đúng một phiên bản tài liệu; tài liệu đổi thì phải quét lại.
- BI-147: bản Lite không được phụ thuộc thư viện OCR.

## 8. Mô hình dữ liệu

> Đợt 2 làm gọn hơn sơ đồ dưới đây: không có danh mục item riêng, thuộc tính nằm ở từng tag. Lý do ở mục 14.

**Đề xuất: lưu trong chính file PDF.** Phần mềm khác vẫn thấy tag và bảng; Nabu mở lại thì sửa được.

```
Danh mục (item)   id · ký hiệu "C7" · hạng mục cột|móng|khác
                  tiết diện {loại, b, h hoặc d} mm, hoặc {diện tích từ hình đã chọn}
                  chiều cao mm, hoặc từ cao độ → đến cao độ (theo từng nhóm cột)
                  tầng · zone · vật liệu · ghi chú · nguồn tiết diện (nhập tay | bảng nào)
Tag đếm (count)   một chú thích cho mỗi item trên mỗi trang
                  points: [{x, y, nguồn: chữ|tay|tìm hình, độ giống?, đã duyệt}] · kiểu dáng
Số đo (measure)   loại dài|gấp khúc|diện tích · đỉnh (điểm PDF) · id tỷ lệ · item?
Tỷ lệ (scale)     khoá trên trang: [{id, vùng hoặc cả trang, fx, fy (mm/pt),
                  cách lập, đoạn chuẩn, đoạn kiểm, độ lệch}]
Bảng (qtable)     điều kiện lọc + cột; nội dung dựng lại từ dữ liệu, không lưu số chết
```

- Một chú thích chứa nhiều điểm, để 500 cột không thành 500 đối tượng trên trang.
- Mỗi chú thích mang theo bản sao định nghĩa item, vì khoá cấp tài liệu bị mất khi ghép hoặc tách. Hai bản khác nhau của cùng một item phải được báo, không tự chọn.
- Giá trị hiển thị luôn tính lại từ hình học và tỷ lệ, không đọc ngược từ nhãn.
- `fx`, `fy` tính theo hệ trục gốc của trang, nên xoay trang không được làm đổi kết quả.
- Tách file phải chép khoá tỷ lệ sang. Nếu thiếu khoá, trang thành "chưa hiệu chuẩn" chứ không ra số sai. Trang ghép N-up luôn coi là chưa hiệu chuẩn vì bản vẽ đã bị thu nhỏ.

**Phương án khác:** file dự án đi kèm PDF. Ưu điểm là không đụng PDF gốc, hợp với file đã ký. Nhược điểm là dễ thất lạc và lệch khi trang bị sắp lại. Không chọn làm mặc định.

## 9. Quy tắc số liệu

**Đơn vị.** Tính bằng mm, mm², mm³; chỉ đổi sang m, m², m³ khi hiển thị.

**Làm tròn (đề xuất, chờ duyệt).**
- Mặc định 3 số lẻ cho m, m², m³; tiết diện hiện theo mm.
- Làm tròn 5 lên như Excel. Không dùng `toFixed`: đã thử, 1,005 ra 1,00 trong khi Excel ra 1,01.
- Làm tròn từng dòng rồi cộng, để bảng in cộng tay vẫn khớp. Bảng ghi rõ quy tắc này.

**Trang chưa hiệu chuẩn.** Vẫn đếm được. Không hiện m, m², m³; dòng đó vào danh sách "chưa tính được" kèm lý do. Không mượn tỷ lệ của trang khác; muốn dùng chung thì người dùng chọn trang và xác nhận.

**Trang nhiều tỷ lệ.** Mỗi khung hình có vùng tỷ lệ riêng. Đối tượng nằm vắt qua hai vùng thì không tính và được liệt kê. Không cho hai vùng chồng nhau.

**Tỷ lệ X khác Y.** Dài = √((dx·fx)² + (dy·fy)²), diện tích nhân fx·fy. Lệch trên 0,5% thì cảnh báo bản vẽ có thể bị kéo méo.

**Tỷ lệ ghi trên tờ** ("TL 1/25") chỉ để tham khảo, không dùng để tính: hồ sơ thật lệch 2,1% vì trang bị co khi in.

**Kiểm hiệu chuẩn.** Bắt buộc đo thêm một đoạn đã biết, khác đoạn chuẩn. Lệch trên 1% thì cảnh báo và ghi vào bảng xuất.

**Vì sao không đo tay tiết diện cột** (tính trên giấy, tỷ lệ 1:100, giả sử hai đầu lệch tổng cộng 1 pt):

| Đo cái gì | Dài trên giấy | Sai số chiều dài |
|---|---|---|
| Nhịp trục 7,2 m | 204 pt | khoảng 0,5% |
| Cạnh cột 300 mm | 8,5 pt | khoảng 12% |

Vì vậy: hiệu chuẩn bằng đoạn dài, tiết diện lấy từ bảng thống kê cột, và đo hình cần bắt điểm vào nét vector.

**Khối lượng.** Cột = số lượng × tiết diện × chiều cao. Đài và móng = số lượng × diện tích mặt bằng × chiều dày; diện tích lấy từ hình khép kín hoặc nhập tay, chiều dày luôn do người dùng nhập hoặc xác nhận. Móng có mặt trên dốc hoặc giật bậc phải nhập thể tích một cái. Bê tông lót là dòng riêng. Chiều cao tính đến đáy dầm hay đến mặt sàn là quy tắc của chủ dự án; app ghi quy tắc đã chọn vào bảng, không tự quyết.

**Đối chiếu ba nguồn.** Với mỗi mã, hiện cạnh nhau: số nhãn, số hình, số trong bảng thống kê của hồ sơ (người dùng nhập). Lệch thì tô nổi, không tự chọn số nào.

**Cột theo tầng.** Số cột một tầng không lấy thẳng từ tờ mặt bằng; mỗi nhóm cột có cao độ đầu và cuối, app tự biết tầng nào còn cột đó.

**Bảng xuất luôn có:** phiên bản app, tên file, ngày, tỷ lệ từng trang, quy tắc làm tròn, "đã tính N, chưa tính M" kèm danh sách M.

## 10. Các đợt

Mỗi đợt dùng được độc lập, có commit riêng và có thể dừng sau bất kỳ đợt nào.

| Đợt | Người dùng nhận được | Nghiệm thu |
|---|---|---|
| **0. Bộ chuẩn** | Chưa có gì mới. Đã có 1 hồ sơ kèm DWG. Còn thiếu số bóc tay có tên người kiểm; giữ ngoài repo | Có số bóc tay cho cột và đài của hồ sơ này; thêm ít nhất 1 hồ sơ khác nguồn |
| **1. Đếm cột, móng** | Hai cách đếm: theo nhãn (chữ thật, chú thích SHX, chữ thành nét) và theo hình khép kín cùng kích thước. Chọn vùng, loại trừ vùng, bấm để nhảy tới, xuất Excel/CSV | Cột, cọc, đài của hồ sơ mẫu: đủ 100% sau khi người dùng bỏ hình thừa. Nhãn dạng nét: mã đúng ≥ 95% trên tờ chưa dùng để chỉnh (hiện 94%), nhãn không đọc được phải hiện ra để sửa tay. Trang không có chữ thì báo rõ, không báo 0. Excel `SUM` chạy được |
| **2. Tag, thuộc tính, bảng** | Biến kết quả thành tag, thêm/xoá từng điểm, sửa hàng loạt thuộc tính, bảng trên PDF, so nhãn–hình–bảng | Lưu, mở lại, sửa, lưu: không mất hay nhân đôi điểm. Tổng bảng = tổng điểm. Đúng ở trang xoay 0/90/180/270 |
| **3. Bê tông cột, móng, đài** | Tỷ lệ từng trang có đoạn kiểm; diện tích từ hình khép kín; cao độ đầu–cuối; ra m³ theo tầng/loại | Diện tích đài lệch DWG tối đa 0,5%. m³ khớp 100% số tính tay khi cùng kích thước và quy tắc. Thiếu chiều dày hoặc cao độ thì liệt kê, không tính là 0 |
| **4. Sàn, tường** | Vẽ bao có bắt điểm, trừ lỗ; chiều dài tường, lọc theo lớp CAD nếu file còn lớp; nhiều vùng tỷ lệ; X/Y riêng | Hình chuẩn sai dưới 0,01% với đỉnh chính xác; bản vẽ thật lệch tối đa 0,5% chiều dài và 1% diện tích; hình tự cắt bị từ chối |
| **5. Tìm hình tương tự** | Cho cột nét rời, chữ L, xoay góc bất kỳ mà đợt 1 không bắt được. Danh sách ứng viên, duyệt rồi mới thành tag | **Cổng quyết định** trên bản vẽ thật, tối đa 2 mẫu: tìm được ≥ 95%, độ đúng ≥ 90%. Không đạt thì chỉ để gợi ý hoặc dừng |
| **6. Bản quét** | OCR nhãn và so ảnh, luôn ở chế độ gợi ý; chỉ bản Full | Đo trên bản quét thật rồi mới đặt ngưỡng |

**Vì sao thứ tự này:**
1. Đợt 1 giờ trả lời đúng hồ sơ thật đã nhận. Nếu chỉ đếm chữ, nó sẽ ra 0 cột trên hồ sơ đó.
2. Đợt 2 tạo khung dữ liệu mà mọi đợt sau dùng chung.
3. Đợt 3 lấy trước một phần nhỏ của đo đạc (tỷ lệ và diện tích hình có sẵn), vì đài vát không tính bằng dài × rộng được.
4. Đợt 4 mới cần công cụ vẽ bao, phần khó hơn.
5. Đợt 5 tụt ưu tiên: trên hồ sơ thật, tìm theo kích thước đã đủ cho cột, cọc và đài.

**Trong đợt 5:** mặc định chỉ tìm cùng tỷ lệ. Trên một mặt bằng, khác kích thước thường nghĩa là khác loại cột.

## 11. Rủi ro và đường lùi

| Rủi ro | Cách phòng | Đường lùi |
|---|---|---|
| Tổng thiếu mà không ai biết | Luôn hiện "chưa tính M"; so số theo tên với số theo hình | Quay về đếm theo tên |
| Đếm cả nhãn trong bảng ghi chú, chi tiết | Vùng loại trừ; hiện mọi vị trí trên trang | Bỏ tick từng điểm |
| OCR đọc sai mã (GT-1 thành GT-I) | Đối chiếu với danh sách mã đã gặp; hiện ảnh nhãn cạnh chữ đọc được | Sửa tay; đếm theo hình |
| Bản Lite không có OCR nên không đọc được nhãn dạng nét | Báo rõ lý do; đếm theo hình rồi gõ tên một lần cho cả nhóm | Dùng bản Full |
| Hiểu sai số trong bảng thống kê | Không tự suy chiều cao; người dùng xác nhận từng loại đài | Nhập tay |
| Tìm hình không đạt trên bản vẽ thật | Cổng quyết định ở đợt 5 | Bỏ đợt 5, các đợt 1–4 không bị ảnh hưởng |
| Bản Nabu cũ mở file có loại chú thích mới | Hình hiển thị là chú thích chuẩn; thử mở bằng v0.2.84 trước khi phát hành | Tắt nút tạo mới, vẫn giữ phần đọc |
| Hỏng chữ ký số | Đi đúng luồng cảnh báo và lưu nối thêm hiện có | Xuất Excel không cần ghi vào PDF |
| Trang rất nhiều nét làm treo | Tiến trình con, trần thời gian, nút Hủy | Giới hạn theo vùng chọn |

## 12. Cách kiểm

- **Số học:** bộ chuẩn tự dựng có đáp án tính tay, chạy trong `npm test`; đột biến công thức, hệ số X/Y và quy tắc làm tròn phải làm test đỏ.
- **Đối chiếu người thật:** mỗi đợt 1, 3, 4, 5 so với số bóc tay; báo bảng chênh lệch từng loại, không chỉ tổng.
- **Kiểm tổng:** số đã tính + chưa tính = số đối tượng tìm thấy.
- **Đường ghi file:** thêm loại mới vào `KINDS` của `test:rotate`; chạy `sweep:corpus` khi đụng nửa pdf-lib và `corpus_sweep_sidecar.py` khi đụng nửa PyMuPDF; ghép, tách, xoay, sắp trang rồi kiểm lại dữ liệu.
- **App thật:** e2e chạy lần lượt. Kiểm bằng mắt ở VI và EN, bản Full và Lite, và bản đóng gói.
- **Phần mềm khác:** mở file bằng Foxit và Acrobat, xem tag và bảng có hiện đúng không.

## 13. Cần bạn quyết

| # | Câu hỏi | Đề xuất của tôi | Ảnh hưởng |
|---|---|---|---|
| ~~Q1~~ | Vector hay bản quét? | **Đã rõ một phần:** hai bộ nhận được đều là vector | — |
| ~~Q2~~ | Cột/móng hay sàn/tường trước? | **Đã chốt 2026-12-22:** cột/móng trước, rồi sàn/tường | — |
| Q3 | Lưu trong PDF hay file riêng? | Trong PDF — đợt 2 đã làm theo đề xuất này | Định dạng lưu của đợt 2, khó đổi sau khi phát hành |
| Q4 | Có vào bản Lite không? | Có, trừ phần đọc nhãn dạng nét và đợt 6 | Bản Lite đếm theo hình, gõ tên bằng tay |
| ~~Q5~~ | Miễn phí hay trả phí? | **Đã chốt 2026-12-23: miễn phí** | Gỡ khoá ở nút và hàm; các mục khác của Công cụ ▾ khoá riêng từng mục |
| ~~Q6~~ | Làm tròn: từng dòng rồi cộng, hay cộng rồi làm tròn? Mấy số lẻ? | **Đã chốt 2026-12-23: từng dòng, 3 số lẻ** (mã đang làm đúng vậy) | Tổng trong mọi bảng |
| ~~Q7~~ | Bê tông cột tính suốt qua dầm, hay chỉ tới đáy dầm? | **Đổi 2026-12-24: đến đáy sàn**, theo quy ước công ty (HANDOFF §5c); đến đáy dầm còn là lựa chọn. Trước đó chốt 2026-12-23: đến đáy dầm, theo khoản 5.4 Phụ lục VI Thông tư 13/2021 (bản hợp nhất 37/VBHN-BXD 2026): cùng mác và không đúc riêng thì phần giao cột–dầm đo vào dầm, phần nằm trong tấm sàn đo vào sàn. App trừ dầm theo từng tầng, xem §14 | Lệch khoảng 13% trên hồ sơ mẫu (1,267 / 9,962 m³) |

**Xin thêm:** số bóc tay cột và đài của hồ sơ mẫu (kèm tên người bóc và quy tắc họ dùng); một hồ sơ từ đơn vị khác hoặc xuất từ Revit.

## 14. Kết quả

### Đợt 1 — Đếm cột, móng (2026-12-22)

**Đã có:** Công cụ ▾ → Đếm cấu kiện. Đếm theo nhãn hoặc theo hình mẫu, chọn trang, lọc mã, khoanh vùng đếm hoặc loại trừ, bấm ô sáng để bỏ hoặc lấy lại, sửa mã, danh sách cần xem lại, xuất Excel/CSV.

| Nghiệm thu | Kết quả |
|---|---|
| Cọc, đài, cột theo hình | Cọc 44/44, đài 8/8, cột 8/8 trên 5 mặt bằng cột; 2 mặt bằng khác ra 9 vì có 1 hình cùng cỡ trong mặt cắt, người dùng bỏ tay |
| Nhãn dạng nét, mã đúng ≥ 95% | 102/102 đúng cả mã lẫn kích thước trên 9 mặt bằng, 0 nhãn thừa. 5 trong 9 tờ không được mở ra xem khi chỉnh |
| Nhãn không đọc được phải hiện ra | Có danh sách "Cần xem lại", bấm để nhảy tới và gõ lại |
| Trang không có chữ thì báo rõ | Có câu riêng cho trang trống, ảnh quét, bản Lite và khi OCR hỏng |
| Excel `SUM` | Ô số là số, dòng tổng là `=SUM()`, đã đọc lại file do app thật ghi ra |

**Khác với phương án ban đầu**
- Một lần quét là một trang, để có tiến độ và dừng được giữa chừng.
- Nút đặt sau cổng bản quyền trả phí, theo mặc định của các công cụ cùng nhóm. Đã đổi: miễn phí từ 2026-12-23.

**Soát độc lập trước khi giao:** một lượt đọc mã riêng tìm ra 8 lỗi có thể làm sai số mà không báo (Enter liên tiếp ghi nhầm mã, `C1 300x300` không ngoặc bị bỏ, nhãn màu bị bỏ, Đ1 cộng chung D1, đếm cả phần trang bị cắt, bỏ đài mất cột, gõ sai số trang thì đếm trang khác, file xuất thiếu ghi chú). Đã sửa cả 8, mỗi lỗi có test.

**Chưa kiểm:** số bóc tay của người trong nghề; hồ sơ từ đơn vị thiết kế khác; mở file bằng Excel thật; bản đóng gói (sidecar chưa build lại).

### Đợt 2 — Tag, thuộc tính, bảng (2026-12-22)

**Đã có:** nút "Lưu thành tag" và thẻ "Đã lưu". Thêm hoặc bỏ từng điểm bằng chuột, đếm tay cho bản quét, sửa hàng loạt 8 thuộc tính, chèn bảng lên bản vẽ (tự cập nhật), so nhãn với hình theo từng vị trí, nhập số của bảng thống kê để app báo lệch, xuất Excel/CSV từ tag.

| Nghiệm thu | Kết quả |
|---|---|
| Lưu, mở lại, sửa, lưu: không mất hay nhân đôi điểm | Đạt ở test và trên app thật, kể cả Ctrl+S hai lần liền, đếm lại rồi lưu lại, vẽ lại hỏng giữa chừng |
| Tổng bảng = tổng điểm | Đạt: bảng vẽ, Excel, dòng chi tiết và số điểm đều bằng nhau |
| Đúng ở trang xoay 0/90/180/270 | Khớp viewport của pdf.js ở cả 4 góc, có trang bị cắt. Trên app thật đã đo ở 0 và 90 |
| Hồ sơ thật (53 trang) | 16 cột: nhãn và hình khớp ở cả ba mã. Ghi tag 0,6 s, chèn bảng khoảng 1,5 s. Ngoài khung tag không khác một pixel khi vẽ bằng MuPDF |

**Khác với phương án ban đầu**
- Không có danh mục cấu kiện chung cho cả file. Thuộc tính nằm ở từng tag (một mã trên một trang), vì cùng C-1 ở hai trang là hai tầng, và khóa cấp tài liệu bị mất khi ghép hoặc tách file.
- "So với bảng" là người dùng tự gõ số của bảng thống kê. App chưa tự đọc bảng thống kê trong bản vẽ.
- Chiều cao, tiết diện dạng số và cao độ để sang đợt 3, lúc cần tính m³.

**Soát độc lập trước khi giao:** 12 mục, trong đó 4 mục làm sai số lượng mà không báo. Đã sửa cả 12, các mục làm sai số lượng đều có test. Riêng việc chặn đánh dấu trên file PDF bị khóa mới sửa trong mã, chưa có ca thử. Chi tiết ở BI-152.

**Chưa kiểm:** mở bằng Acrobat/Foxit thật; lưới corpus 1.104 file (máy này không có corpus và qpdf); file đã ký có tag; bản đóng gói.

### Đợt 3 — Bê tông cột, móng, đài (2026-12-22)

**Đã có:** mục "Bê tông" cho tag đã lưu, với ba cách tính: tiết diện × chiều cao, diện tích hình trên bản vẽ × chiều cao, hoặc gõ thẳng thể tích một cái. Đặt tỷ lệ trang bằng đoạn chuẩn và đoạn kiểm, có bắt điểm vào nét vẽ. Cao độ các tầng để chia m³ theo tầng. m³ hiện ở danh sách, bảng trên bản vẽ và Excel.

| Nghiệm thu | Kết quả |
|---|---|
| Diện tích đài lệch DWG tối đa 0,5% | Đạt: 8 đài vát góc của hồ sơ thật lệch tối đa 0,10% |
| m³ khớp 100% số tính tay khi cùng kích thước và quy tắc | Đạt ở các ca tính tay trong test. Hồ sơ thật: 8 cột 220x400 từ -0,700 đến +13,450 ra 9,962 m³; 8 đài dày 700 ra 11,878 m³, tính từ DWG là 11,879 |
| Thiếu chiều dày, cao độ, tỷ lệ thì liệt kê, không tính là 0 | Đạt: ghi "chưa tính" kèm lý do ở màn hình, bảng và Excel; ô m³ để trống |

**Quyết định trong lúc làm**
- Mỗi trang một tỷ lệ. Trang có nhiều hình khác tỷ lệ, hoặc tỷ lệ ngang khác dọc, để đợt 4.
- Đoạn kiểm lệch trên 1% thì hỏi và in cảnh báo vào bảng; trên 5% thì từ chối.
- ~~App không tự trừ phần giao với dầm.~~ Bổ sung 2026-12-23: khai `Tầng 2 = 3,600; dầm 450`, cột nhập bằng hai cao độ thì app trừ dầm ở từng tầng. Hồ sơ thật, giả định dầm cao 450 ở bốn tầng: 9,962 m³ còn 8,694 m³, khớp tính tay.
- Không lấy chiều cao từ nhãn. Đổi 22x40 thành 220x400 mm thì hỏi trước.

**Soát độc lập trước khi giao:** 12 mục, 5 mục làm sai m³ mà không báo. Đã sửa cả 12. Riêng cảnh báo "trang quá nhiều nét nên chỉ đọc được một phần" chưa có ca thử. Chi tiết ở BI-153.

**Chưa kiểm:** so với bảng bóc tay của người trong nghề (chiều dày 700 và cao độ ở trên là số tôi chọn để thử); Acrobat/Foxit; CSV mở bằng Excel trên máy vùng Việt Nam; lưới corpus; file đã ký; bản đóng gói (sidecar đã đổi nên phải build lại).
