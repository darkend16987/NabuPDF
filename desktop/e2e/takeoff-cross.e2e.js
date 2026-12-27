"use strict";

// BI-161 — BẮT GIAO ĐIỂM HAI NÉT, trong app Electron THẬT, chuột thật, sidecar chạy từ mã nguồn.
//
// Bản vẽ tự dựng, 20 mm thật trên một point. Mọi điểm phải bấm đều là chỗ hai nét cắt nhau, KHÔNG có đầu nét nào ở đó:
//   đường kích thước chạy quá vạch gióng: 360 pt = 7200 mm, 200 pt = 4000 mm
//   bốn trục cắt nhau quanh sàn 300×300 pt = 6 × 6 m, dày 120 ⇒ 36 × 0,12 = 4,320 m³
//
//   G1  đặt tỷ lệ bằng giao của đường kích thước và vạch gióng (trang thường, trang xoay 90): đúng 20 mm/pt, ghi là có bắt điểm
//   G2  sàn: bấm lệch vẫn vào đúng bốn giao điểm, không góc nào màu cam; trang xoay 90 cùng con số
//   G3  dầm bắt giao điểm: nhịp 6,000 m
//   G4  vách: bấm mép bên kia thì KHÔNG bắt giao điểm trên đường gốc, nên thân nằm đúng bên đã bấm
//   G5  hai giao điểm sát nhau: hỏi lại; chọn lớp thì chỉ bắt giao điểm của các nét trong lớp đó
//
// Chạy:  cd desktop ; node e2e/takeoff-cross.e2e.js     (hoặc: npm run e2e -- takeoff-cross)

const fs = require("fs");
const os = require("os");
const path = require("path");
const { PDFDocument, PDFName, PDFString, PDFOperator, degrees, rgb } = require("pdf-lib");
const { launch } = require("./lib/app-driver");

const failures = [];
const expect = (cond, msg) => {
  console.log(`  ${cond ? "ok  " : "SAI "} ${msg}`);
  if (!cond) failures.push(msg);
};
const J = (x) => JSON.stringify(x);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const SLAB = box(100, 100, 400, 400);

async function fixture() {
  const doc = await PDFDocument.create();
  const sheet = (rot) => {
    const p = doc.addPage([700, 500]);
    p.setRotation(degrees(rot));
    const line = (x0, y0, x1, y1) => p.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 0.5, color: rgb(0, 0, 0) });
    line(85, 450, 475, 450); // đường kích thước 7200, vạch gióng ở x = 100 và 460
    line(100, 435, 100, 465);
    line(460, 435, 460, 465);
    line(560, 185, 560, 415); // 4000, vạch gióng ở y = 200 và 400
    line(545, 200, 575, 200);
    line(545, 400, 575, 400);
    return { p, line };
  };
  const axes = (line) => {
    for (const v of [100, 400]) (line(v, 75, v, 425), line(75, v, 425, v));
  };
  for (const rot of [0, 90]) {
    const { line } = sheet(rot);
    axes(line);
    if (!rot) line(250, 80, 250, 120); // cắt đường gốc của vách ở (250, 100)
  }
  // Trang 3: lớp tường cắt nhau ở (100, 100) và (400, 100); lớp trục chạy song song, lệch 1,5 pt.
  const { p, line } = sheet(0);
  const refs = ["A3|KT-Tuong", "A3|KT-Truc"].map((n) => doc.context.register(doc.context.obj({ Type: "OCG", Name: PDFString.of(n) })));
  doc.catalog.set(PDFName.of("OCProperties"), doc.context.obj({ OCGs: refs, D: { Order: refs, ON: refs } }));
  p.node.normalizedEntries().Resources.set(PDFName.of("Properties"), doc.context.obj({ L0: refs[0], L1: refs[1] }));
  const on = (i, draw) => {
    p.pushOperators(PDFOperator.of("BDC", [PDFName.of("OC"), PDFName.of("L" + i)]));
    draw();
    p.pushOperators(PDFOperator.of("EMC"));
  };
  on(0, () => axes(line));
  on(1, () => (line(101.5, 60, 101.5, 440), line(401.5, 60, 401.5, 440)));
  return Buffer.from(await doc.save());
}

(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-cross-"));
  const file = path.join(out, "ban-ve.pdf");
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
    const dots = () => page.eval(`document.querySelectorAll(".tk-pt:not(.aim)").length`);
    const total = async () => (await read()).l;

    await page.click("#tk-mode-tags");
    await quiet();
    for (const i of [0, 1, 2]) {
      await page.eval(`(scrollToPage(${i}), document.getElementById("tg-scale").open = true)`);
      await sleep(400);
      await page.click("#tg-cal-start");
      await quiet();
      for (const p of [[100, 450], [460, 450], [560, 400], [560, 200]]) await clickAt(i, ...p, 1.5, 1);
      await field("tg-cal-a", "7200");
      await field("tg-cal-b", "4000");
      await page.click("#tg-cal-save");
      await quiet();
    }
    expect(J((await read()).scales) === J([[1, 20, true], [2, 20, true], [3, 20, true]]), `G1 tỷ lệ lấy từ giao điểm: ${J((await read()).scales)}`);
    await page.clearToast();

    // ---- G3, G4: trước khi vẽ sàn, để góc sàn đã vẽ không thành điểm bắt thay cho giao điểm
    const leave = async () => {
      await page.click("#tg-area-cancel");
      await sleep(200);
      if (!(await page.eval(`document.getElementById("confirm-modal").hidden`))) await page.click("#confirm-ok");
      await quiet();
    };
    const open = async (id, go, set) => {
      await page.eval(`(document.getElementById(${J(id)}).open = true)`);
      for (const [k, v] of Object.entries(set)) await field(k, v);
      await page.clearToast();
      await page.click(go);
      await sleep(300);
      await quiet();
    };
    await page.eval(`(scrollToPage(0), true)`);
    await sleep(400);
    await open("tg-beam", "#tg-b-go", { "tg-b-name": "D1", "tg-b-sec": "220x450", "tg-b-floor": "Tầng 2", "tg-b-s": "120" });
    await clickAt(0, 100, 400, 1.5, 1);
    await clickAt(0, 400, 400, -1, 1.5);
    expect(/6,000 m/.test(await toast()) && !/không bắt được/.test(await text("tg-area-out")), `G3 nhịp dầm giữa hai giao điểm: ${await text("tg-area-out")}`);
    await leave();

    // ---- G4
    await open("tg-wall", "#tg-w-go", { "tg-w-name": "V1", "tg-w-th": "220", "tg-w-h": "3000", "tg-w-floor": "Tầng 2" });
    await clickAt(0, 100, 100, 1.5, 1);
    await clickAt(0, 400, 100, -1, 1.5);
    await clickAt(0, 400, 100);
    expect((await dots()) === 2 && !/màu cam/.test(await text("tg-area-out")), `G4 hai đầu vách bắt vào giao điểm: ${await text("tg-area-out")}`);
    const body = async (dy) => {
      await clickAt(0, 250, 100, 1, dy); // giao điểm (250, 100) của đường gốc nằm trong bán kính bắt điểm
      const y = await page.eval(`[...document.querySelectorAll(".tk-layer path")].map((p) => ((p.getAttribute("d") || "").match(/-?[\\d.]+ -?[\\d.]+/g) || []).map((q) => +q.split(" ")[1])).map((v) => [Math.min(...v), Math.max(...v)].map(Math.round)).filter(([a, b]) => b - a > 5 && b - a < 60)`);
      await page.eval(`(document.activeElement.blur(), true)`);
      await page.press("z", { ctrl: true });
      await sleep(200);
      return y;
    };
    const [up, down] = [await body(-5), await body(5)];
    expect(J([up, down]) === J([[[389, 400]], [[400, 411]]]), `G4 thân vách nằm đúng bên đã bấm, cách đường gốc 5 pt: ${J([up, down])}`);
    await leave();

    // ---- G2
    for (const i of [0, 1]) {
      await page.eval(`(scrollToPage(${i}), true)`);
      await sleep(400);
      await begin("S" + (i + 1), "120", "Tầng 2");
      await outline(i, SLAB);
      expect((await dots()) === 4 && !/màu cam/.test(await text("tg-area-out")), `G2 trang ${i + 1}: bốn góc đều bắt được: ${await text("tg-area-out")}`);
      await clickAt(i, ...SLAB[0]);
      expect(/^bao 36,000 m², chu vi 24,000 m$/.test(await text("tg-area-out")), `G2 trang ${i + 1}: ${await text("tg-area-out")}`);
      await page.click("#tg-area-done");
      await quiet();
    }
    expect((await total()) === 8640, `G2 hai sàn 2 × 4,320: ${await total()}`);

    // ---- G5
    await page.eval(`(scrollToPage(2), true)`);
    await sleep(400);
    await begin("S3", "120", "Tầng 3");
    await page.clearToast();
    await clickAt(2, 100, 100, 0.75, 0);
    expect(/nhiều đầu nét hoặc giao điểm sát nhau.*chọn đúng lớp/.test(await toast()) && (await dots()) === 0, "G5 hai giao điểm cách 1,5 pt: hỏi lại, không chọn hộ");
    await page.eval(`(() => { const s = document.getElementById("tg-layer"); s.value = "KT-Tuong"; s.dispatchEvent(new Event("change")); return true; })()`);
    for (const p of SLAB) await clickAt(2, ...p, 0.75, 0);
    const own = await text("tg-area-out"); // mọi cú bấm lệch cùng một phía nên hình vẫn đúng 6 × 6 m dù không bắt được gì: phải xem cả màu
    await clickAt(2, ...SLAB[0]);
    expect(!/màu cam/.test(own) && /^bao 36,000 m², chu vi 24,000 m$/.test(await text("tg-area-out")), `G5 chọn lớp tường: cùng cú bấm đó vào đúng giao điểm của tường: ${await text("tg-area-out")}`);
    await leave();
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
