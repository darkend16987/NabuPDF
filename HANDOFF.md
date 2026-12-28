# Handoff — Nabu PDF

> Bàn giao trạng thái để tiếp tục ở session/máy khác. Đọc kèm:
> [DESIGN.md](DESIGN.md) (kiến trúc), [ROADMAP.md](ROADMAP.md) (tiến độ chi tiết),
> [SETUP.md](SETUP.md) (dựng môi trường).

_Cập nhật: 2026-12-29 · Full v0.2.87 (bóc khối lượng: trát, lanh tô, sửa góc sàn; ngay dưới) · Lite đang ở v0.2.86_

> **v0.2.87 — Bóc khối lượng: trát tường xây, bê tông lanh tô tùy dự án, sửa góc sàn, tách và ghép file giữ đúng số** (2026-12-29; nhánh `claude/vietnamese-ocr-ai-iSvwV`)
> Sổ bất biến **BI-153, BI-154** (bổ sung), **BI-162, BI-163, BI-164**. Bàn giao chi tiết: `docs/plans/active/HANDOFF-boc-khoi-luong.md`. **Đổi `src/pdf/split.py` ⇒ sidecar Full build lại; Lite chưa phát hành bản này, khi phát hành phải build lại sidecar Lite.**
> Trát đã đối chiếu với bảng bóc tay (§5b của file trên): 61/65 diện cùng số, mặt ngoài đo trên bản vẽ lệch −0,09%.
> **Kiểm trước phát hành (`2161e03`):** JS 86/86 · Python 34/34 · lưới corpus nửa sidecar không file nào xấu đi so với mốc · 20 kịch bản e2e đạt trên chính `win-unpacked` đã đóng gói · `latest.yml` công khai trùng bản dựng. Chưa cài thử bằng bộ cài và chưa thử tự cập nhật từ v0.2.86.
> ⚠️ **Còn mở:** chưa có người bóc tách dùng thử trên công trình thật; tổng trát trong nhà chưa so được; vách bê tông chưa có hồ sơ đối chiếu; chưa mở bằng Acrobat và Microsoft Excel. v0.2.86 mở file của bản này vẫn đọc được tag, nhưng ghi lại thì mất phần khai trát và lựa chọn lanh tô.

> **v0.2.86 — Bóc khối lượng trên bản vẽ PDF, Excel cho so sánh bản vẽ, ba sửa lỗi mở file/hiển thị** (2026-12-27; nhánh `claude/vietnamese-ocr-ai-iSvwV`)
> Sổ bất biến **BI-148…BI-161**. Bàn giao chi tiết và việc còn lại: `docs/plans/active/HANDOFF-boc-khoi-luong.md` §2b. **Đổi `*.py` ⇒ sidecar đã build lại.** Phát hành bản Full trước, rồi **Lite v0.2.86 cùng ngày** từ cùng mã nguồn (kênh `NabuPDF-Lite-Releases`); Lite không đọc nhãn dạng nét, app báo và chỉ sang đếm theo hình.
> ⚠️ **Còn mở:** chưa có người bóc tách dùng thử trên công trình thật; vách bê tông chưa đối chiếu hồ sơ có vách; chưa mở bằng Acrobat và Microsoft Excel. Từ bản này, định dạng tag trong PDF đã ra tay người dùng: đổi phải đọc được file cũ.

> **So sánh bản vẽ: Xuất Excel có ảnh A/B và diễn giải (BI-160)** (2026-12-26; phát hành trong v0.2.86)
> Lưới: `test_compare_export_xlsx.py` · `npm test -- compare-excel` · `npm run e2e -- compare-excel`. ⚠️ **Còn mở:** chưa mở file bằng Microsoft Excel (máy này chỉ có LibreOffice). Bộ cài thử `thu-ac130e0` (Full và Lite) đã dựng 2026-12-26, đạt e2e trên bản đóng gói: `docs/plans/active/HANDOFF-boc-khoi-luong.md` §2c.

> **Sửa lỗi hiển thị và mở file (BI-148, BI-149, BI-150)** (2026-12-22; phát hành trong v0.2.86)
> **BI-148** PDF Illustrator/Photoshop: hình Overlay trắng xoá, gradient bị ngắn · **BI-149** mở file khi Nabu đang thu nhỏ ra cửa sổ trống · **BI-150** ổ đĩa chậm/file bị khoá để lại tab trống không báo gì. Lưới mới: `npm run e2e -- blend-groups open-minimized open-slow`.
> ⚠️ **Còn mở:** cả ba chưa thử trên bản đóng gói; BI-148 chưa in thử ra giấy; BI-150 chưa thử với NAS thật bị ngắt. `e2e` `i18n` và `recovery` từng đỏ khi chạy song song với bộ khác, xanh khi chạy riêng: đừng chạy song song.

> **Nabu PDF Lite v0.2.85 — bản KHÔNG OCR, app riêng, kênh phát hành riêng** (2026-12-09; nhánh `claude/vietnamese-ocr-ai-iSvwV`)
> Sổ bất biến **BI-147** (`docs/REGRESSION-GUARD.md`) · commit sidecar `fd8350b` + commit giao diện/Electron · bản Full **vẫn là v0.2.84** (không phát hành lại). Lite = cùng cây mã, khác ở sidecar không OCR (`sidecar.spec` LITE), `desktop/electron-builder-lite.yml`, UI ẩn OCR/Bóc tách (`renderer/edition.js`, `help.js` `LITE_RULES`); **giữ Dịch AI**. Repo phát hành riêng `darkend16987/NabuPDF-Lite-Releases` (tuyệt đối không dùng chung repo với Full: `app-update.yml` nằm trong bộ cài). Dựng/phát hành: `desktop/RELEASE.md` mục "Bản Lite".
> **Đo:** bộ cài Lite 235 MB (Full 585 MB) · chạy thử CHÍNH `win-unpacked` đã đóng gói: `/health ocr=false`, `POST /ocr`=501, `data-edition=lite`, nút OCR ẩn, badge "Engine: sẵn sàng" · JS 75/75 · Python 32/32 · `npm run e2e -- lite` (kèm đối chứng Full) đạt · đột biến edition 10/10, help 4/4. Trang chủ: phần tính năng rút từ 25 thẻ còn 9 thẻ một dòng; thêm nút tải bản Lite.
> ⚠️ **Còn mở:** chưa bấm tay bản cài Lite (cài/gỡ, EN từng màn); mục menu Explorer của Lite (`NabuCombineLite`) và Full cùng tồn tại trên một máy chưa thử; băng "Mới" trên trang chủ còn nói về v0.2.77 (có từ trước); `package.json` đã là 0.2.85 nên lần phát hành Full kế tiếp nên lấy 0.2.86.

> **v0.2.84 — Bảo vệ file đã ký số, ghi file nguyên tử, nút Hủy cho Nén/Tách/Đánh số, sidecar bền hơn** (2026-11-24; nhánh `claude/vietnamese-ocr-ai-iSvwV`; 53 commit từ v0.2.83).
> Sổ bất biến **BI-120…BI-146** (`docs/REGRESSION-GUARD.md`); bàn giao chi tiết ở `docs/HANDOFF-2026-11-22-signed-save-atomic.md`. **Đổi `*.py` ⇒ sidecar ĐÃ build lại** (marker = `75f61089`).
> **Ký số:** hỏi trước khi ghi đè/ký lên file đã ký (BI-127/132/135); **Lưu nối thêm** + **Ký nối thêm** giữ chữ ký cũ (BI-128…133, OpenSSL chấm; Foxit đã đối chiếu); chữ ký có dấu tiếng Việt (BI-134); chip cảnh báo lúc bắt đầu sửa (BI-146).
> **Dữ liệu:** mọi đường ghi PDF/xuất/autosave nguyên tử (BI-136/137/145); khe phục hồi xoá xong mới đóng cửa sổ (BI-142); ẩn trang dọn đối tượng gốc khỏi file (BI-143); pdf-lib không còn cắt cụt stream có `/Length` gián tiếp (BI-120).
> **Sidecar:** nén/tách/đánh số/ghi nối chạy trong tiến trình con (hết segfault giết engine, trần 10–30 phút), tự dựng lại engine sau khi chết (trần 3 lần/5 phút), nút Hủy (BI-121…126, 138…140), câu lỗi tiếng Việt cho PDF hỏng (BI-125).
> **Kiểm trước phát hành (HEAD `1fc01f0`):** JS 74/74 · Python 30/30 · quét corpus pdf-lib + sidecar + ghi nối: không file nào xấu đi so với mốc · ký / ký nối thêm: OpenSSL 12/12 + 4/4 · e2e Electron 16/16 (sau khi dọn worker mồ côi).
> ⚠️ **Còn mở:** chưa chạy thử bản cài đặt đóng gói; ký bằng token USB thật chưa thử (test dùng OpenSSL thay token); chip chưa nhìn bằng mắt ở VI/EN; `src/test-hooks.js` vẫn nằm trong gói (chỉ chạy khi có `NABU_TEST_HOOKS`); worker có thể mồ côi nếu sidecar chết đột ngột giữa lúc worker kẹt.


> **v0.2.83 — Sửa chữ / Tìm & Thay giữ đúng font gốc khi tên font trong PDF là `CIDFont+Fn`** (2026-11-20; nhánh `claude/vietnamese-ocr-ai-iSvwV`).
> Sổ bất biến **BI-21** (thêm bậc 2b) — đọc trước khi sửa `/edit-text` · commit `ced1d69` · memo `docs/RESEARCH-2026-11-20-edit-text-font-subset-gap.md` ·
> **Đổi `api.py` + `src/pdf/fonts.py` ⇒ sidecar ĐÃ build lại.**
> **Lỗi (file khách `0. TH.pdf`):** Tìm & Thay thành chuỗi chữ hoa có `Ề`/`Ố` làm cả dòng đổi sang DejaVu Sans Bold (22 chỗ: 11 DejaVu + 11 Times). **Không phải hồi quy** —
> DejaVu ở cả 8 phiên bản v0.2.34→v0.2.82: bậc 1 tra font cài theo TÊN span (`CIDFont+F1` không khớp họ nào), bậc 2 từ chối subset thiếu glyph, bậc 3 rơi DejaVu.
> **Sửa:** bậc 2b — tra font cài theo tên nằm TRONG chương trình font nhúng (`_embedded_font_name`), vẫn kiểm glyph trước khi nhúng; đứng sau bậc 2 nên các ca đang chạy không đổi.
> Kiểm: Python 26/26 (`test_edit_text_font.py` 8→13 ca) · JS 56/56 · đột biến 4/4 · `0. TH.pdf`: 22/22 Times New Roman Bold đúng cỡ gốc, mực in vùng cố định lệch 0.0 %.
> ⚠️ **Còn mở:** chưa bấm tay trong app Electron; máy không cài họ font đó vẫn rơi DejaVu (chủ ý BI-21); `/translate-pdf` cùng cách chọn font, chưa đo.

> **v0.2.82 — Sửa chữ / Tìm & Thay trên PDF AutoCAD không còn để chữ cũ dưới chữ mới** (2026-11-18; nhánh `claude/vietnamese-ocr-ai-iSvwV`).
> Sổ bất biến **BI-119** — đọc trước khi sửa `/edit-text` · commit `8c9ecd0` · **Đổi `api.py` ⇒ sidecar ĐÃ build lại** (marker = `8c9ecd04`).
> **Lỗi:** file xuất từ AutoCAD ("plot text as geometry") vẽ mỗi glyph thành nét vector và giữ chữ thật ở render mode 3 (vô hình). `/edit-text` chỉ xoá lớp vô hình
> (BI-23: redaction chỉ lấy chữ) nên chữ mới **đè lên** chữ cũ còn nhìn thấy. **Sửa:** `_erase_outlined_glyphs` (bước 0b) — chỉ với span là chữ vô hình, xoá các nét `f`
> cùng màu chữ nằm trong hộp span bằng MỘT redact rect hợp nhất; trang chữ thật đi đúng đường cũ. Không tô nền (sẽ che đường kẻ).
> Kiểm: Python 26/26 (có `test_edit_text_outlined.py` mới, 6 ca theo điểm ảnh) · JS 56/56 · đột biến 5/5 · file khách `CT3_Thang bo-thang may thap.pdf`: Ctrl+H
> `T.K.B.V.T.C → T.K.K.T` ⇒ 7 trang AutoCAD mực chữ cũ 470→0, 0 điểm ảnh lệch ngoài vùng sửa, 44 trang Revit y hệt từng điểm ảnh.
> ⚠️ **Còn mở:** chưa bấm tay trong app Electron (chỉ gọi thẳng sidecar); `/translate` cùng cách redact **chưa** áp; PDF quét có lớp OCR vô hình trên ảnh (không có nét vector để xoá);
> nét outline lệch hộp lớp chữ > 1.5 pt ngang không bị xoá.

> **v0.2.81 — Núm xoay hộp chữ + sửa style nhiều hộp chữ cùng lúc** (2026-10-30; nhánh `claude/vietnamese-ocr-ai-iSvwV`).
> Kế hoạch: `docs/PLAN-2026-10-30-text-rotate-multiedit.md` · sổ bất biến **BI-117** (núm xoay) + **BI-118** (nhiều hộp) — đọc trước khi sửa ·
> **Không đổi `*.py`** ⇒ sidecar KHÔNG build lại (marker `0dc20cfb`, `check-sidecar-fresh.js`: OK). 2 commit tính năng:
> 1. **Đợt A (BI-117)** — núm tròn trên đầu MỘT hộp chữ: kéo = xoay tự do (Shift 15°, Esc huỷ), ô Xoay chạy theo. Tâm xoay = **tâm raster**
>    (`textRotateCenter`, BI-110), không phải tâm hộp (dùng tâm hộp ⇒ góc kéo lệch 3–6°). Không đổi mô hình lưu / bake / codec; không cho `_foreign`.
> 2. **Đợt B+C (BI-118)** — Ctrl+click chọn nhiều hộp (đã có) rồi cỡ chữ, font, B/I/U, Xoay / +90°, cả bảng Định dạng, Viền, Xoá định dạng, Nền áp lên
>    **mọi hộp chữ đang chọn**, một bước undo. Qua helper `textTargets` / `forTextTargets` (editor.js, ngay sau `selAnnots`). Nhóm lẫn loại: chỉ hộp chữ nhận
>    điều khiển chữ; hiện/ẩn điều khiển theo `GROUP_CTLS`; Sắp xếp theo trang xám khi 2+ hộp. **Không tách commit refactor B0** (xem ghi chú BI-118).
> Kiểm: JS 56/56 · Python 25/25 · `test:multiedit` 76 ý (mới) · đột biến 8/8 (Đợt A) + 15/16 (Đợt B+C; M8 tương đương hành vi) · probe app thật 49/49 (núm xoay) +
> 23/23 (nhiều hộp) — file đã lưu khớp màn hình (xoay: ≤ 1 pt sau khi trừ độ lệch DOM–raster của ca đối chứng 0°; nền+viền: 0,00 pt).
> ⚠️ **Còn mở:** chưa test **Acrobat / Foxit**; `/Rotate` 180/270 chưa e2e; chưa có kéo khung chọn / Ctrl+A; bảng không có trạng thái "hỗn hợp"; chưa đo hiệu năng nhóm vài chục hộp;
> ô **Xoay** vẫn không chặn `_foreign` (nghi mất góc khi mở lại FreeText của phần mềm khác — chưa tái hiện); hộp có `opacity` < 1 thì núm cũng mờ.
> Script probe / đột biến nằm ngoài repo (cần gói `ws`; xem "Cách kiểm cho lần sau" trong BI-117 / BI-118).

> **v0.2.80 — Xoay / lật ảnh chèn** (2026-10-24; nhánh `claude/vietnamese-ocr-ai-iSvwV`).
> Kế hoạch: `docs/PLAN-2026-10-23-image-rotate-flip.md` · sổ bất biến **BI-116** (đọc mục đó trước khi sửa) · **Không đổi `*.py`** ⇒ sidecar KHÔNG
> cần build lại. 6 commit (kế hoạch + bước 1–5) + 1 commit ghi sổ:
> 1. hình học thuần ở `annot-geom.js` (`imageCorners`/`imageCm`/`imageBounds`/`imageOp`/`resizeRotated`/`rotateDragAngle`…);
> 2. mã hoá `rot`/`flipH`/`flipV` trong `/NabuData` (chỉ khi có) + `Áp nhiều trang` giữ chúng;
> 3. bake: `/AP` của ảnh xoay/lật + đường phẳng dùng chung một ma trận (không rasterise lại; ảnh chưa chạm **byte y hệt** HEAD cũ ở 16 tài liệu mẫu);
> 4. overlay + **núm xoay chuột** (Shift 15°, Esc huỷ) + resize ảnh đang xoay;
> 5. **menu chuột phải**: Xoay trái/phải 90°, Lật ngang/dọc, Đặt lại — nhiều ảnh thì mỗi ảnh quanh tâm riêng, một bước undo; help + i18n;
> 6. probe end-to-end (không có commit): render lại file đã lưu bằng pdf.js khớp pixel với overlay, gồm trang `/Rotate 90`, JPEG, Áp nhiều trang,
>    sao chép-dán, mở lại file và sửa tiếp;
> 7. ghi sổ (BI-116 + ma trận §5 + file này).
> Lựa chọn của chủ dự án: núm chuột + menu chuột phải, **không** có ô nhập góc; xoay tự do (Shift = 15°); nhiều ảnh ⇒ mỗi ảnh quanh tâm riêng.
> Kiểm: JS 55/55 · probe app thật 32/32 (bước 4) + 40/40 pixel (bước 5) + 55/55 end-to-end (bước 6) · đột biến toàn bộ bị bắt.
> ⚠️ **Còn mở / việc để lại:** chưa test **Acrobat / Foxit** (mới đo bằng pdf.js) · `/Rotate` 180/270 và đường bake **che** chưa chạy e2e (đã có lưới đơn vị) ·
> stamp ngoài (`_foreign`) không xoay được, chưa có file mẫu · bản Nabu **cũ** mở file có ảnh xoay sẽ mất xoay khi sửa lại · chưa test tay tiếng Anh
> cho 3 nhãn menu mới · chưa có phím tắt / hít về 0° / đổi `cursor` tay nắm theo góc. **Sidecar KHÔNG build lại** (marker vẫn `0dc20cfb`, đã chạy
> `check-sidecar-fresh.js`: OK).
> Script probe/đột biến nằm ngoài repo (cần gói `ws`; xem "Cách kiểm cho lần sau" trong BI-116).

> **v0.2.79 — Thanh menu gốc gương thanh công cụ + bảng Định dạng hộp chữ đầy đủ + Căn lề / Gạch ngang cho Sửa nội dung** (2026-10-13).
> Review & kế hoạch: `docs/REVIEW-2026-10-12-menu-bar.md`, `docs/RESEARCH-2026-10-12-text-format-panel.md` (P1–P8 xong hết). Sổ bất biến
> **BI-105…BI-115**. **Có đổi `*.py`** (`api.py` `/edit-text`) ⇒ **sidecar build lại** (marker `0dc20cfb`, smoke exe OK).
> 1. **BI-105** menu gốc đi qua cùng cổng với thanh công cụ (bản quyền / trạng thái) và là gương của nó: thêm Công cụ / Xuất, đủ lệnh Trang.
> 2. Bảng Định dạng hộp chữ: **BI-106** căn đều màn hình giãn đúng dòng file giãn (trước lệch tới 182 pt) · **BI-107** thu gọn/mở rộng
>    (nhớ theo máy) + ô Bề rộng khung · **BI-108** Ký tự đặc biệt, Đặt làm mặc định / Xoá định dạng · **BI-109** Viền khung + Sao chép /
>    Dán định dạng (Ctrl+Shift+C/V) · **BI-110** hộp xoay: màn hình xoay quanh tâm raster như file (lệch 14,7 → ≤0,6 pt) · **BI-111** đổi
>    kiểu lúc gõ không còn biến hộp thường thành hộp cố định 254–310 pt.
> 3. **BI-112** ô Cỡ nhãn cho mũi tên + đường đo · **BI-113** ô Nét đổi được độ dày đường đo (trước: im lặng không đổi).
> 4. Sửa nội dung: **BI-114** Căn trái/giữa/phải (trong khoảng của đoạn gốc, theo chiều dòng — giữ mép phải cột số tiền) + Gạch ngang;
>    không chọn ⇒ y hệt trước · **BI-115** bấm nút định dạng lúc gõ không còn đóng ô gõ (trước: chữ gõ tiếp bị mất).
> Kiểm: mỗi thay đổi có probe app thật qua CDP (đo file đã lưu) + test đột biến; JS 54/54, Python 25/25.
> ⚠️ **Còn mở:** chưa test tay tiếng Anh cho các ô mới · việc để lại của v0.2.78 (bên dưới) vẫn nguyên.

> **v0.2.78 — Tạo bản theo mẫu (I1 → I2, I3…) + hộp chữ tự xuống dòng theo khung** (2026-10-09).
> Nghiên cứu & số đo: `docs/RESEARCH-2026-10-09-textbox-wrap-batch-variants.md` (§3 = kết quả + việc để lại). Sổ bất
> biến **BI-25 (mục mới), BI-102…BI-104**. **Có đổi `*.py`** (`api.py`, `src/pdf/fonts.py`) ⇒ **sidecar build lại**.
> 1. **BI-25** `/edit-text`: descriptor `/Ascent−/Descent` < 1 em (PDFsharp 728/−210) làm PyMuPDF trả bbox dày đúng
>    `size` = √(Sv·Sh) ⇒ chữ thay vào thấp 10–20 %. Sửa: Sv từ advance đo bằng **chính font nhúng** (`_page_font_programs_exact`
>    — khoá theo face, không theo họ). File khách: cao 18.25→18.25, bìa 45.75→45.88.
> 2. **BI-102** ToUnicode của chữ vẽ lại: Arial dùng chung glyph `-`/U+00AD, ` `/U+00A0 ⇒ thay xong không tìm lại được.
>    Gộp CMap theo **xref** (PyMuPDF dùng một object font cho mọi trang).
> 3. `/text-find` thêm `code_boundary` ("Khớp nguyên mã", mặc định tắt cho Ctrl+H).
> 4. **BI-103** `renderer/batch-variants.js` "Tạo bản theo mẫu" (nút trong panel Ctrl+H) + IPC `dialog:choose-dir`,
>    `file:write-new-pdf` (cờ `wx`). Không sửa file đang mở; mỗi file quét lại trước khi ghi.
> 5. **BI-104** hộp chữ cố định bề rộng (`boxW`): kéo để tạo, tay nắm / kéo giãn ô gõ / `#fmt-wrap`; ngắt dòng ở pt
>    (`wrapItemsPt`) để overlay và PNG bake trùng dòng. Ô gõ hộp thường giờ `wrap="off"`.
> Kiểm: E2E trên app thật qua CDP (2 probe, file khách + A4), JS 48/48, Python 24/24.
> ⚠️ **Còn mở:** tìm nguyên chuỗi `DAOL.I1_BD-S` (PDF chia 2 khối) · `_page_font_buffers` gộp đậm/thường · `/translate`
> có thể mang lỗi BI-102 · FreeText ngoại vẫn chèn `\n` cứng · chưa test tay tiếng Anh / file vài trăm trang.

> **v0.2.77 — Sửa chú thích của phần mềm khác + cột trái Trang / Dấu trang / Chú thích** (2026-10-05).
> Kế hoạch & số đo: `docs/RESEARCH-2026-10-05-foreign-annots-sidebar-panels.md` (Q1–Q4 người dùng đã chốt). Sổ bất biến
> **BI-96…BI-101**. **Không đổi `*.py`** (sidecar KHÔNG build lại; marker vẫn `6d615b1c`).
> 1. **BI-96** `reorderPage` di chuyển trang TẠI CHỖ (`PageRange.movePageInDoc`, ghim 4 thuộc tính kế thừa) ⇒ không mất
>    dấu trang / form / metadata. **BI-97/98** cột trái 3 tab (`side-panels.js`), tab Chú thích đọc dict bằng pdf-lib
>    **trong Worker** (`annot-scan.js`); panel Ghi chú bên phải đã bỏ.
> 2. **BI-99** chế độ Chú thích chỉ ẩn bản Nabu mà overlay thay (`annot-hide.js`: pdf.js `AnnotationStorage {noView}` +
>    `ENABLE_STORAGE`); bôi đen dùng cùng danh sách ⇒ chú thích của đối tác không còn mất. **BI-101** `repaintPage` chờ lần
>    vẽ dở (race thật: thoát Chú thích lúc trang đang vẽ để lại bitmap chế độ sửa).
> 3. **BI-100** nhập chú thích ngoại (`foreign-annot.js`): nhóm B (hình/nét) → đối tượng Nabu khi sửa; Stamp chỉ đổi
>    `/Rect` (ảnh đại diện từ `/AP`); nhóm A sửa TẠI CHỖ giữ kiểu: FreeText (`writeFreeText`, ngắt dòng lúc nhập), Text
>    (trả lời = `/Text /IRT` thật), Highlight. "Không đụng thì không ghi" quyết bằng giá trị; N2 gỡ/sửa bản gốc chỉ khi
>    Subtype + Rect + NM khớp. Lưới `test:foreign` 174 ca, `test:annothide`, `test:side`, `test:annotscan`.
> ⚠️ **Còn mở:** chưa mở kết quả bằng Foxit / Acrobat thật · chưa có file từ PDF-XChange / Foxit · chưa nhập: callout
> (`/CL` — PyMuPDF gắn `/CL` cho MỌI FreeText), ghi chú đã có luồng · sửa dấu trang (Đợt 4) chưa làm.
>

> **v0.2.76 — Ghép nhiều trang vào một tờ (N-up, BI-95)** (phát hành 2026-10-03; chủ dự án quyết định MIỄN PHÍ).
> Menu **Trang ▾ → Ghép nhiều trang vào một tờ…**. `renderer/page-nup.js` (thuần, `window.PageNup`) ·
> `app.js` `askNup`/`openNup`/`runNup` · `#btn-nup` + `#nup-modal` · `test:nup` 88 ca. **Không đổi `*.py`.**
> Dùng `embedPage`/`drawPage` của pdf-lib; thay các trang chọn bằng các tờ, một `commitBytes` (Ctrl+Z).
> Đã ĐO trên pdf-lib 1.17.1: bỏ qua `/Rotate`, CropBox và chú thích, và **ném lỗi ở `save()`** (không phải
> `embedPage`) với trang không có `/Contents`. Kiểm: MuPDF dựng hình (lệch ≤ 0,8 px), đột biến 5/6, probe
> Electron thật 11 mục. ⚠️ **Còn mở:** Foxit/Acrobat chưa mở kết quả · tài liệu lớn chưa đo · chú thích mất
> (đã cảnh báo trong app) · `btn-nup` là tính năng **MIỄN PHÍ** (chủ dự án quyết định; không có trong
> `GATED_BTNS`, `openNup` không gọi `gateProFeature()`) · ảnh: đi qua Ảnh → PDF rồi ghép
> (chưa có khổ "2 ảnh / A4" trong hộp Ảnh → PDF, vì cần build lại sidecar).
> Landing/hướng dẫn: `site/index.html` (khối "Mới"), `lich-su-phien-ban.html`, `app.js`, `README.md`,
> `HUONG-DAN-SU-DUNG.md`, `help.js` (song ngữ). Chưa kiểm Vercel đã deploy `site/` hay chưa.
>
> **v0.2.75 — thứ tự chồng của chú thích + kiểu nét liền / nét đứt / chấm** (phát hành 2026-10-02).
> Hai việc, hai commit, **không đổi `*.py`** (sidecar KHÔNG build lại; marker vẫn `6d615b1c`).
>
> 1. **Thứ tự chồng (BI-93, commit `2dc0a2e`).** Chồng lớp **là** vị trí trong `ed.annots[trang]` — không có
>    trường `z`. `annot-geom.reorderZ` (thuần) · `editor.js` `zPlan`/`reorderSelected`/`pickUnder` · 4 mục menu
>    chuột phải · `Ctrl+]`/`Ctrl+[` (+Shift, đọc `e.code`) · **Alt+bấm** chọn vật bị che (hộp/elip không nền
>    là `<div>` kín nên nuốt click). **Repo chưa từng có lệnh đổi thứ tự**: báo cáo "trước có" khớp với việc
>    `MANAGED_KINDS` mở rộng ở v0.2.61/0.2.63 (trước đó chữ nhật bị nướng DƯỚI mọi hộp văn bản). Không thêm nút
>    vào thanh chỉnh sửa (BI-41). Giới hạn: `highlight`/`redact`/`dim` luôn nằm dưới sau khi Lưu. `test:zorder` 56 ca.
> 2. **Kiểu nét (BI-94).** `DASH_KINDS` = box, ellipse, draw, poly, arrow (mũi tên chỉ đứt thân). **Một**
>    `dashSpec(dash,width)` cho **bốn** nơi vẽ: `<svg>` overlay, `/AP` vector, PNG canvas của mũi tên, nhánh
>    nướng dự phòng (+ `dashSegments` đi dọc cả đường một lần, vì mẫu nét khởi động lại ở mỗi `drawLine`). **Liền =
>    vắng mặt**: không ghi khoá `dash`, nét liền ra **byte y hệt** (A/B với HEAD: 11 vật × 4 góc × 2 đường ghi,
>    cùng SHA-256). Mặc định chỉ sống trong phiên. `test:dash` 179 ca.
>    ⚠️ **Bẫy đã dính:** `LineCapStyle.Butt === 0` là falsy → `dashCap || Round` luôn ra Round (viết `ds ? dashCap : Round`).
>    ⚠️ **Người dùng báo "đổi Liền → Nét đứt thấy nét dày lên 2"**: đo thật — `width` trong model **không đổi** (1 ở
>    `/NabuData`, `1 w` ở `/AP`); chỉ là viền CSS (làm tròn xuống điểm ảnh nguyên, nằm TRONG khung) khác nét SVG
>    (nằm giữa, khử răng cưa → 2 hàng xám 50% ở 100%, +25%/+50% mực ở 125%/150%). Sửa: hộp nét đứt **thụt nửa bề dày
>    + `crispEdges`** (1 hàng, cùng mực như viền liền ở 100/125/150/200%); elip giữ nét giữa (crispEdges làm răng cưa).
>    Chỉ overlay — trang đã lưu hiển thị liền và đứt giống hệt nhau.
> 3. **Còn mở (không giấu):** elip nét đứt vẫn nhiều mực hơn nét liền ~10–25% ở zoom ≥125% (cố ý, xem trên) · hộp
>    nhỏ hơn bề dày nét (ví dụ 6×6pt, nét 12) hiện mảnh chữ L 12×12 thay vì 24×24 của nét liền · pha nét đứt giữa
>    màn hình và file chưa đo (độ dài khớp, điểm bắt đầu chưa chắc) · mũi tên **Chấm** sau khi lưu mới xem bằng mắt,
>    chưa đo pixel · Foxit/Acrobat **chưa mở** — nằm trong ma trận test tay §5 của REGRESSION-GUARD.
> 4. **Landing/hướng dẫn:** `site/index.html` (khối "Mới"), `lich-su-phien-ban.html` (mục Tháng 10/2026), `app.js`
>    (lưới tính năng), `README.md`, `HUONG-DAN-SU-DUNG.md`, `help.js` (song ngữ). Thanh chỉnh sửa: cao y hệt HEAD (86–87px).

> **v0.2.74 — bản "hiệu năng & độ bền" (không tính năng mới cho người dùng)** (phát hành 2026-10-01). Toàn bộ
> từ review `docs/REVIEW-2026-10-01-perf-harness.md` (§7 có số đo, lý do và giới hạn từng mục). **Không đổi
> hành vi nhìn thấy được**; thay đổi là: app không đứng khi OCR/Gemini chạy, mở/khôi phục tab nhẹ hơn,
> cuộn/zoom ít lãng phí hơn, so sánh bản vẽ lớn nhanh hơn.
>
> 1. **Sidecar (đổi `*.py` + `sidecar.spec` ⇒ phải build lại sidecar):** OCR và Gemini chạy trên luồng riêng
>    (`src/offload.py`, mỗi loại một worker) nên `/health` không còn bị chặn (engine OCR thật: 28,96 s →
>    tối đa 0,10 s); `/compare` chạy qua generator + `drive_async`; diff 2 tầng khi ≥ 30 000 token
>    (PDF thật ~45k token: 19,3 s → 0,5 s; dưới ngưỡng chạy đúng thuật toán cũ); `/images-to-pdf` nhét thẳng
>    JPEG/MPO RGB-xám (3 ảnh 12 MP: 16 s → 0,2 s; PNG/CMYK/RGBA/WebP giữ đường cũ); `/searchable` trả 503
>    (không còn 500) khi engine không hỗ trợ box; cache Font, timeout Gemini, `garbage=2` (chấp nhận).
> 2. **Main process:** đọc/gửi file không chặn main (`src/safe-fs.js`, probe 3 s, hàng đợi có thứ tự theo
>    renderer); khôi phục phiên không `existsSync` đồng bộ từng tab; `pdfPathFromArgv` (mở bằng "Open with" /
>    second-instance) cũng async — probe quá hạn vẫn mở đường dẫn, không rơi sang khôi phục phiên. **Tab hoãn
>    (parked) không nạp renderer** cho tới khi bấm tới: phiên 8 tab 1180 → 505 MB, 15 → 8 tiến trình.
>    ⚠️ `combineBucket.exists` (gộp từ Explorer) **cố ý còn đồng bộ**.
> 3. **Renderer:** huỷ render trang khi cuộn nhanh (R2, trang đích vẽ xong 2330 → 1490 ms); zoom lúc đang vẽ
>    không rò bitmap sai scale (R1/R9); So sánh/Chồng lớp bỏ vẽ thừa (R4/R5); Ctrl+S giữa phiên chú thích
>    3 lượt vẽ → 1 (R8); `wire.js` gộp base64 thành Blob (đỉnh heap +161 → +34 MB).
> 4. **Cấu trúc (đổi chỗ ở, không đổi hành vi):** nửa "baking" của `editor.js` chuyển **nguyên văn** sang
>    `renderer/editor-bake.js` (`window.EditorBake.create(...)`); chứng minh bằng `scripts/prove-bake-move.js`
>    + so hash PDF thật cũ/mới 5/5 kịch bản; lưới `test/bake-split.test.js`. `commitBytes()` (`app.js`,
>    `window.DocHistory.commitBytes`) là đường chuẩn cho code MỚI ghi `state.bytes`; chưa có chỗ gọi, 13 chỗ
>    ghi tay cũ chưa chuyển (chuyển dần khi đụng tới). Thêm lưới `test:scope/ipc/bytes`, `npm test`.
> 5. **Cố ý KHÔNG làm:** S6 (chỉ mục Tìm & Thay tăng dần — không chứng minh được tính đúng, xem memo §7 Đợt D);
>    H3 (harness đo trong repo, ghi chú ở memo); bước 5 tách (`lift()` → `require()`).
>
> ⚠️ **Giới hạn đã biết:** chưa probe thật hộp thoại Mở/Lưu native, gộp từ Explorer, chọn file ở màn So
> sánh, kéo/tách tab hoãn, "Xong → Huỷ ngay giữa lúc bake"; 3/33 lần chạy `vec` của probe bake bản mới ra PDF
> khác (1 ca chứng minh do đầu vào probe khác, 2 ca chưa chứng minh). Chủ dự án đã test tay Đợt B–E không thấy
> lỗi trước khi phát hành. Lỗi console nội bộ Electron (`binding.startupData`) thỉnh thoảng hiện ở lần chạy
> đầu, chưa giải thích được, không liên quan code repo.

> **v0.2.73 — di chuyển chữ trong Sửa nội dung, ✓/✗ sống qua lần lưu, màu `#e90000` và nét mặc định 1 pt** (phát hành 2026-09-30).
>
> 1. **Di chuyển chữ** (`text-edit.js` + `/edit-text`): kéo ô span → edit mang `offset: [dx, dy]` (pt,
>    **không gian hiển thị** = `bbox_view`). Sidecar vẫn redact ở `bbox` **gốc**, vẽ lại ở
>    `origin + offset`; nền và gạch chân đi theo. Quy đổi sang không gian chưa xoay bằng
>    `_view_offset_to_page` (hiệu hai điểm qua `page.derotation_matrix` — là **vector**, phần tịnh tiến
>    của ma trận phải triệt tiêu). Không có `offset` ⇒ output y hệt cũ, nên Tìm & Thay thế không đổi.
>    Renderer: ngưỡng kéo 4 px (dưới ngưỡng vẫn là click mở ô sửa), bắt về chỗ cũ trong 5 px (xoá edit
>    nếu chỉ có move — `isPristine`), kẹp trong trang, khung ma sọc đỏ ở chỗ cũ + xem trước bằng DOM
>    (chỉ cho span đã di chuyển, bỏ qua chữ dựng dọc), span lỗi font phải OCR trước mới kéo được.
>    Trong lúc kéo chỉ đổi `left/top` của một phần tử; `renderBoxes()` chạy **một lần** khi thả.
> 2. **Màu mặc định `#d32f2f` → `#e90000`** (RGB 233,0,0), **dấu ✗ đổi theo**. Máy đã lưu màu ở Cài đặt
>    (`nabu-annot-color`) giữ màu đó.
> 3. **Nét mặc định 2 → 1 pt**, thành **Cài đặt → Nét mặc định** (`nabu-annot-penwidth`, số nguyên 1–24,
>    `savedPenWidth`/`setDefaultPenWidth` trong editor.js — một chủ sở hữu như màu). Một giá trị dùng
>    chung cho mọi công cụ có ô Nét. ⚠️ Các fallback `a.width || 2` (file cũ không có width) **cố ý giữ 2**
>    — test:defaults canh.
> 4. **Dấu ✓ / ✗ thành kind managed** (yêu cầu "copy–paste dấu v và x"). Copy–dán ✓/✗ **đã có từ
>    v0.2.69** nhưng chỉ **trước** Áp dụng: bake flatten chúng thành pixel (BI-42) nên sau Xong / mở lại
>    file không còn vật thể để chọn. Nay `check`/`cross` ∈ `MANAGED_KINDS` + `VECTOR_KINDS`;
>    `shapeAppearance` có nhánh dựng `/AP` từ **chính** `symbolStrokes()` (overlay + flatten dùng chung),
>    `/NabuData` = hộp + màu + nét (nhánh `else` sẵn có của serialize/deserialize). `SHARE_EXTRA` thành
>    rỗng (✓/✗ qua tab vì đã managed). File lưu bằng bản cũ: dấu vẫn dán chết (không có `/NabuData`).
>    Bản cũ mở file mới: không nhận kind lạ ⇒ chỉ hiện stamp như chú thích thường.
>
> **Lưới:** `test_edit_text_move.py` mới (49, có ca GUARD: phá phép quy đổi ⇒ 7 ca đỏ), `test:defaults`
> 132 → 158, `test:rotate` 816 → 916 (✓/✗ ở 4 góc xoay × 2 khổ; đảo w/h ⇒ đỏ), `test:managed` 230 → 249.
> Nghiệm thu GUI CDP trên app thật: di chuyển chữ **33/33** ở zoom 100% và 160%; ✓/✗ **12/12** (Áp dụng →
> vẫn là vật thể → chọn → Copy → Dán → Xong → file có 2 ✓ + 1 ✗ managed → vào lại đủ 3, ✗ giữ `#e90000`).
> Sidecar đóng gói kiểm qua HTTP: `/edit-text` có `offset` dời đúng (sai số 0). **Sidecar build lại** (đổi
> `api.py`). Tài liệu: help.js, HUONG-DAN-SU-DUNG.md, README, site (khối "Mới", thẻ tính năng, lịch sử).
> ⚠️ Lần chạy probe đầu tiên, cú bấm **Sửa nội dung** đầu tiên không vào chế độ sửa (không tái hiện ở 3
> lần sau, probe lúc đó chưa ghi toast nên không rõ nguyên nhân — nhánh `enter()` không bị sửa ở bản này).

> **v0.2.72 — thay trang, copy ảnh sang file khác, chữ ký lưu sẵn** (phát hành 2026-09-26).
> Chi tiết + số đo: [docs/RESEARCH-2026-09-26-replace-pages-image-clip-signatures.md](docs/RESEARCH-2026-09-26-replace-pages-image-clip-signatures.md).
> Bất biến mới **BI-90** (thay trang), **BI-91** (kho chữ ký); **BI-77 / BI-82 đã viết lại** (ảnh qua tab
> bằng bản nhẹ + nạp khi dán; "lần copy gần nhất thắng").
>
> 1. **Thay trang** (học PDF24): chuột phải trang → *Thay trang này bằng PDF khác…* → tất cả / một
>    khoảng trang của file nguồn. Chỉ trên dải **liền nhau**. Một bước Ctrl+Z.
> 2. **Copy ảnh sang file khác — là lỗi thật, hai nguyên nhân**: ảnh bị loại khỏi clipboard liên-tab
>    **có chủ đích** (`SHARE_EXCLUDED`), và ảnh chụp cũ còn trong clipboard Windows **cướp** Ctrl+V
>    (kể cả trong cùng file, với mọi đối tượng). Sửa cả hai.
> 3. **Chữ ký lưu sẵn**: Cài đặt → Chữ ký của tôi (xoá nền trắng, cắt viền) · chuột phải trang →
>    *Chèn chữ ký: tên* · nhớ cỡ lần dùng trước · kho **mã hoá DPAPI** (`userData/signatures.bin`).
>
> **Lưới:** `test:sig` mới (71), `test:clip` 59 → 102, `test:pages` 50 → 77; 24/24 bộ xanh. Nghiệm thu
> GUI CDP trên app thật **40/40**. Tài liệu: help.js, HUONG-DAN-SU-DUNG.md, README, site (khối "Mới", thẻ
> tính năng, lịch sử phiên bản). Sidecar **không** build lại (không đổi `.py`).
> ⚠️ **Chưa kiểm bằng máy, cần test tay trên bản cài:** vòng clipboard Windows thật (research §6.5) —
> shell phát triển không truy cập được clipboard.

> **v0.2.71 — tô sáng theo đoạn chữ, hình tự do, và bộ bản vẽ CAD mở nhanh hơn.**
>
> Ba mảng, hai tài liệu nghiên cứu:
> [docs/RESEARCH-2026-09-20b-cad-perf-real-files.md](docs/RESEARCH-2026-09-20b-cad-perf-real-files.md)
> (tốc độ mở bản vẽ) và
> [docs/RESEARCH-2026-09-20c-text-highlight-free-shape.md](docs/RESEARCH-2026-09-20c-text-highlight-free-shape.md)
> (hai công cụ mới). Bất biến mới: **BI-87, BI-88, BI-89**.
>
> **1. Tô sáng theo đoạn chữ** (`texthl`, phím `B`) — bôi đen bằng chuột như Word, vệt bám
> sát từng dòng. Ghi vào file thành `/Highlight` thật (QuadPoints + `/AP` + `/NabuData`) nên
> mở lại vẫn sửa/xoá được và Foxit/Acrobat liệt kê trong danh sách chú thích. **Bẫy đo được:**
> một đoạn chọn 14 dòng trả về **154 hình chữ nhật có cả bản sao y hệt**, mà vệt tô vẽ bằng
> `multiply` nên ô chồng nhau = dòng đó đậm gấp đôi — `quadsFromRects()` gom theo độ chồng lấn
> dọc, ra 14 ô, 0 cặp chồng. **Lỗi cũ sửa kèm:** bake ghi `opacity 0.35` chế độ Normal, tức
> phủ màu **lên trên** chữ — chữ dưới vệt tô bạc đi trong file đã lưu; nay dùng `/BM /Multiply`
> cho **cả hai** kiểu tô sáng.
>
> **2. Hình tự do** (`poly`, phím `P`) — đa giác bấm từng điểm hoặc kéo tự do, đóng kín hoặc
> để hở. Dùng chung state machine đa giác với `cloudpen` (`PEN_TOOLS`/`canClosePts`). Kèm theo:
> **nét vẽ tay / mây tự do / hình tự do lần đầu kéo giãn được** (`scalePts`, độ dày nét không co
> theo) và **sửa từng đỉnh** (`data-vtx`, cố ý khác `data-pt` của mũi tên).
>
> **3. Mở bộ bản vẽ CAD nhiều trang.** Chi phí một lần `page.render` là **phát lại operator
> list**, gần như không phụ thuộc số điểm ảnh (A1 77k lệnh: 0,04 MP → 173 ms, 36 MP → 189 ms)
> ⇒ **một thumbnail 150px tốn đúng bằng cả trang**. Đưa dải thumbnail xếp hàng **sau** trang đầu:
> thời gian tới lúc thấy trang đầu **1 224 / 913 / 147 ms → 298 / 253 / 116 ms** trên ba bộ bản
> vẽ thật. Lớp chữ thôi dựng lại mỗi nấc zoom (96–134 ms → ~0 trên trang nhiều chữ).
> Hai ý tưởng **bị chính phép đo bác bỏ** và đã gỡ: thumbnail thu từ bitmap trang (bạc phếch
> — xem BI-87 luật 3) và `page.cleanup()` (đổi 1,5 s lấy RAM, cuộn ngược chậm 2,2×).
>
> **4. Thanh công cụ chú thích chia 5 nhóm.** 17 nút không phân nhóm là một bức tường; thêm 4
> dấu phân cách, **thứ tự nút không đổi**. Hai icon mới phải vẽ lại sau khi dựng thử ở đúng
> 18px (bản đầu: một cái đọc ra "canh lề", cái kia thành "ngôi sao").
>
> **Lưới:** thêm `npm run test:shape` (35) + `test:thumbs` (19); `test:rotate` 645 → 816.
> 23/23 bộ xanh. Nghiệm thu GUI lái bằng CDP `Input.dispatchMouseEvent` trên app thật.

> **v0.2.70 — không còn cần mạng để OCR, và nền móng được thay gần hết.**
>
> Bản này gần như **không thêm tính năng nào**. Nó là một đợt kiểm toán nguồn ngoài + hiệu
> năng, khởi đầu từ câu hỏi "có gì mới ngoài kia giúp app nhanh hơn không". Toàn bộ khảo
> sát, số đo và những giả thuyết **bị chính phép đo bác bỏ** nằm ở
> [docs/RESEARCH-2026-09-15-deps-perf-audit.md](docs/RESEARCH-2026-09-15-deps-perf-audit.md).
>
> **1. OCR chạy offline thật.** `vietocr` 0.3.13 GET hai file YAML từ `vocr.vn` **mỗi lần**
> dựng `Predictor` (không cache), rồi tải 151,8 MB weights vào `%TEMP%` — nơi Windows dọn
> định kỳ. Đo được **286 giây** để sẵn sàng OCR trang đầu, trên máy **đã từng** OCR thành
> công. Nay model nằm trong bộ cài (`models/vietocr/`, `sidecar.spec` bundle vào
> `_internal/`). Mạng biến mất **theo cấu trúc**: `download_weights()` trả thẳng chuỗi khi
> nó không bắt đầu bằng `http`. Trái lại D2 bao lâu nay, nay hết.
>
> **2. Comment ba năm nay trong `_detect_boxes` là SAI.** Nó bảo det-only "over-segments
> lines into words" nên pipeline vẫn chạy cả recognition của RapidOCR rồi **vứt chữ đi**.
> Đo trên **78 trang hợp đồng scan thật** ở 200 dpi: det-only cho **đúng tập box** ở 70/78
> trang, **không mất box nào trên trang nào**, detect 4,17 s → **1,38 s** (−67 %, −12,4 %
> end-to-end). Và 14 box "thêm" không phải rác hết — trang ký trả về **khối chữ ký RỖNG** ở
> bản cũ: dòng `THS. Đoàn Văn Động` nằm giữa "Chữ ký:" và "Ngày:" bị bộ lọc `text_score`
> xoá, vì điểm đó do **recogniser PP-OCR Latin** chấm, đúng cái thành phần không đọc nổi
> dấu tiếng Việt. `OCR_RAPID_DET_ONLY=0` trả lại hành vi cũ.
>
> **3. `import torch` ở mức module** khiến **mọi** lần khởi động sidecar **và mọi lần nén
> file** phải nạp torch, kể cả khi không đụng OCR. Chuyển thành lazy: boot **2,10 s →
> 1,03 s**, worker nén **2 225 ms → 710 ms**. Nhịp poll `/health` đổi sang hai pha (100 ms
> trong 15 s đầu, rồi 600 ms) — đã kiểm là **không bao giờ chậm hơn** lưới cũ ở mọi điểm.
>
> **4. Electron 33.4.11 → 44.4.1** (Chromium 130 → **152**, Node 20 → 24.21). 33 đã hết
> nhận vá bảo mật. Rà bằng cách quét **mọi** token `<module>.<method>(` trong `src/*.js`
> đối chiếu `electron.d.ts` của bản 44 — ra đúng 3 API đã mất, **hai trong đó vỡ trong im
> lặng**: `PrinterInfo.isDefault` (hộp thoại In rơi vào máy in đầu danh sách — mà mặc định
> ở đây là **driver A3**) và hộp thoại file mặc định về Downloads (mất trí nhớ thư mục).
> Cả ba được vá **khi vẫn còn ở Electron 33** để đối chứng với hành vi thật. Bằng chứng
> không-regression là **A/B**: cùng probe CDP chạy trên app thật cho **18/18 ở cả 33 lẫn 44**.
>
> **5. Ba lỗi im lặng khác, bắt được trong lúc rà chứ không phải do ai báo:**
> · màn **So sánh / Chồng lớp** vẫn còn lỗ BI-78 — bản vẽ A0 ở zoom cao ra **trắng** không
> báo lỗi (`raster-cap.js` tự khai nó tách ra để không "chết theo từng nửa", rồi **đếm
> thiếu** đúng nơi dành cho bản vẽ khổ lớn); nay mọi renderer sizing canvas trang đều phải
> đi qua `RasterCap`, có lưới gác cấu trúc — **và chính lưới đó bắt được chỗ thứ hai tôi
> đọc sót**.
> · màn So sánh **không nhả bitmap**: cuộn hết một so sánh 300 trang giữ ~6 GB ở hai khung.
> · **CSP đang chặn script chống nháy theme** ở `index.html`/`view.html` ⇒ nền tối nháy
> trắng mỗi lần mở tab — suốt cả Electron 33 lẫn 44, dấu vết duy nhất nằm trong log runtime.
>
> **6. Bundle sidecar 1 155 MB → 1 092 MB** dù **thêm** 145 MB model: bỏ `torch/include`,
> `.lib`, ffmpeg của OpenCV, haarcascades… Cách kiểm chứng exclude **không cần build 30
> phút**: chặn import bằng `sys.meta_path` rồi chạy thật. Nhờ nó phát hiện **xoá `sklearn`
> sẽ làm chết OCR** (albumentations import nó ở module load) — trước khi đụng vào spec.
>
> ⚠️ **Bộ cài to hơn ~120 MB** (477 → 596 MB) vì model OCR nay nằm sẵn trong đó. Đổi lại
> lần OCR đầu tiên không còn phải tải gì.
>
> ⚠️ **Ba thứ máy không kiểm được, phải test tay:** copy/dán ảnh (shell phát triển không có
> quyền window station — `clip.exe` trả "Access is denied"), **in** (số đo `nabu-print-sheet-fit`
> lấy trên Chromium 130, nay là 152), và ký số / tự cập nhật / verb Explorer.


> **v0.2.69 — chia đôi màn hình (khung xem chỉ đọc), và dấu ✓ / ✗ copy được sang file khác.**
>
> Người dùng hỏi **khả thi hay không**: xem song song 2 file trong 1 cửa sổ, kiểu Revu, nhưng
> **không cần so sánh**. Nên việc bắt đầu bằng **đo và chốt phạm vi**, không bằng code — toàn
> bộ khảo sát, 5 probe Giai đoạn 0, kế hoạch S1.1→S1.13 và nhật ký thực hiện nằm ở
> [docs/RESEARCH-2026-09-08-split-view.md](docs/RESEARCH-2026-09-08-split-view.md).
>
> **Kiến trúc tab hiện có đã đúng hình dạng cần.** Một cửa sổ là `BaseWindow` + N
> `WebContentsView`; hôm nay nó gắn **một** view tài liệu, split view chỉ là gắn thêm 1–2 view
> nữa. Toàn bộ quyết định "một khung" nằm trong **12 dòng** `_layout()`.
>
> **Quyết định của người dùng đã xoá rủi ro nặng nhất của bản thiết kế đầu:** khung 2/3 là
> **CHỈ ĐỌC**. Nhờ đó (a) mở **cùng một file** hai lần không thể thành "bản lưu này đè mất bản
> lưu kia" — chỉ một renderer ghi được; (b) `send(cmd)` ở `main.js` vẫn gọi `activeContents()`
> nên **Ctrl+S / In / Undo / Ctrl+W luôn về khung chính**, không cần theo dõi focus, không cần
> vòng báo hiệu ở thanh tab; (c) bảng ảnh hưởng thu từ **14 mục xuống 6**.
>
> **Pane thuộc CỬA SỔ, không thuộc TAB** (BI-79). Vì thế `activateTab` · `destroyTab` ·
> `detachTab` · `moveTabTo` · `tearOutTab` · `adoptTab` · `closeTab` · `Ctrl+W` · `Ctrl+Tab` ·
> `activeContents` **không đổi một dòng** — đúng như bảng ảnh hưởng dự đoán trước khi viết.
>
> **Hai con số tôi đoán đã bị chính phép đo bác bỏ, và được sửa tại chỗ:** `MAIN_MIN_W` đoán
> 420 → đo được ở 420px thanh công cụ khung chính ăn **49%** chiều cao và ở 380px trang **tràn
> ngang**, nên thành **620** (ưu tiên) / **420** (sàn tuyệt đối). Và bảng RAM P-E lượt đầu
> **không hợp lệ** (chạy thiếu `backgroundThrottling: false` nên khung `app1` không rasterise
> gì trong khi `view1` thì có) — đã rút lại con số "48–59%" và đo lại ba điểm: khung chỉ-đọc
> tốn **≤53%** (bộ 300 trang A1) đến **≤81%** (file 120 MB ảnh đặc) so với renderer đầy đủ.
>
> **Trang xem mới là bản rút gọn có chủ đích, không phải bản sao `app.js`.**
> `renderer/view.{html,css,js}` (~420 dòng) + `src/view-preload.js` — **8 hàm**, so với
> `src/preload.js` 277 dòng / 43 kênh. Không ghi được gì, không chạm sidecar, không biết tên
> renderer nào khác (BI-55). Nhưng nó **bắt buộc** cõng theo hai bảo vệ của viewer chính, và
> mất cái nào cũng là lỗi **im lặng**: hạn mức raster BI-78 (nay tách ra
> `renderer/raster-cap.js` để cả hai trang dùng **một** định nghĩa, không phải hai bản sao) và
> việc nhả bitmap trang trôi xa để RAM phẳng theo số trang.
>
> **Rãnh kéo không cần thêm tiến trình.** Khi chia khung, chrome view (thanh tab, đã có) được
> cho cao **hết cửa sổ** thay vì 40px; các view tài liệu `addChildView` sau nên nằm **trên**
> nó và che kín — trừ đúng các dải rãnh 6px. Cơ chế kéo chốt **bằng đo** (probe P-B):
> `setPointerCapture` bắn **đủ 15/15** `pointermove` kể cả khi con trỏ đã đi sâu vào lãnh thổ
> view anh em, còn HTML5 drag bắn **0** lần ở giữa và còn rơi một `drop` lạc xuống tài liệu
> bên dưới.
>
> **Hai cái bẫy của vòng phản hồi khi kéo rãnh, và cách chặn** (BI-79 §7–8): gọi `_emit()`
> trong `setPaneRatios` sẽ **dựng lại toàn bộ DOM thanh tab — kể cả chính tay nắm đang giữ
> pointer capture**, phiên kéo chết ngay frame đầu; còn để thanh tab tự đặt tay nắm theo con
> trỏ thì tay nắm **rời khỏi biên thật** ngay khi chạm sàn `MAIN_MIN_W`, trừ phi chép các hằng
> số đã đo sang renderer. Đường đã chọn: main `_layout()` rồi đẩy **`split:geom`** (chỉ hình
> học) về thanh tab, thanh tab **chỉ đặt lại vị trí** tay nắm.
>
> **Thả trang vào khung xem: từ chối RA TIẾNG** (BI-80). `docViewScreenRect` co về khung chính
> nên trang thả vào khung xem vốn đã không rơi vào tài liệu nào — nhưng kết quả là `"none"`,
> **giống hệt** thả ra desktop, và một cử chỉ nhắm vào vùng hình-dạng-tài-liệu mà không xảy ra
> gì thì đọc là lỗi. Thêm `readonly` + toast. Kế hoạch viết "dùng `paneAt(point)`"; khi làm
> thật thì thấy **sai chỗ** — "điểm này thuộc mặt phẳng nào" là câu hỏi về **tất cả cửa sổ
> cùng lúc** (chúng chồng nhau, cái ở trên thắng), và phép giải đó đã nằm sẵn, thuần và có
> test, trong `classifyPageDrop`. `paneAt` bị **thay** bằng `viewPaneScreenRects()`; hit-test
> riêng từng cửa sổ sẽ chèn trang vào tài liệu người dùng **không nhìn thấy** ở điểm đó.
>
> **Phiên: thêm khoá mới thì KHÔNG nâng `VERSION`** (BI-81). `session.js` vứt bỏ file có `v`
> khác — nâng version để thêm một khoá **tuỳ chọn** sẽ khiến **mọi máy đang cài** mất phiên nó
> đang giữ. `panes`/`ratios` chỉ được ghi **khi thật sự có chia khung**, nên cửa sổ thường cho
> ra **đúng object cũ**, không thừa khoá nào; test so khớp **đúng bộ khoá**.
>
> **Dấu ✓ / ✗ copy sang file khác** — [docs/RESEARCH-2026-09-08-copy-check-marks.md](docs/RESEARCH-2026-09-08-copy-check-marks.md).
> Copy trong **cùng** một file vốn đã chạy; cái chặn là **một biểu thức**:
> `isShareableKind = (k) => isManagedKind(k) && …`. Chẩn đoán (BI-82): nó buộc **hai câu hỏi
> khác nhau** làm một — "kind này sống sót qua một lần lưu không" (`MANAGED_KINDS`) và "kind
> này gửi sang renderer khác có nghĩa không". Chúng trùng nhau ở gần hết mọi kind, và ✓ / ✗ là
> đúng chỗ chúng khác: **không** round-trip (vẫn flatten, BI-42 **không đổi một byte**) nhưng
> **hoàn toàn** gửi được — vài chục byte JSON, và ở tài liệu đích nó đúng bằng thứ công cụ ✓
> tạo ra tại chỗ. Thêm `SHARE_EXTRA = {check, cross}`; `highlight`/`under`/`strike`/`redact`
> **không** được cho qua (chúng bám vào đoạn chữ, hoặc là lời hứa về nội dung của chính file
> này) — "cho tất cả qua" là sai, không phải là rộng rãi.
>
> **Kiểm chứng.** 21/21 lưới node xanh; `test:pagedrop` 63→82, `test:tabs` 113→120,
> `test:clip` 56→59, `test:split` 306 ca mới, `test:raster` 24 ca mới (có bản chép **nguyên
> văn** hàm cũ ở `9717b10` + lưới 280 ca chứng minh **0 trôi** sau khi tách file). Probe
> Electron chạy `src/tabs.js` + `renderer/view.*` + `renderer/shell.*` **thật**: **42/43**.
>
> **Ca đỏ duy nhất là môi trường, không phải mã, và có chạy đối chứng:** khung xem không
> rasterise trang nào vì phiên chạy lúc đó **không có display surface** — `capturePage` trả
> `"Current display surface not available for capture"`, và đo trong chính renderer đó thì
> `requestAnimationFrame` **timeout**, `IntersectionObserver` **timeout** (mà nó chính là thứ
> khởi động bộ dựng trang lười), còn canvas 2D vẽ + đọc lại pixel thì **đúng**. Chạy lại probe
> **cũ** — đường dựng trang không đổi một dòng — trong cùng phiên cũng cho `canvases: 0` với
> đúng lỗi đó, trong khi sáng cùng ngày nó cho `canvases: 2, maxW: 584`. Ghi đúng như vậy, ở
> §12 của memo, chứ không dán nhãn "đạt".
>
> **Một đường kiểm đã bị BỎ giữa đường:** thử E2E bằng ảnh chụp màn hình thì shot đầu chụp cả
> **màn hình nền của người dùng** — nội dung riêng tư không liên quan tới việc. Đã xoá PNG và
> chuyển sang probe cấu trúc (đọc bounds thật + DOM thật), vừa chắc hơn vừa không đụng gì.
>
> **Còn để ngỏ (Giai đoạn 2/3, không chặn ai):** Ctrl+F tìm chữ trong khung xem · chia **ngang** ·
> cuộn đồng bộ (có tắt/bật — chỗ split view chạm gần "so sánh" nhất, đúng thứ yêu cầu nói
> không cần) · in từ khung xem · gộp phần pane cuộn dùng chung với `compare.js` (nợ **M4** ở
> `PERF-MEMORY`).

> **v0.2.68 — dải zoom 20–500%, và một đường làm trang A0 trắng bệch đã bị bịt.**
>
> Người dùng hỏi: nới 40–300% thành 20–500% có khả thi, có nặng máy không. Nên việc bắt đầu
> bằng **đo**, không bằng code — toàn bộ số đo + cách chạy lại probe nằm ở
> [docs/RESEARCH-2026-09-07-zoom-range-20-500.md](docs/RESEARCH-2026-09-07-zoom-range-20-500.md).
>
> **Đầu dưới rẻ, và đã được chứng minh từ trước:** `FIT_MIN_SCALE = 0.08` nghĩa là ba nút
> "Vừa…" vốn đã tính ra tỷ lệ thấp hơn 20% từ lâu. Chi phí duy nhất của 20% là cửa sổ giữ
> bitmap (`KEEP_MARGIN_PX`, tính theo **CSS px**) chứa ~24 trang thay vì ~12, tức một lượt
> `commitScale` đi từ ~0,3 s lên ~1,0 s — và chỉ trả **sau khi** người dùng đã ngừng lăn.
>
> **Đầu trên thì không được sửa mỗi hai con số (BI-78).** Đo được: vượt diện tích canvas
> ~**268 MP** (`2^28`), Chromium **vẫn nhận** `canvas.width`, **vẫn** trả về `2d context`,
> `page.render` **vẫn resolve** trong ~7 ms — và **không vẽ gì**, không ném lỗi. `try/catch`
> trong `renderPageCanvas` chỉ bắt exception nên không thấy; code đi tiếp, xoá bitmap cũ, blit
> một offscreen rỗng rồi gán `m.paintScale = state.scale` ⇒ `commitScale` coi trang đó "đã nét"
> và **không bao giờ** vẽ lại. Trang trắng vĩnh viễn, im lặng. A0 · dpr 1,5 vỡ ngay ở **400%**
> — nghĩa là **không có trần zoom nào an toàn** nếu không kẹp bitmap.
>
> **Lời giải là khuôn đã có sẵn trong repo**, không phải phát minh mới: `printScaleFor` +
> `MAX_PRINT_MEGAPIXELS` đã bảo vệ đường **in** khỏi đúng bài toán này từ BI-43. Nay đường
> **xem trang** có bản tương đương — `MAX_VIEW_MEGAPIXELS = 32` / `MAX_VIEW_SIDE_PX = 12000` /
> `viewRasterDpr()` — kẹp **độ phân giải thiết bị**, **không** kẹp CSS box. Nhờ vậy hình học
> trang, `.text-layer`, lớp chú thích, `m.paintScale` và hình học cuộn **không đổi một dòng**,
> đúng như BI-36 đòi. Đúng ba dòng trong `renderPageCanvas` thay `dpr` bằng `rd`.
>
> **Con số sau khi làm** (probe đọc lại pixel giữa trang để chứng minh bitmap là thật, chứ
> không chỉ "không ném lỗi"): A0/dpr1,5/500% từ **1 724 MB + trang trắng** về **122 MB, 116 ms,
> vẽ thật**; A0 ở **300%** — mức người dùng đang thật sự dùng — từ **621 MB** về **122 MB**.
> Chọn 32 MP thay vì 24 MP hoá ra đúng ở một điểm không thấy trước: **A4 ở 500% trên màn 150%
> (28,2 MP) nằm ngay dưới hạn mức**, nên ca HiDPI thường gặp nhất **không bị hạ độ nét chút nào**.
>
> **Bước nút ±/Ctrl± chuyển sang phép nhân** (`ZOOM_STEP_BASE = 1.25`, `zoomStep(dir)` thay
> `zoom(delta)` ở 6 chỗ gọi), cùng lý do `wheelZoomFactor` đã nhân từ v0.2.48: `±0.2` cố định là
> **+100% tương đối** ở sàn 20% và **+4%** ở gần trần 500%. Zoom ra là **chia**, không phải nhân
> với `2 - base`, để vào-rồi-ra là vòng khép kín.
>
> **Lưới `test:geom` từ 220 lên 430 ca.** Cả 5 hằng số + `viewRasterDpr` đều **nâng ra khỏi file
> đang ship** (`extractConst`/`extractFn`), không sao chép — ca cũ hard-code `3 / 0.4` đã bỏ, vì
> nó là loại test vẫn xanh trong khi mô tả một dải app không còn có. Thêm nhóm so chữ: ba chỗ
> quảng cáo dải zoom (`index.html` title · **key VÀ value** của nó trong `i18n.js` · `help.js`
> hai ngôn ngữ) được so **trực tiếp với `ZOOM_MIN`/`ZOOM_MAX`** — bẫy thật ở đây là **key i18n
> chính là chuỗi tiếng Việt trong markup**, sửa markup mà quên key thì bản tiếng Anh âm thầm hiện
> tiếng Việt (`t()` trả lại đầu vào, không báo lỗi). Kiểm chứng âm bản: đặt `ZOOM_MAX = 6` →
> **đỏ 5 ca**, gồm cả 3 ca chữ.
>
> **Một ghi chú về quy trình:** cây làm việc lúc đó đang **chậm 2 commit** so với origin (v0.2.66
> + v0.2.67 đã phát hành từ máy/session khác trong khi `package.json` ở đây vẫn là 0.2.65). Nếu
> cứ patch-bump và publish thì bản 0.2.66 phát ra từ cây này sẽ **đè lên một tag đã tồn tại** và
> OTA sẽ đẩy người dùng "lên" một bản **mất hai tính năng**. Đã `git pull --ff-only` rồi mới làm
> tiếp, và số bất biến của lần này phải đổi **BI-76 → BI-78** vì upstream đã lấy 76 và 77.

> **v0.2.67 — sao chép chú thích sang file PDF khác (tab khác / cửa sổ khác).**
>
> Câu hỏi của người dùng là **khả thi hay không**, nên việc bắt đầu bằng khảo sát chứ
> không bằng code. Kết luận: rẻ hơn nhiều so với vẻ ngoài, vì **bốn bài toán khó nhất đã
> được giải sẵn** từ v0.2.52 và lời giải đó vốn không phụ thuộc tài liệu:
>
> - toạ độ annot nằm trong **không gian điểm PDF scale-1** (`editor.js` §đầu file, đo lại
>   ở `layer.dataset.w = cw / state.scale`) → độc lập cả zoom **lẫn** tài liệu;
> - `copySelected()` đã xoá `id` + `_managed`, tức bản sao đã “cắt rốn” khỏi file gốc;
> - `fitShift(unionBounds(...))` đã kẹp biên cho “dán sang trang nhỏ hơn” — chính là ca
>   liên-tài-liệu;
> - schema hộp văn bản là **JSON tự chứa**, không tham chiếu gì tới file nguồn.
>
> Nói cách khác **“dán sang tài liệu khác” bằng đúng “dán sang trang khác”**; rào cản duy
> nhất là ranh giới process (mỗi tab một `WebContentsView`). Việc thực làm chỉ là bắc cầu
> qua main: `objClip` + `annots:clip-write`/`clip-read`, broadcast bỏ qua chính tab gửi.
>
> **Cái bẫy quyết định thiết kế (BI-77).** Handler `paste` phải quyết định **đồng bộ** có
> `preventDefault()` hay không, vì luật bàn giao với đường dán-ảnh của `capture.js` dựa
> vào chỗ đó. Nếu đổi thành `await readAnnotClip()` thì câu trả lời về **sau** khi event
> đã bubble → `Ctrl+V` khi dán hai lần, khi không dán gì, **tuỳ thời điểm**, không ném
> exception. Nên: main **chỉ đẩy**, `adoptSharedClip` ghi thẳng vào chính biến `clip` cục
> bộ — nhờ vậy `pasteClip`, guard của listener `paste` và nút “Dán” **không sửa một dòng
> nào**. Đó là lý do bản vá không đụng vào logic dán sẵn có.
>
> **Một lỗi bắt được lúc thiết kế, không phải lúc test:** clip nhận từ tab khác mang
> `page: -1`. Giữ `srcPage` sẽ khiến trang 0 của file B bị nhầm là trang nguồn của file A,
> làm **mọi** lần dán liên-tài-liệu lệch 12pt khỏi chỗ đã copy — sai lặng lẽ, và sai trong
> file đã lưu.
>
> **Ảnh cố ý không qua IPC** (`SHARE_EXCLUDED`): ảnh mở lại là base64 **nhiều MB**, đẩy
> qua IPC mỗi lần `Ctrl+C` đúng là cái giá mà ghi chú “clipboard riêng từng tab” đã từ chối
> trả. Ảnh vẫn copy **trong cùng tab** y như cũ. Một lần copy không có mục nào chia sẻ được
> thì **xoá** clip chung, không để clip cũ đứng lại.
>
> **Lưới mới `npm run test:clip` (56 ca).** Nhóm §5 **chạy thật** handler của `main.js` (cắt
> khỏi source, ép qua stub) chứ không chỉ khớp regex — chứng minh broadcast bỏ đúng tab gửi
> và payload rỗng thì xoá clip. Kiểm bằng **mutation test**: bẻ `page: -1` → 2 ca đỏ; bẻ
> guard `paste` thành `await` → 2 ca đỏ. Ca định vị listener còn khẳng định thân hàm **khác
> rỗng**, vì bản đầu của lưới này *pass giả* khi regex trượt CRLF.
>
> **Sửa kèm một comment đã lệch:** khối “WHAT IT CANNOT DO” trong `editor.js` viết ở
> v0.2.52 vẫn khẳng định mây/chữ nhật/elip/vẽ tay bị dán chết khi bake — nhưng chúng đã vào
> `MANAGED_KINDS` từ v0.2.61/v0.2.63. Nay danh sách đúng: chỉ còn ✓/✗, tô sáng, gạch chân,
> gạch ngang và đoạn đo là bị dán chết.

> **v0.2.66 — ô “Trong suốt” đổi thành “Không nền”, và nó thôi làm mất màu nền của bạn.**
>
> Người dùng hỏi thẳng: *“ô checkbox Trong suốt đang hoạt động cụ thể như thế nào? Tôi click
> vào thì chỉ thấy độ trong suốt tăng giảm, mà việc đó slider đang làm tốt.”* Câu hỏi đúng.
> Ô đó **không** phải control độ trong suốt — nó là công tắc tắt/bật cả lớp nền — nhưng
> **hai lỗi im lặng** làm nó vừa vô dụng vừa phá dữ liệu (BI-76). Cả hai còn nguyên ở
> v0.2.65:
>
> - **Bỏ tick trên vật thể đang chọn thì mất màu của chính nó.** `syncControls()` khi chọn
>   một vật thể chỉ ghi **DOM**, cố ý — `ed[slot.*]` là mặc định cho vật thể **sau**. Nhưng
>   `applyFillToSel()` lại đọc `effFill()`/`ed[slot]`. Kết quả: chọn chữ nhật nền **vàng
>   40%** → tick → bỏ tick → nó quay lại **TRẮNG 100%**, trong khi ô màu vẫn hiện vàng và
>   slider vẫn hiện 40%. Mất dữ liệu, cộng một thanh công cụ nói dối. Nay `applyFillToSel`
>   đọc `fillFromCtls()` — ba ô control là sự thật của vật thể đang sửa;
>   `effFill()`/`effFillOpacity()` **vẫn sống** cho đường tạo mới, nơi `ed[slot]` mới là
>   câu trả lời đúng.
> - **Slider về 0% để lại ô tick TRỐNG.** Vật thể mang một lớp nền **vô hình** mà control
>   báo “đang có nền” — đúng cái làm ô tick trông như bản sao của slider. Nay 0% và ô tick
>   là **một** trạng thái: kéo về 0 thì tự tick, bỏ tick khi đang ở 0 thì slider nhảy lên
>   100% (bật nền thì phải *thấy* nền). Và **hai số 0 được dọn riêng** — số trên slider
>   (vật thể đang sửa) với `ed[slot.opacity]` (vật thể sau) — nếu không, cửa hông “kéo về 0,
>   chọn vật thể 70%, bỏ tick, vẽ hình mới” lại cho ra một hình vô hình.
>
> **Đổi tên nhãn: `Trong suốt` → `Không nền`.** Cái tên cũ đọc như một **mức** của **Mờ
> nền**, và đó chính là chỗ hiểu nhầm. Tooltip nói rõ nó là nút mute: bỏ tick là bật lại
> **đúng màu và đúng độ mờ đang hiện**. Cập nhật cả i18n (EN: *No background*), Hướng dẫn
> sử dụng in-app (VI + EN) và `HUONG-DAN-SU-DUNG.md`.
>
> **Ba handler thành hàm CÓ TÊN** (`onFillColorInput` / `onFillNoneToggle` /
> `onFillOpacityInput`, cộng `setFillOn` / `setFillPctCtl` / `fillFromCtls` /
> `clampFillPct`). Tới v0.2.65 chúng là thân arrow inline — không lưới nào gọi được, nên
> hai lỗi trên nằm ngoài mọi test. Nay `npm run test:defaults` §4c **chạy thật** cả ba trên
> DOM giả + mục tiêu giả (**131 ca**, gồm ca canh gác quét **36 tổ hợp** trạng thái×hành
> động để chứng minh không hành động nào để lại “có nền @ 0%”), và §4d ghim nhãn + tooltip
> khớp từ điển i18n. Bản sửa được kiểm bằng cách **hoàn nguyên cả ba nửa** → **11 ca đỏ**,
> kể cả đúng con số `#ffffff` của vụ mất dữ liệu.
>
> **Giữ nguyên toàn bộ v0.2.65:** `fillTargetAnnot` (mục tiêu là hộp đang gõ, không phải
> `ed.sel`), guard `a.kind !== kind`, `refreshFillSwatch` + chip caro, listener uỷ quyền
> trên `#edit-bar`, và luật `renderLayer` cõng hộp gõ (BI-75) — 78 ca của lưới đó vẫn xanh.
> Handler **không** tự gọi `refreshFillSwatch()`: listener uỷ quyền nổi bọt **sau** chúng
> nên đã thấy vật thể cập nhật.
>
> **CỐ Ý không làm:** `#ed-color` đổi màu cho **cả nhóm** Ctrl+click, ba ô nền thì vẫn chỉ
> áp cho **một** mục tiêu. Mở rộng ra nhóm cần một luật lọc theo `kind` riêng cho từng chế
> độ (dưới Select là nhóm trộn box+elip; dưới công cụ vẽ là guard `a.kind !== kind` của
> v0.2.65), tức là một thay đổi **hành vi** giữa vùng code v0.2.65 vừa viết lại. Để riêng
> cho một bản sau.

> **v0.2.65 (bản trước)** — chi tiết ngay dưới.

> **v0.2.65 — nền hộp văn bản: chọn được, THẤY được. Và một đường mất chữ đã bị bịt.**
>
> v0.2.64 ship phần nền **đúng** (hình học, nhân alpha, round-trip đều đo được) nhưng
> **không kiểm chứng được**: người dùng báo “edit thì ổn, lần đầu thì không nuột, màu và độ
> trong lúc làm không kiểm chứng được”. Bốn nguyên nhân, cả bốn đều im lặng — không lỗi,
> không cảnh báo (BI-75):
>
> - **ba ô Nền là `<input>` thường** ⇒ `mousedown` vào chúng làm textarea `blur` ⇒
>   `commit()` chạy ⇒ hộp ra đời với **nền CŨ**, giá trị vừa chọn chỉ ăn vào hộp **sau**.
>   Kéo `%` sau đó cũng vô hiệu: `applyFillToSel` thoát ngay khi `ed.sel == null`, mà đường
>   tạo hộp văn bản **không** set `ed.sel`. Mẹo `mousedown → preventDefault()` của các nút
>   B/I/U **không dùng được** ở đây — trên `range` nó giết cú kéo, trên `color` nó chặn hộp
>   chọn màu mở ra. Chỗ đúng là handler `blur`, lọc theo `e.relatedTarget`.
> - **`applyTextCss` không tô nền**, mà `.annot-text-edit` lại là **trắng 92%** ⇒ “trong
>   suốt” và “trắng 30%” khi gõ **trông y như nhau**, và cả hai trông như trắng đặc.
> - **`syncControls` chỉ đẩy màu vào `#ed-fill` khi annot CÓ nền** ⇒ bỏ tick Trong suốt thì
>   `effFill` trả màu của slot, không phải màu đang hiện trên ô: nhìn một màu, ra một màu.
> - **`<input type=color>` chỉ vẽ được hue**, không vẽ được alpha ⇒ thêm ô xem trước
>   `#ed-fill-swatch`: màu × % đè trên ô caro, đọc từ chính ba ô control.
>
> **Cái bẫy đi kèm, nguy hiểm hơn cả bốn cái trên — và nó chỉ mở ra VÌ bản sửa F1.** Bỏ
> chốt-khi-blur nghĩa là hộp gõ chữ sống sót qua lúc mất focus. Nhưng `renderLayer` làm
> `layer.innerHTML = ""` và hộp gõ là **con của layer đó**, còn Chromium **không phát
> `blur`** khi xoá phần tử đang focus ⇒ `commit` không bao giờ chạy ⇒ **mất chữ đang gõ,
> không annot, không bước undo, không một dòng lỗi**. Nên `renderLayer` giờ **cõng** hộp gõ
> qua lần dựng lại và trả lại cả **con trỏ** (`innerHTML = ""` chỉ tháo rời — node, `value`,
> vùng chọn, listener đều sống nhờ tham chiếu; focus thì không). Và bộ lọc phải là
> `#edit-bar [data-ctl]`, **không** phải `#edit-bar`: `#ed-tools` cùng Copy / Dán / Áp dụng
> nằm **bên trong** nó, nới ra là mất chữ ở mỗi lần đổi công cụ và mỗi lần bấm Áp dụng.
>
> Ba ô Nền khi hộp gõ đang mở nhắm vào **`ed._taAnnot`** (hộp đang gõ), **không bao giờ**
> `ed.sel`: `setTool` không deselect nên lựa chọn cũ sống qua lần đổi công cụ, và **nó có
> thể cũng là một hộp văn bản** — không phép kiểm `kind` nào phân biệt được.
>
> **Lỗi thứ sáu, tìm thấy khi làm F1:** để một hình chữ nhật đang chọn rồi đổi sang công cụ
> Hộp văn bản và kéo Mờ nền — code cũ ghi `effFill("box")` (giá trị không đổi của chính nó)
> trở lại hình đó: không thấy gì, nhưng **tốn một bước undo và bôi bẩn phiên** mỗi lần nhích
> thanh trượt. Nay `applyFillToSel` từ chối mục tiêu có `kind` khác `kind` đang hiển thị.
>
> Phạm vi được chốt với người dùng là **cả thanh Chỉnh sửa + bảng Định dạng**, nên cỡ chữ /
> phông / B-I-U / canh lề / giãn dòng cũng hết chốt hộp sớm và cũng preview trực tiếp —
> bằng **một** listener uỷ quyền trên `#edit-bar, #fmt-panel`, không phải 20 handler (đúng
> lý do `FILLABLE_KINDS` tồn tại). Hộp gõ **ghi chú** và **nhãn mũi tên** cố ý **không**
> đổi: cùng loại vấn đề nhưng không ai báo, và các ô kiểu chữ của chúng không có Nền.
>
> ---
>
> **Lưới:** `npm run test:defaults` **61 → 78 ca** (nhóm mới “the Nền controls survive an
> open text editor”, 16 ca, toàn bộ là canh-gác). Vì lưới này là **assertion trên source**,
> ba ca then chốt đã được hoàn nguyên tạm để kiểm là chúng **thực sự đỏ** — cổng `blur`,
> khối `keep` của `renderLayer`, và fallback màu của `syncControls` — rồi phục hồi.
> 18/18 lưới renderer xanh · 13/13 file test Python xanh. Phần **trực quan** máy không kiểm
> được: 9 mục kiểm tay mới nằm ở hàng “Nền hộp văn bản” trong
> [docs/REGRESSION-GUARD.md](docs/REGRESSION-GUARD.md) §5.

> **v0.2.64 — ẩn trang bằng mật khẩu · nền phía sau chữ trong hộp văn bản.**
>
> Cả hai bắt đầu bằng một **nghiên cứu khả thi** trước khi viết dòng code nào:
> [docs/RESEARCH-2026-08-28-hide-pages-textbg.md](docs/RESEARCH-2026-08-28-hide-pages-textbg.md).
> Bốn probe chạy thật (pdf-lib 1.17.1, PyMuPDF 1.27.2.3, Electron thật, và chính
> `annot-text.js`) đã quyết định gần như toàn bộ thiết kế. Các bất biến mới: **BI-71 →
> BI-74** trong [docs/REGRESSION-GUARD.md](docs/REGRESSION-GUARD.md); **BI-75** là hậu kiểm
> của phần nền hộp văn bản, thêm ở v0.2.65.
>
> ---
>
> **1. Ẩn trang có khoá — `renderer/page-vault.js` (mới) + `npm run test:vault` (66 ca).**
>
> Ẩn trang _i_ = bóc trang ra thành PDF 1 trang → **AES-256-GCM** (khoá PBKDF2-SHA256,
> salt + IV riêng cho từng trang) → **thay** bằng một trang giữ chỗ cùng khổ giấy, cùng
> `/Rotate`, in dòng “🔒 TRANG ĐÃ ẨN” → ciphertext cất trong stream thô treo vào **page
> dict** của chính trang giữ chỗ, khoá `/NabuVault`.
>
> **Bốn quyết định đều là kết quả ĐO, không phải khẩu vị:**
>
> - **Cất ở catalog là mất trang.** `reorderPages()` (`app.js`) dựng lại tài liệu bằng
>   `PDFDocument.create()` + `copyPages()`; probe in ra `MISSING` cho khoá catalog và
>   `PAGE-BLOB` cho khoá page-dict. Tức là **kéo thả sắp xếp một cái là bay sạch trang
>   ẩn** — không lỗi, không cảnh báo. (BI-72, lưới V4.)
> - **Đặt tên khoá `/NabuKind` cũng là mất trang.** `stripManagedFromPage` xoá **mọi**
>   annot mang khoá đó, và nó chạy ở mỗi lần bấm Áp dụng. Namespace riêng, trên page dict
>   chứ không phải annotation. (BI-72, lưới V7.)
> - **`/Filter /FlateDecode` phải ĐỌC, không được từ chối.** Đo được: sidecar của chính
>   app (`doc.tobytes(deflate=True)` trong `/add-page-numbers`, `/edit-text`, `/compress`,
>   Tìm & Thay thế) nén lại stream ta ghi ra. Luật BI-37 (“có filter ⇒ bỏ qua”) đúng cho
>   **ảnh** — hậu quả là ảnh chỉ đọc — nhưng ở đây hậu quả là **mất trang vĩnh viễn**. Nên
>   `readVaultBytes` tự giải nén bằng `DecompressionStream("deflate")`. (BI-73, lưới V8/V9.)
> - **Bản rõ còn nằm trong undo + file recovery.** `pushUndo()` giữ snapshot trước-khi-ẩn
>   trong RAM và `autosaveTick` đã có thể ghi nó xuống đĩa. Nên ẩn xong: `resetHistory()`
>   + ghi đè bản recovery. Đánh đổi: **Ctrl+Z không hoàn tác được thao tác ẩn** — hộp thoại
>   nói trước. Đây là **ngoại lệ có chủ ý của BI-3**. (BI-74.)
>
> **Không cần sidecar, không cần main process:** đo được rằng renderer `file://` dưới
> `sandbox: true` **là secure context**, nên `crypto.subtle` (AES-GCM + PBKDF2) và
> `DecompressionStream` đều chạy — cùng một đoạn code chạy trong app và trong lưới node.
>
> **1 trang ẩn = 1 trang giữ chỗ**, nên **số trang không đổi**: “trang 7/12” vẫn là 7/12,
> và blob **đi theo trang của nó** qua reorder / ghép / tách / chuyển tab.
>
> ---
>
> **2. Nền phía sau chữ trong hộp văn bản — và cái bẫy hình học đã suýt dính.**
>
> Cả hai đường bake của hộp chữ (dán cứng `drawOneAnnot` **và** `/AP` của
> `addManagedAnnot`) đều gọi chung `renderTextPng`, nên phía PDF chỉ phải sửa **một chỗ**.
> Phía màn hình thì **không** dùng `el.style.background` — đo được:
>
> ```
> element box (màn hình) : left = a.x + 0.00   w = 93.00
> raster  box (PNG bake) : left = a.x − 2.40   w = 93.33
> ```
>
> Cùng kích thước, lệch đúng `pad = fontSize × 0.15`, vì chữ trên màn hình vẽ từ góc
> trên-trái của `<div>` còn trong PNG nó thụt vào `pad` cả 4 phía. Chữ lệch 2.4pt thì
> không ai thấy; **mép một mảng màu lệch 2.4pt thì thấy ngay**. Nên nền là một `<div>`
> **lót** đặt ở `(−pad, −pad)`; đo lại trên Chromium thật: sai lệch **tệ nhất 0.333pt**.
> Chụp pixel để chứng minh nền **nằm dưới** chữ và không tràn ra ngoài. (BI-71.)
>
> Hộp văn bản có **slot màu nền riêng** (`ed.textFill*`, `FILL_SLOTS`) — đặt nền trắng cho
> chữ không làm khung chữ nhật vẽ sau đó cũng trắng.
>
> Hậu kiểm của phần nền này là **v0.2.65** (khối trên cùng) — thiết kế đúng, nhưng người
> dùng không kiểm chứng được nó trước khi bị chốt. Xem BI-75.
>
> ---
>
> **Lưới:** 18/18 lưới renderer xanh (thêm `npm run test:vault` — 66 ca, trong đó V4–V7 là
> bốn ca sống-sót nói trên) · 13/13 file test Python xanh.

> **v0.2.63 — bản dịch không còn đè lên bản gốc · nét vẽ tay sửa lại được sau khi Lưu ·
> xoay chữ trong hộp văn bản · bản phát hành chuyển sang repo riêng.**
>
> ---
>
> **1. Dịch PDF đè lên bản gốc — HAI lỗi độc lập chồng lên nhau, đã ĐO trên file người
> dùng gửi, không suy luận.** (BI-67)
>
> - **1a. Chữ nhìn thấy KHÔNG phải chữ.** Content stream của trang là **775 KB** toàn
>   `m/l/c/f` — **33 đường tô đặc** vẽ ra toàn bộ chữ, cộng một lớp font **Type3 rỗng**
>   chỉ để `get_text` đọc được (khuôn xuất “giữ chữ tìm được” của InDesign/Canva).
>   `apply_redactions` xoá đúng lớp vô hình đó — `get_text` về **0 ký tự** — nhưng trang
>   render **y hệt trước**, vì `graphics=PDF_REDACT_LINE_ART_NONE` (thêm ở v0.2.43 để cứu
>   gạch chân + ô bảng có nền) nói *đừng đụng vào nét vẽ*, mà mực **chính là** nét vẽ. Nói
>   cách khác: đây là **hồi quy của v0.2.43** — v0.2.23 gọi `apply_redactions()` trần và
>   file này khi đó vẫn sạch.
> - **1b. bbox của span lệch xuống đúng một dòng.** MuPDF báo
>   `bbox=(56, 43, 71.6, 57) origin=(56, 43)` — **đường chân nằm trên cạnh TRÊN** của hộp,
>   trong khi mực thật ở `y 32.94..43.17`. Nên **cả** ô redact **và** ô `insert_textbox`
>   đều thấp hơn chữ một dòng. Lỗi này cũng làm **“Sửa nội dung”** và **Tìm & Thay thế**
>   đặt sai chỗ trên cùng loại file.
> - **Bật lại xoá nét vẽ KHÔNG cứu được — đã thử cả ba chế độ.** `REMOVE_IF_COVERED` và
>   `REMOVE_IF_TOUCHED` chỉ xoá những sub-path heuristic cho là bị phủ: tiêu đề quay lại
>   **mất dấu** (“PHAM VI CÔNG VIEC”), gạch ngang trang biến mất. Đổi một lỗi lộ lấy một
>   lỗi bẩn.
> - **Cách vá.** (i) Sửa bbox ở **tầng chung** `_page_text_dict` — cửa duy nhất mà
>   `/text-spans`, `/text-find` và `_page_text_blocks` cùng đi qua, nên ba tính năng không
>   thể bất đồng về chỗ của một chữ. Luật chỉ nổ khi `origin.y - y0 < 0.25*size` trên
>   **dòng ngang**; font thật cho ≈`0.9*size` nên tài liệu bình thường không chạm tới.
>   (ii) **Đo** thay vì đoán: render trang **72 dpi trước và sau** `apply_redactions`;
>   block nào **không đổi một pixel** thì redact chứng minh là không xoá được gì ⇒ che nền
>   bằng màu lấy từ dải ngay **trên/dưới** block. Dải không đồng màu (ảnh, gradient) ⇒
>   **không vẽ gì**, đếm vào `blocks_uncleaned` và **báo cho người dùng**.
> - Kết quả trên chính file đã báo lỗi: **48/48 block** được che, `uncleaned = 0`, ảnh —
>   logo — gạch ngang **còn nguyên**, không còn một chữ Việt nào lộ ra.
>
> **2. Trang bị bỏ qua giờ được ĐẾM (BI-68).** Cùng file đó: Gemini chỉ trả kết quả cho
> trang 1/3, hai trang kia ra **nguyên tiếng Việt** và app báo **thành công**. `success`
> chỉ có nghĩa “đã tạo được file”; `pages_failed` / `blocks_uncleaned` vào response và
> toast đổi sang `warn`.
>
> **3. Nét vẽ tay (`draw`) vào `MANAGED_KINDS` (BI-69).** Lớp thứ hai sau bộ bốn hình học
> của v0.2.61, `/AP` **vector** qua `drawSvgPath`. Cái mới mà không kind nào trước đó cần:
> `draw` thêm một điểm **mỗi lần chuột di chuyển**, nên điểm phải **thưa hoá** (RDP,
> `tol = 0.3 pt ≈ 0.1 mm`) trước khi vào `/NabuData` — và phép thưa hoá phải **lũy đẳng**,
> nếu không thì lưu → mở lại → lưu bào mòn đường cong mỗi vòng. Hai đường ghi vẽ **cùng một
> hình bằng hai primitive khác nhau**: flatten giữ `drawLine` từng đoạn (mỗi đầu mút `map`
> riêng ⇒ đúng trên trang xoay mà không cần `rotate:`, đúng cái bẫy BI-45), `/AP` là một
> polyline — chúng bằng nhau **chỉ khi** cả hai bo tròn, vì *một đầu bo tròn ở mỗi mối nối
> chính là một mối nối bo tròn*.
>
> **4. Xoay chữ trong hộp văn bản, góc tự do (BI-70).** Góc nướng thẳng vào **RASTER** —
> appearance của hộp văn bản vốn đã là PNG, nên xoay glyph trên canvas không tốn gì thêm và
> annot vẫn là stamp **thẳng trục**: `apMatrixFor`/`apRectFor` giữ nguyên một nghĩa duy
> nhất (“trang bị xoay”) và **toàn bộ lưới BI-59 / test:rotate không phải đụng tới**. Bất
> biến duy nhất: xoay **không được làm dịch tâm** raster — canvas phình ra, `ox`/`oy` trả
> lại đúng **một nửa** phần phình. Đo trong trình duyệt thật ở 0/30/90/-45/180°: lệch tâm
> giữa overlay và raster là **3.64 px ở mọi góc, kể cả 0°** — tức là hằng số đệm PNG có
> sẵn, xoay **không** thêm sai số nào. Chọn/kéo miễn phí vì hit-test là
> `e.target.closest(".an")`.
>
> **5. Bản phát hành chuyển sang `darkend16987/NabuPDF-Releases`.** `app-update.yml` được
> ghi **vào bên trong** bộ cài, nên máy đã cài v0.2.62 sẽ **mãi mãi** hỏi repo cũ và không
> có cách nào báo cho nó. Vì vậy **v0.2.63 phát hành lên CẢ HAI repo** — repo cũ nhận đúng
> một lần để những máy đó nhảy sang được — và từ v0.2.64 chỉ còn repo mới. Cùng một bộ file,
> **không** build lại giữa hai lần đăng (nếu không `latest.yml` và `.exe` sẽ lệch sha512).
>
> Lưới: python **13/13** (`test_helpers` +10 ca thuần cho bbox, `test_translate_layout`
> +4 ca dựng file cho che nền / từ chối che / đếm trang hỏng); JS
> `test:cloud` 175→189, `test:managed` 162→215, `test:rotate` 545→645, `test:text` 105→118.
> **Mỗi** nhóm mới có **ca canh gác**: bỏ phần che nền ra thì ca dịch báo “98% of the block
> is still solid ink”. BI-67 · BI-68 · BI-69 · BI-70.

---

> **v0.2.62 — “Sửa nội dung” và chữ thay thế của Tìm & Thay thế không còn tự xoay trên bản vẽ nằm ngang.**
> Một lớp lỗi **mới**, cùng họ với BI-45/BI-65 nhưng ở **tầng khác**: hai bản vá trước ở đường bake
> **chú thích** (pdf-lib, renderer); lần này là chữ **thật** của trang (PyMuPDF, sidecar), và hai
> đường **không** dùng chung một dòng số học nào — nên vá một bên chưa hề vá bên kia.
>
> **1. Nguyên nhân — đã ĐO, không suy luận.** `page.insert_text` (và **mọi** hàm ghi nội dung của
> PyMuPDF) vẽ ở không gian trang **CHƯA XOAY** và **bỏ qua hoàn toàn** `/Rotate`: cùng một lệnh gọi
> trên trang 0°/90°/180°/270° cho ra **cùng một** bbox, **cùng một** `dir (1,0)`. `get_text` cũng báo
> ở đúng không gian đó. Nên `/edit-text` **không có cách nào biết** chữ nó đang thay chạy theo chiều
> nào — nó vẽ **mọi** đoạn từ trái sang phải. Trên bản vẽ `/Rotate 90`, chữ gốc chạy **DỌC** trong
> không gian chưa xoay để đọc **xuôi** sau khi viewer xoay lại ⇒ chữ vẽ lại ra **quay 90°**.
>
> **2. `page.rotation` là câu trả lời SAI, và đây là con số.** File report
> (`260521_CLD_NAVY_SGSU`, 30 trang, **trang nào cũng** `/Rotate 90`) có **5799** đoạn đọc xuôi
> `dir (0,-1)` **và 902** nhãn kích thước dựng dọc `dir (-1,0)`, cộng 40 nhãn dẫn **chéo** 15°–49°.
> Một góc trang không mô tả được cả hai nhóm đầu; vá theo góc trang thì 902 đoạn kia chỉ đổi từ lệch
> 180° sang lệch 90°. Nguồn sự thật là `line["dir"]` của **chính đoạn chữ**, nên nó đi suốt
> `/text-spans` · `/text-find` → renderer → `/edit-text` (trường `dir` mới, mặc định `None`).
>
> **3. Ba phép tính, không phải một** — sửa mỗi chiều vẽ là biến một lỗi **lộ** thành hai lỗi **im**:
> - **Chiều vẽ** đi bằng **ma trận `morph`**, không phải `insert_text(rotate=)`: `rotate` chỉ nhận bội
>   số 90 nên không làm được nhãn dẫn chéo. Đã đo `morph` **pixel-identical** với `rotate=` ở cả 4 góc
>   vuông, cả 1 dòng và nhiều dòng. Thứ tự **bắt buộc** là `Matrix(hscale,0,shear,1,0,0) * Matrix(θ)` —
>   nén ngang thuộc hệ **của chữ**, phép xoay mới đưa hệ đó ra trang; đảo lại thì trên đoạn đã xoay cái
>   nén rơi vào **chiều cao glyph** thay vì bước tiến (đo: `h=0.5` làm bề ngang 27.5→13.7 mà độ dài
>   111.1 **không đổi**).
> - **`hscale`/`vscale` (BI-25)** chia cho bề ngang / bề cao của bbox, mà bbox là **axis-aligned** ⇒
>   trên đoạn xoay 90° hai số **đổi chỗ**. Đoạn dài thì tỷ số rơi ra ngoài dải tin cậy nên bị loại
>   (may); đoạn **ngắn** thì rơi **vào trong** ⇒ chữ bị nén còn ~50% mà **không báo gì**. Nay chọn
>   `adv`/`thick` theo `quadrant`.
> - **Gạch chân** chạy theo `u_dir`/`n_dir` (dọc theo chữ / xuống dưới đường chân), và **nhánh retry**
>   của `insert_text` **giữ nguyên góc** — một fallback làm quay chữ 90° thì không phải fallback.
> - Góc **không** phải bội số 90 thì bbox axis-aligned **không tách được** thành “dọc theo chữ” /
>   “ngang qua chữ” ⇒ `quadrant = None` và **cả hai** phép chỉnh hình học bị **tắt**: thà không chỉnh
>   còn hơn chỉnh theo số đo đã biết là sai. Dưới `2°` thì **bắt** vào góc vuông (file thật có đoạn
>   lệch 0.11°).
>
> **4. Dải chết là hợp đồng.** Không có `dir` ⇒ `θ = 0` ⇒ `Matrix(0)` là ma trận đơn vị ⇒ `morph` về
> đúng biểu thức cũ ⇒ tài liệu Word/Excel bình thường ra **y hệt từng pixel** (ca `D3` đo đúng điều
> đó). Không có endpoint mới: Tìm & Thay thế vẫn ghi qua `/edit-text`, chỉ thêm **một** trường vào
> payload nó đã dựng — nên hai tính năng không thể lệch nhau.
>
> **5. Lưới.** `test_edit_text_rotate.py` **mới, 107 ca** (dải chết · **4×4** tổ hợp {góc trang}×{chiều
> chữ} · gốc đường chân · `/Rotate` không tự đổi sau khi sửa · trục hình học · gạch chân · góc chéo
> 30° · **đường Tìm & Thay thế đi hết vòng**). **Mỗi nhóm có ca canh gác** gửi `dir=None` để dựng lại
> đúng lỗi cũ và **đòi** kết quả phải SAI — bỏ ma trận `morph` ra thì lưới **đỏ 26 ca**, nên một lưới
> xanh mới có nghĩa. `test_text_find.py` 52→55, `test:find` 138→141. Python **13/13**.
> BI-66 + [docs/SPEC-text-edit-rotated.md](docs/SPEC-text-edit-rotated.md).
>
> **6. Phát hiện lúc đóng gói: v0.2.61 đã ship một sidecar CŨ HƠN chính commit release của nó.**
> Marker `dist/sidecar/SIDECAR_BUILD.json` trỏ `1f4cb69` (build 2026-08-13), còn commit release
> `7a65c08` **có** sửa 3 file Python — đúng cái đổi Gemini mặc định sang `gemini-3.5-flash-lite`
> (`api.py` +1 dòng vào `GEMINI_MODEL_CHOICES`, `config.py`, `gemini_agent.py`). Nghĩa là bản v0.2.61
> **đang phát hành** vẫn dùng model mặc định cũ và **không** có `gemini-3.5-flash-lite` trong danh
> sách chọn do sidecar trả về. Không crash, nhưng là đúng lớp lỗi mà `check-sidecar-fresh.js` sinh ra
> để chặn — dấu hiệu là **sửa `.py` SAU khi đã build installer** rồi gộp vào cùng commit release.
> v0.2.62 rebuild sidecar nên nhận cả bản vá này. **Luật giữ nguyên: đừng bao giờ
> `SKIP_SIDECAR_CHECK=1`** — và thêm một luật nữa: **build installer là bước CUỐI**, sửa `.py` sau đó
> thì phải build lại.

---

> **v0.2.61 — chữ nhật · elip · khoanh mây sửa lại được sau khi Lưu, bằng `/AP` VECTOR.**
> Bốn kind (`box`, `ellipse`, `cloud`, `cloudpen`) vào `MANAGED_KINDS`, cộng một lưới
> mới cho hướng trang mà lâu nay chưa ai phủ.
>
> **1. Vector `/AP`, không phải PNG.** Chữ và mũi tên rasterise vì mực của chúng là
> glyph tiếng Việt — nhúng font để vẽ được "Nghiệm thu" là bài toán ta cố ý không có.
> Hình học thì khác: pdf-lib **export sẵn** đúng những hàm sinh operator mà
> `page.drawRectangle` / `drawEllipse` / `drawSvgPath` gọi bên trong, nên appearance
> dùng **chính đường vẽ** của nhánh flatten trong `drawOneAnnot`, chỉ đổi chỗ chứa
> (Form XObject thay vì content stream). Được ba thứ: nét **không mờ** ở mọi mức zoom
> và khi in, tốn vài chục byte thay vì bitmap supersample, và vì hình học đến từ **cùng
> một hàm** nên bản sửa-lại-được **không thể** trôi khỏi bản flatten.
> - `shapeAppearance()` (managed-codec.js) là hàm thuần, trả cả `ox`/`oy` — toạ độ lớp
>   phủ của góc dưới-trái form — nên `addManagedAnnot` map **đúng một điểm** cho cả bốn
>   kind. Cố ý: `pad` của hộp (nửa nét bo mí) khác `pad` của mây (trọn một bướu **cộng**
>   nét), và để chỗ gọi tự suy ra là bốn cơ hội lệch một bề rộng nét.
> - Mây chồng **hai** lớp đệm: `annot-geom` đã dịch path đi một `bump` (đệm hình học,
>   dùng chung với `<svg>` của lớp phủ), `/BBox` còn phải cộng đệm **nét** nữa. Nhầm là
>   viền bị gọt.
> - `drawSvgPath` **lật trục y**, nên neo của nó là góc **TRÊN**-trái hộp path —
>   `(lw, hPt - lw)` trong form, không phải `(lw, lw)`.
> - Bên trong form **luôn** vẽ ở `degrees(0)`; `/Matrix = R(angle)` mới là thứ quay.
>   Truyền góc trang vào đây là **quay hai lần** (đúng lỗi BI-45 cũ).
> - Độ mờ nền đi bằng ExtGState ghi **trực tiếp** trong `/Resources`, không đăng ký
>   thành object gián tiếp — object gián tiếp là thứ thứ tư mà `collectManagedChain`
>   không giải phóng, rò rỉ mỗi lần bake (lớp lỗi BI-38).
> - Đa giác suy biến (<3 điểm) bị từ chối ở **cả hai** đầu ghi và đọc.
> - `deserializeManaged` rơi về **literal** `#000000`, không bao giờ về màu mặc định
>   đang nhớ — nếu không, ngày người dùng đổi màu thì mọi hình trong file cũ đổi theo.
> - Lưới: `test:managed` 139→162, `test:rotate` 185→545. BI-64.
>
> **2. Lưới HƯỚNG TRANG (§7 của `test:rotate`) — phần lâu nay bị hở.** "Trang ngang" là
> **hai** thứ khác nhau: `/MediaBox` **rộng** (bản vẽ CAD, `/Rotate 0`) và `/MediaBox`
> **cao + `/Rotate 90`** (ảnh scan dựng đứng bị xoay). Lưới cũ chỉ phủ nghĩa thứ hai.
> Bộ hồ sơ thật có cả hai, thường **trong cùng một file**.
> - §7(a) chạy mọi kind vector trên `/MediaBox` rộng × 4 góc xoay.
> - §7(b) dựng **một** tài liệu 4 trang {dọc 0°, ngang 0°, dọc 90°, ngang 270°}, bake
>   trong một lượt đúng như `bakeInPlace`, so **từng trang** với đáp án một-trang của
>   chính nó — cộng kiểm `/Rotate` và khổ giấy **không đổi** sau khi bake ("áp dụng xong
>   trang tự quay" có hai đường gây ra, đây là đường thứ hai).
> - Ca guard nhấc `vp1` ra ngoài vòng lặp (dùng map của trang 0 cho mọi trang) và
>   **đòi** kết quả phải sai ở trang 1–3 — lớp lỗi này **tàng hình** trong tài liệu một
>   hướng.
> - §7(c) chốt đường redact: `bakeWithRedaction` **không** copy trang bị che mà dựng
>   trang **mới** `[vp1.width, vp1.height]` **không `/Rotate`** — nó cố ý *phẳng hoá*
>   xoay, vì PNG đã ở hướng hiển thị. Cộng góc trang lên nữa là tờ ngang ra quay 90°.
> - BI-65.
>
> **3. Gemini mặc định → `gemini-3.5-flash-lite`.** Đổi ở `config.py` (default thật),
> `gemini_agent.py`, đầu `GEMINI_MODEL_CHOICES` (giữ 3.1 làm đường lùi), placeholder +
> ghi chú ở Cài đặt, README, SPEC. Người dùng **đã tự chọn** model thì giữ nguyên lựa
> chọn của họ — đó là thiết kế sẵn có.
>
> **Kiểm chứng bằng mutation test, không phải lập luận:** `pad = 0` → đỏ 8+4 ca; bỏ
> `/Matrix` → 12; neo thiếu `pad` → 24; neo `drawSvgPath` ở `(lw, lw)` → 49; quên
> `- g.pad` → 49; `rotate: degrees(90)` trong form → 98. Riêng `/BBox` không cộng nét
> thì **chỉ** `test:managed` thấy (mực không dời, chỉ bị cắt) — hai lưới bù nhau.
> pdf.js (viewer của chính app) sinh `constructPath/stroke/setGState/fillStroke` cho cả
> 4 trang trộn hướng ⇒ vẽ được `/AP` vector và giải được ExtGState độ mờ.

_Cập nhật trước: 2026-08-13 · v0.2.60_

> **v0.2.60 — màu chú thích mặc định đổi được + gộp nhiều PDF từ Explorer/kéo–thả.**
> Hai tính năng theo yêu cầu, cộng một lỗi có thật lộ ra khi làm tính năng thứ hai.
>
> **1. Màu mặc định của chú thích đổi từ vàng `#ffd54a` sang đỏ `#d32f2f`, và đổi được
> ở Cài đặt.** Trước đây `ed.color` là hằng số cứng, không có nơi nào để đổi lâu dài —
> đổi bằng ô Màu trên thanh chỉ có hiệu lực tới lần mở app kế tiếp. Nay:
> - `colorSlotFor()` (đã có từ trước cho ✓/✗) mở rộng thành một `Map` — nguồn sự thật
>   duy nhất cho "kind nào lấy màu ở slot nào". **9 kind** theo màu chung mới (hộp văn
>   bản, mũi tên, mây, mây vẽ tay, chữ nhật, tròn, bút vẽ, ghi chú, đo); **4 kind giữ
>   màu riêng vì màu của chúng là NGHĨA**: ✓ xanh (đúng), ✗ đỏ (sai), tô sáng vàng
>   (đỏ + `multiply 0.4` ra vệt hồng), che thông tin đen.
> - Lưu ở `localStorage` phía renderer (`nabu-annot-color`), theo đúng khuôn
>   `nabu-breadcrumb` — không phải `prefs.js` của main, vì chỉ renderer cần giá trị này.
> - Đổi màu ở Cài đặt **không** sơn lại vật thể đã vẽ (mặc định cho vật thể **mới**, như
>   `ed.fontSize`); ô Màu trên thanh vẫn hoạt động như cũ và **không** ghi vào Cài đặt.
> - Hai fallback `#ffd54a` trong `deserializeManaged()` (đọc file cũ không có `color`)
>   **giữ nguyên** — đó là hằng số của định dạng file, đổi là làm file đã lưu đổi màu
>   khi mở lại. Có ca test canh gác chặn việc này.
> - Lưới mới `npm run test:defaults` (49 ca) — BI-61.
>
> **2. Gộp nhiều PDF: chuột phải trong Explorer + kéo–thả vào cửa sổ.** Tái dùng 90%
> hộp thoại "Gộp file" đã có sẵn (không cần mở file trước) — chỉ thêm đường điền sẵn.
> - **Registry verb** "Gộp bằng Nabu PDF" cho `.pdf` (`build/installer.nsh`, ghi lúc
>   cài bằng `customInstall`, xoá lúc gỡ bằng `customUnInstall`). Sự thật của shell:
>   verb command-line được gọi **một lần cho mỗi file** chọn, không phải một lần cho cả
>   loạt — `%1` chỉ có một đường dẫn. `MultiSelectModel=Player` bắt buộc (thiếu thì
>   Explorer ẩn mục menu khi chọn >15 file). Bộ gom N-tiến-trình-thành-một-batch tái
>   dùng chính `requestSingleInstanceLock`/`second-instance` đã có trong app — dồn ra
>   module thuần `createCombineBucket` (factory nhận `exists`/`isReady`/`onBatch`) để
>   test được bằng node, vì `electron .` **không chạy được** ở máy dev này (đã đo
>   baseline). ⚠️ **Windows 11**: đây là verb registry cổ điển nên nằm trong "Hiện thêm
>   tùy chọn" (Shift+F10), không phải menu ngắn — menu ngắn chỉ nhận `IExplorerCommand`
>   qua sparse MSIX **đã ký**, mà build đang không ký (`SIGNING.md`).
> - **Kéo–thả nhiều PDF vào cửa sổ**: hỏi "Mở từng file" hay "Gộp thành một file" qua
>   nút thứ ba của `uiConfirm` (đã có sẵn cho lời mời khôi phục ở v0.2.59) — ba lựa
>   chọn vì `Esc` phải là "không làm gì cả", không thể mang nghĩa một trong hai hành
>   động. Giữ đúng **thứ tự đã kéo** (đường registry phải sắp theo tên vì shell không
>   cho biết thứ tự).
> - **Phát hiện phụ khi làm việc này — lỗi có thật, không phải hồi quy của bản này:**
>   handler `drop` cũ dùng `.find()` nên **kéo nhiều file chỉ mở được file đầu, các file
>   sau im lặng biến mất**. Và nó gác bằng `if (f.path && ...)`, mà **`File.path` đã bị
>   Electron 33 bỏ** (đo được: `typeof f.path === "undefined"`, dù typings `.d.ts` vẫn
>   khai nó — đừng tin typings, phải đo). Nhánh "mở tab mới" từng là code chết; mọi lần
>   kéo–thả rơi xuống `loadBytes` = **thay tài liệu đang mở**, không lỗi không cảnh báo.
>   Sửa bằng `webUtils.getPathForFile` (đã đo: dùng được trong preload `sandbox: true`),
>   giữ `f.path` làm fallback. Xem BI-63.
> - Lưới mới `npm run test:combine` (77 ca, gồm đối chiếu `installer.nsh` ↔ JS) +
>   `npm run test:confirm` mở rộng lên 35 ca.
>
> **Chưa test được ở máy dev** (không lái được `electron .` thật ở đây — đã đo baseline
> cũng không chạy): khoá registry thật, nhãn verb tiếng Việt không mojibake, đường
> `second-instance` thật, ca đua khoá lúc app chưa chạy. Phải test tay trên bản đã cài —
> danh sách đầy đủ ở `docs/REGRESSION-GUARD.md` §5 + BI-62/BI-63.

> **v0.2.59 — đợt SỬA LỖI theo report người dùng.** Ba thứ, hai trong số đó là bug đã
> nằm im nhiều bản.
>
> **1. Xoá chú thích đã áp dụng giờ mới thật sự xoá (BI-60).** Report: tạo một hộp văn
> bản → Lưu → vào Chú thích → xoá → **hộp quay lại**. Cơ chế xoá chưa bao giờ sai; **hai
> cái cổng** chặn không cho nó chạy, cả hai gác bằng `hasAny()` — tức hỏi *"còn gì để
> **thêm**?"* trong khi câu hỏi đúng là *"còn gì **thay đổi**?"*. Xoá hộp cuối cùng thì
> `ed.annots` rỗng ⇒ `hasAny()` false ⇒ **không bake** ⇒ annotation còn nguyên trong
> `state.bytes` ⇒ repaint vẽ lại. Cổng thứ hai trong `bakePending()` nghĩa là **Ctrl+S
> cũng không cứu được**, và `hasUnsaved` cùng lỗi nên xoá hết rồi đóng app thì **không
> hỏi gì**. Có từ **v0.2.35**, chỉ vỡ khi tài liệu **không còn chú thích nào** — nên test
> với hai hộp sẽ xanh, và đó là lý do nó ẩn được 12 bản. Sửa bằng `ed._importedManaged`
> (số annot round-trip mà `importManaged()` nhận quyền sở hữu từ file).
>
> **2. Xoá trắng nội dung hộp văn bản = xoá hộp.** Chốt `if (text && text !== ...)` có từ
> **v0.2.20** làm việc xoá nội dung thành **no-op im lặng** — chữ cũ hiện lại. Không giữ
> được hộp rỗng: `deserializeManaged` từ chối payload không có `text`, và `renderTextPng`
> sẽ bị đòi PNG cỡ 0. Nhánh ghi chú và nhãn mũi tên vốn đã đúng, chỉ `openTextEditor`
> lệch.
>
> **3. Lời mời khôi phục có lối ra.** Trước đây **Bỏ qua** không xoá gì nên **mỗi lần mở
> app lại hỏi**, mãi mãi (chỉ có bộ prune 14 ngày mới dứt). Nay ba lựa chọn: **Khôi phục**
> · **Để sau** (giữ, lần sau hỏi tiếp) · **Xoá, không hỏi lại**. Nhãn nút thứ ba **ghi rõ
> số bản** sẽ xoá, vì lời mời chỉ nêu tên tài liệu mới nhất — "không hỏi lại" không được
> âm thầm bỏ file người dùng chưa từng thấy. Xoá thật thay vì nhớ một cờ "đừng hỏi": không
> có chỗ nào khác trong app mở được bản khôi phục, nên giữ mà không bao giờ mời là một thư
> mục byte chết.
>
> `uiConfirm` nay nhận `thirdText` (tuỳ chọn) và trả `"third"`. Tương thích ngược: chỗ gọi
> nào không truyền thì không bao giờ nhận được giá trị đó, nên mọi `if (!ok)` cũ đọc y như
> trước. Lưới mới `npm run test:confirm` (21 ca) giữ hợp đồng đó — đáng chú ý là **một
> hộp thoại dùng chung cho mọi confirm**, nên nút thứ ba phải được ẩn lại mỗi lần mở, kẻo
> nó mọc lên một câu hỏi yes/no không liên quan.

> **v0.2.58 — hộp chữ/mũi tên/ảnh chèn sửa lại được cả trên trang đã xoay + Ảnh→PDF mở
> ra để chỉnh trước khi lưu.** Bắt nguồn từ report thật: một file bản vẽ A3
> (`/Rotate 270`) mà sau khi thêm hộp văn bản, bấm Xong, mở lại Chú thích thì **không sửa
> lại được** — mũi tên/ảnh chèn cũng vậy. Chẩn đoán: **không phải hồi quy** — ba dòng
> `return false` chặn trang xoay có từ v0.2.35/37/48 (đúng các bản sinh ra từng tính năng
> sửa-lại-được), `git log -S` xác nhận không commit gần đây nào chạm vào. Đáng nói hơn:
> chính tính năng **"Xoay trang"** của app cũng ghi `/Rotate`, nên xoay một trang trong
> app là mất khả năng sửa chú thích trên trang đó, không cảnh báo gì. Xem
> [docs/SPEC-annot-rotated.md](docs/SPEC-annot-rotated.md) cho toàn bộ phép đo.
>
> **Vá bằng cách đặt `/AP` qua `/Matrix` + `/Rect` tính lại** (PDF 32000-1 §12.5.5) thay vì
> dán cứng thành pixel. Đo bằng ba đường độc lập trước khi ship: (1) chạy đúng hàm đang
> ship trên chính file người dùng gửi — 4/4 loại chú thích quay lại sửa được, re-bake
> không phình file; (2) lưới `test:managed`/`test:rotate` mở rộng lên **75 / 124** phép
> kiểm, có ca canh gác dựng lại đúng lỗi cũ và đòi nó lệch; (3) **render bằng chính pdf.js
> đang ship** trong Electron thật — ảnh đỏ đặc landing đúng `[40,60,160,150]`, đúng
> `10.800` pixel (=120×90 khít) ở cả bản 0°, bản xoay và bản dán cứng cũ, nên không chỉ
> đúng theo lý thuyết mà đúng trên chính bộ render người dùng nhìn thấy. **Trang không
> xoay ra byte y hệt bản trước** — không ghi `/Matrix` khi góc là 0.
>
> **Ảnh → PDF giờ mở kết quả ngay trong app** (chưa lưu, có chấm ●) thay vì bắt Lưu As
> trước — sắp xếp trang / xoay / chú thích xong mới `Ctrl+S`. `loadBytes()` nay trả về có
> thay tài liệu thật hay không, để nhánh huỷ giữa chừng vẫn đề nghị lưu bytes vừa convert
> thay vì để mất trắng.
>
> **Một chỗ hở có từ v0.2.35, chưa sửa, ghi lại để không quên:** `/NabuData` lưu hình học
> theo không gian màn hình **lúc bake**; xoay trang *sau khi* đã bake làm vật thể sống
> hiển thị lệch chỗ so với overlay khi mở lại — đo được, xem SPEC §11. Cần sửa
> `serializeManaged`/`deserializeManaged` (đường đi của mọi kind) nên để riêng một bản.

> **v0.2.57 — đợt RÀ SOÁT, không phải đợt tính năng** (**có đụng `api.py` + `sidecar.py`
> ⇒ BẮT BUỘC rebuild sidecar**). Xuất phát từ một câu hỏi: hai đợt nâng/bỏ trần dung lượng
> ở v0.2.55–56 có gây hồi quy gì không? Toàn bộ phương pháp, số đo và phần chưa làm nằm ở
> **[docs/REVIEW-caps-2026-08-12.md](docs/REVIEW-caps-2026-08-12.md)**; dưới đây là thứ đã
> ship.
>
> **Kết luận của đợt rà soát: không có hồi quy chức năng.** Bán kính v0.2.56 trong `api.py`
> chỉ gói trong khối `text-find`. Nhưng việc nâng trần đã **gỡ mất cái chốt che** bốn vấn đề
> vận hành sẵn có — và cả bốn đã sửa.
>
> **1. Nén file lớn KHÔNG còn treo cả engine (BI-54).** Đo được: nén 30 trang làm `/health`
> **không trả lời 13.088 ms**; ở trần 3000 trang là **~19 phút** mọi tab khác treo theo, vì
> mọi route là `async def` và app dùng **một** sidecar cho **mọi tab**.
> **Phương án đầu tiên đã bị bác bỏ bằng phép đo:** `run_in_threadpool` **không** cứu được —
> `doc.rewrite_images()` chiếm **98,9%** thời gian và **giữ GIL suốt** (thread quan sát chạy
> được **0,1%**, dấu thời gian đầu tiên của nó rơi ở giây **10,79** của một lệnh dài 10,96s);
> nó là một lệnh mức document **không có tham số khoảng trang** nên cũng không cắt nhỏ để
> chèn `await`; và PyMuPDF gọi `mupdf.reinit_singlethreaded()` **lúc import** nên hai thread
> cùng chạy là **không an toàn**. Cách sửa thật: **tiến trình riêng** —
> `sidecar.exe --compress-worker`, tức chính chương trình này chạy lại, nên **không có nhị
> phân thứ hai** phải build/ký/ship. Đo lại: **13.088 ms → 32 ms** (bằng lúc rảnh), file nhỏ
> vẫn nén tại chỗ **0,00 s** nhờ ngưỡng 25MB, hai lệnh nén song song ra kết quả giống hệt.
> Có **fallback**: worker không khởi chạy được thì quay về nén tại chỗ.
>
> **2. Hộp Nén báo trước thời gian, và hỏi lại với tài liệu rất lớn.** Ước tính tính theo
> **BYTE chứ không theo TRANG** — đo trên ba loại tài liệu, **giây/MB lệch 2 lần** còn
> **giây/trang lệch 439 lần**. Theo cả preset: `lossless` nhanh hơn `printer` ~60 lần.
> Trần `_MAX_PDF_BIN` **giữ nguyên 1GB** (hạ xuống là từ chối tài liệu chạy tốt trên máy
> 32GB — giới hạn thật là **máy**, không phải định dạng); thay vào đó **cảnh báo từ 300MB**,
> vì đỉnh bộ nhớ cả chuỗi ≈ **4 lần cỡ file** rải trên ba tiến trình.
>
> **3. Sidecar chết đột ngột giờ nói ra (BI-53).** Trước đây `child.on("exit")` chỉ
> `console.log`, `sidecarState` chỉ ghi **một lần** lúc khởi động ⇒ sau khi sidecar chết,
> badge vẫn xanh, nút vẫn sáng, mỗi lần bấm là một lỗi `fetch` trần. Nửa khó là nửa thứ hai:
> tắt **có chủ ý** phải im lặng, nếu không sẽ vẽ "đã dừng đột ngột" đè lên sidecar mới.
>
> **4. "Thay tất cả" hết nói quá (BI-53).** `/text-find` dừng ở `max_hits` = 5000 — đo được:
> một từ khoá phổ biến trên file 600 trang dừng ở **trang 28**. Câu xác nhận vẫn ghi "trong
> toàn bộ tài liệu". Nay có `fr.truncated` và câu chữ đổi theo.
>
> **Cộng hai phép sửa nhỏ:** `_FIND_CACHE_MAX_PARTS` 300k → **80k** (đo: ~1,5KB/span nên
> 300k cho phép **~450MB** ghim cả phiên — đúng cái nó sinh ra để ngăn), và `bbox` của hit
> cắt-qua-span nay là hộp **chưa xoay** đúng như hợp đồng của nó.
>
> **Lỗi thật bắt được lúc làm:** worker ghi stderr theo **codepage console** còn cha giải mã
> UTF-8 ⇒ "preset phải là…" sẽ đến tay người dùng thành ký tự rác. Nay chốt UTF-8 hai đầu.
>
> **Kiểm chứng:** `run_tests.py` **12/12** · **13 lưới JS** 0 fail (`geom` 55→**86**,
> `find` 129→**138**, `text-find` 46→**52**, **`sidecar` 7 ca mới**) · probe HTTP thật đo
> lại `/health`, hợp đồng lỗi, và hai lệnh nén song song.
>
> **Nhánh frozen của worker: ĐÃ kiểm, ngay trong đợt đóng gói này.** Đây là chỗ rủi ro nhất
> của phép sửa (argv khi frozen khác hẳn argv lúc dev), nên nó được chạy thật trên **cả hai**
> binary: `dist/sidecar/sidecar.exe` và bản nằm trong app đã đóng gói
> (`dist-app/win-unpacked/resources/sidecar/sidecar.exe`). Cả hai đều: nén ra **PDF hợp lệ**
> (exit 0, khởi động 1,8–2,4 s), preset sai → **exit 3** kèm đúng câu tiếng Việt **không bị
> rác** (đây chính là chỗ lỗi encoding đã bắt được), file hỏng → exit 3. Phần **còn lại phải
> thử tay** khi cài đặt thật: không nháy cửa sổ console đen lúc nén, và thoát app giữa lúc
> nén thì không sót `sidecar.exe` trong Task Manager — xem dòng ma trận **BI-54**.

> **v0.2.56 · Tìm & Thay thế: sửa đúng ba thứ người dùng báo** (**có đụng `api.py` ⇒
> rebuild sidecar**). Báo cáo test của người dùng trên bộ bản vẽ **480 trang khổ A1**:
> (1) tìm theo từng ký tự gõ làm treo app, (2) file lớn "tìm không ra từ dù từ có ở
> trang 2–3", (3) hỏi về chuyện từ bị tách span.
>
> **1. "Tìm không ra" hoá ra là app BÁO SAI, không phải tìm sót.** `runFind` ghi câu lỗi
> rồi `finally { setBusy(false) }` → `refreshStatus()` **đè ngay lập tức** bằng "Không tìm
> thấy kết quả nào.". Nên **mọi** thất bại — 400 "PDF quá lớn", PDF là bản scan, mất kết
> nối sidecar, chạm trần `max_hits` — đều đến tay người dùng dưới một câu duy nhất và
> **sai**. Sửa bằng `fr.sticky`: thông báo thật luôn thắng số đếm (BI-51).
>
> **2. Quét là hành động người dùng YÊU CẦU.** Bỏ debounce 350ms (gõ "2026" = **bốn**
> lượt đi hết tài liệu, và chúng đua nhau về đích). Thêm nút **Tìm**; gõ chỉ đặt cờ
> "quá hạn" và khoá hai nút **Thay** cho tới lượt quét kế. Thêm `fr.runSeq` +
> `AbortController` để lượt cũ không thắng lượt mới; `fr-case`/`fr-word` vào danh sách
> khoá khi bận; ô Tìm dùng `readOnly` thay `disabled` để không nuốt phím đang gõ.
>
> **3. Hai lỗi thật trong `/text-find`, cả hai đều im lặng** (BI-52). Vòng khớp cũ chạy
> **hai lượt** (trong span + trên dòng ghép), và đó là chỗ hai lỗi trú:
> * Biên **"Đúng nguyên từ"** xét trên **span**, nên dòng vẽ thành `["AB","2026"]` báo
>   `2026` là nguyên từ **và cho thay** ⇒ **hỏng chữ `AB2026`**. Ăn dữ liệu.
> * Span **toàn khoảng trắng bị vứt** trước khi ghép dòng ⇒ `"Hop dong"` ghép thành
>   `"Hopdong"` ⇒ **không tìm ra**. Tái hiện được: PyMuPDF đẻ span `' '` thật mỗi khi một
>   dòng được vẽ làm nhiều mẩu (bước nhảy Td/TJ — rất hay gặp ở văn bản canh đều/CAD).
>
> Giờ khớp **một lượt trên dòng ghép** rồi ánh xạ ngược ra span: biên đúng, ghép đúng, và
> ít code hơn dạng cũ.
>
> **4. Chuyện "202" + "6" — ĐO ĐƯỢC, không đoán.** PyMuPDF **tự gộp** span cùng style vẽ
> liền nhau, nên hai mẩu cùng style **không bao giờ** tách. Tách span nghĩa là style
> **thật sự** khác — và **lệch cỡ chữ 0.0001pt cũng đủ**, tức là mắt không thấy khác gì.
> Vì vậy ý tưởng "gộp lại span cùng style" **không có gì để làm**; mọi chỗ tách vẫn đi
> nhánh tô vàng, không thay (BI-50), đúng như đã chốt.
>
> **5. Bỏ trần 200MB cho việc TÌM: `/text-find-bin`.** Body request **là** file PDF
> (đúng nước đi `/compress-bin` đã làm cho Nén — BI-49), chỉ câu trả lời JSON nhỏ đi
> ngược lại. **Việc THAY vẫn qua `/edit-text`, vẫn base64, vẫn trần ~200MB** — `/edit-text`
> là hàm nguy hiểm nhất trong app (BI-21/23/25) và không được refactor chung một đợt với
> một bản sửa tìm kiếm. Nên tài liệu 300MB **tìm được nhưng chưa thay được**, và UI
> **nói thẳng**: mờ hai nút Thay + ghi lý do trên dòng đếm. Còn treo cho đợt sau:
> `/edit-text-bin` (đóng khung `[4 byte độ dài JSON][JSON][bytes PDF]`).
>
> **6. Cache index span** khoá bằng **blake2b của toàn bộ bytes** — khoá bằng độ dài +
> vài mẩu lấy mẫu là sai chết người (sửa giữa file vẫn trùng khoá ⇒ index ôi thiu ⇒ mọi
> offset trỏ sai chỗ). Giữ **một** tài liệu, có trần `_FIND_CACHE_MAX_PARTS`. Lần tìm
> thứ hai trở đi trên cùng tài liệu gần như tức thì.
>
> **7. Bộ cứu font legacy TCVN3** bê từ `/text-spans` sang, để "Sửa nội dung" và "Tìm"
> không bất đồng về việc trang giấy ghi gì.
>
> **Lưới mới:** `test_text_find.py` (46 ca — nửa chạy trên index dựng tay để phát biểu
> chính xác ca "hai span lệch 0.0001pt", nửa qua PDF thật) · `npm run test:find` lên
> **129** ca, có phép so **xuyên ngôn ngữ** hai hằng số trần giữa renderer và sidecar ·
> `tools/find-probe.py` để đo trang nào sót và **vì sao** trên chính tệp của người dùng.

> **v0.2.55 gộp HAI đợt việc.** Bốn sửa lỗi UI + bỏ trần nén (phần **B** bên dưới) ban
> đầu định ra riêng thành v0.2.54, nhưng cả hai đợt nằm chung một cây làm việc chưa
> commit nên tách thành hai bản phát hành không còn khả thi — và gắn nhãn "patch bump"
> cho một bản có Tìm & Thay thế thì sai. **Không có v0.2.54 nào được phát hành.**

> **v0.2.55 · PHẦN A — Tìm & Thay thế chữ trong PDF** (`Ctrl+H`; **có đụng `api.py` ⇒
> rebuild sidecar**). Yêu cầu người dùng: đổi một từ khoá xuất hiện nhiều chỗ, theo hai
> kiểu — thay tất cả, hoặc duyệt lần lượt từ trên xuống như Word.
>
> **1. Sidecar chỉ thêm MỘT endpoint, và nó CHỈ ĐỌC: `/text-find`.** Không có
> `/text-replace`. Việc ghi đi qua `/edit-text` với **đúng payload `text-edit.js` gửi khi
> người dùng sửa tay một đoạn** — kể cả `orig_text`/`orig_size` (BI-25) và `font` là tên
> font gốc (BI-21). Đường đó đã giải xong phần khó: redaction chỉ lấy chữ chứ không lấy
> nền/đường kẻ (BI-23), thang glyph "giữ nguyên font", co chữ cho vừa ô, trang xoay. Một
> đường ghi thứ hai sẽ phải **kiếm lại từ đầu** toàn bộ số đó.
>
> **Vì sao phải có endpoint mới thay vì lặp `/text-spans`:** `/text-spans` đọc **một
> trang mỗi lần gọi và mỗi lần gọi tải lên cả file** ⇒ quét tài liệu 200 trang là tải lên
> 200 lần. `/text-find` đi hết tài liệu một lượt cho mỗi truy vấn.
>
> **2. Khớp cắt qua nhiều span — vấn đề thật, xử lý tường minh.** PDF lưu chữ theo *span*
> (đoạn cùng font/cỡ/màu trên một dòng), mà `/edit-text` viết lại theo span. Từ khoá đổi
> định dạng giữa chừng ("Bên **A**" khi chữ A in đậm) nằm vắt qua hai span. `/text-find`
> quét **hai lượt mỗi dòng**: trong từng span (thay được), rồi trên chuỗi nối cả dòng để
> **bắt những cái không span nào chứa trọn**. Loại sau vẫn được **đếm và tô vàng nét
> đứt**, `replaceable: false`, nút Thay mờ. Bỏ im lặng sẽ bị đọc là "app tìm sót".
>
> **3. Cố ý KHÔNG fold dấu, khác `Ctrl+F`.** Gõ "hop dong" **không** ra "hợp đồng". Fold
> đúng cho việc *đọc* và sai cho việc *ghi*: thay một kết quả đã fold là **xoá dấu** khỏi
> hợp đồng của người dùng. Hệ quả chấp nhận và đã ghi vào Hướng dẫn: hai ô tìm có thể cho
> hai con số khác nhau. Ctrl+F **không bị đụng vào** nên tính năng này không thể làm nó
> hồi quy.
>
> **4. Ba cái bẫy im lặng, và cách chặn** (chi tiết ở **BI-50**):
> - **Splice phải đi từ PHẢI SANG TRÁI.** Đi từ trái sang thì offset của lần khớp thứ hai
>   — đo trên chuỗi **gốc** — trỏ sai chỗ. Request vẫn thành công, PDF vẫn mở được, chỉ là
>   một chữ ở cuối dòng **mất vài ký tự**.
> - **Nhiều khớp trong CÙNG một span phải gộp thành MỘT edit.** `/edit-text` redact hộp
>   span rồi vẽ lại từ `new_text`; hai edit rời trên cùng span thì cái sau dựng lại từ
>   **text gốc** và **xoá kết quả của cái trước**, trong khi toast vẫn báo "đã thay 2".
> - **Bytes đổi ⇒ cả list hit là hư cấu.** Không chỉ do chính thao tác Thay: `Ctrl+Z`,
>   xoay trang, **xoá trang**, bake watermark đều làm offset dịch và `page` trỏ sang trang
>   khác — vệt tô nằm trên chữ vô can, bấm Thay là ghi đè đúng chữ đó. `invalidate()` móc
>   vào **hai hàm phễu** `renderAll()` / `rerenderChanged()` nên thao tác sửa tài liệu
>   **mới** sau này tự được che. Sau mỗi lần ghi là **quét lại**, không vá list tại chỗ —
>   quét lại giết cả ba dạng lỗi cũ một lượt; neo đặt **ngay sau** chữ vừa chèn nên
>   "hợp đồng → phụ lục hợp đồng" **không** mời lại vô hạn.
>
> **5. Panel nổi, không phải `.modal`** — duyệt kết quả thì phải đọc được trang phía sau,
> mà modal thì làm mờ và chặn đúng cái đó. `placePanel()` đặt `top` theo mép trên của
> `main` chứ không phải hằng số CSS: hàng 1 thanh công cụ **rewrap** (đo được 57px ở
> 1920 → 98px ở 1366) nên mọi hằng số đều sai ở một bề rộng nào đó. Ảnh chụp probe bắt
> được đúng lỗi này, và bắt luôn nút ↑ **quay xuống** vì rule `.find-up` bị bó hẹp trong
> `.find-box`.
>
> **Kiểm chứng — ba tầng, vì không tầng nào đủ một mình:**
> - `npm run test:find` — **98 ca** thuần số học (`test/find-replace.test.js`). Kiểm luôn
>   **mọi khoá `tr()` có trong từ điển i18n**, `fr-status` ∈ `SKIP_IDS`,
>   `btn-find-replace` ∈ `GATED_BTNS`, `pushUndo` đứng **trước** phép gán `state.bytes`.
>   Lưới này **đã bắt được lỗi thật**: `"Mở PDF trước."` và `"Engine chưa sẵn sàng."`
>   xuất hiện **11 lần** trong `app.js` mà **chưa hề có bản tiếng Anh** — thiếu từ trước,
>   nay đã bổ sung.
> - **Probe seam Python↔JS** — chạy **chính `find-replace.js` đang ship** (`node -e
>   require`) trên **output thật** của `/text-find`, rồi nạp kết quả vào **`/edit-text`
>   thật**, rồi đọc lại chữ trong PDF. Đây là chỗ hai lưới kia **không nhìn thấy**: hình
>   dạng object bên này có đúng là thứ bên kia chờ không. 16/16, gồm ca hai khớp cùng một
>   span ra **một** edit có **cả hai** đã đổi, và quét lại sau khi thay ra **0**.
> - **Probe DOM Electron** — nạp `index.html` thật + preload thật + **một PDF thật**, chỉ
>   giả lập mạng bằng payload lấy từ endpoint thật. Xanh: 4 vệt tô đúng cỡ, ↑↓ chạy và
>   **vòng lại**, **zoom 1.4× thì vệt cũng 1.4×** (BI-36), ca cross-span ra **vàng nét
>   đứt** + nút Thay **mờ**, đóng panel **xoá sạch** lớp tô, và `rerenderChanged` **thổi
>   bay** list hit (BI-50).
>
> **Giới hạn còn lại, đã ghi vào Hướng dẫn:** `/text-find` và `/edit-text` vẫn là
> base64/JSON nên Tìm & Thay thế trần ~200MB (khác `/compress-bin` ở phần B). Nâng
> `/edit-text` lên nhị phân là việc riêng — đó là đường ghi nhiều lưới test nhất repo,
> không gộp vào đợt tính năng này.


> **v0.2.55 · PHẦN B — gỡ trần 200MB của "Nén" · đóng nhanh mọi hộp thoại · gọn thanh
> công cụ trên · mở rộng hộp Gộp file** (bốn báo cáo từ người dùng thật; **có đụng
> `api.py` ⇒ BẮT BUỘC rebuild sidecar** trước khi đóng gói, nếu không OTA giao bản cũ).
>
> **1. "Không nén được file trên 200 MB" — nguyên nhân là một cái chốt, không phải lỗi bộ
> nhớ.** `_MAX_PDF_B64 = 280_000_000` (`src/pdf/util.py`) so với **độ dài chuỗi base64**:
> file 200 MiB → 279.620.268 ký tự (lọt, dư 0,1%); 201 MiB → 281.018.368 → **400 "PDF quá
> lớn"**. Khớp chính xác báo cáo. Ngay sau nó còn **chốt thứ hai**: `page_count > 500` —
> file 200MB thường 600–1500 trang, nên gỡ mỗi chốt thứ nhất là người dùng đâm ngay vào
> chốt thứ hai với một câu lỗi khác.
>
> **Cách sửa: thêm `/compress-bin` chở bytes thô cả hai chiều**, thay vì nâng
> `_MAX_PDF_B64` toàn cục. Đường JSON tốn ~5× cỡ file ở đỉnh (base64 trên dây → `str` lúc
> parse JSON → bytes giải mã → bản sao fitz → base64 trả về); nâng trần cho **cả 13
> endpoint** là mời OOM ở `/searchable`, `/translate`… nơi người dùng chỉ thấy "Engine mất
> kết nối". Đường nhị phân bỏ hẳn base64 nên có trần riêng `_MAX_PDF_BIN = 1GB`, và
> `_COMPRESS_MAX_PAGES` lên **3000**. Hai route **dùng chung `_compress_pdf_bytes()`** để
> không lệch nhau (`test_compress_bin_matches_json_route` canh đúng chỗ đó). Hợp đồng nhận
> biết giống `/edit-text?raw=1`: **thành công = `application/pdf`, lỗi = JSON**.
> `expose_headers` của CORS đã bổ sung — origin renderer là `file://` nên header `X-*` vô
> hình với JS nếu không liệt kê (`runCompress` vẫn cố ý tự tính cỡ từ `state.bytes.length`
> và `buf.byteLength`, không phụ thuộc header). Xem **BI-49**.
>
> **Đã kiểm bằng probe HTTP thật** (uvicorn + CORS, không phải gọi coroutine trực tiếp):
> body nhị phân vào đúng, `content-type: application/pdf` ra đúng, `X-Original-Size` /
> `X-Compressed-Size` khớp, `access-control-expose-headers` có mặt, preset sai → 400 JSON,
> tài liệu 400 trang round-trip xong. Cộng **5 test mới** trong `test_pdf_ops.py`.
>
> **2. "Popup Cài đặt hơi bé và không tắt nhanh được".** Đúng như mô tả: `.modal-card` là
> `width: 380px; max-height: 80vh; overflow: auto` **không có `max-width`**, và nút **Đóng**
> nằm ở đáy vùng cuộn. Nay: `.set-card` rộng **560px**, có **`.modal-head` dính** (`position:
> sticky`) giữ tiêu đề + ✕ luôn trên màn hình; `.modal-card` có `max-width: 92vw` để không
> thẻ nào tràn ra ngoài cửa sổ nhỏ nữa.
>
> **Và đóng nhanh cho TẤT CẢ 21 hộp thoại**: `Esc`, **bấm nền mờ**, hoặc **✕** ở góc. Điểm
> cốt tử (**BI-48**): cả ba đều **bấm hộ nút Hủy** (`[data-modal-close]`), **không** set
> `hidden`. Vì `promptPassword()` / `askInsertPos()` chỉ `resolve()` bên trong `done()` của
> nút Hủy — ẩn phần tử sau lưng chúng thì hộp thoại biến mất nhưng `await` **treo vĩnh
> viễn**, không lỗi, không dấu vết. `#help-modal` là ngoại lệ duy nhất
> (`data-modal-manual`): `help.js` tự giữ Esc hai-bậc của ô tìm.
>
> Handler `Esc` dùng **`stopImmediatePropagation`** và **phải khai trước** `window keydown`
> lớn: hai handler nằm **cùng trên `window`**, mà `stopPropagation` không chặn listener anh
> em cùng node — thiếu nó thì Esc đóng hộp thoại **rồi thoát luôn F11**. Probe đã dựng lại
> đúng ca đó (`esc_no_leak = {closed:true, leaked:false}`).
>
> **3. Gọn thanh trên.** `Lưu` / `In` thành **icon-only** (giữ `title` — đó vừa là tooltip
> vừa là chuỗi i18n dịch, nên English không mất gì). Dòng `developed by Nam Ta` **xuống
> dòng dưới "Nabu PDF"** thay vì nằm ngang cạnh nó, và thêm vào **thanh trạng thái**
> (`#sb-credit`).
>
> **Đo bằng probe, không tin mắt** (Electron, dpr 1, so với chính v0.2.53): khối brand
> **213px → 119px**; hàng 1 ở 1600px **98px → 91px** (lấy lại trọn một dòng); ở 1366px
> ngang bằng. Vì byline 9px vẫn đặt sàn ~119px cho khối brand, **giữ nguyên** luật
> `@media (max-width: 1400px) { .brand .by { display: none } }` — dưới 1400px không mất gì
> vì credit đã thường trực ở thanh trạng thái.
>
> **4. Hộp Gộp file quá hẹp.** `.combine-card` **460px → 720px** (`max-width: 92vw` kế thừa
> từ `.modal-card`), và `.combine-name` bỏ `white-space: nowrap` → **xuống tối đa 2 dòng**
> (`-webkit-line-clamp: 2` + `overflow-wrap: anywhere`). Chỉ nới rộng là **chưa đủ**: hàng
> là grip + số + TÊN + số trang + 3 nút, tên dài 80–90 ký tự vẫn bị cắt trước khi đọc ra
> file nào. Đã dựng lại bằng ảnh chụp probe với đúng loại tên file người dùng có.
>
> **Kiểm chứng đã chạy:** `run_tests.py` **11/11** · **11 lưới JS** (tabs 113 · pages 50 ·
> pan 57 · wire 51 · geom 55 · managed 50 · text 105 · cloud 175 · rotate 96 · print 39 ·
> help 237 chuỗi) **0 fail** · `node --check` mọi file đã sửa · **probe boot Electron** với
> **đúng preload thật** (`contextIsolation:true, sandbox:true`) → **0** ReferenceError/
> SyntaxError, và đòi thêm câu khẳng định: `dialogs_without_close`/`dialogs_without_x` rỗng,
> 21 `.modal-x`, `set-card` 560px, `combine-card` 720px, cả ba cử chỉ đóng chạy thật, bấm
> **trong** thẻ **không** đóng. (Bài học lặp lại: probe **không có preload** thì
> `window.desktop` undefined → `app.js` ném giữa chừng và **không bao giờ chạy tới phần
> gắn nút** — nhìn y hệt "code mới hỏng".)
>
> **Khảo sát Find & Replace đã làm ở đợt này** và kết luận của nó — `/text-spans` nhận
> **một trang mỗi lần gọi và tải lên cả file mỗi lần** ⇒ **bắt buộc thêm endpoint quét
> toàn tài liệu một lần** — chính là thứ **PHẦN A** ở trên đã dựng.


> **v0.2.53 — bỏ dòng hướng dẫn thường trực trên thanh công cụ · thêm trang Hướng dẫn sử
> dụng vào menu Trợ giúp · chốt lỗ phím tắt rơi xuyên hộp thoại** (chỉ renderer + main menu
> + test + tài liệu — **sidecar KHÔNG đổi, không cần rebuild**; `check-sidecar-fresh` xanh:
> sidecar dựng từ `e336fcc7` vẫn khớp source Python).
>
> Phản hồi người dùng: thanh **Chú thích** có một đoạn hướng dẫn dài nằm thường trực
> ("Kéo để di chuyển; 4 góc để đổi cỡ…"), xin bỏ đi và chuyển thành trang hướng dẫn trong
> menu Trợ giúp.
>
> **1. Bỏ hint tĩnh — và đó cũng là bỏ một đường vỡ đã ghi sổ.** Toàn bộ chữ hướng dẫn
> thường trực chỉ đến từ **hai** ô: `#ed-hint` (thanh Chú thích) và `#te-hint` (thanh Sửa
> nội dung). Đã bỏ: `SELECT_HINT`, `ARROW_HINT`, hint nhóm, "Bấm đúp…", **15 câu hint theo
> công cụ**, và cả hàm `setSelHint()`. Ở `#te-hint` chỉ cắt phần **ra lệnh**, giữ **số đếm**
> ("N đoạn chữ trên trang X" / "N đoạn đã sửa") vì đó là trạng thái thật.
>
> Hai lý do khiến việc bỏ là **lợi**, không phải rủi ro: (a) `#ed-hint` chính là thứ
> **BI-41** ghi lại — bị bóp `min-width: 0` nó xuống dòng dựng đứng ~12 dòng và đẩy
> `.edit-bar` cao **381px**, ăn mất vùng xem trang; (b) `ed-hint`/`te-hint` nằm trong
> `SKIP_IDS` của `i18n.js` và `editor.js` **chưa bao giờ** gọi `I18N`, nên mọi câu đó
> **chỉ có tiếng Việt kể cả khi app đang ở English**.
>
> **Đo lại bằng probe Electron sau khi bỏ** (công cụ *Khoanh mây*, công cụ tốn bề rộng
> nhất): thanh cao **86px** ở 1366px và 1024px, **127px** ở 900px, nút **Xong** bấm được ở
> cả ba. 14/15 công cụ ô hint **rỗng hoàn toàn**.
>
> **Giữ lại đúng hai thứ, cả hai là trạng thái động** — ghi qua **một** hàm duy nhất
> `setEdStatus()`: dòng "đang vẽ mây từng điểm, Enter để đóng" (tín hiệu **duy nhất** cho
> biết có polygon đang mở), và **tỷ lệ của công cụ Đo** (`Tỷ lệ: chưa/đã hiệu chuẩn`). Cái
> thứ hai là **bắt buộc giữ**: hint cũ là chỗ duy nhất cho biết đã hiệu chuẩn hay chưa, mà
> lần kéo đầu **hành xử khác hẳn** giữa hai trạng thái (mở hộp thoại hỏi chiều dài thật ↔
> tự ghi số theo tỷ lệ), và nút "Hiệu chuẩn lại" luôn hiện bất kể trạng thái nên không thay
> thế được. `setTool()` **xoá trắng** ô mỗi lần đổi công cụ — không có bước đó thì hai dòng
> trên đọng lại.
>
> **2. Trang Hướng dẫn sử dụng** — `renderer/help.js` (mới) + `#help-modal` + khối
> `.help-*` trong `app.css`. Vào từ **ba** đường: menu **Trợ giúp → Hướng dẫn sử dụng**,
> **F1** (accelerator do Electron giữ, đã kiểm không đụng 15 accelerator còn lại), và nút
> **?** trên hàng 1 cạnh ⚙. Nút `?` là **có chủ ý**: đang lấy hướng dẫn ra khỏi giao diện
> thì bản thay thế phải chạm được **từ** giao diện, không chỉ từ menu native.
>
> **13 mục, 233 chuỗi, song ngữ VI + EN**: Bắt đầu · Xem & điều hướng · Quản lý trang ·
> **Chú thích & đánh dấu** (chi tiết nhất — toàn bộ cử chỉ vừa bỏ, từng công cụ một, kèm
> mục "cái gì dán chết / cái gì sửa lại được") · Sửa nội dung · Ghi chú & bình luận · OCR,
> Bóc tách & Dịch · So sánh & Chồng lớp · Xuất & chuyển đổi · Ký số · In · Phím tắt ·
> Offline, bảo mật & sự cố. Mục lục bên trái, ô tìm **fold dấu** nên gõ "mui ten" ra "mũi
> tên" và "dao chieu" ra "Đảo chiều". Đóng bằng **Đóng / Esc / bấm nền**.
>
> **Kiến trúc — đừng viết nội dung hướng dẫn vào `index.html`.** Nội dung là **cấu trúc dữ
> liệu** `SECTIONS` trong `help.js`, mỗi chuỗi một cặp `{ vi, en }`; `#help-modal` chỉ là
> khung rỗng mang `data-no-i18n`. Lý do: `i18n.js` `buildRegistry()` chỉ chạy **một lần**
> lúc DOMContentLoaded và chỉ nhận text node có chuỗi **khớp đúng** một khoá trong bảng EN
> — viết inline thì vừa là hàng trăm node phải duyệt, vừa **đứng nguyên tiếng Việt ở chế độ
> English**, đúng cái khuyết mà `#ed-hint` vừa bị. Render **lười** ở lần mở đầu (khởi động
> app không tốn thêm gì) và render lại khi có `i18n:changed`. Markup inline chỉ có `**đậm**`
> và `` `mã` ``, **escape HTML trước** rồi mới format.
>
> **3. Chốt phím tắt khi có modal — lỗ mất dữ liệu có sẵn từ trước, xem BI-47 (mới).**
> `isTyping()` chỉ đúng khi focus nằm trên INPUT/TEXTAREA/SELECT. Focus nằm trên **nút** của
> hộp thoại, hoặc trên khung cuộn `#help-doc` (`tabindex="0"`), thì `isTyping()` = false và
> phím **rơi xuống tài liệu phía sau**: `Delete` **xoá thật** các trang đang tick (`app.js`)
> hoặc annotation đang chọn (`editor.js`) — không hỏi, không dấu vết; chữ cái đơn đổi công
> cụ sau lưng hộp thoại; `↑`/`↓`/`PageUp`/`PageDown` `preventDefault()` chặn cuộn của **chính
> hộp thoại** rồi nhảy trang tài liệu; `Esc` huỷ polygon đang vẽ dở. Lỗ này **đã có** cho
> Watermark / Điền form / Áp nhiều trang / Hiệu chuẩn; trang Hướng dẫn chỉ làm nó lộ ra vì
> nó mở được **ngay trong lúc đang Chú thích** và mang theo một vùng văn bản dài phải cuộn.
> Sửa: thêm `modalOpen()` vào `app.js` (dùng lại cho cả chốt Esc-thoát-toàn-màn-hình) và một
> chốt `return` ở đầu `window keydown` của `editor.js`. **Đã kiểm an toàn:** cả 4 modal của
> editor đều có nút **Hủy** riêng và các ô nhập gắn `keydown` **thẳng lên input**.
>
> **4. Lưới test mới: `npm run test:help`** (`desktop/test/help-content.test.js`).
> `help.js` xuất `SECTIONS`/`UI`/`fold`/`fmt` qua CommonJS khi chạy dưới Node (đúng khuôn
> `page-range.js`), nên kiểm được **không cần probe**: mọi cặp `{vi, en}` phải đủ hai bên
> (thiếu EN thì im lặng tụt về VI — đúng lớp lỗi cần chặn), `**`/`` ` `` phải cân, mọi
> block phải đúng một kind, số ô mỗi hàng bảng phải khớp head, `fmt()` phải escape **trước**
> khi format, `fold()` phải bỏ dấu và `đ→d`, **15 phím công cụ phải khớp `TOOL_KEYS`**, và
> **mọi cử chỉ từng chỉ sống trong hint cũ phải còn được ghi ở đâu đó**. Lưới này đã bắt
> được 2 lỗi thật lúc viết: một chuỗi dùng `*nghiêng*` mà `fmt()` không hỗ trợ (sẽ hiện dấu
> `*` thô trên giao diện).
>
> **Kiểm chứng:** probe Electron **49/49** xanh (offscreen + đếm paint — `capturePage()` với
> cửa sổ ẩn trả **frame cũ**, rất dễ tin nhầm) · probe main process xanh toàn bộ (menu VI/EN,
> F1 độc quyền, click relay đúng lệnh `guide`) · **11/11** lưới desktop + `test:help` ·
> **11/11** test Python.
>
> **Vỡ khi:** thấy lại chữ hướng dẫn dài trên thanh Chú thích · công cụ Đo không cho biết đã
> hiệu chuẩn chưa · vẽ mây từng điểm không có dòng nhắc cách đóng, hoặc đổi công cụ mà chữ
> còn đọng · `Delete` khi đang mở một hộp thoại làm mất trang/annotation phía sau ·
> `↓` trong trang Hướng dẫn nhảy trang tài liệu thay vì cuộn hướng dẫn · trang Hướng dẫn
> đứng nguyên tiếng Việt ở chế độ English.

> **v0.2.52 — mây bake đúng chiều trên trang xoay · copy–paste vật thể · sửa mũi tên · khe
> chèn khi kéo sắp xếp trang** (chỉ renderer + test + tài liệu — **sidecar KHÔNG đổi, không
> cần rebuild**; `check-sidecar-fresh` xanh: sidecar dựng từ `e336fcc7` vẫn khớp source Python).
>
> Năm phản hồi người dùng, gộp một bản. Thứ tự dưới đây là thứ tự **rủi ro giảm dần**, và
> mục 1 là mục duy nhất là **lỗi** (bốn mục còn lại là tính năng).
>
> **1. Khoanh mây bake bị xoay trên trang landscape — cùng lớp lỗi với v0.2.11, ở chỗ mới.**
> Người dùng báo: đã sửa được hộp văn bản bị xoay hồi v0.2.11, nhưng **khoanh mây vẫn bị**.
> Chẩn đoán: `map` = `vp1.convertToPdfPoint` và viewport scale-1 của pdf.js **đã mang sẵn**
> góc xoay, nên mọi hình dựng từ **các điểm map riêng lẻ** đúng miễn phí (`drawLine` từng
> đoạn, `drawRectangle` min/max hai góc, `drawEllipse` tâm + bán trục). Cái **không** đúng
> miễn phí là thứ đưa cho pdf-lib một **hệ toạ độ cục bộ**: v0.2.11 vá đúng ba chỗ
> `drawImage` và kết luận "hình axis-aligned không bị ảnh hưởng" — đúng **lúc đó**. Mây ra
> đời **sau**, đi qua `page.drawSvgPath`, thứ có **option `rotate` riêng** mà không ai
> truyền. Sửa: `rotate: pageRotate(page)` cho cả `cloud` và `cloudpen`.
>
> **Đã đo, không suy luận** (pdf.js 3.11.174 + pdf-lib 1.17.1 đang ship): `drawSvgPath` áp
> `translate(x,y)·R(rotate)·scale(1,-1)`, và `R(gócTrang)·scale(1,-1)` **chính là** phép
> biến đổi màn-hình→user mà `convertToPdfPoint` hàm ý — khớp ở **cả bốn** góc 0/90/180/270.
> Ở 0° là ma trận đơn vị ⇒ **tài liệu không xoay không đổi một byte**.
>
> **Và đã trả lời câu hỏi người dùng hỏi thẳng — mũi tên / đường thẳng / hình tròn / chữ
> nhật có bị không?** Không, và đây là **đo** chứ không phải suy: lưới mới
> `npm run test:rotate` (96 ca) bake **từng kind** lên bốn trang chỉ khác nhau ở `/Rotate`,
> đọc **điểm mực trong content stream** (dựng lại CTM từ các toán tử `cm`), quy về không
> gian màn hình rồi đòi cả bốn góc cho **cùng một** tập điểm. Trước khi sửa: **22 ca đỏ,
> toàn bộ là `cloud` / `cloud+fill` / `cloudpen`** — `arrow`, `draw`, `dim`, `ellipse`,
> `box`, `check`, `cross`, `highlight` xanh ở mọi góc. Tức chỉ hai kind mây bị, đúng như
> người dùng thấy. Lưới có **ca canh gác** dựng lại lỗi cũ bằng một `drawSvgPath` thiếu
> `rotate` và đòi nó **phải khác** 0°, nên xanh không thể là xanh vô nghĩa. Luật mới ghi ở
> **BI-45**: thêm primitive vẽ mới thì phải trả lời nó thuộc loại nào **và** thêm kind vào
> `KINDS` của lưới đó.
>
> **2. Copy–paste vật thể, clipboard sống qua "Áp dụng" (BI-46).** Chọn một hoặc nhiều mục
> → Ctrl+C → sang trang khác → Ctrl+V. `clip` là binding **cấp module**, cố ý **ngoài `ed`**:
> `reset()` và `bakePending()` đều xoá `ed.annots`, nên clipboard nằm trong `ed` là **bấm
> "Áp dụng" xoá luôn clipboard** — đúng cái mà yêu cầu "kể cả khi đã áp dụng xong" đòi phải
> sống sót. Dán sang trang **khác** giữ nguyên toạ độ (giống "Áp nhiều trang"); dán lại trên
> **cùng** trang thì lệch dần 12pt để không đè lên nhau; và cả nhóm bị kẹp vào trong trang
> bằng **một** `fitShift` tính trên **hộp hợp** (`unionBounds`) — kẹp từng mục sẽ **xé nhóm**
> khi trang đích nhỏ hơn.
>
> **Giới hạn đã nói thẳng với người dùng trước khi làm:** chỉ `MANAGED_KINDS` (chữ · ghi chú
> · mũi tên · ảnh) quay lại thành đối tượng sống sau khi Lưu; mây/box/elip/vẽ tay/✓✗
> **flatten thành pixel** (BI-42) nên đã áp dụng rồi thì không còn gì để chọn. Cách dùng
> đúng: copy **trước** khi Áp dụng — clip sống qua bake. Cho các kind kia round-trip là
> **tính năng khác** (giá: BI-37/38) và người dùng đã chọn phương án clipboard.
>
> **3. Chọn nhiều mục theo chuẩn chung.** Giữ Ctrl bấm để thêm/bớt (`ed.selMore` là **tập
> phụ**; `ed.sel` giữ nguyên nghĩa "mục chính" — có ~30 chỗ đọc nó và tất cả đều muốn **đúng
> một** đối tượng, nên biến nó thành Set là viết lại cả file nguy hiểm nhất repo). Nhóm: kéo
> một mục → **cả nhóm** đi (mọi thành viên tính từ `orig` + tổng delta, không cộng dồn từng
> bước, nên không lệch nhau qua một cú kéo dài); Màu / Nét áp cho **cả nhóm**; Delete xoá cả
> nhóm bằng **một** bước undo; Esc giữa lúc kéo trả **cả nhóm** về chỗ cũ. Tay nắm đổi cỡ
> chỉ hiện khi chọn **một** mục — `resizeRect`/`snapLineEnd` mỗi hàm chỉ biết một annot, tám
> tay nắm trên hai vật thể là nói dối về việc chúng làm gì. Chọn nhiều **trong một trang**:
> chính điều đó giữ một cú kéo nhóm chỉ cần **một** `renderLayer` mỗi mousemove.
>
> **Bấm phải trong Chú thích** → menu Sao chép / Dán vào trang này / Xoá mục, dùng **đúng
> một** widget menu của `capture.js` (`window.Capture.showMenu`) như `openThumbMenu`. Giành
> gesture bằng `stopImmediatePropagation`, **không** `stopPropagation` — `capture.js` nghe
> `contextmenu` trên **cùng** node `document` ở capture phase, và `stopPropagation` không
> chặn listener khác **trên chính node đang đứng** (BI-30, đã phải trả giá một lần cho pan).
> Và nếu **chưa chọn gì + clipboard rỗng** thì editor **rút lui** ⇒ menu ảnh cũ hiện y như
> trước; hai tính năng không che nhau ở cả hai thứ tự.
>
> **Phím tắt đi bằng sự kiện DOM `copy`/`paste`, không phải keydown** — và đó không phải lựa
> chọn thẩm mỹ: menu Edit ở `main.js` dùng `role: "copy"`/`role: "paste"` mà **không** đặt
> `registerAccelerator: false` như các mục lân cận (Ctrl+Z/Y/Delete/Ctrl+P đều có), nên phím
> tắt do menu chiếm; cái nó gây ra là `webContents.copy()/paste()`, thứ **sinh ra sự kiện
> DOM**. Đó cũng đúng là đường `capture.js` đã dán ảnh clipboard nhiều bản nay. Copy có thêm
> đường dự phòng `keydown` (gọi hai lần vô hại — `copySelected` idempotent); **paste thì
> không**, vì bắn hai lần là dán ra hai vật thể. Clipboard hệ điều hành **có ảnh** thì Ctrl+V
> vẫn thuộc `capture.js`.
>
> **4. Mũi tên: xoay / đổi độ dài / đảo chiều — sau khi đã áp dụng.** Mũi tên **round-trip
> qua `/NabuData`** nên vào lại Chú thích là nó vẫn là đối tượng sống; trước đây chỉ move
> được cả cái và sửa nhãn. Nay chọn mũi tên có **2 nút tròn** ở hai đầu (`drag.type ===
> "point"`): kéo để xoay/đổi độ dài quanh đầu kia, giữ Shift **khoá góc 15° và giữ nguyên độ
> dài** (`snapLineEnd` — "xoay", không phải "resize"). Nút **Đảo chiều** đổi chỗ hai đầu, nên
> mũi nhọn **và nhãn** sang đầu kia cùng nhau (nhãn chú thích thứ mũi tên đang trỏ, nên nó
> phải đi theo mũi nhọn). `dim` **cố ý không** có tay nắm: xoay nó sẽ làm số đo đã ghi thành
> sai. Bẫy đã tránh: nhánh tay nắm mới phải đứng **trước** nhánh tay nắm hộp trong `onDown`
> — cả hai mang class `.handle` nhưng mũi tên **không có** x/y/w/h, rơi vào nhánh hộp là
> `orig` toàn `undefined` và Esc không bao giờ hoàn nguyên được.
>
> **5. Kéo sắp xếp trang: thấy nó sẽ nằm vào KHE nào (BI-33 mở rộng).** Trước đây kéo
> trang trong cột chỉ tô viền thumbnail đang trỏ — thứ trả lời "tôi đang ở trên trang nào",
> **không** trả lời "nó sẽ nằm đâu", mà trang đang trỏ có **một khe ở mỗi bên**. Nay hiện
> **hai vạch**: dưới trang trên và trên trang dưới của đúng khe đó (`insert-after` +
> `insert-before` trên **hai** thumbnail cùng lúc). Dùng chung một đường với kéo–thả PDF từ
> ngoài vào, nên hình vẽ không thể lệch với kết quả. Số học: `thumbGapAt` → khe, và
> `gapToReorderIndex` bù off-by-one vì `reorderPage` **cắt trang ra trước rồi mới chèn lại**
> — sai chỗ đó là trang rơi **cách chỗ đã hứa một ô**, im lặng. Hai khe hai bên trang đang
> kéo là no-op và bị **từ chối** (con trỏ "không cho phép"), vì một cú thả đứng yên vẫn tốn
> một lần ghi lại cả tài liệu + một bước undo. `.thumb.drag-over` nay là code chết → xoá.
>
> **6. Ô nhập chữ to hơn.** Hộp văn bản / ghi chú / nhãn mũi tên / "Sửa nội dung" đều đang
> dùng textarea mặc định **2 dòng × 20 ký tự**. Nay `TA_ROWS`/`TA_COLS` (3×26; nhãn mũi tên
> 2 dòng vì nó nổi ngay cạnh mũi nhọn), panel ghi chú 240→288px, và ô "Sửa nội dung" được
> **thêm 48px** so với bề rộng span nó thay. Rủi ro **bằng không** và đã kiểm: `layoutTextBox`
> **không bao giờ** wrap (chỉ tách theo `\n`), còn khung annot lấy từ `measureText` lúc
> commit — **không** lấy từ phần tử DOM. Đây là cỡ **khởi đầu**, `resize: both` vẫn kéo được.
>
> **Sửa kèm (phát hiện khi đọc code, không phải yêu cầu):** nhánh `move` của `cancelDrag`
> xử lý `arrow` mà **bỏ sót `dim`** — cùng hình dạng x1/y1/x2/y2 — nên Esc giữa lúc kéo một
> đoạn đo để nó lại đúng chỗ con trỏ bỏ dở. Nay cả hai đi qua `restoreMoveOrig`.
>
> **Kiểm chứng.** Lưới tự động **775 pass / 0 fail** (10 bộ, +170 ca): `test:rotate` **96**
> (mới), `test:cloud` 101→**175** (`snapLineEnd` · `annotBounds`/`translateAnnot`/
> `unionBounds`/`fitShift` · và các ca chốt dây nối UI + khoá i18n), `test:geom` 39→**55**
> (số học khe chèn, đối chiếu với **một phép splice thật** chứ không với công thức viết lại).
> Tám bộ còn lại **không đổi một ca** — đó là bằng chứng không hồi quy ở tầng logic.
>
> **Probe Electron trên `index.html` thật** (BI-14 là lỗi duy nhất mà node **không thể**
> thấy — `require()` cho mỗi module một scope riêng, nên ở v0.2.49 đã có 537/537 ca xanh
> trong lúc app trắng). Bản này thêm **5** lời gọi tên trần mới từ `editor.js` sang
> `annot-geom.js`, tức đúng loại coupling đó: kết quả **0 `ReferenceError` / `SyntaxError` /
> `has already been declared`**, `typeof $ === "function"` (canary của `app.js`),
> `window.Editor` có, `window.AnnotGeom` **18/18** key, ba nút mới có mặt, `#ic-paste` phân
> giải, và `flex-wrap` của `#edit-bar` vẫn là `wrap` — bất biến BI-41 còn nguyên, thứ duy
> nhất đang giữ nút "Xong" trên màn hình khi thanh tràn.
>
> **Chưa làm, có chủ ý** — để không lẫn "tính năng mới" với "đổi chỗ ở" trong cùng một đợt
> test tay (luật §1 của sổ này):
> - **Cho mây/box/elip round-trip** để copy được cả sau khi đã áp dụng ở phiên trước. Người
>   dùng đã chọn phương án clipboard; việc này là một release riêng, đụng đúng
>   `managed-codec.js` (BI-37/38).
> - **Style áp cho cả nhóm** chỉ làm cho **Màu** và **Nét**. Font/cỡ/B/I/U và panel Định dạng
>   vẫn áp cho **mục chính** — chúng chỉ có nghĩa với hộp văn bản và panel vốn là một-đối-tượng.
> - **Đo pixel bề rộng `#edit-bar` theo BI-41** (bảng "width nhỏ nhất còn bấm được Xong").
>   Probe boot đã khẳng định `flex-wrap: wrap` còn đó — thứ mà BI-41 nói là điều kiện đủ để
>   nút commit không bị đẩy ra ngoài — nhưng **bảng số chưa dựng lại** cho 3 nút mới
>   (2 nút icon Sao chép/Dán hiện **mọi lúc**, "Đảo chiều" chỉ khi **đã chọn** một mũi tên).
>   Nếu dựng lại: mỗi nút icon ~+38px trên mọi dòng của bảng.

> **v0.2.51 — sửa tính năng In: "1 trang = 1 tờ" + ô chọn trang ngay trong Nabu**
> (chỉ renderer + test + tài liệu — **sidecar KHÔNG đổi, không cần rebuild**).
>
> **Lỗi người dùng báo (2026-07-31), trên `BBNT lần 2 - 2 dấu - Habitat.pdf`:** in không
> mở hộp thoại hệ thống thì đẹp; **tick "Mở hộp thoại máy in của hệ thống" rồi chọn trang
> 1-2 thì ra 2 tờ đều là trang 1** — nửa trên ở tờ 1, phần dưới cùng bị đẩy sang tờ 2.
>
> **Chẩn đoán — không phải lỗi của hộp thoại hệ thống.** `#print-root .print-page` là
> `width:100%; height:auto`, tức **vừa bề NGANG**, chiều cao thả tự do. Tỷ lệ giấy lệch tỷ
> lệ trang một chút là ảnh cao hơn tờ giấy ⇒ Chromium ngắt phần dưới sang tờ sau. `pageSize`
> ta truyền chỉ có hiệu lực ở nhánh `silent: true`; mở hộp thoại hệ thống thì **giấy do
> driver quyết** — máy báo lỗi dùng driver **HP Color LaserJet A3/11x17**, tức A3. Đo bằng
> probe `printToPDF` trên chính `app.css` cũ, trang nguồn 595.2×841.92pt (tỷ lệ 1,414516):
> **A3 → 2 tờ/trang** (tràn 0,11 mm) · **Letter → 2 tờ/trang** (tràn 26 mm) · A4/Legal/
> Tabloid → 1 tờ. Tức **chọn A3 trong hộp thoại của Nabu cũng tái hiện y hệt**, không cần
> hộp thoại hệ thống. Và vì khoảng trang của hộp thoại hệ thống đếm **TỜ IN** chứ không
> đếm trang tài liệu, `1-2` thành "trang 1 hai lần" — đúng hiện tượng đã báo.
>
> Tài liệu đó cũng cho thấy vì sao nó chưa lộ sớm hơn: scan thuần (1 ảnh/trang, 0 ký tự),
> MediaBox **ngang** 841.92×595.2 + `/Rotate 270` ⇒ hiển thị A4 dọc. Mặc định A4 của hộp
> thoại *tình cờ* khớp tỷ lệ tài liệu (lệch 0,0027%, chưa đủ tràn) — nên "in bình thường,
> in đẹp" là **may**, không phải đúng.
>
> **1. Vá bố cục tờ giấy.** Mỗi ảnh trang nay bọc trong `div.print-sheet` — một hộp **cỡ
> cố định bằng cả vùng in** — và ảnh bị clamp `max-width/max-height: 100%` **bên trong** nó,
> giữ đúng tỷ lệ. Trang không thể tràn nữa. `html, body { height: 100% }` trong khối print
> **không phải trang trí**: thiếu nó thì `height:100%` của wrapper rơi về `auto`, clamp vô
> hiệu và lỗi quay lại nguyên vẹn — đã đo đúng cái sai đó trước khi chốt hình dạng này.
> Giấy rộng/cao hơn trang thì để **dải trắng**, không kéo méo, không cắt.
>
> **2. Ô "Trang cần in" trong hộp thoại của Nabu** (để trống = in tất cả, đúng hành vi cũ).
> Dùng `window.PageRange.parseSpec` — **không** parse riêng (BI-27) — nên `1–2` gạch en từ
> Word cũng nhận. Kèm bản xem trước sống + khoá nút "In", vì `parseSpec` cố ý **bỏ qua
> token rác** và **kẹp số vượt trang cuối**: gõ `99` trên tài liệu 4 trang sẽ in trang 4, và
> chỉ có bản xem trước biến điều đó từ "in sai trang trong im lặng" thành "thấy trước khi
> bấm". Hộp thoại **reset ô mỗi lần mở** — khoảng trang sót lại của lần in trước sẽ âm thầm
> bỏ trang. `buildPrintPages` nay **nhận danh sách trang** và `printDoc` **không** raster
> trước khi mở hộp thoại: mọi ảnh trang nằm trong DOM cùng lúc, nên in 2 trang của tài liệu
> 400 trang phải tốn 2 trang bộ nhớ, không phải 400.
>
> **Kiểm chứng.** Lưới tự động **605 pass / 0 fail** (9 bộ; +39 ca ở `npm run test:print`
> mới — cắt `printPageIndices`/`syncPrintPages` thẳng ra khỏi `app.js` đang ship, và kiểm
> luôn 7 khoá i18n + `SKIP_IDS`). Hai probe Electron:
> - **40/40** — `app.css` **thật**, 5 dạng tài liệu (A4 dọc / A4 ngang / trộn dọc-ngang /
>   nguồn A3 / nguồn A5) × **8 khổ giấy** (A4→A0, Letter, Legal): luôn **1 tờ/trang**, và
>   cả 4 mép trang còn đủ trên mọi tờ (không cắt, không tràn). Nhóm đối chứng dựng lại DOM
>   cũ trên cùng stylesheet → vẫn trượt, tức wrapper đúng là thứ đã sửa được lỗi.
> - **22/23** trên **`index.html` thật** với preload thật: app sống (không trắng — BI-14),
>   ô + dòng gợi ý có thật và **nối dây**, gõ bằng sự kiện `input` thật ra đúng câu "Sẽ in 2
>   trang: 1–2.", rác thì khoá nút In, **đổi VI→EN không ghi đè dòng gợi ý** (SKIP_IDS), và
>   `buildPrintPages([0,2])` trên tài liệu 3 trang cho **2 `.print-sheet`, 0 `<img>` con
>   trực tiếp**, in ra A3 đúng **2 tờ** lấp trọn giấy từ (0,0). Ca trượt duy nhất là
>   assertion "console sạch" của chính probe: probe không đăng ký IPC handler của app
>   (`sidecar:status`, `license:get`, `menu:set-lang`, `recovery:scan`) nên renderer báo lỗi
>   gọi IPC — **tiếng ồn của giàn probe, không phải của bản sửa**.
>
> Ghi vào [`docs/REGRESSION-GUARD.md`](docs/REGRESSION-GUARD.md): **BI-43** (vừa TRONG tờ
> giấy, và khoảng trang của hộp thoại hệ thống đếm TỜ) + **BI-44** (ô trống = tất cả, bản
> xem trước là bắt buộc), 1 dòng ở bản đồ rủi ro §1, 2 dòng ở ma trận §5, checkpoint **2i**.
>
> **Cố ý CHƯA làm trong đợt này** (quyết định của người dùng 2026-07-31):
> - **Tự xoay trang ngang cho vừa giấy.** Tài liệu trộn dọc+ngang nay in **đúng** (1 tờ/
>   trang, không cắt) nhưng trang ngang chỉ chiếm ~50% tờ dọc. Ba phương án đã **đo xong**,
>   phương án đã chọn cho bản sau là **xoay raster 90°** (lấp 100%, một loại giấy cho cả
>   job, đúng cả trên Letter). Phương án `@page` đặt tên cho từng trang cũng chạy trên
>   Chromium 130 (mỗi tờ một hướng, lấp 100%) **nhưng nó ghi đè lựa chọn "Khổ giấy" của
>   người dùng** — chỉ dùng được nếu thêm mục "Khổ giấy: Tự động theo tài liệu".
> - **✓/✗ round-trip.** Vẫn flatten như v0.2.50 (BI-42). Người dùng chọn để nguyên. Nếu sau
>   này làm: `MANAGED_KINDS` + 1 nhánh `serializeManaged` ở `managed-codec.js`, 1 nhánh
>   `deserializeManaged` + 1 nhánh symbol ở `addManagedAnnot` (`/AP` là form XObject **vector**
>   từ `symbolStrokes`, không PNG). Điểm đáng giá: ✓/✗ round-trip được **cả trên trang xoay**
>   — khác text/arrow/image, vì hình học đường thẳng đi qua `map()` là đủ, không cần
>   `/Matrix` (chính đường flatten hiện tại đã chứng minh). Cái bẫy duy nhất: `/Rect` phải là
>   bbox của các điểm **đã map**, không phải `map(x, y+h)` + `w`/`h` — trên trang xoay 90/270
>   rộng và cao đổi chỗ.

> **v0.2.50 — vẽ tay giữ Shift ra đoạn thẳng + dấu ✓/✗, và vá thanh chú thích bị tràn**
> (chỉ renderer + test + tài liệu — **sidecar KHÔNG đổi, không cần rebuild**).
>
> **1. Vẽ tay + Shift.** Giữ Shift giữa nét → đoạn thẳng **góc bất kỳ** từ điểm neo tới
> con trỏ; thả Shift → vẽ tay tiếp từ đúng đầu mút đó, nên một nét trộn được cả gấp khúc
> lẫn nét tay. `e.shiftKey` đọc **live từ event** (đúng khuôn `resizeRect` đã có ở
> `onMove`) nên nhấn/thả giữa chừng ăn ngay — không dùng cờ `keydown` toàn cục, thứ sẽ
> **kẹt** khi Shift được thả lúc cửa sổ mất focus.
>
> Luật nằm ở [`annot-geom.js`](desktop/renderer/annot-geom.js) `strokeExtend()` — thuần,
> nên vào được lưới. Nó có **đúng một** cái bẫy và bẫy đó im lặng tuyệt đối: điểm neo phải
> **chốt một lần** lúc Shift vừa nhấn rồi mang theo (`drag.lineFrom`). Suy lại neo =
> "điểm cuối" ở mỗi `mousemove` sẽ ghim nó vào chính điểm vừa ghi ⇒ đoạn thẳng luôn dài 0
> ⇒ **Shift trông như không làm gì**, không lỗi, không cảnh báo. `test:cloud` có ca canh
> gác dựng lại đúng lỗi đó.
>
> **2. Dấu ✓ / ✗.** Hai kind chú thích mới (`check` / `cross`), hai nút riêng, phím `K` /
> `J` (`x` đã là redact). Bấm = cỡ mặc định 18pt căn giữa điểm bấm và **kẹp vào trong
> trang**; kéo = tự chọn cỡ — việc này nằm ở **`onUp`**, không phải `onDown`, vì lúc
> `onDown` chưa biết cử chỉ sẽ là bấm hay kéo. Vào `RESIZABLE_KINDS` nên **miễn phí** có
> 4 tay nắm + Shift-giữ-tỷ-lệ + move + undo.
>
> Hình học ở `symbolStrokes()` — **cùng khuôn BI-40**: một hàm, hai người đọc (`<svg>`
> overlay và `page.drawLine` lúc bake). Viết riêng hình cho phần bake là tái lập đúng lớp
> lỗi im lặng của BI-40.
>
> Màu: ✓ và ✗ **nhớ màu riêng** (`ed.checkColor` xanh / `ed.crossColor` đỏ, khuôn
> `redactColor`) nhưng **dùng chung ô "Màu"**. `colorSlotFor()` là chỗ duy nhất quyết định
> ghi vào đâu và nó ưu tiên **kind của mục đang chọn** hơn công cụ hiện tại — nếu không,
> dưới công cụ Chọn việc đổi màu một dấu ✗ sẽ âm thầm ghi đè màu chung của bút tô
> sáng/vẽ tay. Hai loại này **flatten** khi bake (như draw/box/cloud), không round-trip.
>
> **3. Vá thanh chú thích bị tràn — lỗi CÓ SẴN, phát hiện nhờ đo trước khi thêm nút.**
> `.edit-bar` là một hàng flex **không** `flex-wrap`. Đo bằng probe Electron trên chính
> `app.css`, width nhỏ nhất còn bấm được "Xong": `select` 959px · `box/ellipse` 1451px ·
> **`cloud/cloudpen` 1667px**. Tức laptop **1366px đã mất nút "Xong"/"Hủy bỏ"** ở vài
> công cụ **từ trước bản này** — chú thích được mà không có đường ghi lại. Kèm theo
> `#ed-hint` (`min-width: 0`) bị bóp về 0 rồi chữ xuống dòng dựng đứng, đẩy thanh cao
> **381px**. Mỗi nút công cụ thêm vào tốn **+76px** trên mọi ngưỡng, nên 2 nút mới làm
> nó nặng thêm. Vá bằng `flex-wrap: wrap` → mọi width 900–1920px đều OK, thanh cao
> 46–127px. Xem **BI-41**.
>
> **Kiểm chứng.** Lưới tự động **566 pass / 0 fail** (8 bộ; +41 ca mới ở `test:cloud`).
> Ngoài ra ba probe Electron chạy trên **`index.html` thật**: 28/28 (boot + tương tác +
> bake), 20/20 (hồi quy: phím tắt, Esc giữa chừng, undo/redo, chọn/di chuyển/đổi cỡ, các
> công cụ cũ), và một probe **render PDF đã bake bằng pdf.js rồi đếm pixel** — 819 px
> xanh nằm trong đúng ô đã vẽ, **0 px** ở dải y-đối xứng (bẫy lật trục), và **trang xoay
> 90°** cũng đúng.
>
> ⚠️ **Bài học về cách kiểm bake, đáng nhớ hơn cả tính năng:** lần đầu tôi kiểm bake bằng
> cách đọc lại content stream của PDF. Stream đã **nén Flate** ⇒ regex khớp chuỗi rỗng ⇒
> `[].every()` là `true` ⇒ **mọi assertion "pass" một cách rỗng tuếch**. Đọc lại output
> của chính pdf-lib cũng chỉ là nhắc lại thứ mình vừa yêu cầu. Cách đúng là cho byte đã
> lưu đi qua **một bộ đọc độc lập** (pdf.js — đúng engine app dùng để xem) rồi **nhìn
> pixel**. Cùng bài học với `open-findings-2026-07-26`.
>
> Ghi vào [`docs/REGRESSION-GUARD.md`](docs/REGRESSION-GUARD.md): **BI-41** (ngân sách bề
> rộng thanh chú thích) + **BI-42** (hai bất biến của tính năng mới), và 3 dòng mới ở ma
> trận §5.
>
> **Hai điểm còn nợ, cố ý không sửa trong đợt này:** (1) tooltip công cụ cũ (`"Vẽ tay"`…)
> không dịch được sang EN vì registry i18n khớp **nguyên chuỗi** mà `title` thật có hậu tố
> `"(phím D)"` — lỗi có sẵn, key mới của v0.2.50 đã viết đúng nguyên chuỗi; (2) ✓/✗ chưa
> round-trip (sửa lại sau khi Lưu) — muốn có thì xem cái giá ở BI-37/38.

> **v0.2.49 — tách `managed-codec` khỏi `editor.js` + sửa font nhãn
> mũi tên/watermark** (chỉ renderer + test + tài liệu — **sidecar KHÔNG đổi, không cần
> rebuild**).
>
> Nốt cuối của việc tách bắt đầu ở v0.2.48 phần 4. Điều kiện tự đặt lúc đó — *"chỉ tách
> code đã ship và đã test tay"* — nay đã thoả, nên 13 hàm + 6 hằng của lớp object PDF
> riêng chuyển sang [`renderer/managed-codec.js`](desktop/renderer/managed-codec.js).
> `editor.js` **3323 → 3181 dòng**. `test:managed` (49 ca) chuyển từ cắt-hàm-lúc-chạy sang
> `require()` thẳng; chỉ còn 4 thứ phải cắt, mỗi thứ có lý do ghi rõ trong file test:
> `deserializeManaged` (cần `ed.seq`), `addManagedAnnot` (gọi rasteriser canvas),
> `edSnapshot` (hệ undo), `dataUrlToBytes` (adapter 3 dòng, riêng của `editor.js`).
> 13/13 thân hàm **byte-identical** với bản tiền-move.
>
> **⚠️ Bài học đáng giá nhất của bản này, và nó tốn một lần app trắng để thấy.**
> Bản đầu khai `const { PDFName, PDFRawStream, PDFDict, degrees } = PDFLib` ở **top level**
> của classic script mới. `app.js:17` cũng khai `degrees` ở top level. Hai `const` cùng tên
> trong cùng global scope = **SyntaxError**, và nó **không** giết file mới mà giết
> **`app.js`** (nạp sau) ⇒ `$` biến mất ⇒ `pan.js`/`editor.js`/`capture.js`/`sign.js` đổ
> theo ⇒ **app trắng**.
>
> Điều đáng ghi nhớ: **`node` không thấy lỗi này. Lưới 537/537 xanh trong khi app đang vỡ**,
> vì `require()` cho mỗi module một scope riêng. Chỉ **probe Electron** bắt được, qua đúng
> ba tín hiệu: `Identifier 'degrees' has already been declared`, `window.Editor` thành
> `undefined`, và `$ is not defined` hàng loạt. Lúc kiểm trùng tên trước khi move tôi chỉ
> kiểm **tên hàm** đem đi, không kiểm **binding destructure** mới thêm vào — đó là chỗ hổng.
>
> Cách sửa thành **khuôn mức thứ tư** cho §2: bọc **IIFE** để binding riêng thành private,
> publish bề mặt bằng `Object.assign(window, SURFACE)` — property của global object vẫn
> phân giải như tên trần khi *đọc*, mà không thể trùng khai báo. Ghi ở **BI-14 (nửa sau)**,
> kèm lệnh grep kiểm nhanh. **Mọi file classic mới có destructure từ thư viện phải theo
> khuôn này.**
>
> **Kèm bản sửa font — thứ DUY NHẤT trong v0.2.49 người dùng thấy được.**
> `fontFamily(falsy)` trả `'"sans", sans-serif'` (font tên **literal** `sans`, không tồn tại)
> thay vì stack `sans` ⇒ **Arial**. Hộp văn bản không đi vào nhánh đó (`normTextStyle` luôn
> cấp `font: "sans"`), nhưng `textFont(fpx)` gọi **không có** `opts` thì có — và đó đúng là
> `renderArrowPng` + `renderWatermarkPng`. Nên **nhãn mũi tên và watermark render bằng
> Arial** suốt nhiều phiên bản còn mọi hộp văn bản dùng Segoe UI. Không ai phát hiện được
> vì **cả hai không có tuỳ chọn font** (`TOOL_CTLS.arrow` = `["color","penwidth","arrowlabel"]`;
> modal watermark chỉ có size/angle/opacity/color) — không có nút nào để thấy nó sai.
>
> Phạm vi đã **đo bằng probe**, không suy luận: `layoutTextBox` **0/1248** lệch ·
> `measureText` **0/1248** · hình học mây/mũi tên **0/178** · `textFont` **1104/1248** —
> đúng những ca không có `font` tường minh (144 ca còn lại có `serif`/`mono`/font hệ thống
> nên không đổi). Hộp văn bản và hình học **không đổi gì**; chỉ nhãn mũi tên + watermark
> **bake mới** đổi font, file đã lưu là pixel nên không đổi. Ca test từng **ghim hành vi
> cũ** đã được cập nhật **có chủ ý** — đúng như chính nó dặn. Xem BI-40.
>
> ⚠️ Cho người dùng **chọn** font nhãn mũi tên / watermark là **tính năng khác**, chưa làm:
> phải thêm field `font` vào annot mũi tên + object watermark, thêm `"font"` vào
> `TOOL_CTLS.arrow`, và truyền style vào `textFont` ở hai rasteriser. (`labelSize` cũng đang
> hardcode `14` ở `editor.js:945`.)
>
> **Verify:** 8 lưới **538 pass / 0 fail** · `node --check` 25/25 · probe Electron: **37/37
> tên trần**, `window.Editor` đủ 10 key, `Pan`/`AnnotText`/`AnnotGeom`/`ManagedCodec` đủ,
> hai shim (`pushB64Chunks`, `normTextStyle`) phân giải về **tên trần** trong trình duyệt,
> **2674 ca tương đương 0 lệch**, **0 lỗi console mới** so với baseline tiền-tách.
> ⚠️ **Phát hành KHÔNG qua test tay GUI** (quyết định của chủ dự án, 2026-07-29): thay đổi
> thuần renderer, đã có 538 ca lưới + 2674 ca tương đương trong Electron thật + probe
> 0 lỗi console mới. Phần lưới **không** phủ là tương tác chuột. Nếu có báo lỗi từ người
> dùng, hai đường đáng soi trước là **ảnh round-trip** (managed-codec) và **font nhãn mũi
> tên/watermark**.

> **v0.2.48 — zoom mượt + cột trang chạy theo trang đang đọc + ảnh chèn
> vẫn là object sửa được** (chỉ renderer + tài liệu — **sidecar KHÔNG đổi, không cần rebuild**).
> Ba order feedback của người dùng, xử lý trong một lượt vì cả ba đụng cùng vùng
> `app.js` (viewer) / `editor.js` (overlay).
>
> **1 · Zoom không còn khựng — `zoomTo` thôi gọi `renderViewer()`.**
> Thủ phạm không phải “render liên tục” theo nghĩa vẽ nhiều, mà là **mỗi nấc lăn chuột
> phá sạch DOM rồi dựng lại**: `renderViewer` xoá toàn bộ `.page-wrap`, dựng lại canvas,
> nối lại hai IntersectionObserver, rasterise 2 trang đầu — trước khi có gì nhúc nhích
> trên màn hình. Tệ hơn, cờ `zooming` **âm thầm bỏ** những nấc tới trong lúc nó chạy, nên
> lăn nhanh còn bị mất nấc. Nay tách hai nửa như Acrobat/Foxit:
> `applyScaleToDom()` **đồng bộ, chỉ đổi CSS box** (compositor kéo giãn bitmap đang có →
> bám tay ngay, hơi mềm một nhịp) rồi `commitScale()` **hoãn 160 ms** mới rasterise lại
> đúng những trang đang giữ bitmap. Vì `.page-wrap` **được dùng lại**, overlay chú thích,
> ô nhập chữ đang mở, highlight Ctrl+F và hình học cuộn đều sống nguyên qua một lần zoom —
> điều bản cũ không hứa được.
> Hai chi tiết đáng nhớ: (a) `.text-layer` **không cần vẽ lại** — pdf.js 3.x ghi vị trí span
> bằng `calc(var(--scale-factor) * Npx)`, đổi đúng một biến CSS là cả lớp tự dàn lại
> (đã kiểm chứng trong bundle vendor, rồi probe lại trong Chromium thật); (b) bước lăn
> chuột chuyển sang **phép nhân** (1.1/nấc) và làm tròn tỷ lệ lên **3 chữ số** — cộng cố
> định 0.1 là nhảy 25% ở mức 40% mà chỉ 3% ở mức 300%, và làm tròn 2 chữ số thì pinch
> trackpad bị vo về đúng tỷ lệ cũ ⇒ cử chỉ chết. Xem **BI-36**.
>
> **2 · Cột trang trượt & sáng theo trang đang đọc** (`syncThumbFocus`). Quyết định quan
> trọng nhất ở đây là **không** đổi `state.selected`: “trang đang xem” và “trang đang chọn”
> là hai thứ khác nhau, nhập chúng lại là cuộn qua trang khác rồi bấm Xoá sẽ xoá trang vừa
> cuộn tới — đúng loại hậu quả BI-26. Nên cue hình cũng phải khác `.selected` (nền + số
> trang đổi màu, không phải viền accent). Cuộn bằng **số học** `nearestScrollDelta` chứ
> không `scrollIntoView()` (cái đó cuộn cả phần tử cha + có animation, đánh nhau với
> smooth-scroll của viewer), và **đứng im khi đang kéo sắp xếp trang** (BI-33). Xem **BI-39**.
>
> **3 · Ảnh chèn round-trip như hộp văn bản** — `image` vào `MANAGED_KINDS`, ghi ra
> `/Stamp` + `/AP` + `/NabuData`, mở lại là object kéo/đổi cỡ/xoá được. Phần khó **không**
> phải cái annot mà là **byte ảnh gốc để lại đâu**, và câu trả lời chỉ ra được sau khi đo:
> - không khôi phục được từ ảnh trong `/AP` (pdf-lib giải mã PNG thành mẫu thô + `/SMask`,
>   bỏ container);
> - nhét base64 vào `/NabuData` như mọi kind khác thì **hex tốn ~1.46× cỡ ảnh và >1 s để
>   ghi 1 MB**, và — điều chặn đứng phương án này — **cả `PDFHexString.decodeText` lẫn
>   `PDFString.decodeText` ném `RangeError` khi payload > ~150 KB** (chúng spread cả buffer
>   qua `String.fromCharCode`), tức một PNG chữ ký đã không đọc lại được;
> - **stream thô riêng `/NabuSrc` không có `/Filter`** = **1.00×**, ~5 ms cho 2 MB, đọc ra
>   đã là byte. Chọn cái này. Và chính chỗ “không có `/Filter`” thành **khoá an toàn**: có
>   filter nghĩa là tool khác đã nén lại ⇒ annot thành **chỉ đọc** chứ tuyệt đối không bị
>   xoá lúc bake (BI-37).
>
> Hai thứ **phải sửa kèm**, không phải tuỳ chọn:
> - **Bỏ liên kết annot là chưa đủ.** pdf-lib giữ mọi object nó đọc và ghi lại tất cả, nên
>   `arr.remove(i)` để lại appearance cũ trong file **mãi mãi** — một hộp văn bản bake 10
>   lần là 10 bản PNG (bug âm thầm **có từ trước**, ảnh chỉ làm nó lộ ra vì to). Nay giải
>   phóng cả chuỗi object riêng của annot; an toàn vì `embedPng` của pdf-lib trả **ref mới
>   mỗi lần gọi**. Thứ tự bắt buộc: **bỏ liên kết cả tài liệu trước, giải phóng sau** — một
>   `/NabuSrc` được chia sẻ cho mọi trang “áp nhiều trang”, xoá giữa vòng lặp là ảnh nhân
>   đôi. Kết quả: “áp 1 chữ ký cho 20 trang” giờ **nhúng ảnh 1 lần**, tức **nhỏ hơn cả bản
>   cũ**. Xem **BI-38**.
> - **`rasterRedacted` phải tắt annotation** trên trang có annot round-trip. Bug này cũng
>   có từ trước (redact + hộp văn bản đã bake trên **cùng một trang** ⇒ hộp chữ hiện hai
>   lần, và ảnh vừa xoá quay lại thành pixel không xoá được). Chỉ tắt trên trang thật sự
>   có annot của ta, để annot lạ ở trang khác vẫn được burn vào raster như cũ.
> - **`edSnapshot` không được clone base64 nữa.** Vì ảnh round-trip nên nó **sống trong
>   `ed.annots` cả phiên**, và `JSON.parse(JSON.stringify(...))` sẽ nhân bản chuỗi
>   multi-MB vào cả 50 ô undo (đo được: 60 ô × ảnh 5 MB ⇒ ~300 MB). Nay `dataUrl` được đổi
>   thành token khi stringify và trả lại **theo tham chiếu** — đo lại: **0.1 MB**. Đúng bài
>   học BI-24, lần này trên heap.
>
> **4 tay nắm góc + Shift giữ tỷ lệ.** Trước đây object chỉ có **một** tay nắm ở góc
> dưới-phải. Nay 4 góc, góc đối diện đứng yên (`resizeRect`), giữ **Shift** = giữ đúng tỷ
> lệ — áp cho cả tô sáng / redact / chữ nhật / elip, không riêng ảnh.
>
> **Lưới test — thêm cách thứ hai để test renderer mà KHÔNG tách file.** §1 của
> REGRESSION-GUARD nói `app.js`/`editor.js` không test tự động được; v0.2.48 mở rộng đúng
> mẹo đã dùng ở v0.2.47: test **cắt thẳng hàm ra khỏi file đang ship lúc chạy** rồi cấp cho
> nó những tên nó khép kín ⇒ cái được test **chính là** cái chạy, và không phải tách file
> thứ tư. `npm run test:geom` (39 ca) + `npm run test:managed` (42 ca, chạy trên chính
> pdf-lib đã đối chiếu sha256 với bản vendor). Nửa DOM thì probe bằng **chính Electron của
> dự án** (30/30). Bốn lưới cũ + 11/11 test Python đều xanh.
> **4 · Tách lõi thuần khỏi `editor.js` — +180 ca test mới, 0 call site đổi.**
>
> **Xuất phát từ một câu hỏi, không phải một lỗi:** “`editor.js` 4k dòng, có nên module
> hoá?”. Đo trước khi trả lời — và câu trả lời là **KHÔNG, không module hoá toàn bộ**:
> 57% file (58 hàm / 2075 dòng) bám DOM/canvas, tách ra chỉ *di chuyển* code chứ không
> làm nó test được. Bốn rào cản đo được (ESM chết vì `file://`, bundler phá lưới hiện
> có, `ed` là 345 chỗ dính, không có áp lực cộng tác) ghi ở
> [REGRESSION-GUARD §1](docs/REGRESSION-GUARD.md) để không phải điều tra lại.
>
> **Cái ĐÃ làm là phần thuần: 2 file mới, ~460 dòng, 0 call site nào đổi.**
> - [`renderer/annot-text.js`](desktop/renderer/annot-text.js) — `layoutTextBox` và bạn bè.
>   Đây là hàm quan trọng nhất trong cả `editor.js`: nó định vị **từng glyph** và là nguồn
>   duy nhất cho **cả** hộp trên màn hình (`measureText`) **và** PNG đem bake
>   (`renderTextPng`). Hai đường lệch nhau = chữ tràn khung **trong file đã lưu**, màn hình
>   vẫn đẹp. → `npm run test:text`, **104 ca**.
> - [`renderer/annot-geom.js`](desktop/renderer/annot-geom.js) — mây revision, nhãn mũi tên,
>   `resizeRect`. Mây trả **một** chuỗi SVG path cho cả overlay và pdf-lib. → lưới **mới**
>   `npm run test:cloud`, **73 ca** (trước đây phần này **không có test nào**);
>   `resizeRect` chuyển từ `eval` sang `require()` trong `test:geom` (39 ca vẫn xanh —
>   đó chính là bằng chứng tương đương của nó).
> - **Cùng mức `wire.js`, không phải `page-range.js`** — giữ **tên trần**, vì ~36 chỗ gọi
>   đã có sẵn. Hệ quả quan trọng: phía `editor.js` của lần này là **thuần xoá**, không
>   một call site nào đổi ⇒ hành vi **không thể** lệch. Đánh đổi: hai file **phải nạp
>   trước** `editor.js`. Xem [§2](docs/REGRESSION-GUARD.md) + BI-14.
>
> **Cách kiểm chứng — 3 tầng, không tầng nào là “đọc code thấy ổn”:**
> 1. **Byte-identical**: script so từng dòng thân hàm đã move với bản trong `git HEAD` →
>    **7/7 khớp tuyệt đối**. Nên đây là đổi chỗ ở, không phải viết lại.
> 2. **Tương đương lúc chạy, trong Electron thật**: probe nạp `index.html` **thật**, eval
>    bản gốc tiền-tách vào **cùng trang** rồi so kết quả trên **font metrics thật** —
>    **2674 ca, 0 lệch** (1248 layout + 1248 measureText + 178 mây/mũi tên). Cùng probe
>    khẳng định **18/18 tên trần** thấy được qua ranh giới `<script>` và `window.Editor`
>    đủ 10 key (IIFE chạy trọn). Chạy baseline trên renderer HEAD để so: **0 lỗi console
>    mới**, và baseline cho `REFERENCE-ERROR` trên cả 18 tên → phép kiểm **không rỗng**.
> 3. **Lưới**: 352 → **532 pass, 0 fail** (8 lưới) · `node --check` 24/24 · Python 11/11.
>
> **Kèm một lỗi thật đã sửa:** `dataUrlToBytes` bị **nhân bản 3 lần** — `editor.js` và
> `sign.js` giống hệt nhau từng dòng, và cả hai lặp lại `b64ToU8` của `wire.js` (bộ decode
> đã chuẩn hoá, đã có 51 ca test). Đúng khuôn bệnh đã sinh ra BI-27. Nay cả hai delegate.
> **Có guard nổ tiếng**: `b64ToU8` dung thứ payload rỗng (trả 0 byte, `test:wire` ghim ca
> đó), mà 0 byte ở đây nghĩa là **nhúng một ảnh RỖNG** — nên adapter phải `throw`.
> 3 ca canh gác trong `test:managed` (42 → 45).
>
> **Một quirk đã ghim, CHƯA sửa** (cần bạn quyết): `fontFamily("")`/`fontFamily(null)`
> không trả stack `sans` mà trả `'"sans", sans-serif'` → **nhãn mũi tên + watermark render
> bằng Arial**, còn hộp văn bản dùng Segoe UI. Có từ trước. `test:text` ghim hành vi hiện
> tại; sửa là **đổi hình dáng file đã lưu**, nên để bạn quyết — xem BI-40.
>
> **Cố ý CHƯA tách khối `managed-codec`** (`managedSrcBytes`, `managedSrcDataUrl`,
> `collectManagedChain`, `freeManagedTrash`) — **việc còn lại cho phiên sau.** Lúc làm
> phần 4 này, 4 hàm đó còn là code mới của phần 3 ở trên: **chưa từng ship, chưa test tay
> GUI**. Tách chúng ngay lúc đó sẽ làm đợt test tay không phân biệt được lỗi là của tính
> năng mới hay của phép move — trên đúng đường code mà sai là **mất ảnh của người dùng**
> (BI-37/38). Nay v0.2.48 **đã** ship và **đã** test tay, nên điều kiện đó đã thoả:
> tách được ở phiên sau. Đổi lại, phần này **không** thêm coverage mới (42 → 45 ca của
> `test:managed` đã phủ, qua cách cắt-hàm-lúc-chạy) — cái mua được là bỏ một hack `eval`
> và giảm ~140 dòng nữa khỏi `editor.js`. Ưu tiên thấp hơn hai file đã tách.
>
> ✅ **Đã test tay trên GUI** (2026-07-29): tất cả các mục ở §5 đều đạt.
>
> **Hai thứ lộ ra lúc đóng gói, đã sửa trong chính bản này:**
> - **Sidecar đã stale 2 release.** Marker còn trỏ `10bbccf` (**v0.2.39**, build
>   2026-07-23T10:12Z) trong khi `api.py` + `src/pdf/fonts.py` đổi **324 dòng** ở
>   **v0.2.40** và **v0.2.43**. Nghĩa là *"sửa trắng trang khi Sửa nội dung trên PDF
>   lớn"* và *"sửa chữ giữ đúng font/cỡ/nền"* **chưa từng đến tay người dùng** — đúng
>   loại lỗi mà `check-sidecar-fresh.js` được dựng để chặn (comment của
>   `write-sidecar-marker.js` ghi rõ nó **đã** xảy ra một lần trước đó). Guard chạy
>   đúng; nó đã bị bỏ qua ở hai release đó. **Bản này rebuild** → marker `e336fcc7`,
>   smoke-test `/health` 200. **Luật: đừng bao giờ `SKIP_SIDECAR_CHECK=1`.**
> - **`SHA256SUMS.txt` mô tả sai thứ nó đi kèm.** `checksums.js` hash **mọi** `.exe`
>   trong `dist-app/`, mà thư mục đó không bị xoá giữa các build ⇒ file publish ra có
>   **55 dòng** trải từ `0.2.1`, gồm cả những version đã bị xoá khỏi Releases, và chỉ
>   **1 dòng** thuộc release hiện tại. Nay script **giới hạn theo `version` trong
>   package.json** và hash bằng **stream** (trước đó `readFileSync` kéo ~10 GB qua RAM
>   mỗi lần chạy: >120 s → **1,5 s**).
>
> **Kích thước installer: 387 → 455 MB (+68 MB)**, hệ quả trực tiếp của việc rebuild
> sidecar từ nguồn v0.2.39 lên nguồn hiện tại. Không phải lỗi, nhưng **đáng làm nhẹ ở
> phiên sau**: `dist/sidecar` giải nén là **1155 MB**, trong đó `torch` 446 · `cv2` 148 ·
> `scipy` 83 · **`pyarrow` 78** · `rapidocr` 47 · `pymupdf` 46 · `onnxruntime` 38 ·
> `matplotlib` 21 · `pandas` 13.
>
> **Đã truy nguồn từng cái (đừng đoán lại):**
> - **`matplotlib` 21 MB — BẮT BUỘC, đừng bỏ.** `src/pdf/fonts.py` import `font_manager`
>   ở 4 chỗ, và `collect_all("matplotlib")` là nguồn **duy nhất** của
>   `mpl-data/fonts/ttf/DejaVuSans.ttf` cho lớp text vô hình tiếng Việt — comment đầu
>   `sidecar.spec` đã ghi. Bỏ là vỡ Searchable + Sửa chữ.
> - **`pyarrow` 78 MB — ứng viên thật.** Kẻ import nó trong site-packages: `altair`,
>   `narwhals`, `streamlit` (cả ba thuộc streamlit, **đã** trong `excludes`),
>   `modelscope`, `sklearn`, `pandas`. **Không** có đường nào từ code dự án.
> - **`pandas` 13 MB — ứng viên yếu.** `pymupdf/table.py:1670` import pandas **bên trong**
>   `to_pandas()`; ta chỉ dùng `find_tables()` (`src/output/pdf_office.py:69`,
>   `src/pdf/layout.py:127`), không dùng `to_pandas()`. Nhưng đó là đường của PDF→Office
>   và dịch-giữ-layout, nên chỉ được bỏ sau khi **test thật hai tính năng đó**.
>
> Ước tính sau khi truy nguồn: **~91 MB**, không phải 110. Chưa làm trong bản này vì đổi
> spec ⇒ rebuild ⇒ phải test tay lại OCR/Searchable/dịch/PDF→Office. **Cách kiểm đúng là
> build thật rồi chạy từng endpoint, không phải đọc `excludes` rồi suy luận.**

> v0.2.47 — **hotfix: hợp nhất số học khoảng trang trong hộp thoại "Áp ảnh/chữ ký cho
> nhiều trang"** (chỉ renderer — **sidecar KHÔNG đổi, không cần rebuild**):
> - `editor.js` có một bản sao riêng của số học khoảng trang, viết **trước** khi
>   BI-27 (docs/REGRESSION-GUARD.md) bắt số học đó phải sống ở
>   [`page-range.js`](desktop/renderer/page-range.js). Bản cũ chỉ gây hại: gạch en
>   `1–3` (thứ Word/Excel dán vào) và dấu chấm phẩy bị coi là rác, một token hỏng
>   làm hỏng **cả chuỗi**. Nay dùng chung `window.PageRange.parseSpec`.
> - Đi kèm hai thay đổi hành vi **có chủ ý**: token rác bị bỏ qua thay vì từ chối cả
>   chuỗi, số vượt trang cuối bị kẹp thay vì biến mất. Cả hai chỉ chấp nhận được vì
>   hộp thoại giờ có **bản xem trước sống** trước khi bấm Áp dụng (`syncImgPages`,
>   cùng khuôn hộp thoại xoá theo khoảng) + khoá nút khi không còn trang nào áp được.
> - Kiểm chứng bằng probe cắt thẳng hai hàm từ `editor.js` lúc chạy (không copy tay),
>   chạy với `page-range.js` thật: 22/22 pass, gồm 4 ca tái tạo đúng lỗi cũ.

> v0.2.46 — **Mở file vào tab hay cửa sổ (tuỳ chọn) + vá OOM Ảnh→PDF + hai lưới test mới**
> (chỉ renderer/main + tài liệu — **sidecar KHÔNG đổi, không cần rebuild**):
> - **Tuỳ chọn “Mở file mới trong: Tab mới / Cửa sổ mới”** (Cài đặt, mặc định *Tab mới* =
>   hành vi cũ). Điều đáng nhớ khi làm: **có BA đường mở file**, không phải một — nút Mở /
>   Ctrl+O, kéo–thả PDF vào tab đang có tài liệu, và Explorer “Open with”. Nối tuỳ chọn
>   vào mỗi nút Mở là ra đúng loại setting làm nửa vời. Vì đường thứ ba có thể tới lúc
>   **chưa có cửa sổ nào** (không có renderer để hỏi), tuỳ chọn phải sống ở **main** —
>   file mới [`src/prefs.js`](desktop/src/prefs.js), `userData/prefs.json`, cùng lý do
>   `session.js` giữ cờ `restore` trên đĩa. Hai luật: **tab trống thắng tuỳ chọn** (không
>   thì chọn 3 file trong cửa sổ trắng sẽ để nguyên cửa sổ trắng đó rồi mở cửa sổ thứ hai)
>   và **nhiều file + “cửa sổ mới” = MỘT cửa sổ** chứa cả loạt (mỗi file một cửa sổ =
>   mỗi file một tiến trình renderer). Quyết định nằm ở `Tabs.planOpen()` — thuần, có lưới.
>   Xem **BI-35**.
> - **Vá phình bộ nhớ “Ảnh → PDF”** — chỗ cuối cùng còn vi phạm BI-24, và nó phình **hai
>   lần**: giữ base64 của *mọi* ảnh đã chọn suốt lúc hộp thoại mở, rồi `JSON.stringify` cả
>   mảng đó thành một chuỗi nữa (100 ảnh 5MB ⇒ ~670MB tạm chồng lên ~670MB đang giữ). Nay
>   giữ **byte thô**, mã hoá theo mảnh lúc gửi (`binArrayJsonBody`), xoá danh sách sau khi
>   tạo xong — giữ lại khi lỗi để còn thử lại. **Xoá luôn `u8ToB64`**: sau khi vá nó là hàm
>   chết, và là công cụ duy nhất dựng được payload thành một chuỗi JS — tức chính cái bẫy
>   BI-24 sinh ra để chặn.
> - **Hai lưới test mới cho renderer/main.** Tiêu chí chọn *không* phải “file to” mà là
>   **“sai ở đây có im lặng không”**: (1) file mới [`renderer/wire.js`](desktop/renderer/wire.js)
>   tách bộ mã hoá payload khỏi `app.js` → `npm run test:wire` (51 ca), có **ca canh gác**
>   chứng minh chunk không bội của 3 thật sự làm hỏng payload; (2) `prefs.js` + `planOpen`
>   vào `npm run test:tabs` (89 → 113 ca). `wire.js` **cố tình giữ tên trần** vì 16 chỗ gọi
>   `pdfJsonBody`/`b64ToU8` có sẵn — đổi sang `window.Wire.*` là tự chuốc rủi ro BI-14.
>   Đã probe trong Chromium thật (24/24) rằng tên trần nhìn thấy được từ script khác và
>   `btoa` của Chromium ra y hệt node ở mọi mốc biên.
> - Ngược lại, **lưới đầy đủ cho `app.js`/`editor.js`/`text-edit.js` bị bác bỏ có chủ ý**:
>   ~11.000 dòng bám DOM/canvas/pdf.js, jsdom không chạy được pdf.js lẫn canvas → lưới dựng
>   ra sẽ test phần vô hại và bỏ sót phần nguy hiểm. Công cụ đúng ở đó là probe trình duyệt.
>   Ghi ở [docs/REGRESSION-GUARD.md](docs/REGRESSION-GUARD.md) §1.

> v0.2.45 — **Bàn tay (pan) + dải thumbnail trong Toàn màn hình + kéo giãn danh sách trang**
> (chỉ renderer + tài liệu — **sidecar KHÔNG đổi, không cần rebuild**):
> - **Bàn tay / pan** — file mới [`renderer/pan.js`](desktop/renderer/pan.js). Trước đây
>   `#viewer` chỉ là một `overflow:auto`: zoom 250% vào bản vẽ A1 xong **không có cách nào
>   kéo trang** ngoài thanh cuộn. Làm đúng bộ chuẩn mà Acrobat / Foxit / pdf.js đều dùng:
>   nút Bàn tay + **phím H** (V quay lại chọn chữ) · **giữ Space** = mượn bàn tay một nhịp
>   rồi tự trả về công cụ cũ · **kéo nút giữa chuột** = pan mọi lúc, kể cả đang Chú thích.
>   Con trỏ `grab`/`grabbing`; lớp chọn chữ đứng yên khi bàn tay bật. Công cụ được **nhớ
>   qua các lần mở app** (`localStorage`, giống theme).
> - **Logic giành chuột tách riêng thành hàm thuần** → `npm run test:pan` (57 ca). Đây là
>   file renderer **thứ hai** có lưới tự động, vì quyết định “cử chỉ này có phải pan không”
>   đọc **6 mẩu trạng thái của 4 module khác** — đúng loại thứ hỏng trong im lặng.
> - **Dải thumbnail trong Toàn màn hình (F11)**: trước đây sidebar bị `display:none`. Giờ nó
>   là **lớp phủ tự-ẩn** trượt ra khi rê chuột vào mép trái (kiểu Reading Mode của Acrobat),
>   F4 để ghim. **Bất biến:** nó tuyệt đối không chiếm chiều rộng layout, vì `fitPage()` đã
>   đo một lần lúc vào — **BI-32**.
> - **Hai lỗi thật do chạy probe trong Chromium mới lòi ra** (đọc code không thấy):
>   `Object.assign` **sao chép GIÁ TRỊ của getter**, nên `window.Pan.tool` đông cứng ở giá
>   trị lúc nạp file; và `stopPropagation()` **không chặn listener khác trên cùng phần tử**
>   → cửa chặn của `capture.js` vẫn chạy, phải đổi sang `stopImmediatePropagation` — **BI-30**.
> - **Kéo giãn được danh sách trang** (`#sidebar-resizer`, biến CSS `--sidebar-w`): 130–300px,
>   bấm đúp tay nắm về 180, nhớ qua các lần mở app, dùng chung bề rộng đó cho lớp phủ F11.
>   **Cố ý giữ MỘT CỘT** ở mọi bề rộng: gợi ý chèn khi kéo–thả PDF vào dải thumbnail chọn
>   trên/dưới bằng `e.clientY`, xếp lưới là chèn nhầm vị trí trang trong im lặng — **BI-33**.
>   Trần 300px do **raster thumbnail cố định 150px** quyết định, không phải thẩm mỹ — **BI-34**.
> - **Tuỳ chọn hiện/ẩn dải đường dẫn** trong Cài đặt (`set-breadcrumb`), **mặc định bật**.
>   Lưu ở `localStorage` phía renderer như theme, vì ngoài cửa sổ này không ai cần biết.
> - Bất biến mới **BI-30/31/32/33/34** + 4 dòng ma trận trong [`docs/REGRESSION-GUARD.md`](docs/REGRESSION-GUARD.md).

> v0.2.44 — **Tác vụ trang trong tầm tay + xoá theo khoảng + tách bạch trạng thái OCR / API**
> (chỉ renderer + tài liệu — **sidecar KHÔNG đổi, không cần rebuild**):
> - **5 lối tắt tác vụ trang lên thanh công cụ** ([`renderer/index.html`](desktop/renderer/index.html)):
>   xoay trái/phải · thêm trang trắng | tách trang đang chọn · tách thành nhiều file.
>   Icon-only, hai cụm ngăn bằng vạch dọc, dùng **đúng handler cũ** (id khác vì id phải
>   duy nhất). Vẽ thêm sprite `ic-split-files` để không lẫn với `ic-scissors`.
> - **Menu chuột phải trên thumbnail** (`openThumbMenu`, [`renderer/app.js`](desktop/renderer/app.js)):
>   dùng lại widget `.ctx-menu` của `capture.js` (mở rộng `separator`/`header`/`danger`,
>   phơi qua `window.Capture.showMenu`) ⇒ **một widget, một kiểu đóng**. Thêm trang trắng
>   **ngay trên/dưới** trang đang trỏ, chèn PDF khác phía dưới — bỏ hẳn bước hỏi vị trí.
>   Chuột phải ngoài vùng đang chọn → chọn mỗi trang đó; trong vùng → giữ nguyên nhiều trang.
>   Gate bản quyền ở **tầng hàm** (mục menu là `<div>`, `GATED_BTNS` không thấy) — **BI-26**.
> - **Xoá nhiều trang theo khoảng** — từ trang X đến Y, **trừ** `3, 5-7`, không cần tick.
>   Xem trước sống “Sẽ xoá 5 trang: 2, 4, 8–10 · còn lại 15 trang.”, nút Xoá tự mờ khi
>   khoảng ăn hết tài liệu. Số học tách ra [`renderer/page-range.js`](desktop/renderer/page-range.js)
>   — **file renderer duy nhất không đụng DOM** nên là file renderer duy nhất có lưới tự
>   động: `npm run test:pages` (50 ca). Dựng lưới **trước** đã bắt ngay 2 lỗi thật:
>   `"1 - 3"` có dấu cách bị tách thành token rác, và `"-3"` bị hiểu là số âm rồi kẹp về
>   trang 1 ⇒ **xoá nhầm trang 1**. **BI-27**.
> - **Hai badge trạng thái thay vì một** ([`renderer/app.js`](desktop/renderer/app.js)):
>   `OCR:` (engine trên máy) và `API:` (key Gemini cho Bóc tách/Dịch). Một badge
>   “OCR: sẵn sàng” bị đọc thành “mọi thứ chạy được”, trong khi AI cần thêm key. Tín hiệu
>   **không chỉ bằng màu**: chấm **đặc = sẵn sàng**, **rỗng = chưa**. Badge API bấm được →
>   mở thẳng Cài đặt. Ba trạng thái, `null` = *chưa biết* (engine chưa lên) **không** vẽ
>   thành “chưa có key”. **BI-29**.
> - **Sửa 2 lỗi có sẵn** (đã chứng minh bằng chạy thật trước khi sửa):
>   `window.Editor.active()` gọi một **boolean getter** như hàm ở 2 nhánh `keydown` →
>   ném `TypeError` mỗi lần bấm ↑/↓/Delete lúc đang chú thích, nuốt luôn phần còn lại của
>   handler (**BI-28**); và tên file gợi ý khi Tách trang liệt kê **mọi** số trang —
>   200 trang = **714 ký tự**, vượt trần 255 của Windows (`extractFileName`, **BI-27**).
> - **[`desktop/SIGNING.md`](desktop/SIGNING.md) viết lại** sau khi rà cứu: **EV không còn
>   gỡ SmartScreen** (Microsoft bỏ đường tắt), và **Azure Artifact Signing không mở cho
>   pháp nhân Việt Nam**. Đường khả thi: OV + cloud HSM. Kèm 3 bẫy cấu hình đã kiểm chứng
>   trên electron-builder 25.1.8 (`azureSignOptions` không có `publisherName`; `az login`
>   không đủ; nó tự cài module PowerShell `TrustedSigning`).
> - Bất biến mới **BI-26/27/28/29** + 5 dòng ma trận trong [`docs/REGRESSION-GUARD.md`](docs/REGRESSION-GUARD.md).

> v0.2.43 — **Sửa chữ giữ đúng font, đúng cỡ, đúng nền + Toàn màn hình đọc trọn trang**
> (renderer + main + **sidecar CÓ ĐỔI → đã rebuild khi đóng gói**):
> - **Font gốc bị thay trong im lặng** ([`src/pdf/fonts.py`](src/pdf/fonts.py), [`api.py`](api.py)):
>   tên font trong PDF hay dính kiểu chữ vào họ **không có dấu gạch** —
>   `TimesNewRomanBold` (hoá đơn/biên lai in qua driver hay thế). `_clean_font_name` chỉ
>   cắt ở `-` nên tên tới matplotlib là một họ **không ai cài**, `findfont` ném lỗi, và
>   bản vẽ lại rơi xuống **DejaVu Sans** — không lỗi, không cảnh báo. Thêm
>   `_family_candidates()`: thử tên cũ **trước** (nên mọi tên đang chạy được giữ nguyên
>   đường resolve), rồi tới tên đã bỏ hậu tố kiểu chữ, rồi tên đầy đủ (cho họ có gạch
>   thật như `SVN-Times New Roman`). ⚠️ **"Roman" KHÔNG phải từ kiểu chữ** — cắt nó là
>   hỏng "Times New Roman".
> - **Bậc 2 mới — dùng lại chính font nhúng trong PDF** ([`_page_font_buffers`](src/pdf/fonts.py)):
>   font công ty/CAD (SVN-*, UTM-*, .Vn*) không có trên máy nào cả; bản duy nhất nằm
>   trong tài liệu. Trích ra **trước `apply_redactions()`** rồi nhúng lại. Vì đó là
>   **font con**, cửa `_font_covers` ở bậc này chạy **không điều kiện** (kể cả ASCII) —
>   thả lỏng là quay lại đúng lỗi ô vuông □ của v0.2.34.
> - **Không phải hồi quy của bản vá hôm qua**: `git diff 10bbccf..HEAD -- api.py src/pdf/`
>   cho thấy backend font **y hệt v0.2.39**; v0.2.40 chỉ đổi đường truyền (`?raw=1`).
>   Lỗi này luôn có với dạng tên đó — file test của user là ca đầu tiên chạm vào.
> - **Toàn màn hình đọc (F11)** ([`tabs.js`](desktop/src/tabs.js), [`app.js`](desktop/renderer/app.js)):
>   trước chỉ có `role:"togglefullscreen"` của Electron — giãn cửa sổ nhưng **giữ nguyên
>   thanh công cụ, sidebar, thanh tab và mức zoom**, nên trang **không** nằm trọn màn hình.
>   Nay: main phóng cửa sổ + thu thanh tab về 0, renderer ẩn chrome + `fitPage()`.
>   **Main giữ cờ, renderer chỉ phản ứng** (BI-22) — bám `leave-full-screen` để thoát bằng
>   nút cửa sổ không bỏ lại một UI mất thanh công cụ. Thêm nút **"Vừa cả trang"**.
> - **Sàn zoom cho lệnh "vừa…"**: `zoomTo` chặn ở 40%, nên "vừa trang/ngang/dọc" trên khổ
>   A0–A1 **không bao giờ vừa được**. Ba lệnh fit nay dùng sàn riêng 8% (zoom tay vẫn 40%).
> - **Sửa chữ không còn để lại vệt trắng** ([`api.py`](api.py), BI-23): hộp redaction là
>   bbox của **chữ**, mà `/edit-text` lại tô `fill=(1,1,1)` + để mặc định `images`/`graphics`
>   → sửa 1 chữ trong ô bảng **có nền** thì thủng một mảng trắng đúng bằng hộp chữ cũ, che
>   luôn đường kẻ dưới. `/translate` đã xử đúng từ trước; nay `/edit-text` theo cùng luật
>   (`fill=False` + `IMAGE_NONE` + `LINE_ART_NONE`). `fill` **vẫn còn trong API** cho ai cố
>   ý muốn tô đè. Lưới mới `test_edit_text_layout.py` (5 ca) **kiểm theo pixel** — nét vector
>   vẫn “còn” dưới lớp fill nên đếm object sẽ pass trong khi trang đã hỏng.
> - **Hết đường OOM chiều GỬI LÊN** ([`app.js`](desktop/renderer/app.js) `pdfJsonBody`, BI-24):
>   v0.2.40 chỉ vá chiều tải về; mỗi lần gọi vẫn dựng `JSON.stringify({pdf_b64: u8ToB64(…)})`
>   = **ba bản sao cỡ đầy đủ** trên heap renderer (~500MB rác tạm cho file 134MB). Nay ghép
>   `Blob` theo mảnh 48KB (bội của 3 — base64 chỉ pad ở cuối luồng), byte nằm trong blob
>   store của Blink. **Định dạng trên dây KHÔNG đổi** → sidecar không phải sửa gì. Áp cho cả
>   **14 chỗ gọi**, gồm `/compare` mang **2 tài liệu** một lúc (payload nặng nhất app).
> - **Vá kèm khi đụng tới**: `runSplit()` mã hoá `state.bytes` **trước** `bakePending()` →
>   tách file bằng bản chưa nướng chú thích đang chờ; nay đọc bytes sau. `loadTemplates()`
>   đặt cờ sau `await` → boot gọi `/templates` 2 lần. `window.History` (che constructor của
>   DOM, guard không bao giờ sai được) → đổi thành **`window.DocHistory`** ở cả 4 chỗ.
>   Esc lúc vừa bật Copy ảnh vừa toàn màn hình → nay Copy ảnh được ưu tiên.
> - **Chữ sửa xong không còn to ra** ([`api.py`](api.py), BI-25): sửa đúng font rồi mới lộ ra
>   lỗi thứ hai — chữ vẽ lại **rộng hơn ~24%** (đè sang chữ bên cạnh) và **cao hơn ~10%**.
>   Nguyên nhân **không phải** cỡ chữ sai: font gốc là subset **mất cmap** nên cửa glyph từ
>   chối (BI-21) và buộc thay bằng font hệ thống — mà “TimesNewRomanBold” nhúng trong file
>   chỉ bằng **0.83 bề rộng / 0.91 chiều cao** Times New Roman Bold của Windows, advance từng
>   chữ còn lệch **ngược chiều** (T hẹp hơn, o rộng hơn). Không cỡ chữ nào chỉnh được cả hai,
>   nên thêm **hai** phép hiệu chỉnh độc lập: cỡ chữ khớp **line box**, rồi `morph` ép **scale
>   x** theo bề rộng chuỗi gốc. Renderer gửi kèm `orig_text` + `orig_size` (đều optional).
>   ⚠️ Phải đo **nguyên chuỗi, không `strip()`** — bbox đang chia là bbox của cả chuỗi
>   (cắt chuỗi mà giữ bbox: median 1.03, tệ nhất 1.08). Đo trên 10 span thật của hoá đơn:
>   **rộng 0.9994× (0.985–1.000), cao 0.9996×**. Vùng chết ±2% ⇒ tài liệu bình thường không đụng.
> - **Verify**: Python **11/11** (mới: `test_edit_text_font.py` 8 ca, `test_edit_text_metrics.py`
>   7 ca, `test_edit_text_layout.py`
>   5 ca) · **round-trip thật qua HTTP** với sidecar dev: `/text-spans` 200 (132 span),
>   `/edit-text?raw=1` 200 → PDF hợp lệ nhúng `Times New Roman Bold`, `/compare` 200 —
>   tất cả bằng body `Blob` kiểu mới · `npm run test:tabs`
>   **89/89** (thêm 10 ca tầng cửa sổ) · `node --check` sạch · renderer chạy thật ngoài
>   Electron: F11 vào/Esc ra, chrome ẩn/hiện đúng, khoá khi đang sửa nội dung, A0 fit 12%,
>   đổi VI/EN không mất số trang · file hoá đơn của user: sửa 1 dòng → nhúng
>   `Times New Roman Bold` (trước: `DejaVu Sans Bold`). **Chưa test GUI tương tác.**

> v0.2.42 — **Tách tab thành cửa sổ riêng (Lớp 2b) + khôi phục phiên** (renderer + main; **sidecar KHÔNG đổi**, không cần rebuild):
> - **Kéo tách tab thành cửa sổ riêng** ([`src/tabs.js`](desktop/src/tabs.js), [`renderer/shell.js`](desktop/renderer/shell.js), [`main.js`](desktop/src/main.js)): `detachTab`/`adoptTab` là đường **chuyển nhà**, tách bạch hoàn toàn với `destroyTab` (**khai tử**) — trộn hai đường này là mất tài liệu của user (BI-15/16). Kéo thả ra ngoài thanh tab → cửa sổ mới tại chỗ thả; thả vào thanh tab cửa sổ khác → tab **nhập** vào đó (nối cuối); nguồn hết tab thì tự đóng. Thêm **menu chuột phải trên tab** (Tách ra cửa sổ riêng · Chuyển tới cửa sổ ▸ · Đóng tab) làm đường vào chắc chắn 100%, không phụ thuộc cử chỉ.
> - **Giả định nền đã CHỨNG MINH bằng probe chạy thật** (`docs/TABS-2B-DESIGN.md` §2.1): chuyển một `WebContentsView` đang sống giữa hai `BaseWindow` **không nạp lại renderer** (`did-finish-load` vẫn đếm 1 sau **2 lần** chuyển), vẫn chạy, vẫn vẽ, và **sống sót khi cửa sổ nguồn bị huỷ**. Không suy luận từ trí nhớ.
> - **Hai bẫy probe moi ra**: (1) `event.screenX/screenY` trong một `WebContentsView` **lệch 26px** (tính từ khung cửa sổ, không phải content) → toạ độ thả **chỉ đọc ở main** bằng `screen.getCursorScreenPoint()`; (2) kéo tab qua vùng tài liệu là **vô hại** — renderer nhận `dataTransfer.types === []` nên guard `includes("Files")` sẵn có làm nó im lặng tuyệt đối.
> - **Cơ chế hỏng-thì-không-làm-gì**: `dragend` → main phân loại bằng `classifyDrop()` (thuần, có test) → sắp xếp / chuyển / tách. Vùng đệm 24×60px chống tách nhầm khi tay run. Chặn cứng: không tách tab duy nhất, không tách tab đang chờ hộp thoại Lưu. Cử chỉ kéo là phần **duy nhất máy không test được** (Chromium bỏ qua input tổng hợp — đã thử, xem `docs/TABS-2B-DESIGN.md` §2.2).
> - **`bindTabKeys` phải tra chủ sở hữu ĐỘNG** (BI-17): listener `before-input-event` gắn vào `webContents`, mà `webContents` **đổi cửa sổ** khi tách tab → closure cũ sẽ điều khiển cửa sổ đã bị huỷ.
> - **Khôi phục phiên** ([`src/session.js`](desktop/src/session.js) MỚI, [`docs/SESSION-RESTORE.md`](docs/SESSION-RESTORE.md)): mở lại app thì trả về đúng bộ tab/cửa sổ lần trước. Lưu **đường dẫn thôi, không bao giờ bytes** — ranh giới cứng với khôi phục sự cố (BI-18), nhờ vậy lỗi ở đây **không thể** làm mất tài liệu. Tab chưa lưu bao giờ không nằm trong phiên.
> - **Nạp trễ là điều kiện cần, không phải tối ưu**: chỉ tab đang xem lúc thoát mới đọc file; các tab khác hiện tên và nằm im tới khi bấm vào (`createTab({deferred})` → `_wakeDeferred`). Thiếu nó thì khôi phục 10 tab × 100MB = **treo máy lúc khởi động**.
> - **Cái khó là "đừng ghi khi nào"** (BI-20, bảng đầy đủ `SESSION-RESTORE.md` §3.2): lúc teardown danh sách tab rỗng dần → cờ `_closing` chặn ghi. ✕ cửa sổ còn tab = ghi **trước** khi phá (lần sau mở lại đủ); đóng lần lượt hết tab = ghi **sau** (lần sau app rỗng).
> - **Va chạm với khôi phục sự cố đã gỡ** (BI-19): lời nhắc bản nháp chỉ hiện ở tab trống, mà khôi phục phiên làm mọi tab đều có tài liệu. Thêm `tab:reserved` để tab đã đặt chỗ tự rút lui (vá luôn một cuộc đua âm ỉ ở đường "Open with" cũ), và nếu **có** bản nháp thì main mở thêm một tab trống cho lời nhắc.
> - **Bấm đúp file = chỉ mở file đó**, không kéo phiên cũ về. Công tắc **Cài đặt → Mở lại phiên trước** (mặc định BẬT); cờ nằm trong `session.json` chứ không phải `localStorage` vì main phải đọc trước khi có renderer nào.
> - **Verify**: Python 8/8 · **`npm run test:tabs` 79/79** (21 ca cũ + 58 ca mới: `classifyDrop`, `detachTab`/`adoptTab`/`moveTabTo`, `sanitizeBounds`, `snapshotSession`, `session.js`) · `node --check` sạch · **vòng đời khôi phục phiên chạy thật tự động 4/4** (ghi đúng file · khởi động lại trả tab về · mở bằng file khác không kéo phiên cũ · cờ TẮT được tôn trọng) · **user đã test GUI cả hai tính năng**.
> - **Chưa làm**: nhớ vị trí cuộn/zoom từng tab · chèn đúng vị trí khi thả vào cửa sổ khác (hiện nối cuối) · kéo cả cửa sổ thả vào cửa sổ khác · P2–P5 trong PERF-MEMORY.

> v0.2.41 — **Mở nhiều tài liệu bằng TAB + chuẩn hoá phím tắt + trần RAM cho undo** (renderer + main; **sidecar KHÔNG đổi**, không cần rebuild):
> - **Tab đa tài liệu** ([`src/tabs.js`](desktop/src/tabs.js) MỚI, [`renderer/shell.html`](desktop/renderer/shell.html)+[`shell.js`](desktop/renderer/shell.js)+[`src/shell-preload.js`](desktop/src/shell-preload.js) MỚI, [`main.js`](desktop/src/main.js)): một `BaseWindow` = thanh tab (`WebContentsView`) + N view tài liệu, mỗi view nạp `index.html` **nguyên vẹn** → renderer một-tài-liệu (state/history/autosave/recovery singular) tái sử dụng y hệt, thay đổi chỉ ở tầng cửa sổ. Chấm cam = chưa lưu; ✕/chuột giữa để đóng; **kéo sắp xếp thứ tự tab**. Guard "chưa lưu" chạy **theo từng tab**: đóng cửa sổ hỏi lần lượt, một lần Huỷ là huỷ cả thao tác (IPC `window:close-cancelled` để main không treo chờ).
> - **Mọi cách mở đều ra TAB MỚI** ([`app.js`](desktop/renderer/app.js), [`main.js`](desktop/src/main.js)): menu/nút Mở và kéo-thả trước đây nạp đè lên tab đang xem → **mất tài liệu cũ**. Nay mở tab mới, chỉ dùng lại tab hiện tại khi nó còn trống. Chọn nhiều file = mỗi file một tab. `dialog:pick-pdfs` chỉ trả **đường dẫn** (không đọc bytes) để main đọc thẳng vào renderer đích, tránh đọc đôi file lớn.
> - **Phím tắt đúng chuẩn**: **Ctrl+W đóng TAB** (trước dùng `role:"close"` của Electron → đóng **cả cửa sổ**, kéo theo mọi tab), Ctrl+Shift+W đóng cửa sổ, **Ctrl+T** tab mới, **Ctrl+Tab/Ctrl+Shift+Tab** xoay vòng, **Ctrl+1–8** nhảy tab, **Ctrl+9** tab cuối. Menu Tập tin thêm "Tab mới"/"Đóng tab".
> - **Trần dung lượng lịch sử undo** ([`app.js`](desktop/renderer/app.js)): `HISTORY_LIMIT=30` chỉ chặn **số bước**, mỗi bước là bản sao đầy đủ → 30 × 128MB ≈ **3,8GB một tab** (đo thật: 4 tab file 128MB = **2.383MB** RAM, mỗi tab một tiến trình riêng, tab nền không nhả). Thêm `HISTORY_BYTES_BUDGET=512MB` + `trimHistoryToBudget()`, luôn giữ ≥1 bước. File <~17MB **không đổi gì**.
> - **Gọn thanh công cụ**: vào Chú thích/Sửa nội dung thì **ẩn hàng công cụ 2** (lúc đó nó đã bị vô hiệu hoá sẵn) — thanh ngữ cảnh **thay thế** thay vì chồng lên; nút **Ghi chú chuyển lên hàng 1** (bắt buộc: nút này cố ý vẫn dùng được khi đang chú thích). Tách **"Xuất ▾"** (Office + 3 mục ảnh) khỏi "Công cụ ▾"; **"Ký số" lên cấp 1** (trước chôn 2 lớp), `mi-sign`→`btn-sign`. ⚠️ `btn-export`/`btn-sign` đã thêm vào `GATED_BTNS` — trước chúng được che bởi `btn-tools` đã gated.
> - **Sửa ô tìm kiếm mất nền + viền**: `.find-box` dùng `var(--panel)`/`var(--border)` mà hai biến này **chưa từng được định nghĩa** → đổi sang `--bg-2`/`--line`.
> - **Tài liệu tham chiếu MỚI**: [`docs/REGRESSION-GUARD.md`](docs/REGRESSION-GUARD.md) (14 bất biến BI-1…BI-14 + ma trận "đụng gì → test gì" + checkpoint phát hành — **đọc trước khi sửa renderer**), [`docs/PERF-MEMORY.md`](docs/PERF-MEMORY.md) (đo RAM đa tab + P1–P5), [`docs/UX-REVIEW.md`](docs/UX-REVIEW.md) (8 phát hiện UX).
> - **Verify**: Python 8/8 · **`npm run test:tabs` 21/21** (lưới tự động MỚI cho logic sắp xếp tab + định tuyến phím, [`desktop/test/tabs-logic.test.js`](desktop/test/tabs-logic.test.js)) · `node --check` 16/16 · boot Electron sạch · **user đã test GUI**: tab, guard đóng, Ctrl+W, ẩn hàng công cụ, Xuất/Ký số, đổi VI-EN — tất cả OK. **Chưa test tay**: thao tác kéo sắp xếp tab (mới thêm sau đợt test).
> - **Chưa làm**: kéo **tách** tab thành cửa sổ riêng (Lớp 2b, rủi ro cao) · P2–P5 trong PERF-MEMORY (tab nền nhả bitmap, autosave co giãn, chặn mềm số tab, canvas màn So sánh).

> v0.2.40 — **Sửa lỗi "Sửa nội dung" trên PDF lớn làm trắng trang + truyền binary** (renderer + sidecar; **binary rebuild** vì đổi `api.py`):
> - **Lỗi trắng trang sau khi sửa text (PDF ~100MB+)** ([`app.js`](desktop/renderer/app.js), [`text-edit.js`](desktop/renderer/text-edit.js), [`compare.js`](desktop/renderer/compare.js)): nguyên nhân gốc là `Uint8Array.from(atob(data_b64), c=>c.charCodeAt(0))` — đường iterator+callback sinh ~1 object tạm/byte → **nổ heap V8** khi giải mã PDF lớn trả về; render trang vừa sửa thất bại rồi bị `catch` nuốt im lặng, và canvas đã bị xoá trắng trước khi vẽ → trang trắng, không báo lỗi. Đã chứng minh crash trên chính file 134MB của người dùng. **Fix:** helper chung `b64ToU8()` (vòng lặp chỉ số) thay **14** chỗ decode → hết crash (peak ~1.3GB < trần ~4GB); **gia cố `renderPageCanvas`** render ra canvas offscreen rồi mới đắp lên khi thành công (lỗi thì giữ ảnh cũ + log, không còn trắng trang im lặng). Lỗi này từng tiềm ẩn ở MỌI thao tác toàn-tài-liệu (đóng dấu/nén/đánh số/dịch…) vì dùng chung pattern decode đó.
> - **Truyền binary cho `/edit-text`** ([`api.py`](api.py), [`text-edit.js`](desktop/renderer/text-edit.js)): thêm `?raw=1` → sidecar trả thẳng bytes `application/pdf` (metadata ở header) thay vì base64 JSON; renderer đọc bằng `arrayBuffer()` → bỏ hẳn tầng base64 nặng nhất ở chiều nhận. `raw` mặc định False nên các caller/test khác **không đổi**. ⚠️ Cần rebuild sidecar để có `?raw=1` (frontend mới coi JSON là lỗi). Verify: round-trip test 4/4, nhánh raw=True trả PDF hợp lệ chứa chữ đã sửa.
> - **Kế hoạch Tab** ([`docs/TABS-DESIGN.md`](docs/TABS-DESIGN.md) MỚI, chưa code): thiết kế mở nhiều tài liệu bằng tab (`BaseWindow`+`WebContentsView`, mỗi tab 1 renderer `index.html` nguyên vẹn) — GĐ1 ~2–3 ngày, cần test GUI trước khi phát hành.
> - **Verify**: test Python 8/8 · `node --check` renderer OK · mô phỏng đúng chuỗi cấp phát `apply()` cho file 134MB → hết crash. **CHƯA smoke-test GUI** (user chấp nhận phát hành bản vá; tab để nhánh test riêng).
> - **Đã biết (chưa sửa, có task riêng):** lịch sử undo giữ tối đa 30 bản sao toàn tài liệu (`HISTORY_LIMIT`) → file lớn có thể tới ~4GB, nguy cơ OOM sau nhiều lần sửa.

> v0.2.39 — **Định dạng hộp văn bản + In khổ lớn + sửa 3 lỗi + xuất Office** (renderer + sidecar; **binary rebuild** vì đổi `api.py` và thêm `python-docx`):
> - **Định dạng hộp văn bản** ([`editor.js`](desktop/renderer/editor.js), [`index.html`](desktop/renderer/index.html), [`app.css`](desktop/renderer/app.css)): bảng **Định dạng** bên phải khi chọn/tạo hộp văn bản — căn lề trái/giữa/phải/**đều**, thụt lề −/＋, **bullet/đánh số**, giãn dòng/đoạn/ký tự/từ, **co giãn ngang**, độ mờ, gạch ngang, và **Sắp xếp theo trang** (căn giữa ngang/dọc/cả hai + sát mép). Một "engine dàn chữ" dùng chung cho đo/xem-trước/ghi-PNG nên WYSIWYG khớp; mọi field lưu vào `/NabuData` (file cũ tự nhận mặc định an toàn). Verify: layout 20/20 + round-trip 21/21 (Node).
> - **#3 In khổ A0/A1/A2** ([`index.html`](desktop/renderer/index.html), [`main.js`](desktop/src/main.js), [`app.js`](desktop/renderer/app.js)): thêm A0/A1/A2 (Electron 33 hỗ trợ sẵn) + **cap megapixel thích ứng** cho `buildPrintPages` (A5–A2 giữ 150 DPI; A1≈124, A0≈88 DPI) tránh OOM khi in bản vẽ khổ lớn nhiều trang; báo tiến trình theo trang.
> - **#4a Ký số hết "Not Responding"** ([`signing.js`](desktop/src/signing.js), [`signing-worker.js`](desktop/src/signing-worker.js) MỚI, [`main.js`](desktop/src/main.js), [`sign.js`](desktop/renderer/sign.js)): chuyển pdf-lib/@signpdf sang **utilityProcess** riêng + ghi file async → main thread không treo khi ký+lưu. Logic ký giữ nguyên byte-for-byte. **Đã test token thật** (chữ ký hợp lệ, đúng thumbprint, integrity OK).
> - **#4b Hộp văn bản chú thích hết "đơ" sau Hủy bỏ** ([`editor.js`](desktop/renderer/editor.js), [`text-edit.js`](desktop/renderer/text-edit.js), [`app.js`](desktop/renderer/app.js)): thay `window.confirm` (chặn renderer + blur mất con trỏ) bằng modal in-DOM `uiConfirm`.
> - **#1 Dịch EN→VI hết ô vuông □** ([`api.py`](api.py)): `/translate-pdf` thêm guard phủ font Unicode (mirror `/edit-text`) — font nguồn không đủ tiếng Việt thì fallback. Regression test thêm.
> - **#2 Xuất PDF → Office** ([`src/output/pdf_office.py`](src/output/pdf_office.py) MỚI, [`api.py`](api.py), `python-docx`): endpoint `/pdf-to-office` + menu "Xuất ra Office" → **xlsx/docx/csv** (thông minh theo định dạng: bảng có cấu trúc + văn bản). Test 6/6.

> v0.2.38 — **Ký số PKI bằng USB token (BẬT)** — kích hoạt F3 đã ship dormant ở v0.2.37:
> - Máy build đã cài **.NET 8 SDK** (8.0.423). [`build-helper.js`](desktop/scripts/build-helper.js) tự chọn `dotnet` **x64** (bản x86 ở `Program Files (x86)` che PATH → `--list-sdks` rỗng); [`NabuSign.csproj`](desktop/signing-helper/NabuSign.csproj) thêm `PackageReference System.Security.Cryptography.Pkcs 8.0.1` (sửa CS1069).
> - Helper build OK → `dist-helper/nabu-sign.exe` (~33.6MB self-contained). `list-certs` chạy thật đọc đúng cert từ Windows store (JSON UTF-8, exit 0).
> - Bật lại: bỏ `hidden` menu `mi-sign`; thêm lại extraResources `dist-helper→signing-helper` + helper freshness-check.
> - Landing (/site): thêm card "Ký số bằng USB token".
> - **CHƯA test ký với token thật** (máy build không có token) — user chấp nhận phát hành, test sau. Đường ký/PIN/TSA chỉ verify được với token.

> v0.2.37 — **Mũi tên linh hoạt hơn + Tự lưu/khôi phục khi sự cố** (renderer + main; sidecar KHÔNG đổi):
> - **F1 — Mũi tên** ([`editor.js`](desktop/renderer/editor.js), [`index.html`](desktop/renderer/index.html)): nhãn chữ chọn đặt ở **đầu (mũi nhọn) hoặc cuối (gốc)** (`a.labelEnd`, mặc định `head` → mũi tên cũ không đổi; helper `arrowLabelPos` dùng chung render/bake/ô nhập). Mũi tên vào **`MANAGED_KINDS`** → **sửa & di chuyển lại được sau khi Áp dụng** y như hộp văn bản (round-trip `/Stamp`+`/AP` raster qua `renderArrowPng` + `/NabuData`). Trang xoay → fallback flatten. Verify Node: geometry/màu/nhãn VN/labelEnd 11/11.
> - **F2 — Tự lưu & khôi phục** ([`app.js`](desktop/renderer/app.js), [`preload.js`](desktop/src/preload.js), [`main.js`](desktop/src/main.js)): cờ dirty ở nút thắt `pushUndo`, chỉ báo `●` trên tiêu đề; **autosave nền** (interval 120s + debounce 15s) snapshot `state.bytes` vào `userData/recovery/<docId>`; mở lại sau crash → **mời khôi phục** bản mới nhất (guard chống double-prompt đa cửa sổ); GC bản >14 ngày. Đóng cửa sổ khi còn thay đổi → hộp thoại native **Lưu / Không lưu / Huỷ** (guard skip khi `appQuitting` để menu Thoát không treo).
> - **F3 — Ký số PKI (token USB): mã đã có nhưng ẨN ở bản này.** Helper .NET 8 ([`signing-helper/`](desktop/signing-helper)) + [`src/signing.js`](desktop/src/signing.js) + [`renderer/sign.js`](desktop/renderer/sign.js) code xong nhưng menu "Ký số" để `hidden`, helper CHƯA build (máy build thiếu .NET 8 SDK) và chưa test token. Build-integration (extraResources + helper freshness-check) tạm gỡ; bật lại khi có SDK + test token thật. Xem [memory] digital-signature-pki.
> - **Verify**: test Python 7/7 · node --check renderer OK · pipeline @signpdf+pdf-lib 12/12 (data). **CHƯA smoke-test GUI F1/F2** (user chấp nhận phát hành, verify mức dữ liệu + test tự động xanh).

> v0.2.36 — **Tổng rà UX/UI toolbar + sửa lỗi sửa/di chuyển chú thích** (chủ yếu renderer; **binary rebuild** vì gói lại các refactor `api.py`/`src/pdf/*` tích luỹ từ trước — bản thân sidecar không đổi hành vi):
> - **Sửa được text/comment sau khi tạo** ([`editor.js`](desktop/renderer/editor.js)): bấm đúp hộp văn bản/ghi chú/nhãn mũi tên để mở lại editor giờ chạy từ **mousedown thứ 2 (`e.detail>=2`)** thay vì sự kiện `dblclick` — `select()` re-render layer giữa 2 click làm trình duyệt retarget dblclick về layer nên editor không bao giờ mở; click vào textarea đang mở cũng bị `onDown` huỷ. Đăng ký `ed._taCommit` để click ra ngoài **commit** (không mất chữ vì innerHTML-wipe không bắn blur). Tool text/note bấm vào annot cùng loại → sửa/mở thread thay vì tạo đè.
> - **Push undo lười cho move/resize** ([`editor.js`](desktop/renderer/editor.js)): trước đây click-chọn thuần (không kéo) cũng `pushEdUndo()` ⇒ `_dirty=true` ⇒ thoát là bake lại dù không đổi gì. Nay chỉ push ở lần dịch chuyển thật đầu tiên (`drag.pushed`); guard `cancelDrag` để Esc không pop nhầm snapshot thao tác trước.
> - **Toolbar gọn lại** (index.html/app.css/app.js): gom hàng công cụ 2 thành **Trang ▾** (ghép/chèn/tách/xoay/xoá/đánh số) + **Công cụ ▾** (OCR văn bản/dịch/nén/so sánh/copy ảnh/ảnh↔pdf/khoá) → chrome 1366px **221px→102px**, hết wrap. Top-level chỉ còn 3 quy trình: **Chú thích · Sửa nội dung · Bóc tách** (đổi tên từ Chỉnh sửa/Sửa chữ/Searchable). Cơ chế dropdown tổng quát `wireDropdown`/`closeAllMenus`.
> - **Thêm điều hướng trang** `‹ [N]/tổng ›` cạnh zoom (PageUp/PageDown), **panel Ghi chú** (danh sách comment toàn tài liệu, bấm nhảy tới), **status bar** (trang · kích thước mm · zoom), **sidebar collapse F4**, **phím tắt công cụ** (V/T/H/D/R/O/C/F/A/N/I/X/M), find box thu gọn responsive, nút **Hủy bỏ** tách khỏi **Xong** + màu cảnh báo, hint "Bấm đúp để sửa".
> - **Verify**: harness renderer (dựng ngoài Electron) — dblclick mở editor + không mất chữ, push lười (proxy nút undo), toolbar 1 dòng @1366, dropdown, page-nav, panel Comments (thêm/xoá/badge/jump), sidebar collapse, status bar (A4=210×297mm), phím tắt + guard. **CHƯA test tay trong app thật**: page-nav scroll-tracking & panel Comments đọc annotation baked ở chế độ xem (harness không render pdf.js — tái dùng hàm đã chạy tốt).

> v0.2.35 — **Hộp văn bản & comment sửa lại được sau khi Áp dụng + chỉnh cỡ hình mây** (chỉ renderer: [`editor.js`](desktop/renderer/editor.js), [`app.js`](desktop/renderer/app.js), [`index.html`](desktop/renderer/index.html); sidecar KHÔNG đổi — **không rebuild binary**):
> - **Round-trip text/comment (Option B)** ([`editor.js`](desktop/renderer/editor.js)): trước đây Áp dụng làm phẳng hộp văn bản thành PNG trong content-stream + xoá `ed.annots` ⇒ không sửa/di chuyển lại được; comment nướng ra PDF Text-annot nhưng mở lại không comment tiếp được. Nay text/note là **"managed annotation"**: bake thành annotation PDF **thật** mang key riêng `/NabuData` (JSON model sửa được). Text → `/Stamp` với **ảnh appearance** (`/AP /N` = chính PNG Vietnamese-safe cũ, không nhúng font) → Foxit/Acrobat **thấy được**; note → `/Text` (giữ `/Contents` cho viewer khác) + `/NabuData`. Vào Chỉnh sửa: `importManaged()` dựng lại chúng thành overlay sửa được; `bakePending` strip-rồi-add lại (thay thế, **không tích luỹ**); `stripManagedAnnots` + cờ `_dirty`/`_managedPages` giữ vòng đời sạch. Mở lại file (kể cả máy khác / Nabu khác) vẫn kéo/gõ lại/comment tiếp được.
> - **Ẩn annotation khi đang sửa** ([`app.js`](desktop/renderer/app.js) `renderPageCanvas`): trong lúc Chỉnh sửa render với `annotationMode: DISABLE` để bản nướng không vẽ đôi với overlay sống (thoát ra hiện lại); `addNoteMarkers` bỏ qua khi đang sửa và **tô màu marker theo `/C`** (note không còn nướng ô màu vào content nên marker tự mang màu). Thêm `window.repaintRenderedPages()` để repaint tại chỗ khi vào/ra chế độ sửa.
> - **Đánh đổi đã biết**: khi đang Chỉnh sửa thì **mọi** annotation tạm ẩn (kể cả của app khác) — thoát ra hiện lại. **Text trên trang xoay** (`/Rotate≠0`) vẫn làm phẳng như cũ (chưa sửa lại được — phần hiếm, `addManagedAnnot` trả false → fallback flatten). Mỗi lần Áp dụng ghi lại ảnh appearance của text.
> - **Chỉnh cỡ hình mây** ([`editor.js`](desktop/renderer/editor.js), [`index.html`](desktop/renderer/index.html)): `CLOUD_BUMP` (đường kính vỏ sò) từng hardcode 16 → user chê to. Nay mỗi mây mang `bump` riêng (`bumpOf(a)` luồn qua mọi điểm render/bake của `cloud` + `cloudpen`), thanh trượt **"Cỡ mây" (6–28)** trên thanh Chỉnh sửa, mặc định mới **12** (đặc hơn); chọn 1 mây để chỉnh riêng.
> - **pnpm ghim** ([`desktop/package.json`](desktop/package.json)): thêm `"packageManager": "pnpm@10.30.2"` — `node_modules`/store dựng bằng pnpm 10, chưa ghim nên corepack kéo pnpm 11 → đòi **xoá & tải lại toàn bộ node_modules** (kể cả Electron 188MB). Ghim đúng bản đã dựng để không xoá nhầm.
> - **Verify**: **app thật + hợp đồng thật** (`QD-997`): tạo hộp văn bản + comment → Áp dụng → mở file lưu bằng pdf-lib thấy `/Stamp`+`/AP` và `/Text`, cả hai có `/NabuData`; mở lại → text hiện (pdf.js vẽ Stamp AP), vào Chỉnh sửa → cả hai quay lại **sửa được, không nhân đôi**, bấm vào text có khung chọn. Cộng: probe pdf-lib (dựng/đọc/xoá annotation-ảnh + key Việt) + test round-trip Node (thay-thế-không-tích-luỹ qua sửa/xoá) + `node --check` + cổng freshness sidecar (renderer-only nên **không** làm lệch marker). **CHƯA test máy sạch.**

> v0.2.34 — **Sửa chữ từ vòng 2 trở đi không còn ra ô vuông (□)** (chỉ sidecar `api.py` — phải rebuild binary; renderer KHÔNG đổi):
> - **Triệu chứng**: sửa 1 dòng tiếng Việt (giữ font) → Áp dụng → sửa tiếp **bất cứ dòng nào** (kể cả dòng chưa từng đụng tới) → **toàn bộ** ký tự thành □. Để dòng đó cho vòng 1 thì lại đúng ⇒ lỗi do **trạng thái file sau khi Áp dụng**, không phải do dòng/font.
> - **Gốc — chuỗi 3 mắt xích, không mắt nào raise** ([`api.py`](api.py) `_fresh_fontname`): (1) `page.insert_font(fontname=X, fontfile=F)` khớp theo **tên resource** — trang đã có `/X` thì PyMuPDF trả font cũ và **bỏ qua `F`**, im lặng (đọc source PyMuPDF xác nhận). (2) `/edit-text` kết thúc bằng `subset_fonts()`, nên **chính vòng tạo ra** `/vnedit`,`/loc0` cũng đã cắt font đó xuống còn glyph của riêng vòng đó. (3) Font là **Identity-H** (đánh địa chỉ bằng glyph id) → subset **vứt luôn bảng cmap unicode**: font đã subset trả `has_glyph()==0` cho **cả ký tự chính nó đang chứa**. Vòng sau xin lại đúng tên → nhận subset cũ → **mọi** tra cứu unicode→glyph = glyph 0 = notdef = □. Mắt xích (3) giải thích vì sao **mọi** ký tự vỡ chứ không chỉ ký tự mới, và vì sao **dòng chưa đụng tới** cũng vỡ.
> - **KHÔNG phải regression của v0.2.32**: chạy **cùng một kịch bản** trên `api.py` trước/sau v0.2.32 → vỡ **y hệt nhau, cùng một vòng**. `subset_fonts()` + cách đặt tên `vnedit`/`loc%d` có từ **v0.1.5 / v0.2.23**. v0.2.32 chỉ **làm lộ** ra: trước đó `_vietnamese_font()` không tìm thấy DejaVu trong app đóng gói nên **vòng 1 đã ra □** rồi → không ai đi tiếp tới vòng 2 để thấy bug cũ.
> - **Fix**: `_fresh_fontname(page, base)` — luôn nhúng dưới tên trang **chưa dùng** (`vnedit`→`vnedit1`→…). Áp cho `/edit-text` (`vnedit`/`loc`) **và** `/translate-pdf` (`trvn`/`trloc`, cùng lỗi: dịch lại file đã dịch tới lần 3 → 27 notdef). Bỏ `local_seq` (reset về 0 mỗi request — chính nó làm vòng 2 xin lại `/loc0`). **Tái dùng font cũ là bất khả** (cmap đã mất) ⇒ tên mới là cách duy nhất đúng.
> - **Verify file thật** (`QD-997-mau-hop-dong.pdf`, giữ font, 4 vòng, trang 3): trước = vòng 2/3/4 ra **44/88/132** notdef; sau = **0** cả 4 vòng, kể cả vòng in đậm (giữ đúng `Times New Roman,Bold`). Vỡ ngay **vòng 2** (fixture tổng hợp thì vòng 3) vì `Times New Roman` **resolve được ở mọi vòng** → luôn xin lại `/loc0` ⇒ với tài liệu Word/hợp đồng bình thường thủ phạm thực tế là nhánh **`/loc0`**, `/vnedit` chỉ là đường vòng. `/translate-pdf`: lần dịch 3 từ 27 notdef → **0**.
> - **Test**: thêm [`test_edit_text_rounds.py`](test_edit_text_rounds.py) (4 test: vòng 2 sạch, nhiều vòng sạch, bất biến "không tái dùng tên resource", unit `_fresh_fontname`) + `test_retranslating_an_output_does_not_draw_boxes` trong [`test_translate_layout.py`](test_translate_layout.py). **Kiểm ngược từng cái**: mọi test hành vi đều **FAIL trên code chưa vá**.
> - **Đánh đổi đã biết**: mỗi lần Áp dụng thêm 1 font subset mới → file phình **~34 KB/vòng** trên file thật (470 KB → 306 KB sau vòng 1 do subset ép nhỏ → **409 KB sau 4 vòng**, vẫn nhẹ hơn bản gốc). Không xoá được font cũ vì **chữ của vòng trước còn tham chiếu** nó. **QUYẾT ĐỊNH (2026-07-19): wontfix** cho tới khi có bằng chứng file phình gây phiền thật — lợi vài chục KB không bõ: (1) muốn "subset chỉ khi xuất" thì **Lưu phải đi qua sidecar** (hiện thuần renderer, luôn chạy được kể cả engine chưa nạp — mất độ bền đường lưu); (2) làm nửa vời (chỉ bỏ subset per-round) còn tệ hơn — mỗi vòng nhúng nguyên font đầy đủ ~750KB–1MB; (3) `_fresh_fontname` vẫn phải giữ vĩnh viễn (file đã subset mở lại sửa tiếp) nên code không gọn đi. **Người dùng cần gọn file → dùng Nén** (`/compress` đã chạy `subset_fonts()` + `garbage=4`, gom hết subset tích luỹ; nén xong sửa tiếp vẫn an toàn). Nếu sau này vẫn làm: giữ `_fresh_fontname` làm lưới, nâng thành "tái dùng tên cũ nếu cmap còn phủ được text mới", subset best-effort trong `saveDoc` (sidecar hỏng → lưu bản chưa subset, không chặn lưu), `state.bytes` trong RAM giữ bản chưa subset; test ma trận sửa→lưu→mở lại→sửa.

> v0.2.33 — **Chọn vùng để khoanh mây khi xuất bản vẽ B + dịch PDF giữ đúng cột trong bảng** (renderer + sidecar CÓ đổi `api.py` — phải rebuild binary):
> - **Tick chọn vùng khoanh mây** ([`drawing.py`](src/compare/drawing.py), [`compare.js`](desktop/renderer/compare.js), [`app.css`](desktop/renderer/app.css)): trước đây xuất bản B là khoanh mây **mọi** khác biệt, không chọn được. Gốc vấn đề là **không có liên kết change ↔ box**: `changes[]` và `b_boxes{}` là 2 danh sách rời. Thêm `a_box`/`b_box` = `[page, i]` trỏ vào đúng ô của nó (`None` khi trang chỉ có ở 1 bên). Renderer: checkbox mỗi dòng + "Chọn tất" (**mặc định tick hết**), vùng bỏ tick **mờ + nét đứt trên cả A và B**, nút xuất hiện `(n/tổng)` và **khoá khi n=0**. Trang lazy-render vẫn đọc đúng trạng thái tick (`drawBoxes` gắn `data-p`/`data-bi`).
> - **An toàn tương thích**: chế độ **văn bản** và **sidecar cũ** (report không có `b_box`) → `canSelect()`=false → picker ẩn, xuất khoanh **toàn bộ** y như trước. `drawing.py` chỉ **thêm key**, không đổi logic diff/align.
> - **Dịch PDF: bảng không còn xô chữ** ([`api.py`](api.py) `/translate-pdf`): MuPDF gom **cả hàng bảng vào 1 block** → dịch cả hàng thành 1 đoạn, các cột **sụp về sát lề trái** + chữ co lại. Thêm `find_tables()` → tách **1 block/ô**, mỗi ô typeset vào **đúng ô của nó**, **đọc lại căn lề** từ vị trí chữ gốc (cột số = phải, tiêu đề = giữa) và **mọc vào chỗ trống** thay vì co chữ. Ô **gộp full-width** (hàng tổng cộng hoá đơn) tách tiếp theo **khoảng trống cỡ tab** (`_split_runs`, gap > 2×cỡ chữ) — gom lại thì số tiền bị kéo ra giữa trang. Phải nhóm theo **baseline** (`_visual_lines`) chứ không theo `lines` của MuPDF (mỗi nhãn/giá trị là 1 "line" riêng).
> - **`_fit_fontsize` dùng metric thật**: `insert_textbox` **vẽ ra KHÔNG GÌ CẢ** và **không raise** khi chữ không vừa (trả số âm) → ước lượng sai = **mất chữ im lặng**. Công thức thật: `fs*(nlines*(ascender-descender) - descender)`; thêm ceil cho từ dài quá 1 dòng + vòng lặp hạ cỡ khi insert bị từ chối.
> - **Redaction khi dịch không còn "vá trắng"**: bỏ `fill=(1,1,1)` + `images=PDF_REDACT_IMAGE_NONE, graphics=PDF_REDACT_LINE_ART_NONE` — trước đây dịch ô có **nền màu** để lại **mảng trắng**, và **gạch chân/ảnh nền** dưới chữ bị xoá. Dịch là thay **chữ**, không thay thứ chữ nằm trên. Có nhánh fallback cho PyMuPDF cũ (<1.25, chưa có tham số `graphics`). **KHÔNG đụng** redact an toàn (editor.js rasterise) và `/edit-text` (fill do người dùng chọn — cố ý).
> - **Test**: thêm [`test_translate_layout.py`](test_translate_layout.py) (8 test: giữ cột/căn lề, tách ô gộp, ô toàn số không bị đụng, nền màu không thủng, gạch chân còn, chữ dài co chứ không mất, trang thường không đổi, fuzz `_fit_fontsize`). **Mutation-test**: bẻ 7 hành vi trong `api.py` → 6 bị test bắt (1 sống sót = vòng lặp retry, chỉ là lưới an toàn). `/deploy` nay chạy **cả 3** file test (trước chỉ `test_export.py` → compare & translate không có lưới).
> - **Còn nợ**: ô **quá nhỏ** để chứa bản dịch ở cỡ tối thiểu 5pt → bị redact rồi **bỏ trống** (mất chữ). Cần ~10× giãn nở trong ô tí hon mới chạm; đã ghi trong docstring, **chưa sửa**. Fix đúng: tính fit **trước** khi redact, không vừa thì giữ nguyên chữ gốc.

> v0.2.32 — **Sửa chữ tiếng Việt bản vẽ CAD/Revit: chữ lỗi font (OCR lấy lại) + ô nhận diện đúng vị trí trên trang xoay + công cụ Đo & ghi kích thước (dim)** (renderer + sidecar CÓ đổi `api.py` — phải rebuild binary):
> - **Ô sửa chữ sai vị trí / tự xoay dọc trên bản vẽ xoay** ([`api.py`](api.py) `/text-spans`, [`text-edit.js`](desktop/renderer/text-edit.js)): trang CAD `/Rotate 90/270` — `get_text` trả bbox hệ CHƯA xoay còn viewport ĐÃ xoay → ô lệch. Thêm `bbox_view = bbox × page.rotation_matrix` cho overlay (trang không xoay → identity, không đổi gì); lọc span rác (w/h<0.5). Redraw vốn đã dùng bbox/origin chưa xoay nên đúng sẵn. Verify: file thật xoay 270° — 375/375 span vào đúng vùng.
> - **Chữ Việt lỗi font → OCR lấy lại** ([`api.py`](api.py) `/ocr-span` + dò `suspect`, [`text-edit.js`](desktop/renderer/text-edit.js)): PDF CAD/Revit hay dùng font `get_text` giải mã sai (Arial-BoldMT ToUnicode hỏng → mojibake Cyrillic; font `.Vn` TCVN3 cổ). Đổi font vô ích vì chuỗi đã sai. Ô chữ lỗi tô **cam nét đứt**, bấm vào **tự OCR** vùng đó (rotation-aware) điền chữ đúng; nút **"OCR ô này"** thủ công cho ô rớt dấu. Dò `suspect` bảo thủ (chỉ mojibake / `.Vn` non-ASCII — KHÔNG đụng mã ASCII đúng). Fast-path transcode TCVN3→Unicode (có validation gate). Verify file thật: `&+,7,ӂ7...`→`CHI TIẾT SƠN ĐỖ XE PCCC...`; 116 span tốt→0 gắn cờ sai.
> - **Guard font khi gõ chữ mới** ([`api.py`](api.py) `/edit-text`): `insert_text(helv)` im lặng vẽ ô vuông cho chữ có dấu — thêm `_font_covers()` + ép DejaVu, không bao giờ helv cho Unicode; `_vietnamese_font()` tìm thêm `sys._MEIPASS`/exe-dir (frozen app trước mất DejaVu).
> - **Công cụ Đo & ghi kích thước (dim)** ([`editor.js`](desktop/renderer/editor.js), [`index.html`](desktop/renderer/index.html), [`app.css`](desktop/renderer/app.css)): công cụ `measure` (icon thước) — kéo 1 đoạn ĐÃ BIẾT rồi nhập số thật → hiệu chuẩn tỷ lệ; các đoạn khác kéo ra **tự ghi kích thước theo tỷ lệ**. Annot `kind:"dim"` (đường + tick 2 đầu + nhãn), bake pdf-lib. Nút "Hiệu chuẩn lại". (Dò dim trống tự động = phase sau, cần CV.)
> - **An toàn**: chỉ thêm nhánh/endpoint mới, không đụng logic cũ; trang không xoay & font tốt không đổi hành vi (verify 0 regression). `node --check` toàn bộ JS + AST/import `api.py` OK; test E2E `/text-spans`+`/ocr-span`+`/edit-text` trên file thật. **CHƯA GUI-test thao tác tay trong app thật** (OCR-on-click, công cụ dim).

> v0.2.31 — **Hotfix: chồng lớp (overlay) — chế độ Tô màu khác biệt phủ full màn hình** (chỉ renderer `compare.js`; sidecar KHÔNG đổi — không rebuild):
> - **Lỗi**: pdf.js render nền **đục** (trắng/sheet bản vẽ) → mọi pixel có alpha. Code cũ tô màu bằng `globalCompositeOperation="source-in"` + fillRect → source-in tô **mọi pixel có alpha** = cả canvas → nguyên mảng màu che hết. (Non-tint cũng lỗi ngầm: lớp B nền trắng che lớp A.)
> - **Sửa** ([`compare.js`](desktop/renderer/compare.js) `keyOutBackground()`): suy alpha từ độ tối từng pixel — `alpha = 255 − luminance` (nét đậm→đục, nền trắng→trong suốt) cho **cả 2 lớp**; tint mode đổi màu nét (A đỏ / B xanh). Giờ 2 bản vẽ chồng lộ nhau: đỏ=chỉ A, xanh=chỉ B, đen=trùng. Robust dù pdf.js render nền đục hay trong. `node --check` OK. **CHƯA GUI-test tay.**

> v0.2.30 — **Sửa zoom bị crop + Vừa chiều dọc + phím ↑/↓ nhảy trang + mũi tên kèm nhãn + ghi chú dạng chuỗi bình luận + chồng lớp 2 bản vẽ** (renderer + sidecar CÓ đổi — endpoint overlay mới, phải rebuild binary):
> - **Zoom hết crop** ([`app.css`](desktop/renderer/app.css)): `.viewer` là scroll-container nhưng dùng `align-items:center` → khi trang rộng/cao hơn viewer, phần tràn trái/trên không kéo tới được (như bị cắt). Đổi `align-items: safe center` (căn giữa khi vừa, về đầu khi tràn).
> - **Vừa chiều dọc** ([`app.js`](desktop/renderer/app.js), [`index.html`](desktop/renderer/index.html)): `fitHeight()` (soi gương `fitWidth`, theo `clientHeight`) + nút `#btn-fit-height` (icon `ic-fit-h`) cạnh Vừa bề ngang. Chủ yếu cho văn bản landscape.
> - **Phím ↑/↓ nhảy trang** ([`app.js`](desktop/renderer/app.js)): `currentPageIndex()` (trang phủ đỉnh viewport) → ↓ trang kế / ↑ trang trước. Guard: không khi đang gõ, có modal, đang So sánh/Chồng lớp, hoặc trong overlay editor. (Kết quả search ↑↓ không đổi.)
> - **Mũi tên kèm nhãn** ([`editor.js`](desktop/renderer/editor.js)): annot arrow thêm `a.label`. Vẽ xong tự mở ô nhập ở đầu mũi tên (bỏ trống/Esc = không nhãn); double-click để sửa. Render SVG `<text>` ngoài mũi tên; bake qua `renderTextPng`→PNG (dấu tiếng Việt nhúng chuẩn) căn giữa điểm sau đầu mũi tên.
> - **Ghi chú dạng chuỗi (note-of-note)** ([`editor.js`](desktop/renderer/editor.js), [`app.css`](desktop/renderer/app.css)): note thêm `replies[]` (chỉ nối thêm, KHÔNG xoá text gốc). `openNoteEditor` thành panel: chuỗi gốc+reply (chỉ đọc) + ô "Thêm bình luận" + "Sửa gốc" + "Đóng". Marker hiện badge số reply. Bake gộp gốc+reply vào 1 PDF Text-annot `Contents` (`noteThreadText()`) — mọi viewer đọc được.
> - **Chồng lớp 2 bản vẽ** ([`src/compare/drawing.py`](src/compare/drawing.py), [`api.py`](api.py), [`compare.js`](desktop/renderer/compare.js)): backend `overlay_drawings()` tái dùng fingerprint page-match + phaseCorrelate `_register` → endpoint `POST /overlay-drawings` trả cặp trang khớp + offset căn (điểm PDF). Mode **"Chồng lớp"** trong dialog So sánh → view `#overlay-view` onion-skin: 2 canvas A/B chồng, slider mờ lớp B, **tô màu khác biệt** (A đỏ / B xanh, ink recolor `source-in` + nền trong suốt + top `mix-blend multiply` → đỏ=chỉ A, xanh=chỉ B, đen=trùng), toggle căn tự động, nudge tay (nút + phím mũi tên), chuyển cặp (PageUp/Dn), zoom/fit.
> - **An toàn**: chỉ thêm nhánh/endpoint mới, không đụng logic cũ; CSP không đổi; `/overlay-drawings` chỉ đọc 2 PDF trả offset (không render ngược). `node --check` toàn bộ JS + AST backend + 5/5 test drawing + `test_export.py` OK; overlay backend smoke-test (ghép cặp + offset đúng). **CHƯA GUI-test thao tác tay trong app thật.**

> v0.2.29 — **Menu chuột phải (copy/paste/select + copy ảnh/vùng, dán ảnh) + căn lại icon toolbar Chỉnh sửa + written-offer AGPL trong app** (chỉ Electron/renderer; mã sidecar KHÔNG đổi — binary rebuild vì bản trước build ở máy khác):
> - **Context menu native** ([`main.js`](desktop/src/main.js)): `attachContextMenu(win)` bám `webContents 'context-menu'` — trong ô nhập liệu: Undo/Redo/Cut/Copy/Paste/Select All (bật/tắt theo `editFlags`, dùng native roles nên chạy dưới sandbox); có vùng bôi đen: Copy + Select All; trên link http(s): Sao chép/Mở liên kết. Song ngữ theo `menuLang`. Non-editable + không bôi đen → KHÔNG popup (nhường menu canvas của renderer).
> - **Menu canvas** ([`capture.js`](desktop/renderer/capture.js), [`app.css`](desktop/renderer/app.css)): right-click trên `.page-wrap` → custom menu **Sao chép ảnh** (bật khi có object ảnh dưới trỏ — `objectRectAt`), **Sao chép vùng…** (vào capture mode kéo khung), **Dán ảnh vào trang** (bật khi clipboard có ảnh). Nhường native khi đang bôi đen text-layer / trỏ trong ô nhập liệu. IPC mới `clipboard:read-image` (Electron `clipboard.readImage().toDataURL()` — **chỉ đọc ảnh, không đọc text**) → `Editor.beginImagePaste` (tái dùng công cụ Ảnh, click để đặt — giống Ctrl+V).
> - **Căn icon toolbar Chỉnh sửa**: nút `.tool` không có class `.icon-only` nên dính `button .ic { margin-right:6px }` → icon lệch trái ~3px trong nút căn giữa. Sửa: `.edit-bar .tool` dùng `inline-flex` center + `.tool .ic { margin:0 }`.
> - **AGPL trong app** ([`index.html`](desktop/renderer/index.html)): bỏ link repo GitHub trong "Giới thiệu", thay bằng written-offer §6b ("mã nguồn tương ứng cung cấp miễn phí theo yêu cầu ≥3 năm — email liên hệ"). Dọn handler `about-source-link` mồ côi trong `app.js`.
> - **An toàn**: 100% client-side, KHÔNG đổi Python, CSP không đổi. `clipboard:read-image` chỉ trả ảnh. `node --check` toàn bộ + `test_export.py` OK. **CHƯA GUI-test thao tác tay** (menu chuột phải/paste trong app thật).

> v0.2.28 — **Đóng dấu ảnh/chữ ký nhiều trang + Vẽ mây tự do (bút/điểm) + Opacity nền** (chỉ renderer; mã sidecar KHÔNG đổi — không rebuild binary):
> - **Đóng dấu ảnh nhiều trang** ([`editor.js`](desktop/renderer/editor.js), [`index.html`](desktop/renderer/index.html)): đặt ảnh/chữ ký trực quan trên 1 trang → chọn → nút **"Áp nhiều trang"** → nhập khoảng trang (`1-3, 5, 8-10`) qua dialog `imgpages-modal` → `parsePageRanges` → clone cùng x/y/w/h sang mỗi trang (trang gốc tự bỏ qua). Thêm `toEmbeddable()`: **BMP/GIF/WebP tự convert PNG** qua canvas (pdf-lib chỉ nhúng PNG/JPEG) — `chooseImage`/`beginImagePaste` dùng chung.
> - **Vẽ mây tự do** — tool `cloudpen` mới (nút ✎ cạnh mây cũ). Giữ kéo = freehand (thả tự khép); bấm điểm = polygon, đóng bằng bấm-điểm-đầu / Enter / bấm-đúp, huỷ bằng Esc/Delete/đổi-tool. Scallop cho polygon bất kỳ: `cloudPathPoly()` resample chu vi ~`CLOUD_BUMP` + `arcApex()` chọn hướng bướu ra ngoài theo centroid (**winding-independent**; node-verify 100% bướu ngoài trên rect/tri/blob cả 2 chiều). Bake `drawSvgPath` như mây chữ nhật.
> - **Opacity nền 0–100%** — slider **"Mờ nền"** (`ed-fill-opacity`). Lưu `a.fillOpacity` trên box/ellipse/cloud/cloudpen. Overlay dùng `rgba`/`fill-opacity`; bake truyền `opacity` cho `drawRectangle`/`drawEllipse`/`drawSvgPath` (chỉ nền — viền vẫn đặc).
> - **An toàn**: 100% client-side, KHÔNG đổi Python, không network/eval. Chỉ thêm nhánh kind mới + mở rộng list — không đụng logic cũ. Poly state dọn sạch khi Delete/đổi-tool/exit/click-trang-khác. `node --check` toàn bộ JS + `test_export.py` OK. Geometry mây node-verified + browser-render valid. **CHƯA GUI-test thao tác tay trong app thật.**

> v0.2.27 — **Nhiều cửa sổ + "Open with Nabu PDF" + Copy/Paste ảnh trong trang** (mã sidecar KHÔNG đổi — không rebuild binary):
> - **Nhiều cửa sổ** ([`main.js`](desktop/src/main.js), [`updater.js`](desktop/src/updater.js)): bỏ singleton `mainWindow` → `Set windows`; `createWindow()`/`primaryWindow()`/`senderWindow(e)`. Mọi cửa sổ **chung 1 sidecar** (chung port+token, broadcast status) — model OCR nạp 1 lần. Menu **"Cửa sổ mới" (Ctrl+N)**. IPC dialog/print target đúng cửa sổ gửi. Updater nhận window-provider fn.
> - **Open with** ([`electron-builder.yml`](desktop/electron-builder.yml), `main.js`, `preload.js`): `fileAssociations: pdf` (NSIS ghi registry, hiện trong "Open with", KHÔNG ép mặc định). Parse argv (launch + `second-instance`) + macOS `open-file` → mở cửa sổ mới load file. Portable .exe không đăng ký association được (chỉ bản cài NSIS).
> - **Copy/Paste ảnh** ([`capture.js`](desktop/renderer/capture.js) mới, `editor.js`, `main.js`): nút **"Copy ảnh"** → chế độ capture (Esc thoát). Object mode: hover ảnh nhúng (detect qua pdf.js `getOperatorList` + tracking CTM) → click copy high-res. Region mode: kéo khung copy vùng. Render region → PNG (offscreen `page.render`, offset tuyến-tính theo scale → xoay trang vẫn đúng). Clipboard qua IPC `clipboard:write-image` (Electron, **chỉ ghi ảnh — không đọc clipboard**). Paste: DOM `paste` event → `Editor.beginImagePaste` đặt ảnh lên trang (tái dùng công cụ Ảnh). 100% client-side, KHÔNG đổi Python.
> - **An toàn**: CSP không đổi (đã có `img-src`/`worker-src blob:`). argv/file guard chỉ đọc `.pdf` tồn tại. `node --check` toàn bộ + `test_export.py` OK. Boot app clean. Toán tọa độ F3 verify khớp fitz chính xác (rotation 0/90/180 + nhiều scale). **CHƯA GUI-test thao tác tay** (copy/paste/multi-window/open-with sau cài).

> v0.2.26 — **Tối ưu RAM viewer: virtualize canvas trang (windowing)** (chỉ renderer `app.js`; mã sidecar KHÔNG đổi — binary rebuild để bắt kịp py stale từ v0.2.23/0.2.25):
> - **Vấn đề**: viewer render trang một lần rồi giữ bitmap **mãi mãi** (observer `unobserve` sau khi vẽ). Cuộn hết PDF 100 trang → ~1.8GB RAM canvas không bao giờ giải phóng (mỗi trang full-res × devicePixelRatio ≈ 18MB).
> - **Cách sửa** ([`app.js`](desktop/renderer/app.js)): 2 `IntersectionObserver` — `pageObserver` (margin 500px) render khi gần viewport (bỏ `unobserve`); `keepObserver` (margin `KEEP_MARGIN_PX`=1500) gọi `freePageCanvas` khi trang trôi xa → hạ `canvas.width/height=0` giải phóng bitmap. Khoảng đệm 500↔1500 là hysteresis chống thrash. Cờ `m.rendering` + `pageFarFromViewport` trong `finally` chống race khi cuộn nhanh. RAM: ~1.8GB → **~hằng số ~90MB**; PDF nhỏ không đổi.
> - **An toàn**: `freePageCanvas` CHỈ hạ bitmap, giữ `canvas.style.*` + mọi layer (annotation/text/search/note) — tất cả overlay đọc `canvas.style` chứ không đọc pixel; `addTextLayer`/`addNoteMarkers`/`drawSearchLayer` đã idempotent (xoá-rồi-vẽ). `rerenderChanged(null)` (watermark toàn trang) sửa để chỉ repaint trang trong window thay vì rasterise cả tài liệu. Search/print/compare/dịch dùng canvas riêng — không ảnh hưởng.
> - `node --check` 3 file + `test_export.py` OK. Boot app + renderer nạp sạch. **Đã test GUI: cuộn/search/annotate/watermark/text-edit OK.**

> v0.2.25 — **Tuỳ chọn in (khổ giấy + 1/2 mặt) + chọn model Gemini trong Cài đặt** (sidecar CÓ đổi — phải rebuild):
> - **Hộp thoại In** (`#print-modal`, [`index.html`](desktop/renderer/index.html)): chọn **máy in**, **khổ giấy** (A4/A5/A3/Letter/Legal), **hướng** (dọc/ngang), **kiểu in** (1 mặt / 2 mặt lật cạnh dài / lật cạnh ngắn), **số bản**, + checkbox mở hộp thoại hệ thống. `printDoc` raster trang → `#print-root` → mở modal; `runPrint` gửi tuỳ chọn qua IPC `print:page` → main `mainWindow.webContents.print({silent, deviceName, pageSize, duplexMode, landscape, copies})`. In **DOM ảnh** (không phải plugin PDFium) nên print có tuỳ chọn hoạt động đúng. `print:printers` (getPrintersAsync) đổ danh sách máy in; preload `getPrinters`/`printPage` ([`preload.js`](desktop/src/preload.js)).
> - **Chọn model Gemini**: [`config.py`](src/utils/config.py) thêm `get/set_gemini_model` (lưu `settings.json`, ưu tiên UI > env > mặc định `gemini-3.1-flash-lite`). [`api.py`](api.py) `/config` GET trả `gemini_model`/`gemini_model_default`/`gemini_model_choices`; POST nhận `gemini_model` → reset agent. `_get_gemini()` dùng `get_gemini_model()` → áp cho cả **Bóc tách và Dịch**. UI: input `#set-gemini-model` (datalist gợi ý + gõ tự do) trong Cài đặt; `saveSettings` cho lưu **model không cần nhập lại key**. i18n VI/EN đầy đủ nhãn mới.
> - `node --check` 4 file + `test_export.py` + config round-trip OK. **Cần test in thật + đổi model.**

> v0.2.24 — **Sửa lỗi In ra giấy trắng** (renderer + main; sidecar KHÔNG đổi):
> - **Lỗi**: v0.2.22 in qua main-process — mở PDF trong `BrowserWindow` ẩn rồi `webContents.print()`. Chromium render PDF bằng **plugin PDFium ở frame con**, print của trang chủ KHÔNG bắt được nội dung → **ra giấy trắng tinh** (dù kết nối máy in OK).
> - **Cách sửa**: in **hoàn toàn ở renderer** ([`app.js`](desktop/renderer/app.js) `printDoc`/`buildPrintPages`): pdf.js raster từng trang → `<canvas>` ở ~150 DPI → `<img>` (data-URL) trong `#print-root`, `@media print` chỉ hiện container này (1 ảnh/tờ, `@page{margin:0}`), rồi `window.print()` → **hộp thoại in hệ điều hành** như cũ (chọn máy in/khoảng trang/số bản). `await img.decode()` trước khi in để ảnh không kịp giải mã → tránh lại ra trắng. `state.bytes.slice()` để pdf.js không neuter buffer gốc. CSP `img-src ... data:` đã cho phép.
> - Gỡ đường in cũ ở main: bỏ IPC `print:pdf` + `os` require ([`main.js`](desktop/src/main.js)) + `printPdf` ([`preload.js`](desktop/src/preload.js)). Nút **In**/menu **Tập tin▸In…**/Ctrl+P giữ nguyên, chỉ đổi ruột. CSS `#print-root`/`@media print` trong [`app.css`](desktop/renderer/app.css).
> - `node --check` 3 file OK + `test_export.py` OK. **Cần test in thật** (in ra "Microsoft Print to PDF" kiểm tra không trắng).

> v0.2.23 — **Dịch PDF (AI) giữ layout + đổi model Gemini mặc định → `gemini-3.1-flash-lite`** (sidecar CÓ đổi — phải rebuild):
> - **Endpoint mới** `POST /translate-pdf` trong [`api.py`](api.py) (Phase 1 = xuất **file mới**, giữ bố cục). Pipeline tái dùng đường redraw của `/edit-text`: `_page_text_blocks` gom block text/trang → `_mask_terms`/`_unmask_terms` che số/ngày/email bằng sentinel private-use (`N`) để Gemini không sửa số → `_translate_blocks` gọi Gemini **1 lần/trang** (JSON, guard theo index, thiếu block thì giữ gốc, không crash trang) → `add_redact_annot` xoá glyph cũ + `insert_textbox` với `_fit_fontsize` (auto-shrink) giữ font/màu span gốc. Bản scan (không lớp text) → trả `is_scan=true`, báo rõ thay vì âm thầm OCR. Font VN an toàn qua DejaVu bundled + font hệ thống theo family (`_resolve_local_font`).
> - **UI**: nút **"Dịch"** (`#btn-translate`, icon `#ic-translate`) cạnh Searchable, gate `engine ready + có doc`. Modal `#tr-modal`: ngôn ngữ nguồn (Auto/…), đích, phạm vi (toàn bộ / các trang đang chọn), toggle giữ số/ngày/email. `openTranslate`/`runTranslate` ([`app.js`](desktop/renderer/app.js)) → gọi sidecar, lưu file mới qua `savePdf`. i18n VI/EN đầy đủ ([`i18n.js`](desktop/renderer/i18n.js)).
> - **Model Gemini mặc định** đổi `gemini-3-flash-preview` → **`gemini-3.1-flash-lite`** ở [`config.py`](src/utils/config.py), [`gemini_agent.py`](src/agents/gemini_agent.py), dropdown [`app.py`](app.py), README. (Ảnh hưởng cả Bóc tách lẫn Dịch.) Web app `web/` là frontend riêng — CHƯA đổi model.
> - Đã test headless (mock Gemini): dịch OK, giữ 123/ngày/email, scan báo đúng, mask round-trip PASS. `test_export.py` + node --check cả 3 file OK. **Chưa test Gemini mạng thật + chưa test GUI** — cần thử 1 PDF text thật sau khi cài.

> v0.2.22 — **In tài liệu + giao diện song ngữ Việt/Anh + gọn thanh công cụ Chỉnh sửa** (renderer + main; mã sidecar KHÔNG đổi, chỉ rebuild lại binary cho khớp api.py v0.2.21):
> - **In (print)** — MỚI: nút **"In"** cạnh "Lưu", mục **Tập tin ▸ In…**, phím tắt **Ctrl+P**. Renderer `printDoc()` ([`app.js`](desktop/renderer/app.js)) bake pending edit rồi gửi bytes qua IPC `print:pdf`. Main ([`main.js`](desktop/src/main.js)) ghi file tạm, mở `BrowserWindow` ẩn (partition riêng → không dính CSP handler, `plugins:true` bật PDF viewer PDFium), gọi `webContents.print({silent:false})` → **hộp thoại in hệ điều hành** (chọn máy in, khoảng trang, số bản, in 2 mặt…). Dọn file tạm + cửa sổ sau khi in; user bấm Hủy = `ok:false reason:"cancel"` (không báo lỗi). Icon `#ic-print`, preload `printPdf`.
> - **Ngôn ngữ giao diện Việt/Anh** — MỚI: [`i18n.js`](desktop/renderer/i18n.js) — bộ dịch **chrome** (nhãn nút/menu/dialog/tooltip), KHÔNG dịch nội dung PDF. Cơ chế registry: quét 1 lần các text-node + thuộc tính `title`/`placeholder` tĩnh khớp từ điển (262 khoá VI→EN); đổi ngôn ngữ = render lại đúng các node đã bắt (không bao giờ đụng nội dung động do JS chèn — badge/breadcrumb/tên file… loại qua `SKIP_IDS`). Menu native đổi theo qua IPC `menu:set-lang` ([`main.js`](desktop/src/main.js) `MENU_STR`). Bộ chọn ở **Cài đặt ▸ Ngôn ngữ**, lưu `localStorage nabu-lang`. Prose dài (Giới thiệu/API-key) tạm giữ tiếng Việt.
> - **Thanh công cụ Chỉnh sửa gọn hơn** ([`editor.js`](desktop/renderer/editor.js)): công cụ **Chọn/di chuyển/đổi cỡ** trước đây bày ra *mọi* ô điều khiển (màu, màu che, font, nét, nền…) — giờ chỉ hiện ô hợp với mục **đang chọn** (theo `KIND_CTLS`), không chọn gì thì ẩn hết. Các công cụ vẽ giữ nguyên (`TOOL_CTLS`).
> - Thuần renderer/main, không đụng logic PDF cũ. Đã `node --check` cả 6 file + `test_export.py` OK. Chờ test GUI (in thật + đổi ngôn ngữ).

> v0.2.21 — **Đánh số trang (page numbers)** (sidecar CÓ đổi — phải rebuild):
> - **Endpoint mới** `POST /add-page-numbers` trong [`api.py`](api.py) (`PageNumberRequest` + helper `_fmt_page_label`, `_hex_rgb01`). Dùng PyMuPDF, font Base-14 **helv** (mọi kiểu số đều ASCII: "Trang", chữ số, `/`, `-` → không nhúng font, tránh bẫy FontPath). 5 kiểu (`n`, `n_of_n`, `page_n`, `page_n_of_n`, `dash_n`), 6 vị trí, bắt đầu từ số tuỳ chọn, **bỏ qua trang bìa**, cỡ chữ + màu.
> - **Xoay trang (/Rotate) đúng tuyệt đối**: đặt điểm ở toạ độ **hiển thị** (`page.rect`) rồi map ngược về hệ chưa xoay bằng `page.derotation_matrix`, `insert_text(..., rotate=page.rotation)` → số luôn ở đúng góc & chữ thẳng đứng trên trang xoay 90/180/270. Đã render pixel xác nhận cả 4 góc.
> - **UI**: mục "Đánh số trang…" trong menu **Chuyển đổi ▸ Trang** ([`index.html`](desktop/renderer/index.html) `#pgnum-modal`). Handler `openPageNumbers`/`runPageNumbers` ([`app.js`](desktop/renderer/app.js)) — **áp dụng tại chỗ + `pushUndo()`** (WYSIWYG, Hoàn tác được rồi mới Lưu), không xuất file mới.
> - Thuần thêm mới, không đụng tính năng cũ. Đã test headless (4 góc xoay + bỏ bìa + x/N + input rác→400) + `test_export.py` + node --check. Chờ test GUI.

> v0.2.20 — **UX: zoom gõ được + Ctrl+wheel + fit-width; undo/redo & Esc trong Chỉnh sửa; nút Xong/Hủy bỏ; confirm thoát Sửa chữ** (renderer-only; sidecar KHÔNG đổi). Đã test GUI OK:
> - **Zoom** ([`app.js`](desktop/renderer/app.js)): `#zoom-label` (readout) → `#zoom-input` gõ tỷ lệ (Enter/blur áp dụng, Esc revert); `zoomTo(next, anchor)` hợp nhất zoom/zoomReset, **neo điểm dưới con trỏ** khi Ctrl+lăn chuột (bước 10%, listener `{passive:false}` trên `#viewer`); nút **Vừa bề ngang** `#btn-fit-width` (`fitWidth()` từ `state.pageMetas[].vp.width/scale`). `updateToolbar` bật/tắt input riêng (sweep `[data-needs-doc] button` không đụng `<input>`).
> - **Undo/redo cấp annotation trong Chỉnh sửa** ([`editor.js`](desktop/renderer/editor.js)): stack `edHist` (snapshot `ed.annots`+watermark, cap 50, coalesce 800ms cho color-picker/spinner qua `pushEdUndo(key)`), push trước MỌI mutation (tạo/kéo/resize/xóa/text/note/ảnh/watermark/style); tạo hình tí hon bị discard → `dropLastEdUndo()`. Ctrl+Z/Y + nút toolbar + menu native **route về `Editor.undo/redo` khi editor mở** (sửa bug cũ: Ctrl+Z lúc đang chỉnh sửa undo cấp document → desync overlay). Thoát trả nút về `updateUndoRedo()`.
> - **Esc ladder** (editor): hủy hình đang kéo (`cancelDrag()` restore orig/xóa annotation đang tạo) → bỏ chọn → về công cụ Chọn (+hủy ảnh pending). KHÔNG auto-thoát mode. Textarea tự xử Esc như cũ.
> - **Nút editor đổi ngữ nghĩa** ([`index.html`](desktop/renderer/index.html)): trước `#ed-apply` và `#ed-exit` **cùng trỏ `exit()`** (trùng nhau, không có đường hủy). Nay: **"Xong"** = bake+thoát (như cũ); **"Hủy bỏ"** = `discardExit()` vứt annotation chưa bake (confirm nếu có). Toggle nút "Chỉnh sửa" = Xong.
> - **Sửa chữ** ([`text-edit.js`](desktop/renderer/text-edit.js)): `confirmExit()` — thoát khi còn N đoạn staged → confirm ghi (OK=apply)/bỏ (Cancel), thay vì vứt im lặng; áp dụng cho cả nút Thoát lẫn toggle `btn-text-edit`.
> - CSS `.zoom-input`, icon `ic-fit`. Đã `node --check` cả 3 file + user test GUI OK.

> v0.2.19 — **Gộp nhiều PDF thành một file (chọn & sắp xếp thứ tự, không cần mở file trước) + cập nhật landing page** (renderer + site only; sidecar KHÔNG đổi):
> - **Gộp nhiều PDF** (mới): nút "Gộp file" cạnh "Mở" (luôn bật — không cần mở doc, không gated) + link "Gộp nhiều PDF…" trong empty-state. Mở modal `#combine-modal`: nút "Thêm file PDF…" (chọn nhiều), danh sách `#combine-list` **sắp xếp được** bằng kéo–thả *hoặc* nút ↑/↓, có nút xoá từng file + đếm trang. `combineList`/`openCombine`/`addCombinePdfs`/`renderCombineList`/`moveCombine`/`wireCombineList`/`runCombine` trong [`app.js`](desktop/renderer/app.js). Gộp thuần **renderer** (pdf-lib `PDFDocument.create()` + `copyPages`/`addPage` theo thứ tự), lưu qua `savePdf` rồi `loadBytes` mở kết quả để xem. Khác "Ghép" cũ (bắt buộc đã mở 1 doc, chèn vào doc đang mở). Bỏ qua file đọc lỗi (có mật khẩu) kèm toast, không giết cả mẻ. CSS `.combine-*` trong [`app.css`](desktop/renderer/app.css). Tên file dùng `textContent` (an toàn với tên lạ).
> - **Landing page cập nhật** ([`site/app.js`](site/app.js)/[`site/index.html`](site/index.html)): thêm thẻ tính năng "Gộp nhiều PDF thành một" + "So sánh PDF & bản vẽ" (đưa v0.2.14/0.2.16 lên site); thẻ Trang bổ sung "tách thành nhiều file"; sửa hero/meta + đếm công cụ 12+→14+.
> - Thuần thêm mới, không đụng tính năng cũ. Đã `node --check` app.js OK. Sidecar KHÔNG đổi (nhưng /deploy vẫn rebuild để guard chống binary stale).

> v0.2.18 — **Khoanh mây (revision cloud) + màu nền cho khoanh vùng** (renderer-only; sidecar KHÔNG đổi logic — chỉ rebuild vì binary cũ 2026-06-26 đã stale so với source 07-01/02/06):
> - **Khoanh mây (revision cloud)** (mới): công cụ vẽ mới trong thanh **Chỉnh sửa**, cạnh Hình chữ nhật/Elip. Viền vòng cung lồi ra ngoài đúng chuẩn kỹ thuật/xây dựng. Hình học ở [`editor.js`](desktop/renderer/editor.js) `cloudPath()` (chuỗi cung `A r r 0 0 1 …`, duyệt biên chiều kim đồng hồ → bump lồi ra), overlay `<svg>` WYSIWYG, bake bằng `page.drawSvgPath` (pdf-lib có parser cung `A`) — khớp pixel với overlay ở rotation 0 (cùng giới hạn ảnh/text trên trang xoay). Icon `ic-cloud`, nút `data-tool="cloud"`.
> - **Màu nền + trong suốt cho khoanh vùng** (mới): trước Hình chữ nhật/Elip chỉ có viền. Nay cả **chữ nhật / elip / khoanh mây** có ô "Nền" + checkbox "Trong suốt" (mặc định trong suốt). Bake: `drawRectangle`/`drawEllipse`/`drawSvgPath` thêm `color`. State `ed.fillOn`/`ed.fillColor`, `effFill()`.
> - **Ảnh → PDF**: xác nhận đã có sẵn (menu Chuyển đổi ▸ Ảnh → PDF, endpoint `/images-to-pdf`, nhận JPG/PNG/BMP/TIFF/WebP qua Pillow) — không đụng.
> - Thuần thêm mới, không đụng tính năng cũ. Đã `node --check` + `test_export.py` + bake thử cloud/box/ellipse fill với pdf-lib vendored + kiểm tra hình học (bump lồi ra cả 4 cạnh). Chờ test GUI như các tính năng editor khác.

> v0.2.17 — **Tách PDF thành nhiều file + So sánh phóng to/vừa màn hình + logo mới** (sidecar CÓ đổi — phải rebuild):
> - **Tách thành nhiều file** (mới): endpoint `POST /split` trong [`api.py`](api.py) (`SplitRequest`, `_parse_ranges`) → trả **ZIP** nhiều PDF qua `insert_pdf` (không sửa file gốc). 2 chế độ: "mỗi N trang 1 file" hoặc "theo khoảng trang" (`1-3,5,8-10`, tự kẹp trong biên, tối đa 1000 file). UI: mục "Tách thành nhiều file…" trong menu **Chuyển đổi** → modal `#split-modal`; `openSplit`/`runSplit` trong [`app.js`](desktop/renderer/app.js). Lấp khoảng trống so với pdf24/smallpdf (trước chỉ "Tách" = trích trang chọn → 1 file).
> - **So sánh: phóng to & vừa màn hình** ([`compare.js`](desktop/renderer/compare.js)): bỏ scale cứng 1.1. Mở lên **tự vừa bề ngang** (`fitScale()` = min bề rộng khung / bề rộng trang rộng nhất, chung cho cả A+B). Nút −/%/+ và "Vừa màn hình" trên thanh; phím +/−/0, Ctrl+lăn chuột; tự vừa lại khi đổi cỡ cửa sổ tới khi người dùng tự zoom. Nhảy tới khác biệt nay `scrollIntoView(center)` đúng **ô thay đổi** (không phải đầu trang) + nhấp nháy xanh + readout "Thay đổi i/N · A tr X · B tr Y".
> - **Menu Chuyển đổi sắp xếp lại** ([`index.html`](desktop/renderer/index.html)): chia nhóm có tiêu đề **Trang / Ảnh / Bảo mật** (`.dd-head`) cho dễ tìm.
> - **Logo/icon mới**: [`desktop/build/make_icon_from_logo.py`](desktop/build/make_icon_from_logo.py) sinh `icon.ico`/`icon.png` từ `logo_nabu.png` (thay bản vẽ tay make_icon.py). Đổi shortcut Windows sau khi cài bản mới.
> - Thuần thêm mới, không đụng tính năng cũ. Đã test `_parse_ranges`/split (page-count, kẹp biên, input rác) + node --check + `test_export.py`.

> v0.2.16 — **So sánh BẢN VẼ (CAD/Revit PDF) bằng diff hình ảnh** (sidecar CÓ đổi — phải rebuild):
> - Chế độ so sánh mới cho bản vẽ kỹ thuật xuất từ AutoCAD/Revit. Diff **raster** kiểu Bluebeam (render 2 trang → so pixel), KHÔNG diff vector-path (mỗi lần export CAD chia/gộp path khác nhau → false positive tràn). Backend mới [`src/compare/drawing.py`](src/compare/drawing.py): (1) **fingerprint** mỗi trang (dHash 16×16 + Jaccard từ trong khung tên) → (2) **ghép trang** bằng Needleman–Wunsch (nhận diện trang chèn thêm/xoá/dồn số; chỉ ghép khi sim > 2×gap) → (3) **diff từng cặp**: render 3000px, `cv2.phaseCorrelate` bù lệch in ấn (**bắt buộc Hanning window** — không có thì viền trang nuốt tín hiệu shift), mặt nạ mực <200 với dung sai giãn 3px chống răng cưa, morphology gom vùng, `connectedComponents` → hộp → phân loại xoá(đỏ)/thêm(xanh)/sửa(vàng). Trang lệch margin thuần diff sạch 0 vùng. Trả CÙNG shape với `/compare` nên renderer dùng lại nguyên.
> - 2 endpoint mới trong [`api.py`](api.py): `POST /compare-drawings` (sensitivity low/normal/high) + `POST /compare-drawings/export` (đóng dấu **đám mây revision** = `add_rect_annot` + `set_border(clouds=2)`, màu theo loại thay đổi; trang xoay xử lý qua `derotation_matrix`; bỏ qua box rác). Mọi lỗi bọc trong try → JSON `success:false`, không bao giờ thoát 500.
> - UI: gộp vào modal So sánh sẵn có ([`index.html`](desktop/renderer/index.html)/[`compare.js`](desktop/renderer/compare.js)) — thêm chế độ "Bản vẽ (CAD/Revit)", ô chọn độ nhạy (ẩn/hiện theo chế độ), nút "Tải B đã đánh dấu" trên thanh kết quả. View side-by-side + highlight + danh sách thay đổi + lazy-load (IntersectionObserver) dùng lại từ compare text. Thuần thêm mới, không đụng tính năng cũ.
> - Kiểm chứng: [`test_compare_drawings.py`](test_compare_drawings.py) 5/5 pass (không có pytest trong venv — runner `__main__`); chạy thật trên mặt bằng tầng KS A1 thật (1 sheet, 2.2s, 63 vùng đúng chỗ, khung tên không flag oan); multipage A=[V1,V1,V1]/B=[V1,V2,V1] chỉ trang giữa flag. `cv2` đã có sẵn trong `sidecar.spec` hiddenimports.

> v0.2.15 — **Hotfix: So sánh PDF bị lỗi 500 trên bản đóng gói** (sidecar CÓ đổi — phải rebuild):
> - 0.2.14 ship sidecar có `api.py` **cũ** (endpoint `/compare` còn `report["pages"]` của bản comparator v1) trong khi comparator đã là v2 (trả `a_boxes/b_boxes/changes`) → `KeyError: 'pages'` → HTTP 500 → renderer nhận text "Internal Server Error", báo `Unexpected token 'I'... is not valid JSON`. **Gốc:** PyInstaller cache thư mục `build/sidecar` phục vụ bản `api.py` cũ (đã sửa mã nguồn giữa/sau lần build trước — xem [[sidecar-stale-build-guard]] mục false-fresh). **Sửa:** xoá `build/` trước khi build:sidecar; build endpoint gói toàn bộ trong try + `report.get(...)` nên không bao giờ thoát ra 500; renderer đọc `res.text()` rồi `JSON.parse` phòng thủ (báo status máy chủ thay vì crash parse). **Quy trình mới:** sau build:sidecar phải PROBE `dist/sidecar/sidecar.exe` `/compare` = 200 trước khi đóng gói/release.

> v0.2.14 — **So sánh 2 file PDF + sửa "Kiểm tra cập nhật" (bản cài)** (sidecar CÓ đổi — phải rebuild):
> - **Sửa auto-update bản cài**: gốc lỗi ở khâu đóng gói — `electron-updater` khai báo trong `package.json` nhưng **thiếu trong `node_modules`** → không được nhồi vào `app.asar` → `require("electron-updater")` ném lỗi → `autoUpdaterRef` null → nút báo "Bản này không hỗ trợ tự cập nhật". Đã `pnpm install` lại + thêm **guard** trong [`check-sidecar-fresh.js`](desktop/scripts/check-sidecar-fresh.js): prebuild fail nếu thiếu runtime dep (electron-updater). Lưu ý: bản 0.2.13 đã cài KHÔNG tự cập nhật được (dep thiếu trong asar của nó) — user phải tải 0.2.14 thủ công 1 lần.
> - **So sánh PDF** (mới): [`src/compare/comparator.py`](src/compare/comparator.py) + endpoint `POST /compare` trong [`api.py`](api.py). Diff theo trang + theo dòng bằng `difflib` (chuẩn hoá khoảng trắng để reflow không bị coi là khác). Trang text-layer: lấy dòng + bbox từ PyMuPDF; trang scan: OCR (RapidViet) `recognize_boxes`, có bbox khi trang không xoay. UI [`compare.js`](desktop/renderer/compare.js) + modal/khung xem trong [`index.html`](desktop/renderer/index.html): chọn 2 file, xem cạnh nhau, tô hộp đỏ (xoá)/xanh (thêm)/vàng (đổi), danh sách trang có huy hiệu khác biệt, panel diff dòng + từ. Nút "So sánh" trên thanh công cụ (chỉ cần engine sẵn sàng, không cần mở doc). Thuần thêm mới, không sửa tính năng cũ.

> v0.2.13 — **Che thông tin chọn màu + Hộp văn bản có font/đậm/nghiêng/gạch chân + Thêm trang trắng** (renderer-only, sidecar KHÔNG đổi):
> - **Redact chọn màu** ([`editor.js`](desktop/renderer/editor.js)): redact không còn cứng màu đen. Thêm color picker riêng `#ed-redact-color` (mặc định `#000000`), state `ed.redactColor`. Annot redact lưu `color` của nó; overlay vẽ `el.style.background = a.color`; `rasterRedacted()` tô **từng box theo màu của nó** (vẫn bảo mật — xoá pixel gốc, không chỉ phủ). Bỏ `fillStyle="#000"` cứng.
> - **Hộp văn bản giàu định dạng** ([`editor.js`](desktop/renderer/editor.js)): text annot thêm `font`/`bold`/`italic`/`underline`. Có picker Font (`#ed-font`: Sans/Serif/Mono + optgroup "Font máy" nạp lười từ `/fonts`) và 3 nút B/I/U (`te-fmt`). `textFont(px, opts)` dựng CSS font shorthand; `renderTextPng()` vẽ gạch chân thủ công (canvas không có underline) — bake bằng canvas→PNG nên **không cần đụng backend** (khác "Sửa chữ" gửi sidecar). Overlay + textarea soạn thảo phản ánh đúng style.
> - **Thanh công cụ ngữ cảnh** ([`editor.js`](desktop/renderer/editor.js) `syncCtlVisibility` + `index.html` `data-ctl`): mỗi control chỉ hiện với tool liên quan (vd redact→chỉ "Màu che"; text→Font/Cỡ/B I U). CSS `.edit-bar [data-ctl][hidden]{display:none!important}` để `hidden` thắng `display:flex`.
> - **Thêm trang trắng** ([`app.js`](desktop/renderer/app.js) `addBlankPage`): nút "Trang trắng" cạnh "Chèn"; dùng `choosePosition()` chung, `doc.insertPage(at,[w,h])` cỡ theo trang liền trước (fallback A4). Có trong `[data-needs-doc]` + `GATED_BTNS`.
> - Có lệnh phát hành mới: [`.claude/commands/deploy.md`](.claude/commands/deploy.md) (`/deploy`).

> v0.2.10 — **Tìm kiếm (Ctrl+F) + bôi đen text + searchable doc trộn nhanh hơn**:
> - **Tìm kiếm trong tài liệu** ([`app.js`](desktop/renderer/app.js)): thanh Ctrl+F (input + ‹/› + đếm `n/total` + Esc), highlight vàng, kết quả hiện màu cam, cuộn tới. **Không dấu vẫn tìm ra có dấu** (`foldText`: NFD bỏ combining + đ→d, case-insensitive) — gõ "dieu khoan" thấy "Điều khoản". Index cache theo `state.pdf`; vẽ box từ `item.transform`+`width` qua `pdfjsLib.Util.transform` nên đúng ở mọi mức zoom.
> - **Bôi đen/chọn text** ([`app.js`](desktop/renderer/app.js) `addTextLayer`): phủ `pdfjsLib.renderTextLayer()` lên trang text-based → kéo chọn/copy như Foxit. Trang scan không có text → bỏ qua (đúng). **Bẫy pdf.js 3.x: phải set CSS var `--scale-factor`** trên container, dùng tham số `textContentSource`.
> - **Searchable doc trộn text+scan** ([`api.py`](api.py) `/searchable`): bỏ qua OCR trang đã có text layer (`get_text >= 20 ký tự`) → nhanh hẳn + hết chồng 2 lớp text; cờ `force_ocr` để ép. Cô lập lỗi **từng trang** (1 trang lỗi không giết cả tài liệu). Engine load lười (doc thuần digital trả ngay). Bỏ box rác <3px.
> - **Fix B — lớp text vô hình fit bề rộng box** ([`api.py`](api.py)): chuyển `insert_text` (fontsize chỉ theo chiều cao) → `TextWriter` + `Font.text_length()` + `morph=fitz.Matrix(sx,1)` scale ngang cho khớp box (kiểu OCRmyPDF). Kiểm chứng: text trích xuất ra rộng 227.7pt vs box 228pt → bôi đen/tìm trên trang OCR không còn lệch.
> - Sidecar **CÓ đổi** (Fix B + skip + isolate) → phải rebuild sidecar cho OTA.

> v0.2.9 — **Fix THỰC SỰ: ghi chú (note) đọc được trong app**:
> - Note bake ra PDF `Text` annotation, nội dung nằm ở `/Contents`. `addNoteMarkers()` ([`app.js`](desktop/renderer/app.js)) đọc `a.contents` — nhưng **pdf.js 3.x đã bỏ trường này**, chuyển text sang `a.contentsObj.str` ({str,dir}). Nên `notes` luôn rỗng → marker không bao giờ hiện (Foxit/Acrobat tự parse `/Contents` nên vẫn đọc được). Lần "fix" v0.2.x trước chưa từng chạy.
> - Sửa: đọc `a.contentsObj?.str || a.contents` (giữ fallback cũ) cho cả filter, tooltip và popup. Kiểm chứng bằng pdf.js 3.11 thật trên PDF có note: `a.contents=undefined`, `a.contentsObj.str="Ghi chú…"`. Filter giữ subtype `Text` nên annotation `Popup` đi kèm không tạo marker trùng.
> - Sidecar KHÔNG đổi — chỉ đóng gói lại Electron.

> v0.2.8 — **Installer nhẹ ~400MB + fix font khi sửa chữ**:
> - **Bỏ paddle khỏi bundle** ([`sidecar.spec`](sidecar.spec)): RapidViet là hot path duy nhất được đóng gói nên gỡ `paddle`/`paddleocr`/`paddlex` (~392+19+2MB) khỏi `HEAVY_PACKAGES` + `METADATA_PACKAGES`, thêm vào `excludes` để chắc chắn không bị kéo lại. `AutoOCREngine` vẫn fallback an toàn (RapidViet→RapidOCR→VietOCR). Giữ `scipy`/`scikit-image` (vietocr cần qua albumentations/imgaug) + `shapely`/`pyclipper` (post-process detection của RapidOCR). [`requirements.txt`](requirements.txt): paddle chuyển sang khối tuỳ chọn (không cài mặc định).
> - **Fix font tính năng Sửa chữ** ([`api.py`](api.py) `_resolve_local_font`): matplotlib 3.11 `findfont()` trả về `FontPath` (subclass `str` kèm face-index) mà PyMuPDF `insert_font` từ chối (`bad fontfile`) → lỗi bị nuốt → **mọi** font cục bộ (chọn từ máy *hoặc* giữ font gốc) rơi về DejaVu. Sửa: coerce `str(found)` + thêm index tên font chuẩn hoá để khớp tên PDF dạng `TimesNewRomanPSMT`→`Times New Roman`. Đã kiểm chứng e2e qua `/edit-text`: giữ đúng font gốc & áp đúng font chọn.
> - ⚠️ Build venv: cần `pip install -r requirements.txt` (đã gồm `rapidocr`/`onnxruntime`, bỏ paddle) trước `build:sidecar`.

> v0.2.7 — **RapidViet: nhanh VÀ đúng dấu** (RapidOCR ONNX detect + VietOCR rec):
> - Engine mới `RapidVietHybridOCREngine` ([`engine.py`](src/ocr/engine.py)) = detection bằng RapidOCR (ONNX, ~1s, không cần paddle) + recognition bằng VietOCR (batch, đúng dấu chồng). Đo CPU ấm: **~3-4s/trang** (vs Hybrid-paddle 44s cold/v0.2.6). Trả box cho searchable PDF.
> - Default OCR `hybrid`→**`rapidviet`** ([`api.py`](api.py) `_get_ocr`); `AutoOCREngine` ưu tiên RapidViet→Hybrid→RapidOCR→Paddle→VietOCR; factory thêm key `rapidviet`.
> - **Bằng chứng dứt điểm:** dict onnx của PP-OCR latin/đa ngữ (rapidocr/paddle 3.x) **THIẾU** ký tự dấu chồng VN (ạ/ấ/ộ/ợ/ử/ữ/ự...) — kiểm bằng `session.get_character_list()`. Nên recognition PHẢI dùng VietOCR; detection thì onnx dùng được (không cần ký tự).
> - paddlepaddle giờ KHÔNG nằm trong hot path nữa (chỉ còn ở engine `hybrid`/`paddleocr` tuỳ chọn) → có thể cân nhắc bỏ paddle khỏi bundle ở bản sau để giảm installer (torch vẫn cần cho VietOCR).

> v0.2.6 — **Hotfix: RapidOCR đọc SAI dấu tiếng Việt → đổi mặc định về Hybrid (VietOCR)**:
> - **Lỗi v0.2.5:** RapidOCR (`LangRec.EN`) làm hỏng dấu trên scan thật (`CỘNG HOÀ`→`CNG HOÀ`, `Cổ phần`→`C phn`). Benchmark v0.2.5 dùng ảnh tổng hợp nên không lộ.
> - **Gốc rễ:** PaddleOCR **3.x bỏ recognizer tiếng Việt chuyên dụng** (`vi_PP-OCRv3_rec` của 2.x). Cả RapidOCR EN/LATIN lẫn paddle 3.x `lang="vi"` (→ v6 medium rec) đều không đọc được dấu chồng (ộ/ử/ấ/ề/ị). Đây là gốc rễ THẬT của hồi quy 0.0.x→nay (cả tốc độ lẫn độ chính xác).
> - **Fix:** mặc định OCR đổi `rapidocr`→**`hybrid`** (detection + VietOCR — engine cục bộ duy nhất đúng dấu) ([`api.py`](api.py) `_get_ocr`, [`engine.py`](src/ocr/engine.py) `AutoOCREngine` ưu tiên Hybrid). RapidOCR giữ tuỳ chọn nhanh/latin. Đánh đổi: chậm hơn (VietOCR transformer/dòng).
> - **Tiếp theo (v0.2.7):** phục hồi vi-rec dạng **ONNX** (paddle2onnx + dict VN nạp vào RapidOCR) → nhanh **và** đúng dấu, bỏ paddle khỏi hot path. Xem [`docs/OCR-OPTIMIZATION.md`](docs/OCR-OPTIMIZATION.md) §3c.

> v0.2.5 — **Đổi OCR engine sang RapidOCR (ONNX Runtime)** ⚠️ _(đã thu hồi ở v0.2.6 — sai dấu tiếng Việt)_:
> - Engine mặc định: **RapidOCR** (PP-OCR trên onnxruntime) thay PaddleOCR/hybrid ([`engine.py`](src/ocr/engine.py) `RapidOCREngine`, [`api.py`](api.py) `_get_ocr`). Đo CPU: ~1-3s/trang vs PaddleOCR ~7-19s, độ chính xác dấu tiếng Việt tương đương, vẫn trả box cho searchable. Hết crash mkldnn của paddlepaddle.
> - paddleocr/paddlepaddle/vietocr giữ làm fallback, chọn qua env `OCR_ENGINE` (rapidocr|paddleocr|hybrid|vietocr|auto).
> - Deps: thêm `rapidocr>=3.0.0` + `onnxruntime>=1.20.0` ([`requirements.txt`](requirements.txt)); bundle trong [`sidecar.spec`](sidecar.spec). Model RapidOCR tải lần đầu (1 lần cần mạng, như paddle trước đây). **Đã smoke-test frozen sidecar.exe: /ocr OK 5.7s, tiếng Việt chuẩn.**
> - Nghiên cứu đầy đủ + benchmark: [`docs/OCR-OPTIMIZATION.md`](docs/OCR-OPTIMIZATION.md).

> v0.2.4 — **OCR tăng tốc ~3-4x**:
> - Engine mặc định đổi từ **hybrid** (PaddleOCR detect + VietOCR recognize) sang **paddleocr** ([`api.py`](api.py) `_get_ocr`, env `OCR_ENGINE` override). Hybrid chạy transformer VietOCR mỗi dòng trên CPU → ~76s/trang; paddleocr 1 pass nhanh hơn nhiều, độ chính xác tiếng Việt vẫn tốt.
> - PaddleOCR đổi detector sang **PP-OCRv5_mobile_det** ([`engine.py`](src/ocr/engine.py)): detector server mặc định là phần nặng nhất (~42s → ~18s/trang, cùng số dòng). Giữ recognizer lang="vi" mặc định (mobile rec làm hỏng dấu: "Công"→"Cong"). Tắt `use_textline_orientation`. Override qua env `PADDLE_DET_MODEL`/`PADDLE_REC_MODEL`.
> - `enable_mkldnn` vẫn TẮT: paddlepaddle 3.3.1 crash `ConvertPirAttribute2RuntimeAttribute` kể cả khi tắt PIR — chờ nâng cấp paddle.
> - Đo (CPU, trang ~20-30 dòng): hybrid 76s → paddleocr warm ~10-18s.

> v0.2.3 — **OCR/Extract fixes + Custom fields**:
> - **Fix bóc tách báo 500 plaintext** ([`api.py`](api.py)): `/extract` nay bọc `engine.recognize()` trong try/except → trả JSON `{success:false,error}` thay vì `Internal Server Error` (vỡ `res.json()` ở renderer → lỗi "Unexpected token 'I'").
> - **Fix OCR/searchable dependency error đóng gói** ([`sidecar.spec`](sidecar.spec)): PaddleOCR 3.x kiểm tra extra `ocr-core` qua `importlib.metadata.version()`; PyInstaller không bundle `.dist-info` của dependency → `DependencyError` ("A dependency error occurred during pipeline creation"). Thêm `copy_metadata` cho paddlex/paddleocr/paddlepaddle + 6 dep ocr-core (imagesize, opencv-contrib-python, pyclipper, pypdfium2, python-bidi, shapely).
> - **Form trường tùy chỉnh** (Bóc tách): chọn mẫu "Tùy chỉnh…" → khai báo trường tự do; auto-slug tên VN → key JSON, lưu localStorage. Gửi `custom_fields` cho `/extract` (backend đã sẵn). [`index.html`](desktop/renderer/index.html), [`app.js`](desktop/renderer/app.js), [`app.css`](desktop/renderer/app.css).

> v0.2.2 — **UI/UX Polishing**:
> - **Two-row Toolbar**: Giao diện toolbar chính được thiết kế lại thành 2 dòng (.tb-row), giúp không gian thoáng và hiện đại hơn. Khắc phục lỗi tràn menu và mất nội dung bên phải khi thay đổi kích thước cửa sổ (bổ sung flex-wrap).
> - **Sumerian Na Logo**: Thiết kế icon logo mới đại diện cho chữ nêm "Na" trong ngôn ngữ Sumerian, thay cho icon tìm kiếm cũ.
> - Bảng OCR (`.ext-panel`) được định vị lại bằng Absolute Position nội bộ vào Workspace thay vì Fixed đè màn hình.

> v0.2.1 — **AGPL notices + security/perf review fixes**:
> - **Third-party licenses bundled**: [`scripts/gen-third-party-licenses.js`](desktop/scripts/gen-third-party-licenses.js)
>   quét `.venv/*.dist-info` + node_modules → `THIRD-PARTY-LICENSES.txt` (25 phần, gồm text AGPL/Apache/MIT/BSD).
>   Ship qua electron-builder `extraResources` (kèm `LICENSE.txt`). Mục Giới thiệu thêm link mở 2 file
>   (IPC `licenses:open`). Đóng nốt yêu cầu Apache/MIT "notice phải đi kèm binary".
> - **P1 lazy OCR**: bỏ nạp model ở lifespan; `_get_ocr()` nạp lần đầu khi gọi OCR/extract/searchable
>   ([`api.py`](api.py)). Giảm RAM nhàn rỗi (~GB) + `/health` 200 ngay. `health.engine` = "lazy"|"loaded".
> - **Electron hardening** ([`main.js`](desktop/src/main.js)): `setWindowOpenHandler` deny + `will-navigate`
>   guard (S2); `requestSingleInstanceLock` (H2); CSP qua `onHeadersReceived` (S3 — connect-src cho
>   loopback sidecar, worker-src cho pdf.js). **Smoke test dev: /health + /templates 200 qua CSP OK.**
> - **H1 sidecar kill-tree**: [`sidecar.js`](desktop/src/sidecar.js) `taskkill /T /F` trên win32 → hết
>   orphan `sidecar.exe` khóa file lúc rebuild (EBUSY). Đã verify: thoát app không còn process thừa.
> - **Update message**: bản portable nay báo rõ "dùng bản cài đặt .exe để bật tự cập nhật".
>   (Lý do bạn thấy "không hỗ trợ tự cập nhật" ở 0.1.8 = bạn chạy bản **portable**; chỉ bản NSIS tự update.)

> v0.2.0 — **Miễn phí & mã nguồn mở (AGPL-3.0)**:
> - Lý do: app nhúng **PyMuPDF = AGPL-3.0**; bản đóng + khóa serial trước đây **vi phạm**
>   giấy phép. Nay mở mã + bỏ khóa để tuân thủ (giải pháp rẻ nhất, giữ nguyên PyMuPDF).
> - **Tắt khóa serial**: `ENFORCE = false` trong [`license.js`](desktop/src/license.js) →
>   mọi tính năng mở, ẩn UI kích hoạt (`#lic-section`). Code license-server giữ lại nhưng ngủ.
> - Thêm `LICENSE` (AGPL-3.0) ở gốc repo; README đổi MIT→AGPL + bảng giấy phép bên thứ ba;
>   mục "Giới thiệu" trong app thêm link giấy phép + mã nguồn (mở bằng `shell.openExternal`
>   qua IPC mới `shell:open-external`).
> - ⚠️ Nếu sau này muốn bản trả phí/đóng: AGPL chặn closed features → phải mua giấy phép
>   thương mại Artifex hoặc thay PyMuPDF (pypdfium2+pikepdf, mất redaction/sửa-chữ gốc).
>
> v0.1.9 — fix khung nét đứt kéo–thả bị kẹt ([`app.js`](desktop/renderer/app.js) window
> drag handlers + thumbnail drop: xoá `.dropping` đúng lúc).

> v0.1.5:
> - **Font máy local khi sửa chữ**: dropdown `te-font` thêm "Giữ nguyên (font gốc)" + nhóm "Font máy"
>   (đổ từ `GET /fonts`). Sửa đoạn giữ đúng font gốc (frontend gửi tên font span, backend resolve qua
>   `matplotlib.font_manager.findfont` → TTF local → embed; `doc.subset_fonts()` để nhẹ file). Code:
>   [`api.py`](api.py) `_resolve_local_font`/`_list_local_font_families`/`/fonts` + nhánh font `/edit-text`;
>   [`text-edit.js`](desktop/renderer/text-edit.js) `loadSystemFonts` + map `__keep__`→font gốc lúc `apply`.
> - **Native menu + phím tắt** (chuẩn phần mềm PDF): menu Tập tin/Chỉnh sửa/Trang/Hiển thị/Trợ giúp
>   ([`main.js`](desktop/src/main.js) `buildMenu`). Ctrl+O mở, **Ctrl+S Lưu (ghi đè im lặng nếu đã có
>   đường dẫn), Ctrl+Shift+S Lưu thành** (`saveDoc`/`saveAsDoc` + IPC `file:write-pdf`), Ctrl+Z/Y
>   hoàn tác/làm lại, Ctrl +/–/0 zoom, Delete xóa trang. Phím xung đột gõ chữ để `registerAccelerator:false`
>   → renderer keydown tự xử (guard `isTyping`). Menu→renderer qua kênh `menu:cmd` (`onMenuCommand`).
> - ⚠️ font_manager quét font máy lúc chạy → cần **test trên sidecar.exe đóng gói** (matplotlib cache).
>
> v0.1.4:
> - **Sửa chữ — bold/italic dùng font variant thật** thay faux-stroke/shear (trước đây đậm bị blob xấu,
>   nghiêng là shear giả). DejaVu `-Bold/-Oblique/-BoldOblique.ttf` cho tiếng Việt + Base14
>   `hebo/tibo/cobo…` cho Latin; faux chỉ còn là fallback. Underline vốn là `draw_line`, không lỗi.
>   Code: [`api.py`](api.py) `_dejavu_variant`/`_BUILTIN_VARIANTS` + nhánh `/edit-text`.
> - **Chèn ảnh/chữ ký**: sniff magic-byte (PNG/JPG) thay vì tin MIME; loại định dạng lạ + cảnh báo JPG
>   (nền đặc) ngay lúc chọn; mỗi annotation bake trong try/catch riêng nên 1 ảnh hỏng không mất cả mẻ.
>   Code: [`editor.js`](desktop/renderer/editor.js) `sniffImage`/`drawOneAnnot`.
> - ⚠️ "Chữ ký" hiện chỉ là **ảnh overlay**, KHÔNG phải chữ ký số PKI/PAdES (chưa có; đề xuất pyhanko
>   nếu cần). Kế hoạch tiếp theo v0.1.5: lấy font từ máy local khi sửa chữ.
>
> v0.1.3: kéo–thả file PDF từ Windows vào khe giữa hai trang ở cột thumbnail để **chèn tại vị trí**
> (phát hiện nửa trên/dưới → chèn trước/sau; nhận nhiều file). Dùng chung lõi `insertBuffersAt` với nút
> Chèn. Code: [`app.js`](desktop/renderer/app.js) `wireThumb` + `insertBuffersAt`; CSS `.thumb.insert-before/after`.

## Tình trạng: P0–P6 + Security + **đóng gói (P5)** xong; còn test GUI & test máy sạch

| Phase | Trạng thái |
|-------|-----------|
| P0 — Vỏ Electron + sidecar | ✅ Code xong. Build .exe (T0.9/T0.10) **chưa làm**. |
| P1 — PDF core (xem/ghép/tách/chèn/xoay/xóa/sắp xếp/lưu) | ✅ Xong, GUI tested. |
| P2 — OCR + bóc tách field + xuất Excel/CSV/JSON | ✅ Xong, GUI tested + backend headless tested. |
| P3 — Searchable PDF + Nén | ✅ Code + test backend xong (`/searchable`, `/compress` — nén bằng PyMuPDF, không cần Ghostscript). |
| P4 — Overlay edit (annotate/watermark/form/redact) | ✅ Code xong (`editor.js`). Chờ test GUI (T4.6). |
| P6 — **Sửa chữ gốc** (native text edit, span-replace) | ✅ Code + test backend xong (`/text-spans`,`/edit-text` + `text-edit.js`). Chờ test GUI. |
| P7 — **Chuyển đổi** (khoá file / xuất ảnh / PDF↔ảnh) | ✅ Code + test backend xong (`/encrypt`,`/extract-images`,`/pdf-to-images`,`/images-to-pdf`; nút dropdown "Chuyển đổi" + menu native). Chờ test GUI. |
| **Security** — token sidecar + size guard + sandbox | ✅ Code + test backend xong (token gate 401/200 qua TestClient). |
| P5 — Đóng gói portable .exe | ✅ Build xong: `sidecar.exe` (PyInstaller) + `NabuPDF-0.2.30-portable.exe` / `-x64.exe` (NSIS) ở `desktop/dist-app/`. Còn: auto-update + chốt bundle weights + test máy sạch. |

## Chạy app (dev)

```powershell
cd desktop
pnpm install      # nếu máy mới (postinstall tự vendor pdf libs)
pnpm start        # UI PDF hiện ngay; badge "OCR: sẵn sàng" nếu có .venv 3.12
```

OCR cần `.venv` Python 3.12 ở gốc repo + `GEMINI_API_KEY` trong `.env`. Xem [SETUP.md](SETUP.md).

## Máy hiện tại (máy đã làm P1/P2)

- `.venv/` = Python **3.12.10** (winget `Python.Python.3.12`), deps đã cài (~3GB: torch 2.12 cpu, paddle 3.3.1, vietocr, google-genai, openpyxl, fastapi…).
- Model weights PaddleOCR/VietOCR đã tải về cache user (`~/.paddlex`, `~/.cache`) → chạy nhanh.
- `.env` có `GEMINI_API_KEY`. Máy này còn cả Python 3.13 (mặc định `py`), nhưng app dùng `.venv` 3.12.
- ⚠️ Máy **mới** chưa có gì: phải dựng lại `.venv` 3.12 theo SETUP.md trước khi dùng OCR. PDF core (P1) chạy không cần Python.

## Bản đồ code

**Desktop (Electron, renderer thuần JS — chưa React):**
- `desktop/src/main.js` — lazy sidecar (UI load ngay), IPC: `dialog:open-pdf|save-pdf|save-file`, `sidecar:status|restart`.
- `desktop/src/sidecar.js` — spawn sidecar port động, ưu tiên `.venv` 3.12, poll `/health`.
- `desktop/src/preload.js` — bridge `window.desktop` (openPdf/savePdf/saveFile/sidecar status).
- `desktop/renderer/index.html` + `app.css` + `app.js` — UI + logic PDF/OCR (P1/P2).
- `desktop/renderer/editor.js` — **P4 overlay editor** (annotate/watermark/redact/form). Module IIFE
  dùng chung global của `app.js`; xuất `window.Editor` (`syncOverlays`/`bakePending`/`reset`/`active`).
  `app.js` chỉ móc 4 chỗ: `renderViewer` (sync overlay), `loadBytes` (reset), `saveDoc` (bake trước khi lưu),
  `updateToolbar` (khoá thao tác trang khi đang sửa).
- `desktop/renderer/editor.js` — P4 overlay editor: select/text/highlight/draw/image/redact/watermark/form
  + **khoanh vùng & ghi chú** (T4.8): `box` (khung chữ nhật), `ellipse`, `arrow` (mũi tên), `note`.
  `note` bake thành **PDF Text annotation thật** (`/Contents` UTF-16 tiếng Việt) + marker 💬 nhìn thấy được.
- `desktop/renderer/text-edit.js` — **P6 sửa chữ gốc**. IIFE dùng chung global `app.js`; xuất
  `window.TextEdit` (`active`/`syncOverlays`/`reset`). Gọi `/text-spans` (đọc span trang đang xem) →
  vẽ ô bấm theo `bbox*scale` → sửa inline → `/edit-text` (xoá thật + ghi lại tại `origin`). `app.js`
  móc 3 chỗ: `renderViewer` (sync), `loadBytes` (reset), `updateToolbar` (khoá khi đang sửa + nút
  `#btn-text-edit`). Chỉ chạy khi sidecar `ready` (khác overlay editor chạy thuần renderer).
- `desktop/renderer/vendor/` — pdf-lib UMD + pdfjs-dist **v3** UMD (offline; `scripts/vendor-libs.js`).

**Backend (Python sidecar, FastAPI):**
- `api.py` — endpoints: `/health`, **`/config`** (GET/POST API key), `/ocr`, `/templates`, `/extract`,
  `/export`, **`/searchable`** + **`/compress`** (P3), **`/text-spans`** + **`/edit-text`** (P6).
  Middleware token bắt buộc header `X-Sidecar-Token` (trừ `/health`) khi env `SIDECAR_TOKEN` được set.
- `src/utils/config.py` — `get_gemini_key()`/`set_gemini_key()` đọc/ghi `settings.json` ở `_data_root()`
  (frozen = `%LOCALAPPDATA%\Nabu PDF`). Key người dùng nhập trong app **thắng** env `GEMINI_API_KEY`.
  Nhờ vậy bản đóng gói không cần `.env`/biến môi trường — người dùng dán key qua nút ⚙ trong UI.
- `src/ocr/engine.py` — Hybrid PaddleOCR detect + VietOCR recognize (paddle 3.x). **`recognize_boxes()`**
  trả `(text, [x0,y0,x1,y1])` cho lớp text searchable.
- `src/agents/gemini_agent.py` + `field_templates.py` — bóc field + 5 mẫu.
- `src/output/writer.py` — JSON/Excel/CSV/Markdown/GoogleSheet writers.
- `sidecar.py` — entry uvicorn (đọc `--port`).

## Bẫy đã giải (đừng "sửa cho mới")

- **Python phải 3.12** (không 3.13) — vietocr thiếu wheel cp313. paddle/paddleocr **3.x** (numpy 2).
- **pdfjs v3 (UMD)**, không v4 (ESM-only vỡ trên `file://`).
- **CSP meta + `file://`** chặn worker pdf.js → đã bỏ CSP meta.
- **`[hidden]{display:none!important}`** trong app.css — bắt buộc, nếu không `.overlay`/`.ext-panel` (`display:flex`) đè `hidden` → che màn lúc khởi động.
- Sidecar **lazy/non-blocking** — đừng cho UI chờ `/health` (vi phạm D5).
- **P4 redact phải an toàn**: chỉ vẽ ô đen đè = lỗ hổng (text gốc trích xuất được). Cách đang dùng:
  raster hoá trang có redact + burn ô đen + thay nội dung trang bằng ảnh → text gốc bị xoá thật.
- **Text/watermark tiếng Việt = PNG nhúng**, không dùng `drawText` (Helvetica của pdf-lib không
  encode được dấu; và không muốn vendor font Unicode). Đánh đổi: text baked không search/copy được.
- **P3 font searchable**: dùng `matplotlib.get_data_path()/fonts/ttf/DejaVuSans.ttf` (str), **KHÔNG**
  `font_manager.findfont()` — nó trả object `FontPath` → PyMuPDF báo "bad fontfile".
- **P6 sửa chữ gốc**: dùng `insert_text` tại **baseline `span["origin"]`**, **KHÔNG** `insert_textbox`
  (nó trả số âm = tràn khi text 1 dòng không vừa ô cao bằng cỡ chữ → không ghi được gì). Xoá chữ cũ
  bằng `add_redact_annot(fill=trắng)+apply_redactions()` (xoá thật, không phải che). Chữ mới ghi bằng
  font `vnedit`=DejaVuSans (encode được tiếng Việt). Chỉ áp dụng cho PDF có text thật; PDF scan trả
  `has_text:false` → app báo dùng Searchable/Bóc tách.
- **Ghi chú (note) đọc được trong app**: note bake ra **PDF `Text` annotation thật** — pdf.js chỉ vẽ
  canvas trang, **không vẽ chữ annotation** → trước đây app mình thấy ô marker nhưng không đọc được
  nội dung (Foxit/Acrobat đọc được). Sửa: `addNoteMarkers()` ở `app.js` đọc `page.getAnnotations()`
  mỗi lần render trang, đè hotspot trong suốt lên marker → hover = tooltip, click = popup nội dung.
- **Zoom KHÔNG được gọi `renderViewer()`** (v0.2.48): `renderViewer` là đường cho **đổi tài liệu**,
  nó xoá sạch `.page-wrap` → mất overlay chú thích/ô nhập chữ/highlight tìm kiếm và tốn O(trang) mỗi
  nấc lăn chuột (chính là cảm giác "khựng/giật"). Đổi tỷ lệ đi qua `applyScaleToDom()` (đồng bộ, chỉ
  CSS box) + `commitScale()` (hoãn 160 ms mới rasterise). `.text-layer` không cần vẽ lại — pdf.js 3.x
  dàn span bằng `calc(var(--scale-factor)*Npx)`. Xem BI-36.
- **Byte ảnh gốc của ảnh round-trip nằm ở stream `/NabuSrc` KHÔNG filter**, không nhét vào `/NabuData`
  (v0.2.48): đo trên pdf-lib 1.17.1 → hex ~1.46× cỡ ảnh + >1 s/MB, **và** cả `PDFHexString.decodeText`
  lẫn `PDFString.decodeText` **ném `RangeError` khi payload > ~150 KB**; stream thô = 1.00×, ~5 ms/2 MB.
  Có `/Filter` = tool khác nén lại ⇒ annot thành **chỉ đọc**, không bao giờ bị xoá lúc bake. Xem BI-37.
- **Strip annot round-trip phải GIẢI PHÓNG object, và giải phóng SAU khi bỏ liên kết cả tài liệu**
  (v0.2.48): pdf-lib ghi lại mọi object nó đọc ⇒ chỉ `arr.remove()` là để lại appearance cũ mãi mãi
  (bake 10 lần = 10 bản PNG). Một `/NabuSrc` được **chia sẻ** cho mọi trang "áp nhiều trang" nên xoá
  giữa vòng lặp = ảnh nhân đôi. Xem BI-38.
- **Re-render sau Áp dụng = chỉ trang đổi** (`rerenderChanged(changed)` ở `app.js`, thay `renderAll`):
  bake đổi `state.bytes` nên pdf.js phải reload doc, **nhưng số trang không đổi** → giữ DOM page-wrap +
  bitmap trang không đổi, chỉ repaint canvas/thumbnail trang thực sự đổi. Editor (P4): `changed` = các
  trang có annot (watermark→null=mọi trang). Sửa chữ (P6): `changed`=đúng trang đang sửa. Plain exit
  (toggle off không áp dụng) chỉ bỏ lớp ô, **không re-render**. Tránh reload cả file 10 trang.
- **"Áp dụng" (P4) = bake + thoát**: nút `#ed-apply` nối thẳng `exit()` (không phải `bakePending()`) →
  áp dụng xong tự đóng menu Chỉnh sửa.
- **Thumbnail render lười** (`renderThumbs` + `renderThumbCanvas` ở `app.js`): trước render MỌI
  thumbnail cùng lúc → thủ phạm chính làm reload chậm sau reorder/chèn/ghép trên doc nhiều trang.
  Giờ dùng IntersectionObserver (root `#thumbs`) giống viewer — chỉ vẽ thumbnail gần khung nhìn.
  Lợi cho mọi lần reload (mở/reorder/chèn/ghép/xóa/xoay). `refreshThumb` tái dùng `renderThumbCanvas`.
- **Chèn/Ghép chọn vị trí** (`choosePosition()` + modal `#pos-modal`): Ghép trước chỉ append cuối,
  Chèn ngầm "sau trang chọn". Giờ cả hai mở modal chọn đầu/cuối/sau-trang-N (mặc định = trang đang
  chọn). `merge` chuyển từ `addPage` → `insertPage(pos++)`. Trang mới được auto-select sau khi xong.
  Reorder/chèn/ghép đổi số trang + thứ tự index → KHÔNG dùng được `rerenderChanged` (giữ DOM cũ),
  phải rebuild DOM; tốc độ dựa vào render lười (thumbnail + viewer) thay vì né reload.
- **Token sidecar**: `main.js` sinh token mỗi lần chạy → truyền cho sidecar qua env `SIDECAR_TOKEN` +
  cho renderer qua `sidecar:status` (field `token`). Renderer gọi qua `sidecarFetch()` (tự gắn header).
  Chạy `api.py`/`app.py` thuần (không set env) thì middleware bỏ qua — giữ tương thích dev.
- **Đóng gói sidecar (PyInstaller)**: `build:sidecar` PHẢI gọi `.venv\Scripts\python -m PyInstaller`
  (không `pyinstaller` trần — không trên PATH, và phải đúng Python 3.12 của venv). `sidecar.spec` đã
  thêm `fitz/pymupdf` + `matplotlib` vào `HEAVY_PACKAGES` (lazy-import nên static analysis bỏ sót →
  thiếu sẽ crash Searchable/Nén/Sửa-chữ + thiếu DejaVuSans.ttf). Các dòng `ERROR: Hidden import
  'torch.distributed._shard.checkpoint.*' not found` lúc build là **vô hại** (alias torch cũ).
- **electron-builder + winCodeSign symlink (Windows không admin/Dev Mode)**: build installer tải
  `winCodeSign-2.6.0.7z` chứa 2 symlink `.dylib` của macOS → 7za báo "Cannot create symbolic link:
  A required privilege is not held" → exit 2 → electron-builder coi là fail dù file Windows
  (`signtool.exe`) đã extract đủ. **Cách vá KHÔNG cần quyền**: copy 1 thư mục tạm đã extract hoàn
  chỉnh thành `…\Cache\winCodeSign\winCodeSign-2.6.0` (tên thư mục "finalized" mà electron-builder
  tìm) → nó bỏ qua bước extract. (Cách khác: bật Windows Developer Mode hoặc chạy terminal admin.)
- **Lock `dist-app` khi build lại**: nếu app `win-unpacked\Nabu PDF.exe` còn chạy (kèm `sidecar.exe`
  con) → electron-builder lỗi `EBUSY`/`Access denied`. Kill process `Nabu PDF`+`sidecar` trước khi build.

## Bước tiếp theo (gợi ý)

0. **▶️ Test tay GUI cho v0.2.48 (BẮT BUỘC trước khi phát hành)** — ba thay đổi này đều là
   renderer/DOM nên lưới tự động chỉ phủ phần số học + phần object PDF; phần cảm giác thì
   phải mắt thấy tay kéo. Danh sách đầy đủ ở `docs/REGRESSION-GUARD.md` §5 (4 dòng mới:
   Zoom · Cột trang · Ảnh round-trip · Tay nắm đổi cỡ). Bốn phép thử đáng làm trước nhất:
   - Ctrl+lăn **nhanh liên tục** trên PDF nhiều trang & trên bản vẽ A0 → trang bám tay, dừng
     ~0.2 s là nét, **không nấc nào bị bỏ**; rồi zoom **trong lúc đang Chú thích** → hình vẽ
     theo đúng tỷ lệ và ô nhập chữ đang mở **không mất**.
   - Tick chọn vài trang → cuộn đi trang khác → bấm **Xoá trang**: phải xoá **đúng các trang
     đã tick** (BI-39/BI-26).
   - Chèn 1 ảnh → Áp dụng → Lưu → **mở lại** → Chỉnh sửa → kéo/đổi cỡ/xoá được; lưu **3–4
     lần** liên tiếp → **cỡ file không phình**; áp 1 chữ ký cho ~20 trang → file ~1 lần cỡ ảnh.
   - Xoá 1 ảnh round-trip rồi thêm **ô redact trên chính trang đó** → Áp dụng: ảnh **không**
     quay lại thành pixel và ảnh còn lại **không nhân đôi** (BI-38).

1. **▶️ Test GUI P4 (T4.6)**: bật "Chỉnh sửa" → thử đủ công cụ → Áp dụng → Lưu → mở lại; kiểm tra
   redact thật sự xoá text gốc (bôi đen vùng rồi sau khi lưu thử copy/search không ra chữ cũ).
2. **▶️ Test GUI P3 (T3.4)**: mở PDF scan → nút "Searchable" → mở file `*-searchable.pdf` ra app
   khác, thử Ctrl+F / bôi-copy chữ.
3. **▶️ Test GUI nén (T3.5b)**: mở PDF nhiều ảnh → nút "Nén" → thử các mức → kiểm tra size giảm.
3b. **▶️ Test GUI P6 (sửa chữ gốc)**: mở PDF xuất từ Word (chữ thật) → "Sửa chữ" → ô chữ hiện viền
   → sửa 1 đoạn có dấu → Áp dụng → Lưu → mở lại copy/search đoạn cũ không ra, đoạn mới đúng. Mở PDF
   scan → "Sửa chữ" → kỳ vọng toast "ảnh scan, không có chữ để sửa".
4. ~~**P5 — Đóng gói**~~ ✅ **XONG**: `sidecar.exe` (PyInstaller) + `NabuPDF-0.2.30-portable.exe`
   / `-x64.exe` (NSIS) ở `desktop/dist-app/`. Đã smoke-test bản đóng gói: app mở, sidecar boot,
   `/health` 200, token gate 401, `/config` (nhập API key) 200. Xem [HUONG-DAN-SU-DUNG.md](HUONG-DAN-SU-DUNG.md).

### Còn lại cho phiên sau
- **▶️ Test máy Windows sạch** (chưa cài Python): copy `NabuPDF-0.2.30-portable.exe` sang →
  xác minh self-contained; lần OCR đầu cần mạng tải weights PaddleOCR/VietOCR (~vài trăm MB vào
  cache user). Đây là phép thử quan trọng nhất chưa làm được (cần máy thứ 2).
- **▶️ Các test GUI** P3/P4/P6 ở trên (1–3b) — làm trên bản dev hoặc bản đóng gói.
- **▶️ Bóc tách (P2) trên bản đóng gói**: bấm ⚙ → dán `GEMINI_API_KEY` → Lưu → thử bóc tách.
- (Tùy chọn) Icon app + ký số (bỏ cảnh báo SmartScreen) + auto-update + chốt chiến lược weights (T0.11).

MVP (P1/P2) + P3 (searchable/nén) + P4 (overlay editor) + P6 (sửa chữ gốc) + Security (token/sandbox)
+ **P5 (đóng gói portable/installer)** + **Settings API key trong app** đã xong ở mức code & build.
Phần còn lại chủ yếu là **kiểm thử thực tế** (đặc biệt trên máy sạch).
