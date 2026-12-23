# Bàn giao — Bóc khối lượng trên PDF (2026-12-23)

Dành cho phiên làm tiếp từ đợt 4. Phương án đầy đủ: [PLAN-2026-12-22-boc-khoi-luong.md](PLAN-2026-12-22-boc-khoi-luong.md). File này nói **đang ở đâu, đã chốt gì, làm gì tiếp**; chỗ nào hai file khác nhau thì theo file này.

## 1. Đọc gì trước

1. File này.
2. Phương án: §5.4 (số đo trên hồ sơ thật và các bẫy), §9 (quy tắc số liệu), §10 (các đợt), §14 (kết quả đợt 1–3).
3. `docs/REGRESSION-GUARD.md`: chỉ `Grep "### BI-151"`, `"### BI-152"`, `"### BI-153"` và đọc ba mục đó. Đừng đọc cả file.
4. Chưa cần đọc mã của phần không đụng tới.

## 2. Trạng thái

| Đợt | Nội dung | Commit |
|---|---|---|
| 1 | Đếm cột, cọc, đài theo nhãn hoặc theo hình; Excel/CSV (BI-151) | `30f0d7b` |
| 2 | Lưu thành tag trong PDF, thuộc tính, bảng trên bản vẽ (BI-152) | `3cb8f64` |
| 3 | m³ cho cột, móng, đài; tỷ lệ trang; chia theo tầng (BI-153) | `7c3f760` |
| 3 bổ sung | Miễn phí (BI-9) | `77ecf5a` |
| 3 bổ sung | Cột tính đến đáy dầm (BI-153) | `45861a5` |
| **4** | **Sàn, tường, nhiều tỷ lệ một trang** | **chưa làm** |
| 5, 6 | Tìm hình tương tự; bản quét | chưa làm |

- Nhánh `claude/vietnamese-ocr-ai-iSvwV`, đang trước origin 8 commit, chưa kể commit của chính ghi chú này. **Chưa push, chưa phát hành.**
- Vì chưa phát hành, định dạng lưu trong PDF **vẫn sửa được tự do**. Sau khi phát hành thì không.
- Lần chạy cuối: `npm test` 80/80 file, `run_tests.py` 33/33 file (chạy ở đợt 3; sau đó không đổi Python), bốn e2e liên quan đều đạt.

## 3. Đã chốt với chủ dự án (đừng hỏi lại)

| Điều | Quyết định |
|---|---|
| Thứ tự | Cột, móng trước; sau đó **sàn, tường** |
| Giá | **Miễn phí**, cả nút lẫn hàm |
| Làm tròn | **Từng dòng**, 3 số lẻ, rồi mới cộng |
| Bê tông cột | **Đến đáy dầm** |
| Giao diện | Thiết kế theo người dùng Nabu; không sao chép giao diện, tên gọi hay định dạng riêng của phần mềm trong hai video tham khảo |

**Đang làm theo đề xuất, chưa được xác nhận riêng:** Q3 (lưu trong chính file PDF) và Q4 (có trong bản Lite, trừ phần đọc nhãn dạng nét).

**Chưa được phép:** push, phát hành. Mỗi đợt mới cần chủ dự án bảo làm.

## 4. Mã thật nằm ở đâu

§7 của phương án là kiến trúc **dự kiến**. Thực tế không có loại chú thích mới trong `editor.js`; tag là `/Stamp` chuẩn mang khóa `/NabuTakeoff`.

| File | Việc |
|---|---|
| `desktop/renderer/takeoff-core.js` | Thuần. Đọc nhãn, đếm, gộp, `planSave()`, `summary()`, bảng, dữ liệu xuất |
| `desktop/renderer/takeoff-volume.js` | Thuần. **Nơi duy nhất ra m³**: `quantity()`, `beamZones()`, `byFloor()`, `scaleOf()`, `snap()` |
| `desktop/renderer/takeoff-store.js` | Đọc/ghi `/NabuTakeoff` trong PDF bằng pdf-lib. `t`: `count` (tag), `table`, `scale`; `set` ở catalog (cao độ tầng, chiều cao dầm, quy tắc) |
| `desktop/renderer/takeoff-panel.js` | Bảng điều khiển phần đếm, gọi sidecar, xuất file |
| `desktop/renderer/takeoff-tags.js` | Thẻ "Đã lưu": sửa thuộc tính, đánh dấu điểm, đặt tỷ lệ, bảng. Mọi lần ghi đi qua `mutate(work, base)` |
| `src/takeoff/` | `paths.py` (nét), `shapes.py` (hình khép kín, đầu nét), `labels.py`, `outline_labels.py` (nhãn dạng nét + OCR), `export.py` |
| `api.py` | `/takeoff-scan-bin?page=&what=labels\|shapes\|ends` (một trang mỗi lần), `/takeoff-export` |
| Test | `desktop/test/takeoff-{core,volume,store}.test.js`, `test_takeoff.py`, `desktop/e2e/takeoff{,-tags,-volume}.e2e.js` |

## 5. Đợt 4 — bắt đầu từ đâu

Nghiệm thu theo phương án: hình chuẩn sai dưới 0,01% khi đỉnh chính xác; bản vẽ thật lệch tối đa 0,5% chiều dài và 1% diện tích; hình tự cắt bị từ chối.

Đợt này gộp nhiều việc. **Đề xuất chia ba phần, mỗi phần dùng được riêng và một commit riêng** (chủ dự án chưa duyệt cách chia):

1. **4a. Nhiều vùng tỷ lệ trên một trang**, X/Y riêng. Mọi phép đo sau đều dựa vào đây.
2. **4b. Sàn:** vẽ bao có bắt điểm, trừ lỗ, diện tích × chiều dày.
3. **4c. Tường:** chiều dài, lọc theo lớp CAD.

**Dữ kiện đã đo:**
- Bộ kiến trúc mẫu (63 trang) còn **259 lớp CAD**; `page.get_cdrawings()` trả tên lớp ở khóa `layer`. Trang nhiều nhất có 1.069 nét ở lớp `KT-Tuong`. Bộ kết cấu (53 trang) **không còn lớp nào**. Vậy lọc theo lớp là đường nhanh, vẽ tay vẫn phải có.
- Mặt bằng tầng 1 của bộ kiến trúc ghi sẵn diện tích, dùng để đối chiếu.
- Đường bao sàn trên bộ kết cấu **không** phải một hình khép kín.
- Bộ kiến trúc có phông hỏng bảng mã, chép ra chữ vô nghĩa.
- Tỷ lệ ghi trên tờ sai 2,1%. Luôn cần đoạn kiểm.

**Dùng lại được:** `snap()` (hai đầu nét sát nhau thì trả `"many"`, không chọn hộ) và `what=ends`; bản nháp có Ctrl+Z từng điểm như lúc đặt tỷ lệ (`tg.cal`) và đánh dấu điểm (`tg.draft`); `Takeoff.pending`/`finish()`; `parseLevels()`.

**Phải sửa cho hợp:** hệ số `k` hiện gắn cho cả trang trong `Store.read()`, hai tỷ lệ trên một trang bị coi là lỗi `scales`; `scaleOf()` chỉ có một `k`, chưa có X/Y. File cũ một tỷ lệ phải ra **đúng số như trước**.

**Quy định đã tra** (Phụ lục VI Thông tư 13/2021, bản hợp nhất 37/VBHN-BXD 2026):
- Phần dầm, cột, vách **nằm trong tấm sàn**, cùng mác và không đúc riêng ⇒ đo vào **sàn**. Vậy không trừ cột khỏi diện tích sàn.
- Phần giao cột–dầm ⇒ đo vào **dầm**. Cột nối với tường cùng mác ⇒ đo vào **tường**.
- Bê tông: không trừ lỗ rỗng dưới **0,1 m³**. Khối xây: không trừ khoảng trống dưới **0,25 m²**. Ván khuôn: không trừ lỗ dưới 1 m².

**Cần hỏi chủ dự án trước khi viết mã đợt 4** (hỏi từng câu, kèm đề xuất):
1. Tường là tường xây hay vách bê tông, và cần ra m, m² hay m³?
2. Cửa: trừ bằng cách khoanh, hay nhập diện tích cửa? Có theo ngưỡng 0,25 m² không?
3. **Dầm chưa nằm trong đợt nào**, mà phần vừa trừ khỏi cột được tính cho dầm. Không có dầm thì chưa ra tổng bê tông công trình. Thêm vào đợt 4 hay để riêng?

## 6. Đợt 5, 6

- **Đợt 5 (tìm hình tương tự):** có cổng quyết định, tìm được ≥ 95% và đúng ≥ 90% trên bản vẽ thật, không đạt thì dừng. Đã tụt ưu tiên: trên hồ sơ mẫu, đếm theo kích thước đã đủ. Hỏi lại trước khi làm.
- **Đợt 6 (bản quét):** chưa có hồ sơ quét nào để thử. Xin file trước.

## 7. Nợ và giới hạn đã biết

- **Chưa có bảng bóc tay** của người trong nghề. Mọi đối chiếu đến giờ là với DWG và số tự tính; chiều dày đài 700, cao độ và dầm 450 là số chọn để thử.
- Mới thử trên **một** công trình nhỏ của một đơn vị. Chưa có hồ sơ Revit hay nhà cao tầng.
- Ghép trang của file B vào file A thì cột của B bị trừ theo dầm của A nếu cao độ trùng; **chưa cảnh báo**.
- "Tách thành nhiều file" không mang theo cao độ tầng, nên cột nhập bằng hai cao độ thành "chưa tính". "Tách trang" thì có mang theo.
- Mỗi tầng một chiều cao dầm. Cột có dầm khác thì nhập thẳng chiều cao.
- Cảnh báo "trang quá nhiều nét nên chỉ đọc được một phần" lúc đặt tỷ lệ chưa có ca thử.
- `sign-append.test.js` thỉnh thoảng đỏ khi chạy song song, chạy một mình thì đạt. Không liên quan phần này.

**Trước khi phát hành:** build lại sidecar (Python đã đổi ở đợt 1–3); thử bản đóng gói, cả Full và Lite; chạy lưới corpus trên máy có corpus và qpdf (máy này không có); mở file bằng Acrobat/Foxit; mở CSV bằng Excel trên Windows vùng Việt Nam; file đã ký có tag; mở file có tag bằng bản Nabu đã phát hành.

## 8. Cách kiểm

```bash
.venv\Scripts\python run_tests.py
cd desktop && npm test
cd desktop && npm run e2e -- takeoff            # các e2e app thật chạy LẦN LƯỢT, đừng chạy song song
```

- **Đáp án tính tay**, ghi phép tính cạnh số; không gọi lại công thức của mã để sinh đáp án.
- **Thử cho test đỏ** trên bản sao rồi mới tin nó. Khôi phục bằng `cp`, không `git checkout`.
- **Soát độc lập** bằng một agent mới trước khi giao. Ba đợt trước đều có 4–8 lỗi làm sai số mà không báo, dù mọi test đang xanh. Đây là bước đáng tiền nhất.
- Chuỗi mới qua `tr()` phải có bản tiếng Anh trong `i18n.js` (test G8/G9 bắt).
- `floor-guard` báo hai chỗ `catch` ở `takeoff-panel.js` là báo nhầm: lỗi được ném lại ngay bên dưới.

**Công cụ ngoài repo** (thử trên hồ sơ thật, đột biến, chạy test song song) nằm ở thư mục ghi chú chung của nhóm phiên, thư mục con `boc-khoi-luong-ban-giao/`, có README. Đường dẫn đầy đủ ở ghi nhớ `boc-khoi-luong-plan`.

## 9. Dữ liệu khách

Ba file mẫu là dữ liệu khách hàng: chỉ đọc tại máy, làm trên bản sao, không gửi ra ngoài. Không đưa tên dự án, tên file hay hình chụp vào repo. Bản vẽ trong test phải tự dựng.
