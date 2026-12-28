# Bàn giao — Bóc khối lượng trên PDF (cập nhật 2026-12-28)

Dành cho phiên làm tiếp. **Đợt 1–4 đã xong mã và test; việc còn lại ở §2b.** Phương án đầy đủ: [PLAN-2026-12-22-boc-khoi-luong.md](PLAN-2026-12-22-boc-khoi-luong.md). File này nói **đang ở đâu, đã chốt gì, làm gì tiếp**; chỗ nào hai file khác nhau thì theo file này.

## 1. Đọc gì trước

1. File này, trước hết là §2 và §2b.
2. Phương án: §5.4 (số đo trên hồ sơ thật và các bẫy), §9 (quy tắc số liệu), §10 (các đợt), §14 (kết quả đợt 1–3).
3. `docs/REGRESSION-GUARD.md`: chỉ `Grep "### BI-15"` rồi đọc mục của phần sắp đụng (BI-151 đến BI-159, và BI-161). Đừng đọc cả file.
4. Chưa cần đọc mã của phần không đụng tới.

## 2. Trạng thái

| Đợt | Nội dung | Commit |
|---|---|---|
| 1 | Đếm cột, cọc, đài theo nhãn hoặc theo hình; Excel/CSV (BI-151) | `30f0d7b` |
| 2 | Lưu thành tag trong PDF, thuộc tính, bảng trên bản vẽ (BI-152) | `3cb8f64` |
| 3 | m³ cho cột, móng, đài; tỷ lệ trang; chia theo tầng (BI-153) | `7c3f760` |
| 3 bổ sung | Miễn phí (BI-9) | `77ecf5a` |
| 3 bổ sung | Cột tính đến đáy dầm (BI-153) | `45861a5` |
| 3 bổ sung | Cột đến đáy sàn làm mặc định (BI-153) | `9a32f0a` |
| 4a | Sàn: vẽ bao, trừ lỗ, m² và m³ (BI-154) | `70456a6` |
| 4b | Dầm: từng nhịp thông thủy, m, m² ván khuôn, m³ (BI-155) | `1cf35a1` |
| 4c | Vách bê tông theo tim, danh mục cửa, trừ cửa theo từng diện vách (BI-156) | `5118b52` |
| 4d | Tường xây: cao trừ dầm hoặc sàn từng diện, trừ cửa, lanh tô, bổ trụ, giằng; tổng riêng (BI-157) | `fa89532` |
| 4d bổ sung | Chỉ bắt đầu nét của một lớp CAD khi vẽ (BI-158); **đổi sidecar** | `393350b` |
| 4e | Nhiều tỷ lệ trên một trang: khoanh vùng, mỗi vùng một tỷ lệ (BI-159) | `d4f7649` |
| 4 bổ sung | Bắt giao điểm hai nét khi đặt tỷ lệ và vẽ (BI-161); **đổi sidecar** | xem `git log --grep BI-161` |
| D | Tách file giữ cao độ tầng (BI-153; **đổi sidecar**); cảnh báo khi ghép trang của file khác (BI-162); so chiều dày sàn vẽ với chiều dày khai (BI-154) | `git log --grep BI-162`, `d08ebb6` |
| D | Lanh tô, bổ trụ, giằng tách riêng hoặc cộng vào tổng (BI-163); trát thành đầu mục riêng (BI-164); sửa từng góc sàn (BI-154) | `7ca5405`, `5c2561b`, `25e4a73`, `e991633` |
| 5, 6 | Tìm hình tương tự; bản quét | chưa làm |

- Nhánh `claude/vietnamese-ocr-ai-iSvwV`, **đã push lên origin 2026-12-27** (BI-148 đến BI-160), gồm cả ba sửa lỗi khác (BI-148, 149, 150) và Xuất Excel so sánh bản vẽ (BI-160). BI-161 push cùng v0.2.86. **Đã phát hành trong bản Full v0.2.86 và Lite v0.2.86 (2026-12-27)**. Phần D (BI-153, 154 bổ sung, BI-162, 163, 164) phát hành trong **Full v0.2.87** (2026-12-29); Lite chưa.
- Đã phát hành nên định dạng lưu trong PDF **không còn sửa tự do**: mọi thay đổi phải đọc được tag do v0.2.86 và v0.2.87 ghi.
- Lần chạy cuối (2026-12-28, sau BI-164): `npm test` 86/86 file, `run_tests.py` 34/34 file, mười một e2e bóc khối lượng đều đạt; hồ sơ thật ra cùng số với §5b. e2e `merge-insert` có một lượt đứng ở bước thay trang (hết hạn 120 giây), năm lượt chạy lại đều đạt, chưa rõ nguyên nhân.
- Máy đang chạy việc nặng khác trên ổ D: thì `test_offload.py` (đo vòng lặp bị khựng) và bước OCR của e2e `takeoff` (nạp model) có thể đỏ vì chậm: mã cũ cũng đỏ như vậy. Chạy lại khi ổ đĩa rảnh trước khi đi tìm lỗi.

## 2b. Việc còn lại (2026-12-25)

**A. Đưa bản này đến tay người dùng. Đề xuất làm trước mọi tính năng mới**, vì từ đợt 1 tới giờ chưa có người bóc tách nào bấm thử, và sau khi phát hành thì định dạng lưu trong PDF khó đổi.

| # | Việc | Cần gì | Xong khi |
|---|---|---|---|
| A1 | Dựng bộ cài thử, **không phát hành** | **Đã dựng 2026-12-25** từ `f13b162` (§2c). Còn lại: chạy bộ cài trên một máy (chưa chạy, vì bản Full thay bản Nabu đang dùng) | Bản Full và Lite cài được; e2e hoặc bấm tay chạy trên bản đóng gói |
| A2 | Kiểm trên bản đóng gói: **đạt 2026-12-25** (§2c) | A1 | Ô chọn lớp CAD hiện trên bản vẽ còn lớp (sidecar cũ thì ô này biến mất, không báo lỗi); nhãn dạng nét đọc được ở bản Full; bản Lite đếm theo hình |
| A3 | Kiểm với phần mềm khác. **Đạt 2026-12-25** (§2c): file đã ký có tag, bản Nabu đã phát hành, hiển thị trong Foxit Reader | Còn lại cần Acrobat và Excel vùng Việt Nam (máy này không có) | Acrobat hiện đúng tag, bảng, khung vùng; bản in không có khung vùng và đoạn tỷ lệ; CSV mở đúng cột; xem Foxit/Acrobat nói gì về chữ ký sau khi thêm tag |
| A4 | Lưới corpus: **đạt 2026-12-26** (§2c) | Corpus và qpdf nay có ở `D:\GitHub\_refs` | Chạy lại nếu đường đọc/ghi PDF đổi trước khi phát hành |
| A5 | Người bóc tách dùng thử trên một công trình | A1; chủ dự án chọn người | Có danh sách chỗ vướng và bảng so với số bóc tay |
| A6 | **Đã phát hành bản Full v0.2.86, 2026-12-27**, chủ dự án bảo làm khi A5 và phần Acrobat/Excel của A3 chưa xong | **Bản Lite v0.2.86 đã phát hành cùng ngày**, chủ dự án bảo làm (chốt luôn Q4) | Lite: `desktop/RELEASE.md` |

**B. Đang chờ chủ dự án hoặc người bóc tách** (không tự đoán được)

1. Hồ sơ có **vách bê tông** (thang máy hoặc tầng hầm) kèm số bóc tay. Phần vách đã phát hành trong v0.2.86 khi chưa có hồ sơ này; hướng dẫn trong app và trang chủ có ghi cảnh báo. Đối chiếu xong thì bỏ cảnh báo.
2. Xác nhận **sáu dòng dầm** lệch với bảng tay: D3-7, D3-8, D3-2A, D4-2, D4-6, D4-8 (§5b). App đo đúng khoảng giữa hai mặt trên bản vẽ.
3. Dầm mái: bảng tay ghi 22x35, bản vẽ 220x400, số lượng cũng khác (§5b). Có thể do khác phiên bản bản vẽ.
4. Xác nhận Q3 (lưu trong chính file PDF). Q4 (có trong bản Lite) đã chốt 2026-12-27 khi phát hành Lite v0.2.86.
5. Thêm một hồ sơ của đơn vị khác, tốt nhất là nhà cao tầng hoặc xuất từ Revit.

**C. Tính năng còn trong lộ trình.** Mỗi việc cần chủ dự án bảo làm.

1. **Đợt 5, tìm hình tương tự** (cột nét rời, chữ L, xoay góc bất kỳ): tụt ưu tiên, có cổng quyết định (§6).
2. **Đợt 6, bản quét:** chưa có hồ sơ quét để thử.
3. Tầng tum và mái chưa đo dầm để đối chiếu (nghiệm thu 4b).

**D. Cải tiến nhỏ, để người dùng thử (A5) quyết định thứ tự.** **Hết việc.** Đã xong: bắt giao điểm hai nét (BI-161, đã phát hành), tách file giữ cao độ tầng, cảnh báo khi ghép trang của file khác (BI-162), so chiều dày sàn vẽ với chiều dày khai (ba việc sau xong và đã push 2026-12-28), bê tông lanh tô, bổ trụ, giằng tách riêng hoặc cộng vào tổng (BI-163), trát thành đầu mục riêng (BI-164), sửa từng góc sàn (BI-154) (ba việc này xong và đã push 2026-12-28). Phát hành trong Full v0.2.87; Lite chưa phát hành (`split.py` đổi nên phải build lại sidecar Lite trước khi đóng gói). Có thể làm tiếp nếu người dùng cần: trát cột, dầm, trần; tường cong.

**Không làm trong kế hoạch này** (phương án §6): cốt thép, đơn giá và dự toán, tự nhận diện mọi cấu kiện không cần mẫu, đọc/ghi định dạng riêng của phần mềm khác.

**Câu mở đầu cho phiên mới:** "Đọc `docs/plans/active/HANDOFF-boc-khoi-luong.md` §2b, §2c rồi làm tiếp phần A (A3 còn Acrobat và Excel, A5)."

## 2c. Bộ cài thử (dựng 2026-12-25 từ `f13b162`)

**Bản mới hơn, dựng 2026-12-26 từ `ac130e0`** (thêm Xuất Excel của so sánh bản vẽ, BI-160; bóc khối lượng không đổi). Đưa cho người thử bản này:

| Bản | File trong `desktop/` (không vào git) | SHA-256 |
|---|---|---|
| Full, 597 MB | `dist-app/thu-ac130e0/NabuPDF-0.2.85-thu-ac130e0-x64.exe` | `60ed6431bea37359d519ec2c88997fb97c167ff7a17f7ac7b46c6a734c081a27` |
| Lite, 235 MB | `dist-app-lite/thu-ac130e0/NabuPDF-Lite-0.2.85-thu-ac130e0-x64.exe` | `a12fc5d446a8f5d13ed17dd3fa48bb38c7764e03d98245a3dcc521b2f6b88e48` |

Đã kiểm trên bản đóng gói: Full 12/12 bộ e2e (`compare-excel`, chín bộ `takeoff*`, `harness-smoke`, `lite`), Lite 10/10 (`compare-excel`, `harness-smoke`, tám bộ `takeoff-*`); CRC từng file trong bộ cài trùng với `win-unpacked` (8.219 và 2.667 file). Chưa chạy bộ cài trên máy nào.

Đã đo lại trên bản này 2026-12-27, số trùng bản `f13b162`:
- Hồ sơ thật, cả Full và Lite: đài 11,878; cột 9,962 và 8,694; tổng 20,572 m³; tường 2,722 và 1,369 m³. Chỉ Full: vách 1,414 và 3,530 m; hai tỷ lệ 21,364 và 0,132 m². Nhãn nét trang 16: Full 8 nhãn, 3 mã (7–8 giây lúc máy rảnh, một lần 25 giây); Lite 0 nhãn và báo đếm theo hình.
- Lưu nối thêm bằng `sidecar.exe` của bản Full trên 1.104 file corpus: 958 `ok`, không file nào xấu đi so với mốc.
- Foxit Reader hiện đúng tag, bảng, vùng tỷ lệ, tường xây, vách và file đã ký có tag; câu cảnh báo chữ ký vẫn như ở mục A3.

Phần dưới là bản `f13b162`.

| Bản | File trong `desktop/` (không vào git) | SHA-256 |
|---|---|---|
| Full, 597 MB | `dist-app/thu-f13b162/NabuPDF-0.2.85-thu-f13b162-x64.exe` | `b3da1405be9414f53ecfbdf61279d6df550e41507565215721bd5a1f387c7150` |
| Lite, 235 MB | `dist-app-lite/thu-f13b162/NabuPDF-Lite-0.2.85-thu-f13b162-x64.exe` | `edea7b89f251c2d3892b6af16198b3cafe0a04913cd6c73f1b9f49b68c8587ac` |

Cách dựng lại và cách chạy e2e trên bản đóng gói: `desktop/RELEASE.md`, mục "Bộ cài thử".

**Đã kiểm trên bản đóng gói** (chạy exe trong `win-unpacked`; CRC từng file trong bộ cài trùng với thư mục này, Full 8.219 file, Lite 2.667 file):
- Full: 10/10 e2e (tám bộ `takeoff*`, `harness-smoke`, `lite`). Lite: `harness-smoke` và bảy bộ `takeoff-*` đạt; `takeoff-tags` đỏ một lần khi máy đang nén bộ cài Full, chạy lại ba lần lúc rảnh đều đạt.
- Ô chọn lớp CAD hiện ở cả hai bản, trên hình tự dựng và trên bộ kiến trúc thật.
- Nhãn dạng nét, bộ kết cấu thật trang 16: Full đọc 8 nhãn, 3 mã trong khoảng 9 giây; Lite ra 0 nhãn và nói rõ phải đếm theo hình. Lite đếm theo hình ra đủ 8 đài, 8 cột.
- Số đo trên hồ sơ thật trùng bản chạy từ mã nguồn: đài 11,878; cột 9,962 và 8,694; tổng 20,572 m³ (cả hai bản); tường 2,722 và 1,369 m³ (cả hai bản); vách 1,414 và 3,530 m, hai tỷ lệ 21,364 và 0,132 m² (Full).
- BI-148 và BI-149 đạt trên Full. BI-150: các ca file bị khoá đạt; ba ca ổ chậm không giả lập được trên bản đóng gói.

**Kiểm với phần mềm khác (A3), hình tự dựng, 2026-12-25:**
- **File đã ký:** `npm run e2e -- takeoff-signed`. Lưu nối thêm hai lần (thêm tag, bảng, cao độ tầng; rồi sửa và xoá tag): byte cũ còn nguyên, OpenSSL cho chữ ký hợp lệ, mở lại đủ tag, tag đã xoá không sống lại.
- **Bản đã phát hành** (Full 0.2.84, Lite 0.2.85), 8 file mẫu có cột, sàn, dầm, vách, tường, vùng tỷ lệ, bảng: hình trang 1 trùng từng điểm ảnh với bản thử; vẽ chú thích rồi Áp dụng, xoay trang, nén đều giữ nguyên dữ liệu tag. Riêng 0.2.84 thử thêm một file có ảnh lớn để việc nén thật sự ghi lại file. Đọc lại bằng mã bản thử: 51/51 file khớp. Chưa thử gộp, tách, xoá trang bằng bản cũ.
- **Foxit PDF Reader:** tag, bảng, chữ Việt, khung vùng và đoạn tỷ lệ hiện đúng, kể cả trang xoay 90°. Với file ký, Foxit báo "At least one signature has problems", **cùng câu đó với file ký gốc chưa có tag**; chứng thư thử là tự ký. Chưa mở được bảng chữ ký để biết Foxit có coi tag là sửa đổi sau khi ký hay không.

**Lưới corpus (A4), 1.104 file PDF thật, 2026-12-26, chạy từ mã nguồn `52e21b0`:**
- Ba lưới có sẵn (renderer, sidecar, ghi nối): 1.052, 1.053 và 958 `ok`, không file nào xấu đi so với mốc.
- Ba lưới đó không gọi mã ghi tag, nên thêm lưới thứ tư `npm run sweep:takeoff`: ghi tag đếm, sàn, dầm, vách, tường xây, tỷ lệ, vùng, bảng, lưu, mở lại, sửa, xoá. 1.051 `ok`, 0 lỗi mới; phần còn lại là file mã hoá, file pdf-lib không mở hoặc không lưu nổi, trang bé hơn 20 pt và 3 file có trang hỏng (`docs/CORPUS-SWEEP.md`).
- PyMuPDF vẽ 1.061 file đã có tag: ở 1.047 file, nội dung trang đầu và trang cuối y hệt bản gốc và có mực ở ô sàn, ô đếm. 14 file còn lại (xem kỹ các ca đại diện): ô biểu mẫu nằm đè lên chỗ thử, trang quá bé hoặc hỏng, MuPDF không mở được hoặc vẽ quá 60 giây.
- Giới hạn thấy được: trang có `/MediaBox` 0×0 thì tag vẽ ra ngoài trang. Chưa gặp ở bản vẽ thật, chưa sửa.

**Chưa kiểm:** chạy bộ cài trên máy, gỡ cài đặt, Acrobat và Excel, in từ Foxit/Acrobat, chi tiết chữ ký trong Foxit (A3), người bấm tay (A5).

**Lưu ý khi đưa cho người thử:**
- Version trong app là 0.2.85, trùng số với bản Lite **đã phát hành**; phân biệt bằng tên file, hoặc xem menu Công cụ có mục Đếm cấu kiện. **Bản phát hành sau phải từ 0.2.86 trở lên**, không thì máy thử không tự cập nhật.
- Bản Full cài đè Nabu PDF đang dùng, bản Lite cài đè Nabu PDF Lite. Bộ cài chưa ký số nên Windows có thể cảnh báo.
- File có tag tạo bằng bản thử có thể không đọc được nếu định dạng đổi trước khi phát hành; làm trên bản sao.

## 3. Đã chốt với chủ dự án (đừng hỏi lại)

| Điều | Quyết định |
|---|---|
| Thứ tự | Cột, móng trước; sau đó **sàn, tường** |
| Giá | **Miễn phí**, cả nút lẫn hàm |
| Làm tròn | **Từng dòng**, 3 số lẻ, rồi mới cộng |
| Bê tông cột (2026-12-24) | **Đến đáy sàn** theo quy ước công ty (§5c), thay "đến đáy dầm" ngày 2026-12-23; đáy dầm còn là lựa chọn |
| Vách, tường (2026-12-23) | **Vách bê tông trước, tường xây sau**; ra cả m, m² và m³ |
| Cửa (2026-12-23) | Nhập kích thước và số lượng từng loại cửa, **trừ theo từng diện tường/vách** |
| Dầm (2026-12-23) | Phần riêng, làm **ngay sau sàn** |
| Bê tông lanh tô, bổ trụ, giằng (2026-12-28) | **Tùy loại dự án**, ví dụ trộn tại chỗ thì tách riêng: mỗi file một lựa chọn, mặc định tách riêng |
| Trát, sửa góc sàn (2026-12-28) | Làm; cách tính trát lấy theo bảng bóc tay (§5b) |
| Cao trát khai lớn hơn chiều cao tường (2026-12-28) | Lấy chiều cao tường, ghi rõ |
| Giao diện | Thiết kế theo người dùng Nabu; không sao chép giao diện, tên gọi hay định dạng riêng của phần mềm trong hai video tham khảo |

**Đang làm theo đề xuất, chưa được xác nhận riêng:** Q3 (lưu trong chính file PDF). Q4 (có trong bản Lite, trừ phần đọc nhãn dạng nét) đã chốt 2026-12-27.

**Chưa được phép:** phát hành. Push đã làm theo lời chủ dự án ngày 2026-12-27; commit mới sau đó vẫn chờ chủ dự án bảo mới push. Mỗi đợt mới cần chủ dự án bảo làm.

## 4. Mã thật nằm ở đâu

§7 của phương án là kiến trúc **dự kiến**. Thực tế không có loại chú thích mới trong `editor.js`; tag là `/Stamp` chuẩn mang khóa `/NabuTakeoff`.

| File | Việc |
|---|---|
| `desktop/renderer/takeoff-core.js` | Thuần. Đọc nhãn, đếm, gộp, `planSave()`, `summary()`, bảng, dữ liệu xuất |
| `desktop/renderer/takeoff-volume.js` | Thuần. **Nơi duy nhất ra m³**: `quantity()`, `cutZones()`, `byFloor()`, `scaleOf()`, `snap()` |
| `desktop/renderer/takeoff-area.js` | Thuần. Hình học sàn: diện tích, chồng nhau, lỗ, sàn lồng nhau (`nest()`) |
| `desktop/renderer/takeoff-line.js` | Thuần. Đoạn dầm: chiều dài, kéo thẳng, chồng/cắt nhau (`relation()`, `check()`) |
| `desktop/renderer/takeoff-wall.js` | Thuần. Thân vách từ một mép và bề dày, dài theo tim, vách đè nhau (`check()`), đọc ô cửa (`parseDoors()`), danh mục cửa (`catalogue()`) |
| `desktop/renderer/takeoff-slab.js` | Vẽ bao sàn, nhịp dầm và vách bằng chuột; bản nháp là `tg.area`, dầm và vách là nhánh `base.kind` |
| `desktop/renderer/takeoff-store.js` | Đọc/ghi `/NabuTakeoff` trong PDF bằng pdf-lib. `t`: `count` (tag), `table`, `scale`; `set` ở catalog (cao độ tầng, chiều cao dầm, quy tắc, danh mục cửa) |
| `desktop/renderer/takeoff-panel.js` | Bảng điều khiển phần đếm, gọi sidecar, xuất file |
| `desktop/renderer/takeoff-tags.js` | Thẻ "Đã lưu": sửa thuộc tính, đánh dấu điểm, đặt tỷ lệ, bảng. Mọi lần ghi đi qua `mutate(work, base)` |
| `src/takeoff/` | `paths.py` (nét), `shapes.py` (hình khép kín, đầu nét), `labels.py`, `outline_labels.py` (nhãn dạng nét + OCR), `export.py` |
| `api.py` | `/takeoff-scan-bin?page=&what=labels\|shapes\|ends` (một trang mỗi lần), `/takeoff-export` |
| Test | `desktop/test/takeoff-{area,line,wall,brick,core,volume,store,zone}.test.js`, `test_takeoff.py`, `desktop/e2e/takeoff{,-tags,-volume,-slab,-beam,-wall,-brick,-zone}.e2e.js` |

## 5. Đợt 4 — dữ kiện lúc bắt đầu (đợt này đã xong)

Nghiệm thu theo phương án: hình chuẩn sai dưới 0,01% khi đỉnh chính xác; bản vẽ thật lệch tối đa 0,5% chiều dài và 1% diện tích; hình tự cắt bị từ chối.

> Thứ tự dưới đây **đã được thay** bằng thứ tự ở §5b.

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

**Tỷ lệ theo vùng (4e, xong):** `Vol.scaleFor()` chọn tỷ lệ cho từng hình, `Vol.setScale()` gắn vào tag; phép đo mới phải dùng `p.k || tag.k` (BI-159).

**Quy định đã tra** (Phụ lục VI Thông tư 13/2021, bản hợp nhất 37/VBHN-BXD 2026):
- Phần dầm, cột, vách **nằm trong tấm sàn**, cùng mác và không đúc riêng ⇒ đo vào **sàn**. Vậy không trừ cột khỏi diện tích sàn.
- Phần giao cột–dầm ⇒ đo vào **dầm**. Cột nối với tường cùng mác ⇒ đo vào **tường**.
- Bê tông: không trừ lỗ rỗng dưới **0,1 m³**. Khối xây: không trừ khoảng trống dưới **0,25 m²**. Ván khuôn: không trừ lỗ dưới 1 m².

**Ba câu hỏi trước đợt 4 đã có trả lời** (bảng §3).

## 5b. Bảng bóc tay (nhận 2026-12-23) và điều nó đổi

Bảng dự toán của đúng công trình mẫu. Chủ dự án nói số **gần đúng**, sẽ còn điều chỉnh. File là dữ liệu khách, đường dẫn ở README ngoài repo; bảng nằm ở sheet "Công trình", mỗi dòng là số lượng × dài × rộng × cao.

**Đối chiếu:**

| Hạng mục | Bảng tay | App / bản vẽ | Nhận xét |
|---|---|---|---|
| 8 đài cọc | 12,859 m³ | 11,878 m³ | Bảng dùng 3,296 m² cho ĐC-7, là diện tích **lót**; DWG 2,597. Sửa dòng đó thì ra 11,880, app lệch 0,02% |
| Cột từ ±0.000 | 10,382 m³ | 9,279 m³ (tính tay, trừ dầm 450 ở mọi tầng) | Khác **quy ước**: bảng chỉ trừ sàn 120 mỗi tầng, cột chạy qua dầm |
| Sàn tầng 3, 4 (chưa trừ lỗ) | 77,19 và 76,24 m² | Cộng theo kích thước ghi trên bản vẽ ra đúng hai số này | Dùng làm đáp án cho phần sàn |
| Ô thang tầng 3, 4, tum | rộng 2,265 m | 2,015; 2,015; 2,000 m | Bảng dùng số của tầng 2; sàn thiếu khoảng 0,324 m³ |
| Dầm mái | DM-1, DM-2 mỗi loại 1 dầm, ghi 22x35 | Bản vẽ có DM-1 đến DM-4, 220x400, thống kê 4/2/1 | Có thể do khác phiên bản bản vẽ; cần hỏi |

**Cách người bóc làm, app phải theo được:**
- **Sàn:** diện tích phủ bì × chiều dày, trừ từng lỗ; không trừ cột. Trừ cả lỗ kỹ thuật 0,025 m³ dù quy định cho bỏ qua lỗ dưới 0,1 m³, nên app trừ mọi lỗ người dùng vẽ và không tự bỏ. Chu vi cũng được dùng (ván khuôn bo sàn 37,96 m).
- **Dầm:** dài thông thủy giữa mặt cột × rộng × (cao − chiều dày sàn).
- **Tường:** mỗi diện tường một dòng (tầng, trục, dài, dày, cao), ngay dưới là các dòng trừ cửa theo mã. Chiều cao đổi theo diện: 3,15 khi có dầm 450 phía trên, 3,48 khi chỉ có sàn. Cùng diện đó dùng lại cho m² trát một hoặc hai mặt.
- **Thành bể bê tông:** dài theo tim × dày × cao. Vách khép kín phải đo theo tim, đo mép ngoài thì tính trùng góc.

**Quy ước cột và dầm phải đi thành cặp.** Cột đến đáy dầm thì dầm đo suốt qua cột; cột đến đáy sàn thì dầm đo thông thủy. Trộn hai kiểu thì thừa hoặc thiếu phần nút, khoảng 1,10 m³ ở công trình này. Tùy chọn `slab` hiện có tính cột đến **mặt** sàn, nên cộng với sàn phủ bì là tính trùng phần cột trong sàn. **Đề xuất đã đổi sau khi có quy ước công ty, xem §5c.**

**Nhiều tỷ lệ một trang tụt ưu tiên.** Mọi mặt bằng cần đo trong hai bộ đều chỉ có một tỷ lệ; hai mặt bằng trên một tờ cũng cùng 1:100. Trộn tỷ lệ chỉ gặp ở tờ chi tiết (kiến trúc trang 52, 53 theo chữ ghi) và hình cắt nhỏ cạnh mặt bằng kết cấu. Chủ dự án bảo làm 2026-12-25, đã xong.

**Nghiệm thu 4e (đạt 2026-12-25, kiến trúc trang 52):** mặt bằng 1/50 theo kích thước ghi 5500 × 3890 = 21,395 m², đo 21,364; chi tiết 1/25 cạnh nó 570 × 230 = 0,131 m², đo 0,132; cạnh 570 ra 0,570 m.

**Hồ sơ mẫu chưa thấy vách bê tông** ngoài thành bể: bảng không có dòng vách, các mặt bằng kết cấu trang 16–22 không có vách. Cần một hồ sơ có vách (nhà có thang máy hoặc tầng hầm) để nghiệm thu phần đó.

**Thứ tự (đã duyệt 2026-12-24):** 4a sàn (**xong**) → 4b dầm (**xong**) → 4c vách bê tông, kèm danh mục cửa (**xong**) → 4d tường xây (**xong**), lọc theo lớp CAD (**xong**) → 4e nhiều tỷ lệ (**xong**; không làm X/Y riêng: không hồ sơ mẫu nào cần, và đoạn kiểm đã phát hiện bản vẽ bị kéo méo).

**Nghiệm thu 4a (đạt 2026-12-24: 73,987; 77,187; 76,248 m²):** diện tích phủ bì tầng 2/tum 73,98; tầng 3 77,19; tầng 4 76,24 m², lệch tối đa 1%; lỗ thang và lỗ kỹ thuật theo kích thước ghi trên bản vẽ; hình tự cắt, lỗ lòi ra ngoài hoặc chồng nhau bị từ chối; thiếu chiều dày thì "chưa tính".

**Nghiệm thu 4b (2026-12-24),** bấm chuột trong app trên ba mặt bằng, tổng dài từng mã so với bảng tay:

| Tầng | Khớp (lệch tối đa 0,02 m mỗi mã) | Lệch |
|---|---|---|
| 2 | Cả ba mã; 3,549 m³ so với 3,5487 | không |
| 3 | 9 trên 12 dòng; 4,297 m³ so với 4,3002 | D3-7: 8,75 so với 8,25. D3-8: 1,67 so với 1,89 (bảng gồm cả bề rộng 0,22 của D3-7). D3-2A: 11,91 so với 12,165 (phần 0,265 đã nằm ở D3-10, bảng tính hai lần) |
| 4 | 7 trên 10 dòng; 4,472 m³ so với 4,5597 | D4-2: 23,80 so với 24,52. D4-6: 1,67 so với 1,89 và D4-8: 1,67 so với 2,11 (bảng gồm cả bề rộng dầm kia) |

Các dòng lệch đều là app đo đúng khoảng giữa hai mặt trên bản vẽ; **cần người bóc xác nhận**. Tầng tum và mái chưa đo.

**Nghiệm thu 4c (2026-12-25).** Chưa có hồ sơ nào có vách, nên mới đối chiếu được phần **hình học**:

| Đáp án | App |
|---|---|
| Thành bể ở bảng tay, tim 7,8 × 0,2 × 1,85 = 2,886 m³ (hình tự dựng, hai bộ mẫu không có trang bể) | 2,886 |
| Chữ L phủ bì 5,0 × 3,0, dày 200, cao 3,48, hai cửa 900x2200: 23,184 m²; 4,637 m³ | đúng, bấm mép ngoài hay mép trong |
| Lõi kín phủ bì 2,6 × 2,4, tim 9,2 m; hai cửa 1000x2300: 5,483 m³ | đúng, cả trang xoay 90 |
| Nét thật trong bộ kiến trúc (tường 110 thay cho vách): hộp kỹ thuật tim 1,415 m; đoạn thẳng 3,530 m | 1,414; 3,530 |

**Trước khi phát hành phần vách vẫn cần một hồ sơ có vách** (thang máy hoặc tầng hầm) kèm bảng bóc tay.

**Đối chiếu trát (BI-164, 2026-12-28).** Hai lớp: đưa kích thước của bảng vào phép tính của app; và bấm chuột trong app trên hai mặt bằng tường xây (kiến trúc trang 20, 21), khai cửa theo bảng.

| Phần | Bảng tay | App | Nhận xét |
|---|---|---|---|
| Phép tính, từng diện tường | 65 diện | 61 khớp tới 0,001 m² | Bốn diện còn lại ở dưới |
| Đo mặt ngoài tầng 1–4, 13 diện | 79,397 m² | 79,329 m² (−0,09%) | Từng diện lệch tối đa 0,026 m² |
| Dài má của 16 loại cửa | | Cửa đi mặt ngoài khớp ba cạnh; cửa sổ khớp khi cộng cạnh dưới | Bảng nhân bề rộng 0,235 (gồm vữa), app nhân 0,22: thấp hơn 6,4% |

Bốn diện không khớp: hai mảnh hồi mái dốc (lỗ thông gió cao hơn mảnh tường, app không ra số); một tường kho cao 1,59 trừ cửa cao 2,2 (app không ra số); một tường kho trát hai mặt mà bảng chỉ trừ cửa một mặt (bảng hơn 2,16 m²).

**Cần người bóc xác nhận,** app không tự kết luận bảng sai:
1. Bảng không có dòng trát mặt trong tường biên trục 1 và 2, trong khi có trát cột nằm giữa các tường đó. Ước chừng 230 m² ở tầng 1–4, đã bớt phần nằm trong chu vi WC và sân giặt.
2. Hộp kỹ thuật: dài 3,05 đã là hai mặt của tường 1,525, bảng lại nhân 2. Tầng 1 cũng vậy (2,24). Có thể thừa khoảng 33 m².
3. Tầng 3 trục A: bảng ghi S4 cho tường 1,96 và D3 cho tường 3,53; bản vẽ vị trí cửa là D3 và S3. Thừa 0,54 m² mỗi mặt.
4. Cửa đi trong nhà: bảng tính má cả cạnh dưới (11,7 m dài, khoảng 1,3 m²).

Chưa so được tổng trát trong nhà: bảng tính WC theo chu vi phòng, app tính theo từng tường. Tầng 2 không kể tường biên ra 97,02 so với 96,73 m², nhưng đó là các khoản bù trừ nhau, không phải bằng chứng khớp.

**Trần cao hơn đáy dầm:** bảng trát tới 2,9 m cho cả tường dưới dầm chỉ cao 2,85. App trước đây không ra số; chủ dự án chốt 2026-12-28: lấy chiều cao tường, có ghi chú (BI-164 luật 2).

**Nghiệm thu 4d (2026-12-25).** Phép tính khớp bảng tay ở các dòng đã thử bằng số nhập; đo chuột trên mặt bằng tường xây thật (kiến trúc trang 20):

| Diện tường | Bảng tay | App |
|---|---|---|
| Tầng 1 trục D, dày 220, cao 3,6 − 0,45, trừ một cửa đi và một cửa sổ | dài 5,04 m; 2,721 m³ | 5,042 m; 2,722 m³ |
| Tầng 2 trục C, dày 110, cao 3,3 − 0,45, trừ một cửa; phải chọn lớp tường mới bấm được | dài 5,04 m; 1,362 m³ | 5,063 m; 1,369 m³ (nét tường trên bản vẽ lấn 21 mm vào tường biên) |

## 5c. Quy ước bóc tách của công ty (nhận 2026-12-24)

Gói tài liệu của một bộ công cụ bóc khối lượng trên AutoCAD do chủ dự án gửi; đường dẫn ở ghi nhớ `boc-khoi-luong-plan`. Chỉ lấy **quy tắc**, không chép mã. Nguồn gốc nhất là file Excel quy ước tính toán; các file quy tắc theo cấu kiện ghi thêm quyết định từng dự án. Gói **không có bản vẽ**, nên vẫn thiếu hồ sơ có vách để nghiệm thu.

| Câu hỏi | Quy ước công ty | Áp vào Nabu |
|---|---|---|
| Cột/vách cùng mác với dầm sàn | Cao cột trừ dày sàn; dầm trừ sàn, trừ cột; sàn tính đủ | Thêm "đến đáy sàn", **đã làm mặc định** (chủ dự án đồng ý 2026-12-24) |
| Cột/vách khác mác | Bê tông cột từ sàn đến sàn; sàn trừ tiết diện cột | Lựa chọn thứ hai. Chọn cách này thì sàn **phải** trừ cột, không được để cả hai cùng tính |
| Dầm × dầm | Cao hơn chạy suốt → rộng hơn → phương X | Người dùng vẽ đoạn thông thủy; app cảnh báo hai đoạn dầm chồng nhau |
| Dày sàn | Mặt cắt chi tiết trước, rồi ghi chú trên mặt bằng | Người dùng nhập; hướng dẫn nêu thứ tự này |
| Sàn nhiều chiều dày | Sàn chính bao toàn khối; sàn phụ cộng thêm diện tích × (dày phụ − dày chính), có thể âm | Vùng sàn phụ nằm trong sàn chính |
| Lỗ mở | Trừ mọi lỗ, không đặt ngưỡng; ô có dấu X là lỗ, dừng ở mép dầm | Đúng như §5b |
| Cửa trên vách | Vách tính **liền qua ô cửa** rồi trừ từng ô; phần trên cửa thuộc vách, không phải dầm | Dài vách đo qua cửa; trừ rộng × cao × dày × số cửa |
| Cửa trên tường xây | Dài gồm đoạn qua cửa, cao trừ dầm hoặc sàn phía trên, trừ ô cửa, trừ lanh tô, bổ trụ, giằng | Như vách, thêm ô trừ bê tông chiếm chỗ |
| Thiếu số | Không tự điền | Đúng BI-153. Bộ công cụ kia có ngoại lệ giả định cửa thang cao 2,3 m; Nabu **không** theo, thiếu thì "chưa tính" |
| Trước khi vẽ | Khai loại, tiết diện/chiều dày, mác, tầng rồi mới đo | Màn hình đo sàn, dầm, vách đi theo thứ tự này |
| Ô Cao trong Excel | Ghi phép tính, ví dụ `=0.45-0.12` | File xuất để công thức, người kiểm thấy số gốc |

**Vì sao đổi mặc định của cột:**
1. Bảng bóc tay và quy ước công ty làm giống hệt nhau (cột 15,94 − 5 × 0,12; dầm thông thủy × (h − 0,12); sàn đủ).
2. "Đến đáy dầm" **sót bê tông khi cột rộng hơn dầm**: phần cột nằm trong chiều cao dầm nhưng ngoài bề rộng dầm không thuộc về ai. Cột 400x400 gặp dầm rộng 220, cao 450, sàn 120: sót 0,024 m³ mỗi nút; cột 600x600 với dầm 300: 0,059 m³. Hồ sơ mẫu không lộ ra vì cột và dầm cùng rộng 220. Mã của đợt 3 từng bị lỗi này.
3. Tổng không đổi khi cột và dầm rộng bằng nhau; chỉ đổi phần nào nằm ở dòng cột, phần nào ở dòng dầm.

Mặt trái: Thông tư 13/2021 xếp phần giao cột–dầm cùng mác vào **dầm**. Giữ "đến đáy dầm" làm lựa chọn cho hồ sơ phải theo đúng câu chữ đó. "Đến mặt sàn" chỉ đúng khi khác mác và sàn có trừ cột.

**Dầm mái:** mặt cắt chi tiết, bảng thống kê và nhãn mặt bằng đều ghi cao 400, nên dùng 220x400; bảng tay ghi 22x35 và tính DM-1 theo cao 450.

**Nghiệm thu vách khi chưa có hồ sơ:** hình tự dựng có đáp án tính tay (đoạn thẳng, chữ L, lõi kín có hai cửa) và thành bể ở bảng bóc tay (7,8 × 0,2 × 1,85 = 2,886 m³). Vẫn cần một hồ sơ thật trước khi phát hành phần vách.

**Tường xây (4d)** dùng lại cách vẽ, phép soi đè nhau và danh mục cửa của vách; chi tiết ở BI-157. Trát là đầu mục riêng từ 2026-12-28 (BI-164), theo cách tính của bảng bóc tay.

## 6. Đợt 5, 6

- **Đợt 5 (tìm hình tương tự):** có cổng quyết định, tìm được ≥ 95% và đúng ≥ 90% trên bản vẽ thật, không đạt thì dừng. Đã tụt ưu tiên: trên hồ sơ mẫu, đếm theo kích thước đã đủ. Hỏi lại trước khi làm.
- **Đợt 6 (bản quét):** chưa có hồ sơ quét nào để thử. Xin file trước.

## 7. Nợ và giới hạn đã biết

- **Đã có bảng bóc tay (gần đúng)**, đối chiếu ở §5b. Các số đợt 3 được chọn trước khi có bảng: chiều dày đài 700, cao độ và dầm 450 là số chọn để thử.
- Mới thử trên **một** công trình nhỏ của một đơn vị. Chưa có hồ sơ Revit hay nhà cao tầng.
- Ghép trang bằng v0.2.86 hay phần mềm khác thì không biết cột đến từ file có sàn, dầm khác (BI-162 chỉ canh các lối ghép của bản mới).
- Mỗi tầng một chiều dày sàn, một chiều cao dầm. Cột khác thì nhập thẳng chiều cao.
- Sàn: sửa cạnh chung thì phải sửa cả hai sàn, app chỉ nhắc (BI-154).
- Dầm: chỉ nhịp thẳng, dầm dốc ra chiều dài hình chiếu, app không tự biết dầm nào chạy suốt (BI-155).
- Vách: đoạn thẳng, không có vách cong; ván khuôn chưa kể hai đầu vách và mép sàn trong lòng giếng thang; vách nhiều tầng có cửa để một dòng; cửa không gắn vị trí trên bản vẽ (BI-156).
- Tường xây: không có tường cong; tường nằm một phần dưới dầm, một phần dưới sàn thì vẽ hai diện (BI-157).
- Trát: chưa gồm cột, dầm, trần, vách bê tông; dài đo theo tim (BI-164). Đã đối chiếu với bảng bóc tay (§5b): mặt ngoài khớp, tổng trong nhà chưa so được. Tường hồi mái dốc chưa làm được (chỉ có chiều cao đều).
- Nhiều tỷ lệ: app không tự biết hình nào khác tỷ lệ, quên khoanh vùng thì ra số sai; vùng chỉ là chữ nhật; không có X/Y riêng (BI-159).
- Một lần, khi ba app chạy cùng lúc, việc đọc đầu nét trang kết cấu chưa xong sau 60 giây; năm lượt chạy lại không gặp nữa, chưa rõ nguyên nhân.
- Cảnh báo "trang quá nhiều nét nên chỉ đọc được một phần" lúc đặt tỷ lệ chưa có ca thử.
- `sign-append.test.js` thỉnh thoảng đỏ khi chạy song song, chạy một mình thì đạt. Không liên quan phần này.

**Trước khi phát hành** (chia việc ở §2b phần A): build lại sidecar (Python đã đổi ở đợt 1–3 và 4d); thử bản đóng gói, cả Full và Lite; lưới corpus (đạt 2026-12-26, §2c); mở và in file bằng Acrobat; mở CSV bằng Excel trên Windows vùng Việt Nam. File đã ký có tag, bản Nabu đã phát hành và Foxit Reader: đã đạt (§2c).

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
