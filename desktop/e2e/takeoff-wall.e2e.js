"use strict";

// BI-156 — ĐO VÁCH: bấm dọc một mép rồi bấm mép bên kia; cửa theo từng diện vách. App Electron THẬT, chuột và phím thật.
//
// Bản vẽ tự dựng, 20 mm thật trên một point; vách dày 200 mm = 10 pt. Đáp án tính tay:
//   V1  chữ L phủ bì 5000 × 3000, tim 4,9 + 2,9 = 7,8 m; cao 0,000 → 3,600 trừ sàn 120 = 3,48
//       một mặt 27,144 m²; trừ D1 900x2200 x2 = 3,96 còn 23,184; bê tông 23,184 × 0,2 = 4,6368 → 4,637
//       ván khuôn hai mặt 46,368; má cửa + lanh tô 2 × 0,2 × (4,4 + 0,9) = 2,120
//   V2  lõi kín phủ bì 2600 × 2400, tim 9,2 m; một mặt 32,016 m² × 0,2 = 6,4032 → 6,403
//
//   W1  thiếu mã, bề dày, chiều cao, tỷ lệ thì chưa cho vẽ; cao độ tự lấy theo tầng
//   W2  bấm mép ngoài hay mép trong ra cùng chiều dài; bấm nhầm mép kia giữa chừng thì từ chối; bên thân vách đúng chỗ đã bấm
//   W3  Ctrl+Z lùi từng bước kể cả bước khép; dở dang thì Xong và Lưu file từ chối
//   W4  đè lên vách đã vẽ thì không nhận; bề dày khác bản vẽ thì nhắc
//   W5  cửa: gõ đủ, gõ gọn, gõ sai; danh mục; đổi kích thước ở danh mục thì mọi vách đổi theo trong một bước hoàn tác
//   W6  lõi kín trên trang /Rotate 90; vẽ thêm đoạn; bỏ đoạn
//   W7  Excel trang Vách, trang Cửa; lưu, mở lại; tiếng Anh sạch
//
// Chạy:  cd desktop ; node e2e/takeoff-wall.e2e.js     (hoặc: npm run e2e -- takeoff-wall)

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
/** Mép vách trên bản vẽ, hệ gốc của trang (y hướng lên): V1 chữ L, V2 lõi kín. */
const LOOPS = [
  [[100, 100], [350, 100], [350, 250], [340, 250], [340, 110], [100, 110], [100, 100]],
  [[420, 100], [550, 100], [550, 220], [420, 220], [420, 100]],
  [[430, 110], [540, 110], [540, 210], [430, 210], [430, 110]],
];
const EDGES = LOOPS.flatMap((l) => l.slice(1).map((p, i) => [...l[i], ...p]));

async function fixture() {
  const doc = await PDFDocument.create();
  for (const rot of [0, 90]) {
    const p = doc.addPage([700, 500]);
    p.setRotation(degrees(rot));
    for (const [x0, y0, x1, y1] of EDGES) p.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 0.5, color: rgb(0, 0, 0) });
    p.drawLine({ start: { x: 100, y: 450 }, end: { x: 460, y: 450 }, thickness: 0.5 }); // 7200 mm
    p.drawLine({ start: { x: 560, y: 400 }, end: { x: 560, y: 200 }, thickness: 0.5 }); // 4000 mm
  }
  return Buffer.from(await doc.save());
}

(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-wall-"));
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
    const toast = async () => { const t = (await page.toast()).text; await page.clearToast(); return t; };
    const shiftAt = async (x, y) => { const p = await page.eval(`(() => { const r = state.pageMetas[0].canvas.getBoundingClientRect(); return [r.left + ${x} * state.scale, r.top + (500 - ${y}) * state.scale]; })()`); for (const [type, buttons] of [["mouseMoved", 0], ["mousePressed", 1], ["mouseReleased", 0]]) await page.cdp.send("Input.dispatchMouseEvent", { type, x: p[0], y: p[1], button: "left", buttons, clickCount: 1, modifiers: 8 }); await sleep(150); };
    const drawing = () => page.eval(`!document.getElementById("tg-area").hidden`);
    const blur = () => page.eval(`(document.activeElement.blur(), true)`);
    const ctrlZ = async () => { await blur(); await page.press("z", { ctrl: true }); await sleep(200); };
    const depth = () => page.eval(`history.undo.length`);
    const dots = () => page.eval(`document.querySelectorAll(".tk-pt:not(.aim)").length`);
    const total = async () => (await read()).l;
    const out3 = () => text("tg-area-out");
    const run = async (i, pts, side) => { for (const p of pts) await clickAt(i, ...p); await clickAt(i, ...pts[pts.length - 1]); if (side) await clickAt(i, ...side); };
    const loop = async (i, pts, side) => { for (const p of pts) await clickAt(i, ...p); await clickAt(i, ...pts[0]); await clickAt(i, ...side); };
    const begin = async (o) => {
      await page.eval(`(document.getElementById("tg-wall").open = true)`);
      for (const [k, v] of Object.entries({ name: "", th: "200", zone: "", floor: "", z0: "", z1: "", h: "", ...o })) await field("tg-w-" + k, v);
      await page.eval(`(document.getElementById("tg-w-floor").dispatchEvent(new Event("change")), true)`);
      await page.click("#tg-w-go");
      await sleep(300);
      await quiet();
    };

    await page.click("#tk-mode-tags");
    await quiet();
    // ---- W1, trang chưa có tỷ lệ
    await begin({ name: "V1", h: "3000" });
    expect(/chưa có tỷ lệ/.test(await toast()) && !(await drawing()), "W1 trang chưa có tỷ lệ thì chưa cho vẽ");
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
    expect((await read()).scales.length === 2, "đặt tỷ lệ hai trang");
    await page.eval(`(scrollToPage(0), true)`);
    await sleep(400);
    await field("tg-levels", "Tầng 1 = 0,000; sàn 0\nTầng 2 = 3,600; sàn 120\nTầng 3 = 7,200; sàn 150");
    await page.click("#tg-levels-save");
    await quiet();
    await page.clearToast();
    for (const [o, re, what] of [[{ h: "3000" }, /mã vách/, "thiếu mã"], [{ name: "V1", th: "20", h: "3000" }, /từ 50/, "bề dày theo cm"], [{ name: "V1" }, /chưa nhập chiều cao/, "thiếu chiều cao"], [{ name: "V1", z0: "0,000" }, /./, "mới có một cao độ"], [{ name: "V1", z0: "3,6", z1: "0,000" }, /./, "cao độ ngược"]]) {
      await begin(o);
      const said = await toast();
      expect(re.test(said) && !(await drawing()), `W1 ${what}: ${said}`);
    }
    const z = () => page.eval(`[document.getElementById("tg-w-z0").value, document.getElementById("tg-w-z1").value]`);
    await begin({ name: "V1", floor: "tầng 1", zone: "Trục A" });
    expect((await drawing()) && /0,000/.test((await z())[0]) && /3,600/.test((await z())[1]), `W1 cao độ lấy theo tầng: ${J(await z())} ${await text("tg-area-title")}`);
    await page.click("#tg-area-cancel");
    await quiet();
    await page.eval(`(() => { const f = document.getElementById("tg-w-floor"); f.value = "Tầng 2"; f.dispatchEvent(new Event("change")); })()`);
    const z2 = await z();
    await field("tg-w-h", "3000");
    expect(/3,600/.test(z2[0]) && /7,200/.test(z2[1]) && J(await z()) === J(["", ""]), `W1 đổi tầng thì đổi theo, gõ thẳng chiều cao thì bỏ số app điền: ${J(z2)} ${J(await z())}`);
    await begin({ name: "V1", floor: "Tầng 1", zone: "Trục A" });

    await page.click("#tg-area-cancel");
    await quiet();
    const lev = async (z1) => { await field("tg-levels", `Tầng 1 = ${z1}; sàn 0\nTầng 2 = 3,600; sàn 120\nTầng 3 = 7,200; sàn 150`); await page.click("#tg-levels-save"); await quiet(); await page.clearToast(); };
    await lev("-0,500");
    await page.click("#tg-w-go");
    await sleep(300);
    await quiet();
    expect(/0,500/.test((await z())[0]), `W1 sửa bảng cao độ tầng thì số app tự điền cũng đổi lúc bấm Vẽ: ${J(await z())}`);
    await page.click("#tg-area-cancel");
    await quiet();
    await lev("0,000");
    await page.click("#tg-w-go");
    await sleep(300);
    await quiet();

    // ---- W2, W3
    const undoLen = await depth();
    await page.clearToast();
    await clickAt(0, 100, 100, 1, 1);
    await clickAt(0, 350, 100, 1, 1);
    await page.eval(`(async () => { await saveDoc(); return true; })()`, { timeout: 30000 });
    expect(/chưa xong/.test(await toast()) && fs.readFileSync(file).equals(before), "W3 Lưu file khi đoạn vách đang dở: từ chối, file trên đĩa chưa bị ghi");
    await clickAt(0, 340, 250);
    expect(/lệch khỏi mép/.test(await toast()) && (await dots()) === 2, "W2 bấm nhầm sang mép bên kia giữa chừng: từ chối");
    await clickAt(0, 350, 250);
    await clickAt(0, 350, 250);
    expect((await dots()) === 3 && /mép bên kia/.test(await text("tg-status")), `W2 bấm lại điểm cuối thì hỏi mép bên kia: ${await text("tg-status")}`);
    await page.click("#tg-area-done");
    await sleep(150);
    expect(/Còn thiếu một cú bấm/.test(await toast()) && (await depth()) === undoLen, "W3 Xong khi chưa biết bên nào: từ chối");
    const hov = await page.eval(`(() => { const r = state.pageMetas[0].canvas.getBoundingClientRect(); return [r.left + 340 * state.scale, r.top + (500 - 200) * state.scale]; })()`);
    await ev("mouseMoved", ...hov, 0);
    await sleep(100);
    expect(/^M/i.test(await page.eval(`document.querySelector(".tk-ghost").getAttribute("d")`)), "W2 rê chuột thì tô thử thân vách");
    if (shot) await page.screenshot(path.join(shot, "wall-side.png"));
    await ctrlZ();
    expect(!/mép bên kia/.test(await text("tg-status")) && (await dots()) === 3 && (await depth()) === undoLen, "W3 Ctrl+Z lùi về trước lúc hết đoạn, tài liệu không bị hoàn tác");
    await page.click("#tg-area-end");
    await clickAt(0, 340, 250);
    const said = await toast();
    expect(/7,800 m theo tim/.test(said) && !/khác bề dày/.test(said) && /7,800 m\nMột mặt: 27,144 m²\nVán khuôn: hai mặt 54,288 m²/.test(await out3()), `W2 ${said} | ${await out3()}`);
    await ctrlZ(); await ctrlZ(); await ctrlZ(); await ctrlZ(); await ctrlZ();
    expect((await dots()) === 0 && (await drawing()) && !(await out3()), "W3 lùi hết từng bước");
    await run(0, [[100, 110], [340, 110], [340, 250]], [350, 250]);
    expect(/7,800 m theo tim/.test(await toast()), "W2 bấm theo mép trong vẫn 7,800");

    // ---- W4
    await run(0, [[100, 100], [350, 100]], [100, 110]);
    expect(/đè lên vách V1/.test(await toast()), "W4 vẽ đè lên đoạn vừa vẽ: không nhận");
    await blur();
    await page.press("Escape");
    await sleep(150);
    await page.click("#tg-area-done");
    await quiet();
    expect((await total()) === 5429 && (await depth()) === undoLen + 1, `W2 27,144 × 0,2 = 5,429, một bước hoàn tác: ${await total()}`);
    await page.clearToast();
    await begin({ name: "V8", th: "300", floor: "Tầng 1" });
    await run(0, [[420, 100], [550, 100]], [430, 110]);
    expect(/cách nhau 200 mm, khác bề dày đã khai 300/.test(await toast()), "W4 bề dày khai khác bản vẽ: nhận nhưng nhắc");
    await blur();
    await ctrlZ(); await ctrlZ(); await ctrlZ(); await ctrlZ();
    await run(0, [[100, 100], [350, 100]], [100, 110]);
    expect(/đè lên vách V1/.test(await toast()), "W4 đè lên vách của tag khác: không nhận");
    await page.click("#tg-area-cancel");
    await sleep(200);
    if (!(await page.eval(`document.getElementById("confirm-modal").hidden`))) await page.click("#confirm-ok");
    await quiet();

    // ---- W5
    await clickAt(0, 200, 100);
    expect(/^V1 · Trục A tr\. 1$/.test(await text("tg-form-title")) && /Trục A/.test(await text("tg-rows")), `W5 bấm lên mép thân vách thì chọn đúng vách: ${await text("tg-form-title")}`);
    const seen = await page.eval(`["tg-l-th","tg-l-dr","tg-l-z0","tg-l-h","tg-more-wall","tg-drop-wall","tg-l-sec","tg-l-s","tg-l-unit","tg-l-sched","tg-more-seg","tg-points","tg-more","tg-drop","tg-drop-area"].map(i => document.getElementById(i).hidden)`);
    expect(J(seen) === J([...Array(6).fill(false), ...Array(9).fill(true)]), `W5 ô của vách: ${J(seen)}`);
    await page.eval(`(document.getElementById("tg-vol-box").open = document.getElementById("tg-doors").open = true)`);
    for (const [v, re] of [["D1 x2", /Chưa biết kích thước cửa D1/], ["D1 90x220", /từ 100/], ["Cửa đi 900x2200", /Chưa hiểu/]]) {
      await page.clearToast();
      await field("tg-dr", v);
      await apply();
      const s = await toast();
      expect(re.test(s) && (await total()) === 5429, `W5 "${v}": ${s}`);
    }
    await field("tg-dr", "d1 900×2200 x2");
    await apply();
    expect((await total()) === 4637 && /− cửa 3,960 m²\) × 0,2 m = 4,637 m³/.test(await text("tg-vol")) && /hai mặt 46,368 m², má cửa và lanh tô 2,120 m²/.test(await text("tg-vol")), `W5 trừ hai cửa: ${await text("tg-vol")}`);
    expect((await page.eval(`document.getElementById("tg-dr").value`)) === "D1 900x2200 x2" && /D1V1 · Trục A · Tầng 1: 22/.test(await text("tg-door-use")), `W5 hiện lại dạng chuẩn, danh mục nói cửa nằm ở vách nào: ${await text("tg-door-use")}`);
    if (shot) await page.screenshot(path.join(shot, "wall-form.png"));

    // ---- W6
    await page.eval(`(scrollToPage(1), true)`);
    await sleep(500);
    await begin({ name: "V2", floor: "Tầng 1", zone: "Lõi thang" });
    await loop(1, [[430, 110], [540, 110], [540, 210], [430, 210]], [420, 220]);
    expect(/9,200 m theo tim/.test(await toast()), `W6 lõi kín bấm theo lòng trong, trang xoay 90: ${await out3()}`);
    await page.click("#tg-area-done");
    await quiet();
    expect((await total()) === 11040, `W6 4,637 + 6,403: ${await total()}`);
    await page.eval(`(document.getElementById("tg-vol-box").open = true)`);
    await field("tg-dr", "D1; S1 1000x1000 x1");
    await apply();
    // 32,016 − 1,98 − 1 = 29,036 × 0,2 = 5,8072
    expect((await total()) === 4637 + 5807, `W5 cửa đã biết thì chỉ gõ mã: ${await total()}`);
    const d0 = await depth();
    await field("tg-door-list", "D1 = 1000x2200\nS1 = 1000x1000\nD7 = 700x2100");
    await page.click("#tg-doors-save");
    await asking();
    await page.click("#confirm-ok");
    await quiet();
    // V1: 27,144 − 4,4 = 22,744 × 0,2 = 4,5488; V2: 32,016 − 2,2 − 1 = 28,816 × 0,2 = 5,7632
    expect((await total()) === 4549 + 5763 && (await depth()) === d0 + 1, `W5 đổi kích thước ở danh mục: hai vách cùng đổi, một bước hoàn tác: ${await total()}`);
    await page.clearToast();
    await field("tg-door-list", "D1 = 1000x2200");
    await page.click("#tg-doors-save");
    await sleep(200);
    expect(/chưa bỏ khỏi danh mục được: S1/.test(await toast()), "W5 bỏ loại cửa đang dùng: từ chối");
    await ctrlZ();
    await quiet();
    expect((await total()) === 4637 + 5807, `W5 Ctrl+Z trả lại cả hai vách: ${await total()}`);
    await page.eval(`(scrollToPage(1), true)`);
    await sleep(300);
    await clickAt(1, 480, 100);
    expect(/^V2/.test(await text("tg-form-title")), `W6 chọn V2 trên trang xoay: ${await text("tg-form-title")}`);
    await page.click("#tg-more-wall");
    await sleep(300);
    await quiet();
    await page.clearToast();
    await run(1, [[100, 100], [350, 100]], [100, 110]);
    await page.click("#tg-area-done");
    await quiet();
    // thêm 5 m × 3,48 × 0,2 = 3,48 ⇒ (32,016 + 17,4 − 2,98) × 0,2 = 9,2872
    expect((await total()) === 4637 + 9287, `W6 vẽ thêm đoạn 5 m: ${await total()}`);

    // ---- W7
    const xlsx = path.join(out, "kl.xlsx");
    app.dialogs.answer({ showSaveDialog: [{ canceled: false, filePath: xlsx }] });
    await page.click("#tg-xlsx");
    await sleep(500);
    if (!(await page.eval(`document.getElementById("confirm-modal").hidden`))) await page.click("#confirm-ok");
    for (let i = 0; i < 50 && !fs.existsSync(xlsx); i++) await sleep(200);
    await sleep(300);
    const py = path.join(__dirname, "..", "..", ".venv", "Scripts", "python.exe");
    const sheets = JSON.parse(execFileSync(py, ["-X", "utf8", "-c", "import sys,json,openpyxl;w=openpyxl.load_workbook(sys.argv[1]);print(json.dumps([[[c.value for c in r] for r in w[n].iter_rows()] for n in ('Vách','Cửa')]))", xlsx], { encoding: "utf8" }));
    const [w, d] = sheets.map((s) => s.slice(1, -1));
    const wantW = [["V1", "Trục A", "Tầng 1", 1, 1, "7,800", 7.8, 0.2, 3.48, 27.144, 3.96, 23.184, 46.368, 2.12, 4.637], ["V2", "Lõi thang", "Tầng 1", 2, 2, "9,200 + 5,000", 14.2, 0.2, 3.48, 49.416, 2.98, 46.436, 92.872, 1.66, 9.287]];
    expect(J(w.map((r) => J(r.slice(0, 15))).sort()) === J(wantW.map(J).sort()), `W7 Excel trang Vách: ${J(w)}`);
    expect(J(d) === J([["D1", 900, 2200, "V1", "Trục A", "Tầng 1", 1, 2, 3.96, 0.792], ["D1", 900, 2200, "V2", "Lõi thang", "Tầng 1", 2, 1, 1.98, 0.396], ["S1", 1000, 1000, "V2", "Lõi thang", "Tầng 1", 2, 1, 1, 0.2]]), `W7 Excel trang Cửa: ${J(d)}`);
    await clickAt(1, 200, 100);
    await clickAt(1, 200, 100);
    await page.click("#tg-drop-wall");
    await quiet();
    const left = await total();
    expect(/V2 vẫn đang trừ cửa: D1 900x2200 x1; S1 1000x1000 x1/.test(await toast()), "W6 bỏ đoạn vách thì nhắc cửa vẫn còn trừ");
    expect(left === 4637 + 5807 || left === 4637 + 2884, `W6 bỏ một đoạn vách: ${left}`);
    await ctrlZ();
    await quiet();
    await page.clearToast();
    await page.eval(`(async () => { await saveDoc(); return true; })()`, { timeout: 30000 });
    const disk = Store.read(await PDFDocument.load(fs.readFileSync(file)));
    expect(Core.concrete(disk.tags).l === 13924 && !disk.unread.length, `W7 đọc lại từ đĩa: ${Core.concrete(disk.tags).l}`);
    await app.openPdf(fs.readFileSync(file), "mo-lai.pdf");
    await page.eval(`(document.getElementById("tk-panel").hidden && document.getElementById("btn-takeoff").click(), true)`);
    await page.click("#tk-mode-tags").catch(() => 0);
    await quiet();
    expect(/13,924 m³/.test(await text("tg-concrete")), `W7 mở lại: ${await text("tg-concrete")}`);
    if (shot) await page.screenshot(path.join(shot, "wall-saved.png"));
    await page.eval(`(I18N.setLang("en"), true)`);
    await begin({ name: "V9", floor: "F9", h: "3000" });
    await run(0, [[420, 100], [550, 100]], [430, 110]);
    await clickAt(0, 420, 220);
    const VN = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
    const en = await page.eval(`(document.querySelectorAll("#tk-saved details").forEach(d => d.open = true), document.getElementById("tk-saved").innerText)`);
    const bad = en.replace(/[Tt]ầng \d|Trục A|Lõi thang|Sàn|Vách/g, "").split("\n").filter((l) => VN.test(l));
    expect(!bad.length, `W7 tiếng Anh sạch chữ Việt: ${bad.join(" | ")}`);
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
