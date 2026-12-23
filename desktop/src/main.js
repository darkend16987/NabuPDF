"use strict";

const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { execFile } = require("child_process");
// ClipboardItem exists only from Electron 44 on; on 33 it destructures to
// undefined, which is exactly right — the clipboard handlers below branch on
// `typeof clipboard.writeImage` and never reach it. See "TWO CLIPBOARD APIs".
const { app, BrowserWindow, Menu, ipcMain, dialog, shell, session, clipboard, nativeImage, screen, ClipboardItem, safeStorage } = require("electron");
const { startSidecar, stopSidecar, planSidecarRestart } = require("./sidecar");
const Session = require("./session");
const Prefs = require("./prefs");
const Signatures = require("./signatures");
const { initAutoUpdate } = require("./updater");
const { initLicense } = require("./license");
const { initSigning } = require("./signing");
const Tabs = require("./tabs");
const { asWritable } = require("./ipc-bytes");
const SafeFs = require("./safe-fs");
const SignedScan = require("./signed-scan");
const SignedSave = require("./signed-save"); // BI-130: lưu nối thêm cho file đã ký
const AtomicWrite = require("./atomic-write"); // BI-136: ghi tạm + fsync + đổi tên, không bao giờ cắt cụt file đích
const ShellCombine = require("./shell-combine");
const { resolveEdition } = require("./edition"); // BI-147: "full" | "lite" (lite = không OCR)

// Đọc MỘT lần lúc nạp: package.json của app (trong asar khi đã đóng gói) mang `nabuEdition` do
// electron-builder-lite.yml chèn vào. Menu, IPC "app:edition" và renderer đều lấy từ hằng này, không tự suy ra.
const EDITION = resolveEdition(require("../package.json"), process.env, app.isPackaged);
const IS_LITE = EDITION === "lite";

// BI-141: móc kiểm thử cho bộ khung e2e (desktop/e2e) — trả lời hộp thoại native từ một file kịch bản. CHỈ nạp khi có
// biến môi trường NABU_TEST_HOOKS; không có thì dòng này không làm gì. Vá đúng đối tượng `dialog` dùng chung, nên phủ
// cả `updater.js`. Đọc src/test-hooks.js (luật an toàn) trước khi đụng vào.
if (process.env.NABU_TEST_HOOKS) require("./test-hooks").install({ dialog });

// Each document opens as a TAB inside a TabbedWindow (BaseWindow + one
// WebContentsView per doc — see src/tabs.js). Every tab is a full, independent
// renderer with its own single-doc state, but all tabs across all windows share
// the ONE Python sidecar (same port + token) so OCR models load once.
let sidecar = null;
// Set once an app-wide quit is under way, so the per-tab unsaved-changes guard
// stands down (see TabbedWindow._onClose).
let appQuitting = false;

// A BaseWindow to parent app-level dialogs (updater / message boxes) on: the
// focused TabbedWindow, else any. May be null before the first window exists.
function primaryWindow() {
  const tw = Tabs.focusedTabbedWindow();
  return tw ? tw.base : null;
}

// The BaseWindow that owns the webContents that sent an IPC message — the
// correct parent for its native dialogs. Resolves both document views and the
// tab strip; falls back to the primary window.
function senderWindow(e) {
  const wc = e && e.sender;
  if (wc) {
    const found = Tabs.findDoc(wc);
    if (found && !found.tw.base.isDestroyed()) return found.tw.base;
    const tw = Tabs.findByStrip(wc);
    if (tw && !tw.base.isDestroyed()) return tw.base;
  }
  return primaryWindow();
}

// Per-launch shared secret. Passed to the sidecar (env) and to the renderer (in
// the status payload below) so only our renderer can call the loopback OCR server.
const SIDECAR_TOKEN = crypto.randomBytes(24).toString("hex");

// Sidecar lifecycle state, surfaced to the renderer so OCR features can show a
// "starting / ready / error" badge without blocking the PDF UI (DESIGN D5).
// `token` lets the renderer authenticate its sidecar requests.
let sidecarState = { state: "starting", port: null, error: null, token: SIDECAR_TOKEN };

const RENDERER = path.join(__dirname, "..", "renderer");

function setSidecarState(next) {
  sidecarState = { ...sidecarState, ...next };
  for (const wc of Tabs.allDocContents()) {
    wc.send("sidecar:status", sidecarState);
  }
}

// Defence-in-depth navigation lock for a document view: it only ever shows the
// one local page. Block any attempt to navigate away or open new windows (in
// case the renderer is ever compromised, e.g. via a crafted PDF). External
// http(s) links go through the explicit shell:open-external IPC instead.
function hardenNav(webContents) {
  webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  webContents.on("will-navigate", (e, url) => {
    if (url !== webContents.getURL()) e.preventDefault();
  });
}

// Open a PDF path in the app: as a new TAB in the focused window, or in a fresh
// window — whichever the "Mở file mới trong" setting says (default: tab, the
// behaviour that predates the setting). Used by "Open with" / drag-onto-icon and
// the second-instance handler (double-clicking more PDFs).
//
// This route is exactly why that preference has to live in main (src/prefs.js):
// a file arriving from Explorer may find no window open at all, so there is no
// renderer to ask.
function openPathInApp(filePath) {
  const tw = Tabs.focusedTabbedWindow();
  if (tw && Prefs.getOpenIn() === "tab") {
    tw.createTab({ openPath: filePath });
    tw.focus();
  } else {
    Tabs.createTabbedWindow(filePath);
  }
}

// Right-click context menu. Rebuilt on every click from the hit-test params so it
// only offers what applies where the user clicked: the full edit set inside a text
// field, copy/select for a plain text selection, and copy/open for a link. Uses
// native roles (they act on this window's webContents) so it needs no renderer
// code and works under the sandbox. Labels follow the in-app language (menuLang);
// undo/redo appear only inside editable fields, so the native roles here never
// clash with the renderer's own PDF undo stack.
function attachContextMenu(webContents) {
  webContents.on("context-menu", (_e, params) => {
    const L = MENU_STR[menuLang] || MENU_STR.vi;
    const f = params.editFlags || {};
    const hasSelection = !!(params.selectionText && params.selectionText.trim());
    const items = [];

    if (params.isEditable) {
      items.push(
        { role: "undo", label: L.undo, enabled: !!f.canUndo },
        { role: "redo", label: L.redo, enabled: !!f.canRedo },
        { type: "separator" },
        { role: "cut", label: L.cut, enabled: !!f.canCut },
        { role: "copy", label: L.copy, enabled: !!f.canCopy },
        { role: "paste", label: L.paste, enabled: !!f.canPaste },
        { type: "separator" },
        { role: "selectAll", label: L.selectAll, enabled: f.canSelectAll !== false }
      );
    } else if (hasSelection) {
      // Plain text selection (e.g. in a dialog): copy it / select all. When there
      // is NO selection and no editable target — e.g. a right-click on a PDF page
      // canvas — we intentionally pop nothing here so the renderer's own page menu
      // ("Sao chép ảnh" / "Sao chép vùng") owns that gesture (see capture.js).
      items.push(
        { role: "copy", label: L.copy, enabled: !!f.canCopy },
        { role: "selectAll", label: L.selectAll, enabled: f.canSelectAll !== false }
      );
    }

    // Link under the cursor → copy its URL / open it in the default browser.
    if (params.linkURL && /^https?:\/\//i.test(params.linkURL)) {
      const url = params.linkURL;
      items.push(
        { type: "separator" },
        { label: L.copyLink, click: () => clipboard.writeText(url) },
        { label: L.openLink, click: () => shell.openExternal(url) }
      );
    }

    if (items.length) Menu.buildFromTemplate(items).popup();
  });
}

// Everything below that reads a document off disk FOR a renderer is async, and ordered
// per target (M1, docs/REVIEW-2026-10-01). The main process is the one event loop every
// window shares: readFileSync parked all of them for as long as the disk took (161 ms for
// a warm 256 MB file; seconds on a NAS or a spun-down HDD; a share on a dropped VPN
// stalls tens of seconds). Callers still fire and forget. `sendQueue` keeps two sends to
// the same renderer in the order they were asked for - synchronous code gave that for
// free, but with async reads a small file could otherwise overtake a big one.
// (The IPC send itself - structured clone of the bytes - still runs here, 111 ms for
// 256 MB; that part cannot leave the main process.)
const sendQueue = SafeFs.createOrdered();
// second-instance launches are probed asynchronously; this keeps them in arrival order.
const argvQueue = SafeFs.createOrdered();
const argvKey = {};

// The newest file asked for, per renderer, and how to stop waiting for an older one: a file
// on a disk that does not answer must not hold up the next file the user picks (BI-150).
const openRequests = new WeakMap(); // webContents -> { id, stopWaiting }

// Read a PDF off disk and push it to a window's renderer to open. Guards the
// path so only real .pdf files are read (defence against a bogus argv entry).
//
// The user asked for this file, so the tab must never sit there silently empty: a slow
// disk is waited for (and said so), a locked file is retried, and a file that cannot be
// read says why (BI-150). It used to give up after 3 s without a word.
function sendFileToView(webContents, filePath) {
  if (!webContents) return Promise.resolve();
  const previous = openRequests.get(webContents);
  const request = { id: (previous ? previous.id : 0) + 1, stopWaiting: null };
  openRequests.set(webContents, request);
  if (previous && previous.stopWaiting) previous.stopWaiting();
  return sendQueue.run(webContents, async () => {
    try {
      if (webContents.isDestroyed()) return;
      if (!filePath || !/\.pdf$/i.test(filePath)) return;
      const doc = { path: filePath, name: path.basename(filePath) };
      const ctl = new AbortController();
      const res = await SafeFs.readDocument(filePath, {
        signal: ctl.signal,
        onSlow: () => {
          if (webContents.isDestroyed() || openRequests.get(webContents) !== request) {
            ctl.abort();
            return;
          }
          request.stopWaiting = () => ctl.abort();
          webContents.send("file:open-status", { ...doc, state: "waiting" });
        },
      });
      request.stopWaiting = null;
      if (webContents.isDestroyed() || res.cancelled) return; // the tab was closed while the disk was busy
      if (res.data) webContents.send("file:open", { ...doc, data: res.data, waited: res.waited });
      else webContents.send("file:open-status", { ...doc, state: "failed", reason: res.reason });
    } catch (_) {
      /* renderer gone mid-send */
    }
  });
}

// Hand a file to a READ-ONLY split-view pane (renderer/view.html). Same shape and
// the same binary path as sendFileToView (BI-49), with three differences that are
// the whole point of a pane:
//   · it reads the file FROM DISK every time, so a pane always shows the last SAVE
//     and never a half-edited buffer from the renderer next door;
//   · it carries `savedAt` so the pane can say which save you are looking at;
//   · an unreadable/missing file clears the pane WITH A REASON instead of leaving
//     the previous document on screen pretending to be current.
// `channel` is "view:open" normally, "view:reload" when the main pane just saved.
function sendFileToPane(webContents, filePath, channel = "view:open") {
  if (!webContents) return Promise.resolve();
  return sendQueue.run(webContents, async () => {
    try {
      if (webContents.isDestroyed()) return;
      if (!filePath || !/\.pdf$/i.test(filePath)) return;
      const { stats: stat, timedOut } = await SafeFs.probe(filePath);
      if (webContents.isDestroyed()) return;
      if (!stat || !stat.isFile()) {
        webContents.send("view:clear", {
          reason: timedOut ? "Không truy cập được file này (ổ đĩa không phản hồi)." : "Không còn thấy file này trên đĩa.",
        });
        return;
      }
      const data = await fs.promises.readFile(filePath);
      if (webContents.isDestroyed()) return;
      webContents.send(channel, {
        path: filePath,
        name: path.basename(filePath),
        savedAt: stat.mtimeMs,
        data,
      });
    } catch (_) {
      try {
        if (!webContents.isDestroyed()) webContents.send("view:clear", { reason: "Không đọc được file này." });
      } catch (_) {
        /* renderer gone */
      }
    }
  });
}

// Read a batch of PDFs off disk and hand them to a renderer to PRE-FILL the
// "Gộp nhiều PDF" dialog. Same shape as sendFileToView (one message, bytes over
// the binary structured-clone path, never base64-in-JSON — BI-49), but it opens
// a dialog instead of a document: nothing is merged until the user confirms.
//
// Unreadable entries are skipped rather than aborting the batch — one locked file
// out of eight must not cost the other seven. The renderer reports what it could
// not parse (password-protected files) the same way the manual picker does.
function sendCombineToView(webContents, filePaths, dropped) {
  if (!webContents) return Promise.resolve();
  return sendQueue.run(webContents, async () => {
    try {
      if (webContents.isDestroyed()) return;
      const candidates = (Array.isArray(filePaths) ? filePaths : []).filter((p) => ShellCombine.isPdfPath(p));
      // Probe all together (N unreachable files cost one timeout, not N), read one by one
      // (the bytes of a whole batch should not all be in flight at once).
      const isFile = await Promise.all(candidates.map((p) => SafeFs.isFile(p)));
      const files = [];
      for (let i = 0; i < candidates.length; i++) {
        if (!isFile[i]) continue;
        const p = candidates[i];
        try {
          files.push({ path: p, name: path.basename(p), data: await fs.promises.readFile(p) });
        } catch (_) {
          /* skip this one, keep the batch */
        }
      }
      if (!files.length || webContents.isDestroyed()) return;
      webContents.send("combine:prefill", { files, dropped: dropped | 0 });
    } catch (_) {
      /* ignore — the tab is still a usable empty tab */
    }
  });
}

// True once Tabs.configure() + Prefs.configure() have run, i.e. once it is safe to
// open a window. The bucket waits on this instead of crashing when the tail of a
// cold-start selection arrives mid-boot.
let combineReady = false;

// Explorer's "Gộp bằng Nabu PDF" drips ONE path per process (see
// src/shell-combine.js for why, and for the accumulation policy itself — it lives
// there so it can be tested without a running Electron).
//
// One bucket, not one per selection: a user cannot right-click two different
// selections inside the same second, and pretending otherwise would need an
// identity the shell never gives us.
const combineBucket = ShellCombine.createCombineBucket({
  isReady: () => combineReady,
  resolvePath: (p) => path.resolve(p),
  exists: (p) => {
    try {
      return fs.existsSync(p) && fs.statSync(p).isFile();
    } catch (_) {
      return false;
    }
  },
  onBatch: (list, dropped) => openCombineBatch(list, dropped),
});

// Open the pre-filled combine dialog in a tab of its OWN.
//
// Never the current tab: runCombine() finishes by loading the merged result into
// the tab it ran in, so reusing a tab that already holds a document would put the
// user in front of a "discard your unsaved changes?" question they did not ask
// for. A fresh tab also means the document they were reading is still there when
// they are done (BI-8's spirit: arriving work never displaces open work).
//
// Honours "Mở file mới trong" for tab-vs-window like every other arriving-file
// path does (BI-35) — this is a fourth such path and skipping it is exactly how
// that invariant gets broken.
function openCombineBatch(paths, dropped) {
  const tw = Tabs.focusedTabbedWindow();
  if (tw && Prefs.getOpenIn() === "tab") {
    tw.createTab({ combinePaths: paths, combineDropped: dropped });
    tw.focus();
  } else {
    Tabs.createTabbedWindow(null, { combinePaths: paths, combineDropped: dropped });
  }
}

// Pull the first existing *.pdf path out of a process argv list. Windows passes
// the file to "Open with" as a bare argument. Skips flags and the app path.
//
// ASYNC (M3): this used to be existsSync + statSync, i.e. a synchronous round trip to
// whatever volume the path is on, on the launch path and on every second-instance. On a
// UNC share or a mapped drive that is gone that is tens of seconds with every window
// frozen. SafeFs.probe stops waiting after 3 s.
//
// A probe that TIMES OUT still returns the path: the user asked for this file, and the
// open flow (sendFileToView) keeps waiting for it and says so in the tab (BI-150). Dropping it here would make "double-click a file on a slow share" do nothing
// at all - and, worse, fall through to restoring last session's tabs.
//
// NOTE: this also matches the path in a `--nabu-combine "x.pdf"` argv, because the
// flag is skipped as a switch and the path is not. Callers MUST therefore ask
// ShellCombine.combinePathFromArgv() FIRST — otherwise a combine invocation just
// opens the file (see second-instance and the launch path below).
async function pdfPathFromArgv(argv) {
  if (!Array.isArray(argv)) return null;
  for (const a of argv.slice(1)) {
    if (typeof a !== "string" || a.startsWith("-")) continue;
    if (!/\.pdf$/i.test(a)) continue;
    const { stats, timedOut } = await SafeFs.probe(a);
    if (timedOut || (stats && stats.isFile())) return path.resolve(a);
  }
  return null;
}

// Native application menu. File/Save accelerators are registered by Electron;
// editing/zoom/page shortcuts are flagged registerAccelerator:false so the
// renderer's keydown handler owns them (it can check focus to avoid hijacking
// keys while the user types in a field). All custom items relay a command to the
// renderer over the "menu:cmd" channel.
// Native-menu label tables. Keyed by the current UI language; the renderer tells
// us its language over "menu:set-lang" (persisted in its localStorage) so the
// native menu matches the in-app language toggle.
const MENU_STR = {
  vi: {
    file: "Tập tin",
    newTab: "Tab mới",
    newWindow: "Cửa sổ mới",
    closeTab: "Đóng tab",
    tearOut: "Tách ra cửa sổ riêng",
    moveToWindow: "Chuyển tới cửa sổ",
    open: "Mở…",
    print: "In…",
    save: "Lưu",
    saveAs: "Lưu thành…",
    close: "Đóng cửa sổ",
    quit: "Thoát",
    edit: "Chỉnh sửa",
    undo: "Hoàn tác",
    redo: "Làm lại",
    cut: "Cắt",
    copy: "Sao chép",
    paste: "Dán",
    selectAll: "Chọn tất cả",
    copyLink: "Sao chép liên kết",
    openLink: "Mở liên kết trong trình duyệt",
    page: "Trang",
    rotateL: "Xoay trái 90°",
    rotateR: "Xoay phải 90°",
    deletePage: "Xoá trang đang chọn",
    merge: "Ghép PDF…",
    insert: "Chèn trang…",
    replace: "Thay trang đang chọn bằng PDF khác…",
    extract: "Tách trang đang chọn…",
    blank: "Thêm trang trắng…",
    splitFiles: "Tách thành nhiều file…",
    deleteRange: "Xoá nhiều trang theo khoảng…",
    nup: "Ghép nhiều trang vào một tờ…",
    pageNumbers: "Đánh số trang…",
    combine: "Gộp nhiều file PDF…",
    selectAllPages: "Chọn tất cả trang",
    find: "Tìm…",
    findReplace: "Tìm & Thay thế…",
    batchVariants: "Tạo bản theo mẫu…",
    annotate: "Chú thích & đánh dấu",
    editText: "Sửa nội dung",
    tools: "Công cụ",
    extractAI: "Bóc tách (AI)…",
    searchable: "OCR văn bản (tạo lớp tìm kiếm)…",
    translate: "Dịch tài liệu (AI)…",
    compress: "Nén (giảm dung lượng)…",
    compare: "So sánh 2 file PDF…",
    takeoff: "Đếm cấu kiện trên bản vẽ…",
    copyImage: "Copy ảnh trong trang",
    sign: "Ký số…",
    encrypt: "Khoá file (đặt mật khẩu)…",
    exportMenu: "Xuất",
    office: "Xuất ra Office (Word / Excel / CSV)…",
    extractImages: "Xuất ảnh trong PDF…",
    pdfToImages: "Trang PDF → ảnh…",
    imagesToPdf: "Ảnh → PDF…",
    view: "Hiển thị",
    zoomIn: "Phóng to",
    zoomOut: "Thu nhỏ",
    zoomReset: "Cỡ gốc (100%)",
    fitWidth: "Vừa bề ngang",
    fitHeight: "Vừa chiều dọc",
    fitPage: "Vừa cả trang",
    sidebar: "Cột trang",
    comments: "Danh sách chú thích",
    fullscreen: "Toàn màn hình (trọn trang)",
    splitToggle: "Chia đôi màn hình (khung xem chỉ đọc)",
    splitAdd: "Thêm khung xem",
    splitClose: "Đóng khung xem",
    help: "Trợ giúp",
    guide: "Hướng dẫn sử dụng",
    settings: "Cài đặt…",
    updates: "Kiểm tra cập nhật…",
    about: "Bản quyền & giới thiệu…",
  },
  en: {
    file: "File",
    newTab: "New Tab",
    newWindow: "New Window",
    closeTab: "Close Tab",
    tearOut: "Move Tab to New Window",
    moveToWindow: "Move Tab to Window",
    open: "Open…",
    print: "Print…",
    save: "Save",
    saveAs: "Save As…",
    close: "Close Window",
    quit: "Quit",
    edit: "Edit",
    undo: "Undo",
    redo: "Redo",
    cut: "Cut",
    copy: "Copy",
    paste: "Paste",
    selectAll: "Select All",
    copyLink: "Copy Link",
    openLink: "Open Link in Browser",
    page: "Page",
    rotateL: "Rotate Left 90°",
    rotateR: "Rotate Right 90°",
    deletePage: "Delete Selected Pages",
    merge: "Merge PDF…",
    insert: "Insert Pages…",
    replace: "Replace Selected Pages with Another PDF…",
    extract: "Extract Selected Pages…",
    blank: "Add Blank Page…",
    splitFiles: "Split into Several Files…",
    deleteRange: "Delete a Range of Pages…",
    nup: "Combine Several Pages onto One Sheet…",
    pageNumbers: "Add Page Numbers…",
    combine: "Combine Several PDFs…",
    selectAllPages: "Select All Pages",
    find: "Find…",
    findReplace: "Find & Replace…",
    batchVariants: "Create Copies from Template…",
    annotate: "Annotate & Mark Up",
    editText: "Edit Content",
    tools: "Tools",
    extractAI: "Extract Fields (AI)…",
    searchable: "OCR Text (make searchable)…",
    translate: "Translate Document (AI)…",
    compress: "Compress (reduce size)…",
    compare: "Compare 2 PDF Files…",
    takeoff: "Count Drawing Elements…",
    copyImage: "Copy Image from Page",
    sign: "Digital Signature…",
    encrypt: "Lock File (set password)…",
    exportMenu: "Export",
    office: "Export to Office (Word / Excel / CSV)…",
    extractImages: "Export Images in PDF…",
    pdfToImages: "PDF Pages → Images…",
    imagesToPdf: "Images → PDF…",
    view: "View",
    zoomIn: "Zoom In",
    zoomOut: "Zoom Out",
    zoomReset: "Actual Size (100%)",
    fitWidth: "Fit Width",
    fitHeight: "Fit Height",
    fitPage: "Fit Page",
    sidebar: "Page Panel",
    comments: "Annotation List",
    fullscreen: "Full Screen (fit page)",
    splitToggle: "Split View (read-only pane)",
    splitAdd: "Add View Pane",
    splitClose: "Close View Pane",
    help: "Help",
    guide: "User Guide",
    settings: "Settings…",
    updates: "Check for Updates…",
    about: "License & About…",
  },
};

let menuLang = "vi";

// ---- split view commands (menu) -------------------------------------------
//
// A new pane starts on the document the user is already looking at: with one file
// open, "split the screen" means "show me another part of THIS", which is the case
// the feature was asked for. A tab that has never been saved has no path to give a
// pane, and a pane deliberately reads from disk (see sendFileToPane) — so it opens
// empty and says why, rather than silently showing nothing.
function paneSourceFor(tw) {
  const t = tw && tw._active();
  return t && t.path ? t.path : null;
}

function addViewPane(tw) {
  if (!tw) return;
  const pane = tw.addViewPane({ openPath: paneSourceFor(tw) });
  if (!pane) return; // already at MAX_VIEW_PANES
  if (!paneSourceFor(tw)) {
    try {
      pane.view.webContents.once("did-finish-load", () =>
        pane.view.webContents.send("view:clear", {
          reason: "Hãy lưu tài liệu trước, rồi chọn nó cho khung xem.",
        })
      );
    } catch (_) {
      /* pane already gone */
    }
  }
}

function closeLastViewPane(tw) {
  if (!tw || !tw.viewPanes.length) return;
  tw.closeViewPane(tw.viewPanes.length - 1);
}

// Ctrl+\ is a toggle, not an "add": the second press must undo the first, whatever
// state the user reached by other means.
function toggleSplit(tw) {
  if (!tw) return;
  if (tw.viewPanes.length) {
    while (tw.viewPanes.length) tw.closeViewPane(tw.viewPanes.length - 1);
  } else {
    addViewPane(tw);
  }
}

function buildMenu(lang) {
  const L = MENU_STR[lang] || MENU_STR.vi;
  const send = (cmd) => () => {
    // Menu commands target the active tab of the window the user is using.
    const wc = Tabs.activeContents();
    if (wc) wc.send("menu:cmd", cmd);
  };
  const isDev = !app.isPackaged;
  const template = [
    {
      label: L.file,
      submenu: [
        {
          label: L.newTab,
          accelerator: "CmdOrCtrl+T",
          click: () => {
            const tw = Tabs.focusedTabbedWindow();
            if (tw) tw.createTab();
            else Tabs.createTabbedWindow();
          },
        },
        { label: L.newWindow, accelerator: "CmdOrCtrl+N", click: () => Tabs.createTabbedWindow() },
        { label: L.open, accelerator: "CmdOrCtrl+O", click: send("open") },
        { label: L.combine, click: send("combine") },
        { type: "separator" },
        { label: L.print, accelerator: "CmdOrCtrl+P", registerAccelerator: false, click: send("print") },
        { type: "separator" },
        { label: L.save, accelerator: "CmdOrCtrl+S", click: send("save") },
        { label: L.saveAs, accelerator: "CmdOrCtrl+Shift+S", click: send("saveAs") },
        { type: "separator" },
        // Ctrl+W must close the TAB, not the window — that is what every tabbed app
        // does, and role:"close" would silently bind Ctrl+W to the whole window
        // (taking every other tab down with it). Window close moves to Ctrl+Shift+W.
        {
          label: L.closeTab,
          accelerator: "CmdOrCtrl+W",
          click: () => {
            const tw = Tabs.focusedTabbedWindow();
            if (tw && tw.activeId != null) tw.closeTab(tw.activeId);
          },
        },
        {
          label: L.close,
          accelerator: "CmdOrCtrl+Shift+W",
          click: () => {
            const tw = Tabs.focusedTabbedWindow();
            if (tw && !tw.base.isDestroyed()) tw.base.close();
          },
        },
        { role: "quit", label: L.quit },
      ],
    },
    {
      label: L.edit,
      submenu: [
        { label: L.undo, accelerator: "CmdOrCtrl+Z", registerAccelerator: false, click: send("undo") },
        { label: L.redo, accelerator: "CmdOrCtrl+Y", registerAccelerator: false, click: send("redo") },
        { type: "separator" },
        { role: "cut", label: L.cut },
        { role: "copy", label: L.copy },
        { role: "paste", label: L.paste },
        // role:"selectAll" (Ctrl+A) selects TEXT, as in any editor; selecting every PAGE
        // is its own item below — the two used to share one label (REVIEW-2026-10-12 M6).
        { role: "selectAll", label: L.selectAll },
        { label: L.selectAllPages, click: send("selectAllPages") },
        { type: "separator" },
        // Ctrl+F / Ctrl+H are owned by the renderer (app.js keydown / find-replace.js),
        // so registerAccelerator:false — shown here, never fired twice. Same as Ctrl+P.
        { label: L.find, accelerator: "CmdOrCtrl+F", registerAccelerator: false, click: send("find") },
        { label: L.findReplace, accelerator: "CmdOrCtrl+H", registerAccelerator: false, click: send("findReplace") },
        { label: L.batchVariants, click: send("batchVariants") },
        { type: "separator" },
        { label: L.annotate, click: send("annotate") },
        { label: L.editText, click: send("editText") },
      ],
    },
    // Trang / Công cụ / Xuất mirror the toolbar's "Trang ▾", "Công cụ ▾", "Xuất ▾" one
    // for one, in the same order — one map for the user to learn, not two (BI-105).
    {
      label: L.page,
      submenu: [
        { label: L.merge, click: send("merge") },
        { label: L.insert, click: send("insert") },
        { label: L.replace, click: send("replace") },
        { label: L.blank, click: send("blank") },
        { type: "separator" },
        { label: L.extract, click: send("extract") },
        { label: L.splitFiles, click: send("splitFiles") },
        { type: "separator" },
        { label: L.rotateL, click: send("rotateL") },
        { label: L.rotateR, click: send("rotateR") },
        { label: L.deletePage, accelerator: "Delete", registerAccelerator: false, click: send("delete") },
        { label: L.deleteRange, click: send("deleteRange") },
        { label: L.nup, click: send("nup") },
        { label: L.pageNumbers, click: send("pageNumbers") },
      ],
    },
    {
      label: L.tools,
      submenu: [
        // BI-147: bản Lite không có OCR ⇒ không có hai mục này trong menu (không chỉ ẩn nút: menu gọi lệnh
        // thẳng, không đi qua nút nào — cùng lý do BI-26).
        ...(IS_LITE ? [] : [
          { label: L.extractAI, click: send("extractAI") },
          { label: L.searchable, click: send("searchable") },
        ]),
        { label: L.translate, click: send("translate") },
        { type: "separator" },
        { label: L.compress, click: send("compress") },
        { label: L.compare, click: send("compare") },
        { label: L.takeoff, click: send("takeoff") },
        { label: L.copyImage, click: send("copyImage") },
        { type: "separator" },
        { label: L.sign, click: send("sign") },
        { label: L.encrypt, click: send("encrypt") },
      ],
    },
    {
      label: L.exportMenu,
      submenu: [
        { label: L.office, click: send("office") },
        { type: "separator" },
        { label: L.pdfToImages, click: send("pdfToImages") },
        { label: L.imagesToPdf, click: send("imagesToPdf") },
        { label: L.extractImages, click: send("extractImages") },
      ],
    },
    {
      label: L.view,
      submenu: [
        { label: L.zoomIn, accelerator: "CmdOrCtrl+=", registerAccelerator: false, click: send("zoomIn") },
        { label: L.zoomOut, accelerator: "CmdOrCtrl+-", registerAccelerator: false, click: send("zoomOut") },
        { label: L.zoomReset, accelerator: "CmdOrCtrl+0", registerAccelerator: false, click: send("zoomReset") },
        { label: L.fitWidth, click: send("fitWidth") },
        { label: L.fitHeight, click: send("fitHeight") },
        { label: L.fitPage, click: send("fitPage") },
        { type: "separator" },
        // F4 is the renderer's (it pins the hover rail in full screen) — shown, not registered.
        { label: L.sidebar, accelerator: "F4", registerAccelerator: false, click: send("sidebar") },
        { label: L.comments, click: send("comments") },
        { type: "separator" },
        // Not role:"togglefullscreen": that only stretches the window — the
        // toolbars, the sidebar and the tab strip stay, and the page keeps its
        // zoom, so the document does NOT end up whole on screen. Our own mode
        // does all four. registerAccelerator:false leaves F11 to the renderer's
        // key handler (same pattern as Ctrl+P) so it can't fire twice.
        { label: L.fullscreen, accelerator: "F11", registerAccelerator: false, click: send("presentation") },
        { type: "separator" },
        // Split view lives in MAIN, not in a renderer, for the same reason
        // full-screen does (BI-22): main owns the window's shape and the renderers
        // only ever react to it.
        { label: L.splitToggle, accelerator: "CmdOrCtrl+\\", click: () => toggleSplit(Tabs.focusedTabbedWindow()) },
        { label: L.splitAdd, accelerator: "CmdOrCtrl+Shift+\\", click: () => addViewPane(Tabs.focusedTabbedWindow()) },
        { label: L.splitClose, click: () => closeLastViewPane(Tabs.focusedTabbedWindow()) },
        ...(isDev ? [{ type: "separator" }, { role: "reload" }, { role: "toggleDevTools" }] : []),
      ],
    },
    {
      label: L.help,
      submenu: [
        // F1 keeps `registerAccelerator` at its default (true), unlike Ctrl+P / Ctrl+Z /
        // Delete / F11 above. Those are handed to the renderer because it has to check
        // what is focused first (a Delete while typing must not delete pages). Nothing
        // in the app types F1, so letting Electron own it is both correct and one less
        // key path in the renderer's keydown ladder.
        { label: L.guide, accelerator: "F1", click: send("guide") },
        { type: "separator" },
        { label: L.settings, click: send("settings") },
        { label: L.updates, click: send("updates") },
        { label: L.about, click: send("about") },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// Tự dựng lại sidecar sau khi nó chết — nhưng có trần, để một lỗi chết-ngay-lập-tức
// không biến thành vòng lặp đẻ tiến trình. Ba lần trong năm phút là đủ cho ca thật
// (một thao tác làm chết engine, người dùng thử lại) mà vẫn dừng được vòng lặp.
//
// Vì sao cần: BI-121 cho thấy một lệnh nén có thể segfault cả sidecar. Bản vá ở
// sidecar đã đưa việc nén ra tiến trình con, nhưng đây là lưới an toàn cho MỌI cái
// chết khác (OOM khi xử lý file lớn, lỗi chưa biết trong PyMuPDF): trước đây người
// dùng buộc phải khởi động lại cả app.
let sidecarRestartTimes = [];

// Spawn the Python sidecar in the background. OCR-dependent UI stays disabled
// until this resolves; the rest of the app works without it.
//
// `reason` chỉ có khi đây là lần dựng lại sau một cái chết: nó được giữ trong trường
// `error` của trạng thái "starting" để badge nói được vì sao engine đang bận khởi động.
function bootSidecar(reason = null) {
  setSidecarState({ state: "starting", port: null, error: reason });
  // A sidecar that dies by itself has to say so. The renderer already handles
  // state:"error" everywhere (red badge with this message as its tooltip, and
  // updateToolbar dimming every engine-backed button) — it was simply never told.
  const onExit = (code, handle) => {
    // Only the sidecar we are actually using may report its own death. An older one
    // exiting late (after a restart) must not overwrite the new one's "ready".
    if (sidecar !== handle) return;
    sidecar = null;

    const plan = planSidecarRestart(sidecarRestartTimes, Date.now());
    sidecarRestartTimes = plan.times;
    if (!plan.restart) {
      setSidecarState({
        state: "error",
        port: null,
        error: `Engine đã dừng đột ngột (mã ${code}) nhiều lần. Khởi động lại app để dùng tiếp.`,
      });
      return;
    }
    // Dựng lại ở trạng thái "starting", không phải "error": renderer chỉ mở nút engine
    // khi state === "ready", nên trong lúc dựng lại mọi nút vẫn khoá — đúng như lần
    // khởi động đầu, và người dùng không bấm vào một engine chưa có.
    bootSidecar(`Engine đã dừng đột ngột (mã ${code}) — đang khởi động lại.`);
  };
  startSidecar(SIDECAR_TOKEN, onExit)
    .then((sc) => {
      sidecar = sc;
      setSidecarState({ state: "ready", port: sc.port, error: null });
    })
    .catch((err) => {
      const message = (err && err.message) || String(err);
      setSidecarState({ state: "error", port: null, error: message });
    });
}

// Single-instance: a second launch is routed into THIS process (see
// second-instance below) rather than spawning another app + sidecar — every
// window shares the one sidecar, so models load once. A second launch opens a
// new window (with the file, if one was passed) instead of a whole new app.
//
// A file passed to a not-yet-ready app (macOS open-file, or a race) is stashed
// here and opened once whenReady resolves.
let pendingOpenPath = null;

// macOS: "Open with" / drag-onto-dock delivers files via this event, which can
// fire before whenReady. Windows uses argv instead (handled below).
app.on("open-file", (e, filePath) => {
  e.preventDefault();
  if (app.isReady()) {
    openPathInApp(filePath);
  } else {
    pendingOpenPath = filePath;
  }
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // A second launch (e.g. double-clicking another PDF, or "Open with") is
  // funnelled here instead of starting a new process. Open the file in a NEW
  // window if one was passed; otherwise just surface an existing window.
  app.on("second-instance", (_e, argv) => {
    // Explorer's "Gộp bằng Nabu PDF" lands here once PER SELECTED FILE — this is
    // the accumulator the shell forces on us (src/shell-combine.js). Drip into
    // the bucket and return; nothing opens until the drip stops.
    //
    // MUST be asked before pdfPathFromArgv: that function also finds the path in a
    // combine argv, so the other order would open each file instead of merging.
    const combinePath = ShellCombine.combinePathFromArgv(argv);
    if (combinePath) {
      combineBucket.add(combinePath);
      return;
    }
    // One at a time, in arrival order: the probe is async now, and two quick launches
    // must not open their windows in the order their disks happened to answer.
    argvQueue.run(argvKey, async () => {
      const filePath = await pdfPathFromArgv(argv);
      if (filePath) {
        openPathInApp(filePath);
        return;
      }
      const tw = Tabs.focusedTabbedWindow();
      if (tw) {
        if (tw.base.isMinimized()) tw.base.restore();
        tw.focus();
      }
    }).catch((e) => console.error("[second-instance]", e));
  });

  app.whenReady().then(async () => {
    // Content-Security-Policy for the local renderer (defence-in-depth). Scripts/
    // styles are 'self'; inline styles are used heavily so style-src needs
    // 'unsafe-inline'. connect-src must allow the loopback sidecar; worker-src
    // covers the pdf.js worker.
    //
    // THE HASH IS LOAD-BEARING. index.html and view.html each open with one inline
    // <script> that reads `nabu-theme` from localStorage and stamps `data-theme` on
    // <html> BEFORE first paint. Without it that stamp only happens later, from
    // app.js, so every tab and window a dark-theme user opens flashes white first.
    // This policy was silently blocking it — measured on Electron 33 and 44 alike,
    // one violation per launch, and the only trace was the runtime log.
    //
    // A hash is the right instrument here, not 'unsafe-inline': it permits that ONE
    // exact script and nothing else. It is tied to the script's exact BYTES — the
    // two files carry byte-identical copies today, which is why one entry covers
    // both. Change so much as a space in either and it is refused again (i.e. back
    // to today's behaviour, not worse); the browser prints the new hash in the
    // violation message, and `npm run test:tabs` recomputes it from the HTML and
    // fails rather than letting it go quiet.
    //
    // The hash is spelled out here rather than hidden behind a named constant on
    // purpose: that guard reads this file as TEXT, so an indirection would make it
    // pass while proving nothing. (It caught exactly that on the first attempt.)
    const csp =
      "default-src 'self'; " +
      "script-src 'self' 'wasm-unsafe-eval' 'sha256-/lfpiGb2/kOvMLvYmAsulZFnrJQmWimud2dsZcQl0pM='; " +
      "style-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data: blob:; " +
      "font-src 'self' data:; " +
      "connect-src 'self' http://127.0.0.1:* http://localhost:*; " +
      "worker-src 'self' blob:; " +
      "object-src 'none'; base-uri 'none'; form-action 'none'";
    session.defaultSession.webRequest.onHeadersReceived((details, cb) => {
      cb({
        responseHeaders: {
          ...details.responseHeaders,
          "Content-Security-Policy": [csp],
        },
      });
    });

    // Wire the tab layer with the process-level helpers it needs (keeps tabs.js
    // free of app wiring / circular requires).
    Tabs.configure({
      RENDERER,
      docPreload: path.join(__dirname, "preload.js"),
      shellPreload: path.join(__dirname, "shell-preload.js"),
      viewPreload: path.join(__dirname, "view-preload.js"),
      iconPath: path.join(__dirname, "..", "build", "icon.png"),
      hardenNav,
      attachContextMenu,
      sendFileToView,
      sendFileToPane,
      sendCombineToView,
      isQuitting: () => appQuitting,
      onAllClosed: () => {
        if (process.platform !== "darwin") app.quit();
      },
    });

    Session.configure({
      file: path.join(app.getPath("userData"), "session.json"),
      snapshot: Tabs.snapshotSession,
      anyClosing: Tabs.anyClosing,
    });

    // Must come before the first window is created below: the launch path can
    // already be routing a file handed over by Explorer.
    Prefs.configure({ file: path.join(app.getPath("userData"), "prefs.json") });
    combineReady = true; // windows can be opened from here on (combineBucket.flush)

    buildMenu(menuLang);
    // Launched by Explorer's "Gộp bằng Nabu PDF"? Asked BEFORE the open-file path
    // for the same reason as in second-instance: pdfPathFromArgv would happily
    // treat this argv as "open one PDF".
    //
    // Nothing is created here on purpose. This process holds only the FIRST file of
    // the selection; the rest are still arriving through second-instance. The
    // bucket's flush opens exactly one tab/window once they stop coming — creating
    // a window now would leave a stray empty one beside it.
    //
    // The previous session is deliberately NOT restored, matching the double-click
    // rule right below: the user asked to merge these files, not to be handed back
    // everything they had open last time.
    const launchCombine = ShellCombine.combinePathFromArgv(process.argv);
    if (launchCombine) combineBucket.add(launchCombine);
    // Open a file passed on the command line (Windows "Open with") or stashed by
    // a pre-ready macOS open-file event; otherwise reopen the previous session.
    const launchFile = launchCombine ? null : pendingOpenPath || (await pdfPathFromArgv(process.argv));
    pendingOpenPath = null;
    if (launchFile) {
      // Launched by double-clicking a PDF: open just that file. Dragging the
      // whole previous session along would be a surprise, not a service.
      Tabs.createTabbedWindow(launchFile);
    } else if (!launchCombine) {
      // `!launchCombine` is what keeps a combine launch from ALSO restoring the
      // previous session behind the merge dialog. The bucket owns that launch.
      // M3: asking the OS "does this file still exist?" once per remembered tab, in a
      // synchronous call, froze the whole launch for the OS timeout PER tab on a share
      // that is gone (VPN off). Ask all of them at once, asynchronously, and give up on
      // an unanswered one after 3 s - keeping its tab (a slow disk is not a deleted file).
      const prev = Session.isEnabled() ? Session.previousWindows() : [];
      const pathState = Session.isEnabled() ? await SafeFs.probeMany(Tabs.sessionPaths(prev)) : null;
      const restored = Session.isEnabled() ? Tabs.restoreSession(prev, { pathState: (p) => pathState.get(p) }) : 0;
      if (!restored) {
        Tabs.createTabbedWindow();
      } else if (hasRecoveryOrphans()) {
        // A previous run crashed with unsaved work. Every restored tab is
        // earmarked for a document and declines the recovery prompt, so give
        // that prompt an empty tab of its own to appear in.
        const tw = Tabs.focusedTabbedWindow();
        if (tw) tw.createTab();
      }
    }
    bootSidecar();
    // Updater needs both a BaseWindow (to parent its dialogs) and a webContents
    // (to push status events) — the focused window's base + its active tab.
    initAutoUpdate(() => {
      const tw = Tabs.focusedTabbedWindow();
      if (!tw) return null;
      return { base: tw.base, contents: Tabs.activeContents() };
    });
    initLicense();
    initSigning({
      confirmSignOverSigned: (e, count, extra) => askSignOverSigned(senderWindow(e), count, extra),
      getSidecar: () => sidecarState, // BI-133: ký nối thêm cần lõi ghi nối ở sidecar
    });

    app.on("activate", () => {
      if (Tabs.count() === 0) Tabs.createTabbedWindow();
    });
  });
}

// ---- IPC: UI language (rebuild native menu to match the in-app toggle) ----

ipcMain.handle("menu:set-lang", (_e, lang) => {
  const next = lang === "en" ? "en" : "vi";
  if (next === menuLang) return next;
  menuLang = next;
  buildMenu(menuLang);
  return menuLang;
});

// ---- IPC: sidecar status -------------------------------------------------

ipcMain.handle("sidecar:status", () => sidecarState);

ipcMain.handle("sidecar:restart", () => {
  stopSidecar(sidecar);
  sidecar = null;
  bootSidecar();
  return sidecarState;
});

// App version + build channel, for the Settings "Cập nhật" section.
ipcMain.handle("app:info", () => ({
  version: app.getVersion(),
  packaged: app.isPackaged,
  portable: !!process.env.PORTABLE_EXECUTABLE_DIR,
  edition: EDITION,
  locale: app.getSystemLocale(), // định dạng vùng của Windows: Excel đọc số trong CSV theo nó
}));

// BI-147: preload hỏi ĐỒNG BỘ ngay lúc nạp để renderer biết edition trước khi script đầu tiên của trang chạy
// (không có khung hình nào thoáng hiện nút OCR rồi mới ẩn). Giá trị là hằng, nên đồng bộ không tốn gì.
ipcMain.on("app:edition", (e) => {
  e.returnValue = EDITION;
});

// ---- IPC: file dialogs ---------------------------------------------------
//
// WHERE A DIALOG OPENS. Electron 43 changed this underneath us: an omitted
// `defaultPath` now means the user's Downloads folder, AND — the part that
// actually hurts — the OS stops tracking the last directory between dialogs.
// For an app whose PDFs live in per-project folders, that is every "Mở PDF"
// starting in the wrong place, forever. Electron's own breaking-changes note
// says to track the directory yourself; prefs.js does, so it also survives a
// restart, which is what Windows used to do for us.
//
// One code path for every Electron, deliberately: this was written and tested
// before the 33 → 44 bump landed, so the behaviour it restores could be verified
// against the OS memory it replaces rather than against a guess.
//
// ASYNC (M3, docs/REVIEW-2026-10-01): this runs before EVERY file dialog, and the
// remembered folder can be a share that is no longer reachable. existsSync on such a
// path froze every window for the OS timeout (21 s measured); SafeFs.exists gives up
// after 3 s and the dialog simply opens in the OS default folder.
async function openDefault(bucket) {
  const dir = Prefs.getLastDir(bucket);
  // A remembered folder can have been deleted or been on a USB stick. Hand a
  // dead path to a native dialog and behaviour is platform-specific; just fall
  // back to letting the OS decide.
  return dir && (await SafeFs.exists(dir)) ? { defaultPath: dir } : {};
}

// Save dialogs already pass a file NAME; join it onto the remembered folder so
// the name keeps working and only the starting directory is restored.
async function saveDefault(bucket, fileName) {
  const name = fileName || "output.pdf";
  // If the caller already decided WHERE (an absolute path, or any path with a
  // directory part), that wins — joining it onto a remembered folder would build
  // nonsense like "D:\Contracts\C:\foo\bar.pdf". Renderers pass a bare filename
  // today; this keeps that from becoming a silent trap if one ever stops.
  if (path.isAbsolute(name) || path.dirname(name) !== ".") return name;
  const dir = Prefs.getLastDir(bucket);
  return dir && (await SafeFs.exists(dir)) ? path.join(dir, name) : name;
}

// The files a picker returned, read one after another WITHOUT holding the main process
// (M1). An unreadable file still rejects the whole call, exactly as readFileSync threw.
async function readPicked(filePaths) {
  const out = [];
  for (const fp of filePaths) {
    out.push({ path: fp, name: path.basename(fp), data: await fs.promises.readFile(fp) });
  }
  return out;
}

function rememberDir(bucket, chosen) {
  const p = Array.isArray(chosen) ? chosen[0] : chosen;
  if (typeof p === "string" && p) Prefs.setLastDir(bucket, path.dirname(p));
}

ipcMain.handle("dialog:open-pdf", async (e, { multi = false } = {}) => {
  const props = ["openFile"];
  if (multi) props.push("multiSelections");
  const res = await dialog.showOpenDialog(senderWindow(e), {
    title: "Mở PDF",
    properties: props,
    filters: [{ name: "PDF", extensions: ["pdf"] }],
    ...(await openDefault("open-pdf")),
  });
  if (res.canceled) return [];
  rememberDir("open-pdf", res.filePaths);
  return readPicked(res.filePaths);
});

// Pick PDF paths WITHOUT reading them: the tab layer opens each by path, so main
// reads the bytes straight into the target renderer (no wasteful double read /
// IPC of a large file just to grab its path). Returns absolute paths, [] if
// cancelled.
ipcMain.handle("dialog:pick-pdfs", async (e) => {
  const res = await dialog.showOpenDialog(senderWindow(e), {
    title: "Mở PDF",
    properties: ["openFile", "multiSelections"],
    filters: [{ name: "PDF", extensions: ["pdf"] }],
    ...(await openDefault("open-pdf")),
  });
  if (res.canceled) return [];
  rememberDir("open-pdf", res.filePaths);
  return res.filePaths;
});

// Generic open for non-PDF inputs (images → PDF). `filters`/`multi` come from the
// renderer; defaults to common image types with multi-selection.
ipcMain.handle("dialog:open-files", async (e, { multi = true, filters } = {}) => {
  const props = ["openFile"];
  if (multi) props.push("multiSelections");
  const res = await dialog.showOpenDialog(senderWindow(e), {
    title: "Chọn tệp",
    properties: props,
    filters:
      filters && filters.length
        ? filters
        : [{ name: "Ảnh", extensions: ["jpg", "jpeg", "png", "bmp", "tif", "tiff", "webp", "gif"] }],
    ...(await openDefault("open-files")),
  });
  if (res.canceled) return [];
  rememberDir("open-files", res.filePaths);
  return readPicked(res.filePaths);
});

// BI-146: "file ở đường dẫn này trên ĐĨA có mấy chữ ký số?" — để renderer cảnh báo ngay lúc BẮT ĐẦU sửa (trước đó chỉ hỏi lúc Lưu/Ký).
// Cùng nguồn sự thật với cổng BI-127 (file đang nằm trên đĩa, quét theo khúc, không nạp cả file). Chỉ ĐỌC, chỉ trả `{ count }`
// (không lộ kích thước/vị trí). Fail-open: mọi lỗi/đầu vào lạ ⇒ `{ count: 0 }` — đây là lời nhắc, không phải cổng chặn.
// (Cố ý đặt NGOÀI các khối mà test cắt-và-eval của BI-127/130/135/145 cắt ra từ main.js.)
ipcMain.handle("signed:scan-path", async (_e, fp) => {
  try {
    if (typeof fp !== "string" || !fp) return { count: 0 };
    const r = await SignedScan.findIntactSignatures(fp);
    return { count: r && Number.isSafeInteger(r.count) && r.count > 0 ? r.count : 0 };
  } catch (_) {
    return { count: 0 };
  }
});

// BI-127 — hỏi trước khi ghi đè lên một file ĐÃ KÝ SỐ mà bản mới không giữ nguyên vùng ký.
// Một chỗ duy nhất, ở main, ngay trước khi byte chạm đĩa: cả `dialog:save-pdf` (≥12 nơi gọi,
// kể cả Lưu thành trúng đường dẫn của chính file đã ký) lẫn `file:write-pdf` (Ctrl+S) đều đi
// qua đây, nên không có đường ghi tài liệu nào của renderer lọt được. Xem signed-scan.js.
// `copyLabel*` là nút "đi chỗ khác" — chữ khác nhau vì Ctrl+S thì mở hộp Lưu thành, còn trong
// hộp Lưu thành thì chọn lại nơi lưu. Bất kỳ lỗi nào của hộp thoại ⇒ "cancel": không bao giờ
// biến một hộp thoại hỏng thành ghi đè.
async function askSignedOverwrite(win, fp, count, copyLabelVi, copyLabelEn, extra = {}) {
  const en = menuLang === "en";
  // BI-130: nút "Lưu nối thêm" chỉ có khi đường nối dùng được. Thứ tự nút KHÔNG đứng yên giữa hai
  // dạng hộp (có/không nút nối), nên ánh xạ chỉ số → hành động đi qua MẢNG KHOÁ này, không bao giờ
  // qua số cứng — lệch một chỉ số là "Huỷ" thành "Vẫn ghi đè".
  const canAppend = !!extra.canAppend;
  const keys = canAppend ? ["append", "copy", "overwrite", "cancel"] : ["copy", "overwrite", "cancel"];
  const label = {
    append: en ? "Save as appended revision (keep the signed version)" : "Lưu nối thêm (giữ nguyên bản đã ký)",
    copy: en ? copyLabelEn : copyLabelVi,
    overwrite: en ? "Overwrite anyway" : "Vẫn ghi đè",
    cancel: en ? "Cancel" : "Huỷ",
  };
  const why = extra.failed
    ? en
      ? `Could not keep the signature by appending (${SignedSave.reasonText(extra.failed)}).\n\n`
      : `Không giữ được chữ ký bằng cách nối thêm (${SignedSave.reasonText(extra.failed)}).\n\n`
    : "";
  const appendNote = canAppend
    ? en
      ? "Appended revision: every old byte is kept and only your changes are added at the end, so the signed version stays intact and can still be viewed (Foxit: \"Click to view this version\"). But if you changed the pages (rotate, add text, delete pages…), a PDF reader may mark the signature as INVALID because the document changed after signing (observed in Foxit). Anything you deleted (pages, redactions) stays in the file's history.\n\n"
      : "Lưu nối thêm: giữ nguyên mọi byte cũ, chỉ thêm thay đổi của bạn vào cuối file — bản đã ký vẫn còn nguyên và xem lại được (Foxit: \"Click to view this version\"). Nhưng nếu bạn đã sửa trang (xoay, thêm chữ, xoá trang…), trình đọc PDF có thể báo chữ ký là KHÔNG HỢP LỆ vì tài liệu đã thay đổi sau khi ký (đã quan sát ở Foxit). Nội dung bạn đã xoá (trang, vùng bôi đen) vẫn còn trong lịch sử file.\n\n"
    : "";
  try {
    const res = await dialog.showMessageBox(win, {
      type: "warning",
      buttons: keys.map((k) => label[k]),
      defaultId: 0, // nút đầu luôn là nút KHÔNG phá chữ ký: Enter không bao giờ phá chữ ký
      cancelId: keys.length - 1,
      noLink: true,
      title: "Nabu PDF",
      message: en
        ? `This file is digitally signed (${count} signature${count > 1 ? "s" : ""}).`
        : `File này đã được ký số (${count} chữ ký).`,
      detail:
        why +
        appendNote +
        (en
          ? `Overwriting it with your edited version will invalidate the signature — the recipient will see a warning that the file was modified.\n\n${fp}`
          : `Ghi đè bằng bản đã chỉnh sửa sẽ làm chữ ký mất hiệu lực — người nhận sẽ thấy cảnh báo file đã bị sửa.\n\n${fp}`),
    });
    return keys[res.response] || "cancel";
  } catch (_) {
    return "cancel";
  }
}

// BI-132/133 — hỏi trước khi KÝ lên tài liệu đã có chữ ký (xem signing.js · routeSigning). Nút đầu LUÔN là nút KHÔNG phá chữ ký
// cũ (Ký nối thêm khi có, nếu không thì Huỷ); Esc luôn là Huỷ. Ánh xạ nút → hành động đi qua mảng khoá, như askSignedOverwrite.
// extra = { canAppend, failed }: canAppend ⇒ thêm nút "Ký nối thêm"; failed = mã lý do khi lần nối vừa thất bại (hộp hiện lại, hai nút).
async function askSignOverSigned(win, count, extra = {}) {
  const en = menuLang === "en";
  const canAppend = !!extra.canAppend;
  const keys = canAppend ? ["append", "sign", "cancel"] : ["cancel", "sign"];
  const label = {
    append: en ? "Add signature (keep earlier ones)" : "Ký nối thêm (giữ chữ ký trước)",
    cancel: en ? "Cancel" : "Huỷ",
    sign: en ? "Sign anyway (drops earlier signatures)" : "Vẫn ký (mất chữ ký trước)",
  };
  const why = extra.failed
    ? en
      ? `Could not add the signature without disturbing the earlier ones (${SignedSave.reasonText(extra.failed)}).\n\n`
      : `Không ký nối thêm được (${SignedSave.reasonText(extra.failed)}).\n\n`
    : "";
  const appendNote = canAppend
    ? en
      ? "Add signature: your signature is appended at the end of the file and the earlier signatures stay intact (checked in Foxit Reader, which reports them as not modified since they were applied).\n\n"
      : "Ký nối thêm: chữ ký của bạn được nối vào cuối file và các chữ ký trước vẫn nguyên vẹn (đã kiểm với Foxit Reader: báo chúng \"chưa bị thay đổi kể từ khi ký\").\n\n"
    : "";
  try {
    const res = await dialog.showMessageBox(win, {
      type: "warning",
      buttons: keys.map((k) => label[k]),
      defaultId: 0,
      cancelId: keys.indexOf("cancel"), // KHÔNG phải keys.length - 1: ở hộp hai nút Huỷ là nút ĐẦU
      noLink: true,
      title: "Nabu PDF",
      message: en
        ? `This document already has ${count} digital signature${count > 1 ? "s" : ""}.`
        : `Tài liệu này đã có ${count} chữ ký số.`,
      detail:
        why +
        appendNote +
        (en
          ? "Signing the usual way rebuilds the whole file, so the existing signatures will no longer verify — the earlier signers' work is lost. To add a signature and keep the others, sign with a tool that supports multiple signatures (e.g. Acrobat or Foxit), or cancel."
          : "Ký theo cách thông thường sẽ dựng lại cả file nên các chữ ký đang có không còn xác minh được — công sức của những người ký trước bị mất. Muốn thêm chữ ký mà giữ chữ ký cũ, hãy ký bằng công cụ hỗ trợ ký nhiều lần (như Acrobat hoặc Foxit), hoặc huỷ."),
    });
    return keys[res.response] || "cancel";
  } catch (_) {
    return "cancel";
  }
}

ipcMain.handle("dialog:save-pdf", async (e, { data, defaultName }) => {
  for (;;) {
    const res = await dialog.showSaveDialog(senderWindow(e), {
      title: "Lưu PDF",
      defaultPath: await saveDefault("save-pdf", defaultName || "output.pdf"),
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (res.canceled || !res.filePath) return { saved: false };
    const gate = await SignedScan.guardWrite(res.filePath, data, (n) =>
      askSignedOverwrite(senderWindow(e), res.filePath, n, "Chọn nơi khác…", "Choose another location…")
    );
    if (gate.action === "cancel") return { saved: false };
    if (gate.action === "copy") continue; // hiện lại hộp Lưu thành
    rememberDir("save-pdf", res.filePath);
    // BI-136: ghi nguyên tử — mất điện giữa chừng thì file cũ (kể cả chữ ký số) còn nguyên, không phải 0 byte.
    await AtomicWrite.writeFileAtomic(res.filePath, asWritable(data)); // async: never block main
    return { saved: true, path: res.filePath };
  }
});

// Silent save (no dialog) to a path the document already has — backs "Lưu"
// (Ctrl+S) once the file has a known location. Falls back to {saved:false} on
// any write error so the renderer can surface it / prompt Save As instead.
// BI-127: nếu file đích đã ký số và bản mới sẽ phá chữ ký, hỏi trước. `saved:false` KÈM
// `canceled:true` = người dùng bỏ (renderer dừng hẳn); KHÔNG kèm = người dùng muốn lưu bản
// sao (renderer rơi xuống hộp Lưu thành, như mọi lần ghi thất bại khác).
ipcMain.handle("file:write-pdf", async (_e, { path: fp, data, contentRemoved }) => {
  try {
    if (!fp) return { saved: false };
    // BI-130: đường "Lưu nối thêm" chỉ mở khi (1) sidecar đang chạy và (2) renderer báo RÕ RÀNG rằng
    // phiên này chưa xoá nội dung thật (bôi đen/redaction, ẩn trang — BI-74/BI-91 bắt chúng phải xoá
    // thật, mà ghi nối giữ MÃI byte cũ). Chỉ `contentRemoved === false` mới mở; undefined/null/true
    // đều đóng — thiếu thông tin là lý do để KHÔNG nối, không phải để nối.
    const canAppend =
      contentRemoved === false && sidecarState.state === "ready" && !!sidecarState.port;
    const win = senderWindow(_e);
    const plan = await SignedSave.planSignedWrite({
      fp,
      data,
      scan: SignedScan,
      ask: ({ count, canAppend: offer, failed }) =>
        askSignedOverwrite(win, fp, count, "Lưu thành bản sao…", "Save as a copy…", { canAppend: offer, failed }),
      append: canAppend
        ? (p, d) =>
            SignedSave.appendViaSidecar({
              port: sidecarState.port,
              token: sidecarState.token,
              originalPath: p,
              data: d,
            })
        : null,
    });
    if (plan.action === "cancel") return { saved: false, canceled: true };
    if (plan.action === "copy") return { saved: false, signedFile: true };
    await AtomicWrite.writeFileAtomic(fp, asWritable(plan.data)); // BI-136: nguyên tử; async: never block main
    // A read-only pane showing this same file is now looking at the PREVIOUS save.
    // Refreshing here — at the one place bytes actually reach the disk — is what
    // makes "the pane shows the last save" a rule instead of a hope.
    const found = Tabs.findDoc(_e && _e.sender);
    if (found) found.tw.reloadPanesForPath(fp);
    return plan.incremental ? { saved: true, path: fp, incremental: true } : { saved: true, path: fp };
  } catch (e) {
    return { saved: false, error: String((e && e.message) || e) };
  }
});

// ---- Tạo bản theo mẫu (renderer/batch-variants.js) ---------------------------
//
// One folder, then N new files in it — a save dialog per file would make "10 bản từ
// một bản" ten dialogs. So the renderer picks a FOLDER once and hands over bare file
// NAMES, and main joins them: a name is checked to be exactly a basename ending in
// .pdf, so nothing the renderer composes can walk out of the chosen folder.
//
// NEVER overwrites by default: the write uses flag "wx" and an existing file comes back
// as { exists: true } — the renderer asks the user and only then retries with
// overwrite. Replacing a colleague's I2 set without a question is the failure this is
// shaped against.

const VARIANT_NAME_BAD = /[\\/:*?"<>|\x00-\x1f]/;

// BI-85 like every other dialog: it starts somewhere remembered and remembers where it
// ended. The folder of the open document wins when the renderer has one (the copies
// almost always belong next to the original); otherwise the remembered SAVE folder —
// picking where new files go is a save, so it shares that bucket.
ipcMain.handle("dialog:choose-dir", async (e, { defaultPath } = {}) => {
  const docDirOk =
    typeof defaultPath === "string" && !!defaultPath && (await SafeFs.exists(defaultPath));
  const res = await dialog.showOpenDialog(senderWindow(e), {
    title: "Chọn thư mục lưu",
    properties: ["openDirectory", "createDirectory"],
    ...(docDirOk ? { defaultPath } : await openDefault("save-pdf")),
  });
  if (res.canceled || !res.filePaths || !res.filePaths.length) return null;
  // rememberDir stores the PARENT of what it is given (it is fed file paths), so hand it
  // a path INSIDE the chosen folder: the folder itself is what must be remembered.
  rememberDir("save-pdf", path.join(res.filePaths[0], "_"));
  return res.filePaths[0];
});

// BI-135: `overwrite:true` đè lên file CÓ SẴN — nếu file đó đã ký số thì phải qua cùng cổng BI-127 như
// `dialog:save-pdf` / `file:write-pdf` (trước đây đường này chỉ có một câu "Ghi đè?" chung ở renderer, không
// biết file đích đã ký). `overwrite:false` dùng cờ "wx" nên không bao giờ đè ⇒ không cần cổng.
// Người dùng chọn "bỏ qua"/"huỷ" ⇒ KHÔNG ghi, trả { saved:false, skipped:true } (renderer coi là bỏ qua file này).
ipcMain.handle("file:write-new-pdf", async (e, { dir, name, data, overwrite = false } = {}) => {
  if (typeof dir !== "string" || !dir || !path.isAbsolute(dir)) {
    return { saved: false, error: "Thư mục không hợp lệ" };
  }
  if (
    typeof name !== "string" || !name || path.basename(name) !== name ||
    VARIANT_NAME_BAD.test(name) || !/\.pdf$/i.test(name) || /^\.+$/.test(name.replace(/\.pdf$/i, ""))
  ) {
    return { saved: false, error: "Tên file không hợp lệ" };
  }
  const fp = path.join(dir, name);
  if (overwrite) {
    const gate = await SignedScan.guardWrite(fp, data, (n) =>
      askSignedOverwrite(senderWindow(e), fp, n, "Bỏ qua file này", "Skip this file")
    );
    if (gate.action === "cancel" || gate.action === "copy") return { saved: false, skipped: true, path: fp };
  }
  try {
    // BI-136: đè lên file có sẵn thì ghi nguyên tử; file MỚI giữ cờ "wx" (không có gì để mất, và chính cờ này chặn đè nhầm).
    if (overwrite) await AtomicWrite.writeFileAtomic(fp, asWritable(data));
    else await fs.promises.writeFile(fp, asWritable(data), { flag: "wx" });
  } catch (err) {
    if (err && err.code === "EEXIST") return { saved: false, exists: true, path: fp };
    return { saved: false, error: String((err && err.message) || err) };
  }
  // Same rule as file:write-pdf: a read-only pane showing this path must not keep
  // showing the bytes it had before the write.
  const found = Tabs.findDoc(e && e.sender);
  if (found) found.tw.reloadPanesForPath(fp);
  return { saved: true, path: fp };
});

// Generic save for non-PDF exports (xlsx/csv/json). `filters` is an array of
// { name, extensions } passed straight to the native dialog.
ipcMain.handle("dialog:save-file", async (e, { data, defaultName, filters }) => {
  const res = await dialog.showSaveDialog(senderWindow(e), {
    title: "Lưu file",
    defaultPath: await saveDefault("save-file", defaultName || "export.txt"),
    filters: filters && filters.length ? filters : [{ name: "Tất cả", extensions: ["*"] }],
  });
  if (res.canceled || !res.filePath) return { saved: false };
  rememberDir("save-file", res.filePath);
  // BI-145: nguyên tử (tạm + fsync + đổi tên). `writeFile` thô cắt file đích về 0 byte trước khi ghi ⇒ chọn ĐÈ lên bản xuất cũ
  // rồi sập giữa chừng là mất cả hai. Lỗi ⇒ ném như trước (các nơi gọi đã bắt và hiện toast); file đích còn nguyên.
  await AtomicWrite.writeFileAtomic(res.filePath, asWritable(data)); // async: never block main
  return { saved: true, path: res.filePath };
});

// Reveal a path in the OS file manager (Explorer/Finder). Used by the
// breadcrumb: click a folder segment → open that folder; the filename → select
// the file. Falls back to opening the path if it's a directory.
ipcMain.handle("shell:show-in-folder", async (_e, fullPath) => {
  if (!fullPath || typeof fullPath !== "string") return false;
  try {
    if (await SafeFs.isDirectory(fullPath)) {
      shell.openPath(fullPath);
    } else {
      shell.showItemInFolder(fullPath);
    }
    return true;
  } catch {
    return false;
  }
});

// Open an http(s) link in the user's default browser. Used by the About
// section (license + source-repo links). Restricted to http/https so a
// compromised renderer can't open arbitrary local files/protocols.
ipcMain.handle("shell:open-external", (_e, url) => {
  if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return false;
  shell.openExternal(url);
  return true;
});

// Open a bundled license file (AGPL text or third-party notices) in the OS
// default text viewer. Only these two fixed files — no renderer-supplied paths.
ipcMain.handle("licenses:open", (_e, which) => {
  const names = { agpl: "LICENSE.txt", thirdParty: "THIRD-PARTY-LICENSES.txt" };
  const name = names[which];
  if (!name) return false;
  // Packaged: extraResources land in resourcesPath. Dev: read from the repo root.
  const file = app.isPackaged
    ? path.join(process.resourcesPath, name)
    : path.join(__dirname, "..", "..", which === "agpl" ? "LICENSE" : "THIRD-PARTY-LICENSES.txt");
  shell.openPath(file);
  return true;
});

// ---- IPC: print ----------------------------------------------------------
//
// The renderer rasterises the PDF pages into <img>s inside #print-root (see
// printDoc() in renderer/app.js) and shows a Print Options dialog. We then print
// the SENDING window's own webContents — its @media print CSS hides everything but
// #print-root, so the printed content is those real DOM images. This is safe
// (unlike the old approach of printing a hidden window that showed the PDF via
// Chromium's PDFium plugin frame, which the host print path couldn't capture →
// blank sheets). Because we print real DOM, we can pass pageSize/duplex/copies.

// --- default printer: recovering a flag Electron 44 took away ---------------
//
// Electron 44 removed `isDefault` (and `status`) from PrinterInfo, following an
// upstream Chromium removal. app.js's printer dropdown preselects the system
// default from exactly that flag, so on 44 the dropdown would silently land on
// whichever printer the spooler happened to list first. That is NOT cosmetic
// here: the default printer on this machine is an A3 driver (see the sheet-fit
// note), so "first in the list" can mean a job on the wrong paper size.
//
// So: keep serving `isDefault` from main, and when the runtime stops providing
// it, read the OS's own answer instead. HKCU\...\Windows\Device is where Windows
// records the per-user default ("<printer>,<driver>,<port>") and is what
// GetDefaultPrinter() reads. Costs one ~30 ms `reg` spawn, cached, and only on
// an Electron that needs it — on 33 the lookup never runs at all.
const DEFAULT_PRINTER_TTL_MS = 30000;
let _defPrinter = { name: null, at: 0 };

async function osDefaultPrinterName() {
  if (process.platform !== "win32") return null;
  const now = Date.now();
  if (_defPrinter.name !== null && now - _defPrinter.at < DEFAULT_PRINTER_TTL_MS) {
    return _defPrinter.name;
  }
  try {
    const out = await new Promise((resolve, reject) => {
      execFile(
        "reg",
        ["query", "HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Windows", "/v", "Device"],
        { windowsHide: true, timeout: 4000 },
        (err, stdout) => (err ? reject(err) : resolve(stdout))
      );
    });
    const m = /^\s*Device\s+REG_SZ\s+(.+)$/im.exec(out);
    // "<printer>,<driver>,<port>" — the printer name itself may contain commas,
    // the two trailing fields never do, so drop from the right.
    const parts = m ? m[1].trim().split(",") : [];
    const name = parts.length > 2 ? parts.slice(0, -2).join(",").trim() : "";
    _defPrinter = { name: name || "", at: now };
    return _defPrinter.name;
  } catch (_) {
    _defPrinter = { name: "", at: now }; // remember the failure too: don't respawn reg per call
    return "";
  }
}

ipcMain.handle("print:printers", async (e) => {
  try {
    // e.sender is the requesting document view's webContents (its #print-root
    // holds the rasterised pages we print).
    if (!e.sender || e.sender.isDestroyed()) return [];
    const list = await e.sender.getPrintersAsync();
    // Electron ≤ 43 already fills this in; leave its answer strictly alone.
    if (!list.length || list.some((p) => p.isDefault)) return list;
    const def = await osDefaultPrinterName();
    if (!def) return list;
    return list.map((p) => (p.name === def ? { ...p, isDefault: true } : p));
  } catch (_) {
    return [];
  }
});

// Paper sizes valid for webContents.print() (WebContentsPrintOptions.pageSize).
// Re-checked against Electron 44.4.1's own typings during the 33 → 44 upgrade: the
// accepted list is unchanged, as are duplexMode / copies / pageRanges / deviceName.
const PRINT_PAGE_SIZES = new Set([
  "A0", "A1", "A2", "A3", "A4", "A5", "A6", "Legal", "Letter", "Tabloid",
]);

ipcMain.handle("print:page", (e, opts = {}) => {
  return new Promise((resolve) => {
    const wc = e.sender; // the requesting document view's webContents
    if (!wc || wc.isDestroyed()) {
      resolve({ ok: false, reason: "no-window" });
      return;
    }
    const printOpts = {
      silent: !opts.systemDialog, // our modal already collected the options
      printBackground: true,
      copies: Math.max(1, Math.min(999, parseInt(opts.copies, 10) || 1)),
      landscape: !!opts.landscape,
      margins: { marginType: "none" },
    };
    if (opts.deviceName) printOpts.deviceName = opts.deviceName;
    // Named sizes Electron's webContents.print() accepts (WebContentsPrintOptions).
    // A0/A1/A2 are supported natively — large-format printing (drawings/posters).
    // Only forward a known-good value; an unrecognised string makes print() throw.
    if (opts.pageSize && PRINT_PAGE_SIZES.has(opts.pageSize)) printOpts.pageSize = opts.pageSize;
    if (opts.duplexMode) printOpts.duplexMode = opts.duplexMode; // 'simplex' | 'shortEdge' | 'longEdge'
    try {
      wc.print(printOpts, (success, reason) => {
        resolve({ ok: success, reason });
      });
    } catch (err) {
      resolve({ ok: false, reason: String((err && err.message) || err) });
    }
  });
});

// ---- IPC: clipboard image (copy an image/region out of a page) -----------
//
// The renderer rasterises the chosen image object or marquee region to PNG bytes
// (client-side, via pdf.js) and hands them here. We only ever WRITE an image to
// the OS clipboard — no reading, no arbitrary data — so a compromised renderer
// can't exfiltrate clipboard contents through this channel.
//
// TWO CLIPBOARD APIs, ON PURPOSE. Electron 44 rewrote `clipboard` to the W3C
// shape: `writeImage`/`readImage` are GONE, and what is left (`read`/`write`)
// is async and speaks ClipboardItem + Blob. Both branches below are live code —
// the `typeof` test picks by what the running Electron actually has, not by a
// version number, so this file is correct on 33 and on 44 without a flag day.
// Delete the legacy branch only once the floor is Electron ≥44.
//
// Both handlers are async now. That costs the callers nothing: preload.js already
// bridges them with ipcRenderer.invoke(), which was always a promise.
ipcMain.handle("clipboard:write-image", async (_e, bytes) => {
  try {
    if (!bytes) return { ok: false, reason: "no-data" };
    const buf = Buffer.from(bytes);
    const img = nativeImage.createFromBuffer(buf);
    if (img.isEmpty()) return { ok: false, reason: "decode-failed" };
    if (typeof clipboard.writeImage === "function") {
      clipboard.writeImage(img); // Electron ≤ 43
    } else {
      // Electron ≥ 44. Round-tripping through nativeImage rather than writing
      // `buf` straight through is deliberate: it keeps the isEmpty() decode
      // check above meaningful, so a corrupt payload still fails HERE with
      // "decode-failed" instead of landing on the OS clipboard as junk bytes.
      const png = img.toPNG();
      await clipboard.write([
        new ClipboardItem({ "image/png": new Blob([png], { type: "image/png" }) }),
      ]);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: String((err && err.message) || err) };
  }
});

// Read an image OFF the OS clipboard as a PNG data URL (for "Dán ảnh vào trang"
// in the page context menu). Returns null when the clipboard holds no image. We
// only ever read image data here — never text — so this can't leak clipboard text.
ipcMain.handle("clipboard:read-image", async () => {
  try {
    if (typeof clipboard.readImage === "function") {
      const img = clipboard.readImage(); // Electron ≤ 43
      if (!img || img.isEmpty()) return null;
      return img.toDataURL(); // "data:image/png;base64,…"
    }
    // Electron ≥ 44. Take the first image/* entry the platform offers and
    // normalise it to PNG through nativeImage, so the renderer keeps receiving
    // exactly the "data:image/png;base64,…" string it received before.
    for (const item of (await clipboard.read()) || []) {
      const type = (item.types || []).find((t) => t.startsWith("image/"));
      if (!type) continue;
      const blob = await item.getType(type);
      const img = nativeImage.createFromBuffer(Buffer.from(await blob.arrayBuffer()));
      if (img && !img.isEmpty()) return img.toDataURL();
    }
    return null;
  } catch (_) {
    return null;
  }
});

// ---- IPC: object clipboard, shared across tabs and windows ---------------
//
// Cross-DOCUMENT copy/paste of annotation objects. Each tab is its own renderer
// process, so editor.js's module-level `clip` cannot be seen by another tab;
// this is the mirror that lets a second tab fill its OWN `clip`.
//
// THE READ IS NOT ON THE PASTE PATH, and that is the whole design (BI-77). The
// renderer's `clip` stays the synchronous source of truth that every paste-time
// reader already consults; main only PUSHES into it. A pull-on-paste would have
// to await, and by the time it resolved the `paste` event would already have
// bubbled to capture.js's image-paste listener — the hand-off rule at the bottom
// of editor.js depends on that decision being synchronous.
//
// IMAGES CROSS TOO since v0.2.72 — without the objection that kept them out.
// That objection was the BROADCAST: an image's dataUrl is a multi-megabyte base64
// string, and pushing it to every open tab on every Ctrl+C is a cost paid by tabs
// that will never paste. So main keeps the FULL clip, and what it pushes is
// `lightClip()` — the same items with every image's pixels left out
// (`_pending: true`, clip `heavy: true`). The pixels travel once more, to one
// tab, only when that tab actually pastes: `annots:clip-fetch`, called from
// editor.js requestPaste AFTER the synchronous decision (BI-77 still holds — the
// decision reads the light clip; only the WORK waits for the pixels).
// docs/RESEARCH-2026-09-26-replace-pages-image-clip-signatures.md §2.
let objClip = null; // { id, items: [... FULL, images keep dataUrl], srcPage: n } | null
let objClipSeq = 0; // id of the current clip; a fetch for an older id gets null

// The clip as the OTHER tabs see it. Pure: the stored clip is never mutated.
function lightClip(c) {
  if (!c) return null;
  let heavy = false;
  const items = c.items.map((a) => {
    if (!a || typeof a.dataUrl !== "string") return a;
    heavy = true;
    const { dataUrl, ...rest } = a; // eslint-disable-line no-unused-vars
    return { ...rest, _pending: true };
  });
  return { id: c.id, items, srcPage: c.srcPage, heavy };
}

ipcMain.handle("annots:clip-write", (e, payload) => {
  try {
    const items = payload && Array.isArray(payload.items) ? payload.items : null;
    // A copy with no shareable member (e.g. a highlight-only selection) CLEARS
    // the mirror instead of leaving the last one standing: a stale clip would
    // let another tab paste something the user copied two gestures ago, silently.
    objClip = items && items.length ? { id: ++objClipSeq, items, srcPage: payload.srcPage | 0 } : null;
    const out = lightClip(objClip);
    for (const wc of Tabs.allDocContents()) {
      if (wc === e.sender) continue; // the sender set its own clip synchronously
      wc.send("annots:clip-changed", out);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: String((err && err.message) || err) };
  }
});

// The clip as it stands, for a tab that LOADED AFTER the copy happened and so
// never saw the broadcast. Called once on renderer start — never while pasting.
// Light, like the broadcast: a tab that opens is not a tab that pastes.
ipcMain.handle("annots:clip-read", () => lightClip(objClip));

// The FULL items of clip `id`, or null once a newer copy has replaced it. The one
// caller is editor.js hydrateClip(), reached only from requestPaste — i.e. after
// the paste listener has already called preventDefault() (BI-77).
ipcMain.handle("annots:clip-fetch", (_e, id) => (objClip && objClip.id === id ? objClip.items : null));

// New empty document WINDOW (renderer "Cửa sổ mới" button / Ctrl+N). Each window
// carries its own tabs.
ipcMain.handle("window:new", () => {
  Tabs.createTabbedWindow();
  return true;
});

// Full-screen reading mode for the window that owns the calling tab. Routed
// through main because the window and the tab strip are main's to change; the
// renderer only hides its own chrome, and only once main confirms.
ipcMain.handle("window:set-presentation", (e, on) => {
  const d = Tabs.findDoc(e.sender);
  if (!d) return false;
  return d.tw.setPresentation(!!on);
});

// ---- IPC: moving pages between documents ----------------------------------
//
// docs/SPEC-page-drag.md. Main is a ROUTER here and nothing else: it never parses
// a PDF, and it never lets one renderer name another. Every transfer runs
// source → main → target → main → source, so a renderer can only ever act on the
// document it already owns (BI-55) — the webContents of the destination never
// leaves this file.
//
// The transfer is deliberately COPY at this layer: main hands the target a set of
// pages, and only the SOURCE may delete anything, only after the target has
// confirmed the insert really happened (BI-56). A failure anywhere therefore
// costs a duplicated page — visible, and one Ctrl+Z away — never a lost one.

// One page-drag at a time: there is one cursor.
let pageDrag = null; // { wc, timer, watchdog, hoveredWc }
const PAGE_HOVER_MS = 80; // cue refresh — smooth enough to follow a hand
const PAGE_DRAG_MAX_MS = 30000; // watchdog: a lost dragend must not leave a timer running (BI-58)
const PAGE_ASK_MS = 800; // building the menu: a tab too busy to answer is greyed out
const PAGE_DROP_ASK_MS = 3000; // an actual drop deserves patience — a mid-render tab is not a refusal
const PAGE_EXPORT_MS = 60000; // pdf-lib load + copyPages + save on the source
const PAGE_INSERT_MS = 180000; // same again on the target, plus a full re-render

// main → renderer request/response. ipcMain cannot invoke INTO a renderer, so the
// reply comes back on one shared channel carrying the same reqId. Resolves to null
// on timeout or a dead renderer, and every caller treats null as "it did not
// happen" rather than guessing.
const pageReqs = new Map(); // reqId -> { wc, resolve, timer }
let _pageReqSeq = 0;
function askRenderer(wc, channel, payload, timeoutMs) {
  return new Promise((resolve) => {
    if (!wc || wc.isDestroyed()) return resolve(null);
    const reqId = ++_pageReqSeq;
    const timer = setTimeout(() => {
      pageReqs.delete(reqId);
      resolve(null);
    }, timeoutMs);
    pageReqs.set(reqId, { wc, resolve, timer });
    try {
      wc.send(channel, { ...(payload || {}), reqId });
    } catch (_) {
      clearTimeout(timer);
      pageReqs.delete(reqId);
      resolve(null);
    }
  });
}
// A reply counts only from the renderer the request was actually sent to.
ipcMain.on("pages:reply", (e, msg) => {
  const reqId = msg && msg.reqId;
  const p = reqId ? pageReqs.get(reqId) : null;
  if (!p || p.wc !== e.sender) return;
  clearTimeout(p.timer);
  pageReqs.delete(reqId);
  p.resolve(msg);
});

function pageSend(wc, channel, payload) {
  if (!wc || wc.isDestroyed()) return;
  try {
    wc.send(channel, payload);
  } catch (_) {
    /* renderer gone */
  }
}

// Tell whichever renderer was showing a drop cue to stop. Called on every change
// of hovered window and once more when the drag ends, so a cue can never outlive
// the drag that drew it (P4).
function endPageHover() {
  if (pageDrag && pageDrag.hoveredWc) {
    pageSend(pageDrag.hoveredWc, "pages:hover-end", {});
    pageDrag.hoveredWc = null;
  }
}

function stopPageDrag() {
  if (!pageDrag) return;
  endPageHover();
  clearInterval(pageDrag.timer);
  clearTimeout(pageDrag.watchdog);
  pageDrag = null;
}

// While a page drag is in flight, push the cursor to the window under it so that
// window can draw the insert cue. The cursor is read HERE for the same reason the
// tab layer reads it here: renderer screen coordinates inside a WebContentsView
// are offset by the window frame (docs/TABS-2B-DESIGN.md §2.3).
function pageDragTick() {
  if (!pageDrag) return;
  if (pageDrag.wc.isDestroyed()) return stopPageDrag();
  const src = Tabs.findDoc(pageDrag.wc);
  let point = null;
  try {
    point = screen.getCursorScreenPoint();
  } catch (_) {
    /* no cursor info → classifyPageDrop returns "none" and we just clear the cue */
  }
  const d = Tabs.classifyPageDrop(point, src ? src.tw : null, Tabs.pageDropTargets());
  // "self" is the shipped in-column reorder: not one byte of IPC, not one cue.
  if (d.action !== "send") return endPageHover();
  const wc = d.key.activeDocContents();
  if (!wc) return endPageHover();
  if (pageDrag.hoveredWc && pageDrag.hoveredWc !== wc) endPageHover();
  pageDrag.hoveredWc = wc;
  const at = Tabs.docViewLocalPoint(d.key.docViewScreenRect(), point);
  if (at) pageSend(wc, "pages:hover", at);
}

// The one path pages ever travel. `at` is a point in the target view's client
// coordinates (hand-thrown pages) or null (menu — append at the end, the same
// predictable v1 choice the tab layer made for a tab dropped into another window,
// docs/TABS-2B-DESIGN.md T8).
//
// Focus is deliberately NOT stolen: with COPY as the default the source document
// is still the one being worked on, and for a destination that is an inactive TAB
// switching to it would yank the user off the document they are reading. Both ends
// toast instead, so whichever window is being looked at reports what happened.
async function routePages(sourceWc, targetWc, { at, label } = {}) {
  if (!targetWc || targetWc.isDestroyed()) return { ok: false, reason: "no-target" };
  if (targetWc === sourceWc) return { ok: false, reason: "same-doc" };
  // Ask the destination FIRST. It is the only side that can say whether that point
  // is a real insert position, and asking costs milliseconds where exporting costs
  // seconds on a large document — so a drop landed in the wrong place must not make
  // the source grind through pdf-lib for nothing.
  const can = await askRenderer(targetWc, "pages:can-accept", { at: at || null }, PAGE_DROP_ASK_MS);
  if (!can || !can.ok) return { ok: false, reason: (can && can.block) || "busy" };
  const ex = await askRenderer(sourceWc, "pages:export", {}, PAGE_EXPORT_MS);
  if (!ex || !ex.ok || !ex.bytes) return { ok: false, reason: (ex && ex.reason) || "export-failed" };
  const got = await askRenderer(
    targetWc,
    "pages:receive",
    { bytes: ex.bytes, count: ex.count, from: ex.name || null, gap: can.gap },
    PAGE_INSERT_MS
  );
  if (!got || !got.ok) return { ok: false, reason: (got && got.reason) || "insert-failed" };
  return { ok: true, inserted: got.inserted || ex.count, target: label || null };
}

// A page drag started. Cheap on purpose: this fires for EVERY thumbnail drag,
// including the plain same-document reorder, so it may not do real work.
ipcMain.on("pages:drag-start", (e) => {
  stopPageDrag(); // a previous drag that never reported its end
  if (!Tabs.findDoc(e.sender)) return;
  pageDrag = { wc: e.sender, timer: null, watchdog: null, hoveredWc: null };
  pageDrag.timer = setInterval(pageDragTick, PAGE_HOVER_MS);
  pageDrag.watchdog = setTimeout(stopPageDrag, PAGE_DRAG_MAX_MS);
});

// A page drag finished. Returns what the drop meant so the SOURCE can report it
// and, for a Shift-move, delete its originals — only ever after ok:true.
ipcMain.handle("pages:drag-end", async (e) => {
  const mine = !!(pageDrag && pageDrag.wc === e.sender);
  // Stop chasing the cursor, but LEAVE THE CUE UP. It is pointing at exactly where
  // the pages are about to land, and taking it down before the insert finishes makes
  // the destination flicker — and, when its page column was spring-loaded open, snap
  // shut and re-open (P12). One hover-end goes out in the `finally` below instead.
  if (mine) {
    clearInterval(pageDrag.timer);
    clearTimeout(pageDrag.watchdog);
    pageDrag.timer = null;
    pageDrag.watchdog = null;
  }
  try {
    const src = Tabs.findDoc(e.sender);
    if (!mine || !src) return { ok: false, action: "none" };
    let point = null;
    try {
      point = screen.getCursorScreenPoint();
    } catch (_) {
      /* → "none": a drop we cannot place is a drop that does nothing */
    }
    const d = Tabs.classifyPageDrop(point, src.tw, Tabs.pageDropTargets());
    if (d.action !== "send") return { ok: false, action: d.action };
    const targetWc = d.key.activeDocContents();
    const at = Tabs.docViewLocalPoint(d.key.docViewScreenRect(), point);
    const res = await routePages(e.sender, targetWc, { at, label: Tabs.windowLabel(d.key) });
    return { action: "send", ...res };
  } finally {
    // Only ever tear down OUR drag: another window's drag may be in flight.
    if (mine) stopPageDrag();
  }
});

// Destinations for "Chuyển trang tới…". Eligibility is ASKED at menu-open time
// rather than remembered: whether a tab can take pages changes with every document
// opened and every annotation session started, and a stale "yes" here would offer
// a destination that then refuses (P13).
ipcMain.handle("pages:targets", async (e) => {
  if (!Tabs.findDoc(e.sender)) return [];
  const cands = Tabs.pageTargetTabs(e.sender);
  const replies = await Promise.all(
    cands.map((c) => askRenderer(c.wc, "pages:can-accept", { at: null }, PAGE_ASK_MS))
  );
  return cands.map((c, i) => {
    const r = replies[i];
    return {
      id: c.id,
      title: c.title,
      window: c.window,
      sameWindow: c.sameWindow,
      accepts: !!(r && r.ok),
      // No answer at all ⇒ that renderer is wedged or still loading. Say so rather
      // than inventing a reason the tab never gave.
      block: r ? r.block || null : "busy",
    };
  });
});

// "Chuyển trang tới <tab>" was picked. Unlike a dropped page this can address an
// INACTIVE tab, which is the whole point: two tabs in one window can never be
// drag targets for each other (SPEC-page-drag.md §4).
ipcMain.handle("pages:send-to", async (e, { tabId } = {}) => {
  if (!Tabs.findDoc(e.sender)) return { ok: false, reason: "no-source" };
  const found = Tabs.findTabById(tabId);
  if (!found || !found.tab.view) return { ok: false, reason: "no-target" };
  return routePages(e.sender, found.tab.view.webContents, { at: null, label: found.tab.title });
});

// ---- IPC: tab strip (shell.html) -----------------------------------------

// The ＋ button — open a new empty tab in the window that owns this strip.
ipcMain.on("tabs:new-tab", (e) => {
  const tw = Tabs.findByStrip(e.sender);
  if (tw) tw.createTab();
});

ipcMain.on("tabs:activate", (e, id) => {
  const tw = Tabs.findByStrip(e.sender);
  if (tw) tw.activateTab(id);
});

// A tab drag finished. The cursor position is read HERE, not in the strip: the
// screen coordinates a WebContentsView reports are offset by the window frame
// (measured; see docs/TABS-2B-DESIGN.md §2.3). Main then decides whether that
// drop was a reorder, a move into another window, or a tear-out.
ipcMain.on("tabs:drag-end", (e, { id, order } = {}) => {
  const tw = Tabs.findByStrip(e.sender);
  if (!tw) return;
  let point = null;
  try {
    point = screen.getCursorScreenPoint();
  } catch (_) {
    /* no cursor info → classifyDrop falls back to a plain reorder */
  }
  Tabs.handleDragEnd(tw, { id, order, point });
});

// Right-click on a tab. Built here rather than in the strip's HTML so it is a
// native menu, follows the app language, and can reach the other windows.
ipcMain.on("tabs:context-menu", (e, id) => {
  const tw = Tabs.findByStrip(e.sender);
  if (!tw || !tw.tabs.some((t) => t.id === id)) return;
  const L = MENU_STR[menuLang] || MENU_STR.vi;
  const others = Tabs.allWindows().filter((w) => w !== tw);

  const items = [
    { label: L.newTab, click: () => tw.createTab() },
    { type: "separator" },
    // Tearing out the only tab would just rebuild the window it came from.
    { label: L.tearOut, enabled: tw.tabs.length > 1, click: () => tw.tearOutTab(id, null) },
  ];
  if (others.length) {
    items.push({
      label: L.moveToWindow,
      submenu: others.map((w) => ({ label: Tabs.windowLabel(w), click: () => tw.moveTabTo(id, w) })),
    });
  }
  items.push({ type: "separator" }, { label: L.closeTab, click: () => tw.closeTab(id) });
  Menu.buildFromTemplate(items).popup();
});

// ✕ on a tab (or middle-click) — runs the same unsaved-changes guard as a window
// close, but only tears down that one tab (closing the window if it was last).
ipcMain.on("tabs:close", (e, id) => {
  const tw = Tabs.findByStrip(e.sender);
  if (tw) tw.closeTab(id);
});

// ---- read-only split-view panes ------------------------------------------
//
// Both handlers identify the pane by e.sender and nothing else: a pane never sends
// an id of its own, and main never sends it one (BI-55).

ipcMain.on("view:ready", (e) => {
  const found = Tabs.findViewPane(e.sender);
  if (found) found.tw.paneReady(e.sender);
});

ipcMain.on("view:close", (e) => {
  const found = Tabs.findViewPane(e.sender);
  if (found) found.tw.closeViewPaneByContents(e.sender);
});

// "Which document should this pane show?" — a NATIVE menu, built and acted on
// entirely in main. The pane asked a question; it never receives the list of open
// documents, so it cannot learn what else the user has open (BI-55). Eligibility is
// computed at menu-open time for the same reason pages:targets is (P13): what is
// open changes constantly, and a remembered list offers a tab that has since gone.
ipcMain.on("view:pick-source", (e) => {
  const found = Tabs.findViewPane(e.sender);
  if (!found) return;
  const { tw, pane } = found;
  const active = tw._active();
  const items = [];
  if (active && active.path) {
    items.push({
      label: "Cùng tài liệu khung chính",
      type: "checkbox",
      checked: !!(pane.path && Tabs.samePath(pane.path, active.path)),
      click: () => tw.setPaneSource(pane, active.path),
    });
  }
  // Every OTHER saved tab of this window. A tab that has never been saved has no
  // path, and a pane reads from disk by design (see sendFileToPane) — so offering
  // it would be offering a file that does not exist yet.
  const others = tw.tabs.filter((t) => t.path && !(active && active.path && Tabs.samePath(t.path, active.path)));
  if (others.length) {
    if (items.length) items.push({ type: "separator" });
    for (const t of others) {
      items.push({
        label: t.title || path.basename(t.path),
        type: "checkbox",
        checked: !!(pane.path && Tabs.samePath(pane.path, t.path)),
        click: () => tw.setPaneSource(pane, t.path),
      });
    }
  }
  if (items.length) items.push({ type: "separator" });
  items.push({
    label: "Mở file khác…",
    click: async () => {
      try {
        const res = await dialog.showOpenDialog({
          title: "Chọn PDF cho khung xem",
          properties: ["openFile"],
          filters: [{ name: "PDF", extensions: ["pdf"] }],
          ...(await openDefault("open-pdf")),
        });
        if (res.canceled || !res.filePaths.length) return;
        rememberDir("open-pdf", res.filePaths);
        // The window may have been closed while the dialog was up.
        if (!Tabs.findViewPane(e.sender)) return;
        tw.setPaneSource(pane, res.filePaths[0]);
      } catch (_) {
        /* cancelled or no window — nothing to report */
      }
    },
  });
  Menu.buildFromTemplate(items).popup();
});

// "Sửa file này" — the escape hatch that stops a read-only pane from being a dead
// end (§4.7). One click, and the document the user is reading on the right becomes
// the one they are editing on the left; the pane takes over whatever the editable
// pane was showing, so nothing disappears from the screen.
ipcMain.on("view:edit-this", (e) => {
  const found = Tabs.findViewPane(e.sender);
  if (!found || !found.pane.path) return;
  const { tw, pane } = found;
  const want = pane.path;
  const active = tw._active();
  const prev = active && active.path ? active.path : null;
  if (prev && Tabs.samePath(prev, want)) return; // already the one being edited
  const tab = tw.tabs.find((t) => t.path && Tabs.samePath(t.path, want));
  // Already open as a tab → just switch to it. Otherwise open it as one, which
  // goes through the ordinary tab path (undo, autosave, recovery all included).
  if (tab) tw.activateTab(tab.id);
  else tw.createTab({ openPath: want });
  // The swap: the pane picks up the document that just left the editable pane, so
  // the two files stay side by side instead of one of them vanishing.
  if (prev) tw.setPaneSource(pane, prev);
});

// ---- split view: the tab strip's ◫ button and divider drag ----------------

ipcMain.on("split:toggle", (e) => {
  const tw = Tabs.findByStrip(e.sender);
  if (tw) toggleSplit(tw);
});

// Fires on every frame of a divider drag. Main owns the window's shape (BI-22):
// the strip proposes fractions, tabs.js clamps them against the measured minimum
// pane widths and echoes back the geometry it actually used.
ipcMain.on("split:ratios", (e, ratios) => {
  const tw = Tabs.findByStrip(e.sender);
  if (tw) tw.setPaneRatios(ratios);
});

// A document renderer reporting its tab title / dirty state (see setTabMeta in
// preload.js). e.sender is that tab's view webContents.
ipcMain.on("tab:meta", (e, meta) => {
  const found = Tabs.findDoc(e.sender);
  if (found) found.tw.setMeta(e.sender, meta);
});

// Open PDF paths as new tabs in the window that asked (menu/toolbar Open, or a
// drop onto a tab that already holds a document). fillCurrent loads the first
// path into the asking tab when it's still empty, instead of leaving it blank.
ipcMain.handle("tabs:open-paths", (e, { paths, fillCurrent } = {}) => {
  const found = Tabs.findDoc(e.sender);
  const tw = found ? found.tw : Tabs.focusedTabbedWindow();
  if (!tw || !Array.isArray(paths) || !paths.length) return false;
  // The placement decision is pure and tested (Tabs.planOpen, BI-8 + BI-35);
  // this handler only carries it out.
  const plan = Tabs.planOpen(paths, { fillCurrent, openIn: Prefs.getOpenIn() });
  if (plan.fill) sendFileToView(e.sender, plan.fill);
  for (const p of plan.sameWindow) tw.createTab({ openPath: p });
  if (plan.newWindow.length) {
    // One new window for the whole batch — the rest ride along as its tabs.
    const nw = Tabs.createTabbedWindow(plan.newWindow[0]);
    for (let i = 1; i < plan.newWindow.length; i++) nw.createTab({ openPath: plan.newWindow[i] });
  }
  return true;
});

// ---- IPC: unsaved-changes close guard ------------------------------------

// Native Save / Don't save / Cancel dialog for a window closing with unsaved
// changes. Labels follow the in-app language. Returns 0=save, 1=don't save,
// 2=cancel (also the value on any failure, so an error never force-closes).
ipcMain.handle("window:confirm-close", async (e) => {
  const win = senderWindow(e);
  const dl =
    menuLang === "en"
      ? { buttons: ["Save", "Don't Save", "Cancel"], message: "You have unsaved changes.", detail: "Do you want to save them before closing?" }
      : { buttons: ["Lưu", "Không lưu", "Huỷ"], message: "Tài liệu có thay đổi chưa lưu.", detail: "Bạn có muốn lưu trước khi đóng không?" };
  try {
    const res = await dialog.showMessageBox(win, {
      type: "warning",
      buttons: dl.buttons,
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      title: "Nabu PDF",
      message: dl.message,
      detail: dl.detail,
    });
    return res.response;
  } catch (_) {
    return 2; // treat any failure as Cancel — never lose data by force-closing
  }
});

// The document renderer has decided its tab may close — resolve the pending
// close request (see TabbedWindow._requestClose), which tears that tab down
// (and closes the window if it was the last tab).
ipcMain.handle("window:force-close", (e) => {
  const found = Tabs.findDoc(e.sender);
  if (found) found.tw._resolveClose(found.tab.id, true);
  return true;
});

// The document renderer cancelled its close (user chose "Huỷ", or aborted a Save
// As) — resolve the pending close as "cancel" so a whole-window close aborts
// cleanly instead of hanging waiting for a decision.
ipcMain.handle("window:close-cancelled", (e) => {
  const found = Tabs.findDoc(e.sender);
  if (found) found.tw._resolveClose(found.tab.id, false);
  return true;
});

// ---- IPC: crash recovery (AutoRecover-style snapshots) -------------------
//
// Snapshots live under userData/recovery/<docId>/{autosave.pdf, manifest.json}.
// A clean session (save or confirmed close) clears its slot, so whatever survives
// to the next launch is a crash/power-loss remnant that recovery:scan surfaces.

const recoveryDir = () => path.join(app.getPath("userData"), "recovery");
// docId is a renderer-generated UUID; hard-sanitise anyway so it can only ever
// name a direct child of the recovery folder (no traversal).
const sanitizeId = (id) => String(id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128);
const RECOVERY_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000; // prune snapshots older than 2 weeks
let recoveryScanDone = false; // only the first window per launch consumes orphans

// Is there anything for the recovery prompt to offer? Asked at launch, before any
// renderer exists, to decide whether a restored session needs an empty tab for
// that prompt to live in. Deliberately cheap and non-destructive: it does not
// prune, parse or consume anything — recovery:scan still owns all of that.
function hasRecoveryOrphans() {
  try {
    const base = recoveryDir();
    if (!fs.existsSync(base)) return false;
    return fs.readdirSync(base).some((id) => fs.existsSync(path.join(base, id, "autosave.pdf")));
  } catch (_) {
    return false;
  }
}

// BI-74 + BI-137 — dọn khe phục hồi TRƯỚC khi ghi bản mới, dùng cho `recovery:save` với `scrub:true` (ẩn trang bằng
// mật khẩu). Ghi nguyên tử giữ bản CŨ tới phút chót — đúng thứ BI-74 cần xoá (bản rõ trước khi ẩn) — nên ở chế độ này
// phải XOÁ `autosave.pdf` cũ và mọi `*.nabu-tmp` còn sót (có thể chứa bản rõ dở dang) rồi mới ghi. Ghi lỗi sau đó ⇒
// khe TRỐNG, không phải khe còn bản rõ: thà mất bản phục hồi còn hơn để lộ trang đã ẩn. Trả false nếu có file không xoá
// được (bị khoá) — người gọi vẫn ghi tiếp, đúng như hành vi trước BI-137 (mở "w" cũng hỏng khi file bị khoá).
async function scrubRecoverySlot(dir) {
  let ok = true;
  let names = [];
  try {
    names = await fs.promises.readdir(dir);
  } catch (_) {
    return true; // chưa có thư mục = chưa có gì để dọn
  }
  for (const f of names) {
    if (f !== "autosave.pdf" && !f.endsWith(AtomicWrite.TMP_SUFFIX)) continue;
    try {
      await fs.promises.unlink(path.join(dir, f));
    } catch (e) {
      if (!e || e.code !== "ENOENT") ok = false;
    }
  }
  return ok;
}

// ---- IPC: session restore setting ----------------------------------------

ipcMain.handle("session:get-restore", () => Session.isEnabled());
ipcMain.handle("session:set-restore", (_e, on) => Session.setEnabled(on));

// ---- IPC: main-side preferences ------------------------------------------

// "Mở file mới trong: Tab mới / Cửa sổ mới". Both handlers return the value
// actually stored, so the Settings dialog shows what main will really do rather
// than what the renderer asked for (setOpenIn rejects anything off the list —
// this crosses a process boundary, so the value is untrusted input).
ipcMain.handle("prefs:get-open-in", () => Prefs.getOpenIn());
ipcMain.handle("prefs:set-open-in", (_e, v) => Prefs.setOpenIn(v));

// ---- IPC: chữ ký lưu sẵn (saved signatures, v0.2.72) ---------------------
//
// The store and its rules live in src/signatures.js (node-tested, `npm run
// test:sig`); this is only the Electron half: DPAPI via safeStorage, a REAL PNG
// decode via nativeImage, and a broadcast so every tab's menu is current.
//
// Created lazily: safeStorage answers isEncryptionAvailable() reliably only
// after `ready`, and no renderer can call in before then.
let sigStore = null;
function sigs() {
  if (!sigStore) {
    sigStore = Signatures.createStore({
      file: path.join(app.getPath("userData"), "signatures.bin"),
      fs,
      crypto: {
        available: () => {
          try {
            return safeStorage.isEncryptionAvailable();
          } catch (_) {
            return false;
          }
        },
        encrypt: (str) => safeStorage.encryptString(str),
        decrypt: (buf) => safeStorage.decryptString(buf),
      },
      // The renderer already produced this PNG from a canvas, but it crosses a process
      // boundary: decode it for real, and bound its pixel size, before it is stored.
      checkPng: (buf) => {
        try {
          const img = nativeImage.createFromBuffer(buf);
          if (img.isEmpty()) return { ok: false };
          const { width, height } = img.getSize();
          return { ok: width > 0 && height > 0 && width <= 4096 && height <= 4096, w: width, h: height };
        } catch (_) {
          return { ok: false };
        }
      },
    });
  }
  return sigStore;
}
function sigChanged(res) {
  if (res && res.ok && !res.unchanged) {
    for (const wc of Tabs.allDocContents()) wc.send("sig:changed");
  }
  return res;
}
const sigSafe = (fn) => {
  try {
    return fn();
  } catch (err) {
    return { ok: false, reason: "error", detail: String((err && err.message) || err) };
  }
};
ipcMain.handle("sig:list", () => sigSafe(() => sigs().list()));
ipcMain.handle("sig:add", (_e, p) => sigSafe(() => sigChanged(sigs().add(p))));
ipcMain.handle("sig:rename", (_e, p) => sigSafe(() => sigChanged(sigs().rename(p && p.id, p && p.name))));
ipcMain.handle("sig:remove", (_e, id) => sigSafe(() => sigChanged(sigs().remove(id))));
ipcMain.handle("sig:set-width", (_e, p) => sigSafe(() => sigChanged(sigs().setWidth(p && p.id, p && p.wPt))));
ipcMain.handle("sig:reset", () => sigSafe(() => sigChanged(sigs().reset())));

// BI-137: cả hai file ghi NGUYÊN TỬ (tạm + fsync + đổi tên). Trước đây `writeFile` cắt cụt `autosave.pdf` rồi mới ghi, nên một
// cú sập giữa lúc autosave phá chính bản phục hồi cũ — đúng lúc cần nó. THỨ TỰ: PDF trước (thứ đáng giá), manifest sau (chỉ là
// nhãn: tên/đường dẫn/giờ). Sập giữa hai lần ghi ⇒ PDF mới + manifest cũ (nhãn cũ vài chục giây) — vô hại; lần đầu thì có PDF
// mà chưa có manifest — `recovery:scan`/`read` chịu được (xem bên dưới). Manifest ghi lỗi KHÔNG làm hỏng việc lưu PDF.
// `scrub:true` (ẩn trang — BI-74): xoá bản cũ trước, xem scrubRecoverySlot.
ipcMain.handle("recovery:save", async (_e, { docId, bytes, name, srcPath, scrub } = {}) => {
  try {
    const id = sanitizeId(docId);
    if (!id || !bytes) return { saved: false };
    const dir = path.join(recoveryDir(), id);
    await fs.promises.mkdir(dir, { recursive: true });
    if (scrub) await scrubRecoverySlot(dir);
    await AtomicWrite.writeFileAtomic(path.join(dir, "autosave.pdf"), asWritable(bytes));
    const manifest = { docId: id, name: name || "document.pdf", srcPath: srcPath || null, savedAt: Date.now(), version: app.getVersion() };
    try {
      await AtomicWrite.writeFileAtomic(path.join(dir, "manifest.json"), Buffer.from(JSON.stringify(manifest)));
    } catch (_) {
      /* nhãn không quan trọng bằng bản PDF đã nằm an toàn trên đĩa */
    }
    return { saved: true };
  } catch (err) {
    return { saved: false, error: String((err && err.message) || err) };
  }
});

ipcMain.handle("recovery:clear", async (_e, docId) => {
  try {
    const id = sanitizeId(docId);
    if (!id) return false;
    await fs.promises.rm(path.join(recoveryDir(), id), { recursive: true, force: true });
    return true;
  } catch (_) {
    return false;
  }
});

ipcMain.handle("recovery:scan", async () => {
  try {
    if (recoveryScanDone) return []; // one prompt per launch, from the first asker
    recoveryScanDone = true;
    const base = recoveryDir();
    if (!fs.existsSync(base)) return [];
    const out = [];
    for (const id of await fs.promises.readdir(base)) {
      const dir = path.join(base, id);
      try {
        let st = null;
        try {
          st = await fs.promises.stat(path.join(dir, "autosave.pdf"));
        } catch (_) {}
        if (!st) {
          // BI-137: thư mục KHÔNG có bản PDF hoàn chỉnh (autosave đầu tiên bị giết giữa chừng chỉ để lại *.nabu-tmp, hoặc chỉ có
          // manifest) thì không có gì để đề nghị — nhưng cũng đừng để nó nằm đó mãi: quá hạn thì xoá.
          try {
            const ds = await fs.promises.stat(dir);
            if (Date.now() - ds.mtimeMs > RECOVERY_MAX_AGE_MS) await fs.promises.rm(dir, { recursive: true, force: true });
          } catch (_) {}
          continue;
        }
        // BI-137: có PDF mà thiếu/hỏng manifest (sập đúng giữa hai lần ghi của lần lưu đầu) VẪN phải được đề nghị — dữ liệu quý
        // là PDF; nhãn lấy mặc định, giờ lấy từ mtime của chính file.
        let mf = null;
        try {
          mf = JSON.parse(await fs.promises.readFile(path.join(dir, "manifest.json"), "utf8"));
        } catch (_) {}
        if (!mf || typeof mf !== "object") mf = {};
        const savedAt = mf.savedAt || Math.floor(st.mtimeMs);
        // Prune stale remnants so the folder can't grow without bound.
        if (savedAt && Date.now() - savedAt > RECOVERY_MAX_AGE_MS) {
          await fs.promises.rm(dir, { recursive: true, force: true });
          continue;
        }
        out.push({ docId: id, name: mf.name || "document.pdf", srcPath: mf.srcPath || null, savedAt });
      } catch (_) {
        /* skip a broken/half-written entry */
      }
    }
    out.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
    return out;
  } catch (_) {
    return [];
  }
});

ipcMain.handle("recovery:read", async (_e, docId) => {
  try {
    const id = sanitizeId(docId);
    const dir = path.join(recoveryDir(), id);
    const bytes = await fs.promises.readFile(path.join(dir, "autosave.pdf"));
    // BI-137: manifest thiếu/hỏng không được làm mất bản PDF (xem recovery:scan).
    let mf = null;
    try {
      mf = JSON.parse(await fs.promises.readFile(path.join(dir, "manifest.json"), "utf8"));
    } catch (_) {}
    if (!mf || typeof mf !== "object") mf = {};
    return { ok: true, bytes, name: mf.name || "document.pdf", srcPath: mf.srcPath || null };
  } catch (_) {
    return { ok: false };
  }
});

// ---- shutdown ------------------------------------------------------------

app.on("window-all-closed", () => {
  stopSidecar(sidecar);
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  // Quit from the menu / Ctrl+Q: the windows are all still standing, so this is
  // the last honest look at what was open. (When the quit comes from closing the
  // final window instead, there is nothing left to snapshot and TabbedWindow has
  // already frozen the file — hence the guard.)
  if (Tabs.count()) Session.saveNow();
  Session.cancel();
  appQuitting = true; // let windows close without the per-window guard blocking quit
  stopSidecar(sidecar);
});
