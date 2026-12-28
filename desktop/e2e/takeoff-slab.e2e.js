"use strict";

// BI-154 — ĐO SÀN bằng cách vẽ bao, trong app Electron THẬT, chuột và phím thật.
//
// Bản vẽ tự dựng, 20 mm thật trên một point. Đáp án tính tay:
//   sàn 300×300 pt = 6 × 6 m = 36 m²; lỗ 50×100 pt = 1 × 2 = 2 m²; dày 120 ⇒ 34 × 0,12 = 4,080 m³
//   sàn S2 dày 200, 50×50 pt = 1 m² nằm trong S1 ⇒ S1 còn 33 × 0,12 = 3,960; S2 0,200; cộng 4,160 m³
//
//   S1  thiếu mã hoặc chiều dày thì chưa cho vẽ
//   S2  rê chuột thấy trước điểm sẽ bắt; bấm lệch 2 pt vẫn vào đúng góc; hiện chiều dài cạnh, chu vi, diện tích
//   S3  Ctrl+Z lùi một bước chứ không hoàn tác tài liệu; Esc bỏ hình dở, lấy lại được
//   S4  hình tự cắt thì không cho khép, các góc còn nguyên
//   S5  Lưu file khi hình chưa khép: từ chối, bản nháp còn nguyên
//   S6  hình trong sàn là lỗ; ghi một lần, một bước hoàn tác
//   S7  sàn dày khác nằm trong tự trừ khỏi sàn chính; xóa nó thì sàn chính đầy lại; chồng một phần thì không cho khép
//   S8  tag cột nằm giữa sàn vẫn bấm được; nét sàn bấm được
//   S9  trang /Rotate 90 ra cùng con số
//   S10 vẽ thêm lỗ vào sàn đã lưu, bỏ lỗ; Excel từng dòng bao, lỗ; lưu, mở lại; tiếng Anh sạch
//
//   S11 sửa góc sàn đã lưu: dời, thêm, bỏ góc; chỗ đặt sai thì không nhận; một lần ghi, một bước hoàn tác
//
// Chạy:  cd desktop ; node e2e/takeoff-slab.e2e.js     (hoặc: npm run e2e -- takeoff-slab)

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { PDFDocument, degrees, rgb } = require("pdf-lib");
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
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const SLAB = box(100, 100, 400, 400);
const HOLE = box(150, 150, 200, 250);
const THICK = box(300, 300, 350, 350);

async function fixture() {
  const doc = await PDFDocument.create();
  for (const rot of [0, 90]) {
    const p = doc.addPage([700, 500]);
    p.setRotation(degrees(rot));
    // Mỗi cạnh là một nét riêng, như bản vẽ kết cấu thật: không có đường bao sàn nào khép kín sẵn.
    for (const b of [SLAB, HOLE, THICK]) b.forEach(([x, y], i) => p.drawLine({ start: { x, y }, end: { x: b[(i + 1) % 4][0], y: b[(i + 1) % 4][1] }, thickness: 0.5, color: rgb(0, 0, 0) }));
    p.drawLine({ start: { x: 100, y: 450 }, end: { x: 460, y: 450 }, thickness: 0.5 }); // 7200 mm
    p.drawLine({ start: { x: 560, y: 400 }, end: { x: 560, y: 200 }, thickness: 0.5 }); // 4000 mm
  }
  return Buffer.from(await doc.save());
}

(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-slab-"));
  const file = path.join(out, "ban-ve.pdf");
  const shot = process.env.TAGS_SHOT;
  const app = await launch();
  try {
    fs.writeFileSync(file, await fixture());
    const before = fs.readFileSync(file);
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
    const outline = async (i, pts) => { for (const [k, [x, y]] of pts.entries()) await clickAt(i, x, y, k % 2 ? 2 : -1, k % 3 ? -1 : 1); };
    const shape = async (i, pts) => { await outline(i, pts); await clickAt(i, ...pts[0]); };
    const begin = async (name, h, floor) => {
      await page.eval(`(document.getElementById("tg-slab").open = true)`);
      await field("tg-s-name", name); await field("tg-s-h", h); await field("tg-s-floor", floor);
      await page.click("#tg-s-go");
      await sleep(300);
      await quiet();
    };
    const blur = () => page.eval(`(document.activeElement.blur(), true)`);
    const ctrlZ = async () => { await blur(); await page.press("z", { ctrl: true }); await sleep(200); };
    const depth = () => page.eval(`history.undo.length`);
    const dots = () => page.eval(`document.querySelectorAll(".tk-pt:not(.aim)").length`);
    const total = async () => (await read()).l;

    await page.click("#tk-mode-tags");
    await quiet();
    for (const i of [0, 1]) {
      await page.eval(`(scrollToPage(${i}), document.getElementById("tg-scale").open = true)`);
      await sleep(400);
      await page.click("#tg-cal-start");
      await quiet();
      for (const p of [[100, 450], [460, 450], [560, 400], [560, 200]]) await clickAt(i, ...p, 1, 1);
      await field("tg-cal-a", "7200");
      await field("tg-cal-b", "4000");
      await page.click("#tg-cal-save");
      await quiet();
    }
    expect((await read()).scales.length === 2, `đặt tỷ lệ hai trang: ${J((await read()).scales)}`);
    await page.clearToast();

    // ---- S1
    await page.eval(`(scrollToPage(0), true)`);
    await sleep(400);
    await begin("", "120", "Tầng 2");
    expect(/mã sàn/.test(await toast()), "S1 thiếu mã thì chưa cho vẽ");
    await begin("S1", "0,12", "Tầng 2");
    expect(/chiều dày/i.test(await toast()) && (await page.eval(`document.getElementById("tg-area").hidden`)), "S1 chiều dày gõ theo mét thì chưa cho vẽ");

    await begin("S1", "12", "Tầng 2");
    expect(/từ 50/.test(await toast()) && (await page.eval(`document.getElementById("tg-area").hidden`)), "S1 chiều dày gõ theo cm thì chưa cho vẽ");
    await begin("S1", "120", "Tầng 2");
    await clickAt(0, 100, 100);
    await blur();
    await page.press("Escape");
    await sleep(150);
    await page.press("Escape");
    await quiet();
    expect((await page.eval(`document.getElementById("tg-area").hidden`)) && !(await toast()), "S3 bấm một góc rồi Esc hai lần: thoát êm, không ghi gì");

    // ---- S2, S3
    await begin("S1", "120", "Tầng 2");
    const undoLen = await depth();
    await clickAt(0, 100, 100, 2, -1);
    await clickAt(0, 400, 100, -1, 2);
    expect(/Cạnh vừa vẽ: 6,000 m/.test(await text("tg-area-out")) && !/màu cam/.test(await text("tg-area-out")), `S2 bấm lệch vẫn bắt đúng góc: ${await text("tg-area-out")}`);
    const aim = await page.eval(`(() => { const n = document.querySelector(".tk-pt.aim"), r = document.querySelector(".tk-rubber"); return [n.hidden, n.classList.contains("loose"), r.getAttribute("visibility")]; })()`);
    expect(J(aim) === J([true, false, "hidden"]), `S2 vừa bấm xong thì dấu bắt điểm chờ rê chuột: ${J(aim)}`);
    const at = await page.eval(`(() => { const r = state.pageMetas[0].canvas.getBoundingClientRect(); return [r.left + 402 * state.scale, r.top + 103 * state.scale]; })()`);
    await ev("mouseMoved", at[0], at[1], 0);
    await sleep(100);
    const hov = await page.eval(`(() => { const n = document.querySelector(".tk-pt.aim"), r = document.querySelector(".tk-rubber"); return [n.hidden, parseFloat(n.style.left) / state.scale, parseFloat(n.style.top) / state.scale, r.getAttribute("visibility"), +r.getAttribute("x1"), +r.getAttribute("y1")].map(v => typeof v === "number" ? Math.round(v) : v); })()`);
    expect(J(hov) === J([false, 400, 100, "visible", 400, 400]), `S2 rê chuột: hiện trước góc (400, 100) và cạnh nối từ góc vừa bấm: ${J(hov)}`);
    await clickAt(0, 400, 400);
    await ctrlZ();
    expect((await dots()) === 2 && (await depth()) === undoLen, "S3 Ctrl+Z chỉ lùi một góc");
    await blur();
    await page.press("Escape");
    await sleep(200);
    const gone = await dots();
    await ctrlZ();
    expect(gone === 0 && (await dots()) === 2, `S3 Esc bỏ hình dở, Ctrl+Z lấy lại: ${gone}`);

    // ---- S4
    await page.clearToast();
    await clickAt(0, 100, 400);
    await clickAt(0, 400, 400);
    await clickAt(0, 100, 100);
    expect(/tự cắt/.test(await toast()) && (await dots()) === 4, "S4 bấm chéo thành số 8: không cho khép, bốn góc còn nguyên");
    await ctrlZ();
    await ctrlZ();
    await clickAt(0, 400, 400);
    await clickAt(0, 100, 400);

    // ---- S5
    await page.clearToast();
    await page.eval(`(async () => { await saveDoc(); return true; })()`, { timeout: 30000 });
    expect(/chưa khép/.test(await toast()) && (await dots()) === 4, "S5 Lưu file khi hình chưa khép: từ chối, bốn góc còn nguyên");
    expect(fs.readFileSync(file).equals(before), "S5 file trên đĩa chưa bị ghi");
    await blur();
    await page.press("Enter");
    await sleep(200);
    expect(/36,000 m²/.test(await toast()) && /^bao 36,000 m², chu vi 24,000 m$/.test(await text("tg-area-out")), `S2 khép hình: ${await text("tg-area-out")}`);

    // ---- S6
    await shape(0, HOLE);
    expect(/lỗ/.test(await toast()) && /trừ lỗ 2,000 = 34,000 m²/.test(await text("tg-area-out")), `S6 hình bên trong là lỗ: ${await text("tg-area-out")}`);
    if (shot) await page.screenshot(path.join(shot, "slab-draw.png"));
    // Ctrl+Z ngay lúc đang ghi: không được ghi thiếu lỗ mà vẫn báo xong.
    await blur();
    const mid = await page.eval(`(async () => { document.getElementById("tg-area-done").click(); for (let i = 0; i < 500; i++) { if (/Đang ghi/.test(document.getElementById("tg-status").textContent)) { window.Takeoff.undoPoint(); return true; } await Promise.resolve(); } return false; })()`);
    expect(mid, "S6 Ctrl+Z rơi đúng vào lúc đang ghi");
    await quiet();
    expect((await total()) === 4080 && (await depth()) === undoLen + 1, `S6 ghi một lần: ${await total()}, thêm ${(await depth()) - undoLen} bước hoàn tác`);
    expect(/bao 36,000 m², chu vi 24,000 m; trừ lỗ 2,000 = 34,000 m²/.test(await text("tg-vol")) && /34,000 m² × 0,12 m/.test(await text("tg-vol")), `S6 cách ra con số: ${await text("tg-vol")}`);
    const seen = await page.eval(`["tg-l-sec","tg-l-unit","tg-l-z0","tg-l-z1","tg-l-h","tg-points","tg-more","tg-unhole","tg-drop"].map(i => document.getElementById(i).hidden)`);
    expect(J(seen.slice(0, 7)) === J([true, true, true, true, false, true, false]), `S6 ô của sàn: ${J(seen)}`);

    // ---- S7
    await page.clearToast();
    await begin("S2", "200", "tầng 2");
    await outline(0, [[350, 350], [450, 350], [450, 300], [350, 300]].map(([x, y]) => [x, y]));
    await blur();
    await page.press("Enter");
    await sleep(200);
    expect(/chồng một phần lên sàn S1/.test(await toast()), "S7 chồng một phần lên S1 thì không cho khép");
    await page.press("Escape");
    await sleep(200);
    await shape(0, THICK);
    await page.click("#tg-area-done");
    await quiet();
    expect((await total()) === 4160, `S7 S1 tự trừ phần của S2: ${await total()}`);
    await page.click("#tg-delete");
    await asking();
    await page.click("#confirm-ok");
    await quiet();
    expect((await total()) === 4080, `S7 xóa S2 thì S1 đầy lại: ${await total()}`);
    await ctrlZ();
    await quiet();
    expect((await total()) === 4160, `S7 Ctrl+Z: ${await total()}`);

    // ---- S8
    await field("tg-new-name", "C-1");
    await page.click("#tg-new");
    await quiet();
    await clickAt(0, 250, 300);
    await page.click("#tg-done");
    await quiet();
    await clickAt(0, 100, 280);
    const onSlab = await text("tg-form-title");
    if (shot) await page.screenshot(path.join(shot, "slab-saved.png"));
    await clickAt(0, 250, 300);
    expect(/^S1/.test(onSlab) && /^C-1/.test(await text("tg-form-title")), `S8 bấm nét sàn rồi bấm cột giữa sàn: ${onSlab} / ${await text("tg-form-title")}`);

    // ---- S9
    await page.eval(`(scrollToPage(1), true)`);
    await sleep(500);
    await begin("S1", "120", "Tầng 3");
    await shape(1, SLAB);
    await shape(1, HOLE);
    await page.click("#tg-area-done");
    await quiet();
    expect((await total()) === 8240, `S9 trang xoay 90 thêm 4,080: ${await total()}`);

    // ---- S10
    await page.click("#tg-more");
    await sleep(300);
    await quiet();
    await shape(1, THICK);
    await page.click("#tg-area-done");
    await quiet();
    expect((await total()) === 8120, `S10 vẽ thêm lỗ 1 m² vào sàn đã lưu: ${await total()}`);
    await row("S1", 2);
    await sleep(500);
    await page.click("#tg-unhole");
    await quiet();
    expect((await total()) === 8240, `S10 bỏ lỗ vẽ sau cùng: ${await total()}`);

    // ---- S11, trên trang xoay 90. Dời góc (400, 400) tới (460, 450): 106500 pt² = 42,6 m², trừ lỗ 2 còn 40,6.
    // Thêm góc trên cạnh phải rồi đưa vào (350, 300): bớt tam giác 14750 pt² = 5,9 m², còn 34,7 × 0,12 = 4,164.
    const outText = () => text("tg-area-out");
    const deep = await depth();
    await page.clearToast();
    await page.click("#tg-fix");
    await sleep(300);
    await quiet();
    expect(/góc cần dời của sàn S1/.test(await text("tg-status")) && (await dots()) === 8 && /= 34,000 m²/.test(await outText()), `S11 vào chế độ sửa góc, đủ 8 góc: ${await text("tg-status")} ${await dots()}`);
    await clickAt(1, 260, 280);
    expect(/Bấm vào một góc/.test(await toast()), "S11 bấm giữa sàn: nói phải bấm vào đâu");
    await clickAt(1, 400, 400, 2, -1);
    expect((await page.eval(`document.querySelectorAll(".tk-pt.held").length`)) === 1 && /chỗ mới của góc/.test(await text("tg-status")) && !(await page.eval(`document.getElementById("tg-area-cut").disabled`)), `S11 cầm góc lên: ${await text("tg-status")}`);
    const [mx, my] = await page.eval(`(() => { const m = state.pageMetas[1], r = m.canvas.getBoundingClientRect(), [x, y] = m.page.getViewport({ scale: 1 }).convertToViewportPoint(440, 420); return [r.left + x * state.scale, r.top + y * state.scale]; })()`);
    await ev("mouseMoved", mx, my, 0);
    await sleep(100);
    expect(/^M[\d.]+ [\d.]+L[\d.]+ [\d.]+L[\d.]+ [\d.]+$/.test(await page.eval(`document.querySelector(".tk-bend").getAttribute("d")`)), "S11 rê chuột: thấy trước hai cạnh sắp có");
    if (shot) await page.screenshot(path.join(shot, "slab-fix.png"));
    await clickAt(1, 460, 450, -1, 2);
    expect(/Đã dời góc\.$/.test(await toast()) && /bao 42,600 m², .* = 40,600 m²/.test(await outText()), `S11 dời góc: ${await outText()}`);
    await ctrlZ();
    expect(/= 34,000 m²/.test(await outText()) && (await depth()) === deep, `S11 Ctrl+Z lùi một góc, không đụng tài liệu: ${await outText()}`);
    await clickAt(1, 400, 400);
    await clickAt(1, 460, 450);
    await page.clearToast();
    await clickAt(1, 400, 100);
    await clickAt(1, 200, 250);
    expect(/tự cắt|lỗ không còn/.test(await toast()) && /= 40,600 m²/.test(await outText()) && (await page.eval(`document.querySelectorAll(".tk-pt.held").length`)) === 1, `S11 chỗ đặt làm lỗ lòi ra: không nhận, góc còn trên tay: ${await outText()}`);
    await blur();
    await page.press("Escape");
    await sleep(150);
    expect((await page.eval(`document.querySelectorAll(".tk-pt.held").length`)) === 0 && !(await page.eval(`document.getElementById("tg-area").hidden`)), "S11 Esc: bỏ góc đang cầm, vẫn ở chế độ sửa");
    await clickAt(1, 430, 275);
    expect(/góc mới/.test(await text("tg-status")) && (await dots()) === 8, `S11 bấm lên cạnh: ${await text("tg-status")}`);
    await page.clearToast();
    await clickAt(1, 350, 300);
    expect(/Đã thêm góc/.test(await toast()) && /= 34,700 m²/.test(await outText()) && (await dots()) === 9, `S11 thêm góc: ${await outText()}`);
    await clickAt(1, 350, 300);
    await blur();
    await page.press("Delete");
    await sleep(200);
    expect(/= 40,600 m²/.test(await outText()) && (await dots()) === 8, `S11 phím Delete bỏ góc: ${await outText()}`);
    await ctrlZ();
    await page.clearToast();
    await page.click("#tg-area-done");
    await quiet();
    expect(/Đã sửa hình sàn S1/.test(await toast()) && (await total()) === 4160 + 4164 && (await depth()) === deep + 1, `S11 ghi một lần: ${await total()}`);
    await ctrlZ();
    await quiet();
    expect((await total()) === 8240 && (await depth()) === deep, `S11 Ctrl+Z trả sàn về hình cũ: ${await total()}`);
    await row("S2", 1);
    await sleep(500);
    await page.click("#tg-fix");
    await sleep(300);
    await quiet();
    await clickAt(0, 350, 350);
    await page.clearToast();
    await clickAt(0, 460, 450);
    expect(/chồng một phần lên sàn S1/.test(await toast()), "S11 kéo sàn nhỏ lấn ra ngoài sàn chính: không nhận");
    await page.click("#tg-area-cancel");
    await quiet();
    expect((await total()) === 8240 && (await page.eval(`document.getElementById("tg-area").hidden`)), "S11 Hủy khi chưa sửa gì: thoát êm");

    const xlsx = path.join(out, "kl.xlsx");
    app.dialogs.answer({ showSaveDialog: [{ canceled: false, filePath: xlsx }] });
    await page.click("#tg-xlsx");
    await sleep(500);
    if (!(await page.eval(`document.getElementById("confirm-modal").hidden`))) await page.click("#confirm-ok");
    for (let i = 0; i < 50 && !fs.existsSync(xlsx); i++) await sleep(200);
    await sleep(300);
    const py = path.join(__dirname, "..", "..", ".venv", "Scripts", "python.exe");
    const rows = JSON.parse(execFileSync(py, ["-X", "utf8", "-c", "import sys,json,openpyxl;w=openpyxl.load_workbook(sys.argv[1]);print(json.dumps([[c.value for c in r] for r in w['Sàn'].iter_rows()]))", xlsx], { encoding: "utf8" }));
    const got = rows.slice(1, -1).map((r) => [r[0], r[2], r[3], r[4], r[5]]);
    const want = [["S1", 1, "Đường bao", 36, 24], ["S1", 1, "Trừ lỗ 1", -2, 6], ["S1", 1, "Trừ sàn khác nằm trong", -1, 4], ["S2", 1, "Đường bao", 1, 4], ["S1", 2, "Đường bao", 36, 24], ["S1", 2, "Trừ lỗ 1", -2, 6]];
    expect(J(got.map(J).sort()) === J(want.map(J).sort()), `S10 Excel trang Sàn: ${J(got)}`);

    await page.clearToast();
    await page.eval(`(async () => { await saveDoc(); return true; })()`, { timeout: 30000 });
    const d = Store.read(await PDFDocument.load(fs.readFileSync(file)));
    expect(Core.concrete(d.tags).l === 8240 && !d.unread.length, `S10 đọc lại từ đĩa: ${Core.concrete(d.tags).l}`);
    await app.openPdf(fs.readFileSync(file), "mo-lai.pdf");
    await page.eval(`(document.getElementById("tk-panel").hidden && document.getElementById("btn-takeoff").click(), true)`);
    await page.click("#tk-mode-tags").catch(() => 0);
    await quiet();
    expect(/8,240 m³/.test(await text("tg-concrete")), `S10 mở lại: ${await text("tg-concrete")}`);
    await page.eval(`(I18N.setLang("en"), true)`);
    await begin("S9", "150", "F9");
    await clickAt(0, 100, 100);
    const en = await page.eval(`(document.querySelectorAll("#tk-saved details").forEach(d => d.open = true), document.getElementById("tk-saved").innerText.replace(/[Tt]ầng \\d/g, "").replace(/Sàn/g, ""))`);
    expect(!/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(en), `S10 tiếng Anh sạch chữ Việt: ${en.split("\n").filter((l) => /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(l)).join(" | ")}`);
    await page.eval(`(I18N.setLang("vi"), true)`);
    await page.click("#tg-area-cancel");
    await asking();
    await page.click("#confirm-ok");
    await sleep(200);
    expect(await page.eval(`document.getElementById("tg-area").hidden && !document.getElementById("viewer").classList.contains("capture-mode")`), "Hủy có hỏi, rồi thoát hẳn");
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
