"use strict";

// BI-153 — BÊ TÔNG của cấu kiện đã đếm, trong app Electron THẬT, chuột và phím thật.
//
// Bản vẽ tự dựng, 20 mm thật trên một point. Đáp án tính tay:
//   đài: hình 60×90 pt cắt góc 30×30 pt ⇒ 5400 − 450 = 4950 pt² = 1,98 m²; 3 đài × 0,7 m = 4,158 m³
//   cột: 4 × 0,22 × 0,40 m × 7,9 m (−0,700 → +7,200) = 2,7808 → 2,781 m³
//
//   U1  đếm đài theo hình ⇒ lưu tag; chọn cách tính, gõ chiều dày ⇒ "chưa tính, trang chưa có tỷ lệ", không phải 0
//   U2  đặt tỷ lệ bằng bốn cú bấm LỆCH 2 pt ⇒ bắt đúng đầu nét; đoạn kiểm sai nhiều thì từ chối, sai ít thì hỏi
//   U3  Ctrl+Z lùi một điểm vừa bấm chứ không hoàn tác tài liệu; Esc bỏ
//   U4  ra đúng m³, ở trang thường và trang /Rotate 90
//   U5  tiết diện lấy từ nhãn có hỏi lại; cao độ; gõ sai đơn vị thì từ chối
//   U6  cao độ tầng ⇒ chia theo tầng
//   U9  bê tông cột đến đáy dầm: thiếu chiều cao dầm thì không ra số, đủ thì trừ ở từng tầng
//   U7  bảng trên bản vẽ có m³ và tự cập nhật; Excel cộng đúng
//   U8  lưu, mở lại; xoay trang; bôi đen trang có tỷ lệ thì hỏi; tiếng Anh sạch
//
// Chạy:  cd desktop ; node e2e/takeoff-volume.e2e.js     (hoặc: npm run e2e -- takeoff-volume)

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { PDFDocument, StandardFonts, degrees, rgb } = require("pdf-lib");
const { launch } = require("./lib/app-driver");
const Store = require("../renderer/takeoff-store.js");
const Core = require("../renderer/takeoff-core.js");

const failures = [];
const expect = (cond, msg) => {
  console.log(`  ${cond ? "ok  " : "SAI "} ${msg}`);
  if (!cond) failures.push(msg);
};
const J = (x) => JSON.stringify(x);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const W = 700;
const H = 500;
const CAPS = [100, 250, 400];

async function fixture() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const line = (p, x0, y0, x1, y1) => p.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 0.5, color: rgb(0, 0, 0) });
  for (const rot of [0, 90]) {
    const p = doc.addPage([W, H]);
    p.setRotation(degrees(rot));
    for (const x of CAPS) p.drawSvgPath("M 0 0 L 60 0 L 60 90 L 30 90 L 0 60 Z", { x, y: 400, borderWidth: 0.6, borderColor: rgb(0, 0, 0) });
    line(p, 100, 440, 460, 440); // 360 pt = 7200 mm
    line(p, 560, 400, 560, 200); // 200 pt = 4000 mm
    if (!rot) for (const x of [100, 200, 300, 400]) p.drawText("C-1 (22x40)", { x, y: 120, size: 8, font });
  }
  return Buffer.from(await doc.save());
}

(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-vol-"));
  const file = path.join(out, "ban-ve.pdf");
  const shot = process.env.TAGS_SHOT;
  const app = await launch();
  try {
    fs.writeFileSync(file, await fixture());
    const page = await app.ready({ sidecar: true });
    await app.openPdf(fs.readFileSync(file), "ban-ve.pdf", { srcPath: file });
    await page.eval(`(document.getElementById("btn-takeoff").click(), true)`);
    await page.waitFor(`!document.getElementById("tk-panel").hidden`, { what: "bảng mở" });
    const ev = (type, x, y, buttons) => page.cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
    // (x, y) theo hệ GỐC của trang; đổi sang chỗ đang hiển thị bằng chính viewport của pdf.js.
    const clickAt = async (i, X, Y, dx = 0, dy = 0) => {
      const [cx, cy] = await page.eval(`(async () => { scrollToPage(${i}); await renderPageCanvas(${i}); const m = state.pageMetas[${i}], v = document.getElementById("viewer"); const [x, y] = m.page.getViewport({ scale: 1 }).convertToViewportPoint(${X}, ${Y});
        v.scrollTo({ top: v.scrollTop + m.canvas.getBoundingClientRect().top + y * state.scale - innerHeight / 2, behavior: "instant" });
        await new Promise(r => setTimeout(r, 250)); const r = m.canvas.getBoundingClientRect(); return [r.left + (x + ${dx}) * state.scale, r.top + (y + ${dy}) * state.scale]; })()`, { timeout: 30000 });
      await ev("mouseMoved", cx, cy, 0);
      await ev("mousePressed", cx, cy, 1);
      await ev("mouseReleased", cx, cy, 0);
      await sleep(150);
    };
    const quiet = async () => {
      await sleep(80);
      await page.waitFor(`document.getElementById("tk-stop").hidden && !/Đang (ghi|đọc)/.test(document.getElementById("tg-status").textContent)`, { timeout: 30000, what: "xong việc" });
    };
    const text = (id) => page.eval(`document.getElementById(${J(id)}).textContent`);
    const field = (id, v) => page.eval(`(() => { const i = document.getElementById(${J(id)}); i.value = ${J(v)}; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    const asking = () => page.waitFor(`!document.getElementById("confirm-modal").hidden`, { what: "hộp hỏi" });
    const apply = async () => { await page.click("#tg-apply"); await quiet(); };
    const read = () => page.eval(`(async () => { const r = TakeoffStore.read(await PDFLib.PDFDocument.load(state.bytes)); return { l: (TakeoffCore.concrete(r.tags) || {}).l, scales: r.scales.map(s => [s.page, Math.round(s.k * 1000) / 1000, s.snap]), stale: r.tables.filter(t => t.sig !== TakeoffCore.tableSig(r.tags, t.page, t.scope, { rule: r.set.rule, dev: r.scales.map(s => [s.page, s.dev]) })).length, tables: r.tables.length, tags: r.tags.length }; })()`);
    const row = (name, p) => page.eval(`(() => { const r = [...document.querySelectorAll("#tg-rows .tg-row")].find(r => r.querySelector(".tk-name").textContent === ${J(name)} && r.querySelector(".tk-pp").textContent === "tr. ${p}"); r.querySelector(".tg-go").click(); return true; })()`);
    const toast = async () => { const t = (await page.toast()).text; await page.clearToast(); return t; };
    // Bốn cú bấm đều lệch 2 pt so với đầu nét.
    const four = async (i, b = [560, 400, 560, 200]) => {
      await clickAt(i, 100, 440, 2, -1);
      await clickAt(i, 460, 440, -1, 2);
      await clickAt(i, b[0], b[1], 1, 1);
      await clickAt(i, b[2], b[3], -2, -1);
    };

    // ---- U1
    await page.click("#tk-mode-shape");
    await field("tk-pages", "1-2");
    await page.click("#tk-sample");
    await clickAt(0, 130, 360);
    await quiet();
    expect((await text("tk-total")) === "Tổng: 6", `U1 sáu đài trên hai trang: ${await text("tk-total")}`);
    await field("tk-edit", "ĐC-4");
    await page.click("#tk-save");
    await page.click("#tk-save-tags");
    await page.waitFor(`document.querySelectorAll("#tg-rows .tg-row").length === 2`, { what: "tag đài" });
    await quiet();
    expect(await page.eval(`document.getElementById("tg-concrete").hidden`), "U1 chưa hỏi bê tông thì không hiện m³");
    await field("tg-calc", "shape");
    await field("tg-h", "0,7");
    await apply();
    expect(/số nguyên/.test(await toast()), "U1 gõ chiều dày theo mét thì từ chối");
    await field("tg-h", "700");
    await apply();
    expect(/^chưa tính 6 cấu kiện$/.test(await text("tg-concrete")), `U1 chưa có tỷ lệ: ${await text("tg-concrete")}`);
    expect(/trang chưa có tỷ lệ: ĐC-4 tr\. 1 \(3\), ĐC-4 tr\. 2 \(3\)/.test(await text("tg-warn")), `U1 nói rõ vì sao: ${await text("tg-warn")}`);
    await page.clearToast();

    // ---- U2, U3
    await page.eval(`(scrollToPage(0), document.getElementById("tg-scale").open = true)`);
    await sleep(500);
    await page.click("#tg-cal-start");
    await quiet();
    const undoLen = await page.eval(`state.undoStack ? state.undoStack.length : -1`);
    await clickAt(0, 100, 440, 2, -1);
    await clickAt(0, 460, 440, -1, 2);
    await clickAt(0, 460, 300);
    expect(/1 điểm không bắt được/.test(await text("tg-cal-out")), `U2 bấm chỗ trống thì nói không bắt được: ${await text("tg-cal-out")}`);
    await page.eval(`(document.activeElement.blur(), true)`);
    await page.press("z", { ctrl: true });
    await sleep(200);
    expect((await page.eval(`document.querySelectorAll(".tk-pt").length`)) === 2 && (await page.eval(`state.undoStack ? state.undoStack.length : -1`)) === undoLen, "U3 Ctrl+Z chỉ lùi một điểm");
    await page.click("#tg-cal-redo");
    await four(0);
    await field("tg-cal-a", "7200");
    await field("tg-cal-b", "4400");
    await page.click("#tg-cal-save");
    expect(/không cùng một tỷ lệ/.test(await toast()), "U2 đoạn kiểm lệch 9% thì từ chối");
    await field("tg-cal-b", "4100");
    await page.click("#tg-cal-save");
    await asking();
    expect(/2,44%/.test(await text("confirm-msg")), `U2 lệch 2,44% thì hỏi: ${await text("confirm-msg")}`);
    await page.click("#confirm-cancel");
    await sleep(200);
    expect((await read()).scales.length === 0, "U2 Quay lại thì chưa ghi gì");
    await field("tg-cal-b", "4000");
    if (shot) await page.screenshot(path.join(shot, "vol-cal.png"));
    await page.click("#tg-cal-save");
    await quiet();
    let r = await read();
    expect(J(r.scales) === J([[1, 20, true]]), `U2 tỷ lệ đúng 20 mm/pt dù bấm lệch: ${J(r.scales)}`);
    expect(r.l === 4158, `U4 trang 1: 3 × 1,98 × 0,7 = 4,158: ${r.l}`);
    expect(/Bê tông: 4,158 m³ · chưa tính 3/.test(await text("tg-concrete")), `U4 ${await text("tg-concrete")}`);

    // Đang xem trang 1 mà bấm sang trang 2: cú bấm đầu tiên quyết định trang.
    await page.click("#tg-cal-start");
    await quiet();
    await clickAt(1, 100, 440);
    await quiet();
    expect(/^Trang|^Bấm đầu còn lại của đoạn chuẩn/.test(await text("tg-cal-say")) && (await page.eval(`document.querySelectorAll('.page-wrap[data-index="1"] .tk-pt').length`)) === 1, `U3 cú bấm đầu quyết định trang: ${await text("tg-cal-say")}`);
    await clickAt(0, 100, 440);
    expect(/trang 2, hãy bấm trên trang đó/.test(await toast()), "U3 đã bấm rồi thì không nhảy trang nữa");
    await page.eval(`(document.activeElement.blur(), true)`);
    await page.press("Escape");
    await sleep(200);
    expect(await page.eval(`document.getElementById("tg-cal").hidden && !document.getElementById("tk-panel").hidden && !document.querySelector(".tk-pt")`), "U3 Esc bỏ đặt tỷ lệ, bảng còn mở");
    await page.eval(`(scrollToPage(1), true)`);
    await sleep(700);
    await page.click("#tg-cal-start");
    await quiet();
    await four(1);
    await quiet();
    await field("tg-cal-a", "7200");
    await field("tg-cal-b", "4000");
    if (shot) await page.screenshot(path.join(shot, "vol-rot.png"));
    await page.click("#tg-cal-save");
    await quiet();
    r = await read();
    expect(J(r.scales.map((s) => s[1])) === J([20, 20]) && r.l === 8316, `U4 trang xoay 90 cũng đúng: ${J(r)}`);

    // ---- U5
    await page.click("#tk-mode-label");
    await field("tk-pages", "1");
    await page.click("#tk-scan");
    await quiet();
    await page.click("#tk-save-tags");
    await sleep(400);
    await page.waitFor(`document.querySelectorAll("#tg-rows .tg-row").length === 3`, { what: "tag cột" });
    await quiet();
    expect(/chưa chọn cách tính: C-1/.test(await text("tg-warn")), "U5 cột mới thêm mà chưa chọn cách tính thì được nhắc, không lặng lẽ thiếu");
    await field("tg-calc", "sec");
    await field("tg-sec", "22x40");
    await apply();
    expect(/mm, ví dụ 220x400/.test(await toast()), "U5 gõ tiết diện theo cm thì từ chối");
    await page.click("#tg-from-label");
    await asking();
    expect(/C-1: 22x40 → 220x400 mm/.test(await text("confirm-msg")), `U5 cho xem kết quả quy đổi: ${J(await text("confirm-msg"))}`);
    await page.click("#confirm-ok");
    await sleep(200);
    await quiet();
    await field("tg-z0", "-0,700");
    await field("tg-z1", "+7,200");
    await apply();
    expect(/đỉnh cột không trùng tầng nào/.test(await text("tg-warn")) && (await read()).l === 8316, `U5 chưa khai tầng và dầm thì chưa ra số: ${await text("tg-warn")}`);
    expect((await page.eval(`document.getElementById("tg-rule").value`)) === "under", "U5 mặc định tính đến đáy sàn");
    await field("tg-rule", "slab");
    await page.click("#tg-levels-save");
    await quiet();
    await row("C-1", 1);
    await sleep(200);
    expect((await text("tg-vol")) === "4 × 220x400 mm × 7,9 m = 2,781 m³", `U5 cách ra con số: ${await text("tg-vol")}`);
    expect((await read()).l === 8316 + 2781, `U5 tổng: ${(await read()).l}`);

    // Tag đang hiện là của bản TRƯỚC khi hoàn tác thì không được ghi. Chiều cao 7900 khớp hai cao độ nên m³ không đổi, chỉ để
    // có một bước hoàn tác nhận ra được: hoàn tác xong mà ô đó còn 7900 là tag cũ đã đè lên.
    const heights = () => page.eval(`(async () => TakeoffStore.read(await PDFLib.PDFDocument.load(state.bytes)).tags.filter(t => t.name === "C-1").map(t => t.h))()`);
    const setH = async () => { await row("C-1", 1); await sleep(200); await field("tg-h", "7900"); await apply(); await page.clearToast(); };
    await setH();
    expect(J(await heights()) === J(["7900"]), "U5 chuẩn bị bước hoàn tác");
    await page.click("#tg-from-label");
    await asking();
    await page.eval(`(async () => { await undo(); return true; })()`, { timeout: 30000 });
    await sleep(500);
    await page.click("#confirm-ok");
    await sleep(400);
    await quiet();
    expect(J(await heights()) === J([""]) && /vừa thay đổi/.test((await page.toast()).text), `U5 Ctrl+Z khi hộp hỏi đang mở rồi OK: từ chối ghi: ${J(await heights())}`);
    await page.clearToast();
    await setH();
    await field("tg-note", "x");
    await page.eval(`(async () => { const was = state.bytes, u = undo(); while (state.bytes === was) await new Promise(r => setTimeout(r, 0)); const b = document.getElementById("tg-apply"); b.disabled = false; b.click(); await u; return true; })()`, { timeout: 30000 });
    await sleep(700);
    await quiet();
    expect(J(await heights()) === J([""]), `U5 Ctrl+Z rồi Áp dụng ngay: ${J(await heights())}`);
    await page.clearToast();
    await row("C-1", 1);
    await sleep(300);

    // ---- U6
    await field("tg-levels", "Tầng 1 = 0\nTầng 1 = 3,6");
    await page.click("#tg-levels-save");
    expect(/bị trùng/.test(await toast()), "U6 trùng tên tầng thì từ chối");
    await field("tg-levels", "Tầng 1 = 0\nTầng 2 = 3,6");
    await field("tg-rule", "slab");
    await page.click("#tg-levels-save");
    await quiet();
    const floors = await page.eval(`[...document.querySelectorAll("#tg-floors-list .tk-row")].map(r => [...r.children].map(c => c.textContent).join(" "))`);
    // 0,352 m² × 0,7 = 0,2464; × 3,6 = 1,2672 (hai tầng)
    expect(J(floors) === J(["Dưới Tầng 1 0,246 m³", "Tầng 1 1,267 m³", "Tầng 2 1,267 m³", "Chưa gán tầng 8,316 m³", "Chênh do làm tròn 0,001 m³"]), `U6 theo tầng: ${J(floors)}`);

    // ---- U9: đến đáy dầm. 0,352 × (7,9 − 0,45 − 0,6) = 2,4112; tầng: 0,7 → 0,2464; 3,6 − 0,45 → 1,1088; 3,6 − 0,6 → 1,056
    await field("tg-rule", "beam");
    await field("tg-levels", "Tầng 1 = 0; dầm 0\nTầng 2 = 3,6; dầm 45\nMái = 7,2; dầm 600");
    await page.click("#tg-levels-save");
    expect(/chiều cao dầm chưa đúng: Tầng 2/.test(await toast()), `U9 dầm gõ theo cm thì từ chối: ${await toast()}`);
    await field("tg-levels", "Tầng 1 = 0; dầm 0\nTầng 2 = 3,6\nMái = 7,2; dầm 600");
    await page.click("#tg-levels-save");
    await quiet();
    expect((await read()).l === 8316 && /chưa khai chiều cao dầm ở Tầng 2: C-1/.test(await text("tg-warn")), `U9 thiếu chiều cao dầm thì nói đích danh tầng: ${await text("tg-warn")}`);
    // Đến đáy sàn: 0,352 × (7,9 − 0,12 − 0,15) = 2,68576
    await field("tg-rule", "under");
    await field("tg-levels", "Tầng 1 = 0; sàn 0; dầm 0\nTầng 2 = 3,6; sàn 120; dầm 450\nMái = 7,2; sàn 150; dầm 600");
    await page.click("#tg-levels-save");
    await quiet();
    expect((await read()).l === 8316 + 2686, `U9 đến đáy sàn: ${(await read()).l}`);
    await field("tg-rule", "beam");
    await field("tg-levels", "Tầng 1 = 0; dầm 0\nTầng 2 = 3,6; dầm 450\nMái = 7,2; dầm 600");
    await page.click("#tg-levels-save");
    await quiet();
    const cut = await page.eval(`[...document.querySelectorAll("#tg-floors-list .tk-row")].map(r => [...r.children].map(c => c.textContent).join(" "))`);
    expect((await read()).l === 8316 + 2411 && J(cut) === J(["Dưới Tầng 1 0,246 m³", "Tầng 1 1,109 m³", "Tầng 2 1,056 m³", "Chưa gán tầng 8,316 m³"]), `U9 đã trừ dầm: ${(await read()).l} ${J(cut)}`);
    expect((await page.eval(`document.getElementById("tg-levels").value`)) === "Tầng 1 = 0,000; dầm 0\nTầng 2 = 3,600; dầm 450\nMái = 7,200; dầm 600", "U9 ô cao độ hiện lại đủ chiều cao dầm");
    await row("C-1", 1);
    await sleep(300);
    expect((await text("tg-vol")) === "4 × 220x400 mm × (7,9 − 1,05) m = 2,411 m³", `U9 thấy phép trừ: ${await text("tg-vol")}`);
    if (shot) await page.screenshot(path.join(shot, "vol-beam.png"));
    const cutOut = path.join(out, "tach.pdf");
    app.dialogs.answer({ showSaveDialog: [{ canceled: false, filePath: cutOut }] });
    await page.eval(`(async () => { state.selected = new Set([0]); await extractSelected(); return true; })()`, { timeout: 30000 });
    const part = Store.read(await PDFDocument.load(fs.readFileSync(cutOut)));
    expect(Core.concrete(part.tags).l === 4158 + 2411, `U9 tách trang ra file mới: m³ của cột còn đúng: ${J(Core.concrete(part.tags))}`);
    await page.clearToast();

    // ---- U7
    await page.click("#tg-table");
    await clickAt(0, 20, 480);
    await page.waitFor(`document.getElementById("tg-tables").childElementCount === 1`, { what: "bảng" });
    await quiet();
    await row("C-1", 1);
    await sleep(500);
    await field("tg-z1", "+3,600");
    await apply();
    r = await read();
    // 4 × 0,088 × (4,3 − 0,45) = 1,3552
    expect(r.l === 8316 + 1355 && r.stale === 0 && r.tables === 1, `U7 đổi cao độ ⇒ m³ đổi, bảng đổi theo cùng bước: ${J(r)}`);
    await page.eval(`(scrollToPage(0), true)`);
    await sleep(900);
    if (shot) await page.screenshot(path.join(shot, "vol-table.png"));
    const xlsx = path.join(out, "kl.xlsx");
    app.dialogs.answer({ showSaveDialog: [{ canceled: false, filePath: xlsx }] });
    await page.click("#tg-xlsx");
    await sleep(500);
    if (!(await page.eval(`document.getElementById("confirm-modal").hidden`))) await page.click("#confirm-ok");
    for (let i = 0; i < 50 && !fs.existsSync(xlsx); i++) await sleep(200);
    await sleep(300);
    const py = path.join(__dirname, "..", "..", ".venv", "Scripts", "python.exe");
    const [sum, names, info] = execFileSync(py, ["-X", "utf8", "-c",
      "import sys,json,openpyxl;w=openpyxl.load_workbook(sys.argv[1]);s=w.worksheets[0];print(json.dumps([[c.value for c in r] for r in s.iter_rows()]));print(json.dumps(w.sheetnames));print(json.dumps([[c.value for c in r] for r in w.worksheets[-1].iter_rows()]))", xlsx],
    { encoding: "utf8" }).trim().split(/\r?\n/).map((l) => JSON.parse(l));
    const at = sum[0].indexOf("Bê tông (m³)");
    const last = sum[sum.length - 1];
    expect(Math.round(sum.slice(1, -1).reduce((s, x) => s + x[at], 0) * 1000) === r.l && /^=SUM\(Q2:Q\d\)$/.test(last[at]) && /^=SUM\(I2/.test(last[8]), `U7 Excel: ${J(last)}`);
    const csv = path.join(out, "kl.csv");
    app.dialogs.answer({ showSaveDialog: [{ canceled: false, filePath: csv }] });
    await page.click("#tg-csv");
    await sleep(500);
    if (!(await page.eval(`document.getElementById("confirm-modal").hidden`))) await page.click("#confirm-ok");
    for (let i = 0; i < 50 && !fs.existsSync(csv); i++) await sleep(200);
    await sleep(300);
    const loc = await page.eval(`(async () => (await window.desktop.appInfo()).locale)()`);
    const want = new Intl.NumberFormat(loc).format(1.5).includes(",") ? '"8,316"' : "8.316";
    expect(/^[a-z]{2,3}(-|$)/i.test(loc) && fs.readFileSync(csv, "utf8").includes("," + want + ","), `U7 CSV theo định dạng vùng của Windows (${loc}): ${want}`);
    expect(names.includes("Bê tông theo tầng"), `U7 các bảng trong file: ${J(names)}`);
    expect(info.some((x) => x[0] === "Tỷ lệ trang 1" && /7200 mm/.test(x[1])) && info.some((x) => x[0] === "Làm tròn") && info.some((x) => /^Nabu PDF/.test(x[1])), "U7 ghi chú có tỷ lệ, quy tắc làm tròn, phiên bản");

    // ---- U8
    await page.clearToast();
    await page.eval(`(async () => { await saveDoc(); return true; })()`, { timeout: 30000 });
    const d = Store.read(await PDFDocument.load(fs.readFileSync(file)));
    expect(Core.concrete(d.tags).l === r.l && J(d.set.levels.map((x) => x.d)) === "[0,450,600]", `U8 đọc lại từ đĩa: ${Core.concrete(d.tags).l}`);
    await app.openPdf(fs.readFileSync(file), "mo-lai.pdf");
    await page.eval(`(document.getElementById("tk-panel").hidden && document.getElementById("btn-takeoff").click(), true)`);
    await page.click("#tk-mode-tags").catch(() => 0);
    await quiet();
    expect(/9,671 m³$/.test(await text("tg-concrete")), `U8 mở lại: ${await text("tg-concrete")}`);
    await page.click("#tg-all");
    await page.eval(`(I18N.setLang("en"), document.querySelectorAll("#tk-saved details").forEach(d => d.open = true), true)`);
    await sleep(300);
    const en = await page.eval(`(() => { const p = document.getElementById("tk-saved").cloneNode(true); p.querySelectorAll("#tg-floors-list").forEach(n => n.remove()); return document.getElementById("tk-saved").innerText.replace(/Tầng \\d/g, ""); })()`);
    expect(!/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(en.replace(/ĐC-4/g, "")), `U8 tiếng Anh sạch chữ Việt: ${J(en.slice(0, 1500))}`);
    if (shot) await page.screenshot(path.join(shot, "vol-en.png"));
    await page.eval(`(I18N.setLang("vi"), true)`);
    expect(app.dialogs.unexpected().length === 0, `không hộp thoại bất ngờ: ${J(app.dialogs.unexpected())}`);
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
