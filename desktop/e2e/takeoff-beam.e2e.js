"use strict";

// BI-155 — ĐO DẦM bằng cách bấm hai đầu từng nhịp, trong app Electron THẬT, chuột và phím thật.
//
// Bản vẽ tự dựng, 20 mm thật trên một point; dầm rộng 220 mm = 11 pt. Đáp án tính tay, dày sàn 120:
//   D2-1 220x450, nhịp 252 pt = 5,040 m            ⇒ 5,04 × 0,22 × 0,33 = 0,365904 → 0,366
//   D2-3 220x350 gác vào D2-1, 176,5 pt = 3,530 m  ⇒ 3,53 × 0,22 × 0,23 = 0,178618 → 0,179
//   D2-9 220x450, 13,25 pt = 0,265 m, bấm chéo     ⇒ 0,265 × 0,22 × 0,33 = 0,019239 → 0,019
//
//   B1  thiếu mã, tiết diện cm, dày sàn, hoặc trang chưa có tỷ lệ thì chưa cho vẽ; dày sàn tự lấy theo tầng đã khai
//   B2  hai cú bấm là một nhịp; bấm lệch vẫn vào đúng đầu nét; bấm sang mép kia thì kéo thẳng, thấy trước lúc rê chuột
//   B3  Ctrl+Z lùi từng bước chứ không hoàn tác tài liệu; mới có một đầu thì Xong và Lưu file đều từ chối; Esc bỏ
//   B4  chồng lên dầm đã vẽ thì không nhận; cắt ngang thì nhận nhưng nhắc, và còn nhắc trong bảng
//   B5  ghi một lần, một bước hoàn tác; ô của dầm; ván khuôn
//   B6  trang /Rotate 90 ra cùng con số; vẽ thêm nhịp; bỏ nhịp
//   B7  Excel trang Dầm; lưu, mở lại; tiếng Anh sạch
//
// Chạy:  cd desktop ; node e2e/takeoff-beam.e2e.js     (hoặc: npm run e2e -- takeoff-beam)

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
/** Mép dầm trên bản vẽ: mỗi mép là một nét riêng, dừng ở mặt cột hoặc mặt dầm kia. */
const EDGES = [
  [100, 100, 352, 100], [100, 111, 352, 111], // D2-1
  [200, 111, 200, 287.5], [211, 111, 211, 287.5], // D2-3
  [450, 200, 463.25, 200], [450, 211, 463.25, 211], // D2-9
  [300, 60, 300, 160], // nét cắt ngang D2-1
];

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
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-beam-"));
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
    const span = async (i, a, b) => { await clickAt(i, ...a, 1, -1); await clickAt(i, ...b, -1, 1); };
    const begin = async (name, sec, s, floor) => {
      await page.eval(`(document.getElementById("tg-beam").open = true)`);
      await field("tg-b-name", name); await field("tg-b-sec", sec); await field("tg-b-floor", floor); await field("tg-b-s", s);
      await page.eval(`(document.getElementById("tg-b-floor").dispatchEvent(new Event("change")), true)`);
      await page.click("#tg-b-go");
      await sleep(300);
      await quiet();
    };
    const drawing = () => page.eval(`!document.getElementById("tg-area").hidden`);
    const blur = () => page.eval(`(document.activeElement.blur(), true)`);
    const ctrlZ = async () => { await blur(); await page.press("z", { ctrl: true }); await sleep(200); };
    const depth = () => page.eval(`history.undo.length`);
    const dots = () => page.eval(`document.querySelectorAll(".tk-pt:not(.aim)").length`);
    const total = async () => (await read()).l;

    await page.click("#tk-mode-tags");
    await quiet();
    // ---- B1, trang chưa có tỷ lệ
    await begin("D2-1", "220x450", "120", "Tầng 2");
    expect(/chưa có tỷ lệ/.test(await toast()) && !(await drawing()), "B1 trang chưa có tỷ lệ thì chưa cho vẽ");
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

    // ---- B1
    await page.eval(`(scrollToPage(0), true)`);
    await sleep(400);
    await field("tg-levels", "Tầng 2 = 3,600; sàn 120\nTầng 3 = 6,900; sàn 150");
    await page.click("#tg-levels-save");
    await quiet();
    await page.clearToast();
    for (const [args, re, what] of [[["", "220x450", "120", "Tầng 2"], /mã dầm/, "thiếu mã"], [["D2-1", "22x45", "120", "Tầng 2"], /220x450/, "tiết diện theo cm: gợi ý số mm"], [["D2-1", "D400", "120", "Tầng 2"], /rộng x cao/, "tiết diện tròn"], [["D2-1", "220x450", "", "Tầng 7"], /chiều dày sàn/, "thiếu dày sàn"], [["D2-1", "220x450", "12", "Tầng 2"], /từ 50/, "dày sàn theo cm"], [["D2-1", "220x450", "450", "Tầng 2"], /nhỏ hơn/, "sàn dày bằng dầm"]]) {
      await begin(...args);
      const said = await toast();
      expect(re.test(said) && !(await drawing()), `B1 ${what}: ${said}`);
    }
    await begin("D2-1", "220x450", "", "tầng 2");
    expect((await drawing()) && (await page.eval(`document.getElementById("tg-b-s").value`)) === "120" && /220x450/.test(await text("tg-area-title")), `B1 dày sàn lấy theo cao độ tầng đã khai: ${await text("tg-area-title")}`);
    expect(await page.eval(`document.getElementById("tg-area-close").hidden`), "B1 vẽ dầm thì không có nút Khép hình");

    await page.click("#tg-area-cancel");
    await quiet();
    const refill = async (floor) => page.eval(`(() => { const f = document.getElementById("tg-b-floor"), s = document.getElementById("tg-b-s"); f.value = ${J(floor)}; f.dispatchEvent(new Event("change")); return s.value; })()`);
    const auto = [await refill("Tầng 3"), await refill("Tầng 9"), await refill("Tầng 2")];
    await field("tg-b-s", "130");
    auto.push(await refill("Tầng 3"));
    expect(J(auto) === J(["150", "", "120", "130"]), `B1 đổi tầng thì dày sàn app tự điền đổi theo, số tự gõ thì để yên: ${J(auto)}`);
    await begin("D2-1", "220x450", "120", "tầng 2");

    // ---- B2, B3
    const undoLen = await depth();
    await page.clearToast();
    await clickAt(0, 100, 111, 2, -1);
    await page.eval(`(async () => { await saveDoc(); return true; })()`, { timeout: 30000 });
    expect(/mới có một đầu/.test(await toast()) && fs.readFileSync(file).equals(before), "B3 Lưu file khi nhịp mới có một đầu: từ chối, file trên đĩa chưa bị ghi");
    // Rê chuột tới đầu của mép BÊN KIA (352, 100): dấu phải nằm sẵn ở chỗ đã kéo thẳng (352, 111).
    const at = await page.eval(`(() => { const r = state.pageMetas[0].canvas.getBoundingClientRect(), [x, y] = state.pageMetas[0].page.getViewport({ scale: 1 }).convertToViewportPoint(352, 100); return [r.left + (x - 2) * state.scale, r.top + (y + 1) * state.scale]; })()`);
    await ev("mouseMoved", at[0], at[1], 0);
    await sleep(100);
    const hov = await page.eval(`(() => { const n = document.querySelector(".tk-pt.aim"); return [parseFloat(n.style.left) / state.scale, 500 - parseFloat(n.style.top) / state.scale, n.classList.contains("loose")].map(v => typeof v === "number" ? Math.round(v * 100) / 100 : v); })()`);
    expect(J(hov) === J([352, 111, false]), `B2 rê sang mép bên kia: dấu đã nằm ở chỗ kéo thẳng: ${J(hov)}`);
    await clickAt(0, 352, 100, -2, 1);
    const said = await toast();
    expect(/5,040 m, đã kéo thẳng/.test(said) && /^1 nhịp: 5,040 m\nVán khuôn: thành 3,326 m², đáy 1,109 m²$/.test(await text("tg-area-out")), `B2 ${said} ${await text("tg-area-out")}`);
    await ctrlZ();
    expect((await dots()) === 0 && (await drawing()) && (await depth()) === undoLen, "B3 Ctrl+Z bỏ cả nhịp vừa vẽ, tài liệu không bị hoàn tác");
    await clickAt(0, 100, 111);
    await blur();
    await page.press("Escape");
    await sleep(150);
    expect((await dots()) === 0 && (await drawing()), "B3 Esc bỏ nhịp đang dở, vẫn đang vẽ");
    await span(0, [100, 111], [352, 111]);
    expect(/^Nhịp 5,040 m\.$/.test(await toast()), "B2 bấm cùng một mép thì không kéo thẳng");

    // ---- B4
    await span(0, [100, 100], [352, 100]);
    expect(/sát song song/.test(await toast()), "B4 vẽ lại theo mép bên kia: nhận nhưng nhắc");
    await ctrlZ();
    await span(0, [352, 111], [100, 111]);
    expect(/chồng lên dầm D2-1/.test(await toast()), "B4 vẽ đè đúng chỗ cũ: không nhận");
    await blur();
    await page.press("Escape");
    await sleep(150);
    if (shot) await page.screenshot(path.join(shot, "beam-draw.png"));

    // ---- B5
    await page.click("#tg-area-done");
    await quiet();
    expect((await total()) === 366 && (await depth()) === undoLen + 1, `B5 ghi một lần: ${await total()}, thêm ${(await depth()) - undoLen} bước hoàn tác`);
    expect(/tổng dài 5,040 m × 0,22 m × \(0,45 − 0,12\) m = 0,366 m³/.test(await text("tg-vol")), `B5 cách ra con số: ${await text("tg-vol")}`);
    const seen = await page.eval(`["tg-l-sec","tg-l-s","tg-more-seg","tg-drop-seg","tg-l-h","tg-l-z0","tg-l-unit","tg-l-sched","tg-from-label","tg-points","tg-more"].map(i => document.getElementById(i).hidden)`);
    expect(J([...seen.slice(0, 3), ...seen.slice(4)]) === J([false, false, false, true, true, true, true, true, true, true]), `B5 ô của dầm: ${J(seen)}`);
    await page.clearToast();
    await begin("D2-3", "220x350", "120", "Tầng 2");
    await span(0, [200, 111], [200, 287.5]);
    expect(/^Nhịp 3,530 m\.$/.test(await toast()), "B4 dầm phụ gác vào mặt dầm chính: không nhắc gì");
    await span(0, [450, 200], [463.25, 211]);
    expect(/0,265 m, đã kéo thẳng/.test(await toast()), "B2 nhịp 265 mm bấm chéo vẫn ra 0,265");
    await ctrlZ();
    await clickAt(0, 450, 200);
    await shiftAt(463.25, 211);
    expect(/^Nhịp 0,344 m\.$/.test(await toast()), "B2 giữ Shift thì không kéo thẳng: √(265² + 220²) = 344");
    await ctrlZ();
    await page.click("#tg-area-done");
    await quiet();
    expect((await total()) === 545, `B5 366 + 179: ${await total()}`);
    await page.clearToast();
    await begin("D2-7", "220x450", "120", "Tầng 2");
    await span(0, [300, 60], [300, 160]);
    expect(/lấn vào dầm D2-1/.test(await toast()), "B4 cắt ngang dầm khác: nhận nhưng nhắc");
    await page.click("#tg-area-done");
    await quiet();
    expect(/lấn vào nhau[^:]*: D2-7 – D2-1 tr\. 1$/.test(await text("tg-warn")), `B4 bảng còn nhắc: ${await text("tg-warn")}`);
    if (shot) await page.screenshot(path.join(shot, "beam-saved.png"));
    await ctrlZ();
    await quiet();
    expect((await total()) === 545 && !(await text("tg-warn")), `B5 Ctrl+Z: ${await total()}`);
    await clickAt(0, 150, 111);
    expect(/^D2-1/.test(await text("tg-form-title")), `B5 bấm lên nét dầm thì chọn đúng dầm: ${await text("tg-form-title")}`);
    await page.clearToast();
    await field("tg-sec", "D400");
    await page.click("#tg-apply");
    await quiet();
    expect(/rộng x cao/.test(await toast()) && (await total()) === 545, "B5 sửa tiết diện dầm thành tròn: từ chối");
    await field("tg-sec", "220x500");
    await page.click("#tg-apply");
    await quiet();
    expect((await total()) === 421 + 179, `B5 sửa thành 220x500: 5,04 × 0,22 × 0,38 = 0,421: ${await total()}`);
    await ctrlZ();
    await quiet();

    // ---- B6
    await page.eval(`(scrollToPage(1), true)`);
    await sleep(500);
    await begin("D3-1", "220x450", "120", "Tầng 3");
    await span(1, [100, 111], [352, 111]);
    await page.click("#tg-area-done");
    await quiet();
    expect((await total()) === 911, `B6 trang xoay 90 thêm 0,366: ${await total()}`);
    await page.click("#tg-more-seg");
    await sleep(300);
    await quiet();
    await span(1, [450, 200], [463.25, 211]);
    await page.click("#tg-area-done");
    await quiet();
    expect((await total()) === 930, `B6 thêm nhịp 0,265: 5,305 × 0,22 × 0,33 = 0,385143: ${await total()}`);
    await clickAt(1, 456, 200);
    await clickAt(1, 456, 211);
    expect(/2\/2/.test(await text("tg-pos")) && !(await page.eval(`document.getElementById("tg-drop-seg").hidden`)), `B6 chọn đúng nhịp vừa thêm: ${await text("tg-pos")}`);

    await page.eval(`(document.getElementById("tg-warn").scrollIntoView(), true)`);
    expect(/khác với sàn.*D3-1 tr\. 2 \(120\)/.test(await text("tg-warn")), `B6 tầng 3 khai sàn 150 mà dầm trừ 120: ${await text("tg-warn")}`);

    // ---- B7
    const xlsx = path.join(out, "kl.xlsx");
    app.dialogs.answer({ showSaveDialog: [{ canceled: false, filePath: xlsx }] });
    await page.click("#tg-xlsx");
    await sleep(500);
    if (!(await page.eval(`document.getElementById("confirm-modal").hidden`))) await page.click("#confirm-ok");
    for (let i = 0; i < 50 && !fs.existsSync(xlsx); i++) await sleep(200);
    await sleep(300);
    const py = path.join(__dirname, "..", "..", ".venv", "Scripts", "python.exe");
    const rows = JSON.parse(execFileSync(py, ["-X", "utf8", "-c", "import sys,json,openpyxl;w=openpyxl.load_workbook(sys.argv[1]);print(json.dumps([[c.value for c in r] for r in w['Dầm'].iter_rows()]))", xlsx], { encoding: "utf8" }));
    const got = rows.slice(1, -1).map((r) => r.slice(0, 11));
    const want = [["D2-1", "tầng 2", 1, 1, "5,040", 5.04, 0.22, 0.33, 3.326, 1.109, 0.366], ["D2-3", "Tầng 2", 1, 1, "3,530", 3.53, 0.22, 0.23, 1.624, 0.777, 0.179], ["D3-1", "Tầng 3", 2, 2, "5,040 + 0,265", 5.305, 0.22, 0.33, 3.501, 1.167, 0.385]];
    expect(J(got.map(J).sort()) === J(want.map(J).sort()), `B7 Excel trang Dầm: ${J(got)}`);
    await page.click("#tg-drop-seg");
    await quiet();
    expect((await total()) === 911, `B6 bỏ nhịp vừa thêm: ${await total()}`);
    await page.clearToast();
    await page.eval(`(async () => { await saveDoc(); return true; })()`, { timeout: 30000 });
    const d = Store.read(await PDFDocument.load(fs.readFileSync(file)));
    expect(Core.concrete(d.tags).l === 911 && !d.unread.length, `B7 đọc lại từ đĩa: ${Core.concrete(d.tags).l}`);
    await app.openPdf(fs.readFileSync(file), "mo-lai.pdf");
    await page.eval(`(document.getElementById("tk-panel").hidden && document.getElementById("btn-takeoff").click(), true)`);
    await page.click("#tk-mode-tags").catch(() => 0);
    await quiet();
    expect(/0,911 m³/.test(await text("tg-concrete")), `B7 mở lại: ${await text("tg-concrete")}`);
    await page.eval(`(I18N.setLang("en"), true)`);
    await begin("D9", "220x450", "150", "F9");
    await span(0, [450, 200], [463.25, 200]);
    await clickAt(0, 100, 100);
    const en = await page.eval(`(document.querySelectorAll("#tk-saved details").forEach(d => d.open = true), document.getElementById("tk-saved").innerText.replace(/[Tt]ầng \\d/g, "").replace(/Sàn|Dầm/g, ""))`);
    expect(!/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(en), `B7 tiếng Anh sạch chữ Việt: ${en.split("\n").filter((l) => /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(l)).join(" | ")}`);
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
