"use strict";

/**
 * Nabu PDF — renderer (Phase 1: PDF core).
 *
 * Pure renderer-side PDF work (DESIGN D5): pdf.js renders, pdf-lib edits. The
 * canonical document is `state.bytes` (Uint8Array); every structural op rebuilds
 * those bytes with pdf-lib and re-renders. The OCR sidecar is only touched for
 * the OCR action and may be unavailable — PDF features never depend on it.
 *
 * Globals (vendored, offline): pdfjsLib (pdf.js v3 UMD), PDFLib (pdf-lib UMD).
 */

const $ = (id) => document.getElementById(id);

const pdfjsLib = window.pdfjsLib;
const { PDFDocument, degrees } = window.PDFLib;
pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";

const state = {
  bytes: null, // Uint8Array — canonical PDF
  name: "document.pdf",
  path: null, // full filesystem path of the open file (null = unsaved / drag-drop)
  pdf: null, // pdfjs document proxy
  numPages: 0,
  scale: 1.0, // viewer zoom (1.0 = 100%)
  selected: new Set(), // selected page indices (0-based, current order)
  lastClicked: null,
  dragSrc: null,
  dirty: false, // true when the canonical bytes have changed since the last real save
  docId: null, // per-open-document id keying its crash-recovery snapshot slot
  // 0-based indices of the "trang ẩn" placeholder pages in the CURRENT document order.
  // Refreshed by scanVaultPages() on every renderAll, which is cheap because it only
  // parses when PageVault.looksLikeVaultFile says the file has one at all.
  vaultPages: new Set(),
  // BI-146: kết quả quét "file trên ĐĨA ở đường dẫn này có mấy chữ ký" lần sửa gần nhất —
  // { docId, path, count } hoặc null. Chỉ để vẽ chip ở thanh trạng thái; không quyết định gì về việc ghi.
  // (Đặt TRƯỚC `contentRemoved`: test BI-130 ghim `contentRemoved: false,` là mục cuối của state.)
  signedInfo: null,
  // BI-130: đã có thao tác XOÁ NỘI DUNG THẬT trong phiên này (redaction, ẩn trang, hoặc bản khôi phục
  // mà ta không biết đã làm gì). Chỉ tăng trong một tài liệu; loadBytes đặt lại. Khi true, "Lưu" lên một
  // file đã ký KHÔNG được đề nghị ghi nối (giữ mãi byte cũ) — xem saveDoc / file:write-pdf.
  contentRemoved: false,
};

// Find-in-document state. `docItems` caches each page's text runs (str + folded
// + geometry) so re-searching is instant; it's keyed to the loaded pdf so a
// reload/edit rebuilds it. `matches` is a flat, reading-order list.
const search = {
  query: "",
  docItems: null,
  docToken: null,
  // The index build in flight, `{ pdf, promise }`. Without it every keystroke that
  // arrived before the first build finished started ANOTHER full-document
  // getTextContent pass (R6).
  indexJob: null,
  // Bumped by every runSearch/closeFind; a search that finds it changed after an await
  // has been superseded and must not write its results over the newer one's.
  seq: 0,
  matches: [],
  current: -1,
};

const sidecar = { state: "starting", base: null, token: null };

// fetch() against the sidecar, carrying the per-launch auth token. Use this for
// every sidecar call so requests aren't rejected with 401.
function sidecarFetch(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (sidecar.token) headers["X-Sidecar-Token"] = sidecar.token;
  return fetch(sidecar.base + path, { ...opts, headers });
}

// Mã nhận dạng một việc dài đang chạy ở sidecar, để còn gọi lại mà hủy (BI-126).
// `file://` dưới sandbox LÀ secure context nên randomUUID có thật (đo ở page-vault.js);
// nhánh dự phòng chỉ để mã này không bao giờ là chỗ làm hỏng một thao tác.
function newJobId() {
  const c = window.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return "job-" + Date.now() + "-" + Math.random().toString(16).slice(2);
}

// ---- small UI helpers ----------------------------------------------------

let toastTimer;
function toast(msg, kind = "", action = null) {
  const t = $("toast");
  t.textContent = msg;
  t.className = "toast " + kind;
  // Optional single action. Added for the cross-document page copy, whose toast
  // offers "Xoá khỏi bản gốc" — the one-click route into a move for a user who
  // never learned the Shift modifier (docs/SPEC-page-drag.md §9.2). Rebuilt from
  // scratch on every call (textContent above wiped the previous one, so there is no
  // stale handler to leak) and given a longer life, because 3.6s is not enough to
  // notice a button and reach it.
  if (action && action.label && typeof action.onClick === "function") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "toast-action";
    btn.textContent = action.label;
    btn.addEventListener("click", () => {
      clearTimeout(toastTimer);
      t.hidden = true;
      action.onClick();
    });
    t.appendChild(btn);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), action ? 9000 : 3600);
}
// Lớp phủ "đang xử lý". `onCancel` là TÙY CHỌN và mặc định không có (BI-126):
// ~49 chỗ gọi showOverlay, phần lớn là việc chạy trong renderer không dừng giữa
// chừng được, nên nút Hủy chỉ hiện cho thao tác nào thật sự hủy được. Một nút bấm
// vào không làm gì còn tệ hơn là không có nút.
//
// Handler dựng lại mỗi lần gọi, và gỡ hẳn ở hideOverlay: một lớp phủ dùng chung mà
// còn giữ handler của thao tác trước thì cái bấm kế tiếp đi hủy nhầm việc khác —
// đúng kiểu lỗi mà #confirm-modal đã vấp một lần (xem uiConfirm).
function showOverlay(msg, onCancel) {
  setOverlayMsg(msg);
  const btn = $("overlay-cancel");
  btn.onclick = null;
  btn.disabled = false;
  btn.hidden = typeof onCancel !== "function";
  if (!btn.hidden) {
    btn.onclick = () => {
      // Khoá ngay: cái bấm thứ hai không có việc gì để làm, và nó phải NHÌN THẤY
      // là mình đã được ghi nhận.
      btn.disabled = true;
      onCancel();
    };
  }
  $("overlay").hidden = false;
}
// Đổi riêng dòng chữ, giữ nguyên nút. Dùng khi đã bấm Hủy: showOverlay(msg) lúc đó
// sẽ bật lại nút vừa khoá.
function setOverlayMsg(msg) {
  $("overlay-msg").textContent = msg || "Đang xử lý…";
}
function hideOverlay() {
  $("overlay").hidden = true;
  const btn = $("overlay-cancel");
  btn.hidden = true;
  btn.onclick = null;
}
// Non-blocking confirm dialog — the drop-in replacement for window.confirm().
// The native confirm() blocks Electron's renderer thread for as long as it is
// open AND, when dismissed, blurs the window: document.hasFocus() goes false and
// stays false, so the next textarea we .focus() shows no caret (the annotation
// text-box "no cursor after Hủy bỏ" bug). This in-DOM modal never touches OS
// focus and never blocks. Returns a Promise<boolean> (true = OK/Enter).
// Resolves `true` (ok) or `false` (cancel / Esc / backdrop / ✕) — and, ONLY when the
// caller passes `thirdText`, the string `"third"` for that extra button. Callers that
// don't ask for one can never receive it, so every long-standing `if (!ok)` still reads
// exactly as before.
function uiConfirm(message, opts) {
  const { okText = "OK", cancelText = "Hủy", title = "Xác nhận", thirdText = null } = opts || {};
  return new Promise((resolve) => {
    const modal = $("confirm-modal");
    const okBtn = $("confirm-ok");
    const cancelBtn = $("confirm-cancel");
    const thirdBtn = $("confirm-third");
    $("confirm-title").textContent = title;
    $("confirm-msg").textContent = message || "";
    okBtn.textContent = okText;
    cancelBtn.textContent = cancelText;
    // Opt-in per call, so it has to be re-hidden on EVERY open: one dialog is reused for
    // every confirm in the app, and a leftover third button would show up on the next
    // plain yes/no question wired to nothing the caller expects.
    thirdBtn.hidden = !thirdText;
    if (thirdText) thirdBtn.textContent = thirdText;
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      modal.hidden = true;
      thirdBtn.hidden = true;
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      thirdBtn.removeEventListener("click", onThird);
      document.removeEventListener("keydown", onKey, true);
      resolve(val);
    };
    const onOk = () => finish(true);
    const onCancel = () => finish(false);
    // No keyboard shortcut on purpose: Enter/Esc already mean ok/cancel, and the third
    // choice is the destructive one — it should cost a deliberate click.
    const onThird = () => finish("third");
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }
      else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); finish(true); }
    };
    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
    thirdBtn.addEventListener("click", onThird);
    document.addEventListener("keydown", onKey, true);
    modal.hidden = false;
    okBtn.focus();
  });
}
window.uiConfirm = uiConfirm; // shared with editor.js / text-edit.js (same window scope)
function toU8(d) {
  return d instanceof Uint8Array ? d : new Uint8Array(d);
}
function baseName(n) {
  return (n || "document.pdf").replace(/\.pdf$/i, "");
}
function withTimeout(promise, ms, msg) {
  return Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms)),
  ]);
}

// ---- undo / redo ---------------------------------------------------------
// Document-level history: each entry snapshots the canonical bytes (+ name/path)
// before a mutating op (rotate/delete/merge/insert/reorder/edit-bake/form/
// text-edit). Annotation edits while in edit mode aren't individually undoable;
// they collapse into one history step when baked. Snapshots are full copies —
// fine for a desktop app; capped at HISTORY_LIMIT to bound memory.
const HISTORY_LIMIT = 30;
// Second, INDEPENDENT cap — by total bytes. HISTORY_LIMIT alone bounds the step
// COUNT, not the memory: each snapshot is a full copy, so 30 steps on a 128 MB
// scan is ~3.8 GB in one tab (and every tab is its own renderer process). This
// budget is what actually keeps a heavy document from eating the machine; for
// ordinary files (<~17 MB) it never kicks in and undo depth stays the full 30.
const HISTORY_BYTES_BUDGET = 512 * 1024 * 1024;
const history = { undo: [], redo: [] };

function snapshot() {
  return {
    bytes: state.bytes ? state.bytes.slice() : null,
    name: state.name,
    path: state.path,
  };
}
function resetHistory() {
  history.undo.length = 0;
  history.redo.length = 0;
  updateUndoRedo();
}
function historyBytes() {
  let n = 0;
  for (const s of history.undo) n += s.bytes ? s.bytes.length : 0;
  for (const s of history.redo) n += s.bytes ? s.bytes.length : 0;
  return n;
}
// Drop the OLDEST steps until the history fits HISTORY_BYTES_BUDGET. Always keeps
// at least one undo step, so Ctrl+Z is never a no-op straight after an edit even
// when a single snapshot is bigger than the whole budget.
function trimHistoryToBudget() {
  while (history.undo.length > 1 && historyBytes() > HISTORY_BYTES_BUDGET) history.undo.shift();
  while (history.redo.length && historyBytes() > HISTORY_BYTES_BUDGET) history.redo.shift();
}
// Call BEFORE mutating state.bytes. Captures the pre-op document.
function pushUndo() {
  if (!state.bytes) return;
  history.undo.push(snapshot());
  if (history.undo.length > HISTORY_LIMIT) history.undo.shift();
  history.redo.length = 0;
  trimHistoryToBudget();
  updateUndoRedo();
  // Every canonical-bytes mutation routes through here → the document now has
  // changes not yet written to its real file; flag it and schedule a background
  // recovery snapshot (see autosave below).
  markDirty();
}
// The ONE entry point for a NEW edit that replaces the document (G4, docs/REVIEW-2026-10-01).
// The write protocol - pushUndo() BEFORE the bytes move (BI-3), then the bytes, then the
// selection, then the render - used to live only in each writer's head (`test:bytes` lists
// them). Existing writers are NOT migrated: each is a change on the user's data path and
// moves, one commit + probe at a time, only when something else already touches it.
//
// `bytes` is the FINISHED document, so everything that can throw (load, edit, save) has
// already happened and nothing can fail between the undo step and the write. The old
// shape - pushUndo(); try { load; edit; save } - leaves a phantom undo step on a failure.
//
//   select      indices to select ([] clears); undefined leaves the selection alone
//   lastClicked likewise
//   render      false when the caller repaints itself (the annotation editor does)
//
// NOT for a write that must not be undoable (hiding a page: BI-74 drops the history and
// rewrites the recovery slot - see hidePagesWithPassword) or for one that replaces the
// whole timeline (loadBytes, restoreSnapshot). Those stay explicit and are the "exempt"
// entries of `test:bytes`.
async function commitBytes(bytes, { select, lastClicked, render = true } = {}) {
  if (!state.bytes) throw new Error("commitBytes: no document is open");
  if (!(bytes instanceof Uint8Array) || !bytes.length) throw new Error("commitBytes: bytes must be a non-empty Uint8Array");
  pushUndo();
  state.bytes = bytes;
  if (select !== undefined) state.selected = new Set(select);
  if (lastClicked !== undefined) state.lastClicked = lastClicked;
  if (render) await renderAll();
}
async function restoreSnapshot(s) {
  state.bytes = s.bytes;
  state.name = s.name;
  state.path = s.path;
  state.selected.clear();
  state.lastClicked = null;
  if (window.Editor) window.Editor.reset();
  if (window.TextEdit) window.TextEdit.reset();
  await renderAll();
  renderBreadcrumb();
  updateUndoRedo();
}
async function undo() {
  if (!history.undo.length) return;
  history.redo.push(snapshot());
  await restoreSnapshot(history.undo.pop());
  toast("Đã hoàn tác.", "");
}
async function redo() {
  if (!history.redo.length) return;
  history.undo.push(snapshot());
  await restoreSnapshot(history.redo.pop());
  toast("Đã làm lại.", "");
}
function updateUndoRedo() {
  const u = $("btn-undo");
  const r = $("btn-redo");
  if (u) u.disabled = !history.undo.length;
  if (r) r.disabled = !history.redo.length;
}

// Expose pushUndo so the editor / text-edit modules (separate scripts that also
// reassign state.bytes) record a history step before their own mutations.
//
// NOT `window.History`: that name is the DOM's own History constructor, so it is
// always truthy — `if (window.History)` was a guard that could never fail, and a
// typo'd or missing export would have surfaced as a TypeError inside a try/catch
// (the edit silently not applying) instead of a skipped call. BI-14 in
// docs/REGRESSION-GUARD.md is about exactly this class of silent break.
window.DocHistory = { pushUndo, commitBytes };

// ---- unsaved-changes tracking + crash recovery ---------------------------
//
// Three problems, one safety net (Word-style AutoRecover):
//   1. power loss / OS reset   2. app crash   3. forgot to save + closed
// (1)+(2): a background snapshot of the canonical bytes is written to a private
// recovery folder; a session that ends cleanly (save or a confirmed close) clears
// it, so anything left behind on the next launch is a crash remnant we can offer
// to restore. (3): closing a window with unsaved changes prompts Save/Don't/Cancel,
// and opening another file over an unsaved one asks first.
//
// v1 snapshots only the CANONICAL bytes (everything already "Áp dụng"/structural).
// Overlay annotations not yet applied are transient (like an open textarea) and are
// not captured — same contract as the text/label inline editors.

const AUTOSAVE_INTERVAL_MS = 120000; // periodic snapshot cadence while dirty
const AUTOSAVE_DEBOUNCE_MS = 15000; // quick snapshot this long after the last edit
let autosaveDebounceTimer = null;
let lastAutosaveLen = -1; // byte length of the last snapshot (cheap "changed?" guard)

// True when there is work that would be lost on close: canonical bytes changed
// since the last real save, OR the overlay editor holds un-applied annotations.
function docHasUnsavedChanges() {
  return (
    !!state.dirty ||
    !!(window.Editor && window.Editor.active && window.Editor.hasUnsaved && window.Editor.hasUnsaved()) ||
    !!(window.Takeoff && window.Takeoff.pending) // điểm đếm đã đánh dấu mà chưa ghi (BI-152)
  );
}

function updateDirtyIndicator() {
  // A leading dot on the window title is the unobtrusive "unsaved" cue; the app
  // name stays visible after the filename.
  const dot = state.dirty ? "● " : "";
  document.title = state.bytes ? `${dot}${state.name || "document.pdf"} — Nabu PDF` : "Nabu PDF";
  // Mirror this tab's label + unsaved state onto the window's tab strip.
  if (window.desktop && window.desktop.setTabMeta) {
    window.desktop.setTabMeta({
      title: state.bytes ? state.name || "document.pdf" : "Trang mới",
      dirty: !!state.dirty,
      // Lets main remember this tab for the next launch. A document with no path
      // (new / never saved) reports null and is simply not part of the session.
      path: state.path || null,
    });
  }
}

// ---- BI-146: cảnh báo lúc BẮT ĐẦU sửa một file đã ký ----
//
// Trước đây app chỉ hỏi lúc LƯU/KÝ (BI-127/130/132): người dùng sửa cả buổi rồi mới biết file có chữ ký. Giờ, lần đầu tài liệu
// chuyển sạch → bẩn, ta hỏi main "file Ở ĐƯỜNG DẪN NÀY trên đĩa có mấy chữ ký?" (cùng nguồn sự thật với cổng lúc Lưu) và, nếu có,
// bật chip ở thanh trạng thái (tiền lệ `#sb-vault`). KHÔNG chặn, KHÔNG đụng đường sửa nào: `pushUndo` phải đồng bộ (BI-3) nên không
// thể `await` một hộp thoại ở đó; chip là việc không chặn, bắn-và-quên, không bao giờ ném.
//   · Vì sao chip mà không phải toast: toast chỉ sống 3,6 s và bị đè bởi toast kết quả của chính thao tác sửa (vd. "Đã chèn N trang",
//     hiện SAU khi vẽ lại); chip ở lại suốt lúc tài liệu còn bẩn.
//   · Chỉ hỏi ở lần chuyển sạch→bẩn (không phải mỗi lần sửa); sau khi lưu (sạch) chip tắt, sửa lại thì hỏi LẠI vì đĩa có thể đã đổi
//     (vd. đã ghi đè làm mất chữ ký ⇒ lần quét sau cho 0 và chip không còn nói sai).
//   · Tài liệu chưa có đường dẫn (mới/chưa lưu) không có gì trên đĩa để bảo vệ ⇒ không hỏi.
let signedScanSeq = 0;
// Hàm thuần của trạng thái: chip phải hiện không, và chữ gì.
function signedChipFor(s) {
  const info = s && s.signedInfo;
  if (!s || !s.dirty || !info || !(info.count > 0) || info.docId !== s.docId || info.path !== s.path) {
    return { hidden: true, text: "", title: "" };
  }
  return {
    hidden: false,
    text: t("⚠ Đang sửa file đã ký ({n} chữ ký)", { n: info.count }),
    title: t("File trên đĩa đang có {n} chữ ký số. Khi lưu, ứng dụng sẽ hỏi cách xử lý: «Lưu nối thêm» giữ nguyên bản đã ký (trình đọc PDF vẫn có thể báo chữ ký không hợp lệ); ghi đè sẽ làm mất chữ ký. Chưa lưu thì vẫn hoàn tác được (Ctrl+Z).", { n: info.count }),
  };
}
async function checkSignedOnEdit() {
  const docId = state.docId;
  const p = state.path;
  if (!docId || !p || !window.desktop || typeof window.desktop.signedScan !== "function") return;
  const seq = ++signedScanSeq;
  let r;
  try {
    r = await window.desktop.signedScan(p);
  } catch (_) {
    return; // lời nhắc, không phải cổng: lỗi ⇒ im lặng, lần chuyển sau thử lại
  }
  // Trả lời đến muộn: đã có lần quét mới hơn, đã mở tài liệu khác / đổi đường dẫn, hoặc đã lưu xong ⇒ bỏ.
  if (seq !== signedScanSeq || state.docId !== docId || state.path !== p || !state.dirty) return;
  const n = r && Number.isSafeInteger(r.count) && r.count > 0 ? r.count : 0;
  state.signedInfo = n > 0 ? { docId, path: p, count: n } : null;
  updateStatusBar();
}

function markDirty() {
  const wasDirty = state.dirty;
  state.dirty = true;
  updateDirtyIndicator();
  scheduleAutosave();
  if (!wasDirty) checkSignedOnEdit(); // BI-146: bắn-và-quên (async, không bao giờ ném); KHÔNG await — pushUndo phải đồng bộ (BI-3)
}

// Called after a successful real save (Ctrl+S / Save As): the on-disk file now
// matches, so drop the recovery snapshot and the dirty flag.
function markClean() {
  state.dirty = false;
  state.signedInfo = null; // BI-146: tắt chip; lần sửa kế sẽ quét lại (đĩa có thể đã đổi)
  updateStatusBar();
  lastAutosaveLen = -1; // a later edit re-triggers a fresh snapshot
  updateDirtyIndicator();
  clearTimeout(autosaveDebounceTimer);
  if (state.docId && window.desktop.recovery) window.desktop.recovery.clear(state.docId);
}

function scheduleAutosave() {
  clearTimeout(autosaveDebounceTimer);
  autosaveDebounceTimer = setTimeout(autosaveTick, AUTOSAVE_DEBOUNCE_MS);
}

// Write a recovery snapshot if the doc is dirty and its bytes changed since the
// last one. Cheap: reads state.bytes (atomic reference), copies, hands to main.
async function autosaveTick() {
  try {
    if (!state.bytes || !state.dirty || !state.docId || !window.desktop.recovery) return;
    if (state.bytes.length === lastAutosaveLen) return; // nothing new since last snapshot
    const bytes = state.bytes.slice();
    const r = await window.desktop.recovery.save({
      docId: state.docId,
      bytes,
      name: state.name,
      srcPath: state.path,
    });
    if (r && r.saved) lastAutosaveLen = bytes.length;
  } catch (_) {
    /* recovery is best-effort — never let it disrupt the session */
  }
}
if (window.desktop.recovery) setInterval(autosaveTick, AUTOSAVE_INTERVAL_MS);

// On startup, offer to restore anything a previous session left behind (crash /
// power loss). Runs only in a still-empty window and only once per app launch
// (main returns the orphan list to the first asker), so it never fights a window
// that's opening a real file.
// Set when main tells us this tab is earmarked for a document (an "Open with"
// file, or one parked by session restore). Such a tab must not offer to restore
// a crash snapshot into itself: the document is on its way and would overwrite
// it, and the prompt belongs to a tab that is genuinely empty.
let tabReserved = false;
if (window.desktop.onTabReserved) window.desktop.onTabReserved(() => (tabReserved = true));

async function checkRecovery() {
  if (!window.desktop.recovery || state.bytes || tabReserved) return;
  let orphans = [];
  try {
    orphans = (await window.desktop.recovery.scan()) || [];
  } catch (_) {
    return;
  }
  if (!orphans.length || state.bytes) return; // a file may have loaded meanwhile
  const top = orphans[0]; // most recent
  const when = top.savedAt ? new Date(top.savedAt).toLocaleString() : "";
  const more = orphans.length - 1;
  const extra = more ? `\n(và ${more} tài liệu khác — sẽ hỏi lại lần sau)` : "";
  // "Để sau" keeps the snapshots, which is exactly why this used to ask on EVERY launch
  // forever: declining changed nothing on disk, so the same document came back next time
  // (and the 14-day prune was the only way out). The third choice is the way out — it
  // deletes them. Its label carries the COUNT because the prompt only ever names the
  // most recent one, and "không hỏi lại" must not quietly bin documents the user was
  // never shown.
  const answer = await uiConfirm(
    `Tìm thấy tài liệu chưa lưu từ phiên trước:\n"${top.name}"${when ? " — " + when : ""}\n\nKhôi phục?${extra}`,
    {
      okText: "Khôi phục",
      cancelText: "Để sau",
      thirdText: more ? `Xoá cả ${orphans.length} bản, không hỏi lại` : "Xoá, không hỏi lại",
    }
  );
  if (answer === "third") {
    // Deleting rather than remembering a "don't ask" flag is deliberate: nothing else in
    // the app can reach a recovery snapshot, so a kept-but-never-offered file is a folder
    // of dead bytes the user has no way to open. Best-effort per id — one failure must
    // not leave the rest un-deleted and the prompt back next launch.
    let failed = 0;
    for (const o of orphans) {
      try {
        if (!(await window.desktop.recovery.clear(o.docId))) failed++;
      } catch (_) {
        failed++;
      }
    }
    if (failed) toast(`Không xoá được ${failed} bản khôi phục — sẽ hỏi lại lần sau.`, "warn");
    else toast(orphans.length > 1 ? `Đã xoá ${orphans.length} bản khôi phục.` : "Đã xoá bản khôi phục.", "");
    return;
  }
  if (!answer) return; // "Để sau" / Esc / backdrop / ✕ — keep them for a later launch
  try {
    const rec = await window.desktop.recovery.read(top.docId);
    if (!rec || !rec.ok) {
      toast("Không đọc được bản khôi phục.", "bad");
      return;
    }
    // Restore into this window. Keep the original path so Ctrl+S writes back, but
    // stay dirty: the recovered content differs from whatever is on disk.
    await loadBytes(toU8(rec.bytes), rec.name, rec.srcPath || null);
    // BI-130: ta không biết phiên bị mất đã bôi đen/ẩn trang hay chưa ⇒ coi như CÓ: không đề nghị ghi nối.
    state.contentRemoved = true;
    await window.desktop.recovery.clear(top.docId); // consumed
    markDirty();
    toast("Đã khôi phục tài liệu chưa lưu — hãy Lưu để ghi vào file.", "good");
  } catch (e) {
    toast("Lỗi khôi phục: " + (e && e.message ? e.message : e), "bad");
  }
}

// ---- breadcrumb (open file path) -----------------------------------------

// Whether the path bar is shown at all (Settings). Default ON: the path is how
// you tell two files with the same name apart. Stored renderer-side like the
// theme, because nothing outside this window needs to know.
const BREADCRUMB_KEY = "nabu-breadcrumb";
function breadcrumbEnabled() {
  try {
    return localStorage.getItem(BREADCRUMB_KEY) !== "0"; // absent = on
  } catch (_) {
    return true; // unreadable storage must not hide the path bar
  }
}
function setBreadcrumbEnabled(on) {
  try {
    localStorage.setItem(BREADCRUMB_KEY, on ? "1" : "0");
  } catch (_) {
    /* the toggle still applies to this session, it just won't be remembered */
  }
  renderBreadcrumb();
}

function renderBreadcrumb() {
  const bar = $("breadcrumb");
  if (!bar) return;
  if (!state.bytes || !breadcrumbEnabled()) {
    bar.hidden = true;
    bar.innerHTML = "";
    return;
  }
  bar.hidden = false;
  bar.innerHTML = "";

  const folderIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  folderIcon.setAttribute("class", "ic");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "#ic-folder");
  folderIcon.appendChild(use);
  bar.appendChild(folderIcon);

  // Drag-dropped files (and never-saved docs) carry no path — show name only.
  if (!state.path) {
    const tag = document.createElement("span");
    tag.className = "crumb-tag";
    tag.textContent = "Chưa lưu";
    bar.appendChild(tag);
    bar.appendChild(sepEl());
    bar.appendChild(fileCrumb(state.name));
    return;
  }

  // Split on both separators so Windows + POSIX paths both render.
  const parts = state.path.split(/[\\/]/).filter(Boolean);
  const fileName = parts.pop();
  const sepChar = state.path.includes("\\") ? "\\" : "/";
  let acc = "";
  parts.forEach((seg, idx) => {
    acc = acc ? acc + sepChar + seg : seg + sepChar; // keep drive root "D:\"
    const target = acc;
    const btn = document.createElement("button");
    btn.className = "crumb";
    btn.textContent = seg;
    btn.title = "Mở thư mục: " + target;
    btn.onclick = () => window.desktop.showInFolder && window.desktop.showInFolder(target);
    bar.appendChild(btn);
    bar.appendChild(sepEl());
  });
  bar.appendChild(fileCrumb(fileName, state.path));

  function sepEl() {
    const s = document.createElement("span");
    s.className = "crumb-sep";
    s.textContent = "›";
    return s;
  }
}
function fileCrumb(name, fullPath) {
  const f = document.createElement("button");
  f.className = "crumb file";
  f.textContent = name || state.name;
  if (fullPath) {
    f.title = "Hiện file trong thư mục: " + fullPath;
    f.onclick = () => window.desktop.showInFolder && window.desktop.showInFolder(fullPath);
  } else {
    f.title = name || state.name;
  }
  return f;
}

// ---- loading + rendering -------------------------------------------------

// Returns TRUE only when the document was really replaced. Every long-standing caller
// ignores it (opening a file has nowhere to fall back to), but a caller that GENERATED
// the bytes it is handing over does: if the user chooses "Ở lại" below, or the render
// fails, those bytes are the only copy in existence and dropping them on the floor
// throws away the work. See runImagesToPdf.
async function loadBytes(bytes, name, fullPath) {
  // Replacing an unsaved document would silently drop its changes — ask first.
  // (First load / recovery restore are clean, so this never fires there.)
  if (docHasUnsavedChanges() && !(await uiConfirm("Tài liệu hiện tại có thay đổi chưa lưu. Bỏ các thay đổi đó và mở tài liệu khác?", { okText: "Bỏ & mở", cancelText: "Ở lại" }))) {
    return false;
  }
  state.bytes = toU8(bytes);
  if (name) state.name = name;
  state.path = fullPath || null;
  state.contentRemoved = false; // BI-130: tài liệu mới, chưa xoá gì trong phiên
  state.selected.clear();
  state.lastClicked = null;
  // A freshly loaded document is clean and gets its own recovery slot.
  state.dirty = false;
  state.signedInfo = null; // BI-146: chip của tài liệu cũ không được sang tài liệu mới
  state.docId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
  lastAutosaveLen = -1;
  clearTimeout(autosaveDebounceTimer);
  updateDirtyIndicator();
  resetHistory(); // a new document starts a fresh undo timeline
  renderBreadcrumb();
  if (window.Editor) window.Editor.reset(); // drop annotations from any previous doc
  if (window.TextEdit) window.TextEdit.reset(); // drop any in-progress text edits
  if (window.FindReplace) window.FindReplace.reset(); // a new document, so a new query
  if (window.Takeoff) window.Takeoff.reset(); // số đếm thuộc về đúng một tài liệu (BI-151)
  try {
    await renderAll();
  } catch (err) {
    if (err && err.code === "NEEDS_PASSWORD") {
      const decrypted = await unlockEncrypted(state.bytes);
      if (!decrypted) return false; // user cancelled or unlock failed (already toasted)
      state.bytes = decrypted;
      await renderAll();
    } else {
      return false; // renderAll already toasted the failure
    }
  }
  updateComments(); // refresh the comments badge/panel for the new document
  updateStatusBar();
  toast("Đã mở: " + state.name, "good");
  return true;
}

// Decrypt a password-protected PDF into plaintext bytes the rest of the app can
// edit. Needs the sidecar (PyMuPDF); re-prompts on a wrong password. Returns the
// decrypted Uint8Array, or null on cancel/failure.
async function unlockEncrypted(u8) {
  for (;;) {
    const pw = await promptPassword();
    if (pw == null) return null; // cancelled
    if (sidecar.state !== "ready" || !sidecar.base) {
      toast(window.Edition.say("Cần engine để mở PDF có mật khẩu — chờ badge 'OCR: sẵn sàng' rồi mở lại."), "bad");
      return null;
    }
    showOverlay("Đang mở khoá PDF…");
    try {
      const res = await sidecarFetch("/decrypt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: pdfJsonBody(u8, { password: pw }),
      });
      if (res.status === 401) {
        toast("Sai mật khẩu — thử lại.", "bad");
        continue;
      }
      const data = await res.json();
      if (!data.success) {
        toast("Không mở khoá được: " + (data.error || data.detail || "không rõ"), "bad");
        return null;
      }
      return b64ToU8(data.data_b64);
    } catch (err) {
      toast("Lỗi mở khoá: " + err.message, "bad");
      return null;
    } finally {
      hideOverlay();
    }
  }
}

// Modal password prompt. Resolves to the entered string, or null if cancelled.
// `note` replaces the dialog's explanatory line — used by "Bỏ ẩn trang" to show the hint
// the person who hid the page left behind. Restored on close, so the encrypted-file path
// that passes nothing keeps its own wording.
const PW_NOTE_DEFAULT = "File này được bảo vệ bằng mật khẩu. Nhập mật khẩu để mở.";
function promptPassword(note) {
  return new Promise((resolve) => {
    const modal = $("pw-modal");
    const input = $("pw-input");
    const sub = $("pw-note");
    if (sub) sub.textContent = note || PW_NOTE_DEFAULT;
    input.value = "";
    input.type = "password";
    modal.hidden = false;
    input.focus();
    const done = (val) => {
      modal.hidden = true;
      if (sub) sub.textContent = PW_NOTE_DEFAULT; // never leave a hint on screen for the next caller
      $("pw-ok").onclick = null;
      $("pw-cancel").onclick = null;
      input.onkeydown = null;
      resolve(val);
    };
    $("pw-ok").onclick = () => done(input.value);
    $("pw-cancel").onclick = () => done(null);
    input.onkeydown = (e) => {
      if (e.key === "Enter") done(input.value);
      else if (e.key === "Escape") done(null);
    };
  });
}

async function renderAll() {
  showOverlay("Đang tải tài liệu…");
  closeFind(); // a fresh document invalidates any open search
  try {
    if (state.pdf) {
      try { await state.pdf.destroy(); } catch (_) {}
    }
    // pdf.js may detach the buffer it's given — hand it a copy. Timeout so a
    // worker/load failure surfaces as an error instead of an endless spinner.
    const task = pdfjsLib.getDocument({
      data: state.bytes.slice(),
      isEvalSupported: false,
    });
    state.pdf = await withTimeout(
      task.promise,
      25000,
      "Tải PDF quá lâu — worker pdf.js có thể không khởi động được."
    );
    state.numPages = state.pdf.numPages;
    if (state.selected.size === 0 && state.numPages > 0) state.selected.add(0);
    // BEFORE renderThumbs, because the thumbnails draw the 🔒 badge from this set. It has
    // to be recomputed here rather than cached across edits: reorder, delete and merge all
    // move a hidden page's index, and a badge on the wrong thumbnail is an invitation to
    // type a password at a page that has none.
    await scanVaultPages();
    await renderThumbs();
    await renderViewer();
    $("empty-state").style.display = "none";
    updateToolbar();
    if (window.SidePanels) window.SidePanels.docChanged(); // bookmarks belong to the new state.pdf
  } catch (err) {
    // Encrypted PDF: let loadBytes prompt for a password + decrypt, then retry.
    if (err && err.name === "PasswordException") {
      const e = new Error("PDF có mật khẩu");
      e.code = "NEEDS_PASSWORD";
      throw e;
    }
    toast("Không mở được PDF: " + err.message, "bad");
    throw err;
  } finally {
    hideOverlay();
    // Safety net: if renderViewer never got to open it (load failed part-way), a
    // permanently shut gate would leave the page list blank for good.
    thumbQueue.open();
  }
}

let thumbObserver = null;

// ---- thumbnail scheduling (docs/RESEARCH-2026-09-20b-cad-perf-real-files.md §3.3)
//
// A thumbnail is NOT cheap. Measured on an A1 CAD sheet: rasterising it at 150 px
// costs 162 ms, at 600 px 161 ms, at 36 MP 189 ms — because the cost is replaying
// the page's ~77 000 drawing operators, not filling pixels. So a 150 px thumbnail
// costs about the same as the whole page.
//
// renderAll runs renderThumbs BEFORE renderViewer, and the sidebar's observer fired
// at the 9 ms mark, so eight of those (~1.2 s of main thread) ran BEFORE the page
// the user is actually waiting for. Measured on two real drawings: first page
// visible at 1241 ms / 1238 ms.
//
// Now the observer only ENQUEUES. The queue stays shut until renderViewer has the
// first pages on screen, then drains one thumbnail per idle slice. Same work, same
// end state, different order: first page visible at 299 ms / 254 ms.
//
// The ordering itself lives in renderer/thumb-queue.js (pure, with a grid) — the
// bug it guards against is silent. Here we only supply "what a thumbnail is" and
// "what an idle slice is".
const thumbQueue = window.ThumbQueue.createThumbQueue({
  render: (i) => renderThumbCanvas(i),
  idle: () =>
    new Promise((r) =>
      window.requestIdleCallback
        ? window.requestIdleCallback(() => r(), { timeout: 200 })
        : setTimeout(r, 0)
    ),
});

async function renderThumbs() {
  const wrap = $("thumbs");
  wrap.innerHTML = "";
  thumbQueue.reset(); // reopened by renderViewer once the first pages are up
  if (thumbObserver) {
    thumbObserver.disconnect();
    thumbObserver = null;
  }
  // Lazy: size every thumbnail's canvas up front (cheap — getPage only parses the
  // page dict, no rasterisation) but defer the expensive render until it nears the
  // sidebar viewport. Re-rendering ALL thumbnails was the main cost on reload after
  // a structural edit (reorder/insert/merge) on a multi-page doc.
  for (let i = 0; i < state.numPages; i++) {
    const page = await state.pdf.getPage(i + 1);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 150 / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height); // reserves layout; stays blank until drawn

    const div = document.createElement("div");
    div.className = "thumb" + (state.selected.has(i) ? " selected" : "");
    div.dataset.index = String(i);
    div.dataset.rendered = "0";
    div.draggable = true;
    div.appendChild(canvas);
    const check = document.createElement("input");
    check.type = "checkbox";
    check.className = "thumb-check";
    check.checked = state.selected.has(i);
    check.title = "Chọn trang (để xóa / tách nhiều trang)";
    div.appendChild(check);
    const num = document.createElement("span");
    num.className = "num";
    num.textContent = String(i + 1);
    div.appendChild(num);
    // A hidden page renders as an ordinary (blank-looking) placeholder sheet, so without
    // this badge the only way to tell one from a genuinely blank page is to right-click it.
    if (state.vaultPages.has(i)) {
      div.classList.add("vaulted");
      const lock = document.createElement("span");
      lock.className = "thumb-lock";
      lock.textContent = "🔒";
      lock.title = "Trang đã ẩn — chuột phải để mở lại bằng mật khẩu";
      div.appendChild(lock);
    }
    wireThumb(div);
    wrap.appendChild(div);
  }

  thumbObserver = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        thumbQueue.queue(+e.target.dataset.index); // drained after the viewer's first pages
        thumbObserver.unobserve(e.target);
      }
    },
    { root: wrap, rootMargin: "300px 0px" }
  );
  wrap.querySelectorAll(".thumb").forEach((d) => thumbObserver.observe(d));
  updatePageCount();
  // The .current marker lived on a thumb that innerHTML just deleted, so force
  // syncThumbFocus to re-apply it instead of short-circuiting on a stale index.
  // It is NOT called here: renderAll runs renderThumbs BEFORE renderViewer, so
  // #viewer still holds the previous document's pages and currentPageIndex() would
  // answer for those. renderViewer marks it once its own pages are in place.
  thumbFocusIdx = -1;
}

// ⛔ DO NOT "optimise" a thumbnail by shrinking the page bitmap renderPageCanvas
// just produced. It is tempting — 0.7 ms instead of 150–175 ms, and BI-4 is not even
// in the way if you read the OFFSCREEN canvas rather than the viewer one. It was
// built, measured and then removed on 2026-09-20, because on a dense line drawing it
// is a visible DOWNGRADE: an A1 page bitmap is ~16x the thumbnail's width, so a
// hairline covering one pixel there averages to ~1/16 ink here. Measured on page 1 of
// NA2-CD-S-LK4A.pdf, same 150x105 canvas:
//     from the page bitmap : mean luminance 238.8, 8.5 % dark pixels  (washed out)
//     rasterised at 150 px : mean luminance 176.2, 37.1 % dark pixels (legible)
// pdf.js draws each stroke at a minimum of one pixel; a downscale cannot. The
// information is gone, so no resampling setting brings it back.
// It also buys almost nothing: the open-time win comes from the ORDER (see the note
// above renderThumbs), not from where the pixels come from — 299 ms vs 314 ms to the
// first page with and without it. docs/RESEARCH-2026-09-20b-cad-perf-real-files.md.

// Rasterise one thumbnail into its (already-sized) canvas. Idempotent via the
// data-rendered guard so the observer + refreshThumb don't double-draw.
async function renderThumbCanvas(i) {
  const div = $("thumbs").querySelector(`.thumb[data-index="${i}"]`);
  if (!div || div.dataset.rendered === "1") return;
  div.dataset.rendered = "1";
  const canvas = div.querySelector("canvas");
  if (!canvas) return;
  try {
    const page = await state.pdf.getPage(i + 1); // cached by pdf.js after renderThumbs
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 150 / base.width });
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
  } catch (_) {
    div.dataset.rendered = "0"; // let it retry on the next intersection
  }
}

function updatePageCount() {
  const sel = state.selected.size;
  $("page-count").textContent =
    state.numPages + " trang" + (sel ? ` · ${sel} chọn` : "");
}

let pageObserver = null;
let keepObserver = null;

// Windowing: keep a page's rasterised bitmap only while it's within this many
// pixels of the viewport; past it the bitmap is released (and repainted on
// return). The gap above the render margin (500px) is hysteresis so a slow
// scroll back and forth across the edge doesn't thrash render↔free.
const KEEP_MARGIN_PX = 1500;

// ---- raster budget for a page bitmap (BI-78) -----------------------------
//
// Moved to renderer/raster-cap.js on 2026-09-08: the read-only split-view pane
// (renderer/view.html) rasterises pages too, and a second copy of these numbers is
// how BI-78 dies by halves — one side capped, the other silently painting a blank
// A0 sheet. Called through `window.RasterCap.*`, never by bare name (BI-14).

async function renderViewer() {
  const v = $("viewer");
  // Every page below is built at the current scale, so a zoom repaint still queued
  // from before this rebuild has nothing left to do.
  clearTimeout(scaleCommitTimer);
  v.querySelectorAll(".page-wrap").forEach((e) => e.remove());
  if (pageObserver) {
    pageObserver.disconnect();
    pageObserver = null;
  }
  if (keepObserver) {
    keepObserver.disconnect();
    keepObserver = null;
  }
  const dpr = window.devicePixelRatio || 1;

  // Lazy render: create every page's wrapper + canvas at the correct CSS size up
  // front (cheap — the bitmap stays tiny until drawn), but defer the expensive
  // rasterisation until the page nears the viewport. Overlay editors read
  // canvas.style.* so they keep working before any pixels are drawn.
  const metas = [];
  for (let i = 0; i < state.numPages; i++) {
    const page = await state.pdf.getPage(i + 1);
    const vp = page.getViewport({ scale: state.scale });
    const cw = Math.floor(vp.width);
    const ch = Math.floor(vp.height);
    const canvas = document.createElement("canvas");
    canvas.style.width = cw + "px";
    canvas.style.height = ch + "px";
    const wrap = document.createElement("div");
    wrap.className = "page-wrap";
    wrap.dataset.index = String(i);
    wrap.dataset.rendered = "0";
    wrap.appendChild(canvas);
    v.appendChild(wrap);
    metas[i] = { page, vp, cw, ch, canvas, wrap, dpr };
  }
  state.pageMetas = metas;

  // Start rendering ~500px before a page scrolls into view so it's usually ready
  // by the time it's visible.
  pageObserver = new IntersectionObserver(onPageBandChange, { root: v, rootMargin: "500px 0px" });
  // Second, wider band: once a page drifts past KEEP_MARGIN_PX its bitmap is
  // released so RAM stays flat regardless of page count. We keep observing with
  // pageObserver (no unobserve) so a released page is repainted when it returns.
  keepObserver = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) freePageCanvas(+e.target.dataset.index);
      }
    },
    { root: v, rootMargin: KEEP_MARGIN_PX + "px 0px" }
  );
  metas.forEach((m) => {
    pageObserver.observe(m.wrap);
    keepObserver.observe(m.wrap);
  });

  // Draw the first page(s) immediately so the viewer is never blank on open.
  for (let i = 0; i < Math.min(2, metas.length); i++) await renderPageCanvas(i);

  // The pages the user was waiting for are on screen — the sidebar may have the
  // main thread now. Until this call the thumbnail queue only collected indices
  // (see the note above renderThumbs).
  thumbQueue.open();

  // Pages are in place now, so "which page am I on" finally has a real answer —
  // mark it in the page list (see the note in renderThumbs about the ordering).
  thumbFocusIdx = -1;
  syncThumbFocus();

  // Let the overlay editor (P4) re-attach its annotation layers, if loaded.
  if (window.Editor) window.Editor.syncOverlays();
  // Let the native text editor (P6) re-place its span boxes, if active.
  if (window.TextEdit) window.TextEdit.syncOverlays();
  // Find & Replace holds offsets into ONE version of the bytes. renderAll means those
  // bytes may have changed, so its hits are dropped and (if the panel is open) the
  // query is re-run against what is actually on the page now.
  if (window.FindReplace) window.FindReplace.invalidate();
  if (window.Takeoff) window.Takeoff.invalidate(); // tự so bytes: vẽ lại trang thì không mất gì
}

// A page crossed the render band (500 px around the viewport).
//   in  → rasterise it;
//   out → if it is still being rasterised, CANCEL that (R2, docs/REVIEW-2026-10-01).
// Before, nothing ever cancelled: drag the scrollbar through an 86-sheet A1 set and every
// page the thumb passed was rasterised in full (1-3 s each on a CAD sheet), queued in the
// pdf.js worker ahead of the page the user actually stopped on. Measured with a heavy
// 30-page A1 file: 35 renders started and 35 finished for one fling, target painted
// 1.3 s after the hand stopped.
//
// One IntersectionObserver batch can carry several records for the same page (in, out, in
// again). Only the LAST says where the page is now; acting on each in turn would start a
// render, cancel it, and then have the second "in" refused because the cancelled render
// has not unwound yet (m.rendering is still true) - leaving the page blank for good.
function onPageBandChange(entries) {
  const last = new Map();
  for (const e of entries) last.set(+e.target.dataset.index, e.isIntersecting);
  for (const [i, inBand] of last) {
    if (inBand) renderPageCanvas(i);
    else cancelPageRender(i);
  }
}

// Stop the rasterisation of page i, if one is running. pdf.js rejects the render promise
// with RenderingCancelledException; renderPageCanvas treats that as "asked for", not as an
// error. A no-op for a page that is idle or already finished.
function cancelPageRender(i) {
  const m = state.pageMetas && state.pageMetas[i];
  if (m && m.rendering && m.renderTask) m.renderTask.cancel();
}

// Rasterise one page into its (already-placed) canvas. Idempotent: the
// data-rendered guard stops the observer + sidebar-jump from double-drawing.
async function renderPageCanvas(i) {
  const m = state.pageMetas && state.pageMetas[i];
  if (!m || m.rendering || m.wrap.dataset.rendered === "1") return;
  m.wrap.dataset.rendered = "1";
  m.rendering = true; // guards against a concurrent free() while rasterising
  const { page, vp, cw, ch, canvas, dpr } = m;
  // Device resolution to rasterise at — `dpr` on every everyday page, eased down
  // only when the CSS box has grown big enough that dpr× of it would be an unsafe
  // bitmap (see RasterCap.viewRasterDpr / BI-78). The CSS box itself is NOT touched, so
  // page keeps its exact geometry: only the bitmap behind it is coarser.
  const rd = window.RasterCap.viewRasterDpr(cw, ch, dpr);
  const pw = Math.floor(cw * rd);
  const ph = Math.floor(ch * rd);
  // While the editor is open, the round-trip text boxes / notes are lifted into
  // the live overlay, so hide their baked PDF appearance here (and let the overlay
  // own the note markers) to avoid drawing them twice.
  //
  // Hide THOSE and only those (BI-99). This used to be AnnotationMode.DISABLE, which
  // also wiped every other program's annotation and every form value off the page the
  // moment "Chú thích" was pressed. `hide` is null (nothing of ours on this page →
  // ordinary ENABLE), the verified ids to hide, or "all" when the overlay's list does not
  // match this page — then it is DISABLE, the old behaviour (annot-hide.js).
  const editing = !!(window.Editor && window.Editor.active);
  let off = null;
  try {
    const hide = editing ? await window.AnnotHide.plan(window.Editor.ownedAnnots(i), page) : null;
    // Rasterise into an OFF-SCREEN canvas first, then blit onto the visible one
    // only after render succeeds. Assigning canvas.width clears the canvas, so
    // painting the visible canvas up-front and then failing (e.g. a transient
    // allocation failure after a large edit) used to leave the page blank with no
    // sign of the error. Rendering off-screen keeps the previous bitmap on failure.
    off = document.createElement("canvas");
    off.width = pw;
    off.height = ph;
    // Keep the task: cancelPageRender needs it when the page leaves the render band.
    const params = {
      canvasContext: off.getContext("2d"),
      viewport: vp,
      transform: rd !== 1 ? [rd, 0, 0, rd, 0, 0] : undefined,
    };
    const task = hide
      ? window.AnnotHide.render(page, params, hide, pdfjsLib.AnnotationMode, state.pdf.annotationStorage)
      : page.render(Object.assign(params, { annotationMode: pdfjsLib.AnnotationMode.ENABLE }));
    m.renderTask = task;
    await task.promise;
    canvas.width = pw;
    canvas.height = ph;
    canvas.getContext("2d").drawImage(off, 0, 0);
    // The scale these pixels (and the layers below) were built at. commitScale
    // compares it against state.scale to know which pages are still stretched, and
    // applyScaleToDom scales the note/find layers relative to it.
    //
    // It is the scale of the viewport we actually RASTERISED with (`vp`, captured
    // before the await) - NOT state.scale as it is now. A zoom that lands while this
    // render is in flight changes state.scale, and stamping the new value on a bitmap
    // drawn at the old one made commitScale believe the page was already crisp: it
    // stayed blurry for good (docs/REVIEW-2026-10-01 R1, BI-36 again).
    m.paintScale = vp.scale;
    await addTextLayer(i, m);  // selectable/​highlightable text for text-based pages
    if (!editing) await addNoteMarkers(i, m); // surface baked sticky-note comments (readable in-app)
    if (search.matches.length) drawSearchLayer(i); // repaint find highlights on (re)render
    // Same deal for Tìm & Thay thế: its matches span the WHOLE document, so a page
    // scrolled into view long after the scan must paint its own highlights here.
    if (window.FindReplace && window.FindReplace.hasHits()) window.FindReplace.drawLayer(i);
    if (window.Takeoff && window.Takeoff.hasHits()) window.Takeoff.drawLayer(i);
  } catch (err) {
    m.wrap.dataset.rendered = "0"; // let it retry on the next intersection
    if (err && err.name === "RenderingCancelledException") {
      // We asked for this: the page left the render band mid-render (cancelPageRender).
      // Not an error. It is >500 px from the viewport, so nobody is looking at it; drop
      // the off-screen bitmap and any older (stale-scale) one - leaving a bitmap behind a
      // rendered="0" flag is exactly what freePageCanvas can never release (R1). The page
      // is repainted from scratch when it comes back into the band.
      if (off) {
        off.width = 0;
        off.height = 0;
      }
      m.canvas.width = 0;
      m.canvas.height = 0;
    } else {
      // Don't fail silently: a swallowed render error looked exactly like "the page
      // vanished". The visible canvas still holds its previous bitmap (we never
      // cleared it), so the page shows stale-but-present rather than blank.
      console.error("renderPageCanvas: page " + (i + 1) + " render failed", err);
    }
  } finally {
    m.renderTask = null;
    m.rendering = false;
    // If the page scrolled far away while we were rasterising (fast fling), the
    // keepObserver's free event was skipped mid-render — reclaim the bitmap now.
    if (m.wrap.dataset.rendered === "1" && pageFarFromViewport(m.wrap)) freePageCanvas(i);
    // The user zoomed while this render was in flight: what we just drew is at the old
    // scale (and says so in paintScale). commitScale cannot have fixed it - it skips
    // pages that are mid-render - so ask for another pass; it is debounced, so a zoom
    // gesture that is still going on does not make every page chase it.
    else if (m.wrap.dataset.rendered === "1" && m.vp && m.vp.scale !== vp.scale) scheduleScaleCommit();
  }
}

// Release a page's backing bitmap — the dominant per-page RAM cost — when it
// scrolls out of the keep window. Only the canvas pixels are dropped; the wrap,
// its CSS size and every overlay layer (annotations, text, search, notes) stay,
// so scroll geometry and in-progress edits are untouched. renderPageCanvas
// repaints it idempotently when it scrolls back into view.
function freePageCanvas(i) {
  const m = state.pageMetas && state.pageMetas[i];
  if (!m || m.rendering || m.wrap.dataset.rendered !== "1") return;
  m.canvas.width = 0;
  m.canvas.height = 0; // frees the bitmap; canvas.style.* keeps the box sized
  m.wrap.dataset.rendered = "0";
}

// True when a page-wrap sits more than KEEP_MARGIN_PX above or below the viewport.
function pageFarFromViewport(wrap) {
  const v = $("viewer");
  if (!v) return false;
  const vr = v.getBoundingClientRect();
  const r = wrap.getBoundingClientRect();
  if (r.bottom < vr.top) return vr.top - r.bottom > KEEP_MARGIN_PX;
  if (r.top > vr.bottom) return r.top - vr.bottom > KEEP_MARGIN_PX;
  return false;
}

// Overlay a transparent, selectable pdf.js text layer on a page that has real
// (digital) text. Scanned pages return no text content → no layer (correct: you
// can't select pixels). Lets the user drag-select / Ctrl+F-style highlight like
// Foxit. The layer sits above the canvas but below the note markers; it's
// disabled (pointer-events:none) while annotating or text-editing so it never
// fights those tools. pdf.js 3.x positions spans via the `--scale-factor` var.
async function addTextLayer(i, m) {
  const { page, vp, wrap, canvas, cw, ch } = m;
  const existing = wrap.querySelector(".text-layer");
  if (existing) existing.remove();
  let tc;
  try {
    tc = await page.getTextContent();
  } catch (_) {
    return;
  }
  if (!tc || !tc.items || !tc.items.length) return; // scanned/empty page
  const layer = document.createElement("div");
  layer.className = "text-layer";
  layer.style.width = (parseFloat(canvas.style.width) || cw) + "px";
  layer.style.height = (parseFloat(canvas.style.height) || ch) + "px";
  layer.style.setProperty("--scale-factor", String(state.scale));
  // The scale THIS layer was built at. During a zoom gesture applyScaleToDom scales
  // it by `state.scale / pscale` instead of rewriting `--scale-factor`, exactly like
  // the note / search / find layers — see the measurement note there.
  layer.dataset.pscale = String(state.scale);
  try {
    await pdfjsLib.renderTextLayer({
      textContentSource: tc,
      container: layer,
      viewport: vp,
    }).promise;
  } catch (_) {
    return;
  }
  wrap.appendChild(layer);
}

// Baked notes (from the editor) are real PDF `Text` annotations — pdf.js paints
// the page canvas but NOT the annotation text, so in our own viewer the comment
// was invisible (only readable in Foxit/Acrobat). Place an invisible clickable
// hotspot over each one that reveals its text on hover/click.
async function addNoteMarkers(i, m) {
  const { page, vp, wrap, canvas, cw, ch } = m;
  const existing = wrap.querySelector(".note-layer");
  if (existing) existing.remove();
  let annots;
  try {
    annots = await page.getAnnotations();
  } catch (_) {
    return;
  }
  // pdf.js ≥3.x exposes a markup annotation's text as `contentsObj.str`
  // ({str, dir}); the old plain `contents` string was removed. Reading the old
  // field made `notes` always empty, so comments stayed invisible in our viewer.
  const noteText = (a) => (a.contentsObj && a.contentsObj.str) || a.contents || "";
  const notes = (annots || []).filter((a) => a.subtype === "Text" && noteText(a));
  if (!notes.length) return;
  const layer = document.createElement("div");
  layer.className = "note-layer";
  layer.style.width = (parseFloat(canvas.style.width) || cw) + "px";
  layer.style.height = (parseFloat(canvas.style.height) || ch) + "px";
  layer.dataset.pscale = String(state.scale); // read by applyScaleToDom during a zoom
  for (const an of notes) {
    const text = noteText(an);
    const r = vp.convertToViewportRectangle(an.rect);
    const x = Math.min(r[0], r[2]);
    const y = Math.min(r[1], r[3]);
    const el = document.createElement("div");
    el.className = "note-marker";
    el.style.left = x + "px";
    el.style.top = y + "px";
    el.style.width = Math.max(16, Math.abs(r[2] - r[0])) + "px";
    el.style.height = Math.max(16, Math.abs(r[3] - r[1])) + "px";
    // Round-trip notes no longer bake a coloured square into page content, so the
    // marker itself carries the note's colour (from the annotation's /C).
    const col = an.color;
    el.style.background = (col && col.length >= 3)
      ? `rgb(${col[0]|0}, ${col[1]|0}, ${col[2]|0})`
      : "var(--accent)";
    el.title = text;
    el.onclick = (e) => {
      e.stopPropagation();
      showNotePopup(text, e.clientX, e.clientY);
    };
    layer.appendChild(el);
  }
  wrap.appendChild(layer);
}

// Floating reader for a sticky-note's text (Electron has no annotation UI).
function showNotePopup(text, cx, cy) {
  let pop = $("note-popup");
  if (!pop) {
    pop = document.createElement("div");
    pop.id = "note-popup";
    pop.className = "note-popup";
    document.body.appendChild(pop);
    document.addEventListener("mousedown", (e) => {
      if (pop && !pop.hidden && !pop.contains(e.target) && !e.target.classList.contains("note-marker")) {
        pop.hidden = true;
      }
    });
  }
  pop.textContent = text;
  pop.hidden = false;
  pop.style.left = Math.min(cx + 8, window.innerWidth - 280) + "px";
  pop.style.top = Math.min(cy + 8, window.innerHeight - 140) + "px";
}

// ---- comments / annotations list ------------------------------------------
//
// The list itself lives in the left column now — tab "Chú thích", side-panels.js (Đợt 2b
// of docs/RESEARCH-2026-10-05-…). It lists EVERY annotation, Nabu's and other software's,
// where the right-hand panel this replaced listed sticky notes only. The name stays:
// editor.js calls window.updateComments after note changes and on every overlay repaint.
function updateComments() {
  if (window.SidePanels) window.SidePanels.annotsChanged();
}
window.updateComments = updateComments;

// Toolbar "Ghi chú" button: open the Chú thích tab (un-collapsing the column if it was
// put away); pressed again while that tab is showing, go back to the page thumbnails.
function toggleComments() {
  const ws = document.querySelector(".workspace");
  if (ws && ws.classList.contains("sidebar-collapsed")) {
    toggleSidebar(false);
    window.SidePanels.show("annots");
    return;
  }
  window.SidePanels.show(window.SidePanels.current() === "annots" ? "thumbs" : "annots");
}

// ---- find in document (Ctrl+F) -------------------------------------------

// Fold to a case- AND diacritic-insensitive form so "dieu khoan" finds "Điều
// khoản" (very handy when typing Vietnamese without dấu). NFD splits the base
// letter from its combining marks, which we strip; đ/Đ don't decompose so they're
// mapped by hand.
function foldText(s) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

// Build (once per loaded document) each page's text runs with the geometry needed
// to draw highlight boxes: pdf.js text items carry `transform` (baseline origin in
// unscaled PDF space) and `width` (advance, unscaled), which we project per zoom.
//
// Concurrent callers share ONE build (`search.indexJob`), and the result is stamped with
// the document it was built FROM, captured up front. It used to be stamped with
// `state.pdf` read after the loop: replace the document mid-build and the old document's
// text was published under the NEW document's token, so every search on it then hit the
// wrong text until something else invalidated the cache. A build whose document is gone
// is abandoned and resolves to `null` — callers treat that as "nothing to search".
function ensureSearchIndex() {
  const pdf = state.pdf;
  if (!pdf) return Promise.resolve([]); // nothing open: nothing to index (and nothing to cache)
  if (search.docItems && search.docToken === pdf) return Promise.resolve(search.docItems);
  if (search.indexJob && search.indexJob.pdf === pdf) return search.indexJob.promise;
  const job = { pdf, promise: null };
  job.promise = (async () => {
    try {
      const docItems = [];
      for (let i = 0; i < pdf.numPages; i++) {
        if (state.pdf !== pdf) return null; // the document was replaced under us
        const page =
          (state.pageMetas && state.pageMetas[i] && state.pageMetas[i].page) ||
          (await pdf.getPage(i + 1));
        let tc;
        try {
          tc = await page.getTextContent();
        } catch (_) {
          tc = { items: [] };
        }
        const items = [];
        for (const it of tc.items || []) {
          if (typeof it.str !== "string" || !it.str) continue;
          items.push({ folded: foldText(it.str), transform: it.transform, width: it.width });
        }
        docItems.push(items);
      }
      if (state.pdf !== pdf) return null;
      search.docItems = docItems;
      search.docToken = pdf;
      return docItems;
    } finally {
      if (search.indexJob === job) search.indexJob = null;
    }
  })();
  search.indexJob = job;
  return job.promise;
}

async function runSearch(q) {
  const seq = ++search.seq;
  search.query = q || "";
  const matches = [];
  const fq = foldText((q || "").trim());
  if (fq) {
    const docItems = await ensureSearchIndex();
    // Superseded while the index was building (the user kept typing, or pressed Escape),
    // or the document went away: the newer call owns the result, so write nothing.
    if (seq !== search.seq || !docItems) return;
    for (let i = 0; i < docItems.length; i++) {
      for (const it of docItems[i]) {
        const hay = it.folded;
        const L = hay.length || 1;
        let from = 0;
        let idx;
        while ((idx = hay.indexOf(fq, from)) !== -1) {
          matches.push({
            page: i,
            transform: it.transform,
            width: it.width,
            fracStart: idx / L,
            fracEnd: (idx + fq.length) / L,
          });
          from = idx + Math.max(1, fq.length);
        }
      }
    }
  }
  search.matches = matches;
  search.current = matches.length ? 0 : -1;
  // Repaint highlights on every page already on screen.
  if (state.pageMetas) {
    for (let i = 0; i < state.numPages; i++) {
      if (state.pageMetas[i].wrap.dataset.rendered === "1") drawSearchLayer(i);
    }
  }
  updateFindCount();
  if (search.current >= 0) await gotoMatch(0);
  if (seq !== search.seq) return; // gotoMatch awaits a page render; don't repaint over a newer search
  $("find-input").classList.toggle("no-hit", !!fq && !matches.length);
}

// Paint (or clear) the highlight boxes for one page from the current matches.
function drawSearchLayer(i) {
  const m = state.pageMetas && state.pageMetas[i];
  if (!m) return;
  const { wrap, vp, canvas, cw, ch } = m;
  const old = wrap.querySelector(".search-layer");
  if (old) old.remove();
  const here = [];
  for (let gi = 0; gi < search.matches.length; gi++) {
    if (search.matches[gi].page === i) here.push(gi);
  }
  if (!here.length) return;
  const layer = document.createElement("div");
  layer.className = "search-layer";
  layer.style.width = (parseFloat(canvas.style.width) || cw) + "px";
  layer.style.height = (parseFloat(canvas.style.height) || ch) + "px";
  layer.dataset.pscale = String(state.scale); // read by applyScaleToDom during a zoom
  for (const gi of here) {
    const mt = search.matches[gi];
    const tx = pdfjsLib.Util.transform(vp.transform, mt.transform);
    const fontH = Math.hypot(tx[2], tx[3]);
    const wdev = mt.width * vp.scale;
    const el = document.createElement("div");
    el.className = "search-hl" + (gi === search.current ? " current" : "");
    el.dataset.mi = String(gi);
    el.style.left = tx[4] + mt.fracStart * wdev + "px";
    el.style.top = tx[5] - fontH + "px";
    el.style.width = Math.max(2, (mt.fracEnd - mt.fracStart) * wdev) + "px";
    el.style.height = fontH + "px";
    layer.appendChild(el);
  }
  wrap.appendChild(layer);
}

// Move to the n-th match (wraps around), rendering its page if needed, then
// scroll the highlight into view and mark it as current.
async function gotoMatch(idx) {
  const n = search.matches.length;
  if (!n) return;
  search.current = ((idx % n) + n) % n;
  const page = search.matches[search.current].page;
  await renderPageCanvas(page); // no-op if already drawn; also (re)draws its layer
  drawSearchLayer(page);
  document.querySelectorAll(".search-hl.current").forEach((e) => e.classList.remove("current"));
  const el = document.querySelector(`.search-layer .search-hl[data-mi="${search.current}"]`);
  if (el) {
    el.classList.add("current");
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  } else {
    scrollToPage(page);
  }
  updateFindCount();
}

function updateFindCount() {
  const c = $("find-count");
  if (c) c.textContent = search.matches.length ? `${search.current + 1}/${search.matches.length}` : "0/0";
}

// The find box lives permanently in the toolbar; Ctrl+F just focuses it.
function openFind() {
  if (!state.pdf) return;
  const inp = $("find-input");
  inp.focus();
  inp.select();
  if (inp.value.trim()) runSearch(inp.value);
}

// Escape (or a fresh document) clears the query + highlights but leaves the box
// in place — it's part of the toolbar now, not a dismissible popover.
function closeFind() {
  const inp = $("find-input");
  if (inp) {
    inp.value = "";
    inp.classList.remove("no-hit");
    inp.blur();
  }
  search.seq++; // cancel a search still waiting on the index — Escape must stay cleared
  search.matches = [];
  search.current = -1;
  search.query = "";
  document.querySelectorAll(".search-layer").forEach((e) => e.remove());
  updateFindCount();
}

// Re-render after an in-place edit (overlay bake / native text edit) WITHOUT the
// full-document teardown `renderAll` does. The bytes changed so pdf.js must reload
// the document, but baking never changes the page count — so we keep the existing
// page-wrap DOM + every unchanged page's bitmap, and only repaint the pages whose
// pixels actually changed. `changed` is a Set of 0-based indices (null = all).
async function rerenderChanged(changed) {
  if (!state.pageMetas || !state.pdf) return renderAll();
  showOverlay("Đang cập nhật trang…");
  try {
    try { await state.pdf.destroy(); } catch (_) {}
    const task = pdfjsLib.getDocument({ data: state.bytes.slice(), isEvalSupported: false });
    state.pdf = await withTimeout(task.promise, 25000, "Tải PDF quá lâu.");
    // Page count shifted (shouldn't for bake/edit) → safest to do the full path.
    if (state.pdf.numPages !== state.numPages) {
      hideOverlay();
      return renderAll();
    }
    for (let i = 0; i < state.numPages; i++) {
      const m = state.pageMetas[i];
      const wasRendered = m.wrap.dataset.rendered === "1";
      m.page = await state.pdf.getPage(i + 1); // refresh ref so later lazy redraws use new doc
      m.vp = m.page.getViewport({ scale: state.scale });
      if (changed && !changed.has(i)) continue; // unchanged: keep its bitmap as-is
      // Repaint only pages that were on screen (within the window). Off-screen
      // changed pages keep the refreshed m.page and lazy-repaint when scrolled
      // to — this is what stops a watermark-all (changed=null) from rasterising
      // every page of a large document at once. A page still being painted counts as on
      // screen, and is repainted after that render lands (repaintPage).
      if (wasRendered || m.rendering) await repaintPage(i);
      else m.wrap.dataset.rendered = "0";
      refreshThumb(i); // marks + queues; NOT awaited — see refreshThumb
    }
    if (window.Editor) window.Editor.syncOverlays();
    if (window.TextEdit) window.TextEdit.syncOverlays();
    if (window.FindReplace) window.FindReplace.invalidate(); // same reason as in renderAll
    if (window.Takeoff) window.Takeoff.invalidate();
    if (window.SidePanels) window.SidePanels.docChanged(); // state.pdf was replaced above
  } finally {
    hideOverlay();
  }
}

// Repaint every on-screen page in place — used by the editor when entering/leaving
// edit mode, where the same bytes must be re-rasterised with annotations toggled
// (managed text/notes are hidden while editing, shown in view mode). Off-screen
// pages repaint lazily when scrolled to, so this stays bounded.
async function repaintRenderedPages() {
  if (!state.pageMetas) return;
  for (let i = 0; i < state.numPages; i++) {
    const m = state.pageMetas[i];
    if (m && m.wrap && (m.wrap.dataset.rendered === "1" || m.rendering)) await repaintPage(i);
  }
}
window.repaintRenderedPages = repaintRenderedPages;

// Paint page i again from scratch, also when a render of it is still in flight.
//
// "Set rendered=0, call renderPageCanvas" is NOT that: renderPageCanvas refuses a page that is
// mid-render (m.rendering), and the in-flight render had set rendered=1 BEFORE we cleared it,
// so nothing set it back — the page was left flagged "not rendered" holding the OLD bitmap, and
// nothing painted it again until it scrolled out of the band and back. Measured on the
// customer's file (probe, 3 runs out of 3): leaving "Chú thích" while page 1 was still being
// painted for edit mode kept the edit-mode bitmap — the partner's stamps and the Nabu box hidden
// — in VIEW mode. So: let the render in flight land, then paint with what is true now. Bounded
// (~5 s) so a render that never settles cannot hang the caller.
async function repaintPage(i) {
  const m = state.pageMetas && state.pageMetas[i];
  if (!m || !m.wrap) return;
  for (let t = 0; m.rendering && t < 300; t++) await new Promise((r) => setTimeout(r, 16));
  m.wrap.dataset.rendered = "0";
  await renderPageCanvas(i);
}

// Mark a thumbnail stale after the targeted re-render above, and hand its repaint to the
// thumbnail queue. It used to be `await renderThumbCanvas(i)` for EVERY changed page, in
// sequence, while the "Đang cập nhật trang…" overlay held the UI: a watermark or bake over
// all 86 sheets of an A1 set was ~160 ms x 86 = 15–80 s behind a modal (R3), and it drew
// thumbnails nobody had scrolled to (a thumbnail costs about a full page render — see the
// note above thumbQueue).
//   - A thumbnail that was never drawn has nothing stale. It is still waiting on the
//     sidebar observer / queue, which will draw it from the NEW document (renderThumbCanvas
//     reads state.pdf when it runs) once it nears the viewport.
//   - One that WAS drawn is flagged stale and queued, so it repaints in idle slices after
//     the overlay is gone instead of inside it.
function refreshThumb(i) {
  const div = $("thumbs").querySelector(`.thumb[data-index="${i}"]`);
  if (!div || div.dataset.rendered !== "1") return;
  div.dataset.rendered = "0"; // stale: renderThumbCanvas's guard would skip it otherwise
  thumbQueue.queue(i);
}

// Index of the page currently occupying the top of the viewport — the topmost
// page whose top edge has reached (scrolled at/above) the viewport top. Used by
// the ↑/↓ page-jump keys. Falls back to 0 when scrolled above the first page.
function currentPageIndex() {
  const v = $("viewer");
  const vr = v.getBoundingClientRect();
  let cur = 0;
  for (const w of v.querySelectorAll(".page-wrap")) {
    if (w.getBoundingClientRect().top - vr.top <= 2) cur = +w.dataset.index;
    else break;
  }
  return cur;
}

function scrollToPage(i) {
  // Eager-render the jump target so a sidebar click feels instant instead of
  // waiting for the observer to catch up.
  renderPageCanvas(i);
  const el = $("viewer").querySelector(`.page-wrap[data-index="${i}"]`);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---- sidebar follows the page you are reading ----------------------------
//
// Acrobat/Foxit both keep the page list in step with the view: scroll the document
// and the matching thumbnail highlights and slides into the panel. This is the
// read-only half of that contract — it marks the CURRENT page but never touches
// `state.selected`, so scrolling past a page can't quietly re-aim "Xoá trang" /
// "Tách trang" at it (BI-26). Selection stays a thing you do with a click.

// How far a scroll container must move (px, positive = down) for `el` to sit fully
// inside it, "nearest"-style: 0 when it already does. Deliberately arithmetic
// rather than el.scrollIntoView() — that also scrolls ANCESTORS and animates, so it
// fought both the viewer's own smooth scroll and the thumbnail reorder drag.
function nearestScrollDelta(viewTop, viewBottom, elTop, elBottom, pad) {
  const p = pad || 0;
  if (elTop < viewTop + p) return elTop - (viewTop + p);
  if (elBottom > viewBottom - p) return elBottom - (viewBottom - p);
  return 0;
}

let thumbFocusIdx = -1;

// Highlight the thumbnail of the page at the top of the viewport and bring it into
// the panel. Cheap enough for the scroll path: it exits on the first line unless
// the page actually changed.
function syncThumbFocus() {
  if (!state.numPages) return;
  const i = currentPageIndex();
  if (i === thumbFocusIdx) return;
  thumbFocusIdx = i;
  const wrap = $("thumbs");
  if (!wrap) return;
  const prev = wrap.querySelector(".thumb.current");
  if (prev) prev.classList.remove("current");
  const el = wrap.querySelector(`.thumb[data-index="${i}"]`);
  if (!el) return;
  el.classList.add("current");
  // Never move the list out from under a reorder drag — wireThumb picks the insert
  // gap from the cursor's Y against a thumb's midpoint (BI-33), and scrolling
  // mid-drag would change which gap that is.
  if (state.dragSrc != null) return;
  const wr = wrap.getBoundingClientRect();
  if (!wr.height) return; // panel collapsed / hidden — nothing to scroll
  const er = el.getBoundingClientRect();
  const d = nearestScrollDelta(wr.top, wr.bottom, er.top, er.bottom, 12);
  if (d) wrap.scrollTop += d;
}

function refreshSelectionUI() {
  document.querySelectorAll(".thumb").forEach((d) => {
    const idx = +d.dataset.index;
    d.classList.toggle("selected", state.selected.has(idx));
    const c = d.querySelector(".thumb-check");
    if (c) c.checked = state.selected.has(idx);
  });
  updatePageCount();
}

// ---- thumbnail interaction (select + drag reorder) -----------------------

// Drop-gap cue for the page column. BOTH kinds of drag into the strip — reordering a
// page and dropping a PDF in from the OS — land in a GAP BETWEEN two pages, never "on"
// a page, so the cue has to name the gap: a bar under the page above it and a bar over
// the page below it. Before v0.2.52 the reorder drag only lit the hovered thumbnail's
// border, which answers "which page am I over" and not "where will it go" — and the
// two differ, because the hovered page has a gap on each side.
//
// A gap index is the SAME number `insertBuffersAt` already takes: gap g means "between
// page g-1 and page g", so 0 is above the first page and numPages is below the last.
// Picked from the cursor's Y against the thumbnail's horizontal midline — that is the
// arithmetic BI-33 pins (one column at every width; a grid layout would make
// "above/below" the wrong question), and it is unchanged here.
const THUMB_CUES = ["insert-before", "insert-after"];
function clearThumbCues() {
  document
    .querySelectorAll(".thumb.insert-before, .thumb.insert-after")
    .forEach((el) => el.classList.remove(...THUMB_CUES));
}
// Clear globally, then light both sides of `gap`. Global rather than per-element on
// purpose: dragover on the newly-entered thumbnail and dragleave on the one just left
// are not ordered against each other, so a handler that only cleaned up its own
// element could wipe a cue the other had just drawn. Doing the whole strip every time
// is self-healing and costs one querySelectorAll per dragover event.
function showThumbGapCue(gap) {
  clearThumbCues();
  const at = (k) => document.querySelector(`#thumbs .thumb[data-index="${k}"]`);
  const above = at(gap - 1);
  const below = at(gap);
  if (above) above.classList.add("insert-after");
  if (below) below.classList.add("insert-before");
}
// Which gap the cursor is aiming at, given the thumbnail it is over.
function thumbGapAt(div, i, e) {
  const r = div.getBoundingClientRect();
  return e.clientY > r.top + r.height / 2 ? i + 1 : i;
}
// `reorderPage` splices the page OUT before splicing it back IN, so an index measured
// on the original list shifts by one once the page being moved sat before it.
const gapToReorderIndex = (gap, from) => (gap > from ? gap - 1 : gap);
// The two gaps either side of a page are where it already is — dropping there is a
// no-op, and a no-op still costs a full document rewrite + re-render + undo step.
const gapIsNoOp = (gap, from) => gap === from || gap === from + 1;

function wireThumb(div) {
  const i = +div.dataset.index;

  // Checkbox = explicit multi-select (no modifier key needed).
  const check = div.querySelector(".thumb-check");
  if (check) {
    check.addEventListener("click", (e) => e.stopPropagation());
    check.addEventListener("change", () => {
      if (check.checked) state.selected.add(i);
      else state.selected.delete(i);
      state.lastClicked = i;
      refreshSelectionUI();
      updateToolbar();
    });
  }

  div.addEventListener("click", (e) => {
    if (e.ctrlKey || e.metaKey) {
      state.selected.has(i) ? state.selected.delete(i) : state.selected.add(i);
    } else if (e.shiftKey && state.lastClicked != null) {
      const [a, b] = [state.lastClicked, i].sort((x, y) => x - y);
      state.selected.clear();
      for (let k = a; k <= b; k++) state.selected.add(k);
    } else {
      state.selected.clear();
      state.selected.add(i);
      scrollToPage(i);
    }
    state.lastClicked = i;
    refreshSelectionUI();
    updateToolbar();
  });

  div.addEventListener("contextmenu", (e) => openThumbMenu(e, i));

  div.addEventListener("dragstart", (e) => {
    state.dragSrc = i;
    div.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    // Mark as an internal move so the window file-drop handler ignores it.
    e.dataTransfer.setData("application/x-thumb", String(i));
    // Offer these pages to the OTHER windows too. This changes nothing about the
    // drag itself — main answers a drop that lands back inside this window with
    // silence, so the reorder below is untouched (docs/SPEC-page-drag.md, BI-57).
    if (window.PageMove) window.PageMove.dragStart(i);
  });
  // dragend fires after drop, and ALSO when the drag is abandoned outside the strip —
  // which is the only place `state.dragSrc` gets cleaned up in that case. Leaving it
  // set would make the next hover over any thumbnail draw reorder cues for a drag that
  // ended long ago.
  div.addEventListener("dragend", (e) => {
    div.classList.remove("dragging");
    state.dragSrc = null;
    clearThumbCues();
    // Where the drop actually landed is main's to answer: screen coordinates from
    // inside a WebContentsView are off by the window frame (TABS-2B-DESIGN §2.3).
    // Not awaited — this cleanup must stay synchronous. Shift = move, read here at
    // the drop rather than at the grab, so the user can still change their mind
    // mid-drag.
    if (window.PageMove) window.PageMove.dragEnd(!!(e && e.shiftKey));
  });
  // Drop targets: internal reorder (state.dragSrc set) OR an external PDF file
  // dragged from the OS. Both resolve to a gap between two pages and both show the
  // same two-bar cue — one code path, so the picture can't disagree with the result.
  const fileDrag = (e) =>
    e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  div.addEventListener("dragover", (e) => {
    if (fileDrag(e)) {
      e.preventDefault();
      e.stopPropagation(); // keep the window "open fresh" handler from firing
      e.dataTransfer.dropEffect = "copy";
      showThumbGapCue(thumbGapAt(div, i, e));
      return;
    }
    if (state.dragSrc == null) return;
    const gap = thumbGapAt(div, i, e);
    // The gaps on either side of the dragged page mean "leave it where it is". Refuse
    // the drop instead of accepting a rewrite that changes nothing: no preventDefault
    // means the cursor shows "not allowed", so the user can see it before letting go.
    if (gapIsNoOp(gap, state.dragSrc)) {
      clearThumbCues();
      e.dataTransfer.dropEffect = "none";
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    showThumbGapCue(gap);
  });
  div.addEventListener("drop", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    clearDropCue(); // stopPropagation hides this drop from the window handler
    const gap = thumbGapAt(div, i, e);
    clearThumbCues();
    if (fileDrag(e)) {
      const buffers = [];
      for (const f of e.dataTransfer.files) {
        if (f.name.toLowerCase().endsWith(".pdf"))
          buffers.push(new Uint8Array(await f.arrayBuffer()));
      }
      if (buffers.length) await insertBuffersAt(buffers, gap);
      return;
    }
    const from = state.dragSrc;
    state.dragSrc = null;
    if (from == null || gapIsNoOp(gap, from)) return;
    reorderPage(from, gapToReorderIndex(gap, from));
  });
}

// ---- thumbnail right-click menu ------------------------------------------
//
// Page management where the pages actually are, so the common operations don't
// need a trip to the toolbar. It reuses the ONE in-page menu widget owned by
// capture.js (window.Capture.showMenu) — same look, same dismiss rules, and
// opening this one closes the page menu and vice versa.
//
// Licence gating here is at the FUNCTION level (addBlankPageAt / insertFileAt /
// extractSelected / openSplit all call gateProFeature() themselves). These are
// generated <div>s, not <button id=…>, so the GATED_BTNS capture guard cannot
// see them — same arrangement as drag-drop insert. See BI-26.
function openThumbMenu(e, i) {
  if (!state.bytes || !state.numPages) return;
  // Page structure is frozen while annotating / text-editing, exactly as the
  // toolbar is (updateToolbar) — offering the commands here would be a lie.
  if ((window.Editor && window.Editor.active) || (window.TextEdit && window.TextEdit.active)) return;
  if (!(window.Capture && window.Capture.showMenu)) return; // capture.js absent → native menu
  e.preventDefault();
  e.stopPropagation();

  // Right-clicking OUTSIDE the current selection acts on that one page (the
  // convention everywhere from Explorer to Acrobat); right-clicking INSIDE it
  // keeps the multi-page selection intact.
  if (!state.selected.has(i)) {
    state.selected.clear();
    state.selected.add(i);
    state.lastClicked = i;
    refreshSelectionUI();
    updateToolbar();
  }

  const sel = [...state.selected].sort((a, b) => a - b);
  const many = sel.length > 1;
  const tr = (vi, params) => (window.t ? window.t(vi, params) : vi);
  // Deleting every page is refused by deletePages(); grey it out up front rather
  // than letting the user pick a command that can only fail.
  const canDelete = sel.length < state.numPages;
  const canReplace = !!(window.PageRange && window.PageRange.contiguousRun(sel));

  window.Capture.showMenu(e.clientX, e.clientY, [
    {
      header: many
        ? tr("{n} trang đang chọn", { n: sel.length })
        : tr("Trang {n}", { n: i + 1 }),
    },
    { label: tr("Xoay trái 90°"), onClick: () => rotateSelected(-90) },
    { label: tr("Xoay phải 90°"), onClick: () => rotateSelected(90) },
    { separator: true },
    { label: tr("Thêm trang trắng phía trên"), onClick: () => addBlankPageAt(i) },
    { label: tr("Thêm trang trắng phía dưới"), onClick: () => addBlankPageAt(i + 1) },
    { label: tr("Chèn PDF khác phía dưới…"), onClick: () => insertFileAt(i + 1) },
    // Thay trang (v0.2.72). Greyed — not hidden — on a selection with a gap, so the
    // command stays discoverable and the label says what would make it work.
    {
      label: !canReplace
        ? tr("Thay trang bằng PDF khác… (chọn các trang liền nhau)")
        : many
          ? tr("Thay các trang đang chọn bằng PDF khác…")
          : tr("Thay trang này bằng PDF khác…"),
      enabled: canReplace,
      onClick: () => replaceSelectedFromFile(),
    },
    { separator: true },
    {
      label: many ? tr("Tách các trang đang chọn ra file mới…") : tr("Tách trang này ra file mới…"),
      onClick: () => extractSelected(),
    },
    { label: tr("Tách thành nhiều file…"), onClick: () => openSplit() },
    // The keyboard-and-mouse route into the cross-document page move. It exists
    // because the drag gesture cannot reach another TAB — only the active tab's view
    // is on screen — and because a menu is testable where a drag is not
    // (docs/SPEC-page-drag.md §4).
    ...(window.PageMove
      ? [
          {
            label: many
              ? tr("Chuyển các trang đang chọn sang tài liệu khác…")
              : tr("Chuyển trang này sang tài liệu khác…"),
            onClick: () => window.PageMove.openSendMenu(e.clientX, e.clientY, i),
          },
        ]
      : []),
    { separator: true },
    // Ẩn / Bỏ ẩn. The two are mutually exclusive on any given selection, so only the one
    // that can actually run is offered — a menu that lists "Bỏ ẩn" for an ordinary page
    // teaches the user that the command is broken.
    ...(window.PageVault && sel.some((i) => !state.vaultPages.has(i))
      ? [
          {
            label: many ? tr("Ẩn các trang đang chọn bằng mật khẩu…") : tr("Ẩn trang này bằng mật khẩu…"),
            // Refused by hidePagesWithPassword anyway; greyed out here so the user is not
            // invited to type a password for an operation that cannot complete.
            enabled: sel.filter((i) => !state.vaultPages.has(i)).length < state.numPages,
            onClick: () => hidePagesWithPassword(sel),
          },
        ]
      : []),
    ...(window.PageVault && sel.some((i) => state.vaultPages.has(i))
      ? [
          {
            label: sel.filter((i) => state.vaultPages.has(i)).length > 1
              ? tr("Bỏ ẩn các trang đang chọn…")
              : tr("Bỏ ẩn trang này…"),
            onClick: () => unhidePagesWithPassword(sel),
          },
        ]
      : []),
    ...(state.vaultPages.size
      ? [{ label: tr("Xuất bản sao KHÔNG kèm trang ẩn…"), onClick: () => exportWithoutHiddenPages() }]
      : []),
    { separator: true },
    {
      label: many ? tr("Xoá các trang đang chọn") : tr("Xoá trang này"),
      enabled: canDelete,
      danger: true,
      onClick: () => deleteSelected(),
    },
    {
      label: tr("Xoá nhiều trang theo khoảng…"),
      danger: true,
      onClick: () => openDeleteRange(),
    },
  ]);
}

// ---- structural operations (pdf-lib) -------------------------------------

async function reorderPage(from, to) {
  const order = [...Array(state.numPages).keys()];
  const [m] = order.splice(from, 1);
  order.splice(to, 0, m);
  showOverlay("Đang sắp xếp…");
  pushUndo();
  try {
    // Moved IN PLACE (PageRange.movePageInDoc), not rebuilt with create()+copyPages:
    // a rebuild left the catalog behind — bookmarks, form, page labels — so one dragged
    // thumbnail wiped the file's bookmarks. See the comment on movePageInDoc.
    const doc = await PDFDocument.load(state.bytes);
    window.PageRange.movePageInDoc(doc, from, to);
    state.bytes = await doc.save();
    state.selected = new Set([order.indexOf(from)]);
    await renderAll();
  } finally {
    hideOverlay();
  }
}

async function rotateSelected(delta) {
  // Same feedback as deleteSelected: the native menu item is always enabled, so a
  // silent return here was a menu click that visibly did nothing.
  if (state.selected.size === 0) {
    toast("Tick chọn trang cần xoay trước.", "bad");
    return;
  }
  showOverlay("Đang xoay…");
  pushUndo();
  try {
    const doc = await PDFDocument.load(state.bytes);
    const pages = doc.getPages();
    for (const i of state.selected) {
      const p = pages[i];
      const cur = p.getRotation().angle;
      p.setRotation(degrees((((cur + delta) % 360) + 360) % 360));
    }
    state.bytes = await doc.save();
    await renderAll();
  } finally {
    hideOverlay();
  }
}

// Core page removal, shared by the sidebar selection / Delete key (deleteSelected),
// the thumbnail page menu, and "Xoá nhiều trang theo khoảng". `indices` are 0-based
// in any order; duplicates and out-of-range values are dropped. Returns true when
// the document actually changed. Removal runs high→low so earlier removals can't
// shift the indices still to be removed.
async function deletePages(indices) {
  if (!state.bytes) return false;
  const uniq = [...new Set(indices)].filter((i) => Number.isInteger(i) && i >= 0 && i < state.numPages);
  if (!uniq.length) {
    toast("Không có trang nào để xóa.", "bad");
    return false;
  }
  if (uniq.length >= state.numPages) {
    toast("Không thể xóa tất cả trang.", "bad");
    return false;
  }
  showOverlay("Đang xóa…");
  pushUndo();
  try {
    const doc = await PDFDocument.load(state.bytes);
    uniq.sort((a, b) => b - a).forEach((i) => doc.removePage(i));
    state.bytes = await doc.save();
    state.selected.clear();
    await renderAll();
    return true;
  } finally {
    hideOverlay();
  }
}

async function deleteSelected() {
  if (state.selected.size === 0) {
    toast("Tick chọn trang cần xóa trước.", "bad");
    return;
  }
  await deletePages([...state.selected]);
}

// ---- trang ẩn có khoá (page vault) ---------------------------------------
//
// The PDF surgery and the crypto live in renderer/page-vault.js, which is DOM-free and
// has its own grid (`npm run test:vault`). Everything below is the part that needs the
// app: the menu, the dialogs, the badge, and the one thing the grid cannot check —
// scrubbing the plaintext out of undo and out of the crash-recovery file.

// Refresh state.vaultPages from the canonical bytes. Called from renderAll, so it runs
// after every structural edit and every undo — which is what keeps the badge honest when
// pages move around. The cheap marker scan means an ordinary document never pays for a
// pdf-lib parse here (measured: ~53 ms on a 200-page file, far too much per render).
async function scanVaultPages() {
  state.vaultPages = new Set();
  const PV = window.PageVault;
  if (!PV || !state.bytes || !PV.looksLikeVaultFile(state.bytes)) return;
  try {
    const doc = await PDFDocument.load(state.bytes);
    for (const i of PV.vaultPageIndices(doc)) state.vaultPages.add(i);
  } catch (_) {
    // A document pdf-lib cannot parse is one the rest of the app cannot edit either;
    // the viewer still works, so degrade to "no badge" rather than failing the render.
  }
}

// The "🔒 Trang này đã được ẩn" sheet, rasterised. Vietnamese needs diacritics, and
// pdf-lib's built-in fonts are Latin-1 only, so the choice is embedding a font subset or
// drawing on a canvas. A canvas is what every other Vietnamese-text-into-PDF path in this
// app already does (renderTextPng), and it keeps page-vault.js node-testable by leaving
// the drawing out of it entirely. Its own canvas, never the viewer's — BI-4.
function vaultLabelPng() {
  const RS = 3;
  const W = 460 * RS;
  const H = 150 * RS;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const cx = c.getContext("2d");
  cx.textAlign = "center";
  cx.fillStyle = "#3a3a3a";
  cx.font = `700 ${34 * RS}px system-ui, "Segoe UI", Arial, sans-serif`;
  cx.fillText("🔒 TRANG ĐÃ ẨN", W / 2, 48 * RS);
  cx.fillStyle = "#666";
  cx.font = `${17 * RS}px system-ui, "Segoe UI", Arial, sans-serif`;
  cx.fillText("Nội dung trang này được mã hoá và cần mật khẩu để xem.", W / 2, 90 * RS);
  cx.fillText("Mở bằng Nabu PDF: chuột phải lên trang → Bỏ ẩn trang.", W / 2, 118 * RS);
  return b64ToU8(c.toDataURL("image/png").split(",")[1]);
}

// Modal for SETTING a vault password (password + confirmation + hint). Resolves to
// { password, hint } or null. Separate from promptPassword() above, which asks for the
// password of an already-encrypted FILE and has nothing to confirm.
function promptVaultPassword(nPages) {
  return new Promise((resolve) => {
    const modal = $("vault-modal");
    const pw = $("vault-pw");
    const pw2 = $("vault-pw2");
    const hint = $("vault-hint");
    const err = $("vault-err");
    pw.value = "";
    pw2.value = "";
    hint.value = "";
    pw.type = "password";
    pw2.type = "password";
    err.hidden = true;
    $("vault-sub").textContent =
      nPages > 1
        ? `${nPages} trang sẽ được mã hoá AES-256 và thay bằng trang giữ chỗ có khoá.`
        : "Trang được mã hoá AES-256 và thay bằng một trang giữ chỗ có khoá.";
    modal.hidden = false;
    pw.focus();
    const done = (val) => {
      modal.hidden = true;
      $("vault-ok").onclick = null;
      $("vault-cancel").onclick = null;
      $("vault-toggle").onclick = null;
      pw.onkeydown = null;
      pw2.onkeydown = null;
      resolve(val);
    };
    const submit = () => {
      // Refusing an empty password here rather than in page-vault.js as well is not
      // duplication: this one can point at the field, and the library one is the guard
      // for every other caller.
      if (!pw.value) {
        err.textContent = "Hãy đặt một mật khẩu.";
        err.hidden = false;
        pw.focus();
        return;
      }
      if (pw.value !== pw2.value) {
        err.textContent = "Hai lần nhập không khớp — gõ lại cho chắc.";
        err.hidden = false;
        pw2.focus();
        pw2.select();
        return;
      }
      done({ password: pw.value, hint: hint.value.trim() });
    };
    $("vault-ok").onclick = submit;
    $("vault-cancel").onclick = () => done(null);
    $("vault-toggle").onclick = () => {
      const show = pw.type === "password";
      pw.type = pw2.type = show ? "text" : "password";
    };
    const key = (e) => {
      if (e.key === "Enter") submit();
      else if (e.key === "Escape") done(null);
    };
    pw.onkeydown = key;
    pw2.onkeydown = key;
    hint.onkeydown = key;
  });
}

// Hide `indices` behind a password.
//
// THE UNDO HISTORY IS DROPPED ON PURPOSE, and it is the reason this cannot live in
// page-vault.js. pushUndo() keeps a snapshot of the bytes BEFORE the hide in memory, and
// autosaveTick writes snapshots into the crash-recovery folder on disk. Leaving either in
// place would mean the plaintext of a page the user just hid is still sitting there —
// which is the sort of thing a security feature must not do quietly. So the timeline is
// reset and the recovery slot is rewritten from the sealed bytes. The user loses Ctrl+Z
// for this one action; they get the page back with the password they just typed, and the
// dialog says so before they commit.
async function hidePagesWithPassword(indices) {
  if (gateProFeature()) return false;
  const PV = window.PageVault;
  if (!PV) {
    toast("Không nạp được page-vault.js — khởi động lại app.", "bad");
    return false;
  }
  const list = [...new Set(indices)].filter((i) => Number.isInteger(i) && !state.vaultPages.has(i));
  if (!list.length) {
    toast("Không có trang nào để ẩn (trang đang chọn đã ẩn rồi?).", "bad");
    return false;
  }
  if (list.length >= state.numPages) {
    toast("Không thể ẩn toàn bộ trang — phải chừa lại ít nhất một trang.", "bad");
    return false;
  }
  const got = await promptVaultPassword(list.length);
  if (!got) return false;
  showOverlay("Đang mã hoá và ẩn trang…");
  try {
    const doc = await PDFDocument.load(state.bytes);
    const n = await PV.hidePages(doc, list, got.password, {
      hint: got.hint,
      labelPng: vaultLabelPng(),
    });
    if (!n) {
      toast("Không ẩn được trang nào.", "bad");
      return false;
    }
    state.bytes = await doc.save();
    state.contentRemoved = true; // BI-130: bản rõ của trang ẩn không được nằm lại trong một revision cũ
    // NOT pushUndo(): see the note above. markDirty still has to run so the ● indicator,
    // the close guard and the (rewritten) recovery snapshot all know the file changed.
    resetHistory();
    const wasDirty = state.dirty;
    state.dirty = true;
    updateDirtyIndicator();
    if (!wasDirty) checkSignedOnEdit(); // BI-146: đường này đặt cờ bẩn thẳng, KHÔNG qua markDirty ⇒ phải tự gọi quét
    await scrubRecoverySnapshot();
    state.selected.clear();
    await renderAll();
    toast(
      n > 1 ? `Đã ẩn ${n} trang. Không hoàn tác được — dùng mật khẩu để mở lại.`
            : "Đã ẩn 1 trang. Không hoàn tác được — dùng mật khẩu để mở lại.",
      "good"
    );
    return true;
  } catch (err) {
    toast("Ẩn trang lỗi: " + (err && err.message ? err.message : err), "bad");
    return false;
  } finally {
    hideOverlay();
  }
}

// Overwrite the crash-recovery slot with the CURRENT (sealed) bytes, so the pre-hide
// plaintext that autosave may already have written is gone. Best-effort by design: this
// is a scrub, and a failure to scrub must never block the hide that just succeeded.
async function scrubRecoverySnapshot() {
  try {
    if (!state.docId || !window.desktop.recovery) return;
    lastAutosaveLen = -1; // force the next tick to write rather than skip on an equal length
    // BI-137: `scrub:true` ⇒ main XOÁ bản cũ (bản rõ trước khi ẩn) rồi mới ghi, vì ghi nguyên tử giữ bản cũ tới phút chót.
    // Và `srcPath` (không phải `path` — main đọc `srcPath`, nên trước đây manifest mất đường dẫn gốc sau khi ẩn trang).
    await window.desktop.recovery.save({
      docId: state.docId,
      name: state.name,
      srcPath: state.path,
      bytes: state.bytes,
      scrub: true,
    });
  } catch (_) {
    /* best effort */
  }
}

// Bring hidden pages back.
//
// DELIBERATELY NOT GATED behind the licence. Hiding is a Pro action; getting your own
// pages back is not something to hold hostage if an activation lapses.
async function unhidePagesWithPassword(indices) {
  const PV = window.PageVault;
  if (!PV) return false;
  const list = [...new Set(indices)].filter((i) => state.vaultPages.has(i));
  if (!list.length) {
    toast("Trang đang chọn không phải trang đã ẩn.", "bad");
    return false;
  }
  // Show the hint the file carries, if the person who hid it left one.
  let hint = "";
  try {
    const probe = await PDFDocument.load(state.bytes);
    const info = PV.vaultInfo(probe, probe.getPage(list[0]));
    hint = info && info.hint ? info.hint : "";
  } catch (_) { /* the prompt just goes without a hint */ }

  for (;;) {
    const pw = await promptPassword(hint ? "Gợi ý: " + hint : "");
    if (pw == null) return false;
    showOverlay("Đang giải mã trang ẩn…");
    try {
      const doc = await PDFDocument.load(state.bytes);
      const n = await PV.unhidePages(doc, list, pw);
      // BI-3: the undo step goes in BEFORE the bytes move. Unlike hiding, restoring puts
      // plaintext back on purpose, so there is nothing to scrub and undo is welcome.
      pushUndo();
      state.bytes = await doc.save();
      state.selected.clear();
      await renderAll();
      toastJoined(doc, n > 1 ? `Đã mở lại ${n} trang ẩn.` : "Đã mở lại trang ẩn.");
      return true;
    } catch (err) {
      if (err && err.code === "BAD_PASSWORD") {
        toast("Sai mật khẩu — thử lại.", "bad");
        continue; // the document was not touched; page-vault.js reads before it writes
      }
      toast("Không mở được trang ẩn: " + (err && err.message ? err.message : err), "bad");
      return false;
    } finally {
      hideOverlay();
    }
  }
}

// "Xuất bản sao không kèm trang ẩn" — the copy to send outside, with the ciphertext left
// behind entirely. Offered only when the document actually has hidden pages.
//
// Ungated for the same reason unhide is: this is the safety valve on a feature whose whole
// point is confidentiality. Making someone re-activate a licence before they can produce a
// shareable copy would push them toward sending the one that still carries the ciphertext.
async function exportWithoutHiddenPages() {
  const PV = window.PageVault;
  if (!PV || !state.vaultPages.size) return;
  showOverlay("Đang tạo bản sao…");
  try {
    const doc = await PDFDocument.load(state.bytes);
    const { bytes, dropped } = await PV.exportWithoutVaults(doc);
    const base = state.name.replace(/\.pdf$/i, "");
    const res = await window.desktop.savePdf(bytes, `${base}_khong_trang_an.pdf`);
    if (res.saved) toast(`Đã lưu bản sao (bỏ ${dropped} trang ẩn): ` + res.path, "good");
  } catch (err) {
    toast("Xuất bản sao lỗi: " + (err && err.message ? err.message : err), "bad");
  } finally {
    hideOverlay();
  }
}

// Modal position picker shared by Merge + Insert. Resolves to a 0-based insertion
// index (0 = before page 1, numPages = after the last page), or null if cancelled.
function choosePosition(title) {
  return new Promise((resolve) => {
    const modal = $("pos-modal");
    const mode = $("pos-mode");
    const afterRow = $("pos-after-row");
    const afterInp = $("pos-after");
    $("pos-title").textContent = title;
    afterInp.max = String(state.numPages);
    // Default to "after the currently-selected page" when a page is selected.
    if (state.selected.size) {
      mode.value = "after";
      afterInp.value = String(Math.max(...state.selected) + 1);
    } else {
      mode.value = "end";
    }
    const syncRow = () => {
      afterRow.hidden = mode.value !== "after";
      $("pos-hint").textContent = `Tài liệu hiện có ${state.numPages} trang.`;
    };
    syncRow();
    mode.onchange = syncRow;
    modal.hidden = false;
    const done = (val) => {
      modal.hidden = true;
      mode.onchange = null;
      $("pos-ok").onclick = null;
      $("pos-cancel").onclick = null;
      resolve(val);
    };
    $("pos-cancel").onclick = () => done(null);
    $("pos-ok").onclick = () => {
      if (mode.value === "start") return done(0);
      if (mode.value === "end") return done(state.numPages);
      const n = Math.min(state.numPages, Math.max(1, parseInt(afterInp.value, 10) || 1));
      done(n); // "after page n" (1-based) → insertion index n
    };
  });
}

// Describe an insertion index for toast feedback.
function posLabel(at) {
  if (at <= 0) return "vào đầu tài liệu";
  if (at >= state.numPages) return "vào cuối tài liệu";
  return "sau trang " + at;
}

// BI-162: báo xong một lần ghép, chèn, thay trang, gộp. Trang mang theo cột, vách đếm theo cao độ của file khác thì nói ngay, vì m³ của chúng
// đang để trống chờ người dùng xem lại. `doc` là tài liệu SAU khi ghép; TakeoffStore.join() phải được gọi trước lúc chép trang.
function toastJoined(doc, msg) {
  const odd = window.TakeoffStore ? window.TakeoffStore.strangers(doc) : [];
  const rc = window.TakeoffStore ? window.TakeoffStore.rcMixed(doc) : undefined; // BI-163
  if (!odd.length && rc === undefined) return toast(msg, "good");
  const list = odd.slice(0, 5).join(", ") + (odd.length > 5 ? "…" : "");
  const say = [
    odd.length && window.t("Chưa tính khối lượng của {list}: sàn, dầm ở đó khác file này hoặc chưa khai.", { list }),
    rc !== undefined && window.t(rc ? "Các file chọn khác nhau về bê tông lanh tô, bổ trụ, giằng: nay đều cộng vào tổng bê tông." : "Các file chọn khác nhau về bê tông lanh tô, bổ trụ, giằng: nay đều tách riêng khỏi tổng bê tông."),
  ].filter(Boolean).join(" ");
  toast(msg.replace(/\.?$/, ". ") + say, "", {
    label: window.t("Mở phần đếm"),
    onClick: () => window.Takeoff && window.Takeoff.openTags(),
  });
}

async function mergeFiles() {
  if (gateProFeature()) return;
  // Before the file picker, not after: with no document open the native menu used to
  // let the user pick files and a position, then PDFDocument.load(null) threw inside
  // a handler with no catch — no toast, nothing merged. (Combining files WITHOUT an
  // open document is "Gộp file", openCombine.)
  if (!state.bytes) {
    toast("Mở PDF trước.", "bad");
    return;
  }
  const files = await window.desktop.openPdf({ multi: true });
  if (!files.length) return;
  const at = await choosePosition("Ghép PDF — chọn vị trí");
  if (at == null) return; // cancelled
  const where = posLabel(at);
  showOverlay("Đang ghép…");
  pushUndo();
  try {
    const doc = await PDFDocument.load(state.bytes);
    let pos = at;
    let added = 0;
    for (const f of files) {
      const other = await PDFDocument.load(toU8(f.data));
      if (window.TakeoffStore) window.TakeoffStore.join(doc, other);
      const pages = await doc.copyPages(other, other.getPageIndices());
      pages.forEach((p) => doc.insertPage(pos++, p));
      added += pages.length;
    }
    state.bytes = await doc.save();
    state.selected = new Set([at]); // land on the first merged page
    await renderAll();
    toastJoined(doc, `Đã ghép ${files.length} file (+${added} trang) ${where}.`);
  } finally {
    hideOverlay();
  }
}

async function insertFile() {
  if (gateProFeature()) return;
  // Same as mergeFiles: refuse before the picker (insertBuffersAt would bail silently after it).
  if (!state.bytes) {
    toast("Mở PDF trước.", "bad");
    return;
  }
  const files = await window.desktop.openPdf({ multi: false });
  if (!files.length) return;
  const at = await choosePosition("Chèn trang — chọn vị trí");
  if (at == null) return; // cancelled
  await insertBuffersAt([toU8(files[0].data)], at);
}

// Same as insertFile, minus the position dialog: the page menu already knows
// where the user right-clicked, so asking again would be a pointless step.
async function insertFileAt(at) {
  if (gateProFeature()) return;
  const files = await window.desktop.openPdf({ multi: false });
  if (!files.length) return;
  await insertBuffersAt([toU8(files[0].data)], at);
}

// Core insert shared by the picker (insertFile) and drag-drop onto the thumbnail
// strip. `buffers` = list of PDF byte arrays inserted in order at index `at`.
// `from`: name of the window the pages were dragged from. The message is said HERE because a second toast would replace the BI-162 warning.
async function insertBuffersAt(buffers, at, from) {
  if (gateProFeature()) return; // also covers drag-drop onto the thumbnail strip
  if (!state.bytes || !buffers.length) return;
  if (window.Takeoff && !(await window.Takeoff.finish())) return; // BI-152: thả trang vào giữa lúc đang đánh dấu điểm
  const where = posLabel(at);
  showOverlay("Đang chèn…");
  pushUndo();
  try {
    const doc = await PDFDocument.load(state.bytes);
    let pos = at;
    let added = 0;
    for (const b of buffers) {
      const other = await PDFDocument.load(b);
      if (window.TakeoffStore) window.TakeoffStore.join(doc, other);
      const pages = await doc.copyPages(other, other.getPageIndices());
      pages.forEach((p) => doc.insertPage(pos++, p));
      added += pages.length;
    }
    state.bytes = await doc.save();
    state.selected = new Set([at]); // land on the first inserted page
    await renderAll();
    toastJoined(doc, from ? window.t("Đã nhận {n} trang từ {from}.", { n: added, from }) : `Đã chèn ${added} trang ${where}.`);
  } finally {
    hideOverlay();
  }
}

// ---- thay trang bằng trang của PDF khác (PDF24's "Replace pages", v0.2.72) ----
//
// Right-click a page (or a contiguous run of ticked pages) → "Thay trang…" → pick a
// PDF → choose ALL of its pages or a range → the run is removed and the chosen
// source pages take its place. One pushUndo, one load/save: Ctrl+Z gives back the
// document exactly as it was.
//
// The arithmetic (which pages go, which come in, in what order) is
// PageRange.replacePlan and the pdf-lib surgery is PageRange.replaceInDoc — both
// DOM-free and run against real pdf-lib documents by `npm run test:pages`. Only the
// dialog lives here. A selection with a GAP is refused on purpose (see
// contiguousRun): "replace pages 2 and 5 with three pages" has no single meaning, and
// a guess that lands pages in the wrong place of a contract is silent data loss.

// Resolve the modal: null (cancelled) or the source range spec ("" = all pages).
function askReplaceSpec(run, srcName, srcCount) {
  return new Promise((resolve) => {
    const tr = (vi, p) => (window.t ? window.t(vi, p) : vi);
    const modal = $("replace-modal");
    const all = $("replace-all");
    const pick = $("replace-pick");
    const inp = $("replace-spec");
    const hint = $("replace-hint");
    const ok = $("replace-ok");
    const target =
      run.count > 1
        ? tr("trang {a}–{b}", { a: run.start + 1, b: run.start + run.count })
        : tr("trang {n}", { n: run.start + 1 });
    $("replace-what").textContent = tr("Thay {target} bằng trang của: {name} ({m} trang).", {
      target,
      name: srcName,
      m: srcCount,
    });
    $("replace-all-label").textContent = tr("Tất cả {m} trang", { m: srcCount });
    all.checked = true;
    inp.value = "";
    const sync = () => {
      const spec = pick.checked ? inp.value : "";
      const plan = window.PageRange.replacePlan(
        [...Array(run.count).keys()].map((k) => run.start + k),
        state.numPages,
        pick.checked ? spec : null,
        srcCount
      );
      if (plan.error === "empty") {
        hint.textContent = pick.checked && !inp.value.trim()
          ? tr("Nhập các trang của file nguồn, vd 1-3, 5.")
          : tr("Chưa nhận ra trang nào — vd 1-3, 5.");
        ok.disabled = true;
        return;
      }
      if (plan.error) {
        hint.textContent = "";
        ok.disabled = true;
        return;
      }
      hint.textContent = tr("Sẽ thay {target} bằng {k} trang ({list}) — tài liệu còn {n} trang.", {
        target,
        k: plan.take.length,
        list: window.PageRange.formatList(plan.take),
        n: state.numPages - plan.remove + plan.take.length,
      });
      ok.disabled = false;
    };
    all.onchange = pick.onchange = sync;
    // Clicking into / typing in the range box IS choosing "Chỉ các trang được chọn", so
    // the radio follows instead of making the user click it first. The box is never
    // `disabled` for that reason: a disabled input cannot take focus at all, which
    // made this very handler dead code in the first build (caught by the GUI probe).
    const choosePick = () => {
      if (!pick.checked) pick.checked = true;
      sync();
    };
    inp.onfocus = choosePick;
    inp.oninput = choosePick;
    inp.onkeydown = (e) => {
      if (e.key === "Enter" && !ok.disabled) {
        e.preventDefault();
        ok.click();
      }
    };
    const done = (val) => {
      modal.hidden = true;
      all.onchange = pick.onchange = inp.oninput = inp.onfocus = inp.onkeydown = null;
      ok.onclick = null;
      $("replace-cancel").onclick = null;
      resolve(val);
    };
    $("replace-cancel").onclick = () => done(null);
    ok.onclick = () => done(pick.checked ? inp.value : "");
    modal.hidden = false;
    sync();
    // Focus the default action — Enter then means "replace with all pages". (Focusing
    // the range box instead would silently switch the choice to "Chỉ các trang".)
    ok.focus();
  });
}

// Entry point for the thumbnail menu, the Trang ▾ button and the native Page menu.
// Acts on state.selected, which openThumbMenu has already narrowed per BI-26.
async function replaceSelectedFromFile() {
  if (gateProFeature()) return;
  if (!state.bytes || !state.numPages) return;
  // Same freeze as the toolbar and the thumbnail menu: page indices must not move
  // under a live overlay. The native menu is the one route that can still get here.
  if ((window.Editor && window.Editor.active) || (window.TextEdit && window.TextEdit.active)) {
    toast("Bấm Xong ở chế độ chỉnh sửa trước khi thay trang.", "bad");
    return;
  }
  const PR = window.PageRange;
  const run = PR.contiguousRun(state.selected);
  if (!run) {
    toast("Chọn một trang, hoặc các trang liền nhau, để thay.", "bad");
    return;
  }
  const files = await window.desktop.openPdf({ multi: false });
  if (!files.length) return;
  await replaceSelectedWith(toU8(files[0].data), files[0].name);
}

// The part after the file is chosen — split out so it can take bytes from anywhere
// (the picker today; the GUI probe drives it directly, past the native dialog).
async function replaceSelectedWith(srcBytes, name) {
  if (!state.bytes || !state.numPages) return;
  const PR = window.PageRange;
  const run = PR.contiguousRun(state.selected);
  if (!run) return;
  // Parse the source BEFORE the dialog: its page count drives the dialog, and a file
  // pdf-lib cannot open (damaged, or password-protected) should say so now, not after
  // the user has typed a range for it.
  let src;
  try {
    src = await PDFDocument.load(srcBytes);
  } catch (err) {
    const locked = err && /encrypt/i.test(String(err.message || err));
    toast(
      locked
        ? "File nguồn có mật khẩu — mở nó, bỏ mật khẩu rồi thử lại."
        : "Không đọc được file nguồn: " + ((err && err.message) || err),
      "bad"
    );
    return;
  }
  const srcName = name || "file nguồn";
  const spec = await askReplaceSpec(run, srcName, src.getPageCount());
  if (spec == null) return; // cancelled
  const targets = [...Array(run.count).keys()].map((k) => run.start + k);
  const plan = PR.replacePlan(targets, state.numPages, spec, src.getPageCount());
  if (plan.error) return; // the dialog only enables OK on a valid plan
  // A hidden page (page-vault.js) holds the ONLY copy of its original, encrypted.
  // Deleting one is an explicit "Xoá"; replacing is easy to read as "keeps the old one
  // somewhere", so it is spelled out before anything happens.
  const hidden = targets.filter((i) => state.vaultPages.has(i));
  if (
    hidden.length &&
    !(await window.uiConfirm(
      `Trang ${PR.formatList(hidden)} đang được ẩn bằng mật khẩu. Thay trang sẽ xoá luôn nội dung đã ẩn (chỉ còn Ctrl+Z trong lần mở này). Vẫn thay?`,
      { okText: "Vẫn thay", cancelText: "Hủy" }
    ))
  )
    return;
  showOverlay("Đang thay trang…");
  pushUndo();
  try {
    const doc = await PDFDocument.load(state.bytes);
    if (window.TakeoffStore) window.TakeoffStore.join(doc, src);
    const added = await PR.replaceInDoc(doc, src, plan);
    state.bytes = await doc.save();
    state.selected = new Set([...Array(added).keys()].map((k) => plan.start + k));
    state.lastClicked = plan.start;
    await renderAll();
    toastJoined(
      doc,
      `Đã thay ${plan.remove > 1 ? `${plan.remove} trang` : `trang ${plan.start + 1}`} bằng ${added} trang của ${srcName}.`
    );
  } finally {
    hideOverlay();
  }
}

async function addBlankPage() {
  if (gateProFeature()) return;
  if (!state.bytes) return;
  const at = await choosePosition("Thêm trang trắng — chọn vị trí");
  if (at == null) return; // cancelled
  await addBlankPageAt(at);
}

// Insert one blank page at a known index (0 = before page 1). Split out of
// addBlankPage so the thumbnail page menu can drop a page directly above/below
// the page under the cursor without going through the position dialog.
async function addBlankPageAt(at) {
  if (gateProFeature()) return;
  if (!state.bytes) return;
  const where = posLabel(at);
  showOverlay("Đang thêm trang trắng…");
  pushUndo();
  try {
    const doc = await PDFDocument.load(state.bytes);
    // Size the blank page like the page it follows so it blends in (fallback A4).
    const pages = doc.getPages();
    const refIdx = Math.min(Math.max(at - 1, 0), pages.length - 1);
    const ref = pages[refIdx];
    const size = ref ? ref.getSize() : { width: 595.28, height: 841.89 };
    doc.insertPage(at, [size.width, size.height]);
    state.bytes = await doc.save();
    state.selected = new Set([at]); // land on the new blank page
    await renderAll();
    toast(`Đã thêm 1 trang trắng ${where}.`, "good");
  } finally {
    hideOverlay();
  }
}

async function extractSelected() {
  if (gateProFeature()) return;
  if (state.selected.size === 0) {
    toast("Chọn ít nhất 1 trang để tách.", "bad");
    return;
  }
  const order = [...state.selected].sort((a, b) => a - b);
  showOverlay("Đang tách…");
  try {
    const src = await PDFDocument.load(state.bytes);
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, order);
    pages.forEach((p) => out.addPage(p));
    // BI-153: thiếu cao độ tầng thì cột ở file mới thành "chưa tính". File có trang ẩn mà trang tách ra không có tag thì không mang: có thể là cao độ của trang ẩn.
    const TS = window.TakeoffStore;
    if (TS && (!state.vaultPages.size || TS.read(out).tags.length)) TS.copySettings(src, out);
    const bytes = await out.save();
    // Naming every page is unbounded — ~80 pages already exceeds the 255-character
    // limit Windows puts on a filename, and this string becomes the Save dialog's
    // defaultPath. extractFileName keeps the explicit list while it fits and falls
    // back to a summary; covered by desktop/test/page-range.test.js.
    const name = window.PageRange.extractFileName(baseName(state.name), order);
    const res = await window.desktop.savePdf(bytes, name);
    if (res.saved) toast("Đã lưu: " + res.path, "good");
  } finally {
    hideOverlay();
  }
}

// ---- ghép nhiều trang vào một tờ (N-up, v0.2.76) ---------------------------
//
// "2 trang ngang vào 1 trang dọc". The layout maths and the pdf-lib surgery are
// PageNup (page-nup.js: DOM-free, node-tested by `npm run test:nup`; the output was also
// rendered through MuPDF to confirm /Rotate and CropBox). Only the dialog and the write
// protocol live here.
//
// The chosen pages are REPLACED by the sheets inside the open document, as ONE undo step
// (commitBytes): Ctrl+Z gives the document back exactly as it was, and the file on disk
// is untouched until the user saves.
//
// What does not survive, and the dialog says so before it happens: annotations on the
// chosen pages (links, form fields, comments, Nabu's editable ones) — embedPage carries
// only the page's drawing. REFUSED while pages are hidden (BI-74): the document is rebuilt
// from scratch, which would drop what the vault keeps on the catalog.
const NUP_MM = 72 / 25.4;

// Resolve null (cancelled) or { ids, opts } — 0-based page indices and PageNup options.
function askNup() {
  return new Promise((resolve) => {
    const tr = (vi, p) => (window.t ? window.t(vi, p) : vi);
    const PN = window.PageNup;
    const PR = window.PageRange;
    const modal = $("nup-modal");
    const all = $("nup-all");
    const pick = $("nup-pick");
    const inp = $("nup-spec");
    const hint = $("nup-hint");
    const ok = $("nup-ok");
    const per = $("nup-per");
    const sheet = $("nup-sheet");
    const orient = $("nup-orient");
    const margin = $("nup-margin");
    const gap = $("nup-gap");
    const border = $("nup-border");
    $("nup-all-label").textContent = tr("Tất cả {m} trang", { m: state.numPages });
    // Ticked pages become the default scope; otherwise the whole document. The list is
    // spelled out in FULL (max = Infinity): formatList's default ends in "…", which
    // parseSpec would silently drop together with the last page.
    const pre = [...state.selected].sort((a, b) => a - b);
    if (pre.length >= 2) {
      pick.checked = true;
      inp.value = PR.formatList(pre, Infinity);
    } else {
      all.checked = true;
      inp.value = "";
    }
    const chosen = () =>
      pick.checked
        ? [...PR.parseSpec(inp.value, state.numPages)].sort((a, b) => a - b)
        : [...Array(state.numPages).keys()];
    const sync = () => {
      const ids = chosen();
      if (!ids.length) {
        hint.textContent =
          pick.checked && !inp.value.trim()
            ? tr("Nhập các trang cần ghép, vd 1-4, 7.")
            : tr("Chưa nhận ra trang nào — vd 1-4, 7.");
        ok.disabled = true;
        return;
      }
      const p = PN.plan(state.numPages, ids, Number(per.value));
      hint.textContent = tr("Sẽ ghép {k} trang thành {s} tờ — tài liệu còn {n} trang.", {
        k: ids.length,
        s: p.sheets,
        n: p.items.length,
      });
      ok.disabled = false;
    };
    // Typing in the range box IS choosing "Chỉ các trang được chọn" (same rule as the
    // replace dialog; the box is never `disabled` so it can take focus).
    const choosePick = () => {
      if (!pick.checked) pick.checked = true;
      sync();
    };
    all.onchange = pick.onchange = per.onchange = sync;
    inp.onfocus = inp.oninput = choosePick;
    inp.onkeydown = (e) => {
      if (e.key === "Enter" && !ok.disabled) {
        e.preventDefault();
        ok.click();
      }
    };
    const done = (val) => {
      modal.hidden = true;
      all.onchange = pick.onchange = per.onchange = inp.oninput = inp.onfocus = inp.onkeydown = null;
      ok.onclick = null;
      $("nup-cancel").onclick = null;
      resolve(val);
    };
    $("nup-cancel").onclick = () => done(null);
    ok.onclick = () =>
      done({
        ids: chosen(),
        opts: PN.normOpts({
          per: Number(per.value),
          sheet: sheet.value,
          orient: orient.value,
          margin: Number(margin.value) * NUP_MM,
          gap: Number(gap.value) * NUP_MM,
          border: border.checked,
        }),
      });
    modal.hidden = false;
    sync();
    ok.focus();
  });
}

// Entry point: the Trang ▾ menu. FREE on purpose (the project is AGPL-3.0 and the owner
// decided so): no license gate here and `btn-nup` is NOT in GATED_BTNS. Rotate/delete are
// free for the same reason. If it is ever gated, it needs both — BI-9 / BI-26.
async function openNup() {
  if (!state.bytes || !state.numPages) return;
  // Page indices must not move under a live overlay — same freeze as every page command.
  if ((window.Editor && window.Editor.active) || (window.TextEdit && window.TextEdit.active)) {
    toast("Bấm Xong ở chế độ chỉnh sửa trước khi ghép trang.", "bad");
    return;
  }
  if (state.vaultPages.size) {
    toast("Tài liệu đang có trang ẩn — bỏ ẩn (hoặc xuất bản sao không kèm trang ẩn) rồi mới ghép trang.", "bad");
    return;
  }
  const r = await askNup();
  if (!r || !r.ids.length) return;
  await runNup(r.ids, r.opts);
}

async function runNup(ids, opts) {
  const tr = (vi, p) => (window.t ? window.t(vi, p) : vi);
  const PN = window.PageNup;
  let src;
  try {
    src = await PDFDocument.load(state.bytes);
  } catch (err) {
    toast("Không đọc được tài liệu: " + ((err && err.message) || err), "bad");
    return;
  }
  // Say what is lost BEFORE it is lost. Counting entries is exact; guessing which are
  // "important" is not, so the dialog makes no such claim.
  const lost = PN.countAnnots(src, ids);
  if (
    lost &&
    !(await uiConfirm(
      tr(
        "Các trang được chọn có {n} chú thích / liên kết / ô biểu mẫu. Khi ghép, chúng sẽ KHÔNG được giữ (chỉ giữ phần hình của trang). Ctrl+Z hoàn tác được. Vẫn ghép?",
        { n: lost }
      ),
      { okText: tr("Vẫn ghép"), cancelText: tr("Huỷ") }
    ))
  ) {
    return;
  }
  showOverlay("Đang ghép trang…");
  try {
    const plan = PN.plan(state.numPages, ids, opts.per);
    const out = await PDFDocument.create();
    await PN.build(src, out, plan.items, opts, { degrees, rgb: window.PDFLib.rgb });
    if (window.TakeoffStore) window.TakeoffStore.copySettings(src, out); // BI-153: các trang không ghép vẫn còn tag
    const bytes = await out.save(); // anything that can throw has thrown BEFORE the undo step
    const at = plan.items.findIndex((it) => it.sheet);
    await commitBytes(bytes, { select: [at], lastClicked: at });
    toast(
      tr("Đã ghép {k} trang thành {s} tờ — Ctrl+Z để hoàn tác.", { k: plan.chosen.length, s: plan.sheets }),
      "good"
    );
  } catch (err) {
    toast("Lỗi ghép trang: " + ((err && err.message) || err), "bad");
  } finally {
    hideOverlay();
  }
}

// ---- delete a page range, minus exceptions -------------------------------
//
// "Xoá từ trang X đến trang Y, trừ Z" — for the common case of dropping a long
// stretch of pages, where ticking 60 checkboxes is the wrong interaction. The
// arithmetic lives in page-range.js (DOM-free, covered by
// desktop/test/page-range.test.js) because an off-by-one here deletes the wrong
// page of a real document.

function openDeleteRange() {
  if (!state.bytes || !state.numPages) {
    toast("Mở PDF trước.", "bad");
    return;
  }
  const from = $("delrange-from");
  const to = $("delrange-to");
  const ex = $("delrange-except");
  from.max = to.max = String(state.numPages);
  // Seed from the current selection: right-clicking page 12 and choosing this
  // should start at page 12, not page 1.
  const sel = [...state.selected].sort((a, b) => a - b);
  from.value = String(sel.length ? sel[0] + 1 : 1);
  to.value = String(sel.length ? sel[sel.length - 1] + 1 : state.numPages);
  ex.value = "";
  syncDeleteRange();
  $("delrange-modal").hidden = false;
  from.focus();
  from.select();
}

// Live summary under the fields + the OK gate. Returns the computed result so
// runDeleteRange acts on exactly what the user was shown.
function syncDeleteRange() {
  const el = $("delrange-preview");
  const ok = $("delrange-ok");
  const r = window.PageRange.computeRange(
    $("delrange-from").value,
    $("delrange-to").value,
    $("delrange-except").value,
    state.numPages
  );
  ok.disabled = !!r.error;
  el.classList.toggle("is-bad", !!r.error);
  if (r.error === "all") {
    el.textContent = t("Không thể xoá tất cả trang — phải giữ lại ít nhất 1 trang.");
  } else if (r.error) {
    el.textContent = t("Không có trang nào để xoá — kiểm tra lại khoảng trang.");
  } else {
    el.textContent = t("Sẽ xoá {n} trang: {list} · còn lại {kept} trang.", {
      n: r.indices.length,
      list: window.PageRange.formatList(r.indices),
      kept: r.kept,
    });
  }
  return r;
}

async function runDeleteRange() {
  const r = syncDeleteRange();
  if (r.error) return; // the preview already says why; leave the dialog open
  const n = r.indices.length;
  $("delrange-modal").hidden = true;
  if (await deletePages(r.indices)) {
    toast(`Đã xóa ${n} trang. Ctrl+Z để hoàn tác.`, "good");
  }
}

// Save: write silently to the document's existing path; prompt (Save As) only
// when it has none (drag-dropped / never-saved doc) or a silent write fails.
async function saveDoc() {
  if (!state.bytes) return;
  if (window.Takeoff && !(await window.Takeoff.finish())) return; // BI-152: ghi điểm đang đánh dấu, hỏng thì dừng
  if (window.Editor) await window.Editor.bakePending();
  if (state.path) {
    // BI-130: báo main phiên này đã xoá nội dung thật chưa (cờ + trang ẩn đang có). Chỉ `false` mới cho
    // phép đề nghị "Lưu nối thêm" khi đích là file đã ký; main còn tự kiểm sidecar và cổng BI-127.
    const res = await window.desktop.writePdf(state.path, state.bytes, {
      contentRemoved: !!(state.contentRemoved || state.vaultPages.size),
    });
    if (res.saved) {
      markClean();
      toast(res.incremental ? "Đã lưu nối thêm (giữ nguyên bản đã ký): " + res.path : "Đã lưu: " + res.path, "good");
      return;
    }
    // BI-127: người dùng bấm Huỷ ở hộp "file này đã ký số" — dừng hẳn, đừng mở tiếp hộp Lưu
    // thành. (Chọn "Lưu thành bản sao" thì main trả saved:false KHÔNG kèm canceled, và ta rơi
    // xuống saveAsDoc() ngay dưới, đúng ý người dùng.)
    if (res.canceled) return;
    if (res.error) toast("Lưu lỗi: " + res.error + " — chọn nơi lưu khác.", "bad");
  }
  await saveAsDoc();
}

// Save As: always prompt, then adopt the chosen path as the document's location.
async function saveAsDoc() {
  if (!state.bytes) return;
  if (window.Takeoff && !(await window.Takeoff.finish())) return;
  if (window.Editor) await window.Editor.bakePending();
  const res = await window.desktop.savePdf(state.bytes, state.name);
  if (res.saved) {
    state.path = res.path;
    state.name = res.path.split(/[\\/]/).pop() || state.name;
    markClean();
    renderBreadcrumb();
    toast("Đã lưu: " + res.path, "good");
  }
}

// ---- print ---------------------------------------------------------------

// Print the current document. We rasterise every page with pdf.js into a
// print-only container of <img>s, then call window.print() (which Electron maps
// to the OS print dialog — printer, range, copies). This is deliberately NOT
// done by loading the PDF into a hidden BrowserWindow and calling
// webContents.print(): Chromium renders PDFs in a PDFium *plugin* frame that the
// host page's print path doesn't capture, so that route prints a blank page.
// Rasterising to real DOM images prints reliably (same approach pdf.js viewers
// use for print). ~150 DPI keeps text crisp without exploding memory.
const PRINT_DPI = 150;

// Large-format guard. For normal source pages 150 DPI is cheap (A4 ≈ 2.2 MP), but
// a large-format *source* PDF — the actual A0–A2 use case (CAD drawings, posters)
// — explodes: an A0 page at 150 DPI is ~35 MP ≈ 140 MB of canvas, and EVERY page
// is held in #print-root at once → renderer OOM on multi-page jobs. So we cap each
// page's raster by a pixel-area budget: pages under budget (A5–A2) render at the
// full 150 DPI unchanged; only larger sheets have their DPI eased down enough to
// stay memory-safe (A1 ≈ 124 DPI, A0 ≈ 88 DPI — still crisp at large-sheet viewing
// distance). MAX_PRINT_SIDE_PX is a second guard against Chromium's canvas
// dimension limit / toDataURL failures on extreme aspect ratios.
const MAX_PRINT_MEGAPIXELS = 12;
const MAX_PRINT_SIDE_PX = 10000;

// Render scale for a page whose size (at scale 1) is vpW1×vpH1 CSS px (== PDF pt):
// the smallest of the 150-DPI scale, the area-budget scale, and the side-cap scale.
// Never upscales beyond 150 DPI.
function printScaleFor(vpW1, vpH1) {
  const baseScale = PRINT_DPI / 72;
  const areaScale = Math.sqrt((MAX_PRINT_MEGAPIXELS * 1e6) / (vpW1 * vpH1));
  const sideScale = MAX_PRINT_SIDE_PX / Math.max(vpW1, vpH1);
  return Math.min(baseScale, areaScale, sideScale);
}

let printing = false;

function ensurePrintRoot() {
  let root = document.getElementById("print-root");
  if (!root) {
    root = document.createElement("div");
    root.id = "print-root";
    document.body.appendChild(root);
  }
  return root;
}

function clearPrintPages() {
  const root = document.getElementById("print-root");
  if (root) root.innerHTML = "";
}

// Which pages the job covers, read from the dialog's range box: sorted 0-based
// indices. A blank box means the whole document — the behaviour from before the
// box existed, so an untouched dialog prints exactly what it always did.
//
// Parsing goes through window.PageRange.parseSpec — the renderer's ONE page-range
// parser, the only one with a test grid (BI-27). Do not grow a second one here.
function printPageIndices() {
  const total = state.numPages || 0;
  const el = $("print-pages");
  const spec = el ? el.value.trim() : "";
  if (!spec) return { all: true, indices: Array.from({ length: total }, (_, i) => i), total };
  return { all: false, indices: [...window.PageRange.parseSpec(spec, total)].sort((a, b) => a - b), total };
}

// Live preview + "In" gate — same shape as syncDeleteRange / syncImgPages, and for
// the same reason (BI-27): parseSpec deliberately SKIPS junk tokens and CLAMPS
// out-of-range numbers instead of refusing, which is only safe while the user can
// see what their text resolved to before committing. Removing this preview turns
// both of those into silent wrong-pages-printed.
// #print-pages-hint is rewritten on every keystroke → it lives in i18n's SKIP_IDS (BI-10).
function syncPrintPages() {
  const hint = $("print-pages-hint");
  const ok = $("print-ok");
  const s = printPageIndices();
  if (ok) ok.disabled = !s.indices.length;
  if (!hint) return;
  if (s.all) {
    hint.textContent = t("Sẽ in tất cả {n} trang.", { n: s.total });
  } else if (!s.indices.length) {
    hint.textContent = t("Chưa nhận ra trang nào — vd: 1-2, 5, 8-10.");
  } else {
    hint.textContent = t("Sẽ in {n} trang: {list}.", {
      n: s.indices.length,
      list: window.PageRange.formatList(s.indices),
    });
  }
}

// Render the pages in `indices` (0-based) into #print-root, one .print-sheet per
// sheet of paper. Only the CHOSEN pages are rasterised: every image is held in the
// DOM at once, so printing 2 pages out of 400 must cost 2 pages of heap, not 400.
async function buildPrintPages(indices) {
  const root = ensurePrintRoot();
  root.innerHTML = "";
  // Copy the bytes: pdf.js may transfer/neuter the buffer it's handed, and
  // state.bytes must stay intact for the live viewer / saving.
  const doc = await pdfjsLib.getDocument({ data: state.bytes.slice() }).promise;
  // The spec was parsed against state.numPages; if that ever disagreed with THIS
  // document, getPage would throw and take the whole job with it.
  const list = (indices && indices.length
    ? indices
    : Array.from({ length: doc.numPages }, (_, k) => k)
  ).filter((k) => k >= 0 && k < doc.numPages);
  const total = list.length;
  try {
    for (let n = 0; n < total; n++) {
      // Show progress so multi-page large-format jobs don't look frozen. Let the
      // overlay repaint before the (main-thread) render/encode work of this page.
      showOverlay(t("Đang chuẩn bị in… (trang {n}/{total})", { n: n + 1, total }));
      await new Promise((r) => setTimeout(r, 0));

      const page = await doc.getPage(list[n] + 1);
      // Base viewport (scale 1) → page size in pt; pick a memory-safe raster scale.
      const vp1 = page.getViewport({ scale: 1 }); // honours page rotation
      const scale = printScaleFor(vp1.width, vp1.height);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext("2d");
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const img = document.createElement("img");
      img.className = "print-page";
      img.src = canvas.toDataURL("image/png");
      // One wrapper per sheet of paper: the wrapper is the fixed-size box that
      // clamps the image inside the printable page, so a page can never spill onto
      // a second sheet. See app.css §print / BI-43 — the <img> must NOT be a direct
      // child of #print-root, or the clamp has nothing to clamp against.
      const sheet = document.createElement("div");
      sheet.className = "print-sheet";
      sheet.appendChild(img);
      root.appendChild(sheet);
      // Release the canvas backing store now (up to `total` of these, each up to
      // ~48 MB for a capped large sheet) — don't wait for GC while we build the rest.
      canvas.width = canvas.height = 0;
      // Ensure the image is actually decoded before we hand off to the print
      // dialog — otherwise the sheet can come out blank. decode() may reject on
      // some engines; fall back to a load event / small wait.
      try {
        await img.decode();
      } catch (_) {
        await new Promise((r) => {
          img.onload = img.onerror = r;
          setTimeout(r, 500);
        });
      }
      page.cleanup();
    }
  } finally {
    doc.destroy();
  }
}

// Open the Print Options dialog. NOTHING is rasterised here any more: the dialog's
// page-range box decides WHICH pages get rendered, so that work moved into
// runPrint(). `bakePending` stays on this side of the dialog, exactly as before, so
// the sheets always carry the annotations the user can see on screen — and so a
// cancelled dialog behaves the way it always has.
async function printDoc() {
  if (!state.bytes || printing) return;
  printing = true;
  try {
    if (window.Editor) await window.Editor.bakePending();
    // getPrintersAsync talks to the spooler and can take a second on a network
    // printer. The raster progress overlay used to cover that wait; now that the
    // raster happens after the dialog, this is what keeps Ctrl+P from feeling dead.
    showOverlay(t("Đang chuẩn bị in…"));
    await populatePrinters();
    hideOverlay();
    // Start every job from "all pages"; a range left over from the previous print
    // would silently drop pages this time.
    if ($("print-pages")) $("print-pages").value = "";
    syncPrintPages();
    $("print-modal").hidden = false;
  } catch (e) {
    hideOverlay();
    clearPrintPages();
    toast(t("In lỗi:") + " " + (e && e.message ? e.message : e), "bad");
  } finally {
    printing = false;
  }
}

// Fill the printer dropdown; preselect the system default.
async function populatePrinters() {
  const sel = $("print-printer");
  if (!sel || !window.desktop.getPrinters) return;
  let printers = [];
  try {
    printers = (await window.desktop.getPrinters()) || [];
  } catch (_) {}
  sel.innerHTML = "";
  if (!printers.length) {
    const o = document.createElement("option");
    o.value = "";
    o.textContent = t("Máy in mặc định");
    sel.appendChild(o);
    return;
  }
  for (const p of printers) {
    const o = document.createElement("option");
    o.value = p.name;
    o.textContent = p.displayName || p.name;
    if (p.isDefault) o.selected = true;
    sel.appendChild(o);
  }
}

function closePrintModal() {
  $("print-modal").hidden = true;
  clearPrintPages();
}

// Rasterise the chosen pages, then print them with the options from the dialog.
async function runPrint() {
  // Same guard printDoc uses, and it earns its keep here now: runPrint REBUILDS
  // #print-root, so a double-click on "In" would wipe the DOM the first job is still
  // printing from. It also blocks Ctrl+P while a job is being prepared.
  if (printing) return;
  const sel = printPageIndices();
  // Can't happen through the UI (the preview disables "In"), but a keyboard path
  // into an empty selection must not spool a blank job.
  if (!sel.indices.length) return;
  printing = true;
  const opts = {
    deviceName: $("print-printer") ? $("print-printer").value : "",
    pageSize: $("print-size") ? $("print-size").value : "A4",
    duplexMode: $("print-duplex") ? $("print-duplex").value : "simplex",
    landscape: $("print-orient") ? $("print-orient").value === "landscape" : false,
    copies: $("print-copies") ? parseInt($("print-copies").value, 10) || 1 : 1,
    systemDialog: $("print-system-dialog") ? $("print-system-dialog").checked : false,
  };
  $("print-modal").hidden = true;
  try {
    showOverlay(t("Đang chuẩn bị in…"));
    await buildPrintPages(sel.indices);
    hideOverlay();
    const res = await window.desktop.printPage(opts);
    if (res && res.ok) {
      toast(t("Đã gửi lệnh in."), "good");
    } else if (res && res.reason && !/cancel/i.test(String(res.reason))) {
      toast(t("In lỗi:") + " " + res.reason, "bad");
    }
  } catch (e) {
    hideOverlay();
    toast(t("In lỗi:") + " " + (e && e.message ? e.message : e), "bad");
  } finally {
    hideOverlay();
    clearPrintPages();
    printing = false;
  }
}

// ---- zoom ----------------------------------------------------------------
//
// See `applyScaleToDom` / `commitScale` further down for how a zoom is applied.

// Reflect state.scale in the editable zoom box (unless the user is mid-typing).
function syncZoomInput() {
  const z = $("zoom-input");
  if (z && document.activeElement !== z) z.value = Math.round(state.scale * 100) + "%";
  updateStatusBar();
}

// Reflect the current page (topmost in the viewport) in the page-nav box, and the
// total in the "/ N" readout. Skipped while the input is focused (user is typing).
function syncPageInput() {
  const pi = $("page-input");
  const pt = $("page-total");
  const total = state.numPages || 0;
  if (pt) pt.textContent = "/ " + total;
  if (pi && document.activeElement !== pi) pi.value = total ? String(currentPageIndex() + 1) : "1";
  updateStatusBar();
}

// Jump to a 1-based page number, clamped to the document.
function gotoPageNumber(n) {
  const total = state.numPages || 0;
  if (!total) return;
  const i = Math.max(0, Math.min(total - 1, (n | 0) - 1));
  scrollToPage(i);
}

// Bottom status bar: current page · page size (mm) · zoom. Cheap; called from
// the same scroll/zoom paths that refresh the page & zoom inputs.
function updateStatusBar() {
  const sb = $("statusbar");
  if (!sb) return;
  const has = !!state.bytes && state.numPages > 0;
  sb.hidden = !has;
  if (!has) return;
  const i = currentPageIndex();
  const p = $("sb-page");
  if (p) p.textContent = `Trang ${i + 1} / ${state.numPages}`;
  const z = $("sb-zoom");
  if (z) z.textContent = Math.round(state.scale * 100) + "%";
  const m = state.pageMetas && state.pageMetas[i];
  const sz = $("sb-size");
  if (sz && m && m.vp) {
    const wmm = Math.round((m.vp.width * 25.4) / 72);
    const hmm = Math.round((m.vp.height * 25.4) / 72);
    sz.textContent = `${wmm} × ${hmm} mm`;
  } else if (sz) {
    sz.textContent = "";
  }
  // Hidden pages are, by design, hard to notice — a placeholder sheet looks like a blank
  // page. Saying so once in the status bar is what stops someone sending a contract out
  // believing it is complete.
  const vb = $("sb-vault");
  if (vb) {
    const n = state.vaultPages.size;
    vb.hidden = !n;
    vb.textContent = n ? `🔒 ${n} trang đang ẩn` : "";
    vb.title = n ? "Chuột phải lên trang có 🔒 để mở lại bằng mật khẩu" : "";
  }
  // BI-146: "⚠ Đang sửa file đã ký (N chữ ký)" — chỉ khi tài liệu bẩn VÀ file trên đĩa (cùng đường dẫn) có chữ ký.
  const sg = $("sb-signed");
  if (sg) {
    const chip = signedChipFor(state);
    sg.hidden = chip.hidden;
    sg.textContent = chip.text;
    sg.title = chip.title;
  }
}

// ---- sidebar width (drag to resize) --------------------------------------
//
// Acrobat/Foxit both let you widen the page list; a fixed 180px is the one place
// this viewer was plainly behind them. Widening it makes the thumbnails big
// enough to actually read a page from, which is the whole point of the panel.
//
// Deliberately single-column at every width. Reflowing into a grid (what Acrobat
// does) would break the drag-to-insert cue: `wireThumb`'s dragover picks
// above-vs-below from `e.clientY` against the thumb's vertical midpoint, and a
// grid makes "above/below" the wrong question. Getting that wrong inserts pages
// at the wrong index — see BI-26/BI-27 on how expensive page-position bugs are.
const SIDEBAR_W_KEY = "nabu-sidebar-w";
const SIDEBAR_W_DEFAULT = 180;
const SIDEBAR_W_MIN = 130; // below this a thumbnail is too small to recognise
// The ceiling is set by the THUMBNAIL RASTER, not by taste: renderThumbCanvas
// rasterises every thumbnail 150px wide, so a wider panel just upscales that one
// bitmap. At 300px the thumb draws ~252px (1.7× — soft but perfectly readable for
// telling pages apart); much past that it turns mushy.
// Raising the raster instead is NOT free: thumbnails are rendered lazily but are
// never freed, so a doc with hundreds of pages pays for every one it has scrolled
// past. Widening the raster to match a 420px panel would roughly quadruple that
// bill. Sharper thumbnails at wide panels = re-rasterise on resize, deliberately
// left as a follow-up rather than bundled into a layout change.
const SIDEBAR_W_MAX = 300;

// Clamp a requested width. The window ceiling matters on small laptops: a 420px
// panel on a 1280px screen would leave the page a slot it can't be read in.
function clampSidebarWidth(px) {
  const ceiling = Math.min(SIDEBAR_W_MAX, Math.round(window.innerWidth * 0.4));
  return Math.max(SIDEBAR_W_MIN, Math.min(ceiling, Math.round(px)));
}

function applySidebarWidth(px, persist) {
  const w = clampSidebarWidth(px);
  document.documentElement.style.setProperty("--sidebar-w", w + "px");
  if (persist) {
    try {
      localStorage.setItem(SIDEBAR_W_KEY, String(w));
    } catch (_) {
      /* the width still applies to this session, it just won't be remembered */
    }
  }
  return w;
}

// Restore on start. A stored width that is now too wide (smaller screen than last
// time) is clamped rather than honoured, so the panel can never open bigger than
// the window it has to fit in.
function initSidebarWidth() {
  let saved = null;
  try {
    saved = parseInt(localStorage.getItem(SIDEBAR_W_KEY) || "", 10);
  } catch (_) {
    /* unreadable storage — fall through to the default */
  }
  applySidebarWidth(saved && !isNaN(saved) ? saved : SIDEBAR_W_DEFAULT, false);
  // …and re-clamp whenever the viewport changes. clampSidebarWidth's window
  // ceiling was only ever computed when something CALLED it, so a panel sized on a
  // wide window kept its pixels when the window narrowed. That was survivable while
  // the only way to narrow it was dragging the window; split view (v0.2.69) makes
  // it a one-keystroke gesture, where a 300px panel in a 450px pane is 67% of the
  // document area.
  //
  // Deliberately NOT persisted: the stored value is the width the user CHOSE, and
  // it must come back when there is room for it again — so this re-applies the
  // stored width every time and lets the clamp do the shrinking.
  window.addEventListener("resize", () => {
    let want = null;
    try {
      want = parseInt(localStorage.getItem(SIDEBAR_W_KEY) || "", 10);
    } catch (_) {
      /* unreadable storage — fall back to the default below */
    }
    applySidebarWidth(want && !isNaN(want) ? want : SIDEBAR_W_DEFAULT, false);
  });
}

// Collapse / expand the thumbnail sidebar (toggle, or force a state).
function toggleSidebar(collapse) {
  const ws = document.querySelector(".workspace");
  if (!ws) return;
  const c = collapse !== undefined ? collapse : !ws.classList.contains("sidebar-collapsed");
  ws.classList.toggle("sidebar-collapsed", c);
  const exp = $("sidebar-expand");
  if (exp) exp.hidden = !c;
}

// Floor for the "fit …" commands only. Free zoom keeps its 20% floor (typing 2%
// by accident should not be possible), but a fit is an explicit request for a
// computed scale: on A0/A1 drawings the whole page simply does not fit above 20%,
// and clamping there silently failed to do what the button says.
const FIT_MIN_SCALE = 0.08;

// Free-zoom floor / ceiling (the zoom box advertises 20–500%). Widened from 40–300%
// at v0.2.66: 20% because the fit commands had been computing scales below it for a
// long time (so the low end was already proven, and one wheel notch up from a 8% fit
// no longer teleports to 40%), and 500% because reading fine print / stamps on a scan
// wants it. The ceiling is only safe BECAUSE RasterCap.viewRasterDpr caps the bitmap — without
// it a large sheet at 400%+ silently paints a blank page (BI-78). If you raise these,
// re-read that note first; the numbers are measured, not chosen.
// The three user-visible places that advertise the range (index.html title, its i18n
// key + value, help.js) are checked against these two constants by `test:geom`.
const ZOOM_MIN = 0.2;
const ZOOM_MAX = 5;

// ---- how a zoom is applied (two halves) ----------------------------------
//
// Zooming used to be one call to renderViewer(), which removes EVERY .page-wrap,
// rebuilds each canvas, reconnects both IntersectionObservers and re-rasterises —
// per wheel notch. That is what made zoom feel like it stuttered: each notch paid
// an O(pages) DOM rebuild *before* anything moved on screen, and the old `zooming`
// re-entrancy guard silently dropped every notch that arrived while it ran, so a
// fast scroll-wheel turn also lost steps.
//
// Acrobat/Foxit split the job in two, and so do we now:
//   1. applyScaleToDom() — SYNCHRONOUS and cheap: only the CSS box of each page
//      (and of the overlay layers) is resized, so the compositor stretches the
//      bitmap that is already on screen. The page tracks the wheel with no
//      per-pixel work — slightly soft mid-gesture, exactly like the reference apps.
//   2. commitScale() — DEBOUNCED by SCALE_COMMIT_MS: once the user pauses (i.e. has
//      settled on a zoom level) the pages inside the keep window are re-rasterised
//      at the true scale, which is also what rebuilds their text / note / find
//      layers crisply.
// Nothing here creates or destroys a .page-wrap, so the annotation overlay, an open
// inline text editor, the find highlights and the scroll geometry all survive a
// zoom untouched — which the old teardown could not promise.
const SCALE_COMMIT_MS = 160;
let scaleCommitTimer = null;
let scaleCommitting = false;
let scaleCommitPending = false;

// Resize every page (and its overlays) to state.scale without rasterising anything.
function applyScaleToDom() {
  const metas = state.pageMetas;
  if (!metas || !metas.length) return;
  const s = state.scale;
  for (const m of metas) {
    if (!m || !m.page || !m.wrap) continue;
    m.vp = m.page.getViewport({ scale: s }); // synchronous — the page dict is parsed already
    m.cw = Math.floor(m.vp.width);
    m.ch = Math.floor(m.vp.height);
    m.canvas.style.width = m.cw + "px";
    m.canvas.style.height = m.ch + "px"; // stretches the existing bitmap; commitScale repaints it
    // Every overlay layer — text, note markers, find highlights — is positioned in
    // absolute px derived from the viewport it was painted with, so during the
    // gesture we only SCALE it from that paint scale. Deliberately WITHOUT touching
    // width/height, because the transform already resizes the box. commitScale
    // rebuilds them exactly and the transform dies with the replaced element.
    //
    // `.text-layer` used to be the exception: it got a fresh `--scale-factor`, and
    // pdf.js 3.x writes span positions as `calc(var(--scale-factor) * Npx)`, so that
    // one line made the browser re-lay-out EVERY span. Measured per wheel notch on a
    // real page: 6.4 ms for a CAD sheet (446 spans), 96–134 ms for a text-heavy page
    // (~20 000 spans) — against 0.1 ms for the transform. See
    // docs/RESEARCH-2026-09-20b-cad-perf-real-files.md §4/P2.
    for (const sel of [".text-layer", ".note-layer", ".search-layer", ".fr-layer", ".tk-layer"]) {
      const l = m.wrap.querySelector(sel);
      if (!l) continue;
      // Each layer carries the scale IT was built at — not the page's, because
      // gotoMatch can rebuild the find layer on its own between two zoom steps.
      const built = +l.dataset.pscale || m.paintScale || s;
      const k = s / built;
      l.style.transformOrigin = "0 0";
      l.style.transform = k === 1 ? "" : "scale(" + k + ")";
    }
  }
  // Both redraw their own boxes from state.scale, synchronously.
  if (window.Editor) window.Editor.syncOverlays();
  if (window.TextEdit) window.TextEdit.syncOverlays();
}

// Re-rasterise the pages that are currently painted, at the settled scale. Pages
// outside the keep window are skipped: they hold no bitmap and repaint lazily.
async function commitScale() {
  if (scaleCommitting) {
    scaleCommitPending = true; // the running pass will loop again
    return;
  }
  scaleCommitting = true;
  try {
    do {
      scaleCommitPending = false;
      const metas = state.pageMetas;
      if (!metas) break;
      for (let i = 0; i < metas.length; i++) {
        const m = metas[i];
        if (!m || !m.wrap || m.wrap.dataset.rendered !== "1") continue;
        if (m.paintScale === state.scale) continue; // already crisp at this scale
        // Mid-render: leave it alone. renderPageCanvas would refuse (m.rendering) and the
        // "0" set below would then stick - bitmap present, flag saying there is none, so
        // freePageCanvas never releases it and nothing repaints it (R1). The render in
        // flight asks for another pass when it lands (see its finally).
        if (m.rendering) continue;
        m.wrap.dataset.rendered = "0";
        await renderPageCanvas(i); // reads the m.vp applyScaleToDom just set
      }
    } while (scaleCommitPending);
  } finally {
    scaleCommitting = false;
  }
}

function scheduleScaleCommit() {
  clearTimeout(scaleCommitTimer);
  scaleCommitTimer = setTimeout(commitScale, SCALE_COMMIT_MS);
}

// One wheel notch in Chromium is deltaY ≈ ±100. The step is MULTIPLICATIVE, like
// Acrobat/Foxit and every browser: the old fixed ±0.1 was a 25% jump at 40% zoom
// and a 3% nudge at 300%, which is most of why zooming felt uneven. Clamped to ±3
// notches so one violent fling cannot teleport across the range, and kept
// proportional to |deltaY| so a trackpad pinch (many small deltas) stays smooth.
const ZOOM_WHEEL_BASE = 1.1;
function wheelZoomFactor(deltaY) {
  const notches = Math.max(-3, Math.min(3, -(+deltaY || 0) / 100));
  return Math.pow(ZOOM_WHEEL_BASE, notches);
}

// Zoom to an absolute scale. `anchor` = client {x,y} to keep visually fixed
// (Ctrl+wheel zooms toward the cursor); defaults to the viewer centre.
// `opts.min` lowers the floor for the fit commands (see FIT_MIN_SCALE).
// Stays `async` on purpose: ~10 call sites await it (BI-14).
async function zoomTo(next, anchor, opts) {
  if (!state.bytes) return;
  const min = opts && opts.min ? opts.min : ZOOM_MIN;
  // Quantised to 3 decimals, not 2: the wheel steps multiplicatively now, and a
  // 2-decimal floor swallowed the small steps a trackpad pinch sends (they
  // rounded straight back to the current scale, so the gesture felt dead).
  next = Math.min(ZOOM_MAX, Math.max(min, Math.round(+next * 1000) / 1000));
  if (!next || next === state.scale) {
    syncZoomInput();
    return;
  }
  const v = $("viewer");
  const r = v.getBoundingClientRect();
  const ax = anchor ? anchor.x - r.left : r.width / 2;
  const ay = anchor ? anchor.y - r.top : r.height / 2;
  const ratio = next / state.scale;
  const sl = v.scrollLeft;
  const st = v.scrollTop;
  state.scale = next;
  syncZoomInput();
  if (!state.pageMetas || !state.pageMetas.length) return; // nothing rendered yet
  applyScaleToDom();
  // Keep the document point that was under the anchor in place. Assigning scroll
  // flushes layout, so the resize above is already in effect.
  v.scrollLeft = (sl + ax) * ratio - ax;
  v.scrollTop = (st + ay) * ratio - ay;
  scheduleScaleCommit();
}

// One press of the ± buttons / Ctrl+ / Ctrl−. MULTIPLICATIVE for exactly the reason
// the wheel is (see wheelZoomFactor): the fixed ±0.2 it replaced was a +100% jump off
// the 20% floor and a +4% nudge near the 500% ceiling — the wider the range, the worse
// that gets. 1.25 ≈ 2.4 wheel notches: visibly more than a notch, comfortably less
// than a fit. `dir` > 0 zooms in, < 0 out; dividing (not multiplying by 0.8) makes in
// and out exact inverses, so ++−− lands back where it started.
const ZOOM_STEP_BASE = 1.25;
async function zoomStep(dir) {
  await zoomTo(dir > 0 ? state.scale * ZOOM_STEP_BASE : state.scale / ZOOM_STEP_BASE);
}

// Reset zoom to 100% (Ctrl+0).
async function zoomReset() {
  await zoomTo(1);
}

// Largest page dimensions at scale 1 ({w,h}), or null when nothing is loaded.
// pageMetas holds viewports at the CURRENT scale, hence the division.
function maxPageSize1() {
  if (!state.bytes || !state.pageMetas || !state.pageMetas.length) return null;
  let w = 0;
  let h = 0;
  for (const m of state.pageMetas) {
    w = Math.max(w, m.vp.width / state.scale);
    h = Math.max(h, m.vp.height / state.scale);
  }
  return w && h ? { w, h } : null;
}

// Fit the widest page to the viewer width (like the compare view).
async function fitWidth() {
  const m = maxPageSize1();
  if (!m) return;
  const pad = 48; // page margins + scrollbar allowance
  await zoomTo(($("viewer").clientWidth - pad) / m.w, null, { min: FIT_MIN_SCALE });
}

// Fit the tallest page to the viewer height (handy for landscape docs).
async function fitHeight() {
  const m = maxPageSize1();
  if (!m) return;
  const pad = 48; // top/bottom margins allowance
  await zoomTo(($("viewer").clientHeight - pad) / m.h, null, { min: FIT_MIN_SCALE });
}

// Fit a WHOLE page inside the viewer — both dimensions, so nothing is cut off.
// This is what "xem trọn trang" means, and what full-screen reading mode uses.
async function fitPage() {
  const m = maxPageSize1();
  if (!m) return;
  const v = $("viewer");
  const cs = getComputedStyle(v);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + 8;
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) + 8;
  const s = Math.min((v.clientWidth - padX) / m.w, (v.clientHeight - padY) / m.h);
  await zoomTo(s, null, { min: FIT_MIN_SCALE });
}

// ---- full-screen reading mode -------------------------------------------
//
// Two halves that must stay in step:
//   • main (src/tabs.js) puts the WINDOW full screen and collapses the tab strip;
//   • this file hides the in-page chrome and fits a whole page on screen.
// Main is the single source of truth — every entry point asks main to toggle, and
// only main's reply flips the class here. That way leaving full screen by any
// other route (window controls, OS gesture) can't leave the UI stranded with its
// toolbar hidden.
const present = { on: false, prevScale: null };

function presentAvailable() {
  const editing =
    !!(window.Editor && window.Editor.active) || !!(window.TextEdit && window.TextEdit.active);
  return !!state.bytes && state.numPages > 0 && !editing;
}

// Ask main to toggle. Returns silently when the bridge is missing (browser tests).
async function togglePresentation(on) {
  const want = on === undefined ? !present.on : !!on;
  if (want && !presentAvailable()) return;
  if (!window.desktop || !window.desktop.setPresentation) {
    applyPresentation(want); // no main process (test harness) — do it locally
    return;
  }
  try {
    await window.desktop.setPresentation(want);
  } catch (_) {
    /* main will not answer; leave the UI as it is rather than guessing */
  }
}

// Apply what main says the window is doing now.
async function applyPresentation(on) {
  if (present.on === !!on) return;
  present.on = !!on;
  document.body.classList.toggle("presenting", present.on);
  const hud = $("present-hud");
  if (hud) hud.hidden = !present.on;
  const btn = $("btn-presentation");
  if (btn) btn.classList.toggle("active", present.on);
  if (present.on) {
    present.prevScale = state.scale;
    // The sidebar is deliberately NOT collapsed here any more: in this mode the
    // CSS turns it into an off-screen overlay (position:absolute + transform), so
    // it costs no layout width and fitPage() still measures the full window —
    // while the page list stays one mouse-move away at the left edge.
    await fitPage();
    updatePresentHud();
  } else {
    document.body.classList.remove("rail-open", "rail-pinned");
    const back = present.prevScale;
    present.prevScale = null;
    if (back) await zoomTo(back);
  }
}

// Page counter inside the floating chip (the status bar is hidden in this mode).
function updatePresentHud() {
  if (!present.on) return;
  const el = $("present-page");
  if (el) el.textContent = `${currentPageIndex() + 1} / ${state.numPages}`;
}

// Parse whatever is in the zoom box ("150", "150%", " 150 ") and apply it.
function applyZoomInput() {
  const n = parseInt(($("zoom-input").value || "").replace(/[^\d]/g, ""), 10);
  if (!n) {
    syncZoomInput();
    return;
  }
  // Already showing the current scale (the box was focused and left untouched):
  // do nothing. Without this, a "fit" that landed below the typed floor of 20%
  // would be snapped back up by a stray blur.
  if (n === Math.round(state.scale * 100)) return;
  zoomTo(n / 100);
}

// ---- OCR + field extraction (sidecar; P2) --------------------------------

let templatesLoaded = false;
let lastLabels = {}; // field key -> header, from the last extraction

// Rasterize the given page indices to base64 PNGs for the OCR backend.
async function rasterize(indices, scale = 2) {
  const imgs = [];
  const nums = [];
  for (const i of indices) {
    const page = await state.pdf.getPage(i + 1);
    const vp = page.getViewport({ scale });
    const c = document.createElement("canvas");
    c.width = Math.floor(vp.width);
    c.height = Math.floor(vp.height);
    await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
    imgs.push(c.toDataURL("image/png").split(",")[1]);
    nums.push(i + 1);
  }
  return { imgs, nums };
}

async function loadTemplates() {
  if (templatesLoaded || sidecar.state !== "ready" || !sidecar.base) return;
  // Claim the slot BEFORE awaiting. applySidecar() runs twice at boot (the initial
  // getSidecarStatus and the pushed status event), and a guard that is only set
  // after the await lets both calls through — two /templates round-trips for one
  // list. Cleared again on failure so a later open still retries.
  templatesLoaded = true;
  try {
    const res = await sidecarFetch("/templates");
    const data = await res.json();
    const sel = $("ext-template");
    sel.innerHTML = "";
    (data.templates || []).forEach((t) => {
      const o = document.createElement("option");
      o.value = t.name;
      o.textContent = t.label;
      sel.appendChild(o);
    });
    const co = document.createElement("option");
    co.value = "custom";
    co.textContent = "Tùy chỉnh…";
    sel.appendChild(co);
  } catch (_) {
    templatesLoaded = false; // sidecar may not be ready; retry on next open
  }
}

const CUSTOM_FIELDS_KEY = "ext.customFields";

// Turn a Vietnamese label into a safe JSON key: strip diacritics, non-word -> _.
function slugifyField(label) {
  const base = label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return base || "truong";
}

function addCustomFieldRow(value = "") {
  const rows = $("ext-custom-rows");
  const row = document.createElement("div");
  row.className = "ext-custom-row";
  const inp = document.createElement("input");
  inp.type = "text";
  inp.placeholder = "Ví dụ: Số tài khoản ngân hàng";
  inp.value = value;
  inp.addEventListener("input", saveCustomFields);
  const del = document.createElement("button");
  del.className = "link";
  del.textContent = "✕";
  del.title = "Xóa trường";
  del.onclick = () => {
    row.remove();
    if (!$("ext-custom-rows").children.length) addCustomFieldRow();
    saveCustomFields();
  };
  row.appendChild(inp);
  row.appendChild(del);
  rows.appendChild(row);
  return inp;
}

function customFieldLabels() {
  return [...document.querySelectorAll("#ext-custom-rows input")]
    .map((i) => i.value.trim())
    .filter(Boolean);
}

// Build {key: label} for the backend; de-duplicate keys with a numeric suffix.
function buildCustomFields() {
  const out = {};
  const seen = {};
  for (const label of customFieldLabels()) {
    let key = slugifyField(label);
    if (seen[key]) key = `${key}_${++seen[key]}`;
    else seen[key] = 1;
    out[key] = label;
  }
  return out;
}

function saveCustomFields() {
  try {
    localStorage.setItem(CUSTOM_FIELDS_KEY, JSON.stringify(customFieldLabels()));
  } catch (_) {}
}

function loadCustomFields() {
  let labels = [];
  try {
    labels = JSON.parse(localStorage.getItem(CUSTOM_FIELDS_KEY) || "[]");
  } catch (_) {}
  $("ext-custom-rows").innerHTML = "";
  if (labels.length) labels.forEach((l) => addCustomFieldRow(l));
  else addCustomFieldRow();
}

function syncCustomPanel() {
  const isCustom = $("ext-template").value === "custom";
  $("ext-custom").hidden = !isCustom;
  if (isCustom && !$("ext-custom-rows").children.length) loadCustomFields();
}

function openExtractPanel() {
  if (window.Edition.lite) return; // BI-147: bản Lite không có OCR
  if (gateProFeature()) return;
  $("ext-panel").hidden = false;
  loadTemplates();
}

async function runExtract() {
  if (window.Edition.lite) return; // BI-147
  if (sidecar.state !== "ready" || !sidecar.base) {
    toast("Engine OCR chưa sẵn sàng.", "bad");
    return;
  }
  if (!state.bytes) {
    toast("Mở PDF trước.", "bad");
    return;
  }
  const scope = $("ext-scope").value;
  let indices;
  if (scope === "selected") {
    indices = [...state.selected].sort((a, b) => a - b);
    if (!indices.length) {
      toast("Chưa tick chọn trang nào.", "bad");
      return;
    }
  } else {
    indices = [...Array(state.numPages).keys()];
  }
  if (indices.length > 50) {
    toast("Tối đa 50 trang mỗi lần bóc tách.", "bad");
    return;
  }
  const template = $("ext-template").value || "default";
  const body = { };
  if (template === "custom") {
    const customFields = buildCustomFields();
    if (!Object.keys(customFields).length) {
      toast("Chưa khai báo trường tùy chỉnh nào.", "bad");
      return;
    }
    body.custom_fields = customFields;
  } else {
    body.template = template;
  }
  showOverlay(`Đang OCR + bóc tách ${indices.length} trang…`);
  try {
    const { imgs, nums } = await rasterize(indices);
    const res = await sidecarFetch("/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images: imgs, page_numbers: nums, ...body }),
    });
    const data = await res.json();
    if (!data.success) {
      $("ext-raw-out").textContent = data.full_text || "";
      toast("Bóc tách lỗi: " + data.error, "bad");
      return;
    }
    renderExtract(data);
    toast("Bóc tách xong.", "good");
  } catch (err) {
    toast("Lỗi bóc tách: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

function renderExtract(data) {
  lastLabels = data.field_labels || {};
  const cl = data.classification || {};
  $("ext-class").textContent = cl.loai_van_ban
    ? `Loại: ${cl.loai_van_ban}${cl.do_tin_cay ? " · tin cậy: " + cl.do_tin_cay : ""}`
    : "";

  const box = $("ext-fields");
  box.innerHTML = "";
  const fields = data.fields || {};
  const keys = [
    ...Object.keys(lastLabels),
    ...Object.keys(fields).filter((k) => !(k in lastLabels)),
  ];
  for (const k of keys) {
    const row = document.createElement("div");
    row.className = "ext-row";
    const lab = document.createElement("label");
    lab.textContent = lastLabels[k] || k;
    const inp = document.createElement("input");
    inp.type = "text";
    inp.dataset.key = k;
    const v = fields[k];
    inp.value = v == null ? "" : String(v);
    row.appendChild(lab);
    row.appendChild(inp);
    box.appendChild(row);
  }
  $("ext-raw-out").textContent = data.full_text || "";
  $("ext-export").hidden = keys.length === 0;
}

async function runExport(fmt) {
  const inputs = [...document.querySelectorAll("#ext-fields input")];
  if (!inputs.length) {
    toast("Chưa có dữ liệu để xuất.", "bad");
    return;
  }
  const record = {};
  inputs.forEach((i) => (record[i.dataset.key] = i.value));
  showOverlay("Đang xuất…");
  try {
    const res = await sidecarFetch("/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        records: [record],
        field_labels: lastLabels,
        format: fmt,
        source_file: state.name,
      }),
    });
    const data = await res.json();
    if (!data.success) {
      toast("Xuất lỗi: " + data.error, "bad");
      return;
    }
    const bytes = b64ToU8(data.data_b64);
    const ext = fmt === "excel" ? "xlsx" : fmt;
    const r = await window.desktop.saveFile(bytes, data.filename, [
      { name: fmt.toUpperCase(), extensions: [ext] },
    ]);
    if (r.saved) toast("Đã lưu: " + r.path, "good");
  } catch (err) {
    toast("Lỗi xuất: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

// ---- searchable PDF (sidecar; P3) ----------------------------------------

// pdfJsonBody / binArrayJsonBody / b64ToU8 — and the 3-byte chunk rule behind
// them — moved to renderer/wire.js so they could get an automated grid. Same
// shared script scope, so the bare names used below are the same functions they
// always were (BI-14/BI-24).

async function makeSearchable() {
  if (window.Edition.lite) return; // BI-147
  if (gateProFeature()) return;
  if (sidecar.state !== "ready" || !sidecar.base) {
    toast("Engine OCR chưa sẵn sàng.", "bad");
    return;
  }
  if (!state.bytes) {
    toast("Mở PDF trước.", "bad");
    return;
  }
  if (window.Editor) await window.Editor.bakePending();
  showOverlay("Đang OCR tạo lớp text tìm kiếm… (tài liệu nhiều trang sẽ lâu)");
  try {
    const res = await sidecarFetch("/searchable", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: pdfJsonBody(state.bytes, {}),
    });
    const data = await res.json();
    if (!data.success) {
      toast("Tạo searchable lỗi: " + (data.error || data.detail || "không rõ"), "bad");
      return;
    }
    const bytes = b64ToU8(data.data_b64);
    const name = `${baseName(state.name)}-searchable.pdf`;
    const r = await window.desktop.savePdf(bytes, name);
    if (r.saved) {
      const skip = data.skipped_pages
        ? ` · bỏ qua ${data.skipped_pages} trang đã có text`
        : "";
      toast(`Đã lưu PDF tìm-kiếm-được (OCR ${data.ocr_pages || 0} trang, ${data.words} cụm text${skip}): ` + r.path, "good");
    }
  } catch (err) {
    toast("Lỗi tạo searchable: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

// ---- translate PDF (sidecar + Gemini; keep layout, new file) -------------

function openTranslate() {
  if (gateProFeature()) return;
  if (sidecar.state !== "ready" || !sidecar.base) {
    toast("Engine chưa sẵn sàng.", "bad");
    return;
  }
  if (!state.bytes) {
    toast("Mở PDF trước.", "bad");
    return;
  }
  // "Selected pages" only makes sense when a selection exists; default to all.
  const sc = $("tr-scope");
  const selOpt = sc && sc.querySelector('option[value="selected"]');
  if (selOpt) selOpt.disabled = state.selected.size === 0;
  if (sc && state.selected.size === 0) sc.value = "all";
  $("tr-modal").hidden = false;
}

async function runTranslate() {
  $("tr-modal").hidden = true;
  if (window.Editor) await window.Editor.bakePending();

  const target = $("tr-tgt").value || "en";
  const source = $("tr-src").value || "auto";
  const scopeKind = $("tr-scope").value || "all";
  const keepNumbers = $("tr-keep-numbers").checked;

  let scope = "all";
  if (scopeKind === "selected" && state.selected.size > 0) {
    scope = Array.from(state.selected).sort((a, b) => a - b);
  }

  showOverlay("Đang dịch bằng AI… (tài liệu nhiều trang sẽ lâu)");
  try {
    const res = await sidecarFetch("/translate-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: pdfJsonBody(state.bytes, {
        source_lang: source,
        target_lang: target,
        scope,
        keep_numbers: keepNumbers,
      }),
    });
    const data = await res.json();
    if (!data.success) {
      const msg = data.is_scan
        ? window.Edition.say("PDF này là bản scan (không có text thật) — tính năng dịch giữ layout chỉ hỗ trợ PDF có text. Hãy chạy Searchable/OCR trước.")
        : "Dịch lỗi: " + (data.error || data.detail || "không rõ");
      toast(msg, "bad");
      return;
    }
    const bytes = b64ToU8(data.data_b64);
    const name = `${baseName(state.name)}-dich-${target}.pdf`;
    const r = await window.desktop.savePdf(bytes, name);
    if (r.saved) {
      // `success` only means the file was produced. Two things can still be
      // wrong with it and BOTH used to be invisible: pages the model returned
      // nothing for ship untranslated, and blocks whose original words are
      // vector outlines the sidecar could not clean end up with the translation
      // sitting on top of them. Say so in the same toast — the user is about to
      // send this file to somebody.
      const failed = data.pages_failed || 0;
      const dirty = data.blocks_uncleaned || 0;
      let msg = t("Đã dịch {b} đoạn trên {p} trang → {f}", {
        b: data.blocks_translated || 0,
        p: data.pages_changed || 0,
        f: r.path,
      });
      if (failed) {
        msg += " · " + t("{n} trang KHÔNG dịch được (AI không trả kết quả) — giữ nguyên bản gốc", { n: failed });
      }
      if (dirty) {
        msg += " · " + t("{n} đoạn chữ gốc là nét vẽ trên nền không phẳng nên không xoá được — bản dịch nằm đè lên", { n: dirty });
      }
      toast(msg, failed || dirty ? "warn" : "good");
    }
  } catch (err) {
    toast("Lỗi dịch: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

// ---- PDF -> Office (Word/Excel/CSV) --------------------------------------

function openOffice() {
  if (sidecar.state !== "ready" || !sidecar.base) {
    toast("Engine chưa sẵn sàng.", "bad");
    return;
  }
  if (!state.bytes) {
    toast("Mở PDF trước.", "bad");
    return;
  }
  // "Selected pages" only makes sense when a selection exists; default to all.
  const sc = $("office-scope");
  const selOpt = sc && sc.querySelector('option[value="selected"]');
  if (selOpt) selOpt.disabled = state.selected.size === 0;
  if (sc && state.selected.size === 0) sc.value = "all";
  $("office-modal").hidden = false;
}

async function runOffice() {
  $("office-modal").hidden = true;
  if (window.Editor) await window.Editor.bakePending(); // fold pending annotations in first

  const fmt = $("office-format").value || "xlsx";
  const scopeKind = $("office-scope").value || "all";
  let scope = "all";
  if (scopeKind === "selected" && state.selected.size > 0) {
    scope = Array.from(state.selected).sort((a, b) => a - b);
  }

  showOverlay("Đang chuyển sang Office…");
  try {
    const res = await sidecarFetch("/pdf-to-office", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: pdfJsonBody(state.bytes, { format: fmt, scope }),
    });
    const data = await res.json();
    if (!data.success) {
      const msg = data.is_scan
        ? window.Edition.say('PDF này là bản scan (không có text thật) — hãy chạy "OCR văn bản" trong Công cụ trước rồi thử lại.')
        : "Xuất Office lỗi: " + (data.error || data.detail || "không rõ");
      toast(msg, "bad");
      return;
    }
    const bytes = b64ToU8(data.data_b64);
    const name = `${baseName(state.name)}.${fmt}`;
    const r = await window.desktop.saveFile(bytes, name, [{ name: fmt.toUpperCase(), extensions: [fmt] }]);
    if (r.saved) toast("Đã xuất: " + r.path, "good");
  } catch (err) {
    toast("Lỗi xuất Office: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

// ---- compress PDF (sidecar; P3) ------------------------------------------

function fmtBytes(n) {
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(0) + " KB";
  return (n / 1024 / 1024).toFixed(2) + " MB";
}

// ---- "how long will this take", and "is this document big enough to warn about" ----
//
// ESTIMATE ON BYTES, NOT PAGES — measured, and the two axes are not close. Across an
// all-image scan, a 600-page text document and a CAD-like A0 vector set, seconds per
// MB spanned 0.098–0.189 (a factor of 2) while seconds per PAGE spanned 0.001–0.439
// (a factor of 439). A page-based estimate would be wrong by two orders of magnitude
// on whichever document type it was not fitted to.
//
// Per preset, because they are not the same job: "lossless" skips rewrite_images
// altogether, and rewrite_images is 98.9% of the work. Measured on one 57.8 MB scan:
// screen 0.047 · ebook 0.155 · printer 0.179 · lossless 0.003 s/MB. The numbers below
// are rounded UP from those — an estimate that finishes early is a good surprise.
const COMPRESS_S_PER_MB = { screen: 0.06, ebook: 0.16, printer: 0.19, lossless: 0.01 };
// MỌI lần nén đều chạy trong một tiến trình con của sidecar, không còn ngưỡng dung
// lượng nào (BI-121: `doc.rewrite_images()` segfault được, và segfault trong chính
// sidecar thì giết cả engine). Nên ước lượng luôn cộng một lần khởi động tiến trình.
// Số đo sau khi worker thôi phải `import api`: xem docs/CORPUS-SWEEP.md.
const COMPRESS_WORKER_START_S = 1;
// A heads-up threshold, NOT a refusal. Peak memory across the whole chain is roughly
// 4× the file (renderer bytes + Blob copy + sidecar body + worker copy), so a 300 MB
// document reaches ~1.2 GB spread over three processes — the point where an 8 GB
// machine starts to swap. The sidecar's own ceiling stays at 1 GB as a backstop
// against absurd input; this is where the USER gets told, because the machine, not
// the format, is the real limit.
const COMPRESS_WARN_BYTES = 300000000;

// Seconds "Nén" will take for `bytes` at `preset`. Deliberately a rough number.
function compressEta(bytes, preset) {
  const n = Math.max(0, Number(bytes) || 0);
  const perMb = COMPRESS_S_PER_MB[preset] || COMPRESS_S_PER_MB.ebook;
  return Math.max(1, Math.round((n / 1e6) * perMb + COMPRESS_WORKER_START_S));
}

// Seconds → "45 giây" / "3 phút". Rounds to whole minutes above a minute: claiming
// "2 phút 37 giây" from a ±2× estimate would be false precision.
function fmtDuration(sec) {
  const s = Math.max(1, Math.round(Number(sec) || 0));
  if (s < 60) return t("{n} giây", { n: s });
  return t("{n} phút", { n: Math.max(1, Math.round(s / 60)) });
}

// Repaint the size/time line in the Nén dialog. Called when it opens and whenever the
// preset changes, because the preset moves the estimate by up to 20×.
function updateCompressEta() {
  const el = $("cmp-eta");
  if (!el) return;
  const n = (state.bytes && state.bytes.length) || 0;
  const preset = ($("cmp-preset") && $("cmp-preset").value) || "ebook";
  const big = n >= COMPRESS_WARN_BYTES;
  el.textContent =
    t("Tài liệu {size} · ước tính khoảng {time}", {
      size: fmtBytes(n),
      time: fmtDuration(compressEta(n, preset)),
    }) + (big ? " · " + t("tài liệu rất lớn, máy sẽ cần nhiều RAM") : "");
  el.className = "cmp-eta" + (big ? " warn" : "");
}

function openCompress() {
  if (gateProFeature()) return;
  if (sidecar.state !== "ready" || !sidecar.base) {
    toast("Engine chưa sẵn sàng.", "bad");
    return;
  }
  if (!state.bytes) {
    toast("Mở PDF trước.", "bad");
    return;
  }
  updateCompressEta();
  $("cmp-modal").hidden = false;
}

async function runCompress() {
  $("cmp-modal").hidden = true;
  const preset = $("cmp-preset").value || "ebook";
  // One last confirmation for the documents that will actually hurt. The sidecar no
  // longer freezes on these (compression runs in a child process) and the job can now
  // be stopped (BI-126), but it still takes minutes and still costs roughly 4× the
  // file in RAM across three processes. Better asked than discovered.
  //
  // Asked BEFORE bakePending(), deliberately: baking writes pending annotations into
  // the document, so doing it first would leave the user with a modified, dirtied file
  // after they pressed Hủy.
  const before = (state.bytes && state.bytes.length) || 0;
  if (before >= COMPRESS_WARN_BYTES) {
    const ok = await uiConfirm(
      t("Tài liệu {size} — nén có thể mất khoảng {time} và dùng nhiều bộ nhớ. Đang chạy vẫn bấm Hủy được. Tiếp tục?", {
        size: fmtBytes(before),
        time: fmtDuration(compressEta(before, preset)),
      }),
      { title: t("Nén PDF"), okText: t("Nén"), cancelText: t("Hủy") }
    );
    if (!ok) return;
  }
  if (window.Editor) await window.Editor.bakePending();
  // Re-read the size: baking annotations rewrites state.bytes, so the number taken
  // before it is not the one being sent.
  const size = (state.bytes && state.bytes.length) || 0;
  // Mã việc nén (BI-126). Sinh ở ĐÂY, trước cả showOverlay, vì nút Hủy phải cầm sẵn
  // mã trước khi `fetch` được gọi — người dùng bấm được ngay lúc thân request còn
  // đang truyền, và sidecar có chỗ nhận cái bấm đó (xem `_compress_job_slot`).
  const job = newJobId();
  let dangHuy = false;
  showOverlay(
    t("Đang nén PDF… (khoảng {time})", { time: fmtDuration(compressEta(size, preset)) }),
    async () => {
      if (dangHuy) return;
      dangHuy = true;
      setOverlayMsg(t("Đang hủy…"));
      try {
        // Không abort fetch ở phía này: sidecar mới là bên biết lần nén đã dừng
        // hẳn chưa, và nó trả lời ngay sau khi giết tiến trình con. Abort chỉ làm
        // renderer thôi nhìn, còn máy thì vẫn nén tiếp — đúng lời nói dối mà nút
        // Hủy này sinh ra để không mắc.
        const r = await sidecarFetch("/compress-cancel?job=" + encodeURIComponent(job), {
          method: "POST",
        });
        if (!r.ok) throw new Error(r.statusText || "không rõ");
      } catch (e) {
        // Hủy không tới được sidecar ⇒ lần nén VẪN đang chạy. Nói thật và mở lại
        // nút, đừng đóng lớp phủ giả vờ là xong.
        dangHuy = false;
        const btn = $("overlay-cancel");
        if (btn) btn.disabled = false;
        setOverlayMsg(t("Đang nén PDF… (khoảng {time})", { time: fmtDuration(compressEta(size, preset)) }));
        toast(t("Không gửi được lệnh hủy: ") + e.message, "bad");
      }
    },
  );
  try {
    // /compress-bin, NOT /compress: the JSON route carries the document as base64
    // both ways, which is what capped "nén" at ~200 MB — the exact size range users
    // reach for this tool. Here the request body IS the PDF and the success response
    // body IS the compressed PDF, so no base64 string is built on either side (BI-24
    // in spirit: never hold the payload as one JS string). A Blob keeps the bytes in
    // Blink's blob store rather than the JS heap.
    const res = await sidecarFetch(
      "/compress-bin?preset=" + encodeURIComponent(preset) + "&job=" + encodeURIComponent(job),
      {
        method: "POST",
        headers: { "Content-Type": "application/pdf" },
        body: new Blob([state.bytes], { type: "application/pdf" }),
      },
    );
    // Contract: application/pdf = success (body is the PDF); JSON = failure.
    const ct = res.headers.get("content-type") || "";
    if (!res.ok || ct.includes("json")) {
      let msg = res.statusText || "không rõ";
      let cancelled = false;
      try {
        const data = await res.json();
        msg = data.error || data.detail || msg;
        cancelled = data.cancelled === true;
      } catch (_) {}
      // Hủy KHÔNG phải lỗi (BI-126): toast thường, không đỏ, không "Nén lỗi:".
      toast(cancelled ? t("Đã hủy nén.") : "Nén lỗi: " + msg, cancelled ? "" : "bad");
      return;
    }
    const buf = await res.arrayBuffer();
    // Sizes are derived locally rather than read from X-Original-Size /
    // X-Compressed-Size on purpose: both numbers are already exact on this side, so
    // the readout cannot break if the CORS expose_headers list ever drifts.
    const originalSize = state.bytes.length;
    const compressedSize = buf.byteLength;
    // Engine đã nén xong nhưng không nén lại được ảnh (BI-122): MuPDF từ chối một
    // ảnh trong file, nên bản lưu ra mới chỉ được deflate + gom rác. Không phải lỗi
    // — nhưng im lặng thì người dùng chọn "ebook" cho một file đầy ảnh lại thấy nó
    // gần như không nhỏ đi, và không có cách nào biết vì sao.
    const imagesFailed = res.headers.get("X-Images-Failed") === "1";
    const pct = originalSize ? Math.round((100 * compressedSize) / originalSize) : 100;
    const bytes = new Uint8Array(buf);
    const name = `${baseName(state.name)}-nen.pdf`;
    const r = await window.desktop.savePdf(bytes, name);
    if (r.saved) {
      const msg = `Đã nén: ${fmtBytes(originalSize)} → ${fmtBytes(compressedSize)} (${pct}%)`;
      const note = imagesFailed ? " Ảnh trong file này không nén lại được." : "";
      toast(
        (pct >= 100 ? "Không giảm thêm được — đã lưu bản gốc tối ưu." : msg) + note,
        imagesFailed ? "warn" : "good",
      );
    }
  } catch (err) {
    toast("Lỗi nén: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

// ---- P7: convert tools (lock / extract images / image↔pdf) ---------------
//
// All four share the established sidecar pattern: bake pending edits, POST to a
// PyMuPDF endpoint, then save the returned bytes via a native dialog. PDF outputs
// use savePdf; image bundles come back as a .zip saved via saveFile.

// Guard shared by every convert tool: pro-gate + engine-ready + a doc is open.
function convertReady(needDoc = true) {
  if (gateProFeature()) return false;
  if (sidecar.state !== "ready" || !sidecar.base) {
    toast("Engine chưa sẵn sàng.", "bad");
    return false;
  }
  if (needDoc && !state.bytes) {
    toast("Mở PDF trước.", "bad");
    return false;
  }
  return true;
}

// --- lock PDF (set password) ---
function openEncrypt() {
  if (!convertReady()) return;
  $("enc-pw").value = "";
  $("enc-pw2").value = "";
  $("enc-pw").type = "password";
  $("enc-modal").hidden = false;
  $("enc-pw").focus();
}

async function runEncrypt() {
  const pw = $("enc-pw").value;
  const pw2 = $("enc-pw2").value;
  if (!pw) {
    toast("Nhập mật khẩu trước.", "bad");
    return;
  }
  if (pw !== pw2) {
    toast("Hai lần nhập mật khẩu không khớp.", "bad");
    return;
  }
  $("enc-modal").hidden = true;
  if (window.Editor) await window.Editor.bakePending();
  showOverlay("Đang khoá file…");
  try {
    const res = await sidecarFetch("/encrypt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: pdfJsonBody(state.bytes, {
        user_password: pw,
        allow_print: $("enc-print").checked,
        allow_copy: $("enc-copy").checked,
        allow_modify: $("enc-modify").checked,
        allow_annotate: $("enc-annotate").checked,
      }),
    });
    const data = await res.json();
    if (!data.success) {
      toast("Khoá file lỗi: " + (data.error || data.detail || "không rõ"), "bad");
      return;
    }
    const bytes = b64ToU8(data.data_b64);
    const name = `${baseName(state.name)}-locked.pdf`;
    const r = await window.desktop.savePdf(bytes, name);
    if (r.saved) toast("Đã khoá file bằng mật khẩu: " + r.path, "good");
  } catch (err) {
    toast("Lỗi khoá file: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

// --- extract embedded images → zip ---
async function extractImages() {
  if (!convertReady()) return;
  if (window.Editor) await window.Editor.bakePending();
  showOverlay("Đang tìm và trích ảnh trong PDF…");
  try {
    const res = await sidecarFetch("/extract-images", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: pdfJsonBody(state.bytes, {}),
    });
    const data = await res.json();
    if (!data.success) {
      toast("Xuất ảnh lỗi: " + (data.error || data.detail || "không rõ"), "bad");
      return;
    }
    const bytes = b64ToU8(data.data_b64);
    const name = `${baseName(state.name)}-images.zip`;
    const r = await window.desktop.saveFile(bytes, name, [{ name: "ZIP", extensions: ["zip"] }]);
    if (r.saved) toast(`Đã xuất ${data.count} ảnh: ` + r.path, "good");
  } catch (err) {
    toast("Lỗi xuất ảnh: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

// --- PDF pages → images zip ---
function openPdfToImages() {
  if (!convertReady()) return;
  $("p2i-modal").hidden = false;
}

async function runPdfToImages() {
  $("p2i-modal").hidden = true;
  if (window.Editor) await window.Editor.bakePending();
  const format = $("p2i-format").value || "png";
  const dpi = parseInt($("p2i-dpi").value, 10) || 150;
  showOverlay("Đang chuyển trang PDF thành ảnh…");
  try {
    const res = await sidecarFetch("/pdf-to-images", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: pdfJsonBody(state.bytes, { dpi, format }),
    });
    const data = await res.json();
    if (!data.success) {
      toast("Chuyển ảnh lỗi: " + (data.error || data.detail || "không rõ"), "bad");
      return;
    }
    const bytes = b64ToU8(data.data_b64);
    const name = `${baseName(state.name)}-pages.zip`;
    const r = await window.desktop.saveFile(bytes, name, [{ name: "ZIP", extensions: ["zip"] }]);
    if (r.saved) toast(`Đã xuất ${data.count} trang thành ảnh: ` + r.path, "good");
  } catch (err) {
    toast("Lỗi chuyển ảnh: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

// --- split one PDF into many (zip) ---
function openSplit() {
  if (!convertReady()) return;
  const mode = $("split-mode");
  if (mode) {
    mode.value = "every";
    $("split-size-wrap").hidden = false;
    $("split-ranges-wrap").hidden = true;
  }
  $("split-modal").hidden = false;
}

async function runSplit() {
  const mode = $("split-mode").value || "every";
  // Options only. The bytes are read AFTER bakePending() below — reading them here
  // would split the document as it was before the pending annotations were baked in.
  const fields = { mode };
  if (mode === "ranges") {
    const ranges = ($("split-ranges").value || "").trim();
    if (!ranges) {
      toast("Nhập khoảng trang (vd: 1-3,5,8-10).", "bad");
      return;
    }
    fields.ranges = ranges;
  } else {
    fields.size = Math.max(1, parseInt($("split-size").value, 10) || 1);
  }
  $("split-modal").hidden = true;
  if (window.Editor) await window.Editor.bakePending();
  // Mã việc tách (BI-139) — cùng khuôn runCompress (BI-126). Sinh ở ĐÂY, trước showOverlay, vì
  // nút Hủy phải cầm sẵn mã trước khi `fetch` được gọi. Và đi chung sổ việc/route hủy của nén:
  // cùng một `/compress-cancel`, mã nào cũng giết được tiến trình con của chính nó.
  fields.job = newJobId();
  const job = fields.job;
  let dangHuy = false;
  showOverlay("Đang tách PDF…", async () => {
    if (dangHuy) return;
    dangHuy = true;
    setOverlayMsg(t("Đang hủy…"));
    try {
      // Không abort fetch ở phía này: sidecar mới là bên biết lần tách đã dừng hẳn chưa, và nó
      // trả lời ngay sau khi giết tiến trình con. Abort chỉ làm renderer thôi nhìn, còn máy thì
      // vẫn tách tiếp — đúng lời nói dối mà nút Hủy này sinh ra để không mắc.
      const r = await sidecarFetch("/compress-cancel?job=" + encodeURIComponent(job), {
        method: "POST",
      });
      if (!r.ok) throw new Error(r.statusText || "không rõ");
    } catch (e) {
      // Hủy không tới được sidecar ⇒ lần tách VẪN đang chạy. Nói thật và mở lại nút, đừng đóng
      // lớp phủ giả vờ là xong.
      dangHuy = false;
      const btn = $("overlay-cancel");
      if (btn) btn.disabled = false;
      setOverlayMsg("Đang tách PDF…");
      toast(t("Không gửi được lệnh hủy: ") + e.message, "bad");
    }
  });
  try {
    const res = await sidecarFetch("/split", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: pdfJsonBody(state.bytes, fields),
    });
    const data = await res.json();
    if (!data.success) {
      // Hủy KHÔNG phải lỗi (BI-139): toast thường, không đỏ, không "Tách PDF lỗi:".
      if (data.cancelled === true) toast(t("Đã hủy tách."));
      else toast("Tách PDF lỗi: " + (data.error || data.detail || "không rõ"), "bad");
      return;
    }
    const bytes = b64ToU8(data.data_b64);
    const name = `${baseName(state.name)}-split.zip`;
    const r = await window.desktop.saveFile(bytes, name, [{ name: "ZIP", extensions: ["zip"] }]);
    if (r.saved) toast(`Đã tách thành ${data.count} file: ` + r.path, "good");
  } catch (err) {
    toast("Lỗi tách PDF: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

// --- images → PDF ---
// Picked images, in order. Held as RAW BYTES, not base64: the dialog can stay
// open for a while, and base64 is 4/3 the size for no benefit until send time.
let i2pImages = []; // [{ name, data: Uint8Array }]

function openImagesToPdf() {
  if (!convertReady(false)) return; // no open doc needed — we build a new PDF
  i2pImages = [];
  updateI2pUI();
  $("i2p-modal").hidden = false;
}

function updateI2pUI() {
  const n = i2pImages.length;
  $("i2p-count").textContent = n
    ? `Đã chọn ${n} ảnh — sẽ tạo PDF ${n} trang (theo thứ tự chọn).`
    : "Chọn các ảnh để gộp thành một PDF (theo đúng thứ tự chọn).";
  $("i2p-ok").disabled = n === 0;
}

async function pickI2pImages() {
  const files = await window.desktop.openFiles({ multi: true });
  if (!files || !files.length) return;
  for (const f of files) {
    i2pImages.push({ name: f.name, data: toU8(f.data) });
  }
  updateI2pUI();
}

async function runImagesToPdf() {
  if (!i2pImages.length) {
    toast("Chọn ít nhất một ảnh.", "bad");
    return;
  }
  $("i2p-modal").hidden = true;
  const page_size = $("i2p-size").value || "fit";
  showOverlay("Đang tạo PDF từ ảnh…");
  try {
    const res = await sidecarFetch("/images-to-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: binArrayJsonBody("images", i2pImages.map((x) => x.data), { page_size }),
    });
    const data = await res.json();
    if (!data.success) {
      toast("Tạo PDF lỗi: " + (data.error || data.detail || "không rõ"), "bad");
      return; // keep the picked images so the user can just retry
    }
    const bytes = b64ToU8(data.data_b64);
    const name = `anh-${data.pages}-trang.pdf`;
    // Open the result instead of forcing Save As first, so the pages can be reordered /
    // rotated / annotated before anything touches disk. `state.path` stays null, which
    // is all the save path needs: saveDoc() finds no path and falls through to
    // saveAsDoc() on its own, so Ctrl+S still asks where to put it.
    if (await loadBytes(bytes, name, null)) {
      // loadBytes marks a freshly loaded document CLEAN. For one that has never been
      // saved, "clean" means closing the app discards it without a word — and unlike a
      // file that was opened, there is nothing on disk to reopen. markDirty() buys the
      // ● indicator, autosave and crash recovery for it.
      markDirty();
      toast(`Đã tạo PDF ${data.pages} trang từ ảnh — sắp xếp/chỉnh rồi Ctrl+S để lưu.`, "good");
    } else {
      // The user chose to keep the document they already had. These bytes exist nowhere
      // else, so offer to write them out rather than silently lose the conversion.
      const r = await window.desktop.savePdf(bytes, name);
      if (r.saved) toast(`Đã tạo PDF ${data.pages} trang từ ảnh: ` + r.path, "good");
    }
    // Done with them — a photo batch is hundreds of MB to sit on until the
    // dialog is next opened (which is the only other place this is reset).
    i2pImages = [];
    updateI2pUI();
  } catch (err) {
    toast("Lỗi tạo PDF: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

// --- combine multiple PDFs into one (standalone — no open document needed) ---
// Fully client-side (pdf-lib), so it works before any file is opened and never
// touches the currently-open document until the user saves the result.
let combineList = []; // [{ name, bytes: Uint8Array, pages }] in output order
let combineDragIdx = null;

function openCombine() {
  combineList = [];
  renderCombineList();
  $("combine-modal").hidden = false;
}

async function addCombinePdfs() {
  const files = await window.desktop.openPdf({ multi: true });
  if (!files || !files.length) return;
  await addCombineEntries(files);
}

// The one place a file becomes a row in the combine list. Shared by the manual
// picker above and by Explorer's "Gộp bằng Nabu PDF" batch (combineFromShell), so
// there is a single rule for what gets in: a file we cannot page-count is a file we
// cannot merge, and it is dropped HERE with a toast rather than blowing up inside
// runCombine() halfway through a merge.
//
// `files` items are { name, data } — the shape both window.desktop.openPdf and
// main's combine:prefill hand over.
async function addCombineEntries(files) {
  for (const f of files) {
    const bytes = toU8(f.data);
    let pages = 0;
    try {
      const doc = await PDFDocument.load(bytes);
      pages = doc.getPageCount();
    } catch (err) {
      toast(`Bỏ qua "${f.name}" — không đọc được (có thể có mật khẩu).`, "bad");
      continue;
    }
    combineList.push({ name: f.name, bytes, pages });
  }
  renderCombineList();
}

// Open the combine dialog ALREADY FILLED IN. Two callers, one behaviour:
//   · Explorer's "Gộp bằng Nabu PDF" — main opened this tab for the batch and pushed
//     the bytes over (see sendCombineToView + src/shell-combine.js for why the shell
//     makes us collect them one process at a time);
//   · dropping several PDFs onto the window and choosing "Gộp thành một file".
//
// Reads the files BEFORE showing the dialog, so the user never sees an empty list
// filling itself in. Nothing is merged here — this only pre-fills the list the user
// then confirms or reorders. That confirmation step is not politeness: on the Explorer
// route the order files arrive in is NOT the order they were clicked, so merging
// straight away would silently produce a wrong document.
//
// `files` items are { name, data }. `dropped` is how many a cap removed upstream (0 on
// the drop route, which has no cap — same as the manual "Thêm file PDF…" picker).
async function openCombinePrefilled(files, dropped) {
  if (!files || !files.length) return;
  dropped = dropped | 0;
  combineList = [];
  showOverlay("Đang đọc file…");
  try {
    await addCombineEntries(files);
  } finally {
    hideOverlay();
  }
  if (!combineList.length) {
    toast("Không đọc được file nào trong số đã chọn.", "bad");
    return;
  }
  $("combine-modal").hidden = false;
  // Say what was left out. A cap that trims in silence reads as "this is everything
  // you selected", which is exactly the wrong impression when it isn't.
  if (dropped > 0) {
    toast(`Chỉ nhận ${combineList.length} file đầu — bỏ ${dropped} file vượt giới hạn mỗi lượt gộp.`, "bad");
  }
}

function renderCombineList() {
  const ol = $("combine-list");
  ol.innerHTML = "";
  combineList.forEach((it, i) => {
    const li = document.createElement("li");
    li.className = "combine-item";
    li.draggable = true;
    li.dataset.idx = String(i);
    li.innerHTML =
      '<span class="combine-grip" title="Kéo để sắp xếp"><svg class="ic"><use href="#ic-grip"/></svg></span>' +
      `<span class="combine-idx">${i + 1}.</span>` +
      '<span class="combine-name"></span>' +
      `<span class="combine-pages">${it.pages} trang</span>` +
      `<button class="icon-only" data-act="up" title="Lên"${i === 0 ? " disabled" : ""}>↑</button>` +
      `<button class="icon-only" data-act="down" title="Xuống"${i === combineList.length - 1 ? " disabled" : ""}>↓</button>` +
      '<button class="icon-only" data-act="rm" title="Bỏ khỏi danh sách"><svg class="ic"><use href="#ic-trash"/></svg></button>';
    li.querySelector(".combine-name").textContent = it.name; // textContent = safe vs odd filenames
    li.querySelector(".combine-name").title = it.name;
    ol.appendChild(li);
  });
  const n = combineList.length;
  const total = combineList.reduce((s, x) => s + x.pages, 0);
  $("combine-summary").textContent = n
    ? `${n} file · ${total} trang — sẽ gộp theo thứ tự từ trên xuống.`
    : "Chưa chọn file nào.";
  $("combine-ok").disabled = n < 2;
}

function moveCombine(from, to) {
  if (to < 0 || to >= combineList.length) return;
  const [it] = combineList.splice(from, 1);
  combineList.splice(to, 0, it);
  renderCombineList();
}

function wireCombineList() {
  const ol = $("combine-list");
  ol.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const li = btn.closest(".combine-item");
    const i = parseInt(li.dataset.idx, 10);
    const act = btn.dataset.act;
    if (act === "up") moveCombine(i, i - 1);
    else if (act === "down") moveCombine(i, i + 1);
    else if (act === "rm") {
      combineList.splice(i, 1);
      renderCombineList();
    }
  });
  // Drag-to-reorder: track the dragged row, drop onto another row to reinsert.
  ol.addEventListener("dragstart", (e) => {
    const li = e.target.closest(".combine-item");
    if (!li) return;
    combineDragIdx = parseInt(li.dataset.idx, 10);
    li.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
  });
  ol.addEventListener("dragend", () => {
    combineDragIdx = null;
    ol.querySelectorAll(".combine-item").forEach((el) =>
      el.classList.remove("dragging", "drop-target"),
    );
  });
  ol.addEventListener("dragover", (e) => {
    if (combineDragIdx == null) return;
    e.preventDefault();
    const li = e.target.closest(".combine-item");
    ol.querySelectorAll(".drop-target").forEach((el) => el.classList.remove("drop-target"));
    if (li) li.classList.add("drop-target");
  });
  ol.addEventListener("drop", (e) => {
    if (combineDragIdx == null) return;
    e.preventDefault();
    const li = e.target.closest(".combine-item");
    if (li) moveCombine(combineDragIdx, parseInt(li.dataset.idx, 10));
    combineDragIdx = null;
  });
}

async function runCombine() {
  if (combineList.length < 2) {
    toast("Chọn ít nhất 2 file để gộp.", "bad");
    return;
  }
  $("combine-modal").hidden = true;
  showOverlay("Đang gộp file…");
  try {
    const out = await PDFDocument.create();
    let total = 0;
    for (const it of combineList) {
      const src = await PDFDocument.load(it.bytes);
      if (window.TakeoffStore) window.TakeoffStore.join(out, src);
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach((p) => out.addPage(p));
      total += pages.length;
    }
    const bytes = await out.save();
    const count = combineList.length;
    const r = await window.desktop.savePdf(bytes, "gop-nhieu-file.pdf");
    if (r.saved) {
      const nm = r.path.split(/[\\/]/).pop() || "gop-nhieu-file.pdf";
      await loadBytes(bytes, nm, r.path); // open the result so the user can review it
      toastJoined(out, `Đã gộp ${count} file (${total} trang) → ${r.path}`);
    } else {
      // Save cancelled — still open the merged result so the work isn't lost.
      await loadBytes(bytes, "gop-nhieu-file.pdf", null);
      toastJoined(out, `Đã gộp ${count} file (${total} trang) — chưa lưu, bấm Ctrl+S để lưu.`);
    }
  } catch (err) {
    toast("Lỗi gộp file: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

// --- add page numbers (applies in place, with undo) ---
function openPageNumbers() {
  if (!convertReady()) return;
  $("pgnum-modal").hidden = false;
}

async function runPageNumbers() {
  $("pgnum-modal").hidden = true;
  if (window.Editor) await window.Editor.bakePending();
  const fmt = $("pgnum-fmt").value || "n";
  const position = $("pgnum-pos").value || "bottom-center";
  const start_at = Math.max(1, parseInt($("pgnum-start").value, 10) || 1);
  const skip_first = Math.max(0, parseInt($("pgnum-skip").value, 10) || 0);
  const font_size = Math.min(72, Math.max(6, parseFloat($("pgnum-size").value) || 11));
  const color = $("pgnum-color").value || "#000000";
  // Mã việc (BI-140) — cùng khuôn runSplit (BI-139) và runCompress (BI-126). Sinh ở ĐÂY, trước showOverlay, vì nút
  // Hủy phải cầm sẵn mã trước khi `fetch` được gọi; đi chung sổ việc và route `/compress-cancel`.
  const job = newJobId();
  let dangHuy = false;
  showOverlay("Đang đánh số trang…", async () => {
    if (dangHuy) return;
    dangHuy = true;
    setOverlayMsg(t("Đang hủy…"));
    try {
      // Không abort fetch ở phía này: sidecar mới là bên biết việc đã dừng hẳn chưa, và nó trả lời ngay sau khi giết
      // tiến trình con. Abort chỉ làm renderer thôi nhìn, còn máy thì vẫn chạy tiếp.
      const r = await sidecarFetch("/compress-cancel?job=" + encodeURIComponent(job), {
        method: "POST",
      });
      if (!r.ok) throw new Error(r.statusText || "không rõ");
    } catch (e) {
      // Hủy không tới được sidecar ⇒ việc VẪN đang chạy. Nói thật và mở lại nút, đừng đóng lớp phủ giả vờ là xong.
      dangHuy = false;
      const btn = $("overlay-cancel");
      if (btn) btn.disabled = false;
      setOverlayMsg("Đang đánh số trang…");
      toast(t("Không gửi được lệnh hủy: ") + e.message, "bad");
    }
  });
  try {
    const res = await sidecarFetch("/add-page-numbers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: pdfJsonBody(state.bytes, { fmt, position, start_at, skip_first, font_size, color, job }),
    });
    const data = await res.json();
    if (!data.success) {
      // Hủy KHÔNG phải lỗi (BI-140): toast thường, không đỏ, không "Đánh số lỗi:". Và vì return TRƯỚC pushUndo()/
      // state.bytes bên dưới nên tài liệu đang mở không bị đụng tới.
      if (data.cancelled === true) toast(t("Đã hủy đánh số."));
      else toast("Đánh số lỗi: " + (data.error || data.detail || "không rõ"), "bad");
      return;
    }
    // Apply to the open document so it shows immediately; one undo step, then save.
    pushUndo();
    state.bytes = b64ToU8(data.data_b64);
    await renderAll();
    toast("Đã đánh số trang — bấm Lưu để ghi ra file.", "good");
  } catch (err) {
    toast("Lỗi đánh số trang: " + err.message, "bad");
  } finally {
    hideOverlay();
  }
}

// Toolbar dropdowns (Trang ▾ / Công cụ ▾): only one open at a time; closed on
// outside-click/Escape (wired below). A trigger button toggles the sibling menu.
function closeAllMenus() {
  document.querySelectorAll(".dropdown-menu").forEach((m) => (m.hidden = true));
}
function wireDropdown(triggerId) {
  const btn = $(triggerId);
  if (!btn) return;
  const menu = btn.parentElement.querySelector(".dropdown-menu");
  btn.onclick = (e) => {
    e.stopPropagation();
    const show = menu.hidden;
    closeAllMenus();
    menu.hidden = !show;
  };
}

// ---- settings (API key) --------------------------------------------------

async function openSettings() {
  // The dialog opens regardless of engine state: the license + update sections
  // never need the OCR sidecar, and only the API-key part waits for it.
  $("set-modal").hidden = false;
  $("set-update-status").textContent = "";
  $("set-theme").value =
    document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  if ($("set-lang") && window.I18N) $("set-lang").value = window.I18N.getLang();
  if ($("set-breadcrumb")) $("set-breadcrumb").checked = breadcrumbEnabled();
  // The annotation default colour is owned by editor.js (it holds the storage key and
  // the hex validation) — read it back rather than keeping a second copy here. Guarded
  // because editor.js is a separate classic script: no guard is the BI-14 failure mode.
  const annotColor = $("set-annot-color");
  if (annotColor && window.Editor && window.Editor.getDefaultColor) {
    annotColor.value = window.Editor.getDefaultColor();
  }
  const penWidth = $("set-pen-width");
  if (penWidth && window.Editor && window.Editor.getDefaultPenWidth) {
    penWidth.value = String(window.Editor.getDefaultPenWidth());
  }
  // "Reopen last session" lives in main (it has to be readable before any
  // renderer exists), so read it back rather than assuming a default.
  const restoreBox = $("set-restore-session");
  if (restoreBox && window.desktop.session) {
    window.desktop.session
      .getRestore()
      .then((on) => (restoreBox.checked = !!on))
      .catch(() => {});
  }
  // Same deal for "Mở file mới trong" — main owns it (prefs.json), so read it
  // back rather than assuming. On failure the select keeps its markup default
  // ("tab"), which is also what main falls back to.
  const openInSel = $("set-open-in");
  if (openInSel && window.desktop.prefs) {
    window.desktop.prefs
      .getOpenIn()
      .then((v) => (openInSel.value = v === "window" ? "window" : "tab"))
      .catch(() => {});
  }
  loadLicense();
  if (window.desktop.appInfo) {
    window.desktop
      .appInfo()
      .then((info) => ($("set-version").textContent = "Phiên bản " + info.version))
      .catch(() => {});
  }

  const input = $("set-gemini-key");
  const status = $("set-status");
  const ok = $("set-ok");
  input.value = "";
  input.type = "password";

  if (sidecar.state !== "ready" || !sidecar.base) {
    status.textContent = window.Edition.say("Engine đang khởi động — phần nhập API key sẽ sẵn sàng khi badge hiện 'OCR: sẵn sàng'.");
    input.disabled = true;
    ok.disabled = true;
    return;
  }
  input.disabled = false;
  ok.disabled = false;
  status.textContent = "Đang tải…";
  input.focus();
  try {
    const res = await sidecarFetch("/config");
    const data = await res.json();
    setApiBadge(!!data.gemini_configured); // same fetch feeds the toolbar badge
    status.textContent = data.gemini_configured
      ? `Đã có key: ${data.gemini_key_masked}. Nhập key mới để thay.`
      : window.Edition.say("Chưa có key. Bóc tách và Dịch (AI) sẽ không chạy cho tới khi bạn nhập.");
    // Populate the model picker: current value + suggested choices.
    const mi = $("set-gemini-model");
    if (mi) {
      mi.value = data.gemini_model || "";
      mi.placeholder = data.gemini_model_default || "gemini-3.5-flash-lite";
      const dl = $("gemini-model-list");
      if (dl && Array.isArray(data.gemini_model_choices)) {
        dl.innerHTML = "";
        for (const m of data.gemini_model_choices) {
          const o = document.createElement("option");
          o.value = m;
          dl.appendChild(o);
        }
      }
    }
  } catch (err) {
    status.textContent = "Không đọc được cấu hình: " + err.message;
  }
}

async function saveSettings() {
  const key = $("set-gemini-key").value.trim();
  const model = ($("set-gemini-model") ? $("set-gemini-model").value : "").trim();
  // Nothing to persist: no new key AND no model field → ask for a key.
  const body = {};
  if (key) body.gemini_api_key = key;
  if ($("set-gemini-model")) body.gemini_model = model; // "" = revert to default
  if (!("gemini_api_key" in body) && !("gemini_model" in body)) {
    toast("Hãy dán API key trước khi lưu.", "bad");
    return;
  }
  try {
    const res = await sidecarFetch("/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (data.success) {
      setApiBadge(!!data.gemini_configured); // POST returns the new state — no refetch
      $("set-modal").hidden = true;
      toast(key ? "Đã lưu cài đặt." : "Đã lưu model: " + (data.gemini_model || ""), "good");
    } else {
      toast("Lưu không thành công.", "bad");
    }
  } catch (err) {
    toast("Lỗi lưu cài đặt: " + err.message, "bad");
  }
}

// ---- license (offline Ed25519) -------------------------------------------

// Live license status, kept in sync by renderLicense(). Pro features are gated
// against this when `enforce` is on (see licBlocked + the capture guard below).
// Defaults fail-open so nothing is locked during the brief window before the
// first status load returns.
let licState = { state: "unlicensed", enforce: false };

// Pro features locked behind a valid license. Basic page ops (open/save/rotate/
// delete/zoom/undo/redo) stay free.
const GATED_BTNS = [
  "btn-ocr",
  "btn-searchable",
  "btn-translate",
  "btn-compress",
  // "Công cụ ▾" itself is NOT here: it holds a free item (takeoff), so the menu must
  // open for everyone and each PAID item in it carries its own id. New item there ⇒ add it here,
  // or say why it is free in menu-guard.test.js (G3b) (BI-9).
  "btn-diff",
  "btn-copy-img",
  "mi-encrypt",
  // Both were reachable only through the gated "Công cụ ▾" before they were
  // promoted to the toolbar — without these two entries the promotion would have
  // silently opened a hole in the license gate.
  "btn-export",
  "btn-sign",
  "btn-edit",
  "btn-text-edit",
  "btn-merge",
  "btn-insert",
  "btn-replace",
  "btn-blank",
  "btn-extract",
  // Toolbar shortcuts for the same commands. A second entry point to a paid
  // feature needs its own id here or it walks straight through the gate (BI-9).
  // Rotate/delete have no entry because basic page ops stay free.
  "btn-tb-blank",
  "btn-tb-extract",
  "btn-tb-split",
  // Split was already gated inside openSplit() (convertReady → gateProFeature);
  // listing it here only adds the matching "locked" affordance so both entry
  // points to it look the same.
  "mi-split",
  // Tìm & Thay thế writes to the document through /edit-text, so it belongs to the
  // same paid tier as "Sửa nội dung". Ctrl+H is a SECOND entry point with no button
  // to catch, so find-replace.js also calls gateProFeature() in canRun() — BI-26.
  "btn-find-replace",
  // Tạo bản theo mẫu = Thay tất cả into N new files, through the same /edit-text. Its
  // only door sits inside the (already gated) F&R panel, but a second entry point to a
  // paid feature needs its own id here regardless (BI-9); batch-variants.js canRun()
  // gates the function too (BI-26).
  "btn-batch-variants",
  // Đếm cấu kiện (bóc khối lượng) cố ý không có ở đây: miễn phí, chủ dự án chốt 2026-12-23.
];

function licBlocked() {
  return licState.enforce && licState.state !== "licensed";
}

// Guard for pro-feature entry points reachable outside a plain button click
// (native menu, keyboard, drag-drop). Returns true — and steers the user to the
// activation dialog — when the feature must be blocked. Button clicks are caught
// separately by installLicenseGuard().
function gateProFeature() {
  if (!licBlocked()) return false;
  toast("Tính năng này cần kích hoạt bản quyền.", "bad");
  openSettings();
  return true;
}

// Document-level capture guard: fires during the capture phase (root → target),
// so it pre-empts the per-button onclick handlers wired in editor.js/text-edit.js
// regardless of registration order. When blocked, swallow the click and steer
// the user to the activation dialog.
function installLicenseGuard() {
  document.addEventListener(
    "click",
    (e) => {
      if (!licBlocked()) return;
      const btn = e.target.closest && e.target.closest("button");
      if (!btn || !GATED_BTNS.includes(btn.id)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      toast("Tính năng này cần kích hoạt bản quyền.", "bad");
      openSettings();
    },
    true,
  );
}

async function loadLicense() {
  if (!window.desktop.license) return;
  try {
    renderLicense(await window.desktop.license.get());
  } catch (err) {
    $("lic-status").textContent = "Không đọc được trạng thái bản quyền.";
  }
  // Machine id (HWID) for binding keys to this device. Shown so the user can
  // send it to the vendor when buying a machine-locked key.
  if (window.desktop.license.hwid) {
    try {
      const el = $("lic-hwid");
      if (el) el.textContent = await window.desktop.license.hwid();
    } catch {
      /* leave placeholder */
    }
  }
}

function licReason(r) {
  return (
    {
      format: "sai định dạng key",
      signature: "chữ ký không hợp lệ",
      expired: "key đã hết hạn",
      hwid: "key dành cho máy khác",
      payload: "dữ liệu key hỏng",
      store: "không lưu được key",
      network: "không kết nối được máy chủ — cần internet để kích hoạt lần đầu",
      seat_limit: "key đã đạt giới hạn số máy",
      revoked: "key đã bị thu hồi",
      suspended: "key đang bị tạm khóa",
      deactivated: "máy này đã bị gỡ kích hoạt từ xa",
      unknown: "không tìm thấy key trên máy chủ",
      not_configured: "chưa cấu hình máy chủ license",
    }[r] || "không rõ"
  );
}

// Badge label + CSS class per status state.
const LIC_BADGE = {
  licensed: ["Đã kích hoạt", "ready"],
  unlicensed: ["Chưa kích hoạt", "starting"],
  expired: ["Hết hạn", "error"],
  machine: ["Sai máy", "error"],
  revoked: ["Bị thu hồi", "error"],
  suspended: ["Tạm khóa", "error"],
  deactivated: ["Gỡ từ xa", "error"],
  seat: ["Hết slot máy", "error"],
  invalid: ["Không hợp lệ", "error"],
};

// Status-line text for non-licensed states.
const LIC_MSG = {
  expired: "Bản quyền đã hết hạn — nhập key mới.",
  machine: "Key này được khóa cho máy khác. Dùng đúng máy đã đăng ký, hoặc xin cấp lại theo mã máy bên dưới.",
  revoked: "Key đã bị thu hồi. Liên hệ nhà phát hành.",
  suspended: "Key đang bị tạm khóa. Liên hệ nhà phát hành.",
  deactivated: "Máy này đã bị gỡ kích hoạt từ xa. Liên hệ nhà phát hành hoặc kích hoạt lại.",
  seat: "Key đã đạt giới hạn số máy. Gỡ bớt một máy hoặc nâng số máy.",
  invalid: "Key không hợp lệ — nhập lại key.",
  unlicensed: "Chưa kích hoạt bản quyền. Dán key để kích hoạt.",
};

function renderLicense(s) {
  licState = s;
  updateToolbar();
  // Free/open build (enforce off): hide the whole activation block — there is no
  // license to manage.
  const sec = $("lic-section");
  if (sec) sec.hidden = !s.enforce;
  if (!s.enforce) return;
  const badge = $("lic-badge");
  const status = $("lic-status");
  const inputRow = $("lic-input-row");
  const remove = $("lic-remove");
  const licensed = s.state === "licensed";
  const [label, cls] = LIC_BADGE[s.state] || LIC_BADGE.unlicensed;
  badge.className = "badge " + cls;
  badge.textContent = label;
  if (licensed) {
    const exp = s.exp ? "hạn " + new Date(s.exp * 1000).toLocaleDateString("vi-VN") : "vĩnh viễn";
    const who = s.name || s.email || "—";
    const grace = s.grace ? " · (ngoại tuyến — sẽ đồng bộ khi có mạng)" : "";
    status.textContent = `${who} · gói ${s.plan || "—"} · ${exp}${grace}`;
    inputRow.hidden = true;
    remove.hidden = false;
  } else {
    status.textContent = LIC_MSG[s.state] || LIC_MSG.unlicensed;
    inputRow.hidden = false;
    remove.hidden = true;
  }
}

// ---- sidecar status ------------------------------------------------------

function applySidecar(s) {
  sidecar.state = s.state;
  sidecar.base = s.port ? "http://127.0.0.1:" + s.port : null;
  sidecar.token = s.token || null;
  sidecar.error = s.error || null;
  renderSidecarBadge();
  if (s.state === "ready") {
    loadTemplates();
    refreshApiBadge();
  } else {
    setApiBadge(null); // engine down ⇒ the key state can't be read
  }
  updateToolbar();
}

// Paint the engine badge from `sidecar`. Split out of applySidecar so a language
// switch can repaint it without re-running the side effects (template reload,
// /config refetch) that arriving status does.
function renderSidecarBadge() {
  const b = $("sidecar-badge");
  if (!b) return;
  b.className = "badge dot " + sidecar.state;
  b.textContent = t(
    window.Edition.say(
      sidecar.state === "ready"
        ? "OCR: sẵn sàng"
        : sidecar.state === "error"
          ? "OCR: lỗi"
          : "OCR: đang tải…",
    ),
  );
  // The tooltip has to spell out the LIMIT of this badge: it only covers the local
  // engine. Reading "OCR: sẵn sàng" as "everything works" is exactly the confusion
  // the API badge next to it exists to clear up.
  b.title =
    sidecar.state === "error"
      ? sidecar.error || t("Engine xử lý trên máy gặp lỗi.")
      : t(
          window.Edition.say(
            "Engine xử lý trên máy: OCR, nén, tách, so sánh, sửa chữ. KHÔNG gồm tính năng AI — xem badge API bên cạnh.",
          ),
        );
}

// ---- API key status ------------------------------------------------------
//
// The AI features (Bóc tách, Dịch) need a Gemini API key ON TOP of the local
// engine, so readiness is two independent facts and gets two badges. `configured`
// is a tri-state: true / false / null = "not known yet" (engine still starting,
// or /config unreachable) — null must not be rendered as "missing", that would
// nag about a key the user may well have.
const apiKey = { configured: null };

function setApiBadge(configured) {
  apiKey.configured = configured;
  const b = $("api-badge");
  if (!b) return;
  if (configured === true) {
    b.className = "badge badge-btn dot ready";
    b.textContent = t("API: đã có key");
    b.title = t(window.Edition.say("Đã có API key — Bóc tách và Dịch (AI) dùng được. Bấm để đổi key."));
  } else if (configured === false) {
    b.className = "badge badge-btn dot starting";
    b.textContent = t("API: chưa có key");
    b.title = t(window.Edition.say("Chưa có API key — Bóc tách và Dịch (AI) sẽ không chạy. Bấm để nhập key."));
  } else {
    b.className = "badge badge-btn dot off";
    b.textContent = "API: …";
    b.title = t("Chưa đọc được trạng thái API key — cần engine chạy trước. Bấm để mở Cài đặt.");
  }
}

// Both badges live in SKIP_IDS (their text is runtime state, BI-10), so the i18n
// registry can't repaint them on a language switch — they have to repaint
// themselves or the toolbar ends up half Vietnamese, half English.
window.addEventListener("i18n:changed", () => {
  renderSidecarBadge();
  setApiBadge(apiKey.configured);
});

// Ask the sidecar whether a key is stored. Never throws: an unreachable /config
// leaves the badge in the "unknown" state rather than claiming there's no key.
async function refreshApiBadge() {
  if (sidecar.state !== "ready" || !sidecar.base) {
    setApiBadge(null);
    return;
  }
  try {
    const res = await sidecarFetch("/config");
    const data = await res.json();
    setApiBadge(!!data.gemini_configured);
  } catch (_) {
    setApiBadge(null);
  }
}

// ---- toolbar state -------------------------------------------------------

function updateToolbar() {
  const has = !!state.bytes && state.numPages > 0;
  // While editing (P4 overlay or P6 text-edit), page-structure ops are locked to
  // keep page indices stable under the overlay; Save/zoom stay available.
  const overlayEditing = !!(window.Editor && window.Editor.active);
  const textEditing = !!(window.TextEdit && window.TextEdit.active);
  const editing = overlayEditing || textEditing;
  const ready = sidecar.state === "ready";
  $("btn-save").disabled = !has;
  const bp = $("btn-print");
  if (bp) bp.disabled = !has;
  document
    .querySelectorAll("[data-needs-doc] button")
    .forEach((b) => (b.disabled = !has || editing));
  $("btn-select-all").disabled = !has || editing;
  // Find box: the [data-needs-doc] sweep only touches <button>s, so toggle the
  // <input> (and the box's dimmed look) explicitly.
  const fi = $("find-input");
  if (fi) fi.disabled = !has || editing;
  const fb = $("find-box");
  if (fb) fb.classList.toggle("is-disabled", !has || editing);
  $("btn-ocr").disabled = !(ready && has) || editing;
  const bs = $("btn-searchable");
  if (bs) bs.disabled = !(ready && has) || editing;
  const btr = $("btn-translate");
  if (btr) btr.disabled = !(ready && has) || editing;
  const bto = $("btn-to-office");
  if (bto) bto.disabled = !(ready && has) || editing;
  const bc = $("btn-compress");
  if (bc) bc.disabled = !(ready && has) || editing;
  // Tìm & Thay thế needs the engine (it scans via /text-find and writes via
  // /edit-text). The [data-needs-doc] sweep above already covers "no document" and
  // "an editor is open"; this adds the engine condition the sweep doesn't know about.
  const bfr = $("btn-find-replace");
  if (bfr) bfr.disabled = !(ready && has) || editing;
  // "Tách thành nhiều file" runs on the sidecar (/split), so BOTH of its entry
  // points follow the same rule as the other engine-backed buttons: dim until the
  // engine is up instead of letting the click fail with a toast. The
  // [data-needs-doc] sweep above already covers the "no document / editing" half.
  for (const id of ["btn-tb-split", "mi-split"]) {
    const b = $(id);
    if (b) b.disabled = !(ready && has) || editing;
  }
  // Compare picks its own two files, so it only needs the engine ready (no open doc).
  const bd = $("btn-diff");
  if (bd) bd.disabled = !ready || editing;
  // Copy-image works on the open doc, purely client-side (no engine). Disabled
  // while editing; if capture mode is on when it gets disabled, leave it.
  const bci = $("btn-copy-img");
  if (bci) bci.disabled = !has || editing;
  if ((!has || editing) && window.Capture && window.Capture.active) window.Capture.exit();
  // Đếm cấu kiện cần tài liệu + engine; vào chế độ chỉnh sửa thì cất bảng đi (kết quả vẫn giữ, BI-151).
  const btk = $("btn-takeoff");
  if (btk) btk.disabled = !(ready && has) || editing;
  if ((!has || editing) && window.Takeoff && window.Takeoff.active) window.Takeoff.close();
  // Comments panel works in both view and edit mode (live notes while editing).
  const bcm = $("btn-comments");
  if (bcm) bcm.disabled = !has;
  // "Công cụ ▾" opens when a doc is open OR the engine is ready (Compare/Ảnh→PDF
  // need only the engine; Copy ảnh needs only a doc). Per-item disables below and
  // per-handler guards enforce the finer "open a PDF first / engine ready" rules.
  const bcv = $("btn-tools");
  if (bcv) bcv.disabled = (!has && !ready) || editing;
  // "Xuất ▾" follows the same rule as "Công cụ ▾": Ảnh → PDF needs only the engine,
  // the rest need an open doc; per-item handlers enforce the finer rules.
  const bex = $("btn-export");
  if (bex) bex.disabled = (!has && !ready) || editing;
  // Ký số always needs an open document.
  const bsg = $("btn-sign");
  if (bsg) bsg.disabled = !has || editing;
  if (editing) closeAllMenus();
  // Annotating / text-editing needs its toolbar, which full-screen reading mode
  // hides — so the two modes can't overlap. Editing wins (it may be mid-edit).
  if (editing && present.on) togglePresentation(false);
  // Contextual bars (#edit-bar / #tedit-bar) REPLACE the tools row rather than
  // stacking above it — everything in that row is disabled while editing anyway,
  // so keeping it visible only costs vertical space. Ghi chú deliberately lives in
  // row 1 (it stays usable while annotating), so hiding this row loses nothing.
  const toolsRow = document.querySelector(".tb-row.tb-tools");
  if (toolsRow) toolsRow.hidden = editing;
  // Overlay edit must not run while text-editing, and vice versa.
  const be = $("btn-edit");
  if (be) be.disabled = !has || textEditing;
  const bt = $("btn-text-edit");
  if (bt) bt.disabled = !(ready && has) || overlayEditing;
  // Zoom & page inputs are <input>s, so the [data-needs-doc] button sweep misses them.
  const zi = $("zoom-input");
  if (zi) zi.disabled = !has;
  const pi = $("page-input");
  if (pi) pi.disabled = !has;
  syncZoomInput();
  syncPageInput();
  // Visual cue for the license gate: a lock class on gated buttons. The actual
  // block happens in the capture guard; this is just a hover hint + CSS hook.
  const blocked = licBlocked();
  for (const id of GATED_BTNS) {
    const b = $(id);
    if (b) b.classList.toggle("locked", blocked);
  }
  // The hand cursor must disappear the moment a mode takes the left button back
  // (and reappear on the way out). This is the one place that runs on every such
  // change, so the pan module is re-synced from here rather than subscribing to
  // four different mode toggles. Guarded call — see BI-14.
  if (window.Pan && window.Pan.sync) window.Pan.sync();
}

// ---- wiring --------------------------------------------------------------

async function openDialog() {
  // Open into NEW tabs so the current document is never replaced/lost. If this
  // tab is still empty, the first file fills it instead of leaving a blank tab.
  const paths = await window.desktop.pickPdfs();
  if (!paths || !paths.length) return;
  await window.desktop.openPaths(paths, !state.bytes);
}

$("btn-open").onclick = openDialog;
$("btn-combine").onclick = openCombine;
$("btn-save").onclick = saveDoc;
$("btn-print").onclick = printDoc;
// Toolbar undo/redo route to the annotation stack while the editor is open
// (same rule as Ctrl+Z/Y — doc-level undo under a live overlay would desync it).
$("btn-undo").onclick = () => (window.Editor && window.Editor.active ? window.Editor.undo() : undo());
$("btn-redo").onclick = () => (window.Editor && window.Editor.active ? window.Editor.redo() : redo());
$("btn-merge").onclick = mergeFiles;
$("btn-insert").onclick = insertFile;
$("btn-replace").onclick = replaceSelectedFromFile;
$("btn-nup").onclick = openNup;
$("btn-blank").onclick = addBlankPage;
$("btn-extract").onclick = extractSelected;
$("btn-rotate-l").onclick = () => rotateSelected(-90);
$("btn-rotate-r").onclick = () => rotateSelected(90);
$("btn-delete").onclick = deleteSelected;
// Toolbar shortcuts — same handlers as the Trang ▾ items above, no second copy
// of the logic. (Different ids because ids must be unique.)
$("btn-tb-rotate-l").onclick = () => rotateSelected(-90);
$("btn-tb-rotate-r").onclick = () => rotateSelected(90);
$("btn-tb-blank").onclick = addBlankPage;
$("btn-tb-extract").onclick = extractSelected;
$("btn-tb-split").onclick = openSplit;
$("btn-zoom-in").onclick = () => zoomStep(1);
$("btn-zoom-out").onclick = () => zoomStep(-1);
$("btn-fit-width").onclick = fitWidth;
$("btn-fit-height").onclick = fitHeight;
$("btn-fit-page").onclick = fitPage;
$("btn-presentation").onclick = () => togglePresentation();
$("present-exit").onclick = () => togglePresentation(false);
// Main is the authority on whether the window is full screen (it can also leave
// via the window controls), so the class is only ever flipped from its message.
if (window.desktop && window.desktop.onPresentation) {
  window.desktop.onPresentation((on) => applyPresentation(!!on));
}
// Editable zoom %: Enter/blur applies, Escape reverts.
$("zoom-input").addEventListener("keydown", (e) => {
  e.stopPropagation();
  if (e.key === "Enter") {
    applyZoomInput();
    e.target.blur();
  } else if (e.key === "Escape") {
    e.target.value = Math.round(state.scale * 100) + "%"; // revert (blur re-applies the same value → no-op)
    e.target.blur();
  }
});
$("zoom-input").addEventListener("blur", applyZoomInput);
$("zoom-input").addEventListener("focus", (e) => e.target.select());
// Ctrl+wheel zooms toward the cursor (like Foxit/Acrobat/browsers).
$("viewer").addEventListener(
  "wheel",
  (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault(); // stop the browser's own pinch-zoom
    if (!state.bytes) return;
    zoomTo(state.scale * wheelZoomFactor(e.deltaY), { x: e.clientX, y: e.clientY });
  },
  { passive: false }
);
// Page navigation (‹ [N] / total ›). The box tracks the topmost visible page as
// the user scrolls; typing a number + Enter (or the arrows) jumps there.
let pageScrollTimer;
$("viewer").addEventListener("scroll", () => {
  clearTimeout(pageScrollTimer);
  pageScrollTimer = setTimeout(() => {
    syncPageInput();
    syncThumbFocus(); // page list follows the view (highlight + auto-scroll)
    updatePresentHud(); // the status bar is hidden in full screen; the chip isn't
  }, 80);
});
$("btn-page-prev").onclick = () => gotoPageNumber(currentPageIndex());       // 1-based (idx)+1-1
$("btn-page-next").onclick = () => gotoPageNumber(currentPageIndex() + 2);   // (idx)+1+1
$("page-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    const n = parseInt($("page-input").value, 10);
    if (!isNaN(n)) gotoPageNumber(n);
    $("page-input").blur();
  } else if (e.key === "Escape") {
    e.preventDefault();
    syncPageInput();
    $("page-input").blur();
  }
});
$("page-input").addEventListener("blur", syncPageInput);

// Toolbar "Ghi chú" → the left column's Chú thích tab (side-panels.js).
$("btn-comments").onclick = () => toggleComments();

// Thumbnail sidebar collapse/expand (button + F4).
$("btn-sidebar").onclick = () => toggleSidebar(true);
$("sidebar-expand").onclick = () => toggleSidebar(false);

// Left column modes — Trang / Dấu trang / Chú thích (side-panels.js). Everything it needs
// is handed in here rather than read as a bare global (BI-14).
window.SidePanels.init({
  getPdf: () => state.pdf,
  getBytes: () => state.bytes,
  editor: () => window.Editor || null,
  // The toolbar "Ghi chú" badge counts what the Chú thích list shows (null = still reading).
  setBadge: (n) => {
    const bb = $("btn-comments-count");
    if (!bb) return;
    bb.hidden = !n;
    bb.textContent = n ? String(n) : "";
  },
  getPageMeta: (i) => (state.pageMetas ? state.pageMetas[i] : null),
  viewer: () => $("viewer"),
  scrollToPage,
  renderPage: (i) => renderPageCanvas(i),
  // Back on the thumbnails: syncThumbFocus could not scroll a display:none list.
  onThumbsShown: () => {
    thumbFocusIdx = -1;
    syncThumbFocus();
  },
});

// Sidebar resize handle. Pointer capture keeps the drag alive when the cursor
// runs past the handle (which it always does) and guarantees the pointerup even
// if it happens outside the window.
initSidebarWidth();
if ($("sidebar-resizer")) {
  const grip = $("sidebar-resizer");
  let resizing = null; // { id, startX, startW }
  grip.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const sb = $("sidebar");
    resizing = { id: e.pointerId, startX: e.clientX, startW: sb ? sb.getBoundingClientRect().width : SIDEBAR_W_DEFAULT };
    try {
      grip.setPointerCapture(e.pointerId);
    } catch (_) {
      /* capture unavailable — the window listeners below still finish the drag */
    }
    document.body.classList.add("resizing-sidebar");
  });
  window.addEventListener("pointermove", (e) => {
    if (!resizing || e.pointerId !== resizing.id) return;
    // Persist only at the end: a write per mouse-move would hammer localStorage.
    applySidebarWidth(resizing.startW + (e.clientX - resizing.startX), false);
  });
  const endResize = (e) => {
    if (!resizing || (e && e.pointerId != null && e.pointerId !== resizing.id)) return;
    try {
      grip.releasePointerCapture(resizing.id);
    } catch (_) {
      /* already released */
    }
    resizing = null;
    document.body.classList.remove("resizing-sidebar");
    const sb = $("sidebar");
    applySidebarWidth(sb ? sb.getBoundingClientRect().width : SIDEBAR_W_DEFAULT, true);
  };
  window.addEventListener("pointerup", endResize);
  window.addEventListener("pointercancel", endResize);
  grip.addEventListener("dblclick", () => applySidebarWidth(SIDEBAR_W_DEFAULT, true));
}

// Full-screen page list: the left-edge strip slides the thumbnail sidebar in over
// the page, and it slides back out when the pointer leaves. The close is delayed
// because the pointer has to cross the gap between the strip and the panel; a
// zero delay makes the panel flicker shut in that gap. F4 pins it (see keydown).
let railHideTimer = null;
function showRail(on) {
  clearTimeout(railHideTimer);
  if (on) document.body.classList.add("rail-open");
  else railHideTimer = setTimeout(() => document.body.classList.remove("rail-open"), 220);
}
if ($("present-rail")) $("present-rail").addEventListener("pointerenter", () => showRail(true));
if ($("sidebar")) {
  $("sidebar").addEventListener("pointerenter", () => showRail(true));
  $("sidebar").addEventListener("pointerleave", () => showRail(false));
}

$("btn-ocr").onclick = openExtractPanel;
$("btn-searchable").onclick = makeSearchable;
$("btn-translate").onclick = openTranslate;
$("btn-compress").onclick = openCompress;
$("btn-diff").onclick = () => window.Compare && window.Compare.open();

// ---- find-in-document controls ----
let findTimer;
$("find-input").addEventListener("input", (e) => {
  clearTimeout(findTimer);
  const v = e.target.value;
  findTimer = setTimeout(() => runSearch(v), 180);
});
$("find-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    gotoMatch(search.current + (e.shiftKey ? -1 : 1));
  } else if (e.key === "Escape") {
    e.preventDefault();
    closeFind();
  }
});
$("find-next").onclick = () => gotoMatch(search.current + 1);
$("find-prev").onclick = () => gotoMatch(search.current - 1);
$("cmp-cancel").onclick = () => ($("cmp-modal").hidden = true);
$("cmp-ok").onclick = runCompress;
// The preset moves the estimate by up to 20× (lossless skips rewrite_images, which is
// 98.9% of the work), so the readout has to follow it, not just the file size.
$("cmp-preset").onchange = updateCompressEta;
$("tr-cancel").onclick = () => ($("tr-modal").hidden = true);
$("tr-ok").onclick = runTranslate;
$("btn-to-office").onclick = openOffice;
$("office-cancel").onclick = () => ($("office-modal").hidden = true);
$("office-ok").onclick = runOffice;

// Toolbar dropdowns (Trang ▾ / Công cụ ▾) — triggers toggle their menu; each item
// runs its tool and the menu closes. Outside-click / Escape close any open menu.
wireDropdown("btn-pages");
wireDropdown("btn-tools");
wireDropdown("btn-export");
const ddRun = (fn) => () => {
  closeAllMenus();
  fn();
};
$("mi-encrypt").onclick = ddRun(openEncrypt);
$("mi-split").onclick = ddRun(openSplit);
$("mi-delete-range").onclick = ddRun(openDeleteRange);
$("mi-page-numbers").onclick = ddRun(openPageNumbers);
$("pgnum-cancel").onclick = () => ($("pgnum-modal").hidden = true);
$("pgnum-ok").onclick = runPageNumbers;
$("mi-extract-images").onclick = ddRun(extractImages);
$("mi-pdf-to-images").onclick = ddRun(openPdfToImages);
$("mi-images-to-pdf").onclick = ddRun(openImagesToPdf);
// Page-management items keep their existing onclick (wired below); close the menu
// after any item click so a chosen action doesn't leave the menu hanging open.
document.querySelectorAll(".dropdown-menu").forEach((menu) => {
  menu.addEventListener("click", (e) => {
    if (e.target.closest(".dd-item")) closeAllMenus();
  });
});
document.addEventListener("click", (e) => {
  if (!e.target.closest(".dropdown")) closeAllMenus();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeAllMenus();
});
// Convert modals.
$("print-ok").onclick = runPrint;
$("print-cancel").onclick = closePrintModal;
// Live "will print N pages: …" preview + the gate on "In" (BI-27 — the preview is
// what makes parseSpec's skip-junk / clamp behaviour safe).
if ($("print-pages")) $("print-pages").oninput = syncPrintPages;
$("enc-cancel").onclick = () => ($("enc-modal").hidden = true);
$("enc-ok").onclick = runEncrypt;
$("enc-pw-toggle").onclick = () => {
  const i = $("enc-pw");
  i.type = i.type === "password" ? "text" : "password";
};
$("split-cancel").onclick = () => ($("split-modal").hidden = true);
$("split-ok").onclick = runSplit;
$("delrange-cancel").onclick = () => ($("delrange-modal").hidden = true);
$("delrange-ok").onclick = runDeleteRange;
for (const id of ["delrange-from", "delrange-to", "delrange-except"]) {
  $(id).addEventListener("input", syncDeleteRange);
  $(id).addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !$("delrange-ok").disabled) runDeleteRange();
  });
}
$("split-mode").onchange = () => {
  const isRanges = $("split-mode").value === "ranges";
  $("split-size-wrap").hidden = isRanges;
  $("split-ranges-wrap").hidden = !isRanges;
};
$("p2i-cancel").onclick = () => ($("p2i-modal").hidden = true);
$("p2i-ok").onclick = runPdfToImages;
$("i2p-cancel").onclick = () => ($("i2p-modal").hidden = true);
$("i2p-pick").onclick = pickI2pImages;
$("i2p-ok").onclick = runImagesToPdf;
// Combine-PDFs modal.
$("empty-combine").onclick = openCombine;
$("combine-add").onclick = addCombinePdfs;
$("combine-cancel").onclick = () => ($("combine-modal").hidden = true);
$("combine-ok").onclick = runCombine;
wireCombineList();

$("btn-settings").onclick = openSettings;
// The API badge is a shortcut into the same dialog — openSettings() focuses the
// key field once the engine is up, so "chưa có key → bấm → gõ key" is one hop.
$("api-badge").onclick = openSettings;
$("set-cancel").onclick = () => ($("set-modal").hidden = true);
$("set-ok").onclick = saveSettings;
$("set-key-toggle").onclick = () => {
  const i = $("set-gemini-key");
  i.type = i.type === "password" ? "text" : "password";
};
$("pw-toggle").onclick = () => {
  const i = $("pw-input");
  i.type = i.type === "password" ? "text" : "password";
};
// Theme (light/dark) — persisted in localStorage, applied early in <head> too.
function applyTheme(t) {
  const theme = t === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem("nabu-theme", theme);
  } catch (_) {}
}
$("set-theme").onchange = (e) => applyTheme(e.target.value);
// UI language toggle — swaps chrome labels + native menu immediately.
if ($("set-lang")) {
  $("set-lang").onchange = (e) => {
    if (window.I18N) window.I18N.setLang(e.target.value);
  };
}
// Path-bar visibility. Applies immediately so the checkbox shows its own effect
// with the dialog still open.
if ($("set-breadcrumb")) {
  $("set-breadcrumb").onchange = (e) => setBreadcrumbEnabled(e.target.checked);
}
// Default annotation colour. Owned by editor.js on both sides (read + write), so there
// is exactly one storage key and one hex validator in the app.
//
// `onchange`, not `oninput` like the edit bar's own picker: that one recolours the
// selected object on every step so it has to be live, whereas this one only changes what
// the NEXT object will be — there is nothing on screen to preview, and `oninput` would
// mean a localStorage write per mouse-move in the OS colour dialog. The input settles on
// whatever the setter actually stored, so a rejected value can't leave it showing
// something untrue.
if ($("set-annot-color")) {
  $("set-annot-color").onchange = (e) => {
    if (!window.Editor || !window.Editor.setDefaultColor) return;
    e.target.value = window.Editor.setDefaultColor(e.target.value);
  };
}
// Default pen width — same single-owner arrangement as the colour above. `onchange`
// (commit on Enter / blur / spinner step), and the input settles on what was stored, so
// typing 0 or 30 snaps back instead of showing a width nothing will draw with.
if ($("set-pen-width")) {
  $("set-pen-width").onchange = (e) => {
    if (!window.Editor || !window.Editor.setDefaultPenWidth) return;
    e.target.value = String(window.Editor.setDefaultPenWidth(e.target.value));
  };
}
// "Mở file mới trong" — persisted by main, which is also the side that acts on
// it: this renderer only asks to open a path, main decides tab vs window (see
// tabs:open-paths / openPathInApp). Settle the select on what main stored, so a
// rejected value doesn't leave the dialog showing something untrue.
if ($("set-open-in")) {
  $("set-open-in").onchange = (e) => {
    if (!window.desktop.prefs) return;
    const sel = e.target;
    window.desktop.prefs
      .setOpenIn(sel.value)
      .then((v) => (sel.value = v === "window" ? "window" : "tab"))
      .catch(() => {});
  };
}
// Reopen-last-session toggle. Persisted by main, which is the only side that can
// act on it (it reads the flag at launch, before any renderer exists).
if ($("set-restore-session")) {
  $("set-restore-session").onchange = (e) => {
    if (window.desktop.session) window.desktop.session.setRestore(e.target.checked).catch(() => {});
  };
}
$("set-gemini-key").addEventListener("keydown", (e) => {
  if (e.key === "Enter") saveSettings();
});
$("lic-activate").onclick = async () => {
  const key = $("lic-key").value.trim();
  if (!key) {
    toast("Dán license key trước khi kích hoạt.", "bad");
    return;
  }
  try {
    const res = await window.desktop.license.activate(key);
    if (res.ok) {
      toast("Kích hoạt bản quyền thành công.", "good");
      $("lic-key").value = "";
    } else {
      toast("Kích hoạt thất bại: " + licReason(res.reason), "bad");
    }
    renderLicense(res);
  } catch (err) {
    toast("Lỗi kích hoạt: " + err.message, "bad");
  }
};
$("lic-key").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("lic-activate").click();
});
const licHwidCopy = $("lic-hwid-copy");
if (licHwidCopy) {
  licHwidCopy.onclick = async () => {
    const id = $("lic-hwid").textContent.trim();
    if (!id || id === "…") return;
    try {
      await navigator.clipboard.writeText(id);
      toast("Đã sao chép mã máy.", "good");
    } catch {
      toast("Không sao chép được — chép tay giúp nhé.", "bad");
    }
  };
}
$("lic-remove").onclick = async () => {
  try {
    renderLicense(await window.desktop.license.deactivate());
    toast("Đã gỡ bản quyền khỏi máy này.");
  } catch (err) {
    toast("Lỗi gỡ bản quyền: " + err.message, "bad");
  }
};
$("set-check-update").onclick = async () => {
  if (!window.desktop.checkUpdate) return;
  manualUpdateCheck = true;
  $("set-check-update").disabled = true;
  $("set-update-status").textContent = "Đang kiểm tra…";
  try {
    setUpdateStatusText(await window.desktop.checkUpdate());
  } catch (err) {
    setUpdateStatusText({ state: "error", error: err.message });
  }
};
$("ext-close").onclick = () => ($("ext-panel").hidden = true);
$("ext-run").onclick = runExtract;
$("ext-template").addEventListener("change", syncCustomPanel);
$("ext-custom-add").onclick = () => {
  addCustomFieldRow().focus();
  saveCustomFields();
};
$("ext-export").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-fmt]");
  if (b) runExport(b.dataset.fmt);
});

$("btn-select-all").onclick = () => {
  if (state.selected.size === state.numPages) {
    state.selected.clear();
    if (state.numPages) state.selected.add(0);
  } else {
    state.selected.clear();
    for (let i = 0; i < state.numPages; i++) state.selected.add(i);
  }
  refreshSelectionUI();
  updateToolbar();
};

// Whether the user is typing in a field or mid-edit (so we don't hijack keys).
function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable) return true;
  if (document.body.classList.contains("text-editing")) return true;
  return false;
}

// True when any dialog is up. Keyboard shortcuts must yield to it: isTyping() alone is
// not enough, because focus can sit on a modal's BUTTON or on a scrollable pane inside
// it, and then a bare Delete / ArrowDown leaks through to the document behind.
function modalOpen() {
  return !!document.querySelector(".modal:not([hidden])");
}

// ---- dismissing a dialog: Esc · backdrop click · corner ✕ ------------------
//
// Every dialog in index.html carries exactly one dismiss button marked
// data-modal-close (the "Hủy"/"Đóng" one) and one .modal-x in its corner. All three
// gestures CLICK THAT BUTTON — they never set `modal.hidden` themselves. That is the
// whole point: several dialogs are promise-shaped or hold state in their cancel path
// (promptPassword resolves null, askInsertPos resolves null and nulls its handlers,
// closePrintModal, sign.js closeDialog), and hiding the element behind their backs
// would leave those awaits hanging forever with no visible dialog to finish them.
//
// #help-modal opts out with data-modal-manual — help.js owns its own Esc (first press
// clears the search filter, second closes) and backdrop click.

// The dialog on top. Every .modal shares z-index 120, so paint order IS document
// order and the last open one is the one the user sees on top.
function topOpenModal() {
  const open = document.querySelectorAll(".modal:not([hidden]):not([data-modal-manual])");
  return open.length ? open[open.length - 1] : null;
}

function dismissModal(modal) {
  if (!modal) return false;
  const btn = modal.querySelector("[data-modal-close]");
  if (btn) btn.click();
  else modal.hidden = true; // shouldn't happen; better than trapping the user
  return true;
}

// Esc. Registered HERE, above the app-wide shortcut handler below, and using
// stopImmediatePropagation: both listeners sit on `window`, and stopPropagation alone
// does not stop siblings on the same node. Without it, Esc pressed on a dialog opened
// during full-screen reading would close the dialog AND drop out of full screen,
// because that handler's `!modalOpen()` guard is already true by then.
// `defaultPrevented` yields to anything nearer that already claimed the key
// (uiConfirm's capture-phase handler, capture.js's copy-image mode).
window.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented) return;
  const m = topOpenModal();
  if (!m) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  dismissModal(m);
});

// Backdrop click. `e.target === backdrop` only when the press landed on the dimmed
// area itself, never on the card — the same test help.js uses. mousedown (not click)
// so a text selection dragged from inside the card and released on the backdrop
// doesn't read as "dismiss".
document.addEventListener("mousedown", (e) => {
  const el = e.target;
  if (!el || !el.classList || !el.classList.contains("modal")) return;
  if (el.hasAttribute("data-modal-manual") || el.hidden) return;
  dismissModal(el);
});

// Corner ✕, delegated so no dialog needs its own wiring.
document.addEventListener("click", (e) => {
  const x = e.target.closest && e.target.closest(".modal-x");
  if (x) dismissModal(x.closest(".modal"));
});

window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey) {
    const k = e.key.toLowerCase();
    // Open / Save / Save As are registered as native menu accelerators (main.js),
    // so they're intentionally NOT handled here (would fire twice).
    // While the overlay editor is open, Ctrl+Z/Y must act on the *annotations*,
    // never on the document bytes (undoing pages under a live overlay would
    // desync every pending edit).
    const overlayEd = window.Editor && window.Editor.active;
    if (k === "z" && !e.shiftKey && !isTyping()) {
      e.preventDefault();
      overlayEd ? window.Editor.undo() : undo();
    } else if (((k === "z" && e.shiftKey) || k === "y") && !isTyping()) {
      e.preventDefault();
      overlayEd ? window.Editor.redo() : redo();
    } else if (e.key === "=" || e.key === "+") {
      e.preventDefault();
      zoomStep(1);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      zoomStep(-1);
    } else if (e.key === "0") {
      e.preventDefault();
      zoomReset();
    } else if (k === "f") {
      e.preventDefault();
      openFind();
    } else if (k === "p") {
      // Ctrl+P: print. Registered as a menu accelerator with
      // registerAccelerator:false, so the renderer owns it (avoids double-fire
      // and lets us skip Chromium's own print path).
      e.preventDefault();
      printDoc();
    }
    return;
  }
  // F4 toggles the thumbnail sidebar (Foxit-style), unless typing. In full screen
  // the sidebar is a hover-out overlay instead of a column, so the same key pins
  // it open there — same intent ("show me the page list"), same key.
  if (e.key === "F4" && !isTyping()) {
    e.preventDefault();
    toggleSidebarFromKey();
    return;
  }
  // F11 = full-screen reading mode (also on the View menu). Handled here rather
  // than as a menu accelerator so it can't fire twice.
  if (e.key === "F11" && !isTyping()) {
    e.preventDefault();
    togglePresentation();
    return;
  }
  // Esc leaves full screen — but only when nothing nearer owns the key: the
  // compare/overlay views, modals and the editors all close on Esc first, and
  // they stop propagation or are checked here. Copy-image mode is checked
  // explicitly: its listener is on the CAPTURE phase and only preventDefaults,
  // so without this one Esc would exit both modes at once.
  if (
    e.key === "Escape" &&
    present.on &&
    !isTyping() &&
    !(window.Capture && window.Capture.active) &&
    $("overlay").hidden &&
    !modalOpen() &&
    ($("compare-view") ? $("compare-view").hidden : true) &&
    ($("overlay-view") ? $("overlay-view").hidden : true)
  ) {
    e.preventDefault();
    togglePresentation(false);
    return;
  }
  // ↑/↓ and PageUp/PageDown jump to the previous/next page (instead of the
  // browser's tiny scroll), but only in the plain page view — never while typing,
  // in an editor overlay, or with a modal open (those own these keys themselves).
  const cmpView = $("compare-view");
  const ovView = $("overlay-view");
  const isPrev = e.key === "ArrowUp" || e.key === "PageUp";
  const isNext = e.key === "ArrowDown" || e.key === "PageDown";
  if (
    (isPrev || isNext) &&
    state.numPages &&
    !isTyping() &&
    // A modal owns these keys. isTyping() only covers its INPUTs — with focus on a modal
    // BUTTON or a scrollable pane it is false, and this branch then preventDefaults the
    // dialog's own scroll and jumps the document underneath instead. Trợ giúp → Hướng dẫn
    // sử dụng is a whole page of scrollable text, so ↓/PageDown there has to scroll it.
    !modalOpen() &&
    $("overlay").hidden &&
    (!cmpView || cmpView.hidden) &&
    (!ovView || ovView.hidden) &&
    $("viewer").offsetParent !== null &&
    // `Editor.active` is a boolean GETTER (editor.js), NOT a method. It used to be
    // called — `window.Editor.active()` — which threw a TypeError on every one of
    // these keypresses while annotating and aborted the rest of this handler. Use
    // the same property form as updateToolbar(). Text-edit mode needs no check of
    // its own here: isTyping() already covers it via the body.text-editing class.
    !(window.Editor && window.Editor.active)
  ) {
    e.preventDefault();
    const cur = currentPageIndex();
    const next = isNext ? Math.min(state.numPages - 1, cur + 1) : Math.max(0, cur - 1);
    if (next !== cur) scrollToPage(next);
    return;
  }
  // Delete removes the selected pages — but never while typing, in an editor (the
  // overlay/text editors own Delete for their own selection), or under a modal. That
  // last guard is not cosmetic: with a dialog open and focus on one of ITS buttons
  // (isTyping() false), a stray Delete used to silently drop the ticked pages behind it.
  if (
    e.key === "Delete" &&
    !isTyping() &&
    !modalOpen() &&
    !(window.Editor && window.Editor.active) && // property, not a method — see above
    state.selected &&
    state.selected.size
  ) {
    e.preventDefault();
    deleteSelected();
  }
});

// ---- native menu guard ----
//
// The native menu has no enabled/disabled state: its items fire whatever the toolbar
// shows. The toolbar's rules (updateToolbar) are that page-structure commands need a
// document and are FROZEN while annotating / text-editing — page indices must not move
// under a live overlay — and the Delete key yields to an open dialog. Each function
// used to carry its own copy of those checks, and only replaceSelectedFromFile had the
// edit freeze, so the menu could rotate / delete / merge / insert pages under a live
// annotation session. One gate here covers every menu command (BI-105; REVIEW-2026-10-12 M1/M2).
//
// Pure (no DOM): the caller passes the state, so test/menu-guard.test.js can lift it
// out and run it. Returns null to allow, or the toast text explaining the refusal.
// Commands not listed (open/save/undo/zoom/guide/…) are never blocked here — Save and
// zoom deliberately stay available while editing, as on the toolbar.
function menuBlockReason(cmd, ctx) {
  // Change or read out the page structure — toolbar: "Trang ▾" + the quick page buttons.
  const PAGE = new Set([
    "rotateL", "rotateR", "delete", "merge", "insert", "replace", "extract",
    "blank", "splitFiles", "deleteRange", "nup", "pageNumbers", "selectAllPages",
  ]);
  // Enter a mode or open a tool over the document. Not while editing: the toolbar hides
  // them then, and "Chú thích" is a TOGGLE whose second click is "Xong" — a menu item
  // labelled "Chú thích" must never end (and bake) the session it is part of. Whether
  // a document / the engine is needed is the toolbar button's own rule (clickToolbarFor).
  const TOOL = new Set([
    "find", "findReplace", "batchVariants", "annotate", "editText",
    "extractAI", "searchable", "translate", "compress", "compare", "takeoff", "copyImage", "sign", "office",
  ]);
  // Open a dialog or run a job over the document. Their functions already check for a
  // document themselves (convertReady / printDoc); here they only yield to a dialog
  // that is already up, or to a job still running.
  const JOB = new Set(["print", "encrypt", "extractImages", "pdfToImages", "imagesToPdf", "combine"]);
  if (!PAGE.has(cmd) && !TOOL.has(cmd) && !JOB.has(cmd)) return null;
  if (ctx.busy) return "Đang xử lý — chờ xong rồi thử lại.";
  if (ctx.marking) return "Bấm Xong để ghi phần vừa đánh dấu trước đã."; // BI-152
  if (ctx.modal) return "Đóng hộp thoại đang mở trước đã.";
  if (PAGE.has(cmd)) {
    if (!ctx.has) return "Mở PDF trước.";
    if (ctx.editing) return "Bấm Xong ở chế độ chỉnh sửa trước khi thao tác trang.";
  }
  if (TOOL.has(cmd) && ctx.editing) return "Bấm Xong ở chế độ chỉnh sửa trước đã.";
  return null;
}

// F4 and Hiển thị → Cột trang. Moved verbatim out of the keydown ladder so the menu
// item cannot drift from the key.
function toggleSidebarFromKey() {
  if (present.on) {
    // Pinning must also un-collapse: a sidebar the user had put away before
    // going full screen is `display:none`, so pinning it alone would be a key
    // that visibly does nothing — and the hover rail can't rescue it either.
    const pin = !document.body.classList.contains("rail-pinned");
    if (pin) toggleSidebar(false);
    document.body.classList.toggle("rail-pinned", pin);
  } else {
    toggleSidebar();
  }
}

// Why a toolbar button is disabled, for a menu item that stands in for it. Pure, like
// menuBlockReason. Same order of causes as updateToolbar() applies them.
function menuDisabledReason(ctx) {
  if (!ctx.has) return "Mở PDF trước.";
  if (ctx.editing) return "Bấm Xong ở chế độ chỉnh sửa trước đã.";
  if (!ctx.ready) return "Engine chưa sẵn sàng.";
  return "Lệnh này chưa dùng được lúc này.";
}

// A menu item that IS a toolbar button: click that button, so the menu inherits its
// whole rule set instead of a second copy of it — the handler (often inside a module:
// editor.js, sign.js, capture.js, find-replace.js), its enable state (updateToolbar)
// and its licence gate. The licence half needs care: the capture guard
// (installLicenseGuard) only knows the CLICKED id, and items of "Xuất ▾"
// are gated through their dropdown's button, not their own — several of their handlers
// (openOffice…) have no gate of their own. So an item whose
// dropdown trigger is gated is gated here too: the menu walks the same gate the toolbar
// path walks, no wider and no narrower (BI-9 / BI-26 / BI-105).
function clickToolbarFor(id) {
  const btn = $(id);
  if (!btn) return;
  const dd = btn.closest(".dropdown");
  const trigger = dd ? dd.querySelector(":scope > button") : null;
  const viaTrigger = trigger && trigger !== btn ? trigger : null;
  const gated = GATED_BTNS.includes(id) || (viaTrigger && GATED_BTNS.includes(viaTrigger.id));
  if (gated && gateProFeature()) return;
  if (btn.disabled || (viaTrigger && viaTrigger.disabled)) {
    const why = menuDisabledReason(menuGuardContext());
    toast(window.t ? window.t(why) : why, "bad");
    return;
  }
  btn.click();
}

// The live state menuBlockReason judges — read the same way updateToolbar() reads it.
function menuGuardContext() {
  return {
    has: !!state.bytes && state.numPages > 0,
    editing: !!((window.Editor && window.Editor.active) || (window.TextEdit && window.TextEdit.active)),
    modal: modalOpen(),
    // The busy overlay (showOverlay) covers the toolbar, so a click cannot start a
    // second job under it — but a menu item can.
    busy: !$("overlay").hidden,
    ready: sidecar.state === "ready",
    marking: !!(window.Takeoff && window.Takeoff.pending),
  };
}

// Native menu (File/Edit/Page/View) → same actions as the toolbar buttons.
window.desktop.onMenuCommand((cmd) => {
  const actions = {
    open: openDialog,
    save: saveDoc,
    saveAs: saveAsDoc,
    print: printDoc,
    // Same routing as Ctrl+Z/Y: annotation-level undo while the editor is open.
    undo: () => (window.Takeoff && window.Takeoff.stepping ? window.Takeoff.undoPoint() : window.Editor && window.Editor.active ? window.Editor.undo() : undo()),
    redo: () => (window.Takeoff && window.Takeoff.pending ? undefined : window.Editor && window.Editor.active ? window.Editor.redo() : redo()),
    rotateL: () => rotateSelected(-90),
    rotateR: () => rotateSelected(90),
    delete: deleteSelected,
    merge: mergeFiles,
    insert: insertFile,
    replace: replaceSelectedFromFile,
    extract: extractSelected,
    zoomIn: () => zoomStep(1),
    zoomOut: () => zoomStep(-1),
    zoomReset,
    presentation: () => togglePresentation(),
    // Trợ giúp → Hướng dẫn sử dụng (F1). Resolved at call time, so help.js loading
    // after this file is fine — and a missing module degrades to a no-op rather than
    // throwing inside the menu handler.
    guide: () => window.Help && window.Help.open(),
    settings: openSettings,
    encrypt: openEncrypt,
    extractImages: extractImages,
    pdfToImages: openPdfToImages,
    imagesToPdf: openImagesToPdf,
    // ---- items that stand in for a toolbar button (clickToolbarFor) ----
    combine: () => clickToolbarFor("btn-combine"),
    blank: () => clickToolbarFor("btn-blank"),
    splitFiles: () => clickToolbarFor("mi-split"),
    deleteRange: () => clickToolbarFor("mi-delete-range"),
    nup: () => clickToolbarFor("btn-nup"),
    pageNumbers: () => clickToolbarFor("mi-page-numbers"),
    // The toolbar button toggles (all ↔ first page); the menu item says "select all".
    selectAllPages: () => state.selected.size !== state.numPages && clickToolbarFor("btn-select-all"),
    // The find box is an <input>, not a button: its rule is "a document is loaded".
    find: () => (state.pdf ? openFind() : toast(window.t ? window.t("Mở PDF trước.") : "Mở PDF trước.", "bad")),
    findReplace: () => clickToolbarFor("btn-find-replace"),
    // Its only toolbar door is inside the F&R panel; canRun() gates licence/doc/engine.
    batchVariants: () => window.BatchVariants && window.BatchVariants.open(),
    annotate: () => clickToolbarFor("btn-edit"),
    editText: () => clickToolbarFor("btn-text-edit"),
    extractAI: () => clickToolbarFor("btn-ocr"),
    searchable: () => clickToolbarFor("btn-searchable"),
    translate: () => clickToolbarFor("btn-translate"),
    compress: () => clickToolbarFor("btn-compress"),
    compare: () => clickToolbarFor("btn-diff"),
    takeoff: () => clickToolbarFor("btn-takeoff"),
    copyImage: () => clickToolbarFor("btn-copy-img"),
    sign: () => clickToolbarFor("btn-sign"),
    office: () => clickToolbarFor("btn-to-office"),
    fitWidth: () => clickToolbarFor("btn-fit-width"),
    fitHeight: () => clickToolbarFor("btn-fit-height"),
    fitPage: () => clickToolbarFor("btn-fit-page"),
    sidebar: toggleSidebarFromKey,
    comments: () => clickToolbarFor("btn-comments"),
    updates: async () => {
      await openSettings();
      if (!$("set-check-update").disabled) $("set-check-update").click();
    },
    about: async () => {
      await openSettings();
      // Licence block first when it is shown (enforcing builds), else "Giới thiệu".
      const target = $("lic-section") && !$("lic-section").hidden ? $("lic-section") : document.querySelector("#set-modal .about");
      if (target) target.scrollIntoView({ block: "start" });
    },
  };
  const fn = actions[cmd];
  if (!fn) return;
  const why = menuBlockReason(cmd, menuGuardContext());
  if (why) {
    toast(window.t ? window.t(why) : why, "bad"); // the menu is bilingual, so is its refusal
    return;
  }
  fn();
});

// drag-drop a PDF file onto the window to open it
const clearDropCue = () => $("viewer").classList.remove("dropping");
window.addEventListener("dragover", (e) => {
  if (!e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return;
  e.preventDefault();
  $("viewer").classList.add("dropping");
});
// Clear the cue whenever the drag truly leaves the window (relatedTarget null in
// Chromium) or the drag ends/cancels anywhere. The old check only matched
// document.documentElement, so leaving via a child element or cancelling left
// the dashed outline stuck forever.
window.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) clearDropCue();
});
window.addEventListener("dragend", clearDropCue);
window.addEventListener("drop", async (e) => {
  // Always clear the cue first — even for internal/non-file drops, or drops a
  // child handler stopped propagating, so the outline never gets stranded.
  clearDropCue();
  if (!e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return;
  e.preventDefault();
  // ALL the PDFs, in the order the OS handed them over — not just the first one. A
  // multi-file drop used to silently keep `.find()`'s first match and discard the rest,
  // which looked like "the drop didn't work" for every file but one.
  const pdfs = [...e.dataTransfer.files].filter((x) => x.name.toLowerCase().endsWith(".pdf"));
  if (!pdfs.length) return;

  if (pdfs.length === 1) {
    await openDroppedPdfs(pdfs);
    return;
  }
  // Several files: ask, because the two things the user could mean are very different
  // and neither is guessable. Enter/OK is the ordinary reading of a drop onto a viewer
  // ("open these"); merging is the deliberate choice, so it costs its own click — the
  // same convention uiConfirm's third button is used for elsewhere. Esc does nothing,
  // which is why this is not two buttons: with a plain yes/no, Esc would have to mean
  // one of the two actions and would fire it by accident.
  const choice = await uiConfirm(
    `Đã kéo vào ${pdfs.length} file PDF. Mở từng file thành từng tab, hay gộp cả ${pdfs.length} file thành một file?`,
    {
      title: "Kéo nhiều file PDF",
      okText: "Mở từng file",
      thirdText: "Gộp thành một file",
      cancelText: "Hủy",
    }
  );
  if (choice === true) await openDroppedPdfs(pdfs);
  else if (choice === "third") await combineDroppedPdfs(pdfs);
});

// The real path of a dropped File, or null. `webUtils.getPathForFile` (preload) is the
// supported route from Electron 32 on; `file.path` is the older augmentation kept as a
// fallback so this works whichever one the running Electron still provides.
// A non-empty STRING or null — never merely "truthy". Whatever comes back here is about
// to be handed to main as a file path, and `typeof` is the only thing standing between a
// wrong-shaped value and an openPaths call full of junk.
function droppedPath(f) {
  const str = (v) => (typeof v === "string" && v ? v : null);
  let p = null;
  try {
    if (window.desktop.pathForFile) p = str(window.desktop.pathForFile(f));
  } catch (_) {
    p = null;
  }
  return p || str(f && f.path);
}

// Open dropped PDFs as documents. Routed through main whenever the paths are known, so
// tab-vs-window follows "Mở file mới trong" and an already-open document is never
// displaced (BI-8, BI-35). `fillCurrent` lets an EMPTY tab take the first file instead
// of being left blank beside a new one.
async function openDroppedPdfs(pdfs) {
  const paths = pdfs.map(droppedPath);
  if (paths.every(Boolean)) {
    await window.desktop.openPaths(paths, !state.bytes);
    return;
  }
  // No usable paths (a File not backed by disk, or the API withdrawn): we can only load
  // bytes into THIS tab, so honour the first file and say what happened rather than
  // dropping the rest without a word.
  const first = pdfs[0];
  const buf = await first.arrayBuffer();
  await loadBytes(new Uint8Array(buf), first.name, null);
  if (pdfs.length > 1) {
    toast(`Chỉ mở được "${first.name}" — không lấy được đường dẫn của các file còn lại.`, "bad");
  }
}

// Merge dropped PDFs: fill the combine dialog in DROP ORDER.
//
// This route keeps the order the OS handed the files over in, which the Explorer
// right-click route cannot (there, each file arrives in its own process with no index —
// see src/shell-combine.js). The dialog still lets the order be changed; it is pre-filled
// with a more useful guess here, not merged without asking.
async function combineDroppedPdfs(pdfs) {
  showOverlay("Đang đọc file…");
  let files;
  try {
    files = await Promise.all(
      pdfs.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }))
    );
  } catch (err) {
    hideOverlay();
    toast("Không đọc được file đã kéo vào: " + err.message, "bad");
    return;
  }
  hideOverlay(); // openCombinePrefilled puts its own overlay up while it counts pages
  await openCombinePrefilled(files, 0);
}

// "Open with Nabu PDF" / double-click a .pdf / drag onto the app icon: the main
// process opens a window and pushes the file here once the renderer is ready.
if (window.desktop.onOpenFile) {
  window.desktop.onOpenFile((file) => {
    if (!file || !file.data) return;
    setOpenStatus(null);
    // A slow file arriving after the user has put another document in this tab must not
    // displace it (BI-8, BI-150): offer it instead.
    if (file.waited && state.bytes) {
      toast(t("Đã đọc xong file") + " " + file.name, "", {
        label: t("Mở trong tab mới"),
        onClick: () => window.desktop.openPaths([file.path], false),
      });
      return;
    }
    loadBytes(toU8(file.data), file.name, file.path || null);
  });
}

// What the empty tab says while main waits for a slow disk or a locked file, and when it
// gives up (BI-150). `status` is main's { path, name, state, reason } or null to clear.
let openStatusPath = null;
function setOpenStatus(status) {
  const box = $("open-status");
  openStatusPath = status ? status.path : null;
  box.hidden = !status;
  $("empty-state").classList.toggle("has-open-status", !!status);
  if (!status) return;
  $("open-status-name").textContent = status.name;
  const show = new Set([status.state, status.reason]);
  for (const el of box.querySelectorAll("[data-open]")) el.hidden = !show.has(el.dataset.open);
}
$("open-retry").onclick = () => {
  if (openStatusPath) window.desktop.openPaths([openStatusPath], !state.bytes);
};
if (window.desktop.onOpenStatus) {
  window.desktop.onOpenStatus((status) => {
    if (!state.bytes) setOpenStatus(status);
    else if (status.state === "failed") toast(t("Chưa mở được file") + ": " + status.name, "bad");
  });
}

// Explorer right-click on several PDFs → "Gộp bằng Nabu PDF". Main gives the batch a
// tab of its own and pushes it here; this tab holds no document, so the pre-filled
// dialog can never displace something the user was reading.
if (window.desktop.onCombinePrefill) {
  window.desktop.onCombinePrefill((payload) => {
    openCombinePrefilled((payload && payload.files) || [], payload && payload.dropped);
  });
}

// Window close with unsaved changes: main intercepts the close, we decide here.
// A clean doc closes immediately; a dirty one prompts Save / Don't save / Cancel.
//
// `await` việc xoá khe phục hồi TRƯỚC khi báo main cho đóng (BI-142). Trước đây lệnh xoá được gửi rồi `forceCloseWindow()` gọi
// ngay: cửa sổ cuối đóng ⇒ app thoát trước khi `fs.promises.rm` ở main kịp chạy, nên khe phục hồi CÒN trên đĩa (đo 18/18 lần,
// cả "Không lưu" lẫn "Lưu") và lần mở sau app đề nghị "khôi phục" một tài liệu đã bỏ/đã lưu. Xoá lỗi vẫn không được chặn việc
// đóng (best-effort như mọi chỗ khác của khôi phục): thà để lại một khe còn hơn kẹt người dùng không đóng được cửa sổ.
async function finishClose() {
  if (state.docId && window.desktop.recovery) {
    try {
      await window.desktop.recovery.clear(state.docId);
    } catch (_) {
      /* best-effort — xem chú thích ở trên */
    }
  }
  if (window.desktop.forceCloseWindow) window.desktop.forceCloseWindow();
}
if (window.desktop.onCloseRequest) {
  let deciding = false;
  // In tabbed mode main awaits this tab's close decision; tell it we cancelled so
  // a whole-window close aborts cleanly instead of hanging.
  const cancelClose = () => {
    if (window.desktop.cancelClose) window.desktop.cancelClose();
  };
  window.desktop.onCloseRequest(async () => {
    if (deciding) return;
    if (!docHasUnsavedChanges()) {
      await finishClose();
      return;
    }
    deciding = true;
    let choice;
    try {
      choice = await window.desktop.confirmClose();
    } finally {
      deciding = false;
    }
    if (choice === 2 || choice == null) {
      cancelClose(); // Huỷ — keep the tab open
      return;
    }
    if (choice === 0) {
      // Lưu: saveDoc bakes pending edits + writes (may prompt Save As). If it's
      // still dirty afterwards (user cancelled Save As), abort the close.
      await saveDoc();
      if (docHasUnsavedChanges()) {
        cancelClose();
        return;
      }
    }
    await finishClose(); // saved (0) or discarded (1)
  });
}

// After giving "Open with" a moment to deliver a file, offer to restore anything a
// previous session left behind. No-op if a document is already loaded here.
setTimeout(checkRecovery, 1200);

// sidecar status: get current + subscribe to updates
window.desktop.onSidecarStatus(applySidecar);
window.desktop.getSidecarStatus().then(applySidecar);
updateToolbar();

// license: install the pro-feature gate, then load current status
installLicenseGuard();
loadLicense();

// About: open the license text in the default browser. (Source repo is no longer
// linked in-app; corresponding source is offered on request per AGPL-3.0 §6b.)
for (const [id, url] of [
  ["about-license-link", "https://www.gnu.org/licenses/agpl-3.0.html"],
]) {
  const a = $(id);
  if (a)
    a.addEventListener("click", (e) => {
      e.preventDefault();
      window.desktop.openExternal(url);
    });
}
// About: open the bundled license notice files in the OS text viewer.
for (const [id, which] of [
  ["about-thirdparty-link", "thirdParty"],
  ["about-agpl-file-link", "agpl"],
]) {
  const a = $(id);
  if (a && window.desktop.openLicenses)
    a.addEventListener("click", (e) => {
      e.preventDefault();
      window.desktop.openLicenses(which);
    });
}

// ---- auto-update status --------------------------------------------------
// Only fires for the installed (NSIS) build; portable/dev stay silent. The
// badge appears only during update activity; "downloaded" pairs with the native
// restart dialog raised by the main process (src/updater.js).
// Set true while a manual "Kiểm tra cập nhật" is in flight so streamed results
// (checking → current/available/error) get echoed into the Settings dialog.
let manualUpdateCheck = false;

// Human-readable line for the Settings update section. Terminal states clear the
// manual-check flag and re-enable the button.
function setUpdateStatusText(s) {
  const el = $("set-update-status");
  const btn = $("set-check-update");
  let text = "";
  let done = true;
  switch (s.state) {
    case "checking":
      text = "Đang kiểm tra…";
      done = false;
      break;
    case "available":
      text = "Đã có bản mới" + (s.version ? " " + s.version : "") + " — đang tải…";
      done = false;
      break;
    case "downloading":
      text = "Đang tải bản mới: " + (s.percent != null ? s.percent : 0) + "%";
      done = false;
      break;
    case "downloaded":
      text = "Đã tải xong — khởi động lại để cài (xem hộp thoại).";
      break;
    case "current":
      text = "Bạn đang dùng bản mới nhất" + (s.version ? " (" + s.version + ")" : "") + ".";
      break;
    case "portable":
      text = "Bản portable không tự cập nhật. Dùng bản cài đặt (.exe) để bật tự cập nhật, hoặc tải bản mới từ trang Releases trên GitHub.";
      break;
    case "dev":
      text = "Bản chạy thử (dev) không hỗ trợ tự cập nhật.";
      break;
    case "error":
      text = "Lỗi kiểm tra cập nhật: " + (s.error || "không rõ") + ".";
      break;
    default: // unsupported and anything else
      text = "Bản này không hỗ trợ tự cập nhật.";
  }
  if (el) el.textContent = text;
  if (done) {
    manualUpdateCheck = false;
    if (btn) btn.disabled = false;
  }
}

function applyUpdate(s) {
  if (manualUpdateCheck) setUpdateStatusText(s);
  const b = $("update-badge");
  if (!b) return;
  const show = (text, cls, title) => {
    b.hidden = false;
    b.className = "badge " + cls;
    b.textContent = text;
    b.title = title || "Trạng thái cập nhật";
  };
  switch (s.state) {
    case "available":
      show("Cập nhật: đang tải…", "update", "Đã có bản " + (s.version || "mới"));
      toast("Đang tải bản cập nhật" + (s.version ? " " + s.version : "") + "…");
      break;
    case "downloading":
      show("Cập nhật: " + (s.percent != null ? s.percent : 0) + "%", "update");
      break;
    case "downloaded":
      show("Đã tải bản mới ✓", "done", "Khởi động lại để cài (xem hộp thoại)");
      break;
    default: // checking / current / error: nothing to show
      b.hidden = true;
  }
}
if (window.desktop.onUpdateStatus) window.desktop.onUpdateStatus(applyUpdate);
