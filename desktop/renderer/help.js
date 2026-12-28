"use strict";

/*
 * Trang Hướng dẫn sử dụng (Trợ giúp → Hướng dẫn sử dụng · F1 · nút ? trên hàng 1).
 *
 * WHY THIS FILE EXISTS
 * The annotate bar used to carry a per-tool instruction sentence in #ed-hint, and the
 * text-edit bar an imperative tail in #te-hint. Those were removed at v0.2.53 and all of
 * that copy — plus everything the rest of the app never documented anywhere — lives here.
 * Two things that were wrong with the old arrangement and must not come back:
 *   1. A paragraph parked permanently in a flex toolbar. Squeezed to `min-width: 0` it
 *      rewrapped vertically and pushed .edit-bar to 381px tall, eating the page view
 *      (docs/REGRESSION-GUARD.md BI-41). Text that grows must not live in that bar.
 *   2. #ed-hint / #te-hint are in i18n.js's SKIP_IDS and editor.js never called I18N, so
 *      every one of those sentences stayed Vietnamese in English mode.
 *
 * DESIGN
 * - Content is DATA, not markup: `SECTIONS` below, every string a { vi, en } pair. Adding
 *   a feature means adding an entry here — nothing to wire, nothing in index.html.
 * - Rendered LAZILY on first open, so app startup is untouched, and re-rendered on
 *   `i18n:changed`.
 * - Because the DOM is built after i18n.js's buildRegistry() has already run (and it runs
 *   once, guarded by its `built` flag), the registry never sees these nodes. That is
 *   deliberate: this module owns its own translation, the modal carries `data-no-i18n`,
 *   and the two mechanisms cannot fight over the same text node.
 * - Shares the global scope with app.js (classic scripts) and reads nothing from it.
 *   Fully offline; no network, no IPC.
 */

(function () {
  const byId = (id) => document.getElementById(id);

  // Every human-visible string in this file. Keeping the pair inline (rather than two
  // parallel tables) is what makes a missing translation obvious while editing.
  const T = (vi, en) => ({ vi, en });

  // ---- chrome ---------------------------------------------------------------

  const UI = {
    title: T("Hướng dẫn sử dụng", "User Guide"),
    search: T("Tìm trong hướng dẫn…", "Search the guide…"),
    close: T("Đóng", "Close"),
    empty: T("Không có mục nào khớp từ khoá.", "No section matches that search."),
  };

  // ---- content --------------------------------------------------------------
  //
  // Block kinds: { h } sub-heading · { p } paragraph · { ul } bullets · { note } callout ·
  // { keys } shortcut rows [key, meaning] · { table } { head, rows }.
  // Inline markup inside any string: **bold** and `code`. Nothing else — see fmt().

  const SECTIONS = [
    {
      id: "start",
      title: T("Bắt đầu", "Getting started"),
      blocks: [
        {
          p: T(
            "Nabu PDF chạy **trên máy bạn**. Mọi việc xem, sửa, ghép/tách, chú thích, ký số đều không gửi file đi đâu. Chỉ **Bóc tách** và **Dịch tài liệu** cần mạng, vì hai tính năng đó gọi AI Google Gemini.",
            "Nabu PDF runs **on your own machine**. Viewing, editing, merging/splitting, annotating and signing never send your file anywhere. Only **Bóc tách** (contract extraction) and **Dịch tài liệu** (translation) need the internet, because those two call Google Gemini."
          ),
        },
        { h: T("Mở tài liệu", "Opening a document") },
        {
          ul: [
            T("Bấm **Mở** trên thanh công cụ, hoặc `Ctrl+O`.", "Click **Mở** on the toolbar, or press `Ctrl+O`."),
            T("**Kéo–thả** file PDF vào cửa sổ.", "**Drag and drop** a PDF onto the window."),
            T(
              "Trong Windows, bấm phải file PDF → **Open with** → **Nabu PDF**. (Bản cài đặt thêm Nabu vào danh sách Open-with; nó **không** tự giành làm trình xem mặc định.)",
              "In Windows, right-click a PDF → **Open with** → **Nabu PDF**. (The installer adds Nabu to the Open-with list; it does **not** take over as your default viewer.)"
            ),
          ],
        },
        { h: T("Tab và cửa sổ", "Tabs and windows") },
        {
          keys: [
            ["Ctrl+T", T("Tab mới", "New tab")],
            ["Ctrl+W", T("Đóng tab đang xem", "Close the current tab")],
            ["Ctrl+N", T("Cửa sổ mới", "New window")],
            ["Ctrl+Shift+W", T("Đóng cả cửa sổ", "Close the whole window")],
          ],
        },
        {
          p: T(
            "Dời một tab sang cửa sổ khác: **bấm chuột phải lên tab** → **Tách ra cửa sổ riêng** (khi cửa sổ có từ 2 tab), hoặc **Chuyển tới cửa sổ** (khi đang mở cửa sổ khác). Cũng có thể **kéo tab** thả ra ngoài thanh tab để tách, hoặc thả lên thanh tab của cửa sổ khác để chuyển sang đó. Muốn chọn file mới mở vào tab hay cửa sổ: **Cài đặt → Mở file mới trong**.",
            "To move a tab to another window: **right-click the tab** → **Tách ra cửa sổ riêng** (move to a new window — when the window has 2 or more tabs) or **Chuyển tới cửa sổ** (move to another window — when another window is open). You can also **drag the tab** off the tab strip to tear it out, or drop it on another window's tab strip to move it there. To choose whether new files open in a tab or a window: **Cài đặt → Mở file mới trong**."
          ),
        },
        { h: T("Lưu", "Saving") },
        {
          ul: [
            T(
              "`Ctrl+S` **ghi đè** thẳng vào file đang mở. File kéo–thả chưa có đường dẫn thì app hỏi nơi lưu.",
              "`Ctrl+S` **overwrites** the file you opened. If the document came from a drag-and-drop and has no path yet, you are asked where to save."
            ),
            T("`Ctrl+Shift+S` **Lưu thành…** một file mới, giữ nguyên file gốc.", "`Ctrl+Shift+S` **Save As…** a new file, leaving the original untouched."),
            T(
              "Trên thanh công cụ, **Lưu** và **In** là hai nút **chỉ có biểu tượng** (đĩa mềm và máy in) — bỏ chữ đi để hàng trên gọn hơn. Rê chuột lên nút là hiện tên đầy đủ; hai lệnh này vẫn nằm trong menu **Tập tin** và trên `Ctrl+S` / `Ctrl+P`.",
              "On the toolbar, **Lưu** (Save) and **In** (Print) are **icon-only** buttons — a floppy disk and a printer — to keep the top row compact. Hover either one for its full name; both commands are still in the **Tập tin** (File) menu and on `Ctrl+S` / `Ctrl+P`."
            ),
            T(
              "Đóng cửa sổ khi còn thay đổi chưa lưu thì app hỏi **Lưu / Không lưu / Hủy** — không bao giờ mất im lặng.",
              "Closing a window with unsaved changes prompts **Save / Don't save / Cancel** — nothing is ever lost silently."
            ),
            T(
              "Nếu lần trước máy tắt đột ngột, lần mở sau app mời **khôi phục tài liệu chưa lưu**. Ba lựa chọn: **Khôi phục** · **Để sau** (giữ lại, lần sau hỏi tiếp) · **Xoá, không hỏi lại** (bỏ hẳn bản khôi phục — nút này ghi rõ sẽ xoá bao nhiêu bản).",
              "If the machine went down last time, the next launch offers to **recover unsaved documents**. Three choices: **Khôi phục** (recover) · **Để sau** (keep them, ask again next time) · **Xoá, không hỏi lại** (discard them for good — the button spells out how many it will delete)."
            ),
          ],
        },
        { h: T("Đóng nhanh một hộp thoại", "Closing a dialog quickly") },
        {
          p: T(
            "Mọi hộp thoại đều đóng được bằng **ba** cách, không phải kéo xuống cuối tìm nút: nhấn `Esc`, **bấm ra nền mờ** bên ngoài, hoặc bấm dấu **✕** ở góc trên bên phải. Cả ba đều tương đương nút **Hủy** — không có thay đổi nào bị ghi.",
            "Every dialog closes **three** ways, so you never have to scroll to the bottom to find a button: press `Esc`, **click the dimmed background** outside it, or click the **✕** in the top-right corner. All three do exactly what **Hủy** (Cancel) does — nothing is written."
          ),
        },
        { h: T("Hai badge trên thanh công cụ", "The two toolbar badges") },
        {
          ul: [
            T(
              "**OCR** — engine xử lý chạy trên máy. Lần đầu dùng OCR trên một máy mới, engine tải model về (cần mạng, mất một lúc). Đốm **đầy** = sẵn sàng.",
              "**OCR** — the local processing engine. The first time you use OCR on a new machine it downloads its models (needs the internet, takes a while). A **filled** dot means ready."
            ),
            T(
              "**API** — key AI cho Bóc tách / Dịch. Bấm vào badge để nhập key. Không có key thì mọi tính năng PDF + OCR + Searchable vẫn dùng bình thường.",
              "**API** — the AI key for extraction / translation. Click the badge to enter one. Without a key, every PDF + OCR + searchable-layer feature still works normally."
            ),
          ],
        },
        {
          note: T(
            "**Mở lại phiên trước:** bật ở **Cài đặt** thì lần khởi động sau app mở lại đúng các tab lần trước. Dải **đường dẫn file** dưới thanh công cụ cũng tắt được ở Cài đặt nếu muốn trang rộng thêm.",
            "**Reopen last session:** turn it on in **Cài đặt** (Settings) and the app restores your previous tabs on the next launch. The **file path strip** under the toolbar can also be switched off there to gain page area."
          ),
        },
      ],
    },

    {
      id: "view",
      title: T("Xem & điều hướng", "Viewing & navigation"),
      blocks: [
        { h: T("Phóng to / thu nhỏ", "Zoom") },
        {
          ul: [
            T("`Ctrl +` / `Ctrl −` / `Ctrl 0` — phóng to / thu nhỏ / về cỡ gốc 100%.", "`Ctrl +` / `Ctrl −` / `Ctrl 0` — zoom in / out / back to 100%."),
            T(
              "**Ctrl + lăn chuột** phóng to **bám theo con trỏ**. Trang bám tay ngay rồi tự làm nét khi bạn dừng lại.",
              "**Ctrl + mouse wheel** zooms **around the pointer**. The page follows your hand immediately, then sharpens once you stop."
            ),
            T("Gõ thẳng số vào ô zoom (20–500) rồi `Enter`.", "Type a percentage straight into the zoom box (20–500) and press `Enter`."),
            T(
              "**Vừa bề ngang** · **Vừa chiều dọc** · **Vừa cả trang** — ba nút cạnh ô zoom. \"Vừa chiều dọc\" hợp với văn bản khổ ngang.",
              "**Fit width** · **Fit height** · **Fit page** — the three buttons beside the zoom box. Fit height suits landscape documents."
            ),
          ],
        },
        { h: T("Di chuyển trong trang", "Moving around the page") },
        {
          ul: [
            T(
              "Công cụ **Bàn tay** (phím `H`) — kéo để dời trang. Phím `V` quay lại chế độ chọn chữ.",
              "The **hand** tool (`H`) — drag to move the page. `V` goes back to selecting text."
            ),
            T("**Giữ `Space`** để dùng bàn tay tạm thời, thả ra là về công cụ cũ.", "**Hold `Space`** to borrow the hand tool, release to return to the previous one."),
            T("**Kéo nút giữa chuột** thì dời trang được **mọi lúc**, không cần đổi công cụ.", "**Middle-mouse drag** pans **at any time**, no tool change needed."),
            T("`↑` / `↓` và `PageUp` / `PageDown` nhảy sang trang trước / trang kế.", "`↑` / `↓` and `PageUp` / `PageDown` jump to the previous / next page."),
          ],
        },
        { h: T("Cột trang & toàn màn hình", "Page list & full screen") },
        {
          ul: [
            T("`F4` ẩn / hiện cột trang. Kéo mép cột để đổi bề rộng, bấm đúp mép để về mặc định.", "`F4` hides / shows the page list. Drag its edge to resize, double-click the edge to reset."),
            T(
              "Ba biểu tượng trên đầu cột đổi chế độ: **Trang** (thumbnail), **Dấu trang** — mục lục mà file mang theo (làm bằng Word, Acrobat, Foxit…) — và **Chú thích** (danh sách mọi chú thích). Bấm một dấu trang để nhảy tới đúng chỗ; dấu trang trỏ tới trang đã bị xoá hiện **mờ**. Kéo đổi thứ tự trang **không** làm mất dấu trang.",
              "The three icons at the top of the column switch its mode: **Pages** (thumbnails), **Bookmarks** — the table of contents the file carries (made in Word, Acrobat, Foxit…) — and **Chú thích** (a list of every annotation). Click a bookmark to jump to it; one that points at a deleted page is shown **dimmed**. Reordering pages does **not** lose the bookmarks."
            ),
            T(
              "`F11` — **toàn màn hình**, trọn trang trong màn hình, ẩn thanh công cụ. `Esc` để thoát. Trong chế độ này, rê chuột vào **mép trái** thì dải trang trượt ra; `F4` để ghim nó lại.",
              "`F11` — **full screen** reading: the whole page on screen, toolbars hidden. `Esc` exits. In this mode, moving the pointer to the **left edge** slides the page strip out; `F4` pins it open."
            ),
            T(
              "Cuộn tới đâu, thumbnail trang đó **sáng lên** và cột trang tự trượt theo. Đây chỉ là dấu \"bạn đang ở đây\" — nó **không** đổi những trang bạn đã tick chọn, nên Xoá / Tách trang vẫn nhắm đúng.",
              "As you scroll, the matching thumbnail **lights up** and the list follows. That is only a \"you are here\" marker — it does **not** change which pages you ticked, so delete / extract still target your selection."
            ),
          ],
        },
        { h: T("Chia đôi màn hình — xem 2 tài liệu cùng lúc", "Split view — two documents at once") },
        {
          p: T(
            "`Ctrl+\\` chia cửa sổ làm đôi: **khung trái** là tài liệu bạn đang sửa, **khung phải** là một **khung xem chỉ đọc**. Dùng để đọc bản vẽ cũ trong khi đánh dấu bản mới — hoặc để mở **cùng một file** hai lần, xem trang 40 trong khi đang sửa trang 5.",
            "`Ctrl+\\` splits the window in two: the **left pane** is the document you are editing, the **right pane** is a **read-only view pane**. Use it to read the old drawing while marking up the new one — or to open the **same file** twice and read page 40 while editing page 5."
          ),
        },
        {
          ul: [
            T(
              "Bấm **tên file** trên đầu khung xem để đổi tài liệu: cùng tài liệu khung chính, một tab đang mở, hoặc **Mở file khác…**.",
              "Click the **filename** at the top of the view pane to change what it shows: the same document as the main pane, any open tab, or **Mở file khác…**."
            ),
            T(
              "**Kéo rãnh** giữa hai khung để đổi tỷ lệ. Tỷ lệ đó — và cả bố cục chia khung — được nhớ lại khi mở app lần sau.",
              "**Drag the divider** between the panes to change the ratio. That ratio — and the split itself — comes back the next time you open the app."
            ),
            T(
              "Khung xem hiển thị **bản đã lưu trên đĩa**, và nói rõ là bản lưu lúc mấy giờ. Bấm `Ctrl+S` ở khung chính là nó tự nạp lại, **giữ nguyên trang bạn đang đọc**.",
              "The view pane shows the file **as saved on disk**, and says which save you are looking at. Press `Ctrl+S` in the main pane and it reloads itself, **keeping the page you were reading**."
            ),
            T(
              "Khung xem **không sửa được** — đó là điều làm cho việc mở cùng một file hai lần an toàn: chỉ một khung ghi được, nên không có chuyện bản lưu này đè mất bản lưu kia. `Ctrl+S`, In, Hoàn tác **luôn** thuộc về khung chính.",
              "The view pane **cannot be edited** — that is what makes opening one file twice safe: only one pane can write, so one save can never eat another. `Ctrl+S`, Print and Undo **always** belong to the main pane."
            ),
            T(
              "Đang xem một file ở khung phải và muốn sửa nó? Bấm **Sửa file này** — nó chuyển sang khung chính, còn tài liệu đang sửa dời sang khung xem.",
              "Reading a file on the right and want to edit it? Press **Sửa file này** — it moves to the main pane, and the document you were editing moves to the view pane."
            ),
            T(
              "`Ctrl+Shift+\\` thêm khung xem thứ hai (tối đa 3 khung). `Ctrl+\\` lần nữa để đóng hết.",
              "`Ctrl+Shift+\\` adds a second view pane (three panes maximum). `Ctrl+\\` again closes them all."
            ),
            T(
              "Khung xem không nhận trang kéo sang — thả trang vào **khung chính**. Tài liệu có mật khẩu cũng phải mở ở khung chính.",
              "A view pane will not accept dragged pages — drop them on the **main pane**. A password-protected file has to be opened in the main pane too."
            ),
          ],
        },
        { h: T("Tìm trong tài liệu", "Find in document") },
        {
          p: T(
            "`Ctrl+F` đưa con trỏ vào ô tìm. `Enter` sang kết quả kế, `Shift+Enter` về kết quả trước, `Esc` xoá từ khoá và bỏ tô sáng. PDF scan cần chạy **OCR văn bản** trước mới tìm được chữ.",
            "`Ctrl+F` focuses the search box. `Enter` goes to the next match, `Shift+Enter` the previous one, `Esc` clears the query and the highlights. Scanned PDFs need **OCR văn bản** run on them first before there is any text to find."
          ),
        },
      ],
    },

    {
      id: "pages",
      title: T("Quản lý trang", "Managing pages"),
      blocks: [
        {
          p: T(
            "Tick chọn trang ở **cột trang** bên trái (nút **Chọn tất cả** ở đầu cột). Phần lớn lệnh dưới đây nằm trong nút **Trang ▾** trên thanh công cụ, và mọi mục của **Trang ▾** cũng có trong menu **Trang** (cùng thứ tự). **Chọn tất cả trang** nằm trong menu **Chỉnh sửa**.",
            "Tick pages in the **page list** on the left (**Chọn tất cả** selects all). Most of the commands below are under the **Trang ▾** toolbar button, and everything under **Trang ▾** is also on the **Trang** menu (same order). **Select all pages** is on the **Chỉnh sửa** (Edit) menu."
          ),
        },
        { h: T("Thêm / ghép", "Adding & merging") },
        {
          ul: [
            T("**Ghép PDF khác vào…** · **Chèn trang từ PDF khác…** · **Thêm trang trắng…** — cả ba đều cho chọn vị trí (đầu / cuối / sau một trang).", "**Merge another PDF…** · **Insert pages from another PDF…** · **Add a blank page…** — all three let you choose the position (start / end / after a page)."),
            T(
              "**Thay trang bằng PDF khác** — chuột phải lên một trang (hoặc chọn **các trang liền nhau** rồi chuột phải) → **Thay trang này bằng PDF khác…** → chọn file → **Tất cả các trang** của file đó, hoặc **Chỉ các trang được chọn** (gõ `1-3, 5`). Trang cũ được thay bằng các trang mới **ở đúng vị trí đó**; dòng tóm tắt cho biết trước tài liệu sẽ còn bao nhiêu trang. `Ctrl+Z` trả lại nguyên bản. Cũng có trong **Trang ▾** và menu **Trang**.",
              "**Replace pages with another PDF** — right-click a page (or select **consecutive pages** and right-click) → **Thay trang này bằng PDF khác…** → pick a file → **all its pages**, or **only the pages you type** (`1-3, 5`). The old pages are replaced by the new ones **at that same position**; the summary line tells you beforehand how many pages the document will have. `Ctrl+Z` restores the original. Also under **Trang ▾** and the **Trang** menu."
            ),
            T(
              "**Ghép nhiều trang vào một tờ** — **Trang ▾ → Ghép nhiều trang vào một tờ…**: đưa **2 trang** (hoặc 4, xếp 2 × 2) vào **một tờ** A4 / A3 / Letter, ví dụ **2 trang ngang vào một tờ A4 dọc** để in tiết kiệm giấy. Chọn **tất cả** hoặc **chỉ các trang được chọn** (gõ `1-4, 7`); dòng tóm tắt cho biết trước sẽ ra bao nhiêu tờ. Trang xoay hoặc đã cắt khung vẫn ra đúng như đang thấy; trang trắng để ô trống. **Chú thích, liên kết và ô biểu mẫu trên các trang đó không được giữ** — app báo số lượng và hỏi trước; `Ctrl+Z` trả lại nguyên bản. Với **ảnh**: dùng **Ảnh → PDF** trước rồi ghép. Không dùng được khi tài liệu có **trang ẩn** hoặc đang ở chế độ chỉnh sửa.",
              "**Combine pages onto one sheet** — **Trang ▾ → Ghép nhiều trang vào một tờ…**: put **2 pages** (or 4, as 2 × 2) on **one sheet** of A4 / A3 / Letter, e.g. **two landscape pages on one portrait A4 sheet** to save paper when printing. Choose **all pages** or **only the pages you type** (`1-4, 7`); the summary line tells you beforehand how many sheets you will get. Rotated or cropped pages still come out as you see them; a blank page leaves its cell empty. **Annotations, links and form fields on those pages are not kept** — the app tells you how many and asks first; `Ctrl+Z` restores the original. For **images**: use **Images → PDF** first, then combine. Not available while the document has **hidden pages** or the annotation editor is open."
            ),
            T(
              "**Gộp nhiều PDF thành một file** (nút ở màn hình rỗng): chọn nhiều file rồi **kéo–thả** hoặc nút ↑ / ↓ để sắp thứ tự. Không cần mở file nào trước.",
              "**Combine several PDFs into one** (the button on the empty screen): pick the files, then **drag** them or use ↑ / ↓ to order them. No document needs to be open first."
            ),
          ],
        },
        {
          note: T(
            "**Kéo nhiều file vào cửa sổ:** kéo vài file PDF từ Explorer thả vào cửa sổ Nabu → app hỏi **Mở từng file** hay **Gộp thành một file**. Chọn Gộp thì hộp thoại gộp mở ra đã điền sẵn, **đúng thứ tự bạn vừa kéo**. `Esc` là không làm gì cả. Kéo **một** file thì mở luôn như trước, không hỏi. (Kéo vào **dải trang** bên trái vẫn là **chèn trang** như cũ, không phải gộp.)",
            "**Drag several files onto the window:** drag a few PDFs from Explorer onto the Nabu window and it asks **Mở từng file** (open each) or **Gộp thành một file** (combine). Choose combine and the dialog opens pre-filled, **in the order you dragged them**. `Esc` does nothing. Dragging a single file just opens it, with no question. (Dropping onto the **page strip** on the left still means **insert pages**, not combine.)"
          ),
        },
        {
          note: T(
            "**Gộp ngay từ Explorer:** chọn nhiều file PDF trong Explorer → chuột phải → **Gộp bằng Nabu PDF** → hộp thoại gộp mở ra **đã điền sẵn** các file đó, trong một **tab mới** nên tài liệu đang đọc không bị đụng. Trên **Windows 11** mục này nằm trong **Hiện thêm tùy chọn** (hoặc bấm Shift+F10) — menu ngắn của Win11 chỉ nhận tiện ích đã ký số. Danh sách được sắp **theo tên** vì Windows không cho biết bạn đã chọn theo thứ tự nào, nên hãy kiểm lại thứ tự trước khi bấm **Gộp & lưu**. Windows ẩn mục menu nếu chọn quá 100 file; app nhận tối đa 60 file mỗi lượt và báo nếu phải bỏ bớt.",
            "**Combine straight from Explorer:** select several PDFs in Explorer, right-click, and choose **Gộp bằng Nabu PDF** — the combine dialog opens **already filled in** with those files, in a **new tab**, so whatever you were reading is untouched. On **Windows 11** the item lives under **Show more options** (or press Shift+F10): the short Win11 menu only accepts code-signed shell extensions. The list is ordered **by filename**, because Windows does not tell us the order you clicked them in — so check the order before pressing **Gộp & lưu**. Windows hides the menu item above 100 selected files; the app takes at most 60 per batch and says so when it has to drop any."
          ),
        },
        { h: T("Tách", "Splitting") },
        {
          ul: [
            T("**Tách trang đang chọn ra file mới** — những trang bạn tick thành một PDF riêng.", "**Extract selected pages to a new file** — the pages you ticked become their own PDF."),
            T("**Tách thành nhiều file…** — chia tài liệu thành nhiều PDF nhỏ, gói trong một `.zip`.", "**Split into several files…** — break the document into smaller PDFs, delivered as one `.zip`."),
          ],
        },
        { h: T("Biến đổi trang", "Transforming pages") },
        {
          ul: [
            T("**Xoay trái / phải 90°** cho các trang đang chọn.", "**Rotate left / right 90°** for the selected pages."),
            T("**Xoá trang đang chọn** (`Delete`).", "**Delete selected pages** (`Delete`)."),
            T(
              "**Xoá nhiều trang theo khoảng…** — nhập khoảng cần xoá rồi liệt kê những trang muốn **giữ lại** trong khoảng đó. Dòng xem trước cho biết sẽ xoá bao nhiêu trang, những trang nào, trước khi bạn bấm.",
              "**Delete a page range…** — give the range to remove, then list the pages inside it you want to **keep**. A live preview tells you how many pages and exactly which ones before you commit."
            ),
            T("**Đánh số trang…** — xem trước ngay trên trang, và `Ctrl+Z` hoàn tác được trước khi Lưu.", "**Add page numbers…** — previewed right on the page, and `Ctrl+Z` undoes it before you save."),
          ],
        },
        { h: T("Ẩn trang bằng mật khẩu (từ v0.2.64)", "Hiding pages behind a password (from v0.2.64)") },
        {
          ul: [
            T(
              "**Cách dùng** — chuột phải lên trang trong cột trang → **Ẩn trang này bằng mật khẩu…**. Đặt mật khẩu, nhập lại cho chắc, và có thể thêm một **gợi ý**. Trang biến thành một **trang giữ chỗ** in dòng “🔒 TRANG ĐÃ ẨN”, và thumbnail của nó mang dấu 🔒. Thanh trạng thái dưới cùng đếm “🔒 N trang đang ẩn”.",
              "**How** — right-click a page in the page list → **Ẩn trang này bằng mật khẩu…**. Set a password, confirm it, and optionally add a **hint**. The page becomes a **placeholder sheet** reading “🔒 TRANG ĐÃ ẨN”, its thumbnail gets a 🔒 badge, and the status bar counts “🔒 N trang đang ẩn”."
            ),
            T(
              "**Mở lại** — chuột phải lên trang có 🔒 → **Bỏ ẩn trang…**, nhập mật khẩu. Trang gốc quay lại **đúng vị trí cũ**, nguyên vẹn cả chú thích lẫn chiều xoay. Chọn nhiều trang cùng một mật khẩu thì mở lại một lượt.",
              "**Reopening** — right-click a page marked 🔒 → **Bỏ ẩn trang…** and type the password. The original comes back **in its own slot**, annotations and rotation intact. Select several pages sharing one password to reopen them in one go."
            ),
            T(
              "**Số trang không đổi.** Ẩn trang 7 của 12 thì tài liệu vẫn có 12 trang và trang 7 vẫn là trang 7 — mục lục, tham chiếu chéo và số trang đã đánh không lệch đi. Đây cũng là thứ giữ cho trang ẩn **đi theo trang của nó** khi bạn sắp xếp lại, ghép thêm file, tách file hay chuyển trang sang tài liệu khác.",
              "**The page count does not change.** Hide page 7 of 12 and the document still has 12 pages, with page 7 still at 7 — tables of contents, cross-references and stamped page numbers all stay true. It is also what keeps a hidden page **travelling with its own sheet** when you reorder, merge, split, or move pages to another document."
            ),
            T(
              "**Bảo mật thật, và giới hạn thật.** Nội dung trang được mã hoá **AES-256-GCM**, khoá dẫn xuất từ mật khẩu (PBKDF2-SHA256). Không có mật khẩu thì **không phần mềm nào** đọc được, kể cả Nabu. Đổi lại: **mất mật khẩu là mất trang**, không có đường khôi phục; **chỉ Nabu PDF** mở lại được (phần mềm khác chỉ thấy trang giữ chỗ); và **file không nhỏ đi**, vì bản mã hoá vẫn nằm trong đó.",
              "**Real protection, and real limits.** The page is encrypted with **AES-256-GCM** under a key derived from your password (PBKDF2-SHA256). Without the password **no software** can read it, Nabu included. In exchange: **lose the password and the page is lost**, with no recovery path; **only Nabu PDF** can reopen one (other software just sees the placeholder); and **the file does not get smaller**, because the encrypted copy still lives inside it."
            ),
            T(
              "**Ẩn xong thì `Ctrl+Z` không hoàn tác được** — đó là chủ ý. Lịch sử hoàn tác giữ một bản sao tài liệu **trước khi ẩn**, và file tự-lưu-phục-hồi cũng vậy; để nguyên thì bản gốc của trang bạn vừa ẩn vẫn nằm đó. Nên ẩn xong app xoá lịch sử và ghi đè bản phục hồi. Muốn trang trở lại, dùng chính mật khẩu vừa đặt.",
              "**After hiding, `Ctrl+Z` will not undo it** — deliberately. The undo history holds a copy of the document **from before the hide**, and so does the crash-recovery file; leaving either in place would keep the original of the page you just hid lying around. So the history is cleared and the recovery snapshot rewritten. To get the page back, use the password you just set."
            ),
            T(
              "**Gửi file ra ngoài mà không mang theo trang ẩn** — chuột phải → **Xuất bản sao KHÔNG kèm trang ẩn…**. Bản sao bỏ hẳn những trang đó, kể cả phần đã mã hoá; file đang mở không đổi.",
              "**Sending the file on without the hidden pages** — right-click → **Xuất bản sao KHÔNG kèm trang ẩn…**. The copy drops those pages entirely, ciphertext and all; the document you have open is untouched."
            ),
          ],
        },
        { h: T("Chuyển trang sang tài liệu khác", "Moving pages to another document") },
        {
          ul: [
            T(
              "**Kéo–thả giữa hai cửa sổ:** mở hai file ở **hai cửa sổ** (`Ctrl+N`, hoặc Cài đặt → mở file mới ở cửa sổ riêng), đặt cạnh nhau, rồi kéo một trang từ cột trang của cửa sổ này sang **khe giữa hai trang** ở cột trang của cửa sổ kia. Cột trang bên nhận sáng lên đúng khe sẽ chèn vào.",
              "**Drag between two windows:** open both files in **two windows** (`Ctrl+N`, or Settings → open new files in their own window), put them side by side, then drag a page from one window's page column onto the **gap between two pages** in the other's. The receiving column lights up the exact gap it will drop into."
            ),
            T(
              "**Mặc định là COPY** — tài liệu gốc **không mất trang**. Giữ `Shift` khi thả để **chuyển** hẳn, hoặc bấm **Xoá khỏi bản gốc** trên thông báo hiện ra sau khi copy.",
              "**Copy is the default** — the source document **keeps its pages**. Hold `Shift` as you drop to **move** them instead, or click **Remove from the original** on the message that appears after a copy."
            ),
            T(
              "Kéo **nhiều trang**: tick chọn các trang trước, rồi kéo **một trang trong số đó** — cả tập được chuyển.",
              "To move **several pages**: tick them first, then drag **any one of them** — the whole set travels."
            ),
            T(
              "**Không cần kéo:** chuột phải lên trang → **Chuyển trang này sang tài liệu khác…** rồi chọn tài liệu đích. Đường này còn tới được **tab khác trong cùng cửa sổ** — thứ mà kéo–thả không làm được, vì tab không hiện trên màn hình thì không có gì để thả vào. Trang được **nối vào cuối** tài liệu đích.",
              "**No drag needed:** right-click a page → **Move this page to another document…** and pick the destination. This route also reaches **another tab in the same window** — which dragging cannot, because a tab that is not on screen is nothing to aim at. The pages are **appended at the end** of the destination."
            ),
          ],
        },
        {
          note: T(
            "**Hai mẹo kéo–thả ở cột trang:**\n· **Sắp xếp:** kéo một trang thả lên trang khác để đổi vị trí.\n· **Chèn bằng kéo–thả:** kéo file `.pdf` từ Windows thả vào **khe giữa hai trang** — trang được chèn ngay chỗ đó (thả nửa trên = chèn phía trước, nửa dưới = phía sau). Thả nhiều file một lúc cũng được, khỏi mở hộp thoại.",
            "**Two drag-and-drop tricks in the page list:**\n· **Reorder:** drag a page onto another page to move it.\n· **Insert by drop:** drag a `.pdf` from Windows onto the **gap between two pages** — it is inserted right there (dropping on the upper half inserts before the page, the lower half after). Several files at once works too, with no dialog."
          ),
        },
        {
          note: T(
            "Cửa sổ đích **đang chú thích dở** hoặc **chưa mở file** thì không nhận trang — cấu trúc trang đang bị đóng băng. Nabu nói rõ lý do ở **cửa sổ bạn đang kéo**, chứ không phải ở cửa sổ bên kia. Nếu cột trang bên nhận đang thu gọn, **giữ con trỏ trên mép tab của nó một nhịp** là cột tự bung ra; kéo đi mà không thả thì nó thu lại như cũ.",
            "A destination that is **mid-annotation** or has **no document open** will not take pages — its page structure is frozen. Nabu says why in **the window you are dragging from**, not in the other one. If the receiving page column is collapsed, **rest the cursor on its edge tab for a moment** and it springs open; drag away without dropping and it closes again."
          ),
        },
      ],
    },

    {
      id: "annotate",
      title: T("Chú thích & đánh dấu", "Annotating & markup"),
      blocks: [
        {
          p: T(
            "Bấm **Chú thích** trên thanh công cụ để mở thanh công cụ chú thích. **Xong** ghi mọi thay đổi vào tài liệu; **Hủy bỏ** bỏ hết những gì chưa ghi. Trong lúc chú thích, `Ctrl+Z` / `Ctrl+Y` hoàn tác / làm lại **từng bước chú thích** (không phải từng trang).",
            "Click **Chú thích** on the toolbar to open the annotation bar. **Xong** writes everything into the document; **Hủy bỏ** discards anything not yet written. While annotating, `Ctrl+Z` / `Ctrl+Y` undo / redo **individual annotation steps** (not page operations)."
          ),
        },

        { h: T("Chọn, di chuyển, đổi cỡ", "Select, move, resize") },
        {
          ul: [
            T("Công cụ **Chọn** (phím `V`). **Kéo** một mục để di chuyển nó.", "The **select** tool (`V`). **Drag** an object to move it."),
            T(
              "**4 góc** để đổi cỡ. **Giữ `Shift`** khi kéo góc thì co giãn **đúng tỷ lệ**, không bị méo — áp dụng cho khoanh vùng chữ nhật / elip, tô sáng, ô che và ảnh.",
              "**The four corners** resize. **Hold `Shift`** while dragging a corner to keep the **aspect ratio** — this works for rectangles / ellipses, highlights, redaction boxes and images."
            ),
            T(
              "**Giữ `Ctrl` bấm** để thêm / bớt mục vào vùng chọn. Chọn nhiều mục thì **kéo một mục là cả nhóm đi theo**, đổi **Màu** hoặc **Nét** áp cho cả nhóm, và `Delete` xoá cả nhóm bằng **một** bước hoàn tác. Tay nắm đổi cỡ chỉ hiện khi chọn **một** mục — muốn đổi cỡ một mục trong nhóm thì bấm riêng nó trước.",
              "**Ctrl+click** adds or removes objects from the selection. With several selected, **dragging one moves the whole group**, changing **Màu** (colour) or **Nét** (line width) applies to all of them, and `Delete` removes the group in **one** undo step. Resize handles only appear for a **single** object — click one on its own to resize it."
            ),
            T(
              "**Thứ tự chồng** — mục vẽ sau nằm đè lên mục vẽ trước. Muốn đổi: **bấm chuột phải** lên mục → **Đưa lên trên cùng / Đưa lên một lớp / Đưa xuống một lớp / Đưa xuống dưới cùng**, hoặc `Ctrl+]` / `Ctrl+[` (thêm `Shift` để lên hẳn trên cùng / xuống hẳn dưới cùng). Mục bị che hẳn dưới một hình chữ nhật / elip thì **giữ `Alt` bấm** — mỗi lần bấm chọn mục kế tiếp bên dưới — rồi dùng `Ctrl+]` (menu chuột phải luôn áp cho mục nằm trên cùng dưới con trỏ). Thứ tự được giữ khi **Lưu** và mở lại; riêng **Tô sáng**, **Che thông tin** và **Đo** luôn nằm dưới các mục còn lại sau khi Lưu.",
              "**Stacking order** — an object drawn later sits on top of one drawn earlier. To change it, **right-click** the object → **Bring to front / Bring forward / Send backward / Send to back**, or use `Ctrl+]` / `Ctrl+[` (add `Shift` to go all the way to the top / bottom). An object hidden completely under a rectangle / ellipse can be reached with **Alt+click** — each click selects the next object down — then use `Ctrl+]` (the right-click menu always acts on the topmost object under the pointer). The order is kept across **Save** and reopen; only **highlight**, **redaction** and **measure** always end up beneath everything else after saving."
            ),
            T(
              "**Kiểu nét** — ô **Kiểu nét** trên thanh công cụ đổi viền thành **liền / nét đứt / chấm** cho khung chữ nhật, elip, nét vẽ tay, hình tự do và mũi tên (mũi tên chỉ đứt phần thân, đầu mũi tên giữ nguyên). Chọn mục rồi đổi thì áp cho cả nhóm đang chọn; đổi lúc chưa chọn gì thì áp cho các hình vẽ **sau** (chỉ trong phiên này, không ghi vào Cài đặt). Khung mây, dấu ✓ ✗ và đoạn đo không có kiểu nét. Kiểu nét **đi theo file** — mở lại vẫn đổi được.",
              "**Line style** — the **Kiểu nét** box on the toolbar switches the outline to **solid / dashed / dotted** for rectangles, ellipses, freehand strokes, free shapes and arrows (an arrow dashes its shaft only; the head stays solid). Changing it with objects selected applies to the whole selection; changing it with nothing selected applies to shapes you draw **next** (this session only, not saved to Settings). Clouds, ✓ ✗ marks and measurements have no line style. The style **travels with the file** — you can still change it after reopening."
            ),
            T(
              "`Ctrl+C` sao chép, sang trang khác — hoặc sang **file PDF khác đang mở ở tab/cửa sổ khác** — rồi `Ctrl+V` để dán. Hoặc **bấm chuột phải** lên mục để có menu **Sao chép / Dán vào trang này / Xoá mục**.",
              "`Ctrl+C` copies; go to another page — or to **another PDF open in another tab or window** — and `Ctrl+V` pastes. Or **right-click** an object for **Sao chép / Dán vào trang này / Xoá mục** (copy / paste here / delete)."
            ),
            T(
              "**Ảnh cũng copy sang file khác được** (kể cả ảnh vừa dán từ ảnh chụp màn hình) — đúng cỡ, đúng vị trí bạn đã chỉnh. Lần **copy gần nhất luôn thắng**: copy một mục trong Nabu rồi `Ctrl+V` là dán mục đó, dù trước đó clipboard Windows đang có ảnh chụp; copy một ảnh ở app khác **sau đó** thì `Ctrl+V` dán ảnh mới. Vệt tô sáng / gạch chân / gạch ngang, vùng che và kích thước vẫn chỉ dán được trong cùng file.",
              "**Images copy to another file too** (including one you just pasted from a screenshot) — at the size and position you set. The **most recent copy wins**: copy an object in Nabu and `Ctrl+V` pastes that object, even if the Windows clipboard held a screenshot before; copy an image in another app **afterwards** and `Ctrl+V` pastes the new image. Highlights / underline / strike-through, redactions and dimensions still paste only within the same file."
            ),
            T("`Delete` xoá mục đang chọn.", "`Delete` removes the selected object."),
            T(
              "`Esc` theo thứ tự: huỷ thao tác kéo đang làm → bỏ chọn → về công cụ **Chọn**. Nó **không bao giờ** tự thoát chế độ chú thích, nên không có đường mất việc ngoài ý muốn.",
              "`Esc` steps back in order: cancel the drag in progress → deselect → return to the **select** tool. It **never** exits annotation mode by itself, so there is no way to lose work by accident."
            ),
            T("**Bấm đúp** để sửa nội dung hộp văn bản, ghi chú, hoặc nhãn mũi tên.", "**Double-click** to edit a text box, a note, or an arrow's label."),
          ],
        },
        {
          note: T(
            "**Dán sang trang khác giữ đúng vị trí cũ** — tiện để lặp lại một khoanh mây hay một hộp chữ ở cùng chỗ trên nhiều trang. Dán lại trên **cùng** trang thì mỗi bản lệch xuống một chút cho khỏi đè nhau; dán vào trang **nhỏ hơn** thì cả nhóm tự lùi vào trong trang, không bị rời ra.\n\n**Sao chép được sang file PDF khác** — copy một hộp văn bản (hay mũi tên, khoanh mây, hình vẽ, và từ **v0.2.69** cả **dấu ✓ / ✗**) ở file này rồi `Ctrl+V` ở **tab khác** hoặc **cửa sổ khác**; nó giữ nguyên vị trí, cỡ và màu. Tab đích chưa bật **Chỉnh sửa** thì app tự bật giúp. Riêng **ảnh** chỉ dán được trong cùng một tab.\n\n**Clipboard không mất khi bấm Xong** — sao chép, bấm Xong, vẫn dán được. Nếu clipboard hệ điều hành đang có **ảnh** (copy từ app khác) thì `Ctrl+V` vẫn là dán ảnh vào trang như thường; hai đường không lẫn nhau.",
            "**Pasting onto another page keeps the original position** — handy for repeating a revision cloud or a text box at the same spot across pages. Pasting again on the **same** page offsets each copy slightly so they don't stack; pasting onto a **smaller** page nudges the whole group back inside the sheet without breaking it apart.\n\n**Copying into another PDF works too** — copy a text box (or an arrow, revision cloud, drawing, and from **v0.2.69** a **✓ / ✗ mark**) here and press `Ctrl+V` in **another tab** or **another window**; position, size and colour come across unchanged. If the destination tab is not in **Chỉnh sửa** yet, it is switched on for you. **Images** are the one exception: they paste only within the same tab.\n\n**The clipboard survives Xong** — copy, apply, and you can still paste. If the OS clipboard holds an **image** (copied from another app), `Ctrl+V` still pastes that image onto the page as before; the two paths never get confused."
          ),
        },

        { h: T("Từng công cụ một", "Tool by tool") },
        {
          ul: [
            T(
              "**Hộp văn bản** (`T`) — bấm lên trang để thêm, gõ nội dung, `Ctrl+Enter` để xong. **Kéo** chuột khi đặt thì được hộp **tự xuống dòng theo khung** (kéo tay nắm để đổi bề rộng, chiều cao tự giãn). Font, cỡ chữ, đậm / nghiêng / gạch chân, màu, nền và xoay nằm trên **thanh công cụ** phía trên; bảng **Định dạng văn bản** hiện bên phải lo phần đoạn văn: căn lề (trái / giữa / phải / đều), thụt lề, danh sách, tự xuống dòng theo khung và ô **Bề rộng khung** (gõ số pt — cách duy nhất đổi bề rộng hộp **đã xoay**, vì hộp xoay không có tay nắm), giãn dòng / đoạn / ký tự / từ, co giãn ngang, độ mờ, gạch ngang, và các nút căn giữa / sát mép trang. Bảng nằm đè lên mép phải trang: bấm nút **›** ở đầu bảng để thu gọn thành một dải hẹp (bấm lại để mở ra); app nhớ lựa chọn này cho lần sau. Nhóm **Ký tự đặc biệt** chèn ², ³, ±, ⌀, °, ×, ≤, ≥, ‰, µ vào đúng chỗ con trỏ khi đang gõ. **Đặt làm mặc định** cho mọi hộp chữ mới dùng kiểu của hộp đang chọn (font, cỡ, đậm / nghiêng / gạch, căn lề, giãn, danh sách, độ mờ — không gồm màu, nền, góc xoay) và app nhớ cho lần sau; **Xoá định dạng** đưa hộp đang chọn về kiểu gốc của app. **Sao chép định dạng** (`Ctrl+Shift+C`) lấy toàn bộ dáng của hộp đang chọn — font, cỡ, đoạn văn, màu, nền, viền; chọn một hay nhiều hộp khác (giữ `Ctrl` khi bấm) rồi **Dán định dạng** (`Ctrl+Shift+V`) — chữ, góc xoay và bề rộng khung của từng hộp giữ nguyên. **Sửa nhiều hộp cùng lúc (từ v0.2.81):** giữ `Ctrl` và bấm để chọn nhiều hộp chữ trên cùng một trang — cỡ chữ, font, đậm / nghiêng / gạch chân, màu, nền, **Xoay** / **+90°** (mỗi hộp cộng từ góc riêng), cả bảng **Định dạng văn bản** lẫn **Viền khung** đều áp lên **mọi hộp đang chọn**, và một lần `Ctrl+Z` hoàn lại cả nhóm. Nội dung chữ, vị trí và nhóm **Sắp xếp theo trang** vẫn là từng hộp một. Nhóm **Viền khung** kẻ khung quanh hộp đang chọn (màu, độ dày, liền / nét đứt / chấm) — tiện làm nhãn, ghi chú trên bản vẽ; file lưu ra đúng y như trên màn hình.",
              "**Text box** (`T`) — click the page to place one, type, `Ctrl+Enter` to finish. **Drag** while placing it to get a box that **wraps at its frame** (drag a grip to change the width; the height grows by itself). Font, size, bold / italic / underline, colour, background and rotation are on the **toolbar** at the top; the **Định dạng văn bản** panel on the right handles the paragraph: alignment (left / centre / right / justify), indent, lists, wrap at the frame plus a **Bề rộng khung** field (type the width in pt — the only way to resize a **rotated** box, which has no grips), line / paragraph / letter / word spacing, horizontal scale, opacity, strikethrough, plus centre-on-page and snap-to-edge buttons. The panel sits over the right edge of the page: press **›** at its top to collapse it to a thin strip (press again to open it); the app remembers your choice. **Ký tự đặc biệt** inserts ², ³, ±, ⌀, °, ×, ≤, ≥, ‰, µ right at the cursor while you type. **Đặt làm mặc định** makes every new text box take the selected box's style (font, size, bold / italic / underline, alignment, spacing, list, opacity — not colour, background or rotation) and remembers it; **Xoá định dạng** returns the selected box to the app's original style. **Sao chép định dạng** (`Ctrl+Shift+C`) takes the selected box's whole look — font, size, paragraph, colour, background, border; select one or more other boxes (hold `Ctrl` while clicking) and **Dán định dạng** (`Ctrl+Shift+V`) — each box keeps its own text, rotation and frame width. **Editing several boxes at once (from v0.2.81):** hold `Ctrl` and click to select several text boxes on one page — size, font, bold / italic / underline, colour, background, **Xoay** / **+90°** (each box adds to its own angle), the whole **Định dạng văn bản** panel and **Viền khung** apply to **every selected box**, and one `Ctrl+Z` undoes the whole group. The text itself, the position and the **Sắp xếp theo trang** group stay one box at a time. **Viền khung** draws a frame around the selected box (colour, thickness, solid / dashed / dotted) — handy for labels and notes on drawings; the saved file matches the screen exactly."
            ),
            T(
              "**Xoay chữ (từ v0.2.63)** — chọn một hộp văn bản rồi gõ số độ vào ô **Xoay** trên thanh công cụ, hoặc bấm **+90°**. Hoặc **kéo núm tròn phía trên hộp** để xoay tự do (giữ `Shift` để nhảy từng **15°**, `Esc` để huỷ; ô **Xoay** chạy theo). Số dương là **ngược chiều kim đồng hồ**. Xoay được **bất cứ lúc nào**: hộp vừa gõ xong, hộp đã bấm **Xong**, và hộp mở lại từ file đã lưu — góc đi theo file nên lần sau mở ra vẫn sửa lại được. Gõ lại nội dung thì ô nhập cũng nghiêng đúng góc đó, còn cỡ hộp thì **không** đổi theo góc: chữ chỉ đổi chiều, không phình ra.",
              "**Rotating the text (from v0.2.63)** — select a text box and type a number of degrees into the **Xoay** field on the toolbar, or press **+90°**. Or **drag the round knob above the box** to turn it freely (hold `Shift` to snap to **15°** steps, `Esc` to cancel; the **Xoay** field follows). Positive turns **anti-clockwise**. You can rotate at **any time**: a box you have just typed, a box you already pressed **Xong** on, and a box reopened from a saved file — the angle travels with the file, so it is still adjustable next time. Retyping happens at the same angle, and the box's own size does **not** change with it: the text turns, it does not grow."
            ),
            T(
              "**Nền hộp văn bản (từ v0.2.64)** — hộp văn bản vốn trong suốt, nên đặt lên ảnh scan hay bản vẽ nhiều nét thì chữ lẫn vào hình. Bỏ tick **Không nền**, chọn **Nền** và kéo **Mờ nền** để lót một mảng màu phía sau chữ; để 100% là che kín, khoảng 70–85% thì vẫn thấy mờ mờ nội dung bên dưới. **Không nền** là công tắc tắt/bật cả lớp nền: tick là tắt hẳn, bỏ tick là bật lại **đúng màu và đúng độ mờ đang hiện trên thanh** — nên dùng nó để thử có/không nền mà không mất giá trị đã chọn. Kéo **Mờ nền** về 0% cũng là tắt nền, và ô **Không nền** tự tick theo để hai chỗ không nói ngược nhau. (Ô này trước đây ghi là **Trong suốt** — đổi tên vì cái tên cũ đọc như một mức của **Mờ nền**, mà nó là công tắc tắt/bật.) Nền ôm sát chữ, quay theo khi bạn xoay hộp, và **đi theo file** — mở lại vẫn sửa được. Hộp văn bản và hình khoanh vùng **nhớ riêng hai bộ màu nền**, nên đặt nền trắng cho chữ không làm khung chữ nhật vẽ sau đó cũng trắng. Đổi được **ngay trong lúc đang gõ**: khung đang gõ tô đúng màu và đúng độ mờ theo từng bước, hộp gõ không bị đóng, thả chuột là con trỏ về đúng chỗ. Ô vuông nhỏ cạnh thanh **Mờ nền** là bản xem trước trên ô kẻ caro — nên trắng 30% trông ra trắng 30%, còn thấy ô caro nghĩa là đang **Không nền**.",
              "**Text-box background (from v0.2.64)** — a text box is transparent by default, so words placed over a scan or a busy drawing get lost in the artwork. Untick **Không nền**, pick a **Nền** colour and drag **Mờ nền** to lay a wash behind the text: 100% hides what is underneath, around 70–85% still lets it show through faintly. **Không nền** is an on/off switch for the whole wash: tick it and the background is gone, untick it and it returns at **exactly the colour and opacity the bar is showing** — so it is the way to try with and without without losing your settings. Dragging **Mờ nền** to 0% also turns the background off, and the **Không nền** tick follows so the two controls cannot disagree. (This tick used to read **Trong suốt** — renamed because the old name read like a level of **Mờ nền**, when it is really an on/off switch.) The wash hugs the text, turns with the box when you rotate it, and **travels with the file** — reopen and it is still editable. Text boxes and shapes **remember two separate fill colours**, so setting a white wash for text does not make the next rectangle white too. You can change it **while you are still typing**: the field itself takes the colour and opacity as you go, the editor does not close, and the caret comes back where you left it. The small square next to **Mờ nền** previews it over a checkerboard — so white at 30% looks like white at 30%, and seeing the checkerboard means **Không nền** is on."
            ),
            T("**Tô sáng** (`H`) — kéo để tô sáng một vùng.", "**Highlight** (`H`) — drag across an area."),
            T(
              "**Tô sáng theo chữ** (`B`) — **bôi đen bằng chuột** đúng như trong Word, thả ra là vệt vàng bám **sát từng dòng chữ**, kể cả khi đoạn chọn bắt đầu và kết thúc giữa dòng. Chỉ dùng được trên **trang có chữ thật** (PDF xuất từ Word/CAD hoặc bản scan đã OCR) — trang ảnh thuần thì không chọn được chữ, hãy dùng **Tô sáng** (`H`) kéo theo vùng. Đoạn chọn vắt qua **hai trang** thành **hai vệt**, mỗi trang một. Trong lúc dùng công cụ này **không chọn/kéo được vật thể khác** — chuyển về **Chọn** (`V`) để sửa hay xoá vệt đã tô. Vệt tô **đi theo file**: lưu xong mở lại vẫn chọn và xoá được, và Foxit/Acrobat liệt kê nó trong danh sách chú thích kèm đoạn chữ đã tô.",
              "**Highlight text** (`B`) — **select with the mouse** exactly as in Word; on release a yellow wash hugs **each line of text**, including a selection that starts and ends mid-line. It needs a page with **real text** (a PDF exported from Word/CAD, or a scan that has been OCR'd) — on a pure image page there is no text to select, so use **Highlight** (`H`) and drag over the area instead. A selection that crosses **two pages** becomes **two marks**, one per page. While this tool is active you **cannot select or drag other objects** — switch to **Select** (`V`) to edit or delete a mark. Highlights **travel with the file**: save, reopen, and they are still selectable and deletable, and Foxit/Acrobat list them in the comment pane together with the highlighted words."
            ),
            T(
              "**Vẽ tay** (`D`) — giữ chuột và kéo. **Giữ thêm `Shift`** thì đoạn đang vẽ duỗi **thẳng** từ chỗ bạn nhấn Shift tới con trỏ; **thả `Shift` ra là vẽ tay tiếp** từ đúng đầu mút đó. Một nét có thể vừa thẳng vừa nguệch ngoạc, không phải đổi công cụ.",
              "**Freehand** (`D`) — hold and drag. **Also holding `Shift`** straightens the current stretch from where you pressed Shift to the pointer; **release `Shift` and freehand carries on** from that same end point. One stroke can be part straight, part scribble, with no tool change."
            ),
            T(
              "**Từ v0.2.71: nét vẽ tay, mây tự do và hình tự do đều kéo giãn được.** Chọn một trong ba bằng công cụ **Chọn** (`V`) thì hiện **4 nút vuông ở góc**: kéo một góc để phóng to / thu nhỏ toàn bộ, góc đối diện **đứng yên**, giữ `Shift` để giữ tỷ lệ. **Độ dày nét không đổi theo** — thu một ghi chú nhỏ lại thì nét vẫn đủ đậm để nhìn. Mây tự do và hình tự do còn hiện **chấm tròn ở từng đỉnh** để sửa riêng một góc; nét vẽ tay thì không, vì điểm của nó là vết chuột chứ không phải góc ai đặt ra.",
              "**From v0.2.71: freehand strokes, freehand clouds and free shapes can all be resized.** Select any of the three with the **Select** tool (`V`) and **four corner grips** appear: drag one to scale the whole thing, the opposite corner **stays pinned**, hold `Shift` to keep its proportions. The **line width does not scale** — shrink a small note and the stroke stays thick enough to read. Freehand clouds and free shapes also show a **round dot at every corner** for moving a single one; a freehand stroke does not, because its points are mouse samples rather than corners anybody placed."
            ),
            T("**Khoanh vùng chữ nhật** (`R`) và **elip / tròn** (`O`) — kéo để khoanh. Đổi **Nền** và **Mờ nền** nếu muốn tô màu bên trong; bỏ tick **Không nền** để bật nền. Ba control này chạy đúng luật như nền hộp văn bản ở trên — tick **Không nền** là tắt tạm, bỏ tick là màu và độ mờ cũ trở lại y nguyên.", "**Rectangle** (`R`) and **ellipse / circle** (`O`) — drag to draw. Use **Nền** and **Mờ nền** to fill it; untick **Không nền** to enable the fill. The three controls follow exactly the same rules as the text-box background above — ticking **Không nền** mutes the fill, un-ticking brings the same colour and opacity straight back."),
            T(
              "**Khoanh mây** (`C`) — kéo để khoanh một **revision cloud** quanh vùng cần lưu ý (chuẩn kỹ thuật / xây dựng). Thanh **Cỡ mây** kéo nhỏ thì mây ken đặc, sát viền hơn.",
              "**Revision cloud** (`C`) — drag to cloud the area you want flagged (the engineering / construction convention). The **Cỡ mây** slider: smaller arcs sit denser and hug the outline more tightly."
            ),
            T(
              "**Khoanh mây tự do** (`F`) — hai cách dùng: **giữ chuột kéo** để vẽ tự do, hoặc **bấm từng điểm** rồi đóng mây bằng cách bấm vào **điểm đầu**, nhấn `Enter`, hoặc **bấm đúp**. `Esc` để huỷ. Trong lúc bấm từng điểm, thanh công cụ hiện dòng nhắc cách đóng.",
              "**Freehand cloud** (`F`) — two ways: **hold and drag** to draw freely, or **click point by point** and close it by clicking the **first point**, pressing `Enter`, or **double-clicking**. `Esc` cancels. While you are clicking points, the bar shows a reminder of how to close it."
            ),
            T(
              "**Hình tự do** (`P`) — hình nhiều cạnh vẽ bằng các **đoạn thẳng**, giống công cụ polygon bên Photoshop. **Bấm từng điểm** để đặt đỉnh, hoặc **giữ chuột kéo** để vẽ tự do. **Đóng kín** bằng cách bấm vào **điểm đầu**, nhấn `Enter` hoặc **bấm đúp** — hình đóng kín mới **tô nền** được. Nhấn `Esc` để **kết thúc để hở** (đường gấp khúc, chỉ có nét). Chọn hình rồi thì **kéo 4 góc** để phóng to thu nhỏ cả hình (giữ `Shift` để giữ tỷ lệ), hoặc **kéo từng chấm tròn** để sửa riêng một đỉnh. Màu, độ dày nét, nền / không nền / mờ nền, copy–dán (kể cả sang tab hay file khác) dùng chung luật với khung chữ nhật. Hình **đi theo file** — mở lại vẫn sửa tiếp được.",
              "**Free shape** (`P`) — a many-sided shape drawn from **straight segments**, like Photoshop's polygon tool. **Click point by point** to place corners, or **hold and drag** to draw freely. **Close** it by clicking the **first point**, pressing `Enter` or **double-clicking** — only a closed shape can carry a **fill**. Press `Esc` to **finish it open** (a polyline, outline only). With the shape selected, **drag the 4 corner grips** to scale the whole thing (hold `Shift` to keep its proportions), or **drag a round dot** to move a single corner. Colour, line width, fill / no fill / fill opacity and copy–paste (including to another tab or file) work exactly as they do for a rectangle. The shape **travels with the file** — reopen it and it is still editable."
            ),
            T(
              "**Mũi tên** (`A`) — kéo từ gốc tới đích. Thả ra là hiện ô nhập **nhãn** ngay ở đầu mũi tên (gõ rồi `Enter`, bỏ trống hoặc `Esc` nếu không cần). Chọn một mũi tên thì hiện **2 nút tròn** ở hai đầu: kéo một đầu thì đầu kia **đứng yên**, nên mũi tên xoay quanh nó; **giữ `Shift`** để khoá góc theo bước **15°** mà **không** đổi độ dài. Nút **Đảo chiều** lật mũi nhọn sang đầu kia — **nhãn đi theo mũi nhọn**. Ô **Nhãn** chọn đặt chữ ở đầu hay ở cuối; ô **Cỡ nhãn** đổi cỡ chữ của nhãn (6–72 điểm, mặc định 14). **Bấm đúp** để sửa nhãn.",
              "**Arrow** (`A`) — drag from tail to head. On release a **label** box opens at the arrow head (type and `Enter`; leave it empty or press `Esc` to skip). Selecting an arrow shows **two round grips**, one at each end: drag one and the other **stays put**, so the arrow pivots around it; **hold `Shift`** to lock the angle to **15°** steps **without** changing the length. **Đảo chiều** flips which end is the head — **the label follows the head**. The **Nhãn** dropdown puts the text at the head or the tail; **Cỡ nhãn** sets the label's font size (6–72 pt, 14 by default). **Double-click** to edit the label."
            ),
            T(
              "**Dấu ✓** (`K`) và **✗** (`J`) — chỉ là **ký hiệu**, không kèm ô vuông, nên tích thẳng vào checkbox có sẵn trong hợp đồng được. **Bấm một cái** ra dấu **cỡ mặc định** tại chỗ bấm (bấm sát mép trang thì dấu tự lùi vào cho nằm trọn trong trang); **kéo** để tự chọn cỡ. Mỗi loại **nhớ màu riêng** — mặc định ✓ xanh lá, ✗ đỏ — nên đổi màu ✗ không làm đổi màu bút tô sáng hay vẽ tay.",
              "**Tick ✓** (`K`) and **cross ✗** (`J`) — the **mark alone**, with no box around it, so it stamps straight into a checkbox already printed on the contract. **A single click** stamps the **default size** where you clicked (near a page edge it nudges itself inward so it lands fully on the sheet); **drag** to size it yourself. Each remembers **its own colour** — green ✓, red ✗ by default — so recolouring the cross leaves your highlighter and pen alone."
            ),
            T("**Ghi chú** (`N`) — bấm lên trang để đặt marker, gõ nội dung, `Ctrl+Enter`. Xem thêm mục **Ghi chú & bình luận**.", "**Note** (`N`) — click the page to drop a marker, type, `Ctrl+Enter`. See **Notes & comments** below."),
            T(
              "**Chèn ảnh / chữ ký** (`I`) — chọn ảnh rồi bấm lên trang để đặt. Chỉ nhận **PNG / JPG**; nên dùng **PNG nền trong** để chữ ký không có hộp trắng đè lên tài liệu. Nút **Áp nhiều trang** sao chép ảnh đang chọn sang các trang bạn nhập, **giữ nguyên vị trí, kích thước và góc xoay / lật**. **Xoay ảnh:** chọn ảnh rồi **kéo núm tròn phía trên** để xoay tự do (giữ `Shift` để nhảy từng **15°**, `Esc` để huỷ); **bấm chuột phải** để có **Xoay trái / phải 90°, Lật ngang / dọc, Đặt lại xoay / lật**. Chọn nhiều ảnh (`Ctrl`+bấm) thì mỗi ảnh xoay / lật **quanh tâm riêng**. Ảnh nằm sẵn trong nội dung trang PDF gốc (không phải ảnh bạn chèn bằng Nabu) thì không xoay được.",
              "**Insert image / signature** (`I`) — pick an image, then click the page to place it. **PNG / JPG** only; prefer a **transparent PNG** so a signature doesn't sit in a white box over the document. **Áp nhiều trang** copies the selected image onto the pages you list, **at the same position, size, rotation and flip**. **Turning an image:** select it and **drag the round knob above it** to rotate freely (hold `Shift` to step by **15°**, `Esc` to cancel); **right-click** for **Rotate left / right 90°, Flip horizontally / vertically, Reset rotation / flip**. With several images selected (`Ctrl`+click) each one turns / flips **about its own centre**. An image that is already part of the original PDF page content (not one you inserted with Nabu) cannot be turned."
            ),
            T(
              "**Chữ ký lưu sẵn** — thiết lập một lần ở **Cài đặt → Chữ ký của tôi → + Thêm chữ ký…**: chọn ảnh PNG/JPG, bật **Xoá nền trắng** nếu là ảnh chụp/scan trên giấy (thanh **Độ mạnh** chỉnh mức xoá), **Cắt sát nét ký**, đặt tên, **Lưu chữ ký**. Về sau: **chuột phải lên trang → Chèn chữ ký: <tên>** là chữ ký nằm **giữa chỗ bạn bấm**; hoặc nút **chữ ký** cạnh công cụ Ảnh → chọn → bấm lên trang. Kéo để chỉnh chỗ, kéo góc để đổi cỡ, bấm **Xong** để ghi vào file. App **nhớ cỡ** bạn dùng lần gần nhất cho từng chữ ký. Kho chữ ký chỉ nằm trên máy này và được **mã hoá bằng tài khoản Windows** — chép file sang máy khác không mở được.",
              "**Saved signatures** — set up once in **Cài đặt → Chữ ký của tôi → + Thêm chữ ký…** (Settings → My signatures → Add): pick a PNG/JPG, turn on **Xoá nền trắng** (remove white background) for a photo/scan on paper — the **Độ mạnh** slider sets how much — keep **Cắt sát nét ký** (trim), name it, **Lưu chữ ký**. From then on: **right-click the page → Chèn chữ ký: <name>** drops it **centred where you clicked**; or the **signature** button next to the Image tool → pick → click the page. Drag to move, drag a corner to resize, **Xong** writes it into the file. The app **remembers the size** you last used for each signature. The store lives on this computer only and is **encrypted with your Windows account** — copying the file to another machine does not open it."
            ),
            T(
              "**Che thông tin — redact** (`X`) — kéo để che. Đây là che **thật**: nội dung gốc bị **xoá khỏi file** khi bấm Xong, không phải vẽ hình chữ nhật đen lên trên. Đổi **Màu che** nếu cần.",
              "**Redact** (`X`) — drag over what must go. This is a **real** redaction: the underlying content is **removed from the file** when you apply, not covered with a black rectangle. **Màu che** sets the fill colour."
            ),
            T(
              "**Đo & ghi kích thước** (`M`) — lần đầu, kéo một đoạn có kích thước **đã biết** rồi nhập số thật (kèm đơn vị và số lẻ) để **hiệu chuẩn**; từ đó các đoạn khác **tự ra số**. Ô **Tỷ lệ** trên thanh cho biết đã hiệu chuẩn hay chưa. Nút **Hiệu chuẩn lại** quên tỷ lệ hiện tại — bản vẽ khác thì tỷ lệ khác. Ô **Cỡ nhãn** đổi cỡ chữ của số đo (đường đang chọn và các đường đo sau).",
              "**Measure & dimension** (`M`) — first, drag a segment whose real length you **know** and type that length (with a unit and decimal places) to **calibrate**; after that every other segment is **labelled automatically**. The **Tỷ lệ** readout on the bar tells you whether a scale is set. **Hiệu chuẩn lại** forgets the current one — a different drawing has a different scale. **Cỡ nhãn** sets the size of the measured value (the selected line and the ones you draw next)."
            ),
            T("**Watermark** — đóng dấu mờ lên **mọi trang**: nội dung, cỡ chữ, góc, độ mờ, màu.", "**Watermark** — stamp a faint mark on **every page**: text, size, angle, opacity, colour."),
            T("**Điền form** — điền các trường biểu mẫu có sẵn trong PDF. Tick **Khóa giá trị sau khi điền (flatten)** nếu muốn giá trị không sửa được nữa.", "**Fill form** — fill the PDF's existing form fields. Tick **flatten** if the values should no longer be editable."),
          ],
        },
        {
          note: T(
            "**Màu mặc định là ĐỎ** (RGB 233, 0, 0). Hộp văn bản, mũi tên, mây, chữ nhật, tròn, hình tự do, bút vẽ, ghi chú và đoạn đo đều lấy màu này cho vật thể **mới** — đổi ở **Cài đặt → Màu chú thích mặc định**. Bốn thứ giữ màu riêng vì màu của chúng có nghĩa: dấu ✓ xanh (đúng), dấu ✗ đỏ (sai), **Tô sáng** vàng, **Màu che** đen. **Nét mặc định là 1 pt** cho mọi công cụ có ô **Nét** (bút vẽ, chữ nhật, tròn, mây, hình tự do, mũi tên, đo, ✓ ✗) — đổi ở **Cài đặt → Nét mặc định**. Còn ô **Màu** và ô **Nét** trên thanh công cụ chỉ ảnh hưởng vật thể đang chọn và những vật thể vẽ tiếp trong phiên này, **không** ghi vào Cài đặt. Vật thể đã vẽ không bao giờ tự đổi theo Cài đặt.",
            "**The default colour is RED** (RGB 233, 0, 0). Text boxes, arrows, clouds, rectangles, ellipses, free shapes, freehand, notes and dimensions all take it for **new** objects — change it under **Cài đặt → Màu chú thích mặc định** (Settings). Four things keep their own colour because their colour carries meaning: ✓ green (correct), ✗ red (wrong), **Tô sáng** highlighter yellow, **Màu che** black. **The default line width is 1 pt** for every tool with a **Nét** box (freehand, rectangle, ellipse, cloud, free shape, arrow, dimension, ✓ ✗) — change it under **Cài đặt → Nét mặc định**. The toolbar's **Màu** and **Nét** boxes only affect the selected object and what you draw next in this session — they do **not** write the setting. Objects already drawn never change when the setting does."
          ),
        },

        { h: T("Cái gì sửa lại được sau khi Lưu?", "What stays editable after saving?") },
        {
          p: T(
            "Đây là điểm dễ mất công nhất, nên nắm trước khi bấm **Xong**:",
            "This is the easiest place to lose work, so know it before you press **Xong**:"
          ),
        },
        {
          ul: [
            T(
              "**Đối tượng sống** — **hộp văn bản, ghi chú, mũi tên, ảnh / chữ ký**, từ **v0.2.61** thêm **khoanh vùng chữ nhật, elip, khoanh mây và khoanh mây tự do**, từ **v0.2.63** thêm **nét vẽ tay**, và từ **v0.2.73** thêm **dấu ✓ và ✗**. Mở lại file → bấm **Chú thích** → chúng lại là đối tượng riêng: chọn, kéo di chuyển, đổi màu / nét / nền, `Delete` để xoá. Hộp chữ nhật và elip kéo 4 góc đổi cỡ được; hộp văn bản, ghi chú, mũi tên và ảnh vẫn dùng được **Áp nhiều trang**.",
              "**Live objects** — **text boxes, notes, arrows, images / signatures**, from **v0.2.61** also **rectangles, ellipses, revision clouds and freehand clouds**, from **v0.2.63** **freehand pen strokes**, and from **v0.2.73** **✓ and ✗ marks**. Reopen the file, click **Chú thích**, and they are separate objects again: select, drag, restyle, `Delete`. Rectangles and ellipses resize by the corners; text boxes, notes, arrows and images still work with **Áp nhiều trang**."
            ),
            T(
              "**Bị dán chết** — **tô sáng theo vùng, ô che, đoạn đo**. Bấm **Xong** là chúng thành hình trên trang, **không chọn lại được**. Muốn sao chép thì **copy trước khi bấm Xong**. (Dấu **✓ / ✗** thuộc nhóm này tới v0.2.72; từ **v0.2.73** chúng là **đối tượng sống** — bấm Xong hay mở lại file vẫn chọn, đổi màu, kéo và **copy–dán** được, kể cả sang file PDF khác.) Riêng **ô che (redact)** sẽ luôn bị dán chết: nó tồn tại để **xoá hẳn** nội dung bên dưới, nên một ô che sửa lại được thì không còn là ô che nữa.",
              "**Flattened** — **area highlights, redactions, dimensions**. Once you press **Xong** they become part of the page and **cannot be selected again**. If you want to copy them, **copy before applying**. (**✓ / ✗** marks were in this group up to v0.2.72; from **v0.2.73** they are **live objects** — after Xong or in a reopened file they can still be selected, recoloured, moved and **copied and pasted**, into another PDF too.) **Redactions** will always stay flattened: the tool exists to **destroy** what is underneath, and a re-editable redaction is not a redaction."
            ),
            T(
              "**Trang xoay và trang ngang cũng sửa lại được.** Trên trang có `/Rotate` — bản scan nằm ngang, bản vẽ A3, hoặc trang bạn vừa bấm **Xoay** — mọi đối tượng sống đều giữ nguyên là đối tượng sống (từ v0.2.58). File **trộn cả trang dọc lẫn trang ngang** cũng vậy: mỗi trang được tính riêng, nên **áp dụng xong không trang nào tự quay** và hình không lệch sang trang khác.",
              "**Rotated and landscape pages are editable too.** On a page with `/Rotate` — a landscape scan, an A3 drawing, or any page you had just hit **Xoay** on — live objects stay live (since v0.2.58). The same holds for files that **mix portrait and landscape pages**: every page is measured on its own, so **nothing turns after you apply** and no mark drifts onto the wrong page."
            ),
          ],
        },
        {
          note: T(
            "**Che thông tin (redact) là không thể hoàn tác sau khi Lưu.** Nội dung gốc bị xoá khỏi file — đó chính là mục đích. Nếu còn cần bản đầy đủ, hãy **Lưu thành…** một file mới và giữ bản gốc.",
            "**Redaction cannot be undone once saved.** The original content is removed from the file — that is the point. If you still need the full version, use **Lưu thành…** (Save As) for the redacted copy and keep the original."
          ),
        },
        { h: T("Phím tắt công cụ chú thích", "Annotation tool shortcuts") },
        {
          keys: [
            ["V", T("Chọn / di chuyển", "Select / move")],
            ["T", T("Hộp văn bản", "Text box")],
            ["H", T("Tô sáng", "Highlight")],
            ["B", T("Tô sáng theo chữ được chọn", "Highlight selected text")],
            ["D", T("Vẽ tay", "Freehand")],
            ["R", T("Khoanh vùng chữ nhật", "Rectangle")],
            ["O", T("Khoanh vùng elip / tròn", "Ellipse / circle")],
            ["C", T("Khoanh mây", "Revision cloud")],
            ["F", T("Khoanh mây tự do", "Freehand cloud")],
            ["P", T("Hình tự do (đa giác)", "Free shape (polygon)")],
            ["A", T("Mũi tên", "Arrow")],
            ["K", T("Dấu ✓", "Tick ✓")],
            ["J", T("Dấu ✗", "Cross ✗")],
            ["N", T("Ghi chú", "Note")],
            ["I", T("Chèn ảnh / chữ ký", "Insert image / signature")],
            ["X", T("Che thông tin (redact)", "Redact")],
            ["M", T("Đo & ghi kích thước", "Measure & dimension")],
          ],
        },
      ],
    },

    {
      id: "textedit",
      title: T("Sửa nội dung & Tìm/Thay thế", "Editing the original text · Find & Replace"),
      blocks: [
        {
          p: T(
            "Nút **Sửa nội dung** sửa **thẳng vào chữ gốc** của PDF — khác hẳn hộp văn bản của Chú thích, thứ chỉ nằm **lên trên** trang.",
            "**Sửa nội dung** edits the PDF's **original text** — quite different from an annotation text box, which merely sits **on top of** the page."
          ),
        },
        {
          ul: [
            T(
              "✅ **PDF có chữ thật** (xuất từ Word / Excel, in ra PDF): bấm **Sửa nội dung** → các đoạn chữ hiện viền bấm được → bấm vào đoạn để sửa (kể cả tiếng Việt có dấu) → **Áp dụng** → **Lưu**. Chữ cũ bị xoá thật, chữ mới thay đúng chỗ.",
              "✅ **PDFs with real text** (exported from Word / Excel, printed to PDF): click **Sửa nội dung** → clickable outlines appear around each text run → click one to edit it → **Áp dụng** → **Lưu**. The old text is genuinely removed and the new text takes its place."
            ),
            T(
              "✅ **Di chuyển chữ** (từ v0.2.73): **giữ chuột kéo** một ô chữ sang chỗ mới — chữ đã sửa hay chưa sửa đều kéo được. **Bấm** (không kéo) vẫn là mở ô để sửa như cũ. Trong lúc chưa Áp dụng, chỗ cũ hiện **khung sọc đỏ nét đứt** (chữ ở đó sẽ bị xoá), chỗ mới hiện **bản xem trước** của chữ. Kéo về sát chỗ cũ thì ô **tự bắt về** như chưa di chuyển. Mỗi lần kéo **một ô**, trong cùng trang, không kéo ra ngoài mép trang được. Bấm **Áp dụng** thì chữ cũ bị xoá thật ở chỗ cũ và vẽ lại ở chỗ mới — `Ctrl+Z` để hoàn tác.",
              "✅ **Moving text** (from v0.2.73): **drag** a text run to a new spot — edited or untouched runs alike. A **click** (no drag) still opens the run for editing. Until you press Áp dụng, the old spot shows a **dashed red hatched box** (the text there will be removed) and the new spot shows a **preview** of the text. Drop it close to where it was and it **snaps back** as if never moved. One run per drag, within the same page, and never past the page edge. **Áp dụng** removes the old text for real and redraws it at the new spot — `Ctrl+Z` undoes it."
            ),
            T(
              "❌ **PDF scan** (ảnh chụp / scan giấy): không có ký tự nào để sửa. App sẽ báo và bạn nên dùng **OCR văn bản** hoặc **Bóc tách** thay thế.",
              "❌ **Scanned PDFs** (photographed / scanned paper): there are no characters to edit. The app says so; use **OCR văn bản** or **Bóc tách** instead."
            ),
            T(
              "✅ **Bản vẽ nằm ngang** (CAD / hồ sơ thầu): chữ sửa lại giữ **đúng chiều của dòng nó thay** — dòng đọc xuôi vẫn đọc xuôi, **nhãn kích thước dựng dọc vẫn dựng dọc**, nhãn dẫn viết chéo vẫn đúng góc.",
              "✅ **Landscape drawing sheets** (CAD / tender sets): a redrawn run keeps **the direction of the run it replaces** — upright text stays upright, **a vertical dimension label stays vertical**, and a slanted leader label keeps its angle."
            ),
          ],
        },
        { h: T("Trên thanh Sửa chữ gốc", "On the text-edit bar") },
        {
          ul: [
            T(
              "**Font** — **Giữ nguyên (font gốc)** là mặc định, giữ đúng font của đoạn đang sửa. Nhóm **Font máy** liệt kê font cài trên máy bạn.",
              "**Font** — **Giữ nguyên (font gốc)** is the default and keeps the run's own font. The **Font máy** group lists the fonts installed on this machine."
            ),
            T("**Cỡ**, **Chữ** (màu), **Nền** (tô sau chữ), **B / I / U** và **S** (gạch ngang).", "**Size**, text **colour**, a **background** fill behind the text, **B / I / U** and **S** (strikethrough)."),
            T(
              "**Căn lề** (trái / giữa / phải) — đặt chữ mới trong khoảng mà **đoạn chữ gốc** chiếm: **căn phải** giữ mép phải (sửa số trong cột tiền căn phải mà số không lệch cột), **căn giữa** giữ tâm (tiêu đề ô bảng). Mặc định **căn trái** như trước. Nhiều dòng (`Shift+Enter`) thì mỗi dòng căn riêng; nhãn dựng dọc trên bản vẽ căn theo chiều của nó.",
              "**Căn lề** (left / centre / right) — places the new text inside the span the **original run** occupied: **right** keeps its right edge (retype an amount in a right-aligned column without it drifting), **centre** keeps its centre (a table heading). The default is **left**, as before. With several lines (`Shift+Enter`) each line is aligned on its own; a vertical label on a drawing aligns along its own direction."
            ),
            T(
              "**OCR ô này** — nhận dạng lại chữ của ô đang sửa bằng OCR. Dùng khi chữ gốc bị lỗi font (bảng mã `.Vn` cổ, hoặc lỗi giải mã).",
              "**OCR ô này** — re-recognise the current run with OCR. Use it when the original text is font-broken (legacy `.Vn` encodings, or a decoding fault)."
            ),
            T(
              "Số đếm trên thanh cho biết trang này có bao nhiêu đoạn chữ, và bao nhiêu đoạn bạn đã sửa nhưng **chưa ghi**. Nút **Áp dụng** chỉ sáng khi có gì để ghi.",
              "The counter on the bar shows how many text runs this page has, and how many you have edited but **not yet written**. **Áp dụng** only lights up when there is something to write."
            ),
            T("Đang sửa một đoạn: `Ctrl+Enter` ghi ngay · `Enter` tạm giữ để Áp dụng sau · `Esc` bỏ sửa đoạn đó.", "While editing a run: `Ctrl+Enter` writes it immediately · `Enter` stages it for a later Áp dụng · `Esc` abandons that edit."),
            T("Thoát khi còn đoạn chưa ghi thì app hỏi **ghi trước hay bỏ** — không mất im lặng.", "Leaving with staged edits prompts **write or discard** — nothing is lost silently."),
          ],
        },
        {
          note: T(
            "**Giới hạn đã biết:** sửa và di chuyển trong phạm vi **từng đoạn** (một dòng có chữ đậm xen chữ thường là nhiều đoạn — kéo từng đoạn), app không tự dàn lại dòng cả khối. Chữ đã di chuyển được **vẽ lại**, nên nếu máy không có font gốc thì nó dùng font thay thế gần nhất, giống như khi sửa chữ. Chữ mới dài hơn ô cũ sẽ **tự co nhỏ** cho vừa.",
            "**Known limits:** edits and moves are **per text run** (a line mixing bold and regular is several runs — drag each); the app does not reflow a whole paragraph. A moved run is **redrawn**, so if this machine lacks the original font it uses the closest substitute, exactly as an edit does. Text longer than the original run **shrinks to fit**."
          ),
        },

        { h: T("Tìm & Thay thế", "Find & Replace") },
        {
          p: T(
            "Đổi một từ khoá xuất hiện nhiều chỗ trong cả tài liệu — như `Ctrl+H` của Word. Mở bằng `Ctrl+H`, hoặc nút ⇄ ở cuối ô **Tìm trong tài liệu** trên thanh công cụ.",
            "Change a keyword that appears in many places across the whole document — like Word's `Ctrl+H`. Open it with `Ctrl+H`, or the ⇄ button at the end of the toolbar's **Tìm trong tài liệu** box."
          ),
        },
        {
          ul: [
            T(
              "Gõ chữ cần tìm rồi bấm **Tìm** (hoặc `Enter`) → app quét **toàn bộ tài liệu** và tô sáng mọi vị trí, kèm số đếm. App **không** quét theo từng ký tự bạn gõ: mỗi lần quét là một lượt đọc hết tài liệu, với tệp vài trăm trang có thể mất vài chục giây.",
              "Type what to find, then press **Tìm** (or `Enter`) → the app scans the **whole document**, highlights every match and shows a count. It does **not** scan as you type: each scan reads the entire document, which on a several-hundred-page file can take tens of seconds."
            ),
            T(
              "Sau khi đã có kết quả, `Enter` / `Shift+Enter` (hoặc nút ↑ ↓) đi tới vị trí kế / trước. Đổi từ khoá hay đổi tuỳ chọn thì kết quả cũ thành **quá hạn** — hai nút **Thay** tạm khoá cho tới khi bạn quét lại.",
              "Once you have results, `Enter` / `Shift+Enter` (or the ↑ ↓ buttons) step to the next / previous one. Changing the keyword or an option marks the old results **stale** — both **Thay** buttons stay locked until you scan again."
            ),
            T(
              "**Thay** đổi đúng vị trí đang chọn (viền cam) rồi tự nhảy sang vị trí kế — duyệt lần lượt từ trên xuống, muốn bỏ qua chỗ nào thì bấm ↓ thay vì **Thay**.",
              "**Thay** (Replace) changes just the current match — the one outlined in orange — then moves to the next, so you can walk down the document and skip any match by pressing ↓ instead."
            ),
            T(
              "**Thay tất cả** đổi mọi vị trí trong một lần. App hỏi xác nhận kèm số lượng trước khi ghi.",
              "**Thay tất cả** (Replace all) changes every match in one go. The app asks you to confirm, and tells you how many, before writing."
            ),
            T(
              "**Phân biệt hoa/thường** và **Đúng nguyên từ** hoạt động như trong Word. Bỏ trống ô **Thay bằng** thì từ khoá bị **xoá**.",
              "**Match case** and **Whole word only** behave as they do in Word. Leaving **Thay bằng** empty **deletes** the keyword."
            ),
            T(
              "`Ctrl+Z` hoàn tác cả một lần **Thay tất cả** trong một bước.",
              "`Ctrl+Z` undoes an entire **Replace all** in a single step."
            ),
            T(
              "Tài liệu **rất lớn** vẫn **tìm** được (bộ bản vẽ vài trăm trang, tới ~1GB). Riêng việc **thay** thì tài liệu trên **~200MB** chưa ghi được — app sẽ báo ngay trên dòng đếm và mờ hai nút **Thay**; dùng **Nén** để giảm dung lượng trước.",
              "**Very large documents** can still be **searched** (drawing sets of several hundred pages, up to ~1GB). **Replacing** is the part still capped: above **~200MB** the app says so on the count line and greys out both **Thay** buttons — shrink the file with **Nén** (Compress) first."
            ),
            T(
              "Lần tìm **thứ hai trở đi** trên cùng tài liệu nhanh hơn hẳn: app nhớ lại bản đồ chữ đã đọc, chỉ đọc lại khi tài liệu thay đổi.",
              "The **second and later** searches of the same document are much faster: the app keeps the text map it built and only rebuilds it when the document changes."
            ),
          ],
        },
        {
          note: T(
            "**Ba giới hạn cần biết.** (1) Chỉ chạy trên PDF có **chữ thật** — bản scan phải chạy **OCR văn bản** trước. (2) Vị trí tô **vàng nét đứt** là từ khoá bị **chia làm nhiều đoạn định dạng** (ví dụ “Bên **A**” khi chữ A in đậm): app đếm và chỉ ra cho bạn nhưng **không tự thay**, vì thay nửa vời sẽ hỏng định dạng — sửa tay bằng **Sửa nội dung**. (3) Khác với `Ctrl+F`, ô này **có phân biệt dấu**: gõ “hop dong” sẽ **không** ra “hợp đồng”. Cố ý như vậy — thay một kết quả bỏ dấu sẽ làm mất dấu trong hợp đồng của bạn.",
            "**Three limits worth knowing.** (1) It needs **real text** — run **OCR văn bản** on a scan first. (2) A match outlined in **dashed amber** is split across **two formatting runs** (\"Bên **A**\" where the A is bold): the app counts and shows it but will **not** replace it, because a half-replacement would wreck the formatting — fix those by hand with **Sửa nội dung**. (3) Unlike `Ctrl+F`, this box **is** diacritic-sensitive: typing \"hop dong\" will **not** find \"hợp đồng\". That is deliberate — replacing a diacritic-folded match would strip the accents out of your contract."
          ),
        },
      ],
    },

    {
      id: "notes",
      title: T("Ghi chú & bình luận", "Notes & comments"),
      blocks: [
        {
          p: T(
            "Nút **Ghi chú** (biểu tượng 💬 trên thanh trên cùng) mở tab **Chú thích** ở cột trái: **mọi** chú thích trong tài liệu — ghi chú, hộp chữ, hình, nét vẽ, tô sáng, con dấu — **kể cả do Acrobat, Foxit, PDF-XChange tạo**, xếp theo trang, kèm tên người tạo. Lọc được theo loại và theo người. Bấm một dòng để nhảy tới, chỗ đó nháy sáng. Danh sách dùng được **ngay trong lúc đang chú thích** và phản ánh cả những gì chưa Lưu; trong lúc chú thích, **hình chữ nhật, elip, khoanh mây, đường kẻ, mũi tên, đa giác và nét vẽ tay** của phần mềm khác cũng là đối tượng sống — chọn, kéo, đổi màu / nét, `Delete` được; **con dấu và ảnh dán** của họ kéo, đổi cỡ, xoá được và giữ nguyên hình gốc (không bị chụp lại thành ảnh); **hộp văn bản** của họ sửa chữ, kéo, đổi màu được và **vẫn là hộp văn bản** khi mở lại bằng Acrobat / Foxit (một hộp nhiều kiểu chữ sẽ thành một kiểu); **ghi chú dán** của họ sửa lời, kéo, đổi màu được, và **bình luận** bạn thêm vào thành một câu trả lời thật trong luồng (Acrobat / Foxit thấy nó dưới ghi chú); **tô sáng** của họ đổi màu / độ mờ, xoá được và vẫn là tô sáng; cái nào **không đụng tới** thì khi Lưu vẫn **y nguyên** như của người tạo, cái đã sửa giữ tên người tạo và lời bình. Hộp văn bản có mũi tên và ghi chú đã có trả lời của phần mềm khác hiện viền đứt — xem được, **chưa sửa được** trong Nabu.",
            "The **Ghi chú** button (the 💬 icon on the top row) opens the **Chú thích** tab in the left column: **every** annotation in the document — notes, text boxes, shapes, ink, highlights, stamps — **including ones made in Acrobat, Foxit or PDF-XChange**, by page, with the author's name. Filter by type and by author. Click a row to jump there; the spot flashes. The list works **while you are annotating** and reflects unsaved changes; while annotating, **rectangles, ellipses, clouds, lines, arrows, polygons and ink** made in other software are live objects too — select, drag, restyle, `Delete`; their **stamps and pasted images** can be moved, resized and deleted and keep their original appearance (never re-captured as a picture); their **text boxes** can be retyped, moved and recoloured and **stay text boxes** in Acrobat / Foxit (a box with several text styles becomes one style); their **sticky notes** can be reworded, moved and recoloured, and a **comment** you add becomes a real reply in the thread (Acrobat / Foxit show it under the note); their **highlights** can be recoloured, faded and deleted and stay highlights; whatever you **don't touch** is saved **exactly** as its author made it, and an edited one keeps its author and comment. Other software's callout boxes and notes that already have replies show a dashed border — visible, **not yet editable** in Nabu."
          ),
        },
        {
          ul: [
            T("Thêm ghi chú: vào **Chú thích** → công cụ **Ghi chú** (`N`) → bấm lên trang → gõ nội dung → `Ctrl+Enter`.", "To add one: **Chú thích** → the **Ghi chú** tool (`N`) → click the page → type → `Ctrl+Enter`."),
            T(
              "**Bấm đúp** một marker 💬 để mở bảng: phần trên là nội dung gốc cùng các bình luận đã có (chỉ đọc), ô dưới để **Thêm bình luận** mà không xoá nội dung cũ. Nút **Sửa gốc** để chỉnh nội dung gốc.",
              "**Double-click** a 💬 marker to open its panel: the top shows the original text plus existing replies (read-only), the box below **adds a comment** without touching what is there. **Sửa gốc** edits the original text."
            ),
            T("Marker hiện **số bình luận**. Khi Lưu, cả chuỗi được gộp vào ghi chú của PDF nên **mọi trình xem PDF khác đọc được**.", "The marker shows the **reply count**. On save, the whole thread is written into the PDF's own annotation, so **any other PDF reader can read it**."),
          ],
        },
      ],
    },

    {
      id: "ai",
      title: T("OCR, Bóc tách & Dịch", "OCR, extraction & translation"),
      blocks: [
        { h: T("OCR văn bản (tạo lớp tìm kiếm)", "OCR text layer (searchable PDF)") },
        {
          p: T(
            "**Công cụ ▾ → OCR văn bản**: thêm một **lớp chữ vô hình** lên bản scan, để `Ctrl+F` tìm được và bôi đen / copy được chữ. Hình ảnh trang **không đổi**. Chạy **trên máy** (cần engine OCR bật); lần đầu trên máy mới thì engine tải model về.",
            "**Công cụ ▾ → OCR văn bản**: adds an **invisible text layer** to a scan so `Ctrl+F` can find it and you can select / copy the text. The page image is **unchanged**. Runs **locally** (needs the OCR engine ready); the first run on a new machine downloads the models."
          ),
        },
        { h: T("Bóc tách hợp đồng (OCR + AI)", "Contract extraction (OCR + AI)") },
        {
          p: T(
            "Nút **Bóc tách** đọc hợp đồng và rút ra các **trường dữ liệu** (số hợp đồng, ngày, bên A / bên B, giá trị…). Đây là tính năng **duy nhất** gửi nội dung tới một dịch vụ ngoài, nên nó cần **API key** của Google Gemini.",
            "**Bóc tách** reads a contract and pulls out **data fields** (contract number, dates, parties, value…). It is the **only** feature that sends content to an outside service, so it needs a Google Gemini **API key**."
          ),
        },
        {
          ul: [
            T("Bấm **⚙ Cài đặt** (hoặc badge **API**) → dán key vào ô **Gemini API key** → **Lưu**. Key được lưu an toàn trên máy này, lần sau không phải nhập lại.", "Open **⚙ Cài đặt** (or click the **API** badge) → paste the key into **Gemini API key** → **Lưu**. It is stored safely on this machine; you won't be asked again."),
            T("Chưa có key? Lấy miễn phí tại **aistudio.google.com/apikey**.", "No key yet? Get one free at **aistudio.google.com/apikey**."),
            T("Trong bảng Bóc tách: chọn **Mẫu trường** và **Phạm vi** (tất cả trang / trang đang chọn), rồi bấm **Bóc tách**. Mẫu **Trường tùy chỉnh** cho bạn tự nhập tên các trường cần lấy.", "In the extraction panel: pick a **field template** and a **scope** (all pages / selected pages), then run it. The **custom fields** template lets you name exactly the fields you want."),
            T("Kết quả **xuất ra Excel / CSV / JSON**. Mục **Văn bản OCR thô** cho xem đúng chữ mà engine đọc được, để đối chiếu khi một trường ra sai.", "Results **export to Excel / CSV / JSON**. The **raw OCR text** section shows exactly what the engine read, so you can check a field that came out wrong."),
          ],
        },
        { h: T("Dịch tài liệu (AI)", "Translate document (AI)") },
        {
          p: T(
            "**Công cụ ▾ → Dịch tài liệu**: dịch **giữ nguyên bố cục** và xuất ra một **file PDF mới**. Chỉ hỗ trợ PDF có **text thật** (không phải scan — nếu là scan thì chạy **OCR văn bản** trước). Cần Gemini API key.",
            "**Công cụ ▾ → Dịch tài liệu**: translates **keeping the layout** and writes a **new PDF**. Works only on PDFs with **real text** (not scans — run **OCR văn bản** on those first). Needs a Gemini API key."
          ),
        },
        {
          note: T(
            "Không nhập API key thì **mọi** tính năng PDF + OCR + Searchable vẫn chạy bình thường. Chỉ **Bóc tách** và **Dịch** mới cần.",
            "Without an API key, **every** PDF + OCR + searchable feature still works. Only **extraction** and **translation** need one."
          ),
        },
      ],
    },

    {
      id: "compare",
      title: T("So sánh & Chồng lớp", "Compare & overlay"),
      blocks: [
        {
          p: T(
            "**Công cụ ▾ → So sánh 2 file PDF**: chọn 2 file, app chỉ ra các trang và dòng khác nhau. Không cần mở file nào trước. PDF scan sẽ được OCR để so sánh (chậm hơn).",
            "**Công cụ ▾ → So sánh 2 file PDF**: pick two files and the app points out which pages and lines differ. Neither file needs to be open. Scans are OCR'd first to be comparable (slower)."
          ),
        },
        {
          ul: [
            T("**Tự động** — dùng text, tự OCR khi gặp bản scan. **Chỉ văn bản** — nhanh, không OCR. **Bắt buộc OCR mọi trang**.", "**Auto** — uses text, OCRs when it meets a scan. **Text only** — fast, no OCR. **Force OCR on every page**."),
            T(
              "**Bản vẽ** (CAD / Revit) — so sánh **hình ảnh**, đặt hai bản cạnh nhau và khoanh vùng thêm / xoá / sửa. Danh sách thay đổi bên trái có **ô tick từng vùng** (mặc định chọn tất): bỏ tick vùng nào thì vùng đó **mờ đi trên cả 2 bản** và **không được khoanh mây** khi xuất bản B.",
              "**Drawing** (CAD / Revit) — an **image** comparison, the two sheets side by side with added / removed / changed regions boxed. The change list on the left has a **tickbox per region** (all ticked by default): unticking one **dims it on both sheets** and leaves it **un-clouded** in the exported sheet B."
            ),
            T(
              "**Xuất Excel** (chế độ Bản vẽ) — mỗi điểm khác nhau một dòng: **ảnh bản A**, **ảnh bản B** của đúng chỗ đó và cột **Diễn giải**. Vùng đã bỏ tick thì không đưa vào; trang không còn trong bản B luôn có mặt. Diễn giải ghi rõ chữ nào đổi (ví dụ “220x400” → “220x500”) khi PDF có **chữ thật**; chữ CAD đã xuất thành nét thì chỉ ghi thêm / xoá / sửa nét vẽ và vị trí. Tối đa 1.000 dòng một file.",
              "**Export Excel** (Drawing mode) — one row per difference: a **picture of A**, a **picture of B** at that very spot, and a **description** column (in Vietnamese). Unticked regions are left out; pages missing from B are always listed. The description names the text that changed (e.g. “220x400” → “220x500”) when the PDF has **real text**; CAD text exported as strokes only gets added / removed / changed linework and its position. At most 1,000 rows per file."
            ),
            T(
              "**Chồng lớp** — xếp 2 bản vẽ lên nhau, tự căn chỉnh và **tô màu khác biệt**: **đỏ** = chỉ có ở bản A, **xanh** = chỉ có ở bản B, **đen** = trùng nhau. Chỉnh **độ mờ** lớp trên, dùng **phím mũi tên** để căn tay từng chút, `PageUp` / `PageDown` đổi cặp trang.",
              "**Overlay** — stacks the two drawings, auto-aligns them and **colours the differences**: **red** = only in A, **blue/green** = only in B, **black** = identical. Adjust the top layer's **opacity**, nudge the alignment with the **arrow keys**, and change page pairs with `PageUp` / `PageDown`."
            ),
          ],
        },
      ],
    },

    {
      id: "takeoff",
      title: T("Đếm cấu kiện & bóc khối lượng", "Count members & quantity takeoff"),
      blocks: [
        {
          p: T(
            "Đếm và đo cấu kiện ngay trên bản vẽ PDF, ra số lượng, m, m², m³ và file Excel. Miễn phí, chạy trên máy bạn. Trình tự thường dùng:",
            "Count and measure members directly on a PDF drawing, giving counts, m, m², m³ and an Excel file. Free, and runs on your machine. The usual order:"
          ),
        },
        {
          ul: [
            T(
              "**1. Đếm** cột, cọc, móng, đài theo nhãn hoặc theo hình, rồi bấm **Lưu thành tag**.",
              "**1. Count** columns, piles, footings and caps by label or by shape, then click **Save as tags**."
            ),
            T(
              "**2. Đặt tỷ lệ** cho từng trang cần đo, bằng kích thước ghi trên bản vẽ.",
              "**2. Set the scale** of each page you measure, from dimensions written on the drawing."
            ),
            T(
              "**3. Đo** dầm, vách, tường xây, sàn ở thẻ **Đã lưu**; nhập cách tính bê tông cho các tag đã đếm.",
              "**3. Measure** beams, walls, masonry and slabs in the **Saved** tab; choose how concrete is computed for the counted tags."
            ),
            T(
              "**4. Xem dòng chưa tính và các cảnh báo**, rồi xuất Excel. `Ctrl+S` để giữ tag trong file PDF.",
              "**4. Check the not-computed line and the warnings**, then export to Excel. Press `Ctrl+S` to keep the tags in the PDF."
            ),
          ],
        },
        {
          note: T(
            "App chỉ tính từ những gì bạn chọn và vẽ. Hãy đối chiếu vài cấu kiện với số đo tay trước khi dùng con số tổng cho dự toán hay thanh toán. Riêng **vách bê tông** chưa được đối chiếu với một hồ sơ có vách thật, nên cần kiểm kỹ hơn.",
            "The app only computes what you pick and draw. Check a few members against a manual takeoff before using totals for estimates or payment. **Concrete walls** in particular have not yet been checked against a real project with such walls, so verify them more carefully."
          ),
        },
        { h: T("Đếm", "Counting") },
        {
          p: T(
            "**Công cụ ▾ → Đếm cấu kiện**: đếm cột, cọc, đài, dầm… trên bản vẽ PDF. Có hai cách đếm:",
            "**Công cụ ▾ → Đếm cấu kiện**: counts columns, piles, footings, beams… on a PDF drawing. There are two ways to count:"
          ),
        },
        {
          ul: [
            T(
              "**Theo nhãn** — đọc mã ghi trên bản vẽ (C-1, ĐC-4, GM-2…) rồi cộng theo mã và kích thước. Gõ `C, GM` vào ô mã để chỉ đếm các mã đó.",
              "**By label** — reads the marks on the drawing (C-1, ĐC-4, GM-2…) and adds them up by mark and size. Type `C, GM` in the mark box to count only those."
            ),
            T(
              "**Theo hình** — bấm vào một cột mẫu, app đếm mọi hình khép kín cùng kích thước, kể cả hình xoay. Dùng khi bản vẽ không ghi nhãn.",
              "**By shape** — click one sample column and the app counts every closed shape of the same size, rotated ones included. Use it when the drawing has no marks."
            ),
            T(
              "Bảng thống kê, mặt cắt và ghi chú cũng có nhãn: **khoanh vùng loại trừ** quanh chúng, hoặc bấm thẳng vào ô sáng trên trang để bỏ từng cái.",
              "Schedules, sections and notes carry marks too: draw an **exclude region** around them, or click a highlight on the page to drop it."
            ),
            T(
              "Nhãn đọc chưa chắc nằm trong danh sách **cần xem lại**. Kết quả là **số nhãn**, không phải lúc nào cũng bằng số cấu kiện: một dầm dài có thể ghi nhãn nhiều lần.",
              "Marks the app is unsure of are listed **for review**. The result is a **number of marks**, not always of members: a long beam may be marked more than once."
            ),
            T(
              "**So nhãn với hình** — đếm cùng một trang bằng cả hai cách, app ghép từng nhãn với hình nằm cạnh nó và chỉ ra chỗ lệch: hình không có nhãn, nhãn không có hình.",
              "**Labels vs shapes** — count the same page both ways and the app pairs each mark with the shape next to it, then points out the differences: shapes with no mark, marks with no shape."
            ),
            T(
              "**Lưu thành tag** — ghi kết quả vào chính file PDF; mở lại vẫn sửa được, Acrobat và Foxit cũng thấy. Đếm lại rồi lưu lại thì không bị nhân đôi. Nhớ `Ctrl+S`.",
              "**Save as tags** — writes the result into the PDF itself; still editable after reopening, and visible in Acrobat and Foxit. Counting and saving again never doubles it. Remember `Ctrl+S`."
            ),
            T(
              "Thẻ **Đã lưu**: tick nhiều tag để gán hạng mục, tầng, vật liệu một lượt; **Thêm / bỏ điểm** để bấm chỗ bị sót; **Đếm tay** cho bản quét; nhập **số theo bảng thống kê** để app báo chỗ lệch.",
              "The **Saved** tab: tick several tags to set category, floor or material at once; **Add / remove points** for anything missed; **Count by hand** for scans; type the **quantity per schedule** and the app flags differences."
            ),
            T(
              "**Chèn bảng lên bản vẽ** — bảng tổng hợp nằm trên trang và tự cập nhật mỗi khi tag thay đổi.",
              "**Insert table on drawing** — a summary table on the page that updates whenever the tags change."
            ),
          ],
        },
        { h: T("Tỷ lệ và bê tông", "Scale and concrete") },
        {
          p: T(
            "**Tính bê tông (m³)** cho cột, móng, đài đã lưu thành tag: tick tag, mở mục **Bê tông**, chọn cách tính rồi bấm Áp dụng.",
            "**Concrete (m³)** for columns, footings and pile caps saved as tags: tick the tags, open **Concrete**, choose a method, then click Apply."
          ),
        },
        {
          ul: [
            T(
              "**Tiết diện × chiều cao** — cho cột, cọc. Tiết diện tính bằng mm (`220x400`, `D400`). Chiều cao gõ bằng mm, hoặc gõ cao độ đầu và cuối bằng mét.",
              "**Section × height** — for columns and piles. The section is in mm (`220x400`, `D400`). Give the height in mm, or the bottom and top levels in metres."
            ),
            T(
              "**Diện tích hình trên bản vẽ × chiều cao** — cho đài, móng, kể cả hình vát góc. Tag phải được đếm **theo hình** và trang phải có tỷ lệ.",
              "**Area of the shape × height** — for caps and footings, chamfered ones included. The tag must come from counting **by shape**, and the page needs a scale."
            ),
            T(
              "**Đặt tỷ lệ cho trang** — bấm hai đầu một đoạn đã biết chiều dài, rồi hai đầu một **đoạn kiểm** khác. Dùng kích thước ghi trên bản vẽ, đừng dựa vào chữ \"TL 1/25\". Đoạn kiểm lệch quá 1% thì app hỏi, quá 5% thì từ chối.",
              "**Set the page scale** — click both ends of a line whose length you know, then both ends of a different **check line**. Use dimensions written on the drawing, not the \"1/25\" note. The app asks if the check is off by over 1% and refuses over 5%."
            ),
            T(
              "Trang có nhiều hình vẽ khác tỷ lệ, ví dụ chi tiết 1/25 cạnh mặt bằng 1/50: đặt tỷ lệ trang cho hình chính, rồi bấm **Đặt tỷ lệ riêng cho một vùng**, bấm hai góc đối diện khoanh trọn hình kia và đặt tỷ lệ bằng kích thước nằm trong khung. Hình vẽ trong khung tính theo tỷ lệ của khung, ngoài khung tính theo tỷ lệ trang; hình vắt qua ranh thì không tính. App **không tự biết** trang có nhiều tỷ lệ, nên hãy xem các dòng TL trước khi đo.",
              "If a page holds drawings at different scales, such as a 1/25 detail beside a 1/50 plan: set the page scale from the main drawing, then click **Set a separate scale for an area**, click two opposite corners around the other drawing and set its scale from dimensions inside the frame. Shapes in the frame use the frame's scale, shapes outside use the page scale, and a shape crossing the edge is not computed. The app **cannot tell** that a page has several scales, so check the scale notes before measuring."
            ),
            T(
              "Cấu kiện thiếu số liệu được ghi là **chưa tính** kèm lý do, không bị coi là 0. Hãy xem dòng này trước khi dùng con số tổng.",
              "Members with missing data are listed as **not computed** with the reason, never counted as 0. Check that line before using the total."
            ),
            T(
              "Bê tông cột tính **đến đáy sàn**: khai mỗi tầng một dòng như `Tầng 2 = 3,600; sàn 120`, nhập cột bằng hai cao độ, app trừ sàn ở từng tầng và chia bê tông theo tầng. Tầng không có sàn thì gõ `sàn 0`. Cách này đi cùng sàn tính đủ diện tích và dầm đo thông thủy giữa hai mặt cột. Hồ sơ phải tính phần giao cột–dầm vào dầm thì chọn **đến đáy dầm** và khai thêm `dầm 450`, chiều cao dầm tính từ mặt sàn. Cột khác các cột còn lại thì nhập thẳng chiều cao, app tính đúng số đó.",
              "Column concrete is taken **to the slab soffit**: enter one line per floor such as `Floor 2 = 3.600; slab 120` and give columns two levels. The app deducts the slab at each floor and splits concrete by floor. Type `slab 0` where there is no slab. This goes with slabs measured over their full area and beams measured clear between column faces. If the column–beam joint must be measured with the beam, choose **to the beam soffit** and add `beam 450`, measured from the slab top. For a column that differs from the others, enter its height directly and it is used as typed."
            ),
            T(
              "**Ghép trang của file khác** đã bóc sẵn: cột, vách ở đó được tính theo sàn, dầm của file gốc. File này khai sàn, dầm khác thì app để chúng là **chưa tính** và báo tên, không tự lấy số của file này. Xem lại cao độ tầng rồi bấm **Ghi cao độ tầng**: app hỏi tính theo file này hay để riêng. Cấu kiện của công trình khác thì nhập thẳng chiều cao.",
              "**Pages merged from another file** that was already taken off: its columns and walls were computed with that file's slabs and beams. If this file gives different ones, they become **not computed** and are named; this file's numbers are not used silently. Check the floor levels and press **Save floor levels**: the app asks whether to use this file's levels or keep them separate. For members of another building, enter the height directly."
            ),
            T(
              "App nhắc khi chiều dày sàn khai ở cao độ tầng khác với sàn đã vẽ cho tầng đó (so với chiều dày chiếm nhiều diện tích nhất). Muốn so được thì gõ **Tầng** của sàn trùng tên ở cao độ tầng.",
              "The app warns when the slab thickness in the floor levels differs from the slabs drawn for that floor (the thickness covering the most area). For this to work, the slab's **floor** must match the name used in the floor levels."
            ),
          ],
        },
        { h: T("Đo dầm, vách, tường, sàn", "Measuring beams, walls, masonry and slabs") },
        {
          p: T(
            "**Đo dầm** (thẻ Đã lưu): đặt tỷ lệ trang, mở mục **Đo dầm**, gõ mã, rộng x cao, tầng, chiều dày sàn trên dầm rồi bấm **Vẽ dầm**.",
            "**Measure beams** (Saved tab): set the page scale, open **Measure beams**, type the mark, width x depth, floor and slab thickness, then click **Draw beam**."
          ),
        },
        {
          ul: [
            T(
              "Mỗi nhịp bấm hai đầu trên **cùng một mép dầm**, từ mặt cột tới mặt cột. Lỡ bấm sang mép bên kia thì app kéo thẳng theo phương ngang hoặc dọc; dầm xiên thì phải bấm đúng một mép và giữ `Shift`. Bấm hết các nhịp rồi bấm **Xong**.",
              "Click both ends of each span on the **same beam edge**, from column face to column face. If you hit the opposite edge, the span is straightened to horizontal or vertical; for a skewed beam keep to one edge and hold `Shift`. Click **Done** after the last span."
            ),
            T(
              "App ra tổng chiều dài, ván khuôn thành và đáy, bê tông = dài × rộng × (cao − chiều dày sàn). Dầm không nằm dưới sàn thì gõ chiều dày sàn là `0`.",
              "You get total length, side and soffit formwork, and concrete = length × width × (depth − slab thickness). Type `0` as the slab thickness for a beam with no slab on it."
            ),
            T(
              "Hai dầm cắt nhau: dầm cao hơn chạy suốt, dầm kia vẽ thành hai nhịp dừng ở hai mặt dầm đó. App không nhận nhịp nằm đè lên dầm đã vẽ cùng tầng, và nhắc khi hai dầm lấn vào nhau hoặc dầm chạy qua cột đếm theo hình.",
              "Where two beams cross, the deeper one runs through and the other is drawn as two spans stopping at its faces. A span lying on a beam already drawn on the same floor is refused, and you are warned when beams run into each other or a beam runs through a column counted by shape."
            ),
          ],
        },
        {
          p: T(
            "**Đo vách** (thẻ Đã lưu): đặt tỷ lệ trang, mở mục **Đo vách**, gõ mã, bề dày, trục và hai cao độ (hoặc chiều cao), rồi bấm **Vẽ vách**.",
            "**Measure walls** (Saved tab): set the page scale, open **Measure walls**, type the mark, thickness, grid and two levels (or the height), then click **Draw wall**."
          ),
        },
        {
          ul: [
            T(
              "Bấm từng điểm dọc **một mép vách**, đi liền qua ô cửa và qua góc. Bấm lại điểm cuối để hết đoạn, hoặc điểm đầu nếu vách khép kín như lõi thang, rồi bấm vào **mép bên kia**: app tô thử thân vách theo con trỏ trước khi bấm. Chiều dài tính theo tim nên bấm mép nào cũng ra cùng một số.",
              "Click points along **one wall edge**, straight past openings and around corners. Click the last point again to end the run, or the first point if the wall closes on itself like a lift core, then click the **opposite edge**: the wall is previewed under the pointer first. Length is taken along the centreline, so either edge gives the same number."
            ),
            T(
              "Cửa nhập ở ô **Cửa trên vách này**: mã, rộng x cao, số lượng, ví dụ `D1 900x2200 x2; S1 1200x1400 x1`. Cửa đã dùng một lần thì lần sau chỉ cần `D1 x2`. Mục **Danh mục cửa** liệt kê từng loại đang trừ ở vách nào, trục nào; sửa kích thước ở đó thì mọi vách tính lại.",
              "Enter openings in **Openings in this wall**: mark, width x height, count, for example `D1 900x2200 x2; S1 1200x1400 x1`. After the first time `D1 x2` is enough. **Openings** lists where each type is deducted, wall by wall; change a size there and every wall is recalculated."
            ),
            T(
              "App ra chiều dài, diện tích một mặt trừ cửa, bê tông, ván khuôn hai mặt và ván khuôn má cửa cùng đáy lanh tô. Chưa kể ván khuôn hai đầu vách và mép sàn trong lòng giếng thang. Vách nhiều tầng có cửa thì để nguyên một dòng, không chia theo tầng.",
              "You get length, area of one face less openings, concrete, formwork for both faces, and formwork for jambs and lintel soffits. Wall ends and slab edges inside shafts are not included. A wall with openings that spans several floors stays on one row and is not split by floor."
            ),
            T(
              "Vách gác vào vách khác thì dừng ở mặt vách đó, góc vách thì vẽ liền một đường: app không nhận hai vách đè lên nhau, và nhắc khi vách lấn vào cột đếm theo hình hoặc dầm chạy vào trong vách.",
              "A wall meeting another stops at its face, and a corner is drawn as one line: overlapping walls are refused, and you are warned when a wall runs into a column counted by shape or a beam runs inside a wall."
            ),
          ],
        },
        {
          p: T(
            "**Đo tường xây** (thẻ Đã lưu): vẽ y như vách, nhưng ra khối xây. Mở mục **Đo tường xây**, gõ mã, bề dày, loại gạch, trục, cao độ, **dầm hoặc sàn phía trên**, rồi bấm **Vẽ tường**.",
            "**Measure masonry walls** (Saved tab): drawn exactly like concrete walls, but the result is masonry. Open **Measure masonry walls**, type the mark, thickness, brick type, grid, levels and the **beam or slab above**, then click **Draw masonry wall**."
          ),
        },
        {
          ul: [
            T(
              "**Dầm hoặc sàn phía trên** là phần không xây ở đỉnh diện tường đó: dưới dầm cao 450 thì gõ `450`, chỉ có sàn dày 120 thì gõ `120`, không chạm gì thì gõ `0`. Cùng một tầng, tường dưới dầm và tường dưới sàn cao khác nhau nên vẽ thành hai diện. Tường lan can, tường lửng thì gõ thẳng chiều cao xây và để trống ô này.",
              "**Beam or slab above** is the part not built at the top of that wall: type `450` under a 450 deep beam, `120` under a 120 slab only, `0` if it touches neither. On one floor, a wall under a beam and a wall under a slab have different heights, so draw them as two walls. For parapets and low walls type the built height directly and leave this box empty."
            ),
            T(
              "Cửa nhập như ở vách, dùng chung danh mục cửa. Lanh tô, bổ trụ, giằng nhập ở ô **Bê tông trong tường**: mã, rộng x cao nhìn trên mặt tường, số lượng, ví dụ `LT1 1300x100 x2; GT 5040x70 x1`. Phần này trừ khỏi khối xây. Bê tông của nó là một đầu mục riêng, có trang riêng trong Excel; dự án nào tính chung thì chọn **Cộng vào tổng bê tông** ở dưới các dòng tổng. Lựa chọn lưu theo từng file.",
              "Openings are entered as for concrete walls and share the same list. Enter lintels, piers and ties in **Concrete in the wall**: mark, width x height as seen on the wall face, count, for example `LT1 1300x100 x2; GT 5040x70 x1`. They are deducted from the masonry. Their concrete is a separate item with its own Excel sheet; if the project counts it together, choose **Add to total concrete** below the totals. The choice is saved per file."
            ),
            T(
              "Bản vẽ còn lớp CAD thì lúc vẽ có ô **Chỉ bắt nét của lớp**: chọn lớp tường (ví dụ `KT-Tuong`) để con trỏ không bắt nhầm nét gạch chéo hay đường kích thước. Mỗi loại cấu kiện nhớ lớp đã chọn lần trước. Bản vẽ không còn lớp thì không có ô này.",
              "If the drawing still has CAD layers, a **Snap only to layer** box appears while drawing: choose the wall layer (for example `KT-Tuong`) so the pointer does not pick hatching or dimension lines. Each element type remembers the last layer chosen. Drawings without layers do not show the box."
            ),
            T(
              "App ra chiều dài theo tim, diện tích một mặt và hai mặt, m³ khối xây; Excel có thêm trang cộng theo loại gạch, bề dày và tầng. Khối xây luôn là một tổng riêng, không cộng vào bê tông. Hai mặt chưa kể má cửa.",
              "You get centreline length, one-face and two-face area, and masonry m³; Excel adds a sheet totalled by brick type, thickness and floor. Masonry is always its own total, never added to concrete. Two-face area does not include opening reveals."
            ),
            T(
              "**Trát** là đầu mục riêng: bấm chọn diện tường, chọn mặt trát ở ô **Trát** (trong, ngoài, một hay hai mặt). Có trần giả thì gõ **Cao trát mặt trong**, bỏ trống là hết chiều cao tường; tường dưới dầm thấp hơn số đó thì app lấy chiều cao tường và ghi rõ; mặt ngoài luôn hết chiều cao tường. Mỗi mặt bằng dài x cao trừ cửa, không trừ lanh tô, bổ trụ, giằng. Má cửa tính mét dài hai bên và cạnh trên, tách theo bề dày tường; cạnh dưới ở cột riêng, chỉ cộng cho cửa sổ có trát. App chưa tính trát cột, dầm, trần và vách bê tông. Diện nào chưa khai thì có trong danh sách nhắc.",
              "**Plaster** is a separate item: select the wall and choose the plastered faces in **Plaster** (inside, outside, one or two faces). With a false ceiling, type the **Inside plaster height**; leave it empty for the full wall height; where a wall under a beam is lower than that, the wall height is used and noted. Outside faces always use the full wall height. Each face is length x height minus openings; lintels, piers and ties are not deducted. Reveals are given in metres for the sides and top, split by wall thickness; the bottom edge has its own column, add it only for plastered windows. Columns, beams, ceilings and concrete walls are not included. Walls not set are listed as a reminder."
            ),
          ],
        },
        {
          p: T(
            "**Đo sàn** (thẻ Đã lưu): đặt tỷ lệ trang, mở mục **Đo sàn**, gõ mã, chiều dày, tầng rồi bấm **Vẽ bao sàn**.",
            "**Measure slabs** (Saved tab): set the page scale, open **Measure slabs**, type the mark, thickness and floor, then click **Draw slab outline**."
          ),
        },
        {
          ul: [
            T(
              "Bấm lần lượt từng góc, đi vòng quanh; bấm lại góc đầu hoặc `Enter` để khép. App bắt vào đầu nét và chỗ hai nét thẳng cắt nhau. Dấu vuông cho thấy trước điểm sẽ bắt vào; dấu tròn màu cam là chỗ không bắt được điểm nào. Hai điểm sát nhau thì phóng to rồi bấm.",
              "Click the corners one after another around the slab; click the first corner again or press `Enter` to close. Clicks snap to line ends and to where two straight lines cross. The square marker shows in advance which point will be picked; a round orange one means nothing to snap to. Where two points are very close, zoom in and click."
            ),
            T(
              "Vẽ thêm một hình **bên trong** là trừ lỗ, **bên ngoài** là thêm vùng. `Ctrl+Z` lùi từng bước, `Esc` bỏ hình đang vẽ dở. Bấm **Xong** để ghi.",
              "A further shape drawn **inside** is an opening, **outside** is one more area. `Ctrl+Z` steps back, `Esc` drops the shape in progress. Click **Done** to write it."
            ),
            T(
              "App tính đủ diện tích trong đường bao, trừ mọi lỗ đã vẽ, không trừ cột. Chỗ sàn dày khác thì vẽ một sàn **mã khác** đè lên, cùng tầng: app tự trừ phần đó khỏi sàn chính. Hai sàn cùng tầng chồng nhau một phần thì app không tính và nêu tên.",
              "The full area inside the outline is taken, less every opening drawn; columns are not deducted. Where the slab has another thickness, draw a slab with **another mark** on top, on the same floor: it is deducted from the main slab. Slabs on the same floor that partly overlap are not computed and are named."
            ),
            T(
              "Sửa sàn đã vẽ: chọn sàn, bấm **Sửa góc**. Bấm một góc rồi bấm chỗ mới để dời; bấm lên cạnh để thêm góc; bấm một góc rồi phím `Delete` để bỏ. Lỗ cũng sửa như vậy. Chỗ đặt làm hình tự cắt, lỗ lòi ra ngoài hoặc chồng lên sàn khác thì app không nhận. Sàn kề bên không tự dời theo cạnh chung, app sẽ nhắc.",
              "To edit a drawn slab: select it and click **Edit corners**. Click a corner, then its new position, to move it; click an edge to add a corner; click a corner and press `Delete` to remove it. Openings are edited the same way. A position that makes the outline cross itself, pushes an opening outside, or overlaps another slab is not accepted. An adjacent slab does not follow a shared edge; the app reminds you."
            ),
            T(
              "Excel có trang **Sàn** ghi từng đường bao, từng lỗ, kèm chu vi để tính ván khuôn thành.",
              "The Excel file has a **Slabs** sheet listing each outline and opening, with perimeters for edge formwork."
            ),
          ],
        },
      ],
    },

    {
      id: "export",
      title: T("Xuất & chuyển đổi", "Export & convert"),
      blocks: [
        {
          p: T(
            "Mọi mục của **Xuất ▾** và **Công cụ ▾** cũng có trên thanh menu, cùng thứ tự: menu **Xuất** và menu **Công cụ**.",
            "Everything under **Xuất ▾** and **Công cụ ▾** is also on the menu bar, in the same order: the **Xuất** (Export) and **Công cụ** (Tools) menus."
          ),
        },
        { h: T("Xuất ▾", "Xuất ▾ (Export)") },
        {
          ul: [
            T(
              "**Xuất ra Office (Word / Excel / CSV)** — Excel / CSV giữ bảng theo đúng hàng / cột; Word giữ toàn văn kèm bảng. Chỉ hỗ trợ PDF có **text thật**; nếu là scan thì chạy **OCR văn bản** trước.",
              "**Export to Office (Word / Excel / CSV)** — Excel / CSV keep tables row-for-row and column-for-column; Word keeps the full text with its tables. Only for PDFs with **real text**; run **OCR văn bản** on a scan first."
            ),
            T("**Trang PDF → ảnh** — mỗi trang thành một ảnh, gói trong một `.zip`.", "**PDF pages → images** — one image per page, delivered as a `.zip`."),
            T(
              "**Ảnh → PDF** — chọn nhiều ảnh để gộp thành một PDF, theo đúng thứ tự chọn. Kết quả **mở ra ngay trong app** (chưa lưu, có chấm ●) nên bạn sắp xếp lại thứ tự trang, xoay, chú thích rồi mới `Ctrl+S` chọn nơi lưu.",
              "**Images → PDF** — pick several images and combine them into one PDF, in the order you selected them. The result **opens right here** (unsaved, marked ●), so you can reorder pages, rotate and annotate before pressing `Ctrl+S` to choose where it goes."
            ),
            T("**Xuất ảnh trong PDF** — lấy ra những ảnh nhúng sẵn trong tài liệu.", "**Export images in PDF** — pull out the images already embedded in the document."),
          ],
        },
        { h: T("Công cụ ▾", "Công cụ ▾ (Tools)") },
        {
          ul: [
            T("**Nén (giảm dung lượng)** — chỉ ảnh độ phân giải cao bị hạ xuống mức bạn chọn; **văn bản và vector giữ nguyên**.", "**Compress** — only high-resolution images are downsampled to the level you pick; **text and vectors are untouched**."),
            T(
              "**Nén mất bao lâu?** Hộp thoại Nén hiện dung lượng tài liệu và **ước tính thời gian** ngay khi mở, và cập nhật lại mỗi lần bạn đổi mức nén — mức **Không giảm chất lượng** nhanh hơn các mức khác rất nhiều. Thời gian phụ thuộc **dung lượng file**, gần như không phụ thuộc số trang: một bộ 600 trang chữ nén nhanh hơn hẳn một bản scan 20 trang.",
              "**How long does compressing take?** The Compress dialog shows the document size and a **time estimate** as soon as it opens, and updates it whenever you change the level — **No quality loss** is far quicker than the others. The time depends on **file size**, almost not at all on page count: a 600-page text document compresses much faster than a 20-page scan."
            ),
            T(
              "**Tài liệu rất lớn.** App nhận file tới **~1GB**, nhưng đó là giới hạn của định dạng chứ không phải của máy: lúc nén, file được giữ đồng thời ở vài nơi nên cần khoảng **gấp 4 lần dung lượng file** bộ nhớ trống. Từ khoảng **300MB** trở lên app sẽ hỏi lại trước khi chạy. Máy 8GB RAM nên dừng ở khoảng 300–400MB; máy 16GB trở lên thì thoải mái hơn. Đang nén vẫn **bấm Hủy được** (nút ngay trên lớp phủ), và các thẻ khác vẫn dùng bình thường.",
              "**Very large documents.** The app accepts files up to **~1GB**, but that is the format's limit, not your machine's: while compressing, the file is held in several places at once, so you need roughly **4× the file size** in free memory. From about **300MB** up the app asks for confirmation first. On an 8GB machine, stop around 300–400MB; 16GB and above is more comfortable. Compressing **cannot be cancelled** once started, but your other tabs keep working normally."
            ),
            T(
              "**Copy ảnh trong trang** — bấm vào một ảnh để copy nó, hoặc kéo chọn một vùng bất kỳ. Rồi `Ctrl+V` dán sang app khác (Word, Excel, chat…).",
              "**Copy an image from the page** — click an image to copy it, or drag out any region. Then `Ctrl+V` into another app (Word, Excel, a chat window…)."
            ),
            T(
              "**Khoá file (đặt mật khẩu)** — đặt mật khẩu mở file. Người không có mật khẩu không xem được nội dung.",
              "**Lock file (set a password)** — set an open password. Without it, the content cannot be read."
            ),
          ],
        },
      ],
    },

    {
      id: "sign",
      title: T("Ký số (USB token)", "Digital signing (USB token)"),
      blocks: [
        {
          p: T(
            "Nút **Ký số** ký **PKI** bằng chứng thư số trên **USB token** — VNPT-CA, Viettel-CA, FPT-CA, BKAV… — đọc qua kho chứng thư của Windows, giống cách Foxit / Acrobat làm.",
            "**Ký số** applies a **PKI** signature using a certificate on a **USB token** — VNPT-CA, Viettel-CA, FPT-CA, BKAV… — read through the Windows certificate store, the same way Foxit / Acrobat do it."
          ),
        },
        {
          note: T(
            "**Đừng lẫn với \"Chèn ảnh / chữ ký\".** Cái đó chỉ là **hình ảnh** trên trang: không có giá trị pháp lý, ai cũng xoá / sửa được. **Ký số** là **niêm phong mã hoá** — người nhận mở bằng Foxit / Acrobat sẽ thấy chữ ký được xác thực và biết file có bị sửa sau khi ký hay không. Dùng chung được: chèn ảnh con dấu cho đẹp, rồi ký số để có hiệu lực.",
            "**Don't confuse this with \"Insert image / signature\".** That is just a **picture** on the page: no legal weight, and anyone can move or delete it. **Ký số** is a **cryptographic seal** — a recipient opening the file in Foxit / Acrobat sees a verified signature and whether the file was altered after signing. They combine well: paste the stamp image for looks, then sign for validity."
          ),
        },
        {
          ul: [
            T("**Cắm token trước khi ký**, rồi bấm **Ký số**. Ô **Chứng thư số** tự liệt kê chứng thư tìm được — cắm muộn thì bấm **Làm mới** để quét lại.", "**Plug the token in first**, then click **Ký số**. The certificate list fills itself in — if you plugged in late, press **Làm mới** to rescan."),
            T("Điền **Lý do ký** / **Nơi ký** nếu cần, và chọn **Ảnh chữ ký / con dấu** (tuỳ chọn) để chữ ký nhìn thấy có hình.", "Fill in **reason** / **location** if you want them, and optionally pick a **signature / stamp image** so the visible signature carries a graphic."),
            T(
              "**Dấu thời gian (TSA)** — tuỳ chọn. Dán URL dịch vụ TSA của nhà cung cấp chữ ký số của bạn; nó chứng minh **thời điểm** ký nên tăng giá trị pháp lý. Đây là ô **duy nhất** trong luồng ký cần mạng — để trống thì ký hoàn toàn offline.",
              "**Timestamp (TSA)** — optional. Paste your CA's TSA URL; it proves **when** you signed, which strengthens the signature legally. This is the **only** part of signing that needs the internet — leave it blank and signing is fully offline."
            ),
            T("Bấm **Tiếp: kéo khung trên trang** → kéo một khung ở chỗ muốn hiện chữ ký. Bỏ tick **Hiển thị chữ ký trên trang** nếu chỉ cần ký ngầm.", "Click **next: drag a box on the page** → drag where the signature should appear. Untick **show the signature on the page** for an invisible signature."),
            T("**Token tự hỏi mã PIN của nó.** Nabu không bao giờ thấy mã PIN, và **khoá bí mật không rời token**. Xong, app hỏi nơi lưu và ghi ra một **file MỚI**.", "**The token asks for its own PIN.** Nabu never sees it, and **the private key never leaves the token**. When done, the app asks where to save and writes a **new file**."),
          ],
        },
        {
          note: T(
            "🔴 **Ký số là bước CUỐI CÙNG.** Ký xong mà còn chỉnh sửa rồi lưu đè lên file đã ký thì **chữ ký mất hiệu lực** — chữ ký niêm phong đúng chuỗi byte tại thời điểm ký, đổi một byte là niêm phong vỡ. Vậy nên làm xong mọi việc (chú thích, sửa chữ, ghép / tách trang, đóng dấu ảnh, đánh số trang…) **trước**, ký sau cùng. Cần sửa thì sửa trên **bản chưa ký** rồi ký lại.",
            "🔴 **Signing is the LAST step.** Edit a signed file and save over it and **the signature is void** — it seals the exact bytes at the moment of signing, and changing one byte breaks the seal. So finish everything else (annotations, text edits, merging / splitting, stamps, page numbers…) **first**, and sign last. If you must change something, change the **unsigned** copy and sign again."
          ),
        },
      ],
    },

    {
      id: "print",
      title: T("In", "Printing"),
      blocks: [
        {
          p: T(
            "`Ctrl+P` mở hộp thoại In của Nabu. **Nên chọn trang ngay ở đây** thay vì mở hộp thoại của hệ thống.",
            "`Ctrl+P` opens Nabu's own print dialog. **Choose your pages here** rather than in the system dialog."
          ),
        },
        {
          ul: [
            T(
              "Ô **Trang cần in**: gõ `1-2`, hoặc `1-3, 5, 8-10`. **Để trống là in tất cả.** Dòng ngay dưới ô luôn cho xem trước **sẽ in mấy trang, những trang nào** trước khi bạn bấm, và nút **In** tự khoá nếu không nhận ra trang nào.",
              "The **pages** box: type `1-2`, or `1-3, 5, 8-10`. **Leave it empty to print everything.** The line under the box always previews **how many pages and which ones** before you commit, and **In** disables itself if nothing parses."
            ),
            T(
              "Khoảng trang trong hộp thoại của **Windows** đếm theo **TỜ giấy in ra**; ô của **Nabu** đếm theo **trang tài liệu**. Với tài liệu thường thì hai cách ra cùng kết quả, nhưng ô của Nabu luôn đúng ý bạn hơn.",
              "A range typed in the **Windows** dialog counts printed **sheets**; Nabu's box counts **document pages**. For ordinary documents both give the same result, but Nabu's box always means what you meant."
            ),
            T(
              "**Mỗi trang tài liệu luôn in gọn trong đúng một tờ giấy**, ở mọi khổ (A4 → A0, Letter, Legal) và giữ nguyên tỷ lệ — không bị đẩy phần dưới sang tờ sau, không bị cắt, không bị kéo méo. Khổ giấy có tỷ lệ khác trang tài liệu thì phần chênh là **dải trắng** ở hai mép.",
              "**One document page always fits on exactly one sheet**, at any paper size (A4 → A0, Letter, Legal) and at true scale — never pushed onto a second sheet, never cropped, never stretched. Where the paper's proportions differ from the page's, the difference shows as **white margins**."
            ),
            T(
              "Tài liệu có **cả trang dọc và trang ngang** vẫn in đúng, mỗi trang một tờ. Trang ngang nằm gọn giữa tờ giấy dọc (nên nhỏ hơn); muốn nó lấp trọn tờ thì chọn **Hướng giấy → Ngang** cho các trang đó, hoặc tách chúng ra in riêng.",
              "A document mixing **portrait and landscape** pages still prints correctly, one page per sheet. A landscape page sits centred on a portrait sheet (so it is smaller); to fill the sheet, set **orientation → landscape** for those pages, or extract them and print separately."
            ),
            T("Máy in không hỗ trợ **2 mặt** thì tự in 1 mặt.", "Printers without **duplex** support simply print single-sided."),
          ],
        },
      ],
    },

    {
      id: "keys",
      title: T("Phím tắt", "Keyboard shortcuts"),
      blocks: [
        { h: T("Tập tin", "File") },
        {
          keys: [
            ["Ctrl+O", T("Mở tài liệu", "Open a document")],
            ["Ctrl+S", T("Lưu (ghi đè file đang mở)", "Save (overwrite the open file)")],
            ["Ctrl+Shift+S", T("Lưu thành… file mới", "Save As… a new file")],
            ["Ctrl+P", T("In", "Print")],
            ["Ctrl+T", T("Tab mới", "New tab")],
            ["Ctrl+W", T("Đóng tab", "Close tab")],
            ["Ctrl+N", T("Cửa sổ mới", "New window")],
            ["Ctrl+Shift+W", T("Đóng cửa sổ", "Close window")],
          ],
        },
        { h: T("Chỉnh sửa & xem", "Edit & view") },
        {
          keys: [
            ["Ctrl+Z", T("Hoàn tác (trong Chú thích: hoàn tác từng bước chú thích)", "Undo (inside Chú thích: undo one annotation step)")],
            ["Ctrl+Y", T("Làm lại", "Redo")],
            ["Ctrl+F", T("Tìm trong tài liệu", "Find in document")],
            ["Ctrl+H", T("Tìm & Thay thế chữ trong PDF", "Find & replace text in the PDF")],
            ["Enter / Shift+Enter", T("Kết quả tìm kế / trước", "Next / previous match")],
            ["Ctrl + / Ctrl −", T("Phóng to / thu nhỏ", "Zoom in / out")],
            ["Ctrl 0", T("Cỡ gốc 100%", "Actual size (100%)")],
            [T("Ctrl + lăn chuột", "Ctrl + wheel"), T("Phóng to bám theo con trỏ", "Zoom around the pointer")],
            ["F4", T("Ẩn / hiện cột trang", "Hide / show the page list")],
            ["F11", T("Toàn màn hình (Esc để thoát)", "Full screen (Esc exits)")],
            ["Ctrl+\\", T("Chia đôi màn hình (bật / tắt khung xem chỉ đọc)", "Split view (toggle the read-only pane)")],
            ["Ctrl+Shift+\\", T("Thêm một khung xem nữa (tối đa 3 khung)", "Add another view pane (three panes max)")],
            ["Esc", T("Đóng hộp thoại đang mở (như bấm Hủy)", "Close the open dialog (same as Hủy)")],
            ["↑ / ↓ · PageUp / PageDown", T("Trang trước / trang kế", "Previous / next page")],
            ["Delete", T("Xoá trang đang chọn", "Delete the selected pages")],
            ["H / V", T("Bàn tay / chọn chữ (khi đang xem trang)", "Hand / select text (in the page view)")],
            [T("Space (giữ)", "Space (hold)"), T("Dùng bàn tay tạm thời", "Borrow the hand tool")],
            ["F1", T("Mở trang Hướng dẫn này", "Open this guide")],
          ],
        },
        {
          p: T(
            "Phím tắt riêng của **Chú thích** nằm ở cuối mục **Chú thích & đánh dấu**.",
            "The shortcuts specific to **annotating** are at the end of the **Annotating & markup** section."
          ),
        },
      ],
    },

    {
      id: "offline",
      title: T("Offline, bảo mật & sự cố", "Offline, privacy & troubleshooting"),
      blocks: [
        { h: T("Tính năng nào cần mạng?", "What needs the internet?") },
        {
          table: {
            head: [T("Nhóm tính năng", "Feature group"), T("Cần mạng?", "Internet?"), T("Ghi chú", "Notes")],
            rows: [
              [
                T("Xem · ghép · tách · chèn · xoay · xoá · sắp xếp · **Lưu**", "View · merge · split · insert · rotate · delete · reorder · **save**"),
                T("Không", "No"),
                T("Hoàn toàn offline, không cần engine OCR.", "Fully offline, no OCR engine needed."),
              ],
              [
                T("**Chú thích** · watermark · redact · điền form", "**Annotate** · watermark · redact · fill forms"),
                T("Không", "No"),
                T("Offline.", "Offline."),
              ],
              [
                T("**Sửa nội dung** · **Nén** · **Khoá file** · xuất ảnh · PDF ↔ ảnh", "**Text editing** · **compress** · **lock file** · image export · PDF ↔ images"),
                T("Không", "No"),
                T("Offline, dùng thư viện PDF gói sẵn.", "Offline, using the bundled PDF libraries."),
              ],
              [
                T("**Ký số** bằng USB token", "**Digital signing** with a USB token"),
                T("Chỉ TSA", "TSA only"),
                T("Việc ký chạy offline. Chỉ **dấu thời gian (TSA)** cần mạng — để trống ô đó là offline hoàn toàn.", "Signing itself is offline. Only the **timestamp (TSA)** needs a connection — leave it blank and it is fully offline."),
              ],
              [
                T("**So sánh** · **Chồng lớp** bản vẽ", "**Compare** · drawing **overlay**"),
                T("Cần engine", "Engine needed"),
                T("Cần badge OCR sẵn sàng. Bản vẽ chạy offline; PDF scan cần model OCR.", "Needs the OCR badge ready. Drawings run offline; scans need the OCR models."),
              ],
              [
                T("**OCR văn bản** (lớp tìm kiếm)", "**OCR text layer** (searchable)"),
                T("Lần đầu", "First run"),
                T("Cần engine OCR; lần đầu trên máy mới thì tải model.", "Needs the OCR engine; the first run on a new machine downloads models."),
              ],
              [
                T("**Bóc tách** hợp đồng · **Dịch tài liệu**", "**Contract extraction** · **translation**"),
                T("Có", "Yes"),
                T("Cần model OCR **và** API key AI. Đây là hai tính năng duy nhất gửi nội dung ra ngoài.", "Needs OCR models **and** an AI key. These are the only two features that send content outside."),
              ],
            ],
          },
        },
        { h: T("Sự cố thường gặp", "Common problems") },
        {
          table: {
            head: [T("Hiện tượng", "Symptom"), T("Cách xử lý", "What to do")],
            rows: [
              [
                T("Badge kẹt ở \"OCR: …\", mãi không sẵn sàng", "The badge stays at \"OCR: …\" and never becomes ready"),
                T("Lần đầu đang tải model (cần mạng) — chờ. Sau vài phút vẫn lỗi thì kiểm tra mạng.", "It is downloading models on first use (needs the internet) — wait. If it still fails after a few minutes, check the connection."),
              ],
              [
                T("\"OCR: lỗi\"", "\"OCR: error\""),
                T("Thường do lần đầu không có mạng để tải model, hoặc thiếu RAM. Nối mạng rồi mở lại app.", "Usually no internet on the first run to fetch the models, or not enough RAM. Connect and restart the app."),
              ],
              [
                T("Bóc tách báo thiếu key", "Extraction says the key is missing"),
                T("Bấm **⚙ Cài đặt** → dán Gemini API key → **Lưu**.", "Open **⚙ Cài đặt** → paste the Gemini API key → **Lưu**."),
              ],
              [
                T("Sửa nội dung báo \"trang này là ảnh scan\"", "Text editing says the page is a scan"),
                T("Trang không có ký tự nào để sửa. Dùng **OCR văn bản** hoặc **Bóc tách**.", "There are no characters to edit. Use **OCR văn bản** or **Bóc tách**."),
              ],
              [
                T("App mở chậm lần đầu", "The app is slow to start the first time"),
                T("Bình thường — engine OCR tải ngầm ở lần dùng đầu. Lần sau nhanh hơn.", "Normal — the OCR engine loads in the background on first use. Later launches are faster."),
              ],
              [
                T("Máy yếu, OCR chậm", "OCR is slow on a modest machine"),
                T("Engine chạy trên CPU nên PDF nhiều trang sẽ lâu. Các thao tác PDF thường (xem / ghép / sửa chữ) vẫn nhanh.", "The engine runs on the CPU, so long PDFs take a while. Ordinary PDF work (viewing / merging / text editing) stays fast."),
              ],
            ],
          },
        },
        {
          note: T(
            "**Cập nhật:** **Cài đặt → Kiểm tra cập nhật**. **Giao diện** (Tối / Sáng) và **Ngôn ngữ** (Tiếng Việt / English) cũng ở đó — đổi ngôn ngữ thì cả thanh menu của hệ điều hành và trang hướng dẫn này đổi theo.",
            "**Updates:** **Cài đặt → Kiểm tra cập nhật**. The **theme** (dark / light) and **language** (Vietnamese / English) live there too — switching language changes the native menu bar and this guide along with it."
          ),
        },
      ],
    },
  ];

  // ---- bản Lite (BI-147) ----------------------------------------------------
  //
  // Bản Lite không có OCR và không có Bóc tách, nên hướng dẫn KHÔNG được hứa những thứ đó. Thay vì rải cờ vào
  // từng khối của SECTIONS (bản Full phải giữ NGUYÊN VĂN), mọi khác biệt của Lite nằm ở MỘT bảng luật dưới đây,
  // áp lên một bản sao lúc dựng. Mỗi luật nhắm vào MỘT chuỗi tiếng Việt đã đọc trong SECTIONS:
  //   at: "<tiền tố>" | eq: "<đúng nguyên chuỗi>"  — chọn cặp {vi,en} (test đòi đúng 1 cặp khớp)
  //   drop            — bỏ khối / mục / hàng chứa cặp đó
  //   set: {vi,en}    — thay cả cặp
  //   sub: [[viTừ, viThành], [enTừ, enThành]] — sửa một đoạn trong cặp
  // Đổi câu gốc ⇒ luật không còn khớp ⇒ help-content.test.js đỏ (không để Lite lặng lẽ hiện lại chữ OCR).
  const LITE_RULES = [
    // -- bắt đầu / hai badge
    { at: "Nabu PDF chạy **trên máy bạn**", set: T(
        "Nabu PDF **Lite** chạy **trên máy bạn** và **không có OCR** (bản đầy đủ mới có OCR và Bóc tách). Mọi việc xem, sửa, ghép/tách, chú thích, ký số đều không gửi file đi đâu. Chỉ **Dịch tài liệu** cần mạng, vì tính năng đó gọi AI Google Gemini.",
        "Nabu PDF **Lite** runs **on your own machine** and has **no OCR** (OCR and contract extraction are in the full edition). Viewing, editing, merging/splitting, annotating and signing never send your file anywhere. Only **Dịch tài liệu** (translation) needs the internet, because it calls Google Gemini."
      ) },
    { at: "**OCR** — engine xử lý", set: T(
        "**Engine** — bộ xử lý chạy trên máy. Sẵn sàng ngay khi mở app, không phải tải model. Đốm **đầy** = sẵn sàng.",
        "**Engine** — the local processing engine. It is ready as soon as the app opens, with no models to download. A **filled** dot means ready."
      ) },
    { at: "**API** — key AI cho Bóc tách / Dịch.", set: T(
        "**API** — key AI cho Dịch. Bấm vào badge để nhập key. Không có key thì mọi tính năng PDF vẫn dùng bình thường.",
        "**API** — the AI key for translation. Click the badge to enter one. Without a key, every PDF feature still works normally."
      ) },
    // -- xem
    { at: "`Ctrl+F` đưa con trỏ vào ô tìm.", sub: [
        [" PDF scan cần chạy **OCR văn bản** trước mới tìm được chữ.", " PDF scan (ảnh) không có chữ để tìm — bản Lite không có OCR."],
        [" Scanned PDFs need **OCR văn bản** run on them first before there is any text to find.", " Scanned PDFs (images) have no text to find — the Lite edition has no OCR."],
      ] },
    // -- chú thích
    { at: "**Tô sáng theo chữ**", sub: [
        [" (PDF xuất từ Word/CAD hoặc bản scan đã OCR)", " (PDF xuất từ Word/CAD)"],
        [" (a PDF exported from Word/CAD, or a scan that has been OCR'd)", " (a PDF exported from Word/CAD)"],
      ] },
    // -- sửa nội dung
    { at: "❌ **PDF scan**", sub: [
        ["App sẽ báo và bạn nên dùng **OCR văn bản** hoặc **Bóc tách** thay thế.", "App sẽ báo. Bản Lite không có OCR nên không đọc được chữ trong ảnh — cần bản đầy đủ."],
        ["The app says so; use **OCR văn bản** or **Bóc tách** instead.", "The app says so. The Lite edition has no OCR, so it cannot read text inside images — you need the full edition."],
      ] },
    { at: "**OCR ô này**", drop: true },
    { at: "**Ba giới hạn cần biết.**", sub: [
        ["bản scan phải chạy **OCR văn bản** trước", "bản scan (ảnh) không có chữ để thay (bản Lite không có OCR)"],
        ["run **OCR văn bản** on a scan first", "a scan (image) has no text to replace — the Lite edition has no OCR"],
      ] },
    // -- phần "OCR, Bóc tách & Dịch" → chỉ còn Dịch + key
    { eq: "OCR, Bóc tách & Dịch", set: T("Dịch tài liệu (AI)", "Translate document (AI)") },
    { eq: "OCR văn bản (tạo lớp tìm kiếm)", drop: true },
    { at: "**Công cụ ▾ → OCR văn bản**", drop: true },
    { eq: "Bóc tách hợp đồng (OCR + AI)", set: T("Nhập API key Gemini", "Enter the Gemini API key") },
    { at: "Nút **Bóc tách** đọc hợp đồng", drop: true },
    { at: "Trong bảng Bóc tách:", drop: true },
    { at: "Kết quả **xuất ra Excel / CSV / JSON**", drop: true },
    { at: "**Công cụ ▾ → Dịch tài liệu**", sub: [
        ["nếu là scan thì chạy **OCR văn bản** trước", "bản Lite không có OCR"],
        ["run **OCR văn bản** on those first", "the Lite edition has no OCR"],
      ] },
    { at: "Không nhập API key thì **mọi**", set: T(
        "Không nhập API key thì **mọi** tính năng PDF vẫn chạy bình thường. Chỉ **Dịch** mới cần.",
        "Without an API key, **every** PDF feature still works. Only **translation** needs one."
      ) },
    // -- so sánh
    { at: "**Công cụ ▾ → So sánh 2 file PDF**", sub: [
        [" PDF scan sẽ được OCR để so sánh (chậm hơn).", " Chỉ so sánh được PDF có chữ thật (bản Lite không có OCR cho bản scan)."],
        [" Scans are OCR'd first to be comparable (slower).", " Only PDFs with real text can be compared (the Lite edition has no OCR for scans)."],
      ] },
    { at: "**Tự động** — dùng text, tự OCR", set: T(
        "**Văn bản** — so sánh theo chữ có sẵn trong PDF (nhanh).",
        "**Text** — compares the text already in the PDFs (fast)."
      ) },
    // -- xuất Office
    { at: "**Xuất ra Office (Word / Excel / CSV)**", sub: [
        ["; nếu là scan thì chạy **OCR văn bản** trước.", ", không xuất được bản scan (ảnh) — bản Lite không có OCR."],
        ["; run **OCR văn bản** on a scan first.", ", so a scan (image) cannot be exported — the Lite edition has no OCR."],
      ] },
    // -- bảng "cần mạng?"
    { eq: "Hoàn toàn offline, không cần engine OCR.", set: T("Hoàn toàn offline.", "Fully offline.") },
    { eq: "Cần engine", set: T("Không", "No") },
    { at: "Cần badge OCR sẵn sàng.", set: T(
        "Chạy offline. Bản scan (ảnh) không so sánh được.",
        "Runs offline. Scanned images cannot be compared."
      ) },
    { at: "**OCR văn bản** (lớp tìm kiếm)", drop: true },
    { at: "**Bóc tách** hợp đồng · **Dịch tài liệu**", set: T("**Dịch tài liệu**", "**Translation**") },
    { at: "Cần model OCR **và** API key AI.", set: T(
        "Cần API key AI. Đây là tính năng duy nhất gửi nội dung ra ngoài.",
        "Needs an AI key. It is the only feature that sends content outside."
      ) },
    // -- sự cố thường gặp
    { at: "Badge kẹt ở", drop: true },
    { eq: "\"OCR: lỗi\"", drop: true },
    { eq: "Bóc tách báo thiếu key", set: T("Dịch báo thiếu key", "Translation says the key is missing") },
    { at: "Trang không có ký tự nào để sửa. Dùng **OCR văn bản**", set: T(
        "Trang không có ký tự nào để sửa. Bản Lite không có OCR — cần bản đầy đủ.",
        "There are no characters to edit. The Lite edition has no OCR — you need the full edition."
      ) },
    { eq: "App mở chậm lần đầu", drop: true },
    { eq: "Máy yếu, OCR chậm", drop: true },
  ];

  const DROP = { drop: true };

  function liteRuleFor(pair) {
    for (const r of LITE_RULES) {
      if (r.eq !== undefined ? pair.vi === r.eq : pair.vi.startsWith(r.at)) return r;
    }
    return null;
  }

  function litePair(pair) {
    const r = liteRuleFor(pair);
    if (!r) return pair;
    if (r.drop) return DROP;
    if (r.set) return { vi: r.set.vi, en: r.set.en };
    const [[vf, vt], [ef, et]] = r.sub;
    return { vi: pair.vi.replace(vf, vt), en: pair.en.replace(ef, et) };
  }

  // Bản sao đã áp luật Lite. Cặp bị `drop` kéo theo cả thứ chứa nó: một mục của danh sách thì bỏ mục, một ô của
  // bảng thì bỏ cả hàng, một khối {h|p|note} thì bỏ khối; danh sách / bảng hết mục thì bỏ luôn khối.
  function liteWalk(node, inRow) {
    if (node == null || typeof node === "string") return node;
    if (Array.isArray(node)) {
      const out = node.map((x) => liteWalk(x, false));
      if (inRow) return out.includes(DROP) ? DROP : out;
      return out.filter((x) => x !== DROP);
    }
    if (typeof node !== "object") return node;
    if (typeof node.vi === "string" && typeof node.en === "string") return litePair(node);
    const out = {};
    for (const k of Object.keys(node)) {
      const v = k === "rows" ? node.rows.map((row) => liteWalk(row, true)).filter((x) => x !== DROP) : liteWalk(node[k], false);
      if (v === DROP) return DROP;
      out[k] = v;
    }
    if (Array.isArray(out.ul) && out.ul.length === 0) return DROP;
    if (out.table && out.table.rows.length === 0) return DROP;
    return out;
  }

  // Full → trả về CHÍNH SECTIONS (không sao chép, không đổi một byte). Lite → bản đã lọc.
  function forEdition(sections, edition) {
    return edition === "lite" ? liteWalk(sections, false) : sections;
  }

  const edition = () =>
    typeof window !== "undefined" && window.desktop && window.desktop.edition === "lite" ? "lite" : "full";

  // ---- rendering ------------------------------------------------------------

  let built = false;

  // `typeof window` guard, not a bare `window.I18N`: this module is also loaded under
  // Node by the test grid, where `window` does not exist at all.
  const lang = () =>
    typeof window !== "undefined" && window.I18N && window.I18N.getLang() === "en" ? "en" : "vi";
  // Pick the current language out of a { vi, en } pair, falling back to Vietnamese —
  // the same "missing translation shows the source" rule i18n.js uses.
  const L = (v) => (v && typeof v === "object" ? v[lang()] || v.vi : v || "");

  // Escape FIRST, then apply the two inline markers. Doing it the other way round would
  // escape our own generated tags. The content is ours, but escaping is what keeps a
  // stray `<` in a future guide entry from silently becoming markup.
  function fmt(v) {
    const esc = L(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return esc.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  // Paragraph text may carry "\n" to break lines inside one block (used by the longer
  // callouts, where two related rules read better stacked than as separate boxes).
  function para(v, cls) {
    const p = document.createElement("p");
    if (cls) p.className = cls;
    p.innerHTML = fmt(v).replace(/\n/g, "<br />");
    return p;
  }

  function renderBlock(b) {
    if (b.h) {
      const h = document.createElement("h4");
      h.className = "help-h";
      h.innerHTML = fmt(b.h);
      return h;
    }
    if (b.p) return para(b.p);
    if (b.note) return para(b.note, "help-note");
    if (b.ul) {
      const ul = document.createElement("ul");
      ul.className = "help-ul";
      for (const item of b.ul) {
        const li = document.createElement("li");
        li.innerHTML = fmt(item).replace(/\n/g, "<br />");
        ul.appendChild(li);
      }
      return ul;
    }
    if (b.keys) {
      const tbl = document.createElement("table");
      tbl.className = "help-table help-keys";
      const body = document.createElement("tbody");
      for (const [k, meaning] of b.keys) {
        const tr = document.createElement("tr");
        const kd = document.createElement("td");
        const kbd = document.createElement("kbd");
        // Most key names are language-neutral plain strings; the few that carry a word
        // ("Ctrl + lăn chuột", "Space (giữ)") come through as a { vi, en } pair.
        kbd.textContent = typeof k === "string" ? k : L(k);
        kd.appendChild(kbd);
        const md = document.createElement("td");
        md.innerHTML = fmt(meaning);
        tr.append(kd, md);
        body.appendChild(tr);
      }
      tbl.appendChild(body);
      return tbl;
    }
    if (b.table) {
      const tbl = document.createElement("table");
      tbl.className = "help-table";
      const thead = document.createElement("thead");
      const hr = document.createElement("tr");
      for (const h of b.table.head) {
        const th = document.createElement("th");
        th.innerHTML = fmt(h);
        hr.appendChild(th);
      }
      thead.appendChild(hr);
      const body = document.createElement("tbody");
      for (const row of b.table.rows) {
        const tr = document.createElement("tr");
        for (const cell of row) {
          const td = document.createElement("td");
          td.innerHTML = fmt(cell);
          tr.appendChild(td);
        }
        body.appendChild(tr);
      }
      tbl.append(thead, body);
      return tbl;
    }
    return document.createTextNode("");
  }

  function render() {
    const toc = byId("help-toc");
    const doc = byId("help-doc");
    if (!toc || !doc) return;
    toc.textContent = "";
    doc.textContent = "";

    byId("help-title").textContent = L(UI.title);
    byId("help-close").textContent = L(UI.close);
    const search = byId("help-search");
    if (search) search.placeholder = L(UI.search);

    forEdition(SECTIONS, edition()).forEach((sec, i) => {
      const link = document.createElement("button");
      link.type = "button";
      link.className = "help-toc-item" + (i === 0 ? " active" : "");
      link.dataset.target = sec.id;
      link.textContent = `${i + 1}. ${L(sec.title)}`;
      toc.appendChild(link);

      const wrap = document.createElement("section");
      wrap.className = "help-sec";
      wrap.id = "help-sec-" + sec.id;
      wrap.dataset.sec = sec.id; // paired with the TOC item's data-target by applyFilter
      const h = document.createElement("h3");
      h.textContent = `${i + 1}. ${L(sec.title)}`;
      wrap.appendChild(h);
      for (const b of sec.blocks) wrap.appendChild(renderBlock(b));
      doc.appendChild(wrap);
    });

    const none = document.createElement("p");
    none.className = "help-empty";
    none.id = "help-empty";
    none.hidden = true;
    none.textContent = L(UI.empty);
    doc.appendChild(none);
  }

  // ---- search ---------------------------------------------------------------

  // Combining marks left behind by NFD. Built from a string so the source stays ASCII —
  // a literal class of bare combining characters is unreadable and does not survive
  // copy/paste between editors intact.
  const COMBINING = new RegExp("[\\u0300-\\u036f]", "g");

  // Fold diacritics so a Vietnamese typist who skips them still matches: "mui ten"
  // finds "mũi tên". NFD splits the accents off; `đ` has no decomposition, so it needs
  // its own pass.
  function fold(s) {
    return String(s).toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(COMBINING, "");
  }

  function applyFilter(qRaw) {
    const q = fold(qRaw.trim());
    const secs = [...document.querySelectorAll("#help-doc .help-sec")];
    let shown = 0;
    for (const sec of secs) {
      // Folded text is cached on the node at render time: without it every keystroke
      // would re-fold the whole guide (tens of KB) once per section.
      if (sec.dataset.fold == null) sec.dataset.fold = fold(sec.textContent);
      const hit = !q || sec.dataset.fold.includes(q);
      sec.hidden = !hit;
      if (hit) shown++;
      const link = document.querySelector(`#help-toc [data-target="${sec.dataset.sec}"]`);
      if (link) link.hidden = !hit;
    }
    const none = byId("help-empty");
    if (none) none.hidden = shown > 0;
  }

  // ---- open / close ---------------------------------------------------------

  function open() {
    const modal = byId("help-modal");
    if (!modal) return;
    if (!built) {
      render();
      built = true;
    }
    modal.hidden = false;
    const search = byId("help-search");
    if (search) {
      search.value = "";
      applyFilter("");
    }
    const doc = byId("help-doc");
    if (doc) doc.scrollTop = 0;
    // Focus the scroller, not the search box: PageUp/PageDown and the arrow keys should
    // read the guide straight away, and a caret sitting in a search field is also what
    // keeps app.js's isTyping() true for keys the user may still want (Esc closes here).
    if (doc) doc.focus();
  }

  function close() {
    const modal = byId("help-modal");
    if (modal) modal.hidden = true;
  }

  // ---- wiring ---------------------------------------------------------------

  function wire() {
    const closeBtn = byId("help-close");
    if (closeBtn) closeBtn.onclick = close;
    const btn = byId("btn-help");
    if (btn) btn.onclick = open;

    const search = byId("help-search");
    if (search) {
      search.addEventListener("input", () => applyFilter(search.value));
      // Esc inside the box clears the filter first, and only closes on a second press —
      // otherwise a typo means starting the whole lookup over.
      search.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        if (search.value) {
          search.value = "";
          applyFilter("");
        } else {
          close();
        }
      });
    }

    const toc = byId("help-toc");
    if (toc) {
      toc.addEventListener("click", (e) => {
        const item = e.target.closest(".help-toc-item");
        if (!item) return;
        toc.querySelectorAll(".help-toc-item").forEach((x) => x.classList.toggle("active", x === item));
        const sec = byId("help-sec-" + item.dataset.target);
        if (sec) sec.scrollIntoView({ block: "start" });
      });
    }

    // Backdrop click closes; a click inside the card must not.
    const modal = byId("help-modal");
    if (modal) {
      modal.addEventListener("mousedown", (e) => {
        if (e.target === modal) close();
      });
    }

    // Esc anywhere while the guide is up. Only acts when THIS modal is the visible one,
    // so it can never steal Esc from a dialog opened on top of it.
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      const m = byId("help-modal");
      if (!m || m.hidden) return;
      e.preventDefault();
      close();
    });

    // Language switch: rebuild in place, but only if the guide was ever opened.
    window.addEventListener("i18n:changed", () => {
      if (!built) return;
      const q = byId("help-search") ? byId("help-search").value : "";
      render();
      applyFilter(q);
    });
  }

  // In the renderer: bootstrap and publish window.Help. Under Node (`npm run test:help`)
  // there is no DOM, so skip the wiring and hand the content table to CommonJS instead —
  // the same dual shape page-range.js / annot-geom.js use, and what lets the test grid
  // assert VI/EN parity on every string without an Electron probe.
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", wire);
    } else {
      wire();
    }
  }
  if (typeof window !== "undefined") window.Help = { open, close };
  if (typeof module !== "undefined" && module.exports) module.exports = { SECTIONS, UI, fold, fmt, T, LITE_RULES, forEdition };
})();
