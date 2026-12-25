"use strict";

// BI-151 — ĐẾM CẤU KIỆN trong app Electron THẬT + sidecar THẬT, chuột thật (Input.dispatchMouseEvent).
//
//   K1  đếm theo nhãn: chữ thật, kích thước ghép đúng, số trên màn hình đúng; bấm dòng ⇒ nhảy tới, ô sáng nằm ĐÚNG lên nhãn
//   K2  khoanh vùng loại trừ bằng kéo chuột ⇒ nhãn trong bảng thống kê không còn được đếm
//   K3  bấm ô sáng ⇒ bỏ, bấm lại ⇒ lấy lại; zoom ⇒ ô sáng vẫn nằm đúng chỗ (BI-36)
//   K4  trang có /Rotate 90: ô sáng vẫn đúng lên nhãn
//   K5  đếm theo hình: bấm một cột ⇒ đếm mọi cột cùng cỡ, kể cả cột xoay; bấm chỗ trống ⇒ nói rõ, không ra số
//   K6  xuất Excel/CSV: file thật trên đĩa, số khớp màn hình
//   K7  trang trống nói "không có chữ", không ra "0 nhãn" trơ trọi; đổi tài liệu ⇒ bỏ kết quả; vẽ lại ⇒ còn
//   K8  Lite: chữ dạng nét được báo là không đọc được; Full (đối chứng): đọc bằng OCR
//   K10 danh sách cần xem lại: Enter hai lần không được gán mã của nhãn trước cho nhãn sau
//   K11 gõ số trang sai ⇒ từ chối, giữ nguyên kết quả cũ; mẫu thứ hai ở trang khác không làm mất số của mẫu đầu
//   K9  tiếng Anh: không còn chữ Việt trong bảng
//   K12 bản quyền bật mà chưa kích hoạt: Đếm cấu kiện vẫn dùng được (miễn phí), mọi mục khác của Công cụ ▾ vẫn khoá
//
// Chạy:  cd desktop ; node e2e/takeoff.e2e.js     (hoặc: npm run e2e -- takeoff)

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { PDFDocument, StandardFonts, degrees, rgb } = require("pdf-lib");
const { launch } = require("./lib/app-driver");

const failures = [];
const expect = (cond, msg) => {
  console.log(`  ${cond ? "ok  " : "SAI "} ${msg}`);
  if (!cond) failures.push(msg);
};
const J = (x) => JSON.stringify(x);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Chữ khối vẽ bằng hình tô (mô phỏng phần mềm CAD xuất chữ thành nét). Lưới 4x6.
const BLOCK = {
  T: "M0 0H4V1H2.5V6H1.5V1H0Z", L: "M0 0H1V5H4V6H0Z", "-": "M0 2.6H2.4V3.5H0Z", 4: "M2.6 0H3.4V3.8H4V4.7H3.4V6H2.4V4.7H0V3.8ZM2.4 1.6L1 3.8H2.4Z",
};

async function fixture() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const plan = () => {
    const p = doc.addPage([600, 420]);
    const text = (s, x, y) => p.drawText(s, { x, y, size: 8, font });
    for (const x of [60, 160, 260]) {
      text("C-1 (22x40)", x, 300);
      p.drawRectangle({ x, y: 270, width: 8, height: 15, borderWidth: 0.6, borderColor: rgb(0, 0, 0) });
    }
    text("C-2", 60, 200);
    text("(30x30)", 78, 200);
    p.drawRectangle({ x: 160, y: 200, width: 15, height: 8, borderWidth: 0.6, borderColor: rgb(0, 0, 0) }); // cột xoay
    p.drawRectangle({ x: 220, y: 200, width: 12, height: 12, borderWidth: 0.6, borderColor: rgb(0, 0, 0) }); // hình khác
    text("C-1", 480, 100); // bảng thống kê
    text("C-2", 480, 85);
    return p;
  };
  plan();
  plan().setRotation(degrees(90));
  doc.addPage([600, 420]);
  const o = doc.addPage([600, 420]);
  let x = 100;
  for (const ch of "TL-4") {
    o.drawSvgPath(BLOCK[ch], { x, y: 300, scale: 1.4, color: rgb(0, 0, 0), borderWidth: 0 });
    x += (ch === "-" ? 3.2 : 4.8) * 1.4;
  }
  const r = doc.addPage([600, 420]);
  ["GM-?1", "C-3/4", "P-7/8"].forEach((s, i) => r.drawText(s, { x: 80 + 120 * i, y: 300, size: 8, font }));
  return Buffer.from(await doc.save());
}

const mouse = (page) => {
  const ev = (type, x, y, buttons) => page.cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
  return {
    click: async (x, y) => {
      await ev("mouseMoved", x, y, 0);
      await ev("mousePressed", x, y, 1);
      await ev("mouseReleased", x, y, 0);
      await sleep(80);
    },
    drag: async (x0, y0, x1, y1) => {
      await ev("mouseMoved", x0, y0, 0);
      await ev("mousePressed", x0, y0, 1);
      for (let i = 1; i <= 6; i++) await ev("mouseMoved", x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6, 1);
      await ev("mouseReleased", x1, y1, 0);
      await sleep(80);
    },
  };
};

// Điểm (pt, trang đang hiển thị) → tọa độ cửa sổ, sau khi cuộn trang đó vào giữa.
const at = (page, i, x, y) =>
  page.eval(`(async () => { const m = state.pageMetas[${i}]; const r0 = m.canvas.getBoundingClientRect(); const v = document.getElementById("viewer");
    v.scrollTop += r0.top + ${y} * state.scale - window.innerHeight / 2; await new Promise(r => setTimeout(r, 120));
    const r = m.canvas.getBoundingClientRect(); return [r.left + ${x} * state.scale, r.top + ${y} * state.scale]; })()`);

const rows = (page) =>
  page.eval(`[...document.querySelectorAll("#tk-rows .tk-row")].map(r => [r.querySelector(".tk-name").textContent, r.querySelector(".tk-size").textContent, Number(r.querySelector(".tk-count").textContent)])`);
const panel = (page) =>
  page.eval(`({ status: document.getElementById("tk-status").textContent, warn: [...document.querySelectorAll("#tk-warn li")].map(l => l.textContent), total: document.getElementById("tk-total").textContent, text: document.getElementById("tk-panel").innerText })`);
const setPages = (page, spec) => page.eval(`(document.getElementById("tk-pages").value = ${J(spec)}, true)`);
const idle = (page, timeout = 30000) => page.waitFor(`document.getElementById("tk-stop").hidden`, { timeout, what: "quét xong" });
async function count(page, spec, timeout) {
  await setPages(page, spec);
  await page.click("#tk-scan");
  await sleep(60);
  await idle(page, timeout);
}

// Ô sáng có nằm ĐÚNG lên chữ không, đo bằng mực trên canvas (nguồn độc lập với sidecar): trong ô phải có mực, và nới ô ra 1,5 pt
// mỗi phía không được thêm mực — lệch chỗ hay sai hướng xoay là một trong hai điều này hỏng.
const overlap = (page, i) =>
  page.eval(`(() => { const w = state.pageMetas[${i}].wrap, cv = state.pageMetas[${i}].canvas, R = cv.getBoundingClientRect(), k = cv.width / R.width;
    const ctx = cv.getContext("2d");
    const ink = (r, g) => { const x = Math.round((r.left - R.left - g) * k), y = Math.round((r.top - R.top - g) * k), W = Math.round((r.width + 2 * g) * k), H = Math.round((r.height + 2 * g) * k);
      const d = ctx.getImageData(x, y, W, H).data; let n = 0; for (let j = 0; j < d.length; j += 4) if (d[j + 3] > 128 && d[j] + d[j + 1] + d[j + 2] < 380) n++; return n; };
    const bad = []; const hs = [...w.querySelectorAll(".tk-hl")];
    for (const h of hs) { const r = h.getBoundingClientRect(); const a = ink(r, 0), b = ink(r, 1.5 * state.scale); if (a < 20 || b > a * 1.05) bad.push([a, b]); }
    return { hl: hs.length, bad }; })()`);

async function openPanel(app, bytes, name = "ban-ve.pdf") {
  const page = await app.ready({ sidecar: true });
  await app.openPdf(bytes, name);
  await page.eval(`(document.getElementById("btn-takeoff").click(), true)`);
  await page.waitFor(`!document.getElementById("tk-panel").hidden`, { what: "bảng mở" });
  return page;
}

(async () => {
  const pdf = await fixture();
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-takeoff-"));
  const PY = path.join(__dirname, "..", "..", ".venv", "Scripts", "python.exe");

  console.log("== Full ==");
  let app = await launch();
  try {
    const page = await openPanel(app, pdf);
    const m = mouse(page);

    // ---- K1
    await count(page, "1");
    let r = await rows(page);
    expect(J(r) === J([["C-1", "22x40", 4], ["C-2", "30x30", 2]]), `K1 bảng: ${J(r)}`);
    expect((await panel(page)).status === "Trang 1: 6 nhãn, 2 mã", `K1 trạng thái: "${(await panel(page)).status}"`);
    await page.eval(`(zoomStep(1), zoomStep(1), zoomStep(1), true)`); // chữ đủ lớn để đo mực
    await sleep(900);
    let o = await overlap(page, 0);
    expect(o.hl === 6 && !o.bad.length, `K1 ô sáng nằm lên nhãn: ${J(o)}`);
    await page.eval(`(zoomStep(-1), zoomStep(-1), zoomStep(-1), true)`);
    await sleep(900);
    await page.click("#tk-rows .tk-row");
    await sleep(500);
    const cur = await page.eval(`({ pos: document.getElementById("tk-pos").textContent, n: document.querySelectorAll(".tk-hl.current").length, edit: document.getElementById("tk-edit").value })`);
    expect(cur.pos === "1/4" && cur.n === 1 && cur.edit === "C-1", `K1 bấm dòng ⇒ xem từng vị trí: ${J(cur)}`);

    // ---- K2 vùng loại trừ quanh bảng thống kê (góc dưới phải)
    await page.click("#tk-out");
    let a = await at(page, 0, 460, 300);
    const b = await page.eval(`[${a[0]} + 70 * state.scale, ${a[1]} + 50 * state.scale]`);
    await m.drag(a[0], a[1], b[0], b[1]);
    r = await rows(page);
    expect(J(r) === J([["C-1", "22x40", 3], ["C-2", "30x30", 1]]), `K2 loại trừ bảng thống kê: ${J(r)}`);
    expect((await page.eval(`document.querySelectorAll(".tk-region.out").length`)) === 1, "K2 vùng được vẽ trên trang");

    // ---- K3
    a = await at(page, 0, 78, 117);
    await m.click(a[0], a[1]);
    r = await rows(page);
    expect(r[0][2] === 2, `K3 bấm ô sáng ⇒ bỏ: ${J(r)}`);
    expect((await page.eval(`document.querySelectorAll(".tk-hl.off").length`)) === 1, "K3 ô đã bỏ vẫn hiện nét đứt");
    await m.click(a[0], a[1]);
    r = await rows(page);
    expect(r[0][2] === 3, `K3 bấm lại ⇒ lấy lại: ${J(r)}`);
    await page.eval(`(zoomStep(1), zoomStep(1), true)`);
    await sleep(900);
    o = await overlap(page, 0);
    expect(o.hl === 4 && !o.bad.length, `K3 sau zoom ô sáng vẫn đúng chỗ: ${J(o)}`);

    // ---- K4
    await count(page, "2");
    await page.click("#tk-rows .tk-row");
    await sleep(700);
    o = await overlap(page, 1);
    expect(o.hl === 6 && !o.bad.length, `K4 trang xoay 90°: ${J(o)}`);
    const seen = await page.eval(`(() => { const h = document.querySelector(".tk-hl.current").getBoundingClientRect(), v = document.getElementById("viewer").getBoundingClientRect(); return h.top >= v.top && h.bottom <= v.bottom && h.left >= v.left && h.right <= v.right; })()`);
    expect(seen, "K4 bấm dòng ⇒ nhãn ở trang 2 nằm trong khung nhìn");
    await page.eval(`(scrollToPage(1), true)`);
    const at2 = await page.waitFor(`document.getElementById("page-input").value === "2"`, { timeout: 5000, what: "số trang" }).then(() => true, () => false);
    expect(at2, "K4 cuộn tới trang 2 thì thanh công cụ báo trang 2");

    // ---- K6 xuất (đang ở trang 2, nhãn)
    const xlsx = path.join(out, "dem.xlsx");
    const csv = path.join(out, "dem.csv");
    app.dialogs.answer({ showSaveDialog: [{ canceled: false, filePath: xlsx }] });
    await page.click("#tk-xlsx");
    await page.waitFor(`/Đã xuất/.test(document.getElementById("toast").textContent)`, { what: "xuất Excel" });
    await page.clearToast();
    app.dialogs.answer({ showSaveDialog: [{ canceled: false, filePath: csv }] });
    await page.click("#tk-csv");
    await page.waitFor(`/Đã xuất/.test(document.getElementById("toast").textContent)`, { what: "xuất CSV" });
    const got = JSON.parse(execFileSync(PY, ["-c",
      "import sys,json,openpyxl;w=openpyxl.load_workbook(sys.argv[1]);s=w.worksheets[0];print(json.dumps([[c.value for c in r] for r in s.iter_rows()]));print(w.worksheets[1].max_row-1)", xlsx],
      { encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf-8" } }).split("\n")[0]);
    expect(J(got.slice(1)) === J([["C-1", "22x40", 2, 4], ["C-2", "30x30", 2, 2], ["Tổng", null, null, "=SUM(D2:D3)"]]), `K6 Excel: ${J(got)}`);
    expect(fs.readFileSync(csv, "utf8").includes("C-1,22x40,2,4\r\n"), "K6 CSV đúng số");

    // ---- K5
    await page.click("#tk-mode-shape");
    await setPages(page, "1");
    await page.click("#tk-sample");
    a = await at(page, 0, 64, 142);
    await m.click(a[0], a[1]);
    await sleep(100);
    await idle(page);
    r = await rows(page);
    expect(r.length === 1 && r[0][2] === 4 && r[0][1] === "2.8 × 5.3 mm", `K5 ba cột đứng + một cột xoay: ${J(r)}`);
    await page.click("#tk-sample");
    a = await at(page, 0, 400, 60);
    await m.click(a[0], a[1]);
    await sleep(100);
    await idle(page);
    expect(/Không có hình khép kín/.test((await panel(page)).status), `K5 bấm chỗ trống: "${(await panel(page)).status}"`);

    // ---- K11
    await setPages(page, "");
    await page.click("#tk-sample");
    a = await at(page, 0, 226, 214);
    await m.click(a[0], a[1]);
    await sleep(100);
    await idle(page);
    r = await rows(page);
    expect(J(r.map((x) => x[2])) === "[4,1]", `K11 mẫu thứ hai, ô trang để trống: ${J(r)}`);
    await page.click("#tk-sample-clear");
    expect((await rows(page)).length === 0, "K11 xoá hình mẫu ⇒ bảng trống");
    await page.click("#tk-mode-label");
    const before = J(await rows(page));
    await count(page, "15");
    expect(/không hợp lệ/.test((await page.toast()).text) && J(await rows(page)) === before, `K11 trang 15 không có ⇒ từ chối: "${(await page.toast()).text}"`);

    // ---- K10
    await count(page, "5");
    await page.click("#tk-review-list .tk-row");
    await sleep(400);
    const typeEnter = (text) => page.eval(`(async () => { const i = document.getElementById("tk-edit"); const had = i.value; ${text == null ? "" : `i.value = ${J(text)};`}
      i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await new Promise(r => setTimeout(r, 400)); return [had, i.value, document.activeElement === i]; })()`);
    let te = await typeEnter("C1");
    expect(te[0] === "GM-?1" && te[1] === "C-3/4" && te[2], `K10 Enter ⇒ sang nhãn kế, ô hiện chữ của nhãn ĐÓ: ${J(te)}`);
    await typeEnter(null);
    r = await rows(page);
    expect(r.some((x) => x[0] === "C1" && x[2] === 1) && r.length === 2, `K10 Enter lần nữa không nhân đôi C1: ${J(r)}`);

    // ---- K7
    await page.click("#tk-mode-label");
    await count(page, "3");
    let p = await panel(page);
    expect(p.warn.some((w) => /Trang 3 không có chữ/.test(w)), `K7 trang trống: ${J(p.warn)}`);
    await count(page, "1");
    await page.eval(`(async () => { await renderAll(); return true; })()`);
    r = await rows(page);
    expect(r.length === 2, `K7 vẽ lại mà tài liệu không đổi ⇒ kết quả còn: ${J(r)}`);
    await page.eval(`(async () => { state.selected = new Set([2]); await rotateSelected(90); return true; })()`, { timeout: 30000 });
    p = await panel(page);
    expect((await rows(page)).length === 0 && /hãy đếm lại/.test(p.status), `K7 tài liệu đổi ⇒ bỏ kết quả: "${p.status}"`);

    // ---- K8 đối chứng Full: OCR thật (lần đầu nạp model lâu)
    await count(page, "4", 240000);
    const full = await page.eval(`(async () => { const r = await sidecarFetch("/takeoff-scan-bin?page=4", { method: "POST", body: new Blob([state.bytes]) }); return r.json(); })()`, { timeout: 60000 });
    expect(full.outline === "read" && full.labels.length === 1 && full.labels[0].text === "TL-4" && full.labels[0].conf > 0.7, `K8 Full đọc chữ nét: ${full.outline} ${J(full.labels.map((l) => [l.text, l.conf]))}`);
    expect(!(await panel(page)).warn.length, "K8 Full không báo lỗi đọc");

    // ---- K9
    await count(page, "1,3");
    await page.eval(`(I18N.setLang("en"), true)`);
    p = await panel(page);
    expect(!/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(p.text), `K9 bảng tiếng Anh sạch chữ Việt: ${J(p.text.slice(0, 400))}`);
    await page.eval(`(I18N.setLang("vi"), true)`);

    // ---- K12: ENFORCE đang tắt trong mã, nên giả lập trạng thái "bật, chưa kích hoạt"; mở Cài đặt thì app nạp lại
    // trạng thái thật qua renderLicense, phải chặn nó
    await page.eval(`(window.Takeoff.close(), renderLicense = () => {}, licState = { state: "unlicensed", enforce: true }, updateToolbar(), true)`);
    const blocked = `(() => { const s = document.getElementById("set-modal"); const hit = !s.hidden; s.hidden = true; return hit; })()`;
    for (const id of ["btn-searchable", "btn-translate", "btn-compress", "btn-diff", "btn-copy-img", "mi-encrypt"]) {
      await page.click("#btn-tools");
      expect(await page.eval(`!document.getElementById("tools-menu").hidden`), "K12 Công cụ ▾ mở được");
      await page.click("#" + id);
      await sleep(150);
      expect(await page.eval(blocked), `K12 ${id} vẫn khoá`);
      await page.eval(`(closeAllMenus(), true)`);
    }
    await page.click("#btn-tools");
    await page.click("#btn-takeoff");
    await page.waitFor(`!document.getElementById("tk-panel").hidden`, { what: "bảng mở khi chưa kích hoạt" });
    await count(page, "1");
    expect((await rows(page)).length === 2 && !(await page.eval(blocked)), `K12 Đếm cấu kiện chạy khi chưa kích hoạt: ${J(await rows(page))}`);
    expect(app.dialogs.unexpected().length === 0, "không hộp thoại bất ngờ");
  } finally {
    await app.close();
  }

  console.log("== Lite ==");
  app = await launch({ env: { NABU_EDITION: "lite" } });
  try {
    const page = await openPanel(app, pdf);
    await count(page, "1");
    expect((await rows(page)).length === 2, `K8 Lite vẫn đếm được chữ thật: ${J(await rows(page))}`);
    // đếm theo hình là đường chính của Lite khi nhãn là nét: phải ra đúng số của Full (K5)
    await page.click("#tk-mode-shape");
    await setPages(page, "1");
    await page.click("#tk-sample");
    const a = await at(page, 0, 64, 142);
    await mouse(page).click(a[0], a[1]);
    await sleep(100);
    await idle(page);
    const r = await rows(page);
    expect(r.length === 1 && r[0][2] === 4 && r[0][1] === "2.8 × 5.3 mm", `K8 Lite đếm theo hình: ${J(r)}`);
    await page.click("#tk-mode-label");
    await count(page, "4");
    const p = await panel(page);
    expect(p.warn.some((w) => /Bản Lite không đọc được/.test(w)), `K8 Lite nói rõ chữ dạng nét: ${J(p.warn)}`);
  } finally {
    await app.close();
    fs.rmSync(out, { recursive: true, force: true });
  }

  console.log(failures.length ? `\nHỎNG ${failures.length}:\n - ${failures.join("\n - ")}` : "\nĐẠT");
  process.exit(failures.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
