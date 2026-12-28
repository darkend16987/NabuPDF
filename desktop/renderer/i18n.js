"use strict";

/**
 * Nabu PDF — UI language (Vietnamese default / English).
 *
 * This is a *chrome* translator, not a document translator: it swaps the app's
 * own labels, buttons, tooltips and menu text between Vietnamese and English.
 * It never touches the PDF content the user is viewing.
 *
 * How it works (safe by construction):
 *  - On load we build a one-time registry of the *static* text nodes and the
 *    title/placeholder attributes present in index.html whose text matches a
 *    dictionary key. Each registry entry holds a fixed node reference + its
 *    canonical Vietnamese string.
 *  - Switching language just re-renders those captured nodes from the registry
 *    (VI → dictionary[VI] for English, or back to VI). Because the registry is
 *    built once over the initial static markup, it can never accidentally
 *    rewrite user content that JS injects later (filenames, OCR text, etc.).
 *  - Elements whose text is replaced at runtime (badges, status lines, page
 *    counts…) are excluded via SKIP_IDS / [data-no-i18n] so a language switch
 *    doesn't clobber their live value.
 *
 * Dynamic strings created in JS use t("Vietnamese source") to look up the same
 * dictionary at call time.
 */
(function () {
  const STORAGE_KEY = "nabu-lang";

  // Vietnamese source → English. Keys are the exact trimmed Vietnamese strings
  // that appear in the static markup / in t() calls. Anything not present here
  // is left as-is (correct for words identical in both languages: Font,
  // Watermark, Excel, CSV, JSON, Copy, OCR, PNG, JPG, DPI, A4, Times…).
  const EN = {
    // --- top toolbar ---
    "Mở": "Open",
    "Mở PDF": "Open PDF",
    "Gộp file": "Combine",
    "Gộp nhiều file PDF thành một — chọn & sắp xếp thứ tự (không cần mở file trước)":
      "Combine several PDFs into one — pick & reorder (no need to open a file first)",
    "Lưu": "Save",
    "Lưu PDF (Ctrl+S)": "Save PDF (Ctrl+S)",
    "In": "Print",
    "In tài liệu (Ctrl+P)": "Print document (Ctrl+P)",
    "Bàn tay — kéo để di chuyển trang (phím H; phím V quay lại chọn chữ; giữ Space để dùng tạm; kéo nút giữa chuột thì pan được mọi lúc)":
      "Hand tool — drag to move the page (H; press V for text selection; hold Space to borrow it; middle-button drag pans at any time)",
    "Thu nhỏ (Ctrl+lăn chuột xuống)": "Zoom out (Ctrl+scroll down)",
    "Phóng to (Ctrl+lăn chuột lên)": "Zoom in (Ctrl+scroll up)",
    "Vừa bề ngang": "Fit width",
    "Vừa chiều dọc (văn bản ngang)": "Fit height (landscape docs)",
    "Vừa cả trang — trọn trang nằm trong khung nhìn": "Fit whole page — the entire page inside the view",
    "Toàn màn hình — trọn trang trong màn hình, ẩn thanh công cụ (F11, Esc để thoát)":
      "Full screen — whole page on screen, toolbars hidden (F11; Esc to exit)",
    "Thoát toàn màn hình (Esc)": "Exit full screen (Esc)",
    "Gõ tỷ lệ zoom (20–500) rồi Enter": "Type a zoom % (20–500) then Enter",
    "Tìm trong tài liệu…": "Find in document…",
    "Kết quả trước (Shift+Enter)": "Previous match (Shift+Enter)",
    "Kết quả tiếp (Enter)": "Next match (Enter)",
    "Cài đặt — API key cho Bóc tách": "Settings — API key for extraction",
    // --- Tìm & Thay thế (find-replace.js) ---
    "Tìm & Thay thế chữ trong PDF (Ctrl+H)": "Find & replace text in the PDF (Ctrl+H)",
    // Đếm cấu kiện (takeoff-core.js / takeoff-panel.js)
    "Đếm cấu kiện trên bản vẽ…": "Count Drawing Elements…",
    "Đếm cột, cọc, đài móng… trên bản vẽ theo nhãn hoặc theo hình, xuất Excel/CSV":
      "Count columns, piles, pile caps… on a drawing by label or by shape, export to Excel/CSV",
    "Đếm cấu kiện": "Count Elements",
    "Theo nhãn": "By label",
    "Theo hình": "By shape",
    "Đếm các nhãn ghi mã cấu kiện: C1, GM-2, ĐC-4…": "Count the labels carrying an element code: C1, GM-2, DC-4…",
    "Bấm vào một hình mẫu, app đếm các hình khép kín cùng kích thước":
      "Click one sample shape; the app counts the closed shapes of the same size",
    "Trang (để trống: trang đang xem)": "Pages (blank: current page)",
    "Ví dụ: 5, 7-9": "Example: 5, 7-9",
    "Đếm": "Count",
    "Chọn hình mẫu": "Pick a sample",
    "Dừng": "Stop",
    "Chỉ đếm các mã (để trống: mọi mã)": "Only these codes (blank: all codes)",
    "Ví dụ: C, GM, ĐC": "Example: C, GM, DC",
    "Cho phép lệch kích thước": "Size tolerance",
    "Khoanh vùng: chỉ đếm những gì nằm trong vùng": "Draw an area: count only what is inside it",
    "Chỉ đếm trong vùng": "Count inside area",
    "Khoanh vùng: bỏ qua những gì nằm trong vùng, như bảng thống kê, khung tên":
      "Draw an area: skip what is inside it, such as a schedule or title block",
    "Loại trừ vùng": "Exclude area",
    "Vùng áp dụng cho mọi trang": "Areas apply to every page",
    "Xoá vùng ({n})": "Clear areas ({n})",
    "Vị trí trước": "Previous position",
    "Vị trí kế tiếp": "Next position",
    "Mã của mục đang xem": "Code of the current item",
    "Ghi lại mã vừa sửa (Enter)": "Save the edited code (Enter)",
    "Bỏ mục này": "Remove",
    "Lấy lại": "Restore",
    "Xuất Excel": "Export Excel",
    "Xuất CSV": "Export CSV",
    "Xuất bảng tổng hợp và danh sách chi tiết ra Excel": "Export the summary and the detailed list to Excel",
    "Xuất bảng tổng hợp ra CSV": "Export the summary to CSV",
    "Bấm vào một dòng để nhảy tới từng vị trí. Bấm vào ô sáng trên bản vẽ để bỏ hoặc lấy lại. Kết quả chưa được lưu vào file PDF: hãy xuất trước khi đóng.":
      "Click a row to step through its positions. Click a highlight on the drawing to remove or restore it. Results are not saved in the PDF: export them before closing.",
    "Chưa quét trang {p} — số đếm chưa gồm các trang này.": "Pages not scanned yet: {p}. The count does not include them.",
    "Trang {p}: chữ trên bản vẽ là nét, không phải chữ. Bản Lite không đọc được loại này — dùng cách đếm Theo hình, hoặc bản đầy đủ.":
      "Page {p}: the lettering is drawn as lines, not text. The Lite edition cannot read it. Count by shape instead, or use the full edition.",
    "Trang {p}: có chữ dạng nét nhưng không đọc được ({msg}).": "Page {p}: lettering drawn as lines could not be read ({msg}).",
    "Trang {p}: quá nhiều chữ dạng nét, chỉ đọc một phần — hãy coi số đếm là thiếu.":
      "Page {p}: too much lettering drawn as lines, only part was read. Treat the count as incomplete.",
    "Trang {p} không có chữ nào để đếm.": "Page {p} has no text to count.",
    "Trang {p}: quá nhiều hình, chỉ xét một phần — hãy coi số đếm là thiếu.":
      "Page {p}: too many shapes, only part was examined. Treat the count as incomplete.",
    "Bấm vào một cột (cọc, đài…) trên bản vẽ làm mẫu. Esc để thôi.": "Click one column (pile, cap…) on the drawing as the sample. Esc to cancel.",
    "Kéo chuột trên bản vẽ để khoanh vùng. Esc để thôi.": "Drag on the drawing to mark the area. Esc to cancel.",
    "tr. {p}: {n}": "p. {p}: {n}",
    "tr. {p}": "p. {p}",
    "Tổng: {n}": "Total: {n}",
    "Cần xem lại ({n})": "Needs review ({n})",
    "không đọc chắc — chưa đếm": "unclear, not counted",
    "chữ hỏng mã — chưa đếm": "broken encoding, not counted",
    "đoán — đang đếm": "guessed, counted",
    "đọc không rõ — đang đếm": "low confidence, counted",
    "Đã bỏ — bấm để lấy lại": "Removed. Click to restore",
    "bấm để bỏ": "click to remove",
    "Không đọc chắc — bấm để gõ mã": "Unclear. Click to type the code",
    "PDF quá lớn để đếm (giới hạn ~1GB).": "The PDF is too large to count (limit about 1 GB).",
    "Đang quét trang {p} ({i}/{n})…": "Scanning page {p} ({i}/{n})…",
    "Lỗi quét: {msg}": "Scan error: {msg}",
    "Không có hình khép kín ở chỗ vừa bấm. Thử bấm vào giữa cột, hoặc phóng to rồi bấm lại.":
      "No closed shape at that point. Click the middle of the column, or zoom in and try again.",
    "Hình này cùng cỡ với “{name}” đã có trong bảng.": "This shape is the same size as “{name}”, already in the table.",
    "Hình {n}": "Shape {n}",
    "{n} nhãn chưa đọc được nên chưa đếm.": "{n} labels could not be read and are not counted.",
    "Xuất bảng đếm": "Export the count",
    "Vẫn xuất": "Export anyway",
    "Trang đã đếm": "Pages counted",
    "Cách đếm": "Method",
    "Số vùng khoanh": "Areas marked",
    "Đã bỏ bằng tay": "Removed by hand",
    "Lưu ý": "Note",
    "Đây là số NHÃN trên bản vẽ. Dầm, giằng liên tục có thể có nhiều nhãn cho một cấu kiện.":
      "This is the number of LABELS on the drawing. A continuous beam can carry several labels for one element.",
    "Đã xuất bảng đếm.": "Count exported.",
    "Không xuất được: {msg}": "Export failed: {msg}",
    "Tài liệu vừa thay đổi — hãy đếm lại.": "The document has changed. Count again.",
    "Chữ trong PDF": "PDF text",
    "Chữ SHX của AutoCAD": "AutoCAD SHX text",
    "Sửa tay": "Edited by hand",
    "Hình": "Shape",
    "Tổng hợp": "Summary",
    "Chi tiết": "Details",
    "Cỡ trên giấy": "Size on paper",
    "Kích thước ghi trên nhãn": "Size on the label",
    "Số lượng": "Quantity",
    "Nguồn": "Source",
    "X trên giấy (mm)": "X on paper (mm)",
    "Y trên giấy (mm)": "Y on paper (mm)",
    "Trang {p} có ảnh quét phủ gần hết trang: chữ và hình nằm trong ảnh không được đếm.": "Page {p} is mostly a scanned image: text and shapes inside the image are not counted.",
    "{list}: OCR đọc nhãn lúc có Đ, lúc là D, đang gộp chung. Nếu bản vẽ có cả hai loại, hãy bấm từng vị trí để sửa.": "{list}: OCR read this label sometimes with a barred D and sometimes with a plain D; they are counted together. If the drawing uses both, step through the positions and fix them.",
    "Xoá hình mẫu ({n})": "Clear samples ({n})",
    "Trang {p}: {n} nhãn, {k} mã": "Page {p}: {n} labels, {k} codes",
    "Trang {p}: {n} hình": "Page {p}: {n} shapes",
    "Số trang không hợp lệ (tài liệu có {n} trang). Ví dụ: 5, 7-9": "Invalid page number (the document has {n} pages). Example: 5, 7-9",
    "{n} nhãn đọc chưa chắc nhưng đang được đếm.": "{n} labels were read with low certainty but are counted.",
    "Chỉ đếm các mã": "Codes counted",
    "mọi mã": "all codes",
    "Đã lưu ({n})": "Saved ({n})",
    "Đã lưu": "Saved",
    "So nhãn với hình, trang {p}: có chỗ lệch": "Labels vs shapes, page {p}: differences found",
    "So nhãn với hình, trang {p}: khớp": "Labels vs shapes, page {p}: they match",
    "{a} nhãn · {b} hình": "{a} labels · {b} shapes",
    "{n} hình không có nhãn ở gần": "{n} shapes with no label nearby",
    "{n} nhãn không có hình ở gần": "{n} labels with no shape nearby",
    "Mã không có hình mẫu nào ở gần: {list}. Muốn chỉ so một loại cấu kiện thì lọc mã, ví dụ: C.": "Codes with no sample shape nearby: {list}. To compare one kind of member only, filter the codes, for example: C.",
    "Lưu thành tag": "Save as tags",
    "Vẫn lưu": "Save anyway",
    "Hình không có nhãn ở gần": "Shapes with no label nearby",
    "So nhãn - hình": "Labels vs shapes",
    "Số nhãn": "Labels",
    "Số hình": "Shapes",
    "Lệch": "Difference",
    "Hạng mục": "Category",
    "Kích thước": "Size",
    "Tầng": "Floor",
    "Khu vực": "Zone",
    "Vật liệu": "Material",
    "STT": "No.",
    "Đặt tay": "Placed by hand",
    "Theo bảng thống kê": "Per schedule",
    "Các tag đếm đã lưu trong file PDF: thêm bớt điểm, gán thuộc tính, chèn bảng": "Count tags saved in the PDF: add or remove points, set properties, insert a table",
    "Ghi kết quả thành tag trong file PDF để mở lại vẫn sửa được": "Write the result into the PDF as tags you can still edit after reopening",
    "Mã mới, ví dụ C-1": "New code, e.g. C-1",
    "Bấm từng vị trí trên bản vẽ để đếm, dùng cho bản quét hoặc chỗ máy bỏ sót": "Click each position on the drawing to count it; for scans or anything the app missed",
    "Số lượng ghi trong bảng thống kê của hồ sơ; khác với số đã đếm thì app báo lệch": "The quantity in the drawing's own schedule; the app flags it when it differs from the count",
    "Bấm lên bản vẽ để thêm điểm bị sót hoặc bỏ điểm thừa": "Click the drawing to add missed points or drop extra ones",
    "Đặt bảng tổng hợp lên bản vẽ; bảng tự cập nhật mỗi khi tag thay đổi": "Place a summary table on the drawing; it updates whenever the tags change",
    "Bảng gồm tag của": "Table covers tags on",
    "Bấm vào một dòng để nhảy tới từng vị trí. Bấm vào ô sáng trên bản vẽ để bỏ hoặc lấy lại. Kết quả chỉ nằm trong file PDF sau khi bấm Lưu thành tag.": "Click a row to step through its positions. Click a highlight on the drawing to drop it or take it back. The result is stored in the PDF only after you press Save as tags.",
    "Bỏ điểm này": "Remove this point",
    "Đếm tay": "Count by hand",
    "Số theo bảng thống kê": "Quantity per schedule",
    "Thêm / bỏ điểm": "Add / remove points",
    "Xoá tag": "Delete tags",
    "Chèn bảng lên bản vẽ": "Insert table on drawing",
    "Mọi trang": "All pages",
    "Chỉ trang này": "This page only",
    "Dựng lại bảng": "Rebuild tables",
    "Tag nằm trong file PDF, Acrobat và Foxit cũng thấy. Mỗi lần sửa là một bước Ctrl+Z. Nhớ lưu file.": "Tags live in the PDF, so Acrobat and Foxit show them too. Each edit is one Ctrl+Z step. Remember to save the file.",
    "Không vẽ được bảng.": "Could not draw the table.",
    "Đếm trên trang {p}": "Counted on page {p}",
    "Tài liệu vừa thay đổi, hãy thử lại.": "The document just changed, please try again.",
    "Không ghi được tag: {msg}": "Could not write the tags: {msg}",
    "Bảng đếm cấu kiện: {n}": "Member count table: {n}",
    "Không đọc được tag trong file này.": "Could not read the tags in this file.",
    "Trên các trang này đã có tag cùng mã, trong đó {n} điểm không xuất hiện ở lần đếm này. Điểm đặt tay luôn được giữ.": "These pages already have tags with the same code, and {n} of their points are not in this count. Points placed by hand are always kept.",
    "Giữ điểm cũ, thêm điểm mới": "Keep old points, add new ones",
    "Thay bằng lần đếm này": "Replace with this count",
    "Các điểm này đã có trong tag, không có gì mới để lưu.": "These points are already tagged; nothing new to save.",
    "Đã thêm {n} điểm vào tag. Nhớ lưu file PDF (Ctrl+S).": "Added {n} points to the tags. Remember to save the PDF (Ctrl+S).",
    "{n} vị trí nằm ngay cạnh, hoặc lồng trong, cấu kiện đã đếm ({list}). Nếu là cùng một cấu kiện, chúng sẽ bị cộng hai lần.": "{n} positions are right next to, or nested in, members already counted ({list}). If they are the same members, they will be counted twice.",
    "Có thể đếm trùng": "Possible double count",
    "Vẫn ghi": "Write anyway",
    "Mã không được để trống.": "The code cannot be empty.",
    "Số theo bảng thống kê phải là số nguyên, hoặc để trống.": "The quantity per schedule must be a whole number, or empty.",
    "Trên cùng trang đã có tag {list}. Gộp làm một?": "The same page already has the tag {list}. Merge them?",
    "Gộp tag": "Merge tags",
    "Gộp": "Merge",
    "Đã sửa {n} tag.": "{n} tags updated.",
    "Xoá {n} tag với {k} điểm khỏi file PDF? Có thể hoàn tác bằng Ctrl+Z.": "Delete {n} tags with {k} points from the PDF? You can undo this with Ctrl+Z.",
    "Bỏ {n} thay đổi vừa đánh dấu?": "Discard the {n} changes you just marked?",
    "Tiếp tục đánh dấu": "Keep marking",
    "Gõ mã cần đếm trước đã.": "Type the code to count first.",
    "Không đọc được tag trong file này: {msg}": "Could not read the tags in this file: {msg}",
    "Trang {p}: có {n} tag không đọc được (hỏng, hoặc do bản Nabu mới hơn ghi). Chúng không được cộng và được giữ nguyên trong file.": "Page {p}: {n} tags could not be read (damaged, or written by a newer Nabu). They are not counted and are left untouched in the file.",
    "Bảng ở trang {p} không còn khớp với tag (trang bị xoá, thêm, sắp lại, hoặc bảng quá lớn). Bấm “Dựng lại bảng”.": "The table on page {p} no longer matches the tags (pages were deleted, added or reordered, or the table is too large). Press “Rebuild tables”.",
    "{list}: hình của tag đã bị phần mềm khác dời đi, không còn nằm đúng điểm đếm.": "{list}: another program moved the tag's drawing, so it no longer sits on the counted points.",
    "{list}: có điểm nằm ngoài phần trang nhìn thấy (trang đã bị cắt) nhưng vẫn đang được cộng.": "{list}: some points are outside the visible page (it was cropped) but are still counted.",
    "Lệch với bảng thống kê: {list}": "Differs from the schedule: {list}",
    "Đang ghi vào PDF…": "Writing to the PDF…",
    "Bấm lên bản vẽ để thêm điểm {name}, bấm vào điểm đã có để bỏ. Ctrl+Z: lùi một điểm.": "Click the drawing to add {name} points; click an existing point to drop it. Ctrl+Z: back one point.",
    "Bấm lên bản vẽ vào chỗ đặt góc trên bên trái của bảng. Esc để thôi.": "Click the drawing where the table's top-left corner should go. Esc to cancel.",
    "Đang đọc tag trong file…": "Reading the tags in this file…",
    "File này chưa có tag. Đếm Theo nhãn hoặc Theo hình rồi bấm “Lưu thành tag”, hoặc đếm tay bên dưới.": "This file has no tags yet. Count by label or by shape and press “Save as tags”, or count by hand below.",
    "Đang chọn: {k} · Tổng: {n}": "Selected: {k} · Total: {n}",
    "Bỏ chọn tất cả": "Clear selection",
    "Xong ({n})": "Done ({n})",
    "Bảng ở trang {p}": "Table on page {p}",
    "chỉ trang đó": "that page only",
    "mọi trang": "all pages",
    "Dời": "Move",
    "(nhiều giá trị)": "(several values)",
    "Cột": "Column",
    "Cọc": "Pile",
    "Đài móng": "Pile cap",
    "Móng": "Footing",
    "Dầm": "Beam",
    "Giằng": "Tie beam",
    "Sàn": "Slab",
    "Vách": "Wall",
    "Sửa {n} tag đang chọn — chỉ ô nào bạn sửa mới được ghi": "Editing {n} selected tags — only the boxes you change are written",
    "Điểm mới — bấm để bỏ": "New point — click to drop it",
    "Nguồn số liệu": "Data source",
    "Tag đã lưu trong file PDF": "Tags saved in the PDF",
    "Trang có tag": "Pages with tags",
    "Mã đếm theo nhãn là số NHÃN trên bản vẽ. Dầm, giằng liên tục có thể có nhiều nhãn cho một cấu kiện.": "Codes counted by label are the number of LABELS on the drawing. Continuous beams may carry several labels per member.",
    "Tag đếm": "Count tag",
    "Bảng đếm": "Count table",
    "Bấm Xong để ghi phần vừa đánh dấu trước đã.": "Press Done to write the points you just marked first.",
    "Tài liệu vừa thay đổi nên {n} điểm chưa ghi đã bị bỏ, hãy đánh dấu lại.": "The document just changed, so {n} unsaved points were dropped. Please mark them again.",
    "Bảng quá lớn so với trang. Hãy chèn bảng “Chỉ trang này”, hoặc đặt ở trang khổ lớn hơn.": "The table is too large for the page. Insert a “This page only” table, or place it on a larger page.",
    "Đã ghi tag nhưng chưa cập nhật được bảng trên bản vẽ: {msg}": "Tags were written, but the table on the drawing could not be updated: {msg}",
    "Đã ghi tag nhưng chưa vẽ lại được trang: {msg}": "Tags were written, but the page could not be redrawn: {msg}",
    "Đã cập nhật tag. Nhớ lưu file PDF (Ctrl+S).": "Tags updated. Remember to save the PDF (Ctrl+S).",
    "{n} vị trí này đang thuộc tag khác ({list}). Chuyển sang mã mới? Mỗi vị trí chỉ được đếm một lần.": "{n} of these positions already belong to other tags ({list}). Move them to the new code? Each position is counted only once.",
    "Đổi mã của điểm đã lưu": "Change the code of saved points",
    "Chuyển": "Move",
    "Giá trị khác nhau sẽ lấy theo tag được giữ, bỏ: {list}": "Where values differ, the kept tag wins. Dropped: {list}",
    "Tài liệu đích đang đánh dấu điểm đếm dở.": "The target document has count points not yet written.",
    "Trang có vùng bôi đen sẽ thành ảnh: {n} tag, bảng đếm và tỷ lệ trên đó sẽ không sửa được và không còn được cộng nữa.": "Pages with redactions become pictures: {n} count tags, tables and scales on them can no longer be edited or counted.",
    "Vẫn áp dụng": "Apply anyway",
    "Quay lại": "Go back",
    "Chưa áp dụng vùng bôi đen.": "The redaction was not applied.",
    "vùng sàn chồng lên vùng khác cùng tầng": "slab area overlaps another one on the same floor",
    "Sàn: diện tích trong đường bao trừ các lỗ đã vẽ, không trừ cột và dầm.": "Slabs: area inside the outline minus the drawn openings; columns and beams are not deducted.",
    "Cột tính đến mặt sàn mà sàn tính đủ diện tích: phần cột trong chiều dày sàn bị tính hai lần.": "Columns run to the slab top while slabs take the full area: the column part inside the slab is counted twice.",
    "Cột, vách tính đến mặt sàn mà sàn tính đủ diện tích: phần cột, vách trong chiều dày sàn bị tính hai lần.": "Columns and walls run to the slab top while slabs take the full area: their part inside the slab is counted twice.",
    "Vẽ vùng": "Drawn area",
    "Phần": "Part",
    "Diện tích (m²)": "Area (m²)",
    "Chu vi (m)": "Perimeter (m)",
    "Chiều dày (mm)": "Thickness (mm)",
    "Đường bao": "Outline",
    "Trừ lỗ {n}": "Less opening {n}",
    "Trừ sàn khác nằm trong": "Less another slab inside",
    "S1": "S1",
    "Tầng 2": "Floor 2",
    "Đo sàn": "Measure slabs",
    "Mã sàn": "Slab mark",
    "Vẽ bao sàn": "Draw slab outline",
    "Bấm từng góc của sàn trên bản vẽ; vẽ thêm một hình bên trong để trừ lỗ": "Click each corner of the slab on the drawing; draw another shape inside to deduct an opening",
    "Vẽ đến mép ngoài dầm, trừ mọi lỗ, không trừ cột. Chỗ sàn dày khác thì vẽ thêm một sàn mã khác đè lên, app tự trừ khỏi sàn chính.": "Draw to the outer face of the beams, deduct every opening, not the columns. Where the slab has another thickness, draw one more slab with another mark on top; it is deducted from the main slab.",
    "Khép hình": "Close shape",
    "Lùi một bước": "Step back",
    "Bỏ lỗ cuối": "Remove last opening",
    "Bỏ vùng này": "Remove this area",
    // Sửa từng góc của sàn đã vẽ (BI-154).
    "Sửa góc": "Edit corners",
    "Dời, thêm hoặc bỏ từng góc của sàn này trên bản vẽ": "Move, add or remove corners of this slab on the drawing",
    "Bỏ góc này": "Remove this corner",
    "Bấm vào một góc trước, rồi bấm nút này hoặc phím Delete": "Click a corner first, then this button or the Delete key",
    "Bấm vào góc cần dời của sàn {name}, hoặc bấm lên cạnh để thêm góc. Hết thì bấm Xong.": "Click the corner of slab {name} to move, or click an edge to add a corner. Click Done when finished.",
    "Bấm chỗ đặt góc mới. Esc: thôi.": "Click where the new corner goes. Esc: cancel.",
    "Bấm chỗ mới của góc này, hoặc phím Delete để bỏ góc. Esc: giữ nguyên.": "Click the new position of this corner, or press Delete to remove it. Esc: leave it as is.",
    "Góc này chung của {n} hình, sẽ dời cùng nhau.": "This corner is shared by {n} shapes; they move together.",
    "Bấm vào một góc của sàn để dời, hoặc bấm lên cạnh để thêm góc.": "Click a corner of the slab to move it, or click an edge to add a corner.",
    "Đặt ở đó thì đường bao tự cắt hoặc tự chạm.": "There the outline would cross or touch itself.",
    "Đặt ở đó thì lỗ không còn nằm gọn trong sàn.": "There an opening would no longer lie fully inside the slab.",
    "Đặt ở đó thì hai hình của sàn này chồng lên nhau.": "There two shapes of this slab would overlap.",
    "Đặt ở đó thì chồng một phần lên sàn {name} cùng tầng. Nếu cả cạnh chung dời đi thì sửa sàn {name} trước.": "There it would partly overlap slab {name} on the same floor. If the shared edge moves, edit slab {name} first.",
    "Hình chỉ còn ba góc nên không bỏ được góc nào.": "The shape has only three corners left, so none can be removed.",
    "Đã thêm góc.": "Corner added.",
    "Đã dời góc.": "Corner moved.",
    "Đã bỏ góc.": "Corner removed.",
    "Sàn {name} kề bên vẫn giữ cạnh cũ: nếu cạnh chung dời đi thì sửa cả sàn đó.": "The adjacent slab {name} keeps its old edge: if the shared edge moves, edit that slab too.",
    "Chỗ này không bắt được vào nét vẽ nào.": "This point did not snap to any drawn line.",
    "Đã sửa hình sàn {name}. Nhớ lưu file PDF (Ctrl+S).": "Shape of slab {name} updated. Remember to save the PDF (Ctrl+S).",
    "Bỏ các góc vừa sửa?": "Discard the corner edits?",
    "Sửa tiếp": "Keep editing",
    "Vẽ thêm vùng hoặc lỗ": "Draw more areas or openings",
    "Gõ mã sàn trước đã, ví dụ S1.": "Type the slab mark first, for example S1.",
    "Chiều dày sàn tính bằng mm, từ 50 đến 3000, ví dụ 120.": "Slab thickness is in mm, from 50 to 3000, for example 120.",
    "nằm đè lên một sàn khác mà một bên chưa khai tầng": "lies on another slab while one of the two has no floor",
    "Đang vẽ ở trang {p}, hãy bấm trên trang đó.": "You are drawing on page {p}; click on that page.",
    "Hình này chồng một phần lên hình đã vẽ. Hãy lùi lại và bắt đúng cạnh chung.": "This shape partly overlaps a drawn one. Step back and snap to the shared edge.",
    "Hình này bao trùm một hình đã vẽ. Hãy vẽ sàn lớn trước, rồi mới vẽ lỗ hoặc sàn nhỏ bên trong.": "This shape surrounds a drawn one. Draw the large slab first, then the openings or smaller slabs inside.",
    "Hình này trùng với hình đã vẽ.": "This shape is the same as a drawn one.",
    "Cần ít nhất ba góc.": "At least three corners are needed.",
    "Đường bao tự cắt hoặc tự chạm. Hãy lùi lại (Ctrl+Z) và bấm các góc lần lượt đi vòng quanh.": "The outline crosses or touches itself. Step back (Ctrl+Z) and click the corners in order around the slab.",
    "Hình này chồng một phần lên sàn {name} cùng tầng. Hãy lùi lại và bắt đúng cạnh chung.": "This shape partly overlaps slab {name} on the same floor. Step back and snap to the shared edge.",
    "Đã khép đường bao.": "Outline closed.",
    "Đã trừ lỗ.": "Opening deducted.",
    "Hình đang vẽ chưa khép. Bấm vào góc đầu tiên để khép, hoặc Ctrl+Z để lùi.": "The shape is still open. Click its first corner to close it, or press Ctrl+Z to step back.",
    "Đã ghi sàn {name}. Nhớ lưu file PDF (Ctrl+S).": "Slab {name} written. Remember to save the PDF (Ctrl+S).",
    "Bỏ phần vừa vẽ?": "Discard what you just drew?",
    "Vẽ tiếp": "Keep drawing",
    "Bấm góc kế tiếp, đi vòng quanh. Ctrl+Z: lùi một bước.": "Click the next corner, going around. Ctrl+Z: step back.",
    "Bấm góc kế tiếp; bấm lại góc đầu hoặc Enter để khép hình.": "Click the next corner; click the first corner again or press Enter to close the shape.",
    "Vẽ một hình trong sàn để trừ lỗ, ngoài sàn để thêm vùng. Hết thì bấm Xong.": "Draw a shape inside the slab to deduct an opening, outside to add an area. Click Done when finished.",
    "Trang {p}: bấm từng góc của đường bao sàn {name}.": "Page {p}: click each corner of the outline of slab {name}.",
    "Trang này chưa đặt tỷ lệ: vẽ được, nhưng chưa ra m² và m³.": "This page has no scale yet: you can draw, but there is no m² or m³.",
    "Cạnh vừa vẽ: {v}": "Last edge: {v}",
    "lỗ {v}": "opening {v}",
    "sàn khác {v}": "other slab {v}",
    "Hình {n}: ": "Shape {n}: ",
    "bao {a} m², chu vi {p} m": "outline {a} m², perimeter {p} m",
    "trừ {list}": "less {list}",
    "dày {h} mm": "{h} mm thick",
    "Tài liệu vừa thay đổi nên phần đang vẽ chưa ghi đã bị bỏ, hãy vẽ lại.": "The document changed, so the drawing not yet written was dropped. Please draw it again.",
    "Vẽ đoạn": "Drawn span",
    "Đo dầm": "Measure beams",
    "Mã dầm": "Beam mark",
    "D2-1": "D2-1",
    "220x450": "220x450",
    "Rộng x cao (mm)": "Width x depth (mm)",
    "Sàn trên dầm dày (mm)": "Slab thickness on beam (mm)",
    "Phần dầm nằm trong chiều dày sàn đã tính ở sàn. Dầm không nằm dưới sàn thì gõ 0": "The part of the beam within the slab thickness is already counted with the slab. Type 0 for a beam with no slab on it",
    "Vẽ dầm": "Draw beam",
    "Bấm hai đầu từng nhịp trên bản vẽ, dọc theo một mép dầm": "Click both ends of each span on the drawing, along one edge of the beam",
    "Mỗi nhịp bấm hai đầu trên cùng một mép dầm, từ mặt cột tới mặt cột. Dầm gác lên dầm khác thì dừng ở mặt dầm đó; hai dầm cắt nhau thì dầm cao hơn chạy suốt.": "Click both ends of each span on the same beam edge, from column face to column face. A beam resting on another stops at that beam's face; where two beams cross, the deeper one runs through.",
    "Bỏ nhịp này": "Remove this span",
    "Vẽ thêm nhịp": "Draw more spans",
    "Chiều dài × rộng × cao": "Length × width × depth",
    "Dòng này chưa đúng hoặc bị trùng: {line}. Mỗi dòng một loại cửa tính bằng mm, ví dụ: D1 = 900x2200": "This line is wrong or repeated: {line}. One opening type per line, in mm, for example: D1 = 900x2200",
    "Cửa đang được trừ thì chưa bỏ khỏi danh mục được: {list}. Hãy bỏ ở diện vách, tường đó trước.": "These openings are still deducted somewhere, so they cannot leave the list yet: {list}. Remove them from those walls first.",
    "Kích thước cửa đổi ở {n} diện vách, tường, m² và m³ sẽ tính lại: {list}": "Opening sizes change on {n} walls and their m² and m³ will be recalculated: {list}",
    "Sửa kích thước cửa": "Change opening sizes",
    "Sửa": "Change",
    "Đã ghi danh mục cửa.": "Opening list written.",
    "Danh mục cửa ({n})": "Openings ({n})",
    "chưa trừ ở đâu": "not deducted anywhere",
    "Cùng một mã cửa mà có nhiều kích thước, hãy ghi lại Danh mục cửa: {list}": "The same opening mark has several sizes. Please write the opening list again: {list}",
    "Vách: (tổng dài theo tim × cao − diện tích cửa) × dày; số lượng là số đoạn vách.": "Walls: (total centreline length × height − opening area) × thickness; the count is the number of wall runs.",
    "Bê tông vách": "Wall concrete",
    "Bê tông vách tính đến mặt sàn.": "Wall concrete runs to the slab top.",
    "Bê tông vách tính đến đáy sàn: đã trừ chiều dày sàn ở từng tầng.": "Wall concrete runs to the slab soffit: slab thickness deducted at each floor.",
    "Ván khuôn vách": "Wall formwork",
    "Hai mặt đã trừ cửa; hai má và đáy lanh tô của cửa ở cột riêng; chưa kể hai đầu vách và mép sàn trong lòng giếng thang.": "Both faces less openings; opening jambs and lintel soffits in their own column; wall ends and slab edges inside shafts not included.",
    "Trang {p} chưa có tỷ lệ. Hãy đặt tỷ lệ trang trước khi đo dầm, vách, tường.": "Page {p} has no scale. Set the page scale before measuring beams or walls.",
    "Chưa có bề dày. Hãy nhập bề dày rồi vẽ thêm đoạn.": "No thickness entered. Enter it before drawing more runs.",
    "Chưa rõ {what} cao bao nhiêu: {why}.": "The {what} height is not known: {why}.",
    "Gõ mã vách trước đã, ví dụ V1.": "Type the wall mark first, for example V1.",
    "Điểm này lệch khỏi mép đang đi chưa tới một bề dày, có thể là mép bên kia. Hãy bấm đúng mép đang đi; chỗ xiên hoặc giật bậc thật thì giữ Shift khi bấm.": "This point is off the edge you are following by less than one wall thickness, so it may be the opposite edge. Click on the same edge; for a truly skewed or stepped wall hold Shift while clicking.",
    "Hai điểm quá gần nhau so với bề dày nên không rõ hướng. Hãy phóng to và bấm vào đầu nét, hoặc giữ Shift khi bấm.": "The two points are too close for this wall thickness to tell the direction. Zoom in and click a line end, or hold Shift while clicking.",
    "Bề dày đã khai không vừa với đường này: có đoạn ngắn hơn bề dày ở góc, hoặc nó tự đè lên mình. Hãy bấm mép bên kia, hoặc lùi lại (Ctrl+Z) để vẽ lại.": "The thickness does not fit this line: a leg at a corner is shorter than the thickness, or the wall overlaps itself. Click the other side, or step back (Ctrl+Z) and redraw.",
    "Đoạn này đè lên {what} {name} đã vẽ. Chỗ {what} này gác vào {what} kia thì dừng ở mặt; ở góc thì vẽ liền một đường.": "This run lies on {what} {name} already drawn. Where one {what} meets another, stop at its face; draw a corner as one continuous line.",
    "Đoạn {what} {v} theo tim.": "This {what} run is {v} along the centreline.",
    "Đã nhận, nhưng trên bản vẽ hai mép cách nhau {d} mm, khác bề dày đã khai {th} mm.": "Accepted, but the two edges are {d} mm apart on the drawing, not the {th} mm thickness entered.",
    "Còn thiếu một cú bấm vào mép bên kia của {what}. Bấm nốt, hoặc Ctrl+Z để lùi.": "One more click on the opposite edge of the {what} is needed. Click it, or press Ctrl+Z to step back.",
    "Đoạn {what} đang vẽ chưa xong. Bấm lại điểm cuối để kết thúc, hoặc Ctrl+Z để lùi.": "The {what} run is not finished. Click the last point again to end it, or press Ctrl+Z to step back.",
    "Bấm vào mép bên kia của {what}, để biết thân {what} nằm bên nào.": "Click the opposite edge of the {what}, to show which side it is on.",
    "Bấm góc kế tiếp trên cùng mép. Bấm lại điểm cuối để hết đoạn, bấm lại điểm đầu nếu {what} khép kín.": "Click the next corner on the same edge. Click the last point again to end the run, or the first point if the {what} closes on itself.",
    "Bấm điểm kế tiếp dọc theo cùng một mép {what}, đi liền qua ô cửa.": "Click the next point along the same {what} edge, straight past openings.",
    "Bấm đoạn kế tiếp của {what} {name}. Hết thì bấm Xong.": "Click the next run of {what} {name}. Click Done when finished.",
    "Trang {p}: bấm điểm đầu của {what} {name}, trên một mép {what}.": "Page {p}: click the start of {what} {name}, on one {what} edge.",
    "{n} đoạn có điểm không bắt được vào nét vẽ.": "{n} runs have points not snapped to the drawing.",
    "{n} đoạn, dài theo tim: {list} m": "{n} runs, centreline length: {list} m",
    "Một mặt: {a} m²": "One face: {a} m²",
    "cửa {s} m²": "openings {s} m²",
    "Ván khuôn: hai mặt {a} m²": "Formwork: both faces {a} m²",
    "má cửa và lanh tô {b} m²": "jambs and lintels {b} m²",
    "chưa kể hai đầu vách": "wall ends not included",
    "chưa nhập bề dày": "no thickness entered",
    "vách đè lên vách khác cùng chỗ": "the wall overlaps another wall",
    "vách đè lên vách khác mà một bên chưa khai tầng": "the wall overlaps another wall and one of them has no floor",
    "bề dày vách không vừa với đường đã vẽ": "the wall thickness does not fit the drawn line",
    "có cửa cao hơn hoặc rộng hơn vách, hoặc quá nhiều cửa cho diện vách này": "an opening is taller or wider than the wall, or there are too many openings for it",
    "Cửa sau khi gộp: {list}": "Openings after merging: {list}",
    "{name} vẫn đang trừ: {list}. Cái nào nằm ở đoạn vừa bỏ thì sửa lại ở ô Cửa hoặc ô Bê tông trong tường.": "{name} still deducts: {list}. If any were in the run just removed, correct the openings or the concrete-in-wall box.",
    "Vẽ vách": "Draw wall",
    "Trục, vị trí": "Grid, location",
    "Dài theo tim từng đoạn (m)": "Centreline length of each run (m)",
    "Dày (m)": "Thickness (m)",
    "Một mặt chưa trừ cửa (m²)": "One face, openings not deducted (m²)",
    "Trừ cửa (m²)": "Openings deducted (m²)",
    "Một mặt (m²)": "One face (m²)",
    "Ván khuôn hai mặt (m²)": "Formwork, both faces (m²)",
    "Ván khuôn má cửa, lanh tô (m²)": "Formwork, jambs and lintels (m²)",
    "Cửa": "Openings",
    "Mã cửa": "Opening mark",
    "Rộng (mm)": "Width (mm)",
    "Cao (mm)": "Height (mm)",
    "Mã vách": "Wall mark",
    "Số cửa": "Openings count",
    "Diện tích trừ (m²)": "Area deducted (m²)",
    "Bê tông trừ (m³)": "Concrete deducted (m³)",
    "Đã nhận, nhưng {what} lấn vào cột {name} đã đếm: phần chung bị tính hai lần. Hãy dừng ở mặt cột.": "Accepted, but the {what} runs into column {name} already counted: the shared part is counted twice. Stop at the column face.",
    "Đã nhận, nhưng dầm {name} chạy vào trong thân vách này: phần chung bị tính hai lần. Dầm thì dừng ở mặt vách.": "Accepted, but beam {name} runs inside this wall: the shared part is counted twice. Stop the beam at the wall face.",
    "Bề dày tính bằng mm, từ 50 đến 3000, ví dụ 200.": "Thickness is in mm, from 50 to 3000, for example 200.",
    "Chưa hiểu phần này: {bad}. Mỗi loại cửa gõ mã, rộng x cao, số lượng, ví dụ D1 900x2200 x2; mã không có khoảng trắng.": "This part is not clear: {bad}. For each opening type its mark, width x height and count, for example D1 900x2200 x2; the mark has no spaces.",
    "Chưa biết kích thước cửa {bad}. Lần đầu dùng thì gõ kèm rộng x cao, ví dụ D1 900x2200 x2.": "The size of opening {bad} is not known. The first time, type its width x height too, for example D1 900x2200 x2.",
    "Kích thước cửa tính bằng mm, từ 100 đến 20000: {bad}": "Opening sizes are in mm, from 100 to 20000: {bad}",
    "Cửa {bad} đã khai là {was}. Muốn đổi kích thước thì sửa ở Danh mục cửa.": "Opening {bad} is already listed as {was}. Change its size in the opening list.",
    "Vách lấn vào cột đã đếm, phần chung bị tính hai lần: {list}": "Walls run into columns already counted, so the shared part is counted twice: {list}",
    "Dầm chạy vào trong thân vách, phần chung bị tính hai lần: {list}": "Beams run inside walls, so the shared part is counted twice: {list}",
    "Đã ghi {what} {name}. Có cửa thì nhập ở ô Cửa. Nhớ lưu file PDF (Ctrl+S).": "The {what} {name} is written. Enter any openings in the openings box. Remember to save the PDF (Ctrl+S).",
    "Mỗi đoạn cần ít nhất hai điểm.": "Each run needs at least two points.",
    "Cũng có thể bấm lại điểm cuối, hoặc nhấn Enter": "You can also click the last point again, or press Enter",
    "V1": "V1",
    "Mỗi diện vách ở một trục là một dòng riêng, có cửa riêng": "Each wall on its own grid line is a separate row with its own openings",
    "Trục A, 1-3": "Grid A, 1-3",
    "0,000": "0.000",
    "+3,600": "+3.600",
    "Dùng khi không có cao độ. App tính đúng số đã gõ, không trừ sàn": "Use when levels are not known. The number is used as typed, with no slab deducted",
    "Bấm từng điểm dọc theo một mép vách, bấm lại điểm cuối, rồi bấm vào mép bên kia": "Click points along one wall edge, click the last point again, then click the opposite edge",
    "D1 = 900x2200": "D1 = 900x2200",
    "Mỗi loại gồm mã, rộng x cao và số lượng, cách nhau bằng dấu chấm phẩy. Cửa đã khai thì chỉ cần mã và số lượng": "Each type has a mark, width x height and count, separated by semicolons. For a listed opening the mark and count are enough",
    "Hết đoạn": "End run",
    "Bỏ đoạn này": "Remove this run",
    "Chỉ bắt nét của lớp": "Snap only to layer",
    "Chỉ đầu nét và giao điểm của lớp này mới hút con trỏ, nên không bắt nhầm nét gạch chéo hay đường kích thước": "Only line ends and crossings on this layer attract the pointer, so hatching and dimension lines are not picked by mistake",
    "Tất cả nét vẽ": "All lines",
    "Bản vẽ có lớp CAD: chọn lớp nét của {what} ở ô bên dưới để không bắt nhầm nét khác.": "This drawing has CAD layers: choose the {what} layer below so other lines are not picked by mistake.",
    "Chỗ này có nhiều đầu nét hoặc giao điểm sát nhau. Hãy phóng to rồi bấm lại, hoặc chọn đúng lớp ở ô Chỉ bắt nét của lớp.": "Several line ends or crossings are close together here. Zoom in and click again, or choose the right layer in Snap only to layer.",
    "vách": "wall",
    "tường": "masonry wall",
    "Tường xây": "Masonry wall",
    "T220": "T220",
    "Đo tường xây": "Measure masonry walls",
    "Mã tường": "Wall mark",
    "Dày (mm)": "Thickness (mm)",
    "Loại gạch": "Brick type",
    "Gạch đặc": "Solid brick",
    "Mỗi loại gạch là một đầu mục riêng": "Each brick type is a separate item",
    "Mỗi diện tường ở một trục là một dòng riêng, có cửa riêng": "Each wall on its own grid line is a separate row with its own openings",
    "Dầm hoặc sàn phía trên (mm)": "Beam or slab above (mm)",
    "Chiều cao dầm hoặc chiều dày sàn ngay trên diện tường này. Tường không chạm dầm, sàn thì gõ 0": "Beam depth or slab thickness right above this wall. Type 0 if the wall does not reach a beam or slab",
    "Dùng khi không có cao độ, ví dụ tường lan can. Đã là chiều cao xây thì để trống ô dầm hoặc sàn phía trên": "Use when there are no levels, for example a parapet. If this is already the built height, leave the beam or slab box empty",
    "Bấm từng điểm dọc theo một mép tường, bấm lại điểm cuối, rồi bấm vào mép bên kia": "Click points along one wall edge, click the last point again, then click the opposite edge",
    "Bấm từng điểm dọc theo một mép, bấm lại điểm cuối, rồi bấm vào mép bên kia": "Click points along one edge, click the last point again, then click the opposite edge",
    "Vẽ tường": "Draw masonry wall",
    "Vẽ như vách: bấm dọc một mép, đi liền qua ô cửa, dừng ở mặt cột. Tường dưới dầm và tường dưới sàn là hai diện, vẽ riêng. Cửa, lanh tô, bổ trụ, giằng nhập sau khi vẽ xong.": "Draw it like a concrete wall: click along one edge, straight past openings, and stop at column faces. A wall under a beam and a wall under a slab are two walls, drawn separately. Enter openings, lintels, piers and ties after drawing.",
    "Khối xây": "Masonry",
    "Cửa trên tường này": "Openings in this wall",
    "Bê tông trong tường": "Concrete in the wall",
    "Lanh tô, bổ trụ, giằng: mã, rộng x cao nhìn trên mặt tường và số lượng. Phần này trừ khỏi khối xây; tách riêng hay cộng vào tổng bê tông thì chọn ở dưới các dòng tổng": "Lintels, piers and ties: mark, width x height as seen on the wall face, and count. Deducted from the masonry; choose below the totals whether to keep them separate or add them to total concrete",
    "Gõ mã tường trước đã, ví dụ T220.": "Type the wall mark first, for example T220.",
    "Gõ chiều cao dầm hoặc chiều dày sàn ngay trên tường, tính bằng mm, từ 50 đến 3000, ví dụ 450 hoặc 120. Tường không chạm dầm, sàn thì gõ 0.": "Type the beam depth or slab thickness right above the wall in mm, from 50 to 3000, for example 450 or 120. Type 0 if the wall does not reach a beam or slab.",
    "Dầm hoặc sàn phía trên phải thấp hơn chiều cao tường.": "The beam or slab above must be less than the wall height.",
    "Đã nhận, nhưng tường lấn vào vách bê tông {name}: phần chung bị tính hai lần. Tường thì dừng ở mặt vách.": "Accepted, but the masonry runs into concrete wall {name}: the shared part is counted twice. Stop the masonry at the concrete face.",
    "Đã nhận, nhưng tường chạy qua cao độ {name}: app chỉ trừ dầm, sàn ở đỉnh tường. Tường cao nhiều tầng thì vẽ từng tầng.": "Accepted, but the wall passes level {name}: only the beam or slab at its top is deducted. Draw a multi-floor wall one floor at a time.",
    "bê tông trong tường {s} m²": "concrete in wall {s} m²",
    "Hai mặt: {a} m², chưa kể má cửa": "Both faces: {a} m², opening reveals not included",
    "tường đè lên tường khác cùng chỗ": "the masonry wall overlaps another",
    "tường đè lên tường khác mà một bên chưa khai tầng": "the masonry wall overlaps another and one of them has no floor",
    "bề dày tường không vừa với đường đã vẽ": "the masonry thickness does not fit the drawn line",
    "chưa nhập dầm hoặc sàn phía trên tường": "no beam or slab above the wall entered",
    "dầm hoặc sàn phía trên không thấp hơn chiều cao tường": "the beam or slab above is not less than the wall height",
    "có cửa hoặc bê tông trong tường cao hơn hay rộng hơn tường, hoặc quá nhiều cho diện tường này": "an opening or concrete item is taller or wider than the wall, or there are too many for it",
    "Chưa tính khối xây cho {n} đoạn tường.": "Masonry not calculated for {n} wall runs.",
    "Khối lượng làm tròn từng dòng đến 0,001 m³ rồi cộng.": "Volumes are rounded per row to 0.001 m³, then added.",
    "Khối xây (m³)": "Masonry (m³)",
    "Tường xây: (tổng dài theo tim × cao đến đáy dầm hoặc sàn phía trên − cửa − lanh tô, bổ trụ, giằng) × dày; không cộng vào bê tông. Số lượng là số đoạn tường.": "Masonry walls: (total centreline length × height to the underside of the beam or slab above − openings − lintels, piers and ties) × thickness; not added to concrete. The count is the number of wall runs.",
    "không tính": "not calculated",
    "Cao đến đáy dầm, sàn (m)": "Height to beam or slab soffit (m)",
    "Một mặt chưa trừ (m²)": "One face, gross (m²)",
    "Trừ bê tông trong tường (m²)": "Concrete in wall deducted (m²)",
    "Hai mặt (m²)": "Both faces (m²)",
    "Bê tông trong tường (m³)": "Concrete in wall (m³)",
    "Tường theo loại": "Masonry by type",
    "Mã vách, tường": "Wall mark",
    "Khối xây trừ (m³)": "Masonry deducted (m³)",
    "Chưa hiểu phần này: {bad}. Mỗi loại gõ mã, rộng x cao nhìn trên mặt tường, số lượng, ví dụ LT1 1300x100 x2; mã không có khoảng trắng.": "Cannot read this part: {bad}. For each item type a mark, width x height as seen on the wall face, and a count, for example LT1 1300x100 x2; no spaces in the mark.",
    "Chưa rõ kích thước {bad}: chưa gõ lần nào, hoặc các tường đang ghi khác nhau. Hãy gõ kèm rộng x cao, ví dụ LT1 1300x100 x2.": "The size of {bad} is not clear: it has not been entered yet, or walls have different sizes for it. Add width x height, for example LT1 1300x100 x2.",
    "Bê tông trong tường sau khi gộp: {list}": "Concrete in the wall after merging: {list}",
    "Dầm hoặc sàn phía trên tường khác với số khai ở cao độ tầng, hãy xem lại: {list}": "The beam or slab above these walls differs from the floor levels, please check: {list}",
    "Kích thước tính bằng mm, từ 50 đến 20000: {bad}": "Sizes are in mm, from 50 to 20000: {bad}",
    "Chưa tính tường xây, {why}: {list}": "Masonry not calculated, {why}: {list}",
    "Tường xây lấn vào cột đã đếm, phần chung bị tính hai lần: {list}": "Masonry walls run into columns already counted, so the shared part is counted twice: {list}",
    "Tường xây lấn vào vách bê tông, phần chung bị tính hai lần: {list}": "Masonry walls run into concrete walls, so the shared part is counted twice: {list}",
    "Tường xây chạy qua cao độ của một tầng, dầm và sàn ở tầng đó chưa được trừ: {list}": "Masonry walls pass a floor level whose beam and slab are not deducted: {list}",
    "Tường xây: {v} m³, một mặt {a} m²": "Masonry: {v} m³, one face {a} m²",
    "chưa tính {n} đoạn tường": "{n} wall runs not calculated",
    "đã tính {a} đoạn, chưa tính {b}, không tính {c}": "{a} runs calculated, {b} not yet, {c} excluded",
    "Các file chọn khác nhau về bê tông lanh tô, bổ trụ, giằng: nay đều cộng vào tổng bê tông.": "The files differ on lintel, pier and tie concrete: all of it is now added to total concrete.",
    "Các file chọn khác nhau về bê tông lanh tô, bổ trụ, giằng: nay đều tách riêng khỏi tổng bê tông.": "The files differ on lintel, pier and tie concrete: all of it is now kept separate from total concrete.",
    "Mặt trát hoặc chiều cao trát khai khác nhau nên phần trát để trống, gộp xong hãy khai lại.": "The plaster faces or heights differ, so plaster is left unset; set it again after merging.",
    // BI-164: trát tường xây.
    "Trát": "Plaster",
    "Chưa khai": "Not set",
    "Một mặt trong": "One inside face",
    "Hai mặt trong": "Two inside faces",
    "Một mặt trong, một mặt ngoài": "One inside, one outside face",
    "Một mặt ngoài": "One outside face",
    "Hai mặt ngoài": "Two outside faces",
    "Không trát": "No plaster",
    "Cao trát mặt trong (mm)": "Inside plaster height (mm)",
    "Bỏ trống là trát hết chiều cao tường. Có trần giả thì thường trát tới trên trần 100; gõ cao hơn tường, như tường dưới dầm, thì lấy chiều cao tường": "Leave empty to plaster the full wall height. With a false ceiling, plaster usually stops 100 above it; a value above the wall height, as for a wall under a beam, uses the wall height",
    "Chiều cao trát tính bằng mm, số nguyên, ví dụ 2900. Bỏ trống là trát hết chiều cao tường.": "Plaster height in mm, a whole number, for example 2900. Leave empty to plaster the full wall height.",
    "chưa khai mặt trát": "plastered faces not set",
    "cao trát trong khai {a} m, cao hơn tường nên lấy {b} m": "inside plaster height {a} m is above the wall, so {b} m is used",
    "có cửa cao hơn chiều cao trát trong": "an opening is taller than the inside plaster height",
    "tường đang để “Không tính khối lượng”": "the wall is set to “Do not calculate”",
    "Trát tường trong {a} m², tường ngoài {b} m²: đã trừ cửa, không trừ lanh tô, bổ trụ, giằng. Má cửa hai bên và cạnh trên dài {c} m.": "Plaster inside {a} m², outside {b} m²: openings deducted, lintels, piers and ties not deducted. Reveals, sides and top: {c} m.",
    "Chưa có trát của {n} diện tường.": "Plaster of {n} walls is missing.",
    "Trát: trong {a} m², ngoài {b} m²": "Plaster: inside {a} m², outside {b} m²",
    "má cửa {c} m": "reveals {c} m",
    "chưa tính {n} diện": "{n} walls not calculated",
    "chưa khai {n} diện": "{n} walls not set",
    "Chưa tính trát, {why}: {list}": "Plaster not calculated, {why}: {list}",
    "Chưa tính trát: {why}.": "Plaster not calculated: {why}.",
    "Trát trong: {v}": "Plaster inside: {v}",
    "Trát ngoài: {v}": "Plaster outside: {v}",
    "cửa {s}": "openings {s}",
    "Má cửa rộng {w} m: hai bên và cạnh trên {a} m; cạnh dưới {b} m, tính thêm khi có trát": "Reveals {w} m wide: sides and top {a} m; bottom edge {b} m, add it if plastered",
    "Mỗi mặt: tổng dài theo tim × cao − cửa, không trừ lanh tô, bổ trụ, giằng. Mặt trong cao theo ô Cao trát mặt trong, mặt ngoài hết chiều cao tường.": "Each face: total centreline length × height − openings; lintels, piers and ties not deducted. Inside faces use the inside plaster height, outside faces the full wall height.",
    "Chưa kể trát cột, dầm, trần và mặt vách bê tông. Má cửa rộng bằng bề dày tường, chưa cộng lớp vữa; cạnh dưới để cột riêng, chỉ tính khi có trát.": "Columns, beams, ceilings and concrete walls are not included. Reveals are as wide as the wall is thick, without the plaster layer; the bottom edge has its own column, count it only if plastered.",
    "Trừ cửa một mặt (m²)": "Openings, one face (m²)",
    "Số mặt trong": "Inside faces",
    "Cao trát trong (m)": "Inside plaster height (m)",
    "Trát trong (m²)": "Plaster inside (m²)",
    "Số mặt ngoài": "Outside faces",
    "Cao trát ngoài (m)": "Outside plaster height (m)",
    "Trát ngoài (m²)": "Plaster outside (m²)",
    "Rộng má cửa (m)": "Reveal width (m)",
    "Má cửa, hai bên và cạnh trên (m)": "Reveals, sides and top (m)",
    "Má cửa, hai bên và cạnh trên (m²)": "Reveals, sides and top (m²)",
    "Cạnh dưới ô cửa (m)": "Bottom edge of openings (m)",
    "Cạnh dưới ô cửa (m²)": "Bottom edge of openings (m²)",
    "Trát theo đầu mục": "Plaster by item",
    "Đầu mục": "Item",
    "Rộng (m)": "Width (m)",
    "Dài (m)": "Length (m)",
    "không trát": "no plaster",
    "Trát tường trong": "Inside wall plaster",
    "Trát tường ngoài": "Outside wall plaster",
    "Trát má cửa, hai bên và cạnh trên": "Reveal plaster, sides and top",
    "Cạnh dưới ô cửa, chỉ tính khi có trát (cửa sổ)": "Bottom edge of openings, count only if plastered (windows)",
    // BI-163: bê tông lanh tô, bổ trụ, giằng tách riêng hay cộng vào tổng.
    "Lanh tô, bổ trụ, giằng đã trừ khỏi khối xây và cộng vào tổng bê tông: {v} m³.": "Lintels, piers and ties are deducted from the masonry and added to total concrete: {v} m³.",
    "Lanh tô, bổ trụ, giằng đã trừ khỏi khối xây và tách riêng, không nằm trong tổng bê tông: {v} m³.": "Lintels, piers and ties are deducted from the masonry and kept separate, not part of total concrete: {v} m³.",
    "Tổng bê tông gồm {v} m³ lanh tô, bổ trụ, giằng trong tường xây.": "Total concrete includes {v} m³ of lintels, piers and ties in masonry walls.",
    "Bê tông lanh tô, bổ trụ, giằng trong tường xây: {v} m³, tách riêng, không nằm trong tổng bê tông.": "Lintel, pier and tie concrete in masonry walls: {v} m³, kept separate, not part of total concrete.",
    "Chưa có bê tông lanh tô, bổ trụ, giằng của {n} diện tường chưa tính được.": "Lintel, pier and tie concrete of {n} walls not yet calculated is missing.",
    "Bê tông lanh tô, bổ trụ, giằng: {v} m³, tách riêng": "Lintel, pier and tie concrete: {v} m³, separate",
    "gồm {v} m³ lanh tô, bổ trụ, giằng": "including {v} m³ of lintels, piers and ties",
    "chưa có bê tông trong {n} diện tường chưa tính được": "concrete in {n} walls not yet calculated is missing",
    "Bê tông lanh tô, bổ trụ, giằng": "Lintel, pier and tie concrete",
    "Tùy dự án: trộn tại chỗ hay đúc sẵn thì thường là đầu mục riêng": "Depends on the project: site-mixed or precast is usually a separate item",
    "Tách riêng": "Keep separate",
    "Cộng vào tổng bê tông": "Add to total concrete",
    "Bê tông lanh tô, bổ trụ, giằng nay nằm trong tổng bê tông.": "Lintel, pier and tie concrete is now part of total concrete.",
    "Bê tông lanh tô, bổ trụ, giằng nay tách riêng khỏi tổng bê tông.": "Lintel, pier and tie concrete is now separate from total concrete.",
    "Lanh tô, bổ trụ, giằng": "Lintels, piers, ties",
    "Rộng trên mặt tường (mm)": "Width on wall face (mm)",
    "Cao trên mặt tường (mm)": "Height on wall face (mm)",
    "Đo vách": "Measure walls",
    "Bề dày (mm)": "Thickness (mm)",
    "Hoặc chiều cao (mm)": "Or height (mm)",
    "Bấm dọc theo một mép vách, đi liền qua ô cửa. Bấm lại điểm cuối để hết đoạn, hoặc điểm đầu nếu vách khép kín, rồi bấm vào mép bên kia để app biết thân vách nằm bên nào. Cửa nhập ở ô Cửa sau khi vẽ xong.": "Click along one wall edge, straight past openings. Click the last point again to end the run, or the first point if the wall closes on itself, then click the opposite edge so the app knows which side the wall is on. Enter openings in the openings box once the wall is drawn.",
    "Mỗi dòng một loại cửa, rộng x cao (mm)": "One opening type per line, width x height (mm)",
    "Ghi danh mục cửa": "Write opening list",
    "Sửa kích thước ở đây thì mọi vách, tường có cửa đó được tính lại.": "Changing a size here recalculates every wall with that opening.",
    "Cửa trên vách này": "Openings in this wall",
    "Vẽ thêm đoạn": "Draw more runs",
    "Gõ mã dầm trước đã, ví dụ D2-1.": "Type the beam mark first, for example D2-1.",
    "Tiết diện dầm tính bằng mm, rộng x cao, ví dụ 220x450.": "Beam section is in mm, width x depth, for example 220x450.",
    "Tiết diện tính bằng mm. Nếu {a} là cm thì gõ {b}.": "The section is in mm. If {a} is in cm, type {b}.",
    "Gõ chiều dày sàn trên dầm, tính bằng mm, từ 50 đến 3000, ví dụ 120. Dầm không nằm dưới sàn thì gõ 0.": "Type the thickness of the slab on the beam in mm, from 50 to 3000, for example 120. Type 0 for a beam with no slab on it.",
    "Chiều dày sàn tính bằng mm, từ 50 đến 3000, ví dụ 120. Dầm không nằm dưới sàn thì gõ 0.": "Slab thickness is in mm, from 50 to 3000, for example 120. Type 0 for a beam with no slab on it.",
    "Chiều dày sàn phải nhỏ hơn chiều cao dầm.": "The slab must be thinner than the beam depth.",
    "Hai điểm nằm chéo nhau trong một bề rộng dầm nên không rõ dầm chạy hướng nào. Hãy bấm cả hai đầu trên cùng một mép dầm; dầm xiên thì giữ Shift khi bấm.": "The two points are diagonal within one beam width, so the direction of the beam is unclear. Click both ends on the same beam edge; for a skewed beam hold Shift while clicking.",
    "Dầm này chưa có tiết diện dạng rộng x cao. Hãy nhập tiết diện rồi vẽ thêm nhịp.": "This beam has no width x depth section yet. Enter the section, then draw more spans.",
    "Đoạn này ngắn hơn 50 mm.": "This span is shorter than 50 mm.",
    "Đoạn này chồng lên dầm {name} đã vẽ. Nếu là hai dầm sát nhau, hãy bấm theo mép ngoài của mỗi dầm.": "This span lies on beam {name}, already drawn. If these are two beams side by side, click along the outer edge of each.",
    "Nhịp {v}, đã kéo thẳng theo phương ngang hoặc dọc. Dầm xiên thật thì lùi lại (Ctrl+Z) và giữ Shift khi bấm.": "Span {v}, straightened to horizontal or vertical. If the beam really is skewed, step back (Ctrl+Z) and hold Shift while clicking.",
    "Nhịp {v}.": "Span {v}.",
    "Đã nhận, nhưng đoạn này nằm sát song song với dầm {name}. Nếu đó là hai mép của cùng một dầm thì hãy lùi lại (Ctrl+Z).": "Accepted, but this span runs right alongside beam {name}. If these are two edges of the same beam, step back (Ctrl+Z).",
    "Đã nhận, nhưng đoạn này lấn vào dầm {name}. Dầm gác thì dừng ở mặt gần của dầm kia. Hai dầm cắt nhau thì dầm cao hơn chạy suốt, dầm kia vẽ thành hai đoạn.": "Accepted, but this span runs into beam {name}. A beam resting on another stops at its near face. Where two beams cross, the deeper one runs through and the other is drawn as two spans.",
    "Nhịp đang vẽ mới có một đầu. Bấm đầu còn lại, hoặc Ctrl+Z để bỏ.": "The span in progress has only one end. Click the other end, or Ctrl+Z to drop it.",
    "Đã ghi dầm {name}. Nhớ lưu file PDF (Ctrl+S).": "Beam {name} written. Remember to save the PDF (Ctrl+S).",
    "Bấm đầu còn lại của nhịp, trên cùng một mép dầm.": "Click the other end of the span, on the same beam edge.",
    "Bấm nhịp kế tiếp của dầm {name}. Hết thì bấm Xong.": "Click the next span of beam {name}. Click Done when finished.",
    "Trang {p}: bấm hai đầu từng nhịp của dầm {name}, từ mặt cột tới mặt cột.": "Page {p}: click both ends of each span of beam {name}, from column face to column face.",
    "{n} nhịp có đầu không bắt được vào nét vẽ.": "{n} spans have an end that did not snap to a line.",
    "{n} nhịp: {list} m": "{n} spans: {list} m",
    "Ván khuôn: thành {a} m², đáy {b} m²": "Formwork: sides {a} m², soffit {b} m²",
    "Cột tính đến đáy dầm thì dầm phải đo suốt qua cột. Dầm đo thông thủy là sót bê tông ở nút cột–dầm.": "With columns taken to the beam soffit, beams must be measured through the columns. Clear spans leave out the concrete in the column–beam joints.",
    "Chiều dày sàn khai ở dầm khác với sàn đã vẽ hoặc đã khai cho tầng đó: {list}": "Slab thickness entered for the beam differs from the slab drawn or entered for that floor: {list}",
    "Dầm chạy qua cột đã đếm, phần trong cột bị tính hai lần: {list}": "Beam runs through a counted column, so the part inside the column is counted twice: {list}",
    "Hai dầm lấn vào nhau, phần giao bị tính hai lần: {list}": "Two beams run into each other, so their intersection is counted twice: {list}",
    "Hai đoạn dầm sát song song, có thể là hai mép của cùng một dầm: {list}": "Two spans run side by side and may be two edges of the same beam: {list}",
    "Dầm: tổng dài các đoạn thông thủy × rộng × (cao − chiều dày sàn); số lượng là số đoạn.": "Beams: total clear span length × width × (depth − slab thickness); the quantity is the number of spans.",
    "đoạn dầm chồng lên đoạn khác cùng tầng": "beam span lies on another span on the same floor",
    "đoạn dầm chồng lên dầm khác mà một bên chưa khai tầng": "beam span lies on another beam while one of the two has no floor",
    "tiết diện dầm phải là rộng x cao, ví dụ 220x450": "beam section must be width x depth, for example 220x450",
    "chưa nhập chiều dày sàn": "slab thickness not entered",
    "chiều dày sàn không nhỏ hơn chiều cao dầm": "slab is not thinner than the beam depth",
    "tổng dài {s} m": "total length {s} m",
    "Số đoạn": "Spans",
    "Chiều dài từng đoạn (m)": "Length of each span (m)",
    "Tổng dài (m)": "Total length (m)",
    "Cao đã trừ sàn (m)": "Depth less slab (m)",
    "Ván khuôn thành (m²)": "Side formwork (m²)",
    "Ván khuôn đáy (m²)": "Soffit formwork (m²)",
    "Bê tông": "Concrete",
    "Cách tính": "Method",
    "Tiết diện × chiều cao": "Section × height",
    "Diện tích hình trên bản vẽ × chiều cao": "Area of the shape on the drawing × height",
    "Nhập thể tích một cái": "Type the volume of one",
    "Không tính khối lượng": "No quantity",
    "Tiết diện (mm)": "Section (mm)",
    "Lấy từ nhãn": "Take from marks",
    "Đổi kích thước ghi trên nhãn, như 22x40, thành tiết diện mm; hỏi lại trước khi ghi": "Turns the size on the mark, such as 22x40, into a section in mm; asks before writing",
    "Thể tích một cái (m³)": "Volume of one (m³)",
    "Chiều cao / dày (mm)": "Height / depth (mm)",
    "Từ cao độ (m)": "From level (m)",
    "Đến cao độ (m)": "To level (m)",
    "Chiều cao cột hoặc chiều dày đài. Bỏ trống nếu đã nhập hai cao độ. Nhập thẳng chiều cao thì không trừ sàn, dầm": "Column height or footing depth. Leave empty if both levels are given. A height typed here is used as is, slabs and beams are not deducted",
    "Cần khi tính bê tông theo diện tích hình trên bản vẽ. Tỷ lệ áp dụng cho cả trang, trừ các vùng có tỷ lệ riêng": "Needed when concrete is worked out from the area of a shape on the drawing. The scale covers the whole page, except areas with their own scale",
    "Đặt tỷ lệ cho trang đang xem": "Set the scale of the current page",
    "Đoạn chuẩn dài (mm)": "Reference length (mm)",
    "Đoạn kiểm dài (mm)": "Check length (mm)",
    "Ghi tỷ lệ": "Save scale",
    "Chọn lại điểm": "Pick again",
    "Cao độ các tầng (m), chiều dày sàn và chiều cao dầm (mm), mỗi dòng một tầng": "Floor levels (m), slab thicknesses and beam depths (mm), one floor per line",
    "Tầng 2 = 3,600; sàn 120; dầm 450": "Floor 2 = 3.600; slab 120; beam 450",
    "đến mặt sàn": "to the slab top",
    "Bê tông cột tính": "Column concrete is taken",
    "Bê tông cột": "Column concrete",
    "đến đáy sàn": "to the slab soffit",
    "đến đáy dầm": "to the beam soffit",
    "Ghi cao độ tầng": "Save floor levels",
    "chưa chọn cách tính": "no method chosen",
    "chưa nhập tiết diện": "no section",
    "chưa nhập thể tích một cái": "no volume for one",
    "chưa nhập chiều cao hoặc cao độ": "no height or levels",
    "mới có một cao độ": "only one level given",
    "cao độ cuối không cao hơn cao độ đầu": "the top level is not above the bottom level",
    "chiều cao không khớp với hai cao độ": "the height does not match the two levels",
    "trang chưa có tỷ lệ": "the page has no scale",
    "trang có nhiều tỷ lệ": "the page has several scales",
    "có hình vắt qua ranh vùng tỷ lệ": "a shape crosses the edge of a scale area",
    "có hình nằm ngoài các vùng tỷ lệ, mà trang chưa có tỷ lệ chung": "a shape is outside every scale area and the page has no scale of its own",
    "{p}, vùng {n}": "{p}, area {n}",
    "Hình này vắt qua ranh của một vùng tỷ lệ. Mỗi hình phải nằm gọn trong một vùng, hoặc nằm ngoài mọi vùng.": "This shape crosses the edge of a scale area. Each shape must be fully inside one area, or outside all of them.",
    "Chưa đo được ở đây: {why}.": "Cannot measure here: {why}.",
    "Chưa ra m² và m³: {why}.": "No m² or m³ yet: {why}.",
    "vùng tỷ lệ của hình không còn dùng được, hãy xoá rồi khoanh lại": "the shape's scale area can no longer be used, delete it and draw it again",
    "vùng tỷ lệ của hình không còn trong file, hãy khoanh lại vùng": "the shape's scale area is no longer in the file, draw the area again",
    "Vùng tỷ lệ (trống: tỷ lệ trang)": "Scale area (blank: page scale)",
    "Vùng này làm đổi số của các hình đã đo: {list}. Hình nằm gọn trong vùng tính theo tỷ lệ mới, hình vắt qua ranh thành chưa tính.": "This area changes the figures of shapes already measured: {list}. Shapes fully inside use the new scale, shapes crossing the edge become not computed.",
    "Vùng này có hình đã đo": "This area holds measured shapes",
    "Trang {p}: không đọc được": "Page {p}: cannot be read",
    "Dầm nằm sát ranh vùng tỷ lệ, có thể đang tính nhầm tỷ lệ. Hãy xem lại vùng: {list}": "Beams right at the edge of a scale area may be using the wrong scale. Check the area: {list}",
    "Thân {what} lấn qua ranh của một vùng tỷ lệ. Hãy lùi lại và khoanh vùng rộng hơn, hoặc bấm mép bên kia.": "The body of this {what} crosses the edge of a scale area. Step back and draw a larger area, or click the other face.",
    "Đã nhận, nhưng dầm nằm sát ranh vùng tỷ lệ. Hãy xem dầm thuộc hình vẽ nào, và khoanh vùng rộng hơn nếu cần.": "Added, but the beam is right at the edge of a scale area. Check which drawing it belongs to, and draw a larger area if needed.",
    "Đã khép, nhưng đường bao ôm trọn một vùng tỷ lệ nên chưa tính được. Hãy vẽ lỗ quanh vùng đó.": "Closed, but the outline surrounds a whole scale area, so it cannot be computed yet. Draw an opening around that area.",
    "Điểm này nằm ngoài vùng vừa khoanh. Đoạn chuẩn và đoạn kiểm phải nằm trong vùng.": "This point is outside the area you just drew. Both the reference and the check line must be inside it.",
    "Điểm này nằm trong vùng {n} đã có tỷ lệ riêng. Tỷ lệ chung của trang phải lấy từ hình nằm ngoài các vùng.": "This point is inside area {n}, which has its own scale. The page scale must come from a drawing outside the areas.",
    "Vùng quá nhỏ. Hãy bấm góc đối diện, để khung ôm trọn hình vẽ và các đường kích thước của nó.": "The area is too small. Click the opposite corner so the frame holds the whole drawing and its dimension lines.",
    "Vùng này chồng lên vùng {n}. Hãy bấm lại góc đối diện, hoặc xoá vùng {n} trước.": "This area overlaps area {n}. Click the opposite corner again, or delete area {n} first.",
    "Vùng này chứa đoạn đã dùng để đặt tỷ lệ chung của trang. Hãy đặt lại tỷ lệ trang bằng đoạn nằm ngoài vùng trước.": "This area holds a line the page scale was taken from. Set the page scale again first, using lines outside the area.",
    "Vùng {n}": "Area {n}",
    "Tỷ lệ vùng {n}: khoảng {r}": "Area {n} scale: about {r}",
    "Các hình này sẽ tính theo tỷ lệ chung của trang ({r}): {list}": "These shapes will use the page scale ({r}): {list}",
    "Các hình này sẽ thành chưa tính: {list}": "These shapes will become not computed: {list}",
    "Xoá tỷ lệ vùng {n}": "Delete the scale of area {n}",
    "Bấm góc đối diện của vùng.": "Click the opposite corner of the area.",
    "Trang {p}: bấm một góc của VÙNG. Khung phải ôm trọn hình vẽ cần tỷ lệ riêng, cùng các đường kích thước sẽ dùng.": "Page {p}: click one corner of the AREA. The frame must hold the whole drawing that needs its own scale, and the dimension lines you will use.",
    "Đặt tỷ lệ riêng cho một vùng": "Set a separate scale for an area",
    "Khi trên trang có hình vẽ khác tỷ lệ, ví dụ chi tiết 1/25 cạnh mặt bằng 1/50: khoanh hình đó rồi đặt tỷ lệ riêng": "For a page that holds drawings at different scales, such as a 1/25 detail beside a 1/50 plan: frame that drawing, then set its own scale",
    "tỷ lệ của trang không còn dùng được": "the page scale is no longer usable",
    "có điểm không gắn với hình khép kín": "some points have no closed shape",
    "hình của tag đã bị dời": "the tag's marks were moved",
    "không có điểm nào": "no points",
    "số liệu trong tag không hợp lệ": "invalid data in the tag",
    "tổng {s} m²": "total {s} m²",
    "chưa tính": "not computed",
    "Chưa tính bê tông cho {n} cấu kiện.": "Concrete not computed for {n} members.",
    "Bê tông làm tròn từng dòng đến 0,001 m³ rồi cộng.": "Concrete is rounded per row to 0.001 m³, then added up.",
    "Bê tông (m³)": "Concrete (m³)",
    "Bê tông cột tính đến mặt sàn, gồm cả phần nằm trong dầm.": "Column concrete is taken to the slab top, including the part inside beams.",
    "Bê tông cột tính đến đáy dầm: đã trừ chiều cao dầm ở từng tầng.": "Column concrete is taken to the beam soffit: beam depth deducted at each floor.",
    "Bê tông cột tính đến đáy sàn: đã trừ chiều dày sàn ở từng tầng.": "Column concrete is taken to the slab soffit: slab thickness deducted at each floor.",
    "{n} cấu kiện nhập thẳng chiều cao: tính đúng số đã gõ, không trừ sàn, dầm.": "{n} members with a typed height: used as typed, slabs and beams not deducted.",
    "chưa khai chiều dày sàn ở {list}": "no slab thickness given at {list}",
    "chưa khai chiều cao dầm ở {list}": "no beam depth given at {list}",
    "đỉnh cột hoặc vách không trùng tầng nào đã khai cao độ, nên không biết trừ sàn, dầm nào": "the column or wall top matches no floor level, so the slab or beam to deduct is unknown",
    "cả đoạn cột hoặc vách nằm trong sàn hoặc dầm": "the whole column or wall height is inside a slab or beam",
    "dầm": "beam",
    "sàn": "slab",
    "đến mặt sàn, gồm cả phần nằm trong dầm": "to the slab top, including the part inside beams",
    "đến đáy sàn; chiều dày sàn khai theo từng tầng": "to the slab soffit; slab thicknesses given per floor",
    "đến đáy dầm; chiều cao dầm khai theo từng tầng": "to the beam soffit; beam depths given per floor",
    "phần đầu cọc ngàm vào đài": "pile heads inside the caps",
    "phần đầu cọc ngàm vào đài; sàn và dầm, với cấu kiện nhập thẳng chiều cao": "pile heads inside the caps; slabs and beams, for members with a typed height",
    "Chiều dày sàn hoặc chiều cao dầm chưa đúng: {line}. Gõ bằng mm, sàn từ 50, dầm từ 100, nhỏ hơn chiều cao tầng; không có thì gõ 0.": "Slab thickness or beam depth is not valid: {line}. Use mm, slab at least 50, beam at least 100, less than the storey height; type 0 where there is none.",
    "Tỷ lệ trang {p}: đoạn kiểm lệch {d}%.": "Scale of page {p}: the check length is off by {d}%.",
    "không tính bê tông": "no concrete",
    "Tổng diện tích (m²)": "Total area (m²)",
    "Chiều cao (m)": "Height (m)",
    "Chưa tính vì": "Not computed because",
    "Diện tích hình (m²)": "Shape area (m²)",
    "Chênh do làm tròn": "Rounding difference",
    "Bê tông theo tầng": "Concrete by floor",
    "Số cấu kiện có ở tầng": "Members on the floor",
    "Dưới {name}": "Below {name}",
    "Chưa gán tầng": "No floor set",
    "Tỷ lệ trang": "Page scale",
    "Tài liệu vừa thay đổi, hãy đặt lại tỷ lệ trang.": "The document just changed, please set the page scale again.",
    "Hãy chọn cách tính.": "Please choose a method.",
    "Tiết diện tính bằng mm, ví dụ 220x400 hoặc D400; hoặc diện tích, ví dụ 0,088 m2. Mỗi cạnh từ 50 mm trở lên.": "The section is in mm, for example 220x400 or D400; or an area, for example 0.088 m2. Each side is at least 50 mm.",
    "Thể tích một cái tính bằng m³, ví dụ 1,25.": "The volume of one is in m³, for example 1.25.",
    "Chiều cao tính bằng mm, số nguyên, ví dụ 700.": "The height is a whole number of mm, for example 700.",
    "Cao độ tính bằng mét, tối đa 3 số lẻ, ví dụ -0,700 hoặc +3,600. Từ 100 m trở lên phải ghi đủ số lẻ, ví dụ 125,000.": "Levels are in metres with at most 3 decimals, for example -0.700 or +3.600. From 100 m up, type the decimals, for example 125.000.",
    "Không suy được tiết diện từ kích thước trên nhãn. Hãy gõ vào ô Tiết diện.": "No section can be read from the size on the marks. Please type it in the Section box.",
    "Số nhỏ hơn 100 trên nhãn được hiểu là cm:": "Numbers below 100 on the marks are read as cm:",
    "Không suy được, phải gõ tay: {list}": "Not readable, type these by hand: {list}",
    "Lấy tiết diện từ nhãn": "Take sections from marks",
    "Đúng, ghi vào tag": "Correct, write to tags",
    "Không đọc được nét vẽ nên không bắt điểm được ({msg}). Hãy phóng to rồi bấm thật sát.": "The line work could not be read, so clicks do not snap ({msg}). Zoom in and click precisely.",
    "Đang đặt tỷ lệ cho trang {p}, hãy bấm trên trang đó.": "Setting the scale of page {p}: please click on that page.",
    "Chiều dài tính bằng mm, số nguyên, ví dụ 7200.": "Lengths are whole numbers of mm, for example 7200.",
    "Đoạn quá ngắn nên tỷ lệ sẽ không chính xác. Hãy chọn đoạn dài hơn.": "The line is too short for an accurate scale. Please pick a longer one.",
    "Đoạn kiểm phải khác đoạn chuẩn.": "The check line must differ from the reference line.",
    "Chưa đủ số liệu để tính tỷ lệ.": "Not enough data to work out the scale.",
    "Bấm đủ bốn điểm và gõ hai chiều dài trước đã.": "Click all four points and type both lengths first.",
    "Đoạn kiểm lệch {d}%: hai đoạn không cùng một tỷ lệ. Kiểm lại số đã gõ và bốn điểm đã bấm.": "The check length is off by {d}%: the two lines are not at one scale. Check the numbers typed and the four points.",
    "Đoạn kiểm lệch {d}%, diện tích sẽ lệch khoảng gấp đôi số đó. Có thể gõ nhầm số, bấm lệch, hoặc bản vẽ bị kéo méo.": "The check length is off by {d}%, and areas will be off by about twice that. A number may be mistyped, a click misplaced, or the drawing stretched.",
    "Tỷ lệ chưa chắc đúng": "The scale may be wrong",
    "Vẫn dùng": "Use it anyway",
    "Tỷ lệ trang: khoảng {r}": "Page scale: about {r}",
    "Đã ghi tỷ lệ trang {p}: khoảng {r}.": "Scale of page {p} saved: about {r}.",
    "Dòng này chưa đúng hoặc bị trùng: {line}. Mỗi dòng một tầng, ví dụ: Tầng 2 = 3,600; sàn 120; dầm 450": "This line is not valid or is repeated: {line}. One floor per line, for example: Floor 2 = 3.600; slab 120; beam 450",
    "sàn, dầm ở cao độ này khác với lúc đếm, có thể vì trang lấy từ file khác": "the slabs or beams at these levels differ from when it was counted, perhaps because the page came from another file",
    "{list} đã đếm theo sàn, dầm khác với cao độ này, có thể vì trang lấy từ file khác. Tính chúng theo cao độ vừa gõ? Nếu để riêng, chúng vẫn là “chưa tính”.": "{list} were counted with slabs or beams that differ from these levels, perhaps because the page came from another file. Compute them with the levels you just typed? If kept separate, they stay “not computed”.",
    "Cấu kiện từ file khác": "Members from another file",
    "Tính theo cao độ này": "Use these levels",
    "Để riêng": "Keep separate",
    "Mở phần đếm": "Open takeoff",
    "Muốn tính {list} theo cao độ của file này thì xem lại phần cao độ tầng rồi bấm “Ghi cao độ tầng”. Cấu kiện thuộc công trình khác thì nhập thẳng chiều cao.": "To compute {list} with this file's levels, check the floor levels and press “Save floor levels”. For members of a different building, type their height directly.",
    "Chưa tính khối lượng của {list}: sàn, dầm ở đó khác file này hoặc chưa khai.": "Volume of {list} is not computed: its slabs or beams differ from this file or were not given.",
    "Chiều dày sàn khai ở cao độ tầng khác với sàn đã vẽ, mà cột, vách đang trừ theo số đã khai: {list}": "The slab thickness given in the floor levels differs from the slabs drawn, and columns and walls are deducted by the given one: {list}",
    "{name} (khai {s}, vẽ {h})": "{name} (given {s}, drawn {h})",
    "Đã ghi cao độ tầng.": "Floor levels saved.",
    "Chưa tính bê tông, {why}: {list}": "Concrete not computed, {why}: {list}",
    "Tỷ lệ trang {p} không còn dùng được (hình đã bị dời hoặc số liệu hỏng). Hãy đặt lại.": "The scale of page {p} is no longer usable (its mark was moved or the data is damaged). Please set it again.",
    "Cao độ tầng trong file không đọc được (hỏng, hoặc do bản Nabu mới hơn ghi) nên được giữ nguyên.": "The floor levels in this file cannot be read (damaged, or written by a newer Nabu), so they are left as they are.",
    "Đang đọc nét vẽ của trang {p}…": "Reading the line work of page {p}…",
    "Trang {p}: bấm một đầu của ĐOẠN CHUẨN, một đoạn đã biết chiều dài, càng dài càng tốt.": "Page {p}: click one end of the REFERENCE line, a line whose length you know, the longer the better.",
    "Bấm đầu còn lại của đoạn chuẩn.": "Click the other end of the reference line.",
    "Bấm một đầu của ĐOẠN KIỂM, một đoạn khác đã biết chiều dài, nên vuông góc với đoạn chuẩn.": "Click one end of the CHECK line, another line of known length, ideally at right angles to the first.",
    "Bấm đầu còn lại của đoạn kiểm.": "Click the other end of the check line.",
    "Đủ bốn điểm. Gõ hai chiều dài rồi bấm Ghi tỷ lệ.": "All four points are set. Type both lengths, then click Save scale.",
    "Bê tông: {v} m³": "Concrete: {v} m³",
    "chưa tính {n} cấu kiện": "{n} members not computed",
    "Bê tông theo tầng ({n})": "Concrete by floor ({n})",
    "Tỷ lệ trang và cao độ tầng ({n})": "Page scale and floor levels ({n})",
    "Trang {p}: khoảng {r}, đoạn kiểm lệch {d}%": "Page {p}: about {r}, check length off by {d}%",
    "có điểm bấm tay": "some points placed by hand",
    "Tỷ lệ khoảng {r}, đoạn kiểm lệch {d}%.": "Scale about {r}, check length off by {d}%.",
    "{n} điểm không bắt được vào nét vẽ (màu cam).": "{n} points did not snap to a line (orange).",
    "Chưa tính: {why}.": "Not computed: {why}.",
    "đã tính {a} cấu kiện, chưa tính {b}, không tính {c}": "{a} members computed, {b} not computed, {c} excluded",
    "Làm tròn": "Rounding",
    "Không trừ": "Not deducted",
    "Tỷ lệ trang {p}": "Scale of page {p}",
    "khoảng {r}; đoạn chuẩn {a} mm, đoạn kiểm {b} mm, lệch {d}%": "about {r}; reference {a} mm, check {b} mm, off by {d}%",
    "Cao độ {name}": "Level of {name}",
    "Phần mềm": "Software",
    "Ngày xuất": "Exported on",
    "Chỗ này có nhiều đầu nét hoặc giao điểm sát nhau. Hãy phóng to rồi bấm lại để không bắt nhầm.": "Several line ends or crossings are very close here. Zoom in and click again so the wrong one is not picked.",
    "chiều cao lớn hơn 100 m": "the height is over 100 m",
    "Chưa tính được, không có trong bảng này": "Not computed, not included in this table",
    "Có hai hình lồng nhau cùng mang tên {list}. Hãy đặt tên khác cho một hình mẫu, hoặc xóa hình mẫu thừa.": "Two nested shapes share the name {list}. Rename one sample, or delete the extra sample.",
    "{n} điểm đã lưu nay có một hình khác diện tích ở đúng chỗ đó. Lấy hình của lần đếm này? Diện tích và m³ sẽ đổi theo.": "{n} saved points now have a shape of a different area in the same place. Use the shape from this count? Areas and m³ will change.",
    "Hình khác diện tích": "Different shape area",
    "Lấy hình mới": "Use new shape",
    "Các giá trị này của tag cũ không đi theo được, hãy kiểm lại sau khi ghi: {list}": "These values of the old tags cannot be carried over, please check after saving: {list}",
    "Chưa tính {n} cấu kiện, không có trong các số trên.": "{n} members not computed, not included above.",
    "Các tag cùng thuộc tính được cộng trước rồi mới làm tròn, nên tổng có thể lệch 0,001 so với cộng từng dòng.": "Tags with the same attributes are added before rounding, so the total may differ by 0.001 from adding the rows.",
    "Trang có quá nhiều nét nên chỉ đọc được một phần. Hãy phóng to và xem dấu bắt điểm có nằm đúng đầu nét không.": "The page has too many lines, so only part was read. Zoom in and check that the marker sits on the line end you meant.",
    "Mục": "Item",
    "Mã": "Code",
    "Tổng": "Total",
    "File": "File",
    "Tìm & Thay thế": "Find & Replace",
    "Tìm": "Find",
    "Chữ cần tìm…": "Text to find…",
    "Thay bằng": "Replace with",
    "Chữ thay thế…": "Replacement text…",
    "Phân biệt hoa/thường": "Match case",
    "Đúng nguyên từ": "Whole word only",
    "Thay": "Replace",
    "Thay tất cả": "Replace all",
    "Thay vị trí đang chọn rồi sang vị trí kế": "Replace the current match and move to the next",
    "Thay mọi vị trí trong toàn bộ tài liệu": "Replace every match in the whole document",
    "Chỉ dùng được với PDF có chữ thật (không phải bản scan). Từ khoá bị chia làm nhiều đoạn định dạng sẽ được tô nhưng không thay tự động.":
      "Works only on PDFs with real text (not scans). A match split across two formatting runs is highlighted but not replaced automatically.",
    "Từ khoá bị chia làm nhiều đoạn định dạng — không thay tự động được":
      "This match is split across two formatting runs — it cannot be replaced automatically",
    "Quét toàn bộ tài liệu (Enter)": "Scan the whole document (Enter)",
    "Đang tìm…": "Searching…",
    "Đang thay thế…": "Replacing…",
    "Không tìm thấy kết quả nào.": "No matches found.",
    "Nhấn Enter (hoặc nút Tìm) để quét tài liệu.": "Press Enter (or the Tìm button) to scan the document.",
    "Đang hiện kết quả cũ — nhấn Enter để tìm lại.":
      "Showing the previous results — press Enter to search again.",
    "Tài liệu vừa thay đổi — nhấn Enter để tìm lại.":
      "The document just changed — press Enter to search again.",
    "PDF quá lớn để tìm (giới hạn ~1GB).": "This PDF is too large to search (~1GB limit).",
    "{i}/{n} kết quả · tài liệu quá lớn để thay tự động — dùng Nén trước":
      "{i}/{n} matches · this document is too large to replace in — shrink it with Nén (Compress) first",
    "Quá nhiều kết quả — chỉ hiện {n} vị trí đầu tiên, dừng quét ở trang {p}.":
      "Too many matches — showing the first {n}; the scan stopped on page {p}.",
    "PDF này không có chữ thật (bản scan) — chạy \"OCR văn bản\" trong Công cụ trước.":
      "This PDF has no real text (it is a scan) — run \"OCR văn bản\" under Công cụ first.",
    "Thoát \"Chú thích\" trước khi dùng Tìm & Thay thế.": "Leave \"Chú thích\" before using Find & Replace.",
    "Thoát \"Sửa nội dung\" trước khi dùng Tìm & Thay thế.": "Leave \"Sửa nội dung\" before using Find & Replace.",
    // --- Hộp chữ cố định bề rộng (editor.js Format panel) ---
    "Tự xuống dòng theo khung": "Wrap text to the frame",
    "Bề rộng khung": "Frame width",
    "Bề rộng chữ xuống dòng của hộp đang chọn (chỉ hộp tự xuống dòng theo khung).":
      "The width the selected box wraps its text to (wrap-to-frame boxes only).",
    "Thu gọn / mở rộng bảng Định dạng": "Collapse / expand the formatting panel",
    // --- Ký tự đặc biệt + kiểu mặc định (editor.js Format panel) ---
    "Ký tự đặc biệt": "Special characters",
    "Chèn vào chỗ con trỏ khi đang gõ chữ.": "Inserted at the cursor while you type.",
    "Bấm vào trang (hoặc bấm đúp một hộp chữ) để gõ, rồi bấm ký tự cần chèn.":
      "Click the page (or double-click a text box) to type, then press the character to insert.",
    "Kiểu chữ": "Text style",
    "Đặt làm mặc định": "Set as default",
    "Xoá định dạng": "Clear formatting",
    "Hộp chữ mới sẽ dùng kiểu của hộp đang chọn (hoặc kiểu đang đặt): font, cỡ, đậm / nghiêng / gạch, căn lề, giãn, danh sách, độ mờ. App nhớ cho lần sau.":
      "New text boxes take the selected box's style (or the current one): font, size, bold / italic / underline, alignment, spacing, list, opacity. Remembered for next time.",
    "Đưa hộp chữ đang chọn về kiểu gốc của app. Giữ nguyên màu, nền, góc xoay và bề rộng khung.":
      "Returns the selected text box to the app's original style. Keeps its colour, background, rotation and frame width.",
    "Hộp chữ mới sẽ dùng kiểu này.": "New text boxes will use this style.",
    "Đã đặt cho lần làm việc này — không lưu được cho lần mở sau.": "Set for this session — it could not be saved for next time.",
    // --- Sao chép / Dán định dạng + Viền khung (editor.js Format panel) ---
    "Sao chép định dạng": "Copy formatting",
    "Dán định dạng": "Paste formatting",
    "Sao chép định dạng của hộp chữ đang chọn: font, cỡ, đoạn văn, màu, nền, viền (Ctrl+Shift+C).":
      "Copy the selected text box's formatting: font, size, paragraph, colour, background, border (Ctrl+Shift+C).",
    "Áp định dạng đã sao chép vào các hộp chữ đang chọn (Ctrl+Shift+V). Không đổi chữ, góc xoay, bề rộng khung.":
      "Apply the copied formatting to the selected text boxes (Ctrl+Shift+V). Text, rotation and frame width stay as they are.",
    "Đã sao chép định dạng — chọn hộp chữ khác rồi bấm Dán định dạng (Ctrl+Shift+V).":
      "Formatting copied — select other text boxes, then press Dán định dạng (Ctrl+Shift+V).",
    "Đã dán định dạng vào {n} hộp chữ.": "Formatting pasted onto {n} text box(es).",
    "Viền khung": "Frame border",
    "Viền quanh hộp chữ": "Border around the text box",
    "Kẻ khung quanh hộp chữ đang chọn — dùng cho nhãn, ghi chú trên bản vẽ.":
      "Draw a frame around the selected text box — for labels and notes on drawings.",
    "Màu viền": "Border colour",
    "Độ dày": "Thickness",
    "Chữ xuống dòng theo bề rộng khung (kéo tay nắm để đổi bề rộng); chiều cao tự giãn. Cũng tạo được bằng cách kéo chuột khi đặt hộp chữ.":
      "Text wraps to the frame width (drag a grip to change it); the height grows by itself. You can also drag out the box when placing it.",
    // --- Tạo bản theo mẫu (batch-variants.js) ---
    "Tạo bản theo mẫu…": "Make copies from this one…",
    "Từ file đang mở, tạo nhiều file mới — mỗi file đổi một mã (ví dụ I1 → I2, I3…)":
      "From the open file, make several new files — each with one code changed (e.g. I1 → I2, I3…)",
    "Tạo bản theo mẫu": "Make copies from this one",
    "Tạo các file mới từ file đang mở, mỗi file đổi một mã — ví dụ mặt bằng tháp I1 thành I2, I3, I4. File đang mở không bị sửa.":
      "Make new files from the open one, each with one code changed — e.g. tower I1's plan as I2, I3, I4. The open file is not modified.",
    "Mã cần đổi": "Code to change",
    "VD: I1": "e.g. I1",
    "Đổi thành (mỗi giá trị một file)": "Change to (one file per value)",
    "VD: I2, I3, I4 hoặc I2..I6": "e.g. I2, I3, I4 or I2..I6",
    "Khớp nguyên mã (không khớp I1 trong I10, I1A)": "Whole code only (I1 does not match inside I10, I1A)",
    "Quét": "Scan",
    "Lưu vào thư mục": "Save to folder",
    "Chọn…": "Choose…",
    "Mở thư mục": "Open folder",
    "Tạo file": "Create files",
    "Thoát \"Chú thích\" trước khi tạo bản theo mẫu.": "Leave \"Chú thích\" before making copies.",
    "Thoát \"Sửa nội dung\" trước khi tạo bản theo mẫu.": "Leave \"Sửa nội dung\" before making copies.",
    "Nhập mã cần đổi (ví dụ I1).": "Enter the code to change (e.g. I1).",
    "Đang quét…": "Scanning…",
    "trang {p}": "page {p}",
    "không thay được": "cannot be replaced",
    "Không tìm thấy \"{t}\".": "\"{t}\" was not found.",
    "{n} chỗ trên {p}/{N} trang — sẽ thay {s}.": "{n} matches on {p}/{N} pages — {s} will be replaced.",
    "Trang không có mã: {list}.": "Pages without the code: {list}.",
    "{k} chỗ bị chia định dạng sẽ GIỮ NGUYÊN trong mọi bản.":
      "{k} matches split across formatting runs will stay UNCHANGED in every copy.",
    "Quá nhiều kết quả — lượt quét dừng sớm, không tạo bản được. Hãy nhập mã cụ thể hơn.":
      "Too many matches — the scan stopped early, so no copies can be made. Enter a more specific code.",
    "Không hiểu: {v}": "Not understood: {v}",
    "Đã có file \"{f}\" trong thư mục này. Ghi đè?": "\"{f}\" already exists in this folder. Overwrite it?",
    "Ghi đè": "Overwrite",
    "Bỏ qua file này": "Skip this file",
    "không ghi được file": "the file could not be written",
    "Tài liệu vừa thay đổi — bấm Quét lại.": "The document just changed — press Quét (Scan) again.",
    "Tuỳ chọn vừa đổi — bấm Quét lại.": "The options just changed — press Quét (Scan) again.",
    "Tài liệu quá lớn để thay tự động — dùng Nén trước.":
      "This document is too large to replace in — shrink it with Nén (Compress) first.",
    "Tạo {n} file mới, mỗi file thay {s} chỗ \"{t}\"? File đang mở không bị sửa.":
      "Create {n} new files, each replacing {s} matches of \"{t}\"? The open file is not modified.",
    "Đang tạo {i}/{n}: {f}": "Creating {i}/{n}: {f}",
    "{f}: kiểm tra lại không khớp (mong {e}, đọc được {g}) — KHÔNG ghi":
      "{f}: the re-check did not match (expected {e}, read {g}) — NOT written",
    "Đã tạo {n}/{m} file.": "Created {n}/{m} files.",
    "Bỏ qua: {list}": "Skipped: {list}",
    "Nhập mã cần đổi rồi bấm Quét.": "Enter the code to change, then press Quét (Scan).",
    "Bấm Quét để xem các chỗ sẽ thay.": "Press Quét (Scan) to see what will be replaced.",
    // --- Dịch PDF (AI) — the result toast, in three pieces so the two warning
    // clauses only appear when they apply. "Đè" is deliberate in the last one:
    // the user is about to hand this file to somebody and needs to know the
    // original is still readable underneath the translation on those blocks.
    "Đã dịch {b} đoạn trên {p} trang → {f}": "Translated {b} blocks on {p} pages → {f}",
    "{n} trang KHÔNG dịch được (AI không trả kết quả) — giữ nguyên bản gốc":
      "{n} pages could NOT be translated (the model returned nothing) — left as the original",
    "{n} đoạn chữ gốc là nét vẽ trên nền không phẳng nên không xoá được — bản dịch nằm đè lên":
      "{n} blocks whose original words are vector artwork on a non-flat background could not be cleared — the translation sits on top of them",
    "{i}/{n} kết quả": "{i}/{n} matches",
    "{i}/{n} kết quả · {k} vị trí không thay tự động được":
      "{i}/{n} matches · {k} cannot be replaced automatically",
    "Quá nhiều kết quả — chỉ hiện {n} vị trí đầu tiên.":
      "Too many matches — showing only the first {n}.",
    "Thay {n} vị trí trong toàn bộ tài liệu?": "Replace {n} matches throughout the document?",
    // The truncated variant of the same question. "throughout the document" is a
    // promise the app cannot keep once the scan stopped at max_hits, so it says what
    // it actually covered instead.
    "Thay {n} vị trí trong phần tài liệu đã quét?":
      "Replace {n} matches in the part of the document that was scanned?",
    "Lượt quét dừng ở trang {p} vì chạm trần {m} kết quả — phần sau CHƯA được quét. Thay xong hãy bấm Tìm lại để xử lý nốt.":
      "The scan stopped on page {p} after hitting the {m}-match ceiling — everything past it was NOT scanned. Replace, then press Tìm again to handle the rest.",
    "Lượt quét dừng sớm vì chạm trần {m} kết quả — phần sau CHƯA được quét. Thay xong hãy bấm Tìm lại để xử lý nốt.":
      "The scan stopped early after hitting the {m}-match ceiling — everything past it was NOT scanned. Replace, then press Tìm again to handle the rest.",
    "{k} vị trí bị chia làm nhiều đoạn định dạng sẽ được GIỮ NGUYÊN.":
      "{k} matches are split across formatting runs and will be LEFT UNCHANGED.",
    "Đã thay 1 vị trí.": "Replaced 1 match.",
    "Đã thay {n} vị trí.": "Replaced {n} matches.",
    // Pre-existing gap, surfaced by the find-replace grid: app.js already toasts
    // these 11 times (Nén, Dịch, Tách, Ký số…) and they had no English at all.
    "Mở PDF trước.": "Open a PDF first.",
    "Engine chưa sẵn sàng.": "The engine is not ready yet.",
    "Lỗi tìm: {msg}": "Search failed: {msg}",
    "Thay thế lỗi: {msg}": "Replace failed: {msg}",
    "Lỗi thay thế: {msg}": "Replace failed: {msg}",
    "không rõ": "unknown",
    "Trạng thái engine OCR": "OCR engine status",
    "Trạng thái cập nhật": "Update status",
    "Hoàn tác (Ctrl+Z)": "Undo (Ctrl+Z)",
    "Làm lại (Ctrl+Y)": "Redo (Ctrl+Y)",
    "Ghép": "Merge",
    "Ghép PDF khác vào — chọn vị trí (đầu/cuối/sau trang)":
      "Merge another PDF in — pick position (start/end/after a page)",
    "Chèn": "Insert",
    "Chèn trang từ PDF khác — chọn vị trí (đầu/cuối/sau trang)":
      "Insert pages from another PDF — pick position (start/end/after a page)",
    "Trang trắng": "Blank page",
    "Thêm một trang trắng — chọn vị trí (đầu/cuối/sau trang)":
      "Add a blank page — pick position (start/end/after a page)",
    "Tách": "Extract",
    "Tách các trang đang chọn ra PDF mới": "Extract the selected pages into a new PDF",
    "Xoay trái 90°": "Rotate left 90°",
    "Xoay phải 90°": "Rotate right 90°",
    "Xóa trang đang chọn": "Delete selected pages",
    "Chỉnh sửa": "Edit",
    "Chỉnh sửa: chú thích, watermark, redact, điền form":
      "Edit: annotate, watermark, redact, fill forms",
    "Sửa chữ": "Edit text",
    "Sửa trực tiếp chữ gốc của PDF (chỉ PDF có text thật, không phải scan)":
      "Edit the PDF's original text directly (real-text PDFs only, not scans)",
    "Searchable": "Searchable",
    "Tạo PDF tìm-kiếm-được (OCR thêm lớp text vô hình)":
      "Make a searchable PDF (OCR adds an invisible text layer)",
    "Dịch": "Translate",
    "Dịch PDF (AI) — giữ layout, xuất file mới. Chỉ PDF có text thật.":
      "Translate PDF (AI) — keep layout, export a new file. Text-based PDFs only.",
    "Nén": "Compress",
    "Nén PDF (giảm dung lượng ảnh)": "Compress PDF (shrink image size)",
    "So sánh": "Compare",
    "So sánh 2 file PDF — chỉ ra trang & dòng khác nhau":
      "Compare 2 PDFs — highlight changed pages & lines",
    "Copy ảnh": "Copy image",
    "Sao chép ảnh": "Copy image",
    "Sao chép vùng…": "Copy region…",
    "Dán ảnh vào trang": "Paste image onto page",
    // Object context menu while annotating (editor.js) — distinct from the image menu
    // above: these act on overlay OBJECTS (cloud / box / text box / arrow…).
    "Sao chép": "Copy",
    "Dán vào trang này": "Paste onto this page",
    "Không có ảnh ở vị trí này": "No image at this spot",
    "Copy ảnh trong trang — bấm vào ảnh để copy, hoặc kéo chọn một vùng. Dán (Ctrl+V) sang app khác hoặc ngược lại vào trang.":
      "Copy an image from the page — click an image, or drag to select a region. Paste (Ctrl+V) into another app, or back onto a page.",
    "Tách file, xuất/chuyển ảnh ↔ PDF, khoá file":
      "Split file, export/convert images ↔ PDF, lock file",
    "Chuyển đổi": "Convert",
    "Trang": "Pages",
    "Tách thành nhiều file…": "Split into multiple files…",
    "Đánh số trang…": "Add page numbers…",
    "Ảnh": "Images",
    "Trang PDF → ảnh…": "PDF pages → images…",
    "Ảnh → PDF…": "Images → PDF…",
    "Xuất ảnh trong PDF…": "Export images in PDF…",
    "Xuất ra Office (Word/Excel/CSV)…": "Export to Office (Word/Excel/CSV)…",
    "Chuyển nội dung PDF (chữ + bảng) sang Word/Excel/CSV có thể chỉnh sửa. Chỉ PDF có text thật.":
      "Convert the PDF's content (text + tables) into editable Word/Excel/CSV. Text-based PDFs only.",
    "Xuất PDF ra Office": "Export PDF to Office",
    "Chuyển nội dung PDF (chữ + bảng) sang file có thể chỉnh sửa. Excel/CSV giữ bảng theo đúng hàng/cột; Word giữ toàn văn kèm bảng. Chỉ hỗ trợ PDF có text thật (không phải bản scan — nếu là scan hãy chạy \"OCR văn bản\" trước).":
      "Convert the PDF's content (text + tables) into an editable file. Excel/CSV keep tables as real rows × columns; Word keeps the full text with tables. Text-based PDFs only (not scans — run \"OCR text\" first if it's a scan).",
    "Excel (.xlsx) — bảng theo hàng/cột": "Excel (.xlsx) — tables as rows/columns",
    "Word (.docx) — toàn văn + bảng": "Word (.docx) — full text + tables",
    "CSV (.csv) — bảng dạng văn bản": "CSV (.csv) — tables as text",
    "Bảo mật": "Security",
    "Khoá file (đặt mật khẩu)…": "Lock file (set password)…",
    "Bóc tách": "Extract fields",
    "Xuất": "Export",
    "Ký số": "Sign",
    "OCR + bóc tách field bằng AI": "OCR + AI field extraction",

    // --- overlay editor toolbar ---
    "Chọn / di chuyển / đổi kích thước": "Select / move / resize",
    "Hộp văn bản": "Text box",
    "Tô sáng": "Highlight",
    "Vẽ tay": "Freehand draw",
    "Khoanh vùng — khung chữ nhật": "Region — rectangle",
    "Khoanh vùng — elip / tròn": "Region — ellipse / circle",
    "Khoanh mây (revision cloud) — chuẩn kỹ thuật / xây dựng":
      "Revision cloud — engineering / construction standard",
    "Mũi tên chỉ dẫn": "Callout arrow",
    // NOTE these two carry the "(phím …)" suffix while their neighbours above do
    // not. buildRegistry matches the WHOLE title attribute, so a key without the
    // suffix never fires — which is why the older tool tooltips are in fact still
    // untranslated. Keep new keys verbatim-identical to the markup.
    "Dấu tích ✓ — đúng / đã kiểm (phím K)": "Tick ✓ — correct / checked (key K)",
    "Dấu chéo ✗ — sai / loại bỏ (phím J)": "Cross ✗ — wrong / rejected (key J)",
    "Ghi chú (comment) gắn vào một điểm": "Note (comment) pinned to a point",
    "Chèn ảnh / chữ ký": "Insert image / signature",
    "Che thông tin (an toàn — xoá nội dung gốc)":
      "Redact (safe — removes the original content)",
    "Màu (tô sáng / chữ / nét vẽ)": "Color (highlight / text / stroke)",
    "Màu": "Color",
    "Màu che thông tin": "Redaction color",
    "Màu che": "Redact color",
    "Font chữ": "Font",
    "Sans (mặc định)": "Sans (default)",
    "Serif (Times)": "Serif (Times)",
    "Mono (Courier)": "Mono (Courier)",
    "Font máy": "System fonts",
    "Cỡ chữ (điểm)": "Font size (pt)",
    "Cỡ chữ": "Font size",
    "Cỡ": "Size",
    // Cỡ nhãn (P7, BI-112): the label size of an arrow / a dimension line.
    "Cỡ nhãn": "Label size",
    "Cỡ chữ nhãn của mũi tên / số đo (điểm) — áp cho mục đang chọn và các mũi tên, đường đo vẽ sau":
      "Font size of an arrow's label / a measurement (pt) — applies to the selection and to arrows and dimension lines you draw next",
    "In đậm": "Bold",
    "In nghiêng": "Italic",
    "Gạch chân": "Underline",
    // Sửa chữ gốc: Gạch ngang + Căn lề (P8, BI-114)
    "Gạch ngang (gạch giữa chữ)": "Strikethrough",
    "Căn trái (như chữ gốc bắt đầu)": "Align left (where the original run starts)",
    "Căn giữa — giữ tâm của đoạn chữ gốc": "Centre — keeps the original run's centre",
    "Căn phải — giữ mép phải của đoạn chữ gốc (cột số tiền)": "Align right — keeps the original run's right edge (amount columns)",
    // Text-box rotation (v0.2.63). "Xoay" is already the page-rotation verb elsewhere
    // in the app, and reusing it here is deliberate — it is the same gesture on a
    // different object, and the control only appears while a text box is in play.
    "Xoay": "Rotate",
    "Xoay chữ trong hộp văn bản (độ, ngược chiều kim đồng hồ). Xoay được cả hộp đã gõ xong và hộp mở lại từ file đã lưu.":
      "Rotate the text in a text box (degrees, anti-clockwise). Works on a box you have finished typing and on one reopened from a saved file.",
    "Xoay thêm 90° ngược chiều kim đồng hồ": "Turn a further 90° anti-clockwise",
    "Độ dày nét vẽ / nét viền": "Stroke / outline width",
    "Nét": "Line",
    "Kiểu nét": "Line style",
    "Liền": "Solid",
    "Nét đứt": "Dashed",
    "Chấm": "Dotted",
    "Kiểu nét: liền, nét đứt hoặc chấm — áp cho hình đang chọn và các hình vẽ sau":
      "Line style: solid, dashed or dotted — applies to the selected shape and to shapes you draw next",
    "Màu nền: bên trong hình khoanh vùng, hoặc phía sau chữ của hộp văn bản":
      "Fill colour: inside a drawn region, or behind a text box's words",
    "Nền": "Fill",
    // ---- Trang ẩn có khoá (page vault) ----
    "Ẩn trang bằng mật khẩu": "Hide pages with a password",
    "Nhập lại mật khẩu": "Re-enter the password",
    "Đặt mật khẩu mở lại trang…": "Set the password that reopens the page…",
    "Gõ lại đúng mật khẩu trên…": "Type the same password again…",
    "Gợi ý (tuỳ chọn, ai mở file cũng đọc được)":
      "Hint (optional — anyone who opens the file can read it)",
    "Ví dụ: tên dự án viết tắt": "e.g. the project's short name",
    "⚠️ Mất mật khẩu là mất trang — không có cách khôi phục.":
      "⚠️ Lose the password and the page is lost — there is no recovery.",
    "Chỉ Nabu PDF mở lại được trang ẩn; phần mềm khác chỉ thấy trang giữ chỗ. Ẩn xong, lịch sử hoàn tác sẽ bị xoá để bản gốc không còn nằm lại trong bộ nhớ hay trong file phục hồi.":
      "Only Nabu PDF can reopen a hidden page; other software sees the placeholder sheet. Once hidden, the undo history is cleared so the original does not linger in memory or in the crash-recovery file.",
    "Ẩn trang": "Hide pages",
    "Ẩn trang này bằng mật khẩu…": "Hide this page with a password…",
    "Ẩn các trang đang chọn bằng mật khẩu…": "Hide the selected pages with a password…",
    "Bỏ ẩn trang này…": "Unhide this page…",
    "Bỏ ẩn các trang đang chọn…": "Unhide the selected pages…",
    "Xuất bản sao KHÔNG kèm trang ẩn…": "Export a copy WITHOUT the hidden pages…",
    "Trang đã ẩn — chuột phải để mở lại bằng mật khẩu":
      "Hidden page — right-click to reopen it with the password",
    "Chuột phải lên trang có 🔒 để mở lại bằng mật khẩu":
      "Right-click a page marked 🔒 to reopen it with the password",
    "Tắt nền — vật thể chỉ còn viền/chữ. Bỏ tick để bật lại đúng màu và độ mờ đang hiện":
      "Turn the background off — only the outline/text is left. Untick to bring it back at exactly the colour and opacity shown",
    "Không nền": "No background",
    "Đóng dấu mờ lên mọi trang": "Stamp a watermark on every page",
    "Điền form": "Fill form",
    "Điền các trường biểu mẫu PDF": "Fill PDF form fields",
    "Đảo chiều": "Reverse",
    "Đảo chiều mũi tên đang chọn — mũi nhọn sang đầu kia (nhãn đi theo mũi nhọn)":
      "Reverse the selected arrow — the head swaps ends (the label follows the head)",
    "Sao chép mục đang chọn (Ctrl+C) — giữ Ctrl bấm để chọn nhiều mục; dán được sang trang khác, kể cả sau khi Áp dụng":
      "Copy the selected item (Ctrl+C) — Ctrl+click to select several; can be pasted on another page, even after Apply",
    "Dán mục đã sao chép vào trang đang xem (Ctrl+V)":
      "Paste the copied item onto the page you are viewing (Ctrl+V)",
    "Xoá mục": "Delete item",
    "Đưa lên trên cùng": "Bring to front",
    "Đưa lên một lớp": "Bring forward",
    "Đưa xuống một lớp": "Send backward",
    "Đưa xuống dưới cùng": "Send to back",
    "Lật ngang": "Flip horizontally",
    "Lật dọc": "Flip vertically",
    "Đặt lại xoay / lật": "Reset rotation / flip",
    "Xoá mục đang chọn (Delete)": "Delete the selected item (Delete)",
    "Ghi mọi thay đổi vào tài liệu và thoát": "Bake all changes into the document and exit",
    "Xong": "Done",
    "Bỏ mọi thay đổi chưa ghi và thoát (Ctrl+Z để hoàn tác từng bước)":
      "Discard unbaked changes and exit (Ctrl+Z to undo step by step)",
    "Hủy bỏ": "Cancel",

    // --- native text-edit toolbar ---
    "Sửa chữ gốc": "Edit original text",
    "Giữ nguyên (font gốc)": "Keep original font",
    "Mặc định (Việt)": "Default (Vietnamese)",
    "Màu chữ": "Text color",
    "Chữ": "Text",
    "Màu nền (tô sau chữ)": "Background color (behind text)",
    "Ghi các sửa đổi vào tài liệu (Ctrl+Enter khi đang sửa 1 đoạn cũng lưu ngay)":
      "Write edits into the document (Ctrl+Enter also applies the current span)",
    "Áp dụng": "Apply",
    "Thoát chế độ sửa chữ": "Exit text-edit mode",
    "Thoát": "Exit",

    // --- sidebar / empty state ---
    "Chọn tất cả": "Select all",
    // --- left column modes (side-panels.js) ---
    "Trang — hình thu nhỏ các trang": "Pages — page thumbnails",
    "Dấu trang (mục lục) của tài liệu": "The document's bookmarks (table of contents)",
    "Dấu trang": "Bookmarks",
    "Mở hết": "Expand all",
    "Thu hết": "Collapse all",
    "Mở hết các nhánh": "Expand every branch",
    "Thu hết các nhánh": "Collapse every branch",
    "Chưa có tài liệu.": "No document open.",
    "Đang đọc dấu trang…": "Reading bookmarks…",
    "Đang đọc file…": "Reading the file…",
    "Chưa mở được file": "The file could not be opened",
    "Ổ đĩa phản hồi chậm hoặc file đang bị chương trình khác giữ. Nabu sẽ tự mở ngay khi đọc được.": "The drive is slow to respond, or another program is holding the file. Nabu will open it as soon as it can be read.",
    "Không còn thấy file này trên đĩa. Có thể file đã bị đổi tên, chuyển chỗ hoặc xoá.": "This file is no longer on the drive. It may have been renamed, moved or deleted.",
    "Ổ đĩa không phản hồi. Hãy kiểm tra kết nối mạng hoặc ổ đĩa rồi thử lại.": "The drive is not responding. Check the network connection or the drive, then try again.",
    "File đang bị chương trình khác giữ. Hãy đóng chương trình đó rồi thử lại.": "Another program is holding this file. Close that program, then try again.",
    "Windows không cho đọc file này. Hãy kiểm tra quyền truy cập rồi thử lại.": "Windows will not allow this file to be read. Check its permissions, then try again.",
    "Không đọc được file này từ ổ đĩa.": "This file could not be read from the drive.",
    "Thử lại": "Try again",
    "Đã đọc xong file": "Finished reading",
    "Mở trong tab mới": "Open in a new tab",
    "Không đọc được dấu trang của tài liệu này.": "Couldn't read this document's bookmarks.",
    "Tài liệu này không có dấu trang.": "This document has no bookmarks.",
    "(không tên)": "(untitled)",
    "Liên kết ra ngoài: {u}": "External link: {u}",
    "Dấu trang này trỏ tới một trang không còn trong tài liệu.": "This bookmark points to a page that is no longer in the document.",
    // Chú thích tab (Đợt 2b). Deliberately NO key for the bare word "Chú thích": it would
    // also re-translate the toolbar's "Chú thích" button, which the app keeps as a name.
    "Chú thích — mọi ghi chú, hộp chữ, hình vẽ trong tài liệu, kể cả do phần mềm khác tạo":
      "Annotations — every note, text box and drawing in the document, including ones made in other software",
    "Danh sách chú thích — mở tab Chú thích ở cột trái: mọi ghi chú, hộp chữ, hình vẽ, bấm để nhảy tới":
      "Annotation list — opens the Chú thích tab in the left column: every note, text box and drawing; click one to jump to it",
    "Lọc theo loại chú thích": "Filter by annotation type",
    "Lọc theo người tạo": "Filter by author",
    "Mọi loại": "All types",
    "Mọi người": "Everyone",
    "Đang đọc chú thích…": "Reading annotations…",
    "Không đọc được danh sách chú thích của tài liệu này.": "Couldn't read this document's annotations.",
    "Tài liệu này chưa có chú thích nào.": "This document has no annotations yet.",
    "Chưa có chú thích nào. Dùng các công cụ trên thanh Chú thích để thêm.": "No annotations yet. Use the tools on the Chú thích bar to add some.",
    "{n} trả lời": "{n} replies",
    "Chú thích từ phần mềm khác — chưa sửa được trong Nabu.": "Made in other software — not editable in Nabu yet.",
    // annotation type labels (annot-scan.js KIND_LABEL / SUBTYPE_LABEL / EXTRA_LABEL)
    "Ghi chú": "Note",
    "Ảnh / chữ ký": "Image / signature",
    "Mũi tên": "Arrow",
    "Hình chữ nhật": "Rectangle",
    "Hình elip": "Ellipse",
    "Khoanh mây": "Revision cloud",
    "Khoanh mây tự do": "Freehand cloud",
    "Nét vẽ tay": "Freehand",
    "Hình tự do": "Polygon (freehand)",
    "Tô sáng chữ": "Text highlight",
    "Dấu ✓": "Tick ✓",
    "Dấu ✗": "Cross ✗",
    "Tô sáng vùng": "Area highlight",
    "Vùng bôi đen": "Redaction",
    "Đo kích thước": "Dimension",
    "Đường kẻ": "Line",
    "Đa giác": "Polygon",
    "Đường gấp khúc": "Polyline",
    "Gạch lượn sóng": "Squiggly underline",
    "Con dấu / ảnh": "Stamp / image",
    "Dấu chèn": "Caret",
    "Tệp đính kèm": "File attachment",
    "Âm thanh": "Sound",
    "Vùng chờ bôi đen": "Pending redaction",
    "Hộp văn bản có mũi tên": "Callout",
    "Mở một file PDF để bắt đầu": "Open a PDF file to get started",
    "Kéo–thả file vào đây, hoặc bấm": "Drag & drop a file here, or click",
    "Gộp nhiều PDF thành một file…": "Combine several PDFs into one file…",
    "Xem · gộp nhiều file · ghép · tách · chèn · xoay · xóa · sắp xếp · chú thích · khoanh vùng · ghi chú · watermark · redact · sửa chữ · OCR — chạy hoàn toàn trên máy.":
      "View · combine · merge · split · insert · rotate · delete · reorder · annotate · region · note · watermark · redact · edit text · OCR — all fully on your machine.",

    // --- extraction panel ---
    "Bóc tách hợp đồng": "Contract extraction",
    "Đóng": "Close",
    "Mẫu trường": "Field template",
    "Phạm vi": "Scope",
    "Tất cả trang": "All pages",
    "Trang đang chọn": "Selected pages",
    "Bóc tách (OCR + AI)": "Extract (OCR + AI)",
    "Trường tùy chỉnh": "Custom fields",
    "Nhập tên trường muốn bóc tách (mỗi dòng một trường).":
      "Enter the field names to extract (one per line).",
    "+ Thêm trường": "+ Add field",
    "Xuất:": "Export:",
    "Văn bản OCR thô": "Raw OCR text",

    // --- edit toolbar: cloud-pen / fill-opacity / image multi-page ---
    "Khoanh mây tự do — vẽ bút (giữ chuột kéo) hoặc bấm từng điểm":
      "Freehand revision cloud — draw with the pen (drag) or click point by point",
    "Độ mờ nền: 0% = tắt nền (tự tick Không nền), 100% = đặc kín. Hộp văn bản và hình khoanh vùng nhớ riêng hai bộ giá trị":
      "Fill opacity: 0% = background off (ticks Không nền for you), 100% = fully opaque. Text boxes and drawn regions remember separate values",
    "Mờ nền": "Fill opacity",
    "Xem trước nền: đúng màu và đúng độ mờ đang đặt, trên ô kẻ caro nên 30% trông ra 30%":
      "Fill preview: the exact colour and opacity set, over a checkerboard so 30% looks like 30%",
    "Sao chép ảnh/chữ ký đang chọn sang nhiều trang (cùng vị trí)":
      "Copy the selected image/signature to multiple pages (same position)",
    "Áp nhiều trang": "Apply to pages",
    "Áp ảnh / chữ ký cho nhiều trang": "Apply image / signature to multiple pages",
    "Sao chép ảnh đang chọn (giữ nguyên vị trí và kích thước) sang các trang bạn nhập.":
      "Copy the selected image (keeping its position and size) to the pages you enter.",
    "Khoảng trang": "Page range",
    "vd: 1-3, 5, 8-10": "e.g. 1-3, 5, 8-10",
    "Áp dụng": "Apply",

    // --- watermark dialog ---
    "Watermark (đóng dấu mờ)": "Watermark",
    "Nội dung": "Text",
    "Góc (°)": "Angle (°)",
    "Độ mờ": "Opacity",
    "Hủy": "Cancel",
    "Thêm vào mọi trang": "Add to every page",

    // --- insert/merge position picker ---
    "Chọn vị trí": "Choose position",
    "Vị trí": "Position",
    "Cuối tài liệu": "End of document",
    "Đầu tài liệu": "Start of document",
    "Sau một trang cụ thể…": "After a specific page…",
    "Sau trang số": "After page number",
    "Tiếp tục": "Continue",

    // --- form-fill dialog ---
    "Điền biểu mẫu PDF": "Fill PDF form",
    "Khóa giá trị sau khi điền (flatten)": "Lock values after filling (flatten)",

    // --- password prompt ---
    "PDF có mật khẩu": "Password-protected PDF",
    "File này được bảo vệ bằng mật khẩu. Nhập mật khẩu để mở.":
      "This file is password-protected. Enter the password to open it.",
    "Mật khẩu": "Password",
    "Nhập mật khẩu mở file…": "Enter the open password…",
    "Hiện / ẩn mật khẩu": "Show / hide password",
    "Mở khoá": "Unlock",

    // --- compress dialog ---
    "Nén PDF": "Compress PDF",
    "Mức nén": "Compression level",
    "Mạnh — màn hình (~96 DPI)": "Strong — screen (~96 DPI)",
    "Vừa — ebook (~150 DPI)": "Medium — ebook (~150 DPI)",
    "Nhẹ — in ấn (~300 DPI)": "Light — print (~300 DPI)",
    "Không giảm chất lượng (chỉ dọn rác)": "No quality loss (cleanup only)",
    "Chỉ ảnh độ phân giải cao bị hạ xuống mức đã chọn; văn bản và vector giữ nguyên.":
      "Only high-resolution images are downscaled; text and vectors are untouched.",
    "Nén & lưu": "Compress & save",
    // Live readout + the heads-up for documents big enough to hurt (see
    // updateCompressEta / runCompress in app.js).
    "{n} giây": "{n} sec",
    "{n} phút": "{n} min",
    "Tài liệu {size} · ước tính khoảng {time}": "Document {size} · roughly {time}",
    "tài liệu rất lớn, máy sẽ cần nhiều RAM": "very large document, this needs a lot of RAM",
    "Đang nén PDF… (khoảng {time})": "Compressing PDF… (about {time})",
    "Tài liệu {size} — nén có thể mất khoảng {time} và dùng nhiều bộ nhớ. Đang chạy vẫn bấm Hủy được. Tiếp tục?":
      "This document is {size} — compressing may take about {time} and use a lot of memory. You can press Cancel while it runs. Continue?",
    // Nút Hủy của lớp phủ + hai câu quanh nó (BI-126).
    "Đang hủy…": "Cancelling…",
    "Đã hủy nén.": "Compression cancelled.",
    "Đã hủy tách.": "Split cancelled.",
    "Đã hủy đánh số.": "Page numbering cancelled.",
    // Chip "đang sửa file đã ký" ở thanh trạng thái (BI-146).
    "⚠ Đang sửa file đã ký ({n} chữ ký)": "⚠ Editing a signed file ({n} signatures)",
    "File trên đĩa đang có {n} chữ ký số. Khi lưu, ứng dụng sẽ hỏi cách xử lý: «Lưu nối thêm» giữ nguyên bản đã ký (trình đọc PDF vẫn có thể báo chữ ký không hợp lệ); ghi đè sẽ làm mất chữ ký. Chưa lưu thì vẫn hoàn tác được (Ctrl+Z).":
      "The file on disk has {n} digital signature(s). When you save you will be asked how to handle them: “Append save” keeps the signed original intact (PDF readers may still report the signature as invalid); overwriting loses the signatures. Until you save, you can still undo (Ctrl+Z).",
    "Không gửi được lệnh hủy: ": "Could not send the cancel command: ",

    // --- translate dialog ---
    "Dịch PDF (AI)": "Translate PDF (AI)",
    "Dịch giữ nguyên bố cục — xuất ra file PDF mới. Chỉ hỗ trợ PDF có text thật (không phải scan). Cần Gemini API key.":
      "Translate while keeping the layout — exports a new PDF. Text-based PDFs only (not scans). Requires a Gemini API key.",
    "Ngôn ngữ nguồn": "Source language",
    "Tự nhận diện": "Auto-detect",
    "Tiếng Việt": "Vietnamese",
    "Tiếng Anh": "English",
    "Tiếng Nhật": "Japanese",
    "Tiếng Hàn": "Korean",
    "Tiếng Trung": "Chinese",
    "Tiếng Pháp": "French",
    "Tiếng Đức": "German",
    "Dịch sang": "Translate to",
    "Toàn bộ tài liệu": "Whole document",
    "Chỉ các trang đang chọn": "Selected pages only",
    "Giữ nguyên số / ngày / email / mã (không dịch)":
      "Keep numbers / dates / emails / codes (don't translate)",
    "Dịch (AI)": "Translate (AI)",

    // --- lock PDF dialog ---
    "Khoá file PDF": "Lock PDF file",
    "Đặt mật khẩu để mở file. Người không có mật khẩu sẽ không xem được nội dung.":
      "Set an open password. Anyone without it cannot view the contents.",
    "Mật khẩu mở file": "Open password",
    "Nhập mật khẩu…": "Enter a password…",
    "Nhập lại mật khẩu": "Confirm password",
    "Nhập lại để xác nhận…": "Re-enter to confirm…",
    "Quyền hạn (tuỳ chọn)": "Permissions (optional)",
    "Cho phép in": "Allow printing",
    "Cho phép sao chép nội dung": "Allow copying content",
    "Cho phép chỉnh sửa": "Allow editing",
    "Cho phép chú thích": "Allow annotations",
    "Khoá & lưu": "Lock & save",

    // --- PDF → images dialog ---
    "Trang PDF → ảnh": "PDF pages → images",
    "Mỗi trang được xuất thành một ảnh; tất cả gói trong một file .zip.":
      "Each page is exported as one image; all bundled in a single .zip.",
    "Định dạng": "Format",
    "PNG (nét, file lớn hơn)": "PNG (sharp, larger file)",
    "JPG (nhẹ hơn)": "JPG (smaller)",
    "Độ phân giải": "Resolution",
    "96 DPI — màn hình": "96 DPI — screen",
    "150 DPI — vừa": "150 DPI — medium",
    "300 DPI — in ấn": "300 DPI — print",
    "Xuất & lưu": "Export & save",

    // --- split dialog ---
    "Tách PDF thành nhiều file": "Split PDF into multiple files",
    "Chia tài liệu thành nhiều PDF nhỏ; tất cả gói trong một file .zip.":
      "Split the document into several smaller PDFs; all bundled in a single .zip.",
    "Cách tách": "Split method",
    "Mỗi N trang thành 1 file": "Every N pages into 1 file",
    "Theo khoảng trang tùy chọn": "By custom page ranges",
    "Số trang mỗi file": "Pages per file",
    "Khoảng trang (vd: 1-3,5,8-10)": "Page ranges (e.g. 1-3,5,8-10)",
    "Tách & lưu": "Split & save",

    // --- readiness badges (OCR engine vs AI API key) ---
    "OCR: sẵn sàng": "OCR: ready",
    "OCR: đang tải…": "OCR: loading…",
    "OCR: lỗi": "OCR: error",
    // --- bản Lite (BI-147): renderer/edition.js viết lại chữ OCR; mỗi chuỗi mới cần mục EN ở đây ---
    "Engine: sẵn sàng": "Engine: ready",
    "Engine: đang tải…": "Engine: loading…",
    "Engine: lỗi": "Engine: error",
    "Engine xử lý trên máy: nén, tách, so sánh, sửa chữ. KHÔNG gồm tính năng AI — xem badge API bên cạnh.":
      "On-device engine: compress, split, compare, edit text. Does NOT cover the AI feature — see the API badge next to it.",
    "Đã có API key — Dịch (AI) dùng được. Bấm để đổi key.":
      "API key set — Translate (AI) is available. Click to change it.",
    "Chưa có API key — Dịch (AI) sẽ không chạy. Bấm để nhập key.":
      "No API key — Translate (AI) will not run. Click to enter one.",
    "Cài đặt — API key cho Dịch AI": "Settings — API key for AI translation",
    "Chọn hoặc gõ tên model Gemini dùng cho Dịch": "Pick or type the Gemini model used for translation",
    "Văn bản (nhanh)": "Text (fast)",
    "API: đã có key": "API: key set",
    "API: chưa có key": "API: no key",
    "Engine xử lý trên máy": "On-device processing engine",
    "Engine xử lý trên máy: OCR, nén, tách, so sánh, sửa chữ. KHÔNG gồm tính năng AI — xem badge API bên cạnh.":
      "On-device engine: OCR, compress, split, compare, edit text. Does NOT cover the AI features — see the API badge next to it.",
    "Engine xử lý trên máy gặp lỗi.": "The on-device engine failed.",
    "API key cho tính năng AI — bấm để nhập": "API key for the AI features — click to enter one",
    "Đã có API key — Bóc tách và Dịch (AI) dùng được. Bấm để đổi key.":
      "API key set — Extract and Translate (AI) are available. Click to change it.",
    "Chưa có API key — Bóc tách và Dịch (AI) sẽ không chạy. Bấm để nhập key.":
      "No API key — Extract and Translate (AI) will not run. Click to enter one.",
    "Chưa đọc được trạng thái API key — cần engine chạy trước. Bấm để mở Cài đặt.":
      "API key status unknown — the engine must be running first. Click to open Settings.",

    // --- delete page range dialog ---
    "Xoá nhiều trang theo khoảng": "Delete a range of pages",
    "Xoá nhiều trang theo khoảng…": "Delete a range of pages…",
    "Nhập từ trang X đến trang Y, trừ ra vài trang — không cần tick chọn":
      "Enter from page X to page Y, minus a few exceptions — no ticking required",
    "Nhập khoảng trang cần xoá, rồi liệt kê những trang muốn GIỮ LẠI trong khoảng đó.":
      "Enter the range of pages to delete, then list the pages to KEEP within that range.",
    "Từ trang": "From page",
    "Đến trang": "To page",
    "Trừ các trang (giữ lại) — vd: 3, 5-7": "Except (keep) these pages — e.g. 3, 5-7",
    "Xoá trang": "Delete pages",
    // Live summary + refusals (dynamic, via t()).
    "Sẽ xoá {n} trang: {list} · còn lại {kept} trang.":
      "Will delete {n} pages: {list} · {kept} pages left.",
    "Không thể xoá tất cả trang — phải giữ lại ít nhất 1 trang.":
      "Can't delete every page — at least 1 page must remain.",
    "Không có trang nào để xoá — kiểm tra lại khoảng trang.":
      "No pages to delete — check the range.",

    // --- thumbnail page menu (right-click) + toolbar page shortcuts ---
    "Trang {n}": "Page {n}",
    "{n} trang đang chọn": "{n} pages selected",
    "Thêm trang trắng phía trên": "Add a blank page above",
    "Thêm trang trắng phía dưới": "Add a blank page below",
    "Chèn PDF khác phía dưới…": "Insert another PDF below…",
    "Tách trang này ra file mới…": "Extract this page into a new file…",
    "Tách các trang đang chọn ra file mới…": "Extract the selected pages into a new file…",
    "Xoá trang này": "Delete this page",
    "Xoá các trang đang chọn": "Delete the selected pages",
    "Xoay trái 90° (trang đang chọn)": "Rotate left 90° (selected pages)",
    "Xoay phải 90° (trang đang chọn)": "Rotate right 90° (selected pages)",

    // --- moving pages between two open documents (renderer/page-move.js) ---
    "Chuyển trang này sang tài liệu khác…": "Move this page to another document…",
    "Chuyển các trang đang chọn sang tài liệu khác…": "Move the selected pages to another document…",
    "Copy {n} trang tới (nối vào cuối)": "Copy {n} page(s) to (appended at the end)",
    "Không có tài liệu nào khác đang mở": "No other document is open",
    "Cửa sổ {w} · ": "Window {w} · ",
    "Đang chuẩn bị trang…": "Preparing pages…",
    "Đã copy {n} trang{where}.": "Copied {n} page(s){where}.",
    "Đã chuyển {n} trang{where}.": "Moved {n} page(s){where}.",
    "Đã nhận {n} trang từ {from}.": "Received {n} page(s) from {from}.",
    "Xoá khỏi bản gốc": "Remove from the original",
    "Tài liệu đã thay đổi — không xoá trang gốc nữa.":
      "The document changed — the original pages were kept.",
    // Refusals. Worded from the SOURCE window's point of view, because that is where
    // the hand that started the transfer is looking (SPEC-page-drag.md §4.1b).
    "Tài liệu đích chưa mở file nào.": "The destination has no document open.",
    "Tài liệu đích đang chú thích dở.": "The destination is in the middle of annotating.",
    "Tài liệu đích đang sửa chữ dở.": "The destination is in the middle of editing text.",
    "Thả vào cột trang (danh sách trang bên trái) của cửa sổ đích.":
      "Drop onto the destination's page column (the page list on the left).",
    "Tài liệu đích đang bận — thử lại sau.": "The destination is busy — try again.",
    "Không tìm thấy tài liệu đích.": "Destination document not found.",
    "Đó chính là tài liệu này.": "That is this document.",
    "Không có trang nào để chuyển.": "No pages to move.",
    "Đang chú thích / sửa chữ dở — bấm Xong trước khi chuyển trang.":
      "An annotation / text edit is still open — press Xong before moving pages.",
    "Không bóc được trang ra khỏi tài liệu này.": "Could not lift the pages out of this document.",
    "Tài liệu đích không chèn được trang.": "The destination could not insert the pages.",
    "Không chuyển được trang sang tài liệu đích.": "Could not move the pages to the destination.",
    // Short forms — these sit inside a menu label, where a sentence does not fit.
    "chưa mở file": "no document",
    "đang chú thích": "annotating",
    "đang sửa chữ": "editing text",
    "cần bản quyền": "licence needed",
    "đang bận": "busy",
    "không nhận được": "cannot accept",
    // These five are the CURRENT Trang ▾ labels. The dictionary still carried the
    // pre-overhaul wording (and "Xóa" where the markup says "Xoá"), so the menu was
    // silently untranslated; the new toolbar tooltips reuse the same strings.
    "Ghép PDF khác vào…": "Merge another PDF in…",
    "Chèn trang từ PDF khác…": "Insert pages from another PDF…",
    "Thêm trang trắng…": "Add a blank page…",
    "Tách trang đang chọn ra file mới": "Extract the selected pages into a new file",
    "Xoá trang đang chọn": "Delete the selected pages",
    "Chọn vị trí (đầu/cuối/sau trang)": "Pick a position (start / end / after a page)",

    // --- combine dialog ---
    "Gộp nhiều PDF thành một file": "Combine several PDFs into one file",
    "Chọn nhiều file rồi kéo–thả (hoặc nút ↑/↓) để sắp xếp thứ tự. Không cần mở file nào trước.":
      "Pick several files, then drag & drop (or ↑/↓) to reorder. No need to open a file first.",
    "Thêm file PDF…": "Add PDF files…",
    "Gộp & lưu": "Combine & save",

    // --- page numbers dialog ---
    "Đánh số trang": "Add page numbers",
    "Thêm số trang vào tài liệu đang mở. Xem trước ngay trên trang — có thể Hoàn tác (Ctrl+Z) trước khi Lưu.":
      "Add page numbers to the open document. Preview on the page — Undo (Ctrl+Z) before saving.",
    "Kiểu số": "Number style",
    "1 / N (kèm tổng số trang)": "1 / N (with total pages)",
    "Trang 1": "Page 1",
    "Trang 1 / N": "Page 1 / N",
    "Dưới — giữa": "Bottom — center",
    "Dưới — phải": "Bottom — right",
    "Dưới — trái": "Bottom — left",
    "Trên — giữa": "Top — center",
    "Trên — phải": "Top — right",
    "Trên — trái": "Top — left",
    "Bắt đầu từ số": "Start from number",
    "Bỏ qua trang đầu": "Skip first pages",
    "Đánh số & áp dụng": "Number & apply",

    // --- images → PDF dialog ---
    "Ảnh → PDF": "Images → PDF",
    "Chọn các ảnh để gộp thành một PDF (theo đúng thứ tự chọn).":
      "Pick images to combine into one PDF (in the order selected).",
    "Chọn ảnh…": "Choose images…",
    "Khổ trang": "Page size",
    "Vừa khít ảnh (không lề)": "Fit the image (no margin)",
    "A4 dọc (căn giữa)": "A4 portrait (centered)",
    "Tạo PDF & lưu": "Create PDF & save",

    // --- settings dialog ---
    "Cài đặt": "Settings",
    "Bản quyền": "License",
    "Đang kiểm tra…": "Checking…",
    "Dán license key (NABU1…)": "Paste a license key (NABU1…)",
    "Kích hoạt": "Activate",
    "Gỡ bản quyền": "Remove license",
    "Mã máy (HWID)": "Machine ID (HWID)",
    "Gửi mã này cho nhà phát hành để được cấp key khóa theo máy.":
      "Send this ID to the publisher to be issued a machine-locked key.",
    "Mã định danh máy này": "This machine's identifier",
    "Sao chép mã máy": "Copy machine ID",
    "Gemini API key": "Gemini API key",
    "Model Gemini": "Gemini model",
    "Chọn hoặc gõ tên model Gemini dùng cho Bóc tách / Dịch":
      "Pick or type the Gemini model used for extraction / translation",
    "Dán API key vào đây…": "Paste your API key here…",
    "Hiện / ẩn key": "Show / hide key",
    "Giao diện": "Appearance",
    "Chế độ sáng / tối": "Light / dark mode",
    "Tối": "Dark",
    "Sáng": "Light",
    "Ngôn ngữ": "Language",
    "Ngôn ngữ giao diện": "Interface language",
    "Màu chú thích mặc định": "Default annotation colour",
    "Màu của vật thể mới khi Chú thích: hộp văn bản, mũi tên, mây, chữ nhật, tròn, bút vẽ, ghi chú, đo · dấu ✓ ✗, Tô sáng và Màu che giữ màu riêng · vật thể đã vẽ không đổi":
      "The colour new annotation objects get: text box, arrow, cloud, rectangle, ellipse, pen, note, measure · the ✓ ✗ stamps, Highlight and Redact keep their own colours · objects already drawn are left alone",
    "Màu mặc định cho chú thích mới": "Default colour for new annotations",
    "Nét mặc định": "Default line width",
    "Độ dày nét (pt) của vật thể mới: bút vẽ, chữ nhật, tròn, mây, hình tự do, mũi tên, đo, dấu ✓ ✗ · vật thể đã vẽ không đổi":
      "Stroke width (pt) for new objects: pen, rectangle, ellipse, cloud, freeform shape, arrow, measure, ✓ ✗ stamps · objects already drawn are left alone",
    "Độ dày nét mặc định cho chú thích mới": "Default stroke width for new annotations",
    "Hiện đường dẫn file": "Show file path",
    "Dải đường dẫn ngay dưới thanh công cụ — tắt đi để trang rộng thêm":
      "The path strip under the toolbar — turn it off to give the page more room",
    "Kéo để đổi bề rộng · bấm đúp để về mặc định": "Drag to resize · double-click to reset",
    "Mở file mới trong": "Open new files in",
    "Áp dụng khi tab hiện tại đã có tài liệu · chọn nhiều file cùng lúc thì cả loạt vào chung một cửa sổ mới":
      "Applies when the current tab already holds a document · picking several files at once puts the whole batch in one new window",
    "Tab mới": "New tab",
    "Cửa sổ mới": "New window",
    "Mở lại phiên trước": "Reopen last session",
    "Khởi động lại app thì mở lại đúng các tab lần trước": "Reopen the same tabs the next time the app starts",
    // ("Tiếng Việt" / "Tiếng Anh" defined once in the translate-dialog block.)
    "Cập nhật phần mềm": "Software update",
    "Kiểm tra cập nhật": "Check for updates",
    "Giới thiệu": "About",
    "Phát triển bởi": "Developed by",
    "Giấy phép thư viện bên thứ ba": "Third-party library licenses",
    "Toàn văn giấy phép AGPL-3.0": "Full AGPL-3.0 license text",

    // --- compare dialog + view ---
    "So sánh hai file PDF": "Compare two PDFs",
    "Chọn 2 file. Ứng dụng chỉ ra các trang và dòng khác nhau. PDF scan sẽ được OCR để so sánh (chậm hơn). Với bản vẽ CAD/Revit, chọn chế độ \"Bản vẽ\" để so sánh hình ảnh.":
      "Pick 2 files. The app highlights changed pages and lines. Scanned PDFs are OCR'd to compare (slower). For CAD/Revit drawings, choose \"Drawing\" mode for a visual comparison.",
    "Chọn file A…": "Choose file A…",
    "Chọn file B…": "Choose file B…",
    "Chưa chọn": "Not selected",
    "Chế độ": "Mode",
    "Tự động (text, OCR khi là scan)": "Auto (text, OCR when scanned)",
    "Chỉ văn bản (nhanh, không OCR)": "Text only (fast, no OCR)",
    "Bắt buộc OCR mọi trang": "Force OCR on every page",
    "Bản vẽ (so sánh hình ảnh — CAD/Revit)": "Drawing (visual compare — CAD/Revit)",
    "Độ nhạy": "Sensitivity",
    "Thấp (bỏ qua khác biệt nhỏ)": "Low (ignore small differences)",
    "Chuẩn": "Normal",
    "Cao (bắt cả nét mảnh)": "High (catch thin strokes)",
    "So sánh PDF": "Compare PDF",
    "Thay đổi trước": "Previous change",
    "‹ Thay đổi trước": "‹ Previous change",
    "Thay đổi sau": "Next change",
    "Thay đổi sau ›": "Next change ›",
    "Thu nhỏ (−)": "Zoom out (−)",
    "Mức phóng to": "Zoom level",
    "Phóng to (+)": "Zoom in (+)",
    "Vừa bề ngang (0)": "Fit width (0)",
    "Vừa màn hình": "Fit screen",
    "Lưu bản B với đám mây revision quanh các vùng thay đổi":
      "Save file B with revision clouds around the changes",
    "Tải B đã đánh dấu": "Download marked-up B",
    "Bảng các điểm khác nhau: ảnh bản A, ảnh bản B và diễn giải. Vùng đã bỏ tick không đưa vào.":
      "A table of the differences: picture of A, picture of B and a description. Unticked regions are left out.",

    // --- print options dialog ---
    "In tài liệu": "Print document",
    "Máy in": "Printer",
    "Máy in mặc định": "Default printer",
    "Khổ giấy": "Paper size",
    "Hướng giấy": "Orientation",
    "Dọc": "Portrait",
    "Ngang": "Landscape",
    "Kiểu in": "Sides",
    "Một mặt": "One-sided",
    "Hai mặt — lật cạnh dài": "Two-sided — long edge",
    "Hai mặt — lật cạnh ngắn": "Two-sided — short edge",
    "Số bản": "Copies",
    "Trang cần in — để trống là in tất cả": "Pages to print — blank prints them all",
    "vd: 1-2, 5, 8-10": "e.g. 1-2, 5, 8-10",
    "Mở hộp thoại máy in của hệ thống": "Open the system printer dialog",
    "Máy in không hỗ trợ 2 mặt sẽ tự in 1 mặt. Khoảng trang gõ ở đây đếm theo trang tài liệu; hộp thoại của hệ thống đếm theo TỜ in ra.":
      "Printers without duplex support print one-sided. The range typed here counts document pages; the system dialog counts printed SHEETS.",

    // --- print (dynamic, app.js) ---
    "Đang chuẩn bị in…": "Preparing to print…",
    "Đang chuẩn bị in… (trang {n}/{total})": "Preparing to print… (page {n}/{total})",
    "Sẽ in tất cả {n} trang.": "Will print all {n} pages.",
    "Sẽ in {n} trang: {list}.": "Will print {n} pages: {list}.",
    "Chưa nhận ra trang nào — vd: 1-2, 5, 8-10.": "No pages recognised — e.g. 1-2, 5, 8-10.",
    "Đã gửi lệnh in.": "Sent to printer.",
    "In lỗi:": "Print error:",
    // --- text-box Format panel ---
    "Định dạng văn bản": "Text formatting",
    "Đoạn văn": "Paragraph",
    "Giãn dòng": "Line spacing",
    "Giãn đoạn": "Paragraph spacing",
    "Giãn ký tự": "Character spacing",
    "Giãn từ": "Word spacing",
    "Co giãn ngang": "Horizontal scale",
    "Gạch ngang": "Strikethrough",
    "Sắp xếp theo trang": "Arrange on page",
    "Áp dụng cho hộp văn bản đang chọn.": "Applies to the selected text box.",
    "Căn trái": "Align left",
    "Căn giữa": "Align center",
    "Căn phải": "Align right",
    "Căn đều": "Justify",
    "Giảm thụt lề": "Decrease indent",
    "Tăng thụt lề": "Increase indent",
    "Dấu đầu dòng": "Bullet list",
    "Đánh số": "Numbered list",
    "Căn giữa theo chiều ngang": "Center horizontally",
    "Căn giữa theo chiều dọc": "Center vertically",
    "Căn giữa trang": "Center on page",
    "Sát mép trái trang": "Align to left edge",
    "Sát mép phải trang": "Align to right edge",
    "Sát mép trên trang": "Align to top edge",
    "Sát mép dưới trang": "Align to bottom edge",
    // --- khung xem chỉ đọc (renderer/view.html, v0.2.69) ---
    // This file is loaded by view.html too, so the pane's chrome switches language
    // with the rest of the app instead of being a Vietnamese island beside it.
    "Trang trước": "Previous page",
    "Trang sau": "Next page",
    "Mức phóng to": "Zoom level",
    "Vừa ngang": "Fit width",
    "Vừa cả trang": "Fit whole page",
    "Vừa trang": "Fit page",
    "Đóng khung xem": "Close view pane",
    "Sửa file này": "Edit this file",
    "Mở file này ở khung chính để sửa": "Open this file in the editable pane",
    "Khung xem — chưa chọn tài liệu.": "View pane — no document selected.",

    // --- Ghép nhiều trang vào một tờ (v0.2.76) ---
    "Ghép nhiều trang vào một tờ…": "Combine several pages onto one sheet…",
    "Ghép nhiều trang vào một tờ": "Combine several pages onto one sheet",
    "Ghép 2 hoặc 4 trang vào một tờ — ví dụ 2 trang ngang vào một tờ A4 dọc":
      "Put 2 or 4 pages on one sheet — e.g. two landscape pages on one portrait A4 sheet",
    "Các trang": "Pages",
    "vd: 1-4, 7": "e.g. 1-4, 7",
    "Số trang trên một tờ": "Pages per sheet",
    "2 trang": "2 pages",
    "4 trang (2 × 2)": "4 pages (2 × 2)",
    "Khổ tờ": "Sheet size",
    "Hướng tờ": "Sheet orientation",
    "Lề ngoài (mm)": "Outer margin (mm)",
    "Giữa các trang (mm)": "Between pages (mm)",
    "Khoảng cách giữa các trang trên cùng một tờ": "Distance between the pages on one sheet",
    "Viền mảnh quanh mỗi trang": "Thin border around each page",
    "Ghép trang": "Combine pages",
    "Nhập các trang cần ghép, vd 1-4, 7.": "Type the pages to combine, e.g. 1-4, 7.",
    "Chưa nhận ra trang nào — vd 1-4, 7.": "No page recognised yet — e.g. 1-4, 7.",
    "Sẽ ghép {k} trang thành {s} tờ — tài liệu còn {n} trang.":
      "Will combine {k} pages into {s} sheets — the document will have {n} pages.",
    "Bấm Xong ở chế độ chỉnh sửa trước khi ghép trang.": "Click Done in edit mode before combining pages.",
    // --- native menu guard (app.js menuBlockReason) ---
    "Đang xử lý — chờ xong rồi thử lại.": "Still working — try again when it finishes.",
    "Đóng hộp thoại đang mở trước đã.": "Close the open dialog first.",
    "Bấm Xong ở chế độ chỉnh sửa trước khi thao tác trang.": "Click Done in edit mode before changing pages.",
    "Bấm Xong ở chế độ chỉnh sửa trước đã.": "Click Done in edit mode first.",
    "Lệnh này chưa dùng được lúc này.": "This command is not available right now.",
    "Tài liệu đang có trang ẩn — bỏ ẩn (hoặc xuất bản sao không kèm trang ẩn) rồi mới ghép trang.":
      "The document has hidden pages — unhide them (or export a copy without them) before combining pages.",
    "Các trang được chọn có {n} chú thích / liên kết / ô biểu mẫu. Khi ghép, chúng sẽ KHÔNG được giữ (chỉ giữ phần hình của trang). Ctrl+Z hoàn tác được. Vẫn ghép?":
      "The chosen pages have {n} annotations / links / form fields. They will NOT be kept when combined (only the page's drawing is). Ctrl+Z undoes it. Combine anyway?",
    "Vẫn ghép": "Combine anyway",
    "Huỷ": "Cancel",
    "Đang ghép trang…": "Combining pages…",
    "Đã ghép {k} trang thành {s} tờ — Ctrl+Z để hoàn tác.": "Combined {k} pages into {s} sheets — Ctrl+Z to undo.",

    // --- Thay trang (v0.2.72) ---
    "Thay trang đang chọn bằng PDF khác…": "Replace selected pages with another PDF…",
    "Thay các trang đang chọn (liền nhau) bằng trang của một PDF khác":
      "Replace the selected (consecutive) pages with pages from another PDF",
    "Thay trang bằng PDF khác… (chọn các trang liền nhau)": "Replace with another PDF… (select consecutive pages)",
    "Thay các trang đang chọn bằng PDF khác…": "Replace the selected pages with another PDF…",
    "Thay trang này bằng PDF khác…": "Replace this page with another PDF…",
    "Thay trang": "Replace pages",
    "Chỉ các trang được chọn": "Only these pages",
    "Trang của file nguồn": "Pages of the source file",
    "vd: 1-3, 5": "e.g. 1-3, 5",
    "trang {a}–{b}": "pages {a}–{b}",
    "trang {n}": "page {n}",
    "Thay {target} bằng trang của: {name} ({m} trang).": "Replace {target} with pages from: {name} ({m} pages).",
    "Tất cả {m} trang": "All {m} pages",
    "Nhập các trang của file nguồn, vd 1-3, 5.": "Type the source pages, e.g. 1-3, 5.",
    "Chưa nhận ra trang nào — vd 1-3, 5.": "No page recognised yet — e.g. 1-3, 5.",
    "Sẽ thay {target} bằng {k} trang ({list}) — tài liệu còn {n} trang.":
      "Will replace {target} with {k} page(s) ({list}) — the document will have {n} pages.",

    // --- Chữ ký lưu sẵn (v0.2.72) ---
    "Chèn chữ ký đã lưu sẵn — hoặc chuột phải lên trang → Chèn chữ ký":
      "Insert a saved signature — or right-click the page → Insert signature",
    "Chữ ký của tôi": "My signatures",
    "Ảnh chữ ký / con dấu lưu sẵn — chuột phải lên trang để chèn nhanh · mã hoá bằng tài khoản Windows":
      "Saved signature / stamp images — right-click a page to insert one · encrypted with your Windows account",
    "Quản lý…": "Manage…",
    "Lưu sẵn ảnh chữ ký hoặc con dấu để chèn nhanh: chuột phải lên trang → Chèn chữ ký, hoặc nút chữ ký trên thanh Chú thích. Chỉ lưu trên máy này, mã hoá bằng tài khoản Windows của bạn.":
      "Save signature or stamp images for quick insertion: right-click a page → Insert signature, or the signature button on the Annotate bar. Stored on this computer only, encrypted with your Windows account.",
    "Xoá nền trắng (ảnh chụp / scan trên giấy)": "Remove white background (photo / scan on paper)",
    "Độ mạnh": "Strength",
    "Cắt sát nét ký (bỏ khoảng trống xung quanh)": "Trim to the strokes (drop the empty margin)",
    "Tên": "Name",
    "vd: Chữ ký Giám đốc": "e.g. Director's signature",
    "Bỏ": "Discard",
    "Lưu chữ ký": "Save signature",
    "Tạo kho mới": "Start a new store",
    "+ Thêm chữ ký…": "+ Add signature…",
    "Thêm chữ ký lưu sẵn…": "Add a saved signature…",
    "Chèn chữ ký: {name}": "Insert signature: {name}",
    "Chữ ký khác…": "Other signatures…",
    "Chèn chữ ký": "Insert signature",
    "Chưa có chữ ký nào — thêm chữ ký…": "No signatures yet — add one…",
    "Quản lý chữ ký…": "Manage signatures…",
    "Chưa có chữ ký nào. Bấm “+ Thêm chữ ký…”.": "No signatures yet. Click “+ Add signature…”.",
    "Không đọc được kho chữ ký (có thể do tài khoản Windows khác tạo ra). “Tạo kho mới” sẽ bắt đầu lại — file cũ được giữ nguyên bên cạnh, không bị xoá.":
      "The signature store cannot be read (it may belong to another Windows account). “Start a new store” begins again — the old file is kept next to it, not deleted.",
    "Đổi tên — gõ rồi bấm Enter": "Rename — type, then press Enter",
    "Bề rộng khi chèn — tự nhớ theo lần dùng gần nhất": "Width when inserted — remembered from the last use",
    "Xoá": "Delete",
    "Xoá chữ ký “{name}”?": "Delete signature “{name}”?",
    "Xem trước trên nền caro — phần caro là trong suốt.": "Preview on a checkerboard — the checkered part is transparent.",
    "Độ mạnh quá cao — không còn nét nào. Kéo thanh Độ mạnh sang trái.":
      "Strength too high — no strokes are left. Move the Strength slider left.",
    "Đã lưu chữ ký. Chuột phải lên trang → Chèn chữ ký để dùng.": "Signature saved. Right-click a page → Insert signature to use it.",
    "Tạo kho chữ ký mới? File cũ không đọc được sẽ được giữ nguyên bên cạnh (không xoá).":
      "Start a new signature store? The unreadable old file is kept next to it (not deleted).",
    "Không thực hiện được.": "Could not be done.",
    "Máy này không mã hoá được (Windows DPAPI không sẵn sàng) nên không lưu chữ ký.":
      "This computer cannot encrypt (Windows DPAPI unavailable), so signatures are not saved.",
    "Không đọc được kho chữ ký hiện có — bấm “Tạo kho mới” trước.": "The current signature store cannot be read — click “Start a new store” first.",
    "Đã đủ số chữ ký tối đa — xoá bớt một chữ ký trước.": "The signature limit is reached — delete one first.",
    "Ảnh quá lớn — thử ảnh nhỏ hơn.": "The image is too large — try a smaller one.",
    "Không đọc được ảnh này — thử PNG hoặc JPG.": "This image cannot be read — try PNG or JPG.",
    "Tên không được để trống.": "The name cannot be empty.",
    "Chữ ký này không còn nữa.": "This signature no longer exists.",
    "Không ghi được kho chữ ký.": "The signature store could not be written.",
  };

  // Elements whose text/attrs change at runtime — never register these, or a
  // language switch would overwrite their live value with stale static text.
  const SKIP_IDS = new Set([
    "open-status-name", "page-count", "sidecar-badge", "api-badge", "update-badge", "find-count",
    "pos-title", "pos-hint", "i2p-count", "combine-summary",
    "cmp2-a-name", "cmp2-b-name",
    // Live "Tài liệu 82 MB · ước tính khoảng 16 giây" line in the Nén dialog: rewritten
    // by updateCompressEta() on open and on every preset change (BI-10).
    "cmp-eta",
    "set-version", "set-status", "set-update-status",
    "lic-status", "lic-badge", "lic-hwid",
    "compare-summary", "compare-pagenum", "compare-zoom",
    "compare-a-h", "compare-b-h", "compare-changes", "compare-a", "compare-b",
    "thumbs", "breadcrumb", "ext-fields", "ext-class", "ext-custom-rows",
    "ext-raw-out", "form-fields", "toast", "overlay-msg",
    "ed-hint", "te-hint",
    // Live "will delete N pages: …" summary, rewritten on every keystroke (BI-10).
    "delrange-preview",
    // Same, for "Áp ảnh / chữ ký cho nhiều trang" (BI-10).
    "imgpages-hint",
    // Same, for the print dialog's page-range box (BI-10, BI-27).
    "print-pages-hint",
    // Live page counter shown in full-screen reading mode (BI-10).
    "present-page",
    // Live "N/M kết quả · K vị trí không thay tự động được", rewritten on every
    // keystroke and after every replacement (BI-10).
    "fr-status",
    // Đếm cấu kiện: bảng, cảnh báo, vị trí đang xem và nhãn nút đổi theo dữ liệu (BI-10, BI-151).
    "tk-status", "tk-warn", "tk-rows", "tk-total", "tk-pos", "tk-edit", "tk-off", "tk-region-clear", "tk-sample-clear",
    "tk-mode-tags", "tk-compare-title", "tk-compare-list",
    // …và thẻ "Đã lưu" (BI-152); các ô thuộc tính mang dữ liệu của người dùng.
    "tg-status", "tg-warn", "tg-rows", "tg-total", "tg-pos", "tg-all", "tg-done", "tg-form-title", "tg-tables",
    "tg-concrete", "tg-lintel", "tg-masonry", "tg-plaster", "tg-x-over", "tg-floors-title", "tg-floors-list", "tg-scale-title", "tg-scale-list", "tg-cal-out", "tg-cal-say", "tg-vol", "tg-levels",
    "tg-area-title", "tg-area-out", "tg-layer", "tg-doors-title", "tg-door-list", "tg-door-use",
    "tg-list-cat", "tg-list-floor", "tg-list-zone", "tg-list-mat",
    "tk-review-title", "tk-review-list",
    // uiConfirm's optional third button: label AND visibility are set per call (e.g.
    // "Xoá cả 3 bản, không hỏi lại" — the count comes from the caller), so it must never
    // be captured into the registry (BI-10).
    "confirm-third",
    // Live "🔒 N trang đang ẩn", rewritten by updateStatusBar on every render (BI-10).
    "sb-vault",
    // BI-146: "⚠ Đang sửa file đã ký (N chữ ký)", written by updateStatusBar through t().
    "sb-signed",
    // Tạo bản theo mẫu (batch-variants.js): the scan summary, the per-document context
    // checklist, the planned file names and the chosen folder are all written at runtime
    // (BI-10). The status line also carries the result ("Đã tạo 3/3 file.").
    "bv-status", "bv-contexts", "bv-names", "bv-dir",
    // The Ẩn trang dialog's per-call subtitle ("3 trang sẽ được mã hoá…") and its
    // validation line ("Hai lần nhập không khớp"), both written per call (BI-10).
    "vault-sub", "vault-err",
    // #pw-modal's explanatory line is swapped for the vault password HINT the file
    // carries, so capturing it would freeze one document's hint into the registry and
    // then show it on every later prompt (BI-10).
    "pw-note",
    // Left column (side-panels.js): the bookmark tree is built from the document, and its
    // message line ("Đang đọc dấu trang…" / "không có dấu trang") is rewritten per document.
    "outline-tree", "outline-empty",
    // …and the Chú thích list: count, list, message line and the two filters are all
    // rebuilt per document / per edit.
    "annots-count", "annots-list", "annots-empty", "annots-ftype", "annots-fauthor",
  ]);

  let lang = "vi";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "vi") lang = saved;
  } catch (_) {}

  // Registry of { node, kind: "text"|"attr", attr?, vi }.
  const registry = [];
  let built = false;

  function inSkip(el) {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      if (n.hasAttribute("data-no-i18n")) return true;
      if (n.id && SKIP_IDS.has(n.id)) return true;
    }
    return false;
  }

  // Split "  core  " → { pre, core, post } preserving surrounding whitespace.
  function splitWs(s) {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    return m ? { pre: m[1], core: m[2], post: m[3] } : { pre: "", core: s, post: "" };
  }

  function buildRegistry() {
    if (built) return;
    built = true;
    // Text nodes.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const el = node.parentElement;
        if (!el || inSkip(el)) return NodeFilter.FILTER_REJECT;
        const tag = el.tagName;
        if (tag === "SCRIPT" || tag === "STYLE") return NodeFilter.FILTER_REJECT;
        const core = splitWs(node.nodeValue).core;
        return Object.prototype.hasOwnProperty.call(EN, core)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      },
    });
    let tn;
    while ((tn = walker.nextNode())) {
      registry.push({ node: tn, kind: "text", vi: splitWs(tn.nodeValue).core });
    }
    // title / placeholder / aria-label attributes.
    // aria-label matters for the icon-only controls: a <button aria-label="Đóng">✕</button>
    // announces "Đóng" to a screen reader, and without this it would keep announcing
    // Vietnamese in English mode. Registration is still opt-in by exact dictionary
    // match, so an aria-label with no EN entry is simply left alone.
    document.body.querySelectorAll("[title],[placeholder],[aria-label]").forEach((el) => {
      if (inSkip(el)) return;
      for (const attr of ["title", "placeholder", "aria-label"]) {
        const v = el.getAttribute(attr);
        if (v && Object.prototype.hasOwnProperty.call(EN, v.trim())) {
          registry.push({ node: el, kind: "attr", attr, vi: v.trim() });
        }
      }
    });
  }

  function render() {
    for (const e of registry) {
      const out = lang === "en" ? EN[e.vi] || e.vi : e.vi;
      if (e.kind === "text") {
        const w = splitWs(e.node.nodeValue);
        e.node.nodeValue = w.pre + out + w.post;
      } else {
        e.node.setAttribute(e.attr, out);
      }
    }
    document.documentElement.setAttribute("lang", lang);
  }

  // Translate a dynamic Vietnamese source string. Optional {name} params are
  // substituted into "{name}" placeholders.
  function t(vi, params) {
    let s = lang === "en" ? EN[vi] || vi : vi;
    if (params) {
      for (const k in params) s = s.replace(new RegExp("\\{" + k + "\\}", "g"), params[k]);
    }
    return s;
  }

  function setLang(next) {
    next = next === "en" ? "en" : "vi";
    if (next === lang) return lang;
    lang = next;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (_) {}
    render();
    // Keep the native menu in sync.
    try {
      if (window.desktop && window.desktop.setMenuLang) window.desktop.setMenuLang(lang);
    } catch (_) {}
    // Let the app re-localize any dynamic bits it wants to.
    try {
      window.dispatchEvent(new CustomEvent("i18n:changed", { detail: { lang } }));
    } catch (_) {}
    return lang;
  }

  window.I18N = {
    t,
    getLang: () => lang,
    setLang,
    // Re-apply current language (e.g. after building registry).
    apply: render,
  };
  // Convenience global used throughout the renderer.
  window.t = t;

  function init() {
    buildRegistry();
    if (lang !== "vi") render();
    // Tell main the current language so the native menu matches on first paint.
    try {
      if (window.desktop && window.desktop.setMenuLang) window.desktop.setMenuLang(lang);
    } catch (_) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
