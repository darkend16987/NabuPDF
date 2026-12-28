"use strict";

// BI-157 — ĐO TƯỜNG XÂY: vẽ như vách, ra khối xây riêng khỏi bê tông. App Electron THẬT, chuột và phím thật.
//
// Bản vẽ tự dựng, 20 mm thật trên một point. Đáp án tính tay:
//   T220  dài 5,04 dưới dầm 450: cao 3,6 − 0,45 = 3,15; một mặt 15,876 m² × 0,22 = 3,4927 → 3,493 m³
//         trừ D2 900x2700, S2 1800x600 (3,51 m²): 12,366 × 0,22 = 2,7205 → 2,721
//         trừ thêm LT 1300x100 x2, BT 200x3150, GT 5040x70 (1,2428 m²): 11,1232 × 0,22 = 2,4471 → 2,447
//   V1    vách bê tông 4 m × (3,6 − 0,12) × 0,2 = 2,784 m³
//   T221  trên trang xoay 90, dài 3,31 dưới sàn 120: 3,31 × 3,48 × 0,22 = 2,5341 → 2,534
//
//   X1  thiếu mã, bề dày, dầm hoặc sàn phía trên thì chưa cho vẽ; gợi ý lấy từ bảng cao độ tầng
//   X2  vẽ, trừ cửa, trừ bê tông trong tường; ô của tường đúng chữ
//   X3  hai tổng riêng: thêm tường thì tổng bê tông không đổi
//   X4  đè tường khác thì từ chối; lấn vách bê tông thì nhận và nhắc
//   X5  đổi "phía trên", gõ sai thì nói đúng câu của tường; vẽ thêm đoạn; trang xoay
//   X7  trang có lớp CAD: gạch chéo chạm dày trên mép tường; chọn lớp tường thì bắt trúng góc, mặc định vẫn bắt mọi nét
//   X8  bê tông lanh tô, bổ trụ, giằng: tách riêng hay cộng vào tổng (BI-163)
//   X9  trát: các mặt, chiều cao trát trong, má cửa (BI-164)
//   X6  bảng trên PDF, Excel, lưu, mở lại; tiếng Anh sạch
//
// Chạy:  cd desktop ; node e2e/takeoff-brick.e2e.js     (hoặc: npm run e2e -- takeoff-brick)

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { PDFDocument, PDFName, PDFOperator, PDFString, degrees, rgb } = require("pdf-lib");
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
/** Nét trên bản vẽ, hệ gốc của trang (y hướng lên): hai tường 220 = 11 pt hai bên một vách 200 = 10 pt. */
const BOXES = [[100, 100, 352, 111], [352, 60, 362, 260], [362, 100, 527.5, 111]];

async function fixture() {
  const doc = await PDFDocument.create();
  for (const rot of [0, 90]) {
    const p = doc.addPage([700, 500]);
    p.setRotation(degrees(rot));
    const line = (x0, y0, x1, y1) => p.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 0.5, color: rgb(0, 0, 0) });
    for (const [x0, y0, x1, y1] of BOXES) (line(x0, y0, x1, y0), line(x1, y0, x1, y1), line(x1, y1, x0, y1), line(x0, y1, x0, y0));
    line(100, 450, 460, 450); // 7200 mm
    line(560, 400, 560, 200); // 4000 mm
  }
  // Trang 3: cùng tường T220, mỗi nét nằm ở lớp của nó. Gạch chéo cách nhau 2 pt, đầu nét rơi đúng trên hai mép tường.
  const p = doc.addPage([700, 500]);
  const line = (x0, y0, x1, y1) => p.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 0.5 });
  const refs = ["A3|KT-Tuong", "A3|KT-Hatch"].map((n) => doc.context.register(doc.context.obj({ Type: "OCG", Name: PDFString.of(n) })));
  doc.catalog.set(PDFName.of("OCProperties"), doc.context.obj({ OCGs: refs, D: { Order: refs, ON: refs } }));
  p.node.normalizedEntries().Resources.set(PDFName.of("Properties"), doc.context.obj({ L0: refs[0], L1: refs[1] }));
  const on = (i, draw) => {
    p.pushOperators(PDFOperator.of("BDC", [PDFName.of("OC"), PDFName.of("L" + i)]));
    draw();
    p.pushOperators(PDFOperator.of("EMC"));
  };
  on(0, () => { const [x0, y0, x1, y1] = BOXES[0]; (line(x0, y0, x1, y0), line(x1, y0, x1, y1), line(x1, y1, x0, y1), line(x0, y1, x0, y0)); });
  on(1, () => { for (let x = 101; x + 11 < 352; x += 2) line(x, 100, x + 11, 111); });
  line(100, 450, 460, 450);
  line(560, 400, 560, 200);
  return Buffer.from(await doc.save());
}

(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-brick-"));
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
    const toast = async () => { const t = (await page.toast()).text; await page.clearToast(); return t; };
    const drawing = () => page.eval(`!document.getElementById("tg-area").hidden`);
    const blur = () => page.eval(`(document.activeElement.blur(), true)`);
    const ctrlZ = async () => { await blur(); await page.press("z", { ctrl: true }); await sleep(200); };
    const depth = () => page.eval(`history.undo.length`);
    const total = async () => (await read()).l;
    const out3 = () => text("tg-area-out");
    const run = async (i, pts, side) => { for (const p of pts) await clickAt(i, ...p); await clickAt(i, ...pts[pts.length - 1]); if (side) await clickAt(i, ...side); };
    const begin = async (pre, o) => {
      await page.eval(`(document.getElementById(${J(pre === "tg-x-" ? "tg-brick" : "tg-wall")}).open = true)`);
      for (const [k, v] of Object.entries({ name: "", th: pre === "tg-x-" ? "220" : "200", zone: "", floor: "", z0: "", z1: "", h: "", ...(pre === "tg-x-" ? { mat: "", s: "" } : null), ...o })) await field(pre + k, v);
      await page.eval(`(document.getElementById(${J(pre + "floor")}).dispatchEvent(new Event("change")), true)`);
      await page.click("#" + pre + "go");
      await sleep(300);
      await quiet();
    };
    const brick = (o) => begin("tg-x-", o);
    const mas = () => page.eval(`(async () => (TakeoffCore.masonry(TakeoffStore.read(await PDFLib.PDFDocument.load(state.bytes)).tags) || {}).l)()`);

    await page.click("#tk-mode-tags");
    await quiet();
    for (const i of [0, 1, 2]) {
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
    await page.eval(`(scrollToPage(0), true)`);
    await sleep(400);
    await field("tg-levels", "Tầng 1 = 0,000; sàn 0\nTầng 2 = 3,600; sàn 120; dầm 450\nTầng 3 = 7,200; sàn 150");
    await page.click("#tg-levels-save");
    await quiet();
    await page.clearToast();
    expect(await page.eval(`document.getElementById("tg-masonry").hidden`), "chưa có tường thì không có dòng Tường xây");

    // ---- X1
    for (const [o, re, what] of [[{ floor: "Tầng 1", s: "450" }, /mã tường/, "thiếu mã"], [{ name: "T220", th: "22", floor: "Tầng 1" }, /từ 50/, "bề dày theo cm"], [{ name: "T220", floor: "Tầng 1" }, /ngay trên tường/, "có cao độ mà chưa nói phía trên là gì"], [{ name: "T220", floor: "Tầng 1", s: "45" }, /ngay trên tường/, "phía trên gõ theo cm"], [{ name: "T220", h: "400", s: "450" }, /thấp hơn chiều cao/, "dầm cao hơn tường"], [{ name: "T220", s: "450" }, /Chưa rõ tường cao bao nhiêu/, "thiếu chiều cao"]]) {
      await brick(o);
      const said = await toast();
      expect(re.test(said) && !(await drawing()), `X1 ${what}: ${said}`);
    }
    await brick({ name: "T220", floor: "tầng 1" });
    await page.clearToast();
    const over = await page.eval(`[...document.getElementById("tg-x-over").children].map(o => o.label + "=" + o.value)`);
    expect(J(over) === J(["dầm 450=450", "sàn 120=120"]), `X1 gợi ý dầm, sàn của tầng ngay trên: ${J(over)}`);

    // ---- X2
    await begin("tg-w-", { name: "V1", floor: "Tầng 1" });
    await run(0, [[352, 60], [352, 260]], [362, 60]);
    await page.click("#tg-area-done");
    await quiet();
    expect((await total()) === 2784, `vách bê tông 2,784: ${await total()}`);
    await page.clearToast();
    const undoLen = await depth();
    await brick({ name: "T220", floor: "Tầng 1", zone: "Trục D", mat: "Gạch đặc", s: "450" });
    expect(/điểm đầu của tường T220, trên một mép tường/.test(await text("tg-status")), `X2 câu nhắc nói "tường": ${await text("tg-status")}`);
    await run(0, [[100, 100], [352, 100]], [100, 111]);
    const said = await toast();
    expect(/Đoạn tường 5,040 m theo tim/.test(said) && !/khác bề dày|lấn/.test(said) && /5,040 m\nMột mặt: 15,876 m²\nHai mặt: 31,752 m², chưa kể má cửa/.test(await out3()), `X2 ${said} | ${await out3()}`);

    // ---- X4
    await run(0, [[100, 111], [300, 111]], [100, 100]);
    expect(/đè lên tường T220/.test(await toast()), "X4 vẽ đè lên đoạn vừa vẽ: không nhận");
    await blur();
    await page.press("Escape");
    await sleep(150);
    await page.click("#tg-area-done");
    await quiet();
    expect(/Đã ghi tường T220/.test(await toast()) && (await mas()) === 3493 && (await total()) === 2784 && (await depth()) === undoLen + 1, `X3 khối xây 3,493 đứng riêng, bê tông vẫn 2,784, một bước hoàn tác: ${await mas()} ${await total()}`);
    expect(/^Tường xây: 3,493 m³, một mặt 15,876 m²$/.test(await text("tg-masonry")) && /2,784 m³/.test(await text("tg-concrete")) && !/6,277/.test(await text("tg-concrete")), `X3 ${await text("tg-masonry")} | ${await text("tg-concrete")}`);
    await brick({ name: "T9", floor: "Tầng 1", s: "450" });
    await run(0, [[100, 100], [300, 100]], [100, 111]);
    expect(/đè lên tường T220/.test(await toast()), "X4 đè lên tường của tag khác: không nhận");
    await blur();
    await page.press("Escape");
    await sleep(150);
    await clickAt(0, 357, 111);
    await clickAt(0, 527.5, 111);
    await clickAt(0, 527.5, 111);
    await clickAt(0, 527.5, 100);
    expect(/tường lấn vào vách bê tông V1/.test(await toast()), "X4 lấn vào vách bê tông: nhận nhưng nhắc");
    await page.click("#tg-area-cancel");
    await sleep(200);
    if (!(await page.eval(`document.getElementById("confirm-modal").hidden`))) await page.click("#confirm-ok");
    await quiet();

    // ---- X2, X5: ô của tường
    await clickAt(0, 200, 100);
    expect(/^T220 · Trục D tr\. 1$/.test(await text("tg-form-title")), `bấm lên mép thân tường thì chọn đúng tường: ${await text("tg-form-title")}`);
    await page.eval(`(document.getElementById("tg-vol-box").open = true)`);
    const vis = await page.eval(`["tg-of-brick","tg-l-th","tg-l-dr","tg-dr-brick","tg-l-cn","tg-l-s","tg-s-brick","tg-more-wall","tg-of-conc","tg-dr-wall","tg-s-beam","tg-l-sec","tg-l-unit","tg-l-sched","tg-more-seg"].map(i => document.getElementById(i).getClientRects().length > 0)`);
    expect(J(vis) === J([...Array(8).fill(true), ...Array(7).fill(false)]), `X2 ô của tường, đo bằng chỗ thật sự hiện ra: ${J(vis)}`);
    await field("tg-dr", "D2 900x2700; S2 1800x600");
    await apply();
    expect((await mas()) === 2721, `X2 trừ cửa: ${await mas()}`);
    for (const [v, re] of [["LT", /Chưa rõ kích thước LT/], ["LT 1300x10", /từ 50/], ["Lanh tô 1300x100", /Chưa hiểu/]]) {
      await page.clearToast();
      await field("tg-cn", v);
      await apply();
      const s = await toast();
      expect(re.test(s) && (await mas()) === 2721, `X2 "${v}": ${s}`);
    }
    await field("tg-cn", "lt 1300×100 x2; BT 200x3150; GT 5040x70");
    await apply();
    expect((await mas()) === 2447 && (await total()) === 2784 && /− cửa 3,510 m² − bê tông trong tường 1,2428 m²\) × 0,22 m = 2,447 m³/.test(await text("tg-vol")), `X2 trừ lanh tô, bổ trụ, giằng: ${await text("tg-vol")}`);
    expect((await page.eval(`document.getElementById("tg-cn").value`)) === "LT 1300x100 x2; BT 200x3150 x1; GT 5040x70 x1", "X2 hiện lại dạng chuẩn");
    if (shot) await page.screenshot(path.join(shot, "brick-form.png"));

    // ---- X8: bê tông lanh tô, bổ trụ, giằng tách riêng (mặc định) hay cộng vào tổng. 0,057 + 0,139 + 0,078 = 0,274
    const shown = (id) => page.eval(`document.getElementById(${J(id)}).getClientRects().length > 0`);
    const pickRc = async (v) => { await page.eval(`(() => { const s = document.getElementById("tg-rc"); s.value = ${J(v)}; s.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`); await quiet(); };
    expect((await text("tg-lintel")) === "Bê tông lanh tô, bổ trụ, giằng: 0,274 m³, tách riêng" && (await shown("tg-lintel")) && (await shown("tg-l-rc")) && /^Bê tông: 2,784 m³$/.test(await text("tg-concrete")), `X8 mặc định tách riêng: ${await text("tg-lintel")} | ${await text("tg-concrete")}`);
    const deep = await depth();
    await page.clearToast();
    await pickRc("sum");
    expect(/^Bê tông: 3,058 m³ · gồm 0,274 m³ lanh tô, bổ trụ, giằng$/.test(await text("tg-concrete")) && !(await shown("tg-lintel")) && (await total()) === 3058 && (await mas()) === 2447 && (await depth()) === deep + 1, `X8 cộng vào tổng: ${await text("tg-concrete")}`);
    expect(/nay nằm trong tổng/.test(await toast()), "X8 báo đã đổi");
    if (shot) await page.screenshot(path.join(shot, "brick-rc.png"));
    await ctrlZ();
    await quiet();
    expect((await total()) === 2784 && (await page.eval(`document.getElementById("tg-rc").value`)) === "" && (await shown("tg-lintel")), "X8 Ctrl+Z trả về tách riêng, ô chọn theo đúng file");

    // ---- X9: trát. Mỗi mặt 15,876 − 3,510 = 12,366; trát trong tới 2,9 m: 5,04 × 2,9 − 3,51 = 11,106. Má 6,3 + 3,0; cạnh dưới 2,7
    expect((await shown("tg-l-tf")) && !(await shown("tg-l-tp")) && !(await shown("tg-plaster")), "X9 có ô Trát, chưa khai thì chưa có dòng tổng và ô chiều cao");
    await field("tg-tf", "mix");
    expect(await shown("tg-l-tp"), "X9 chọn mặt trong thì hiện ô chiều cao trát");
    await apply();
    expect((await text("tg-plaster")) === "Trát: trong 12,366 m², ngoài 12,366 m² · má cửa 9,300 m" && (await mas()) === 2447 && (await total()) === 2784, `X9 ${await text("tg-plaster")}`);
    await field("tg-tp", "2900");
    await apply();
    expect(/Trát trong: \(5,040 × 2,9 − cửa 3,510\) = 11,106 m²\nTrát ngoài: \(5,040 × 3,15 − cửa 3,510\) = 12,366 m²\nMá cửa rộng 0,22 m: hai bên và cạnh trên 9,300 m; cạnh dưới 2,700 m/.test(await text("tg-vol")) && /^Trát: trong 11,106/.test(await text("tg-plaster")), `X9 cao trát trong 2,9 m: ${await text("tg-vol")}`);
    if (shot) await page.screenshot(path.join(shot, "brick-plaster.png"));
    await field("tg-tp", "4000");
    await apply();
    expect(/× 3,15 − cửa 3,510\) = 12,366 m²; cao trát trong khai 4 m, cao hơn tường nên lấy 3,15 m\n/.test(await text("tg-vol")) && /^Trát: trong 12,366/.test(await text("tg-plaster")) && !/trát/.test(await text("tg-warn")) && (await mas()) === 2447, `X9 cao hơn tường thì lấy chiều cao tường và nói ra: ${await text("tg-vol")}`);
    await field("tg-tp", "2900");
    await apply();
    await page.clearToast();
    await field("tg-sl", "12");
    await apply();
    expect(/ngay trên tường/.test(await toast()) && (await mas()) === 2447, "X5 phía trên gõ sai: nói câu của tường, không đổi gì");

    // Chọn lẫn tường với dầm: ô không ghi được cho cả hai thì không được hiện ra rồi báo "đã sửa".
    await page.eval(`(document.getElementById("tg-beam").open = true)`);
    for (const [k, v] of [["name", "D1"], ["sec", "200x450"], ["s", "120"], ["floor", "Tầng 1"]]) await field("tg-b-" + k, v);
    await page.click("#tg-b-go");
    await sleep(300);
    await quiet();
    for (const p of [[100, 450], [460, 450]]) await clickAt(0, ...p);
    for (let i = 0; i < 3 && (await drawing()); i++) { await page.click("#tg-area-done"); await quiet(); }
    await page.eval(`document.querySelectorAll("#tg-rows .tg-row").forEach(r => { const c = r.querySelector("input"); if (c.checked !== /^(D1|T220)$/.test(r.querySelector(".tk-name").textContent)) c.click(); })`);
    await sleep(200);
    const both = await page.eval(`["tg-l-s", "tg-l-sec", "tg-l-th", "tg-l-cn"].map(i => document.getElementById(i).hidden)`);
    expect(J(both) === J([true, true, true, true]) && /Đang chọn: 2/.test(await text("tg-total")), `X5 chọn lẫn tường và dầm: ${J(both)} ${await text("tg-total")}`);
    await ctrlZ();
    await quiet();
    await page.clearToast();

    // ---- X5: trang xoay, dưới sàn, vẽ thêm đoạn
    await page.eval(`(scrollToPage(1), true)`);
    await sleep(500);
    await brick({ name: "T221", floor: "Tầng 1", zone: "Trục D", mat: "Gạch đặc", s: "120" });
    await run(1, [[362, 111], [527.5, 111]], [362, 100]);
    expect(/3,310 m theo tim/.test(await toast()), `X5 trang xoay 90: ${await out3()}`);
    await page.click("#tg-area-done");
    await quiet();
    expect((await mas()) === 2447 + 2534, `X5 thêm 2,534: ${await mas()}`);
    await clickAt(1, 450, 100);
    await page.click("#tg-more-wall");
    await sleep(300);
    await quiet();
    await page.clearToast();
    await run(1, [[100, 100], [352, 100]], [100, 111]);
    await page.click("#tg-area-done");
    await quiet();
    expect(/chưa khai 1 diện/.test(await text("tg-plaster")) && /chưa khai mặt trát: T221/.test(await text("tg-warn")), `X9 tường mới chưa khai trát thì nhắc: ${await text("tg-plaster")}`);
    // (3,31 + 5,04) × 3,48 × 0,22 = 6,39276
    expect((await mas()) === 2447 + 6393, `X5 vẽ thêm đoạn 5,04: ${await mas()}`);
    await ctrlZ();
    await quiet();
    expect((await mas()) === 2447 + 2534, "X5 Ctrl+Z bỏ đoạn vừa thêm");

    // ---- X7
    await page.eval(`(scrollToPage(2), true)`);
    await sleep(500);
    await page.clearToast();
    await brick({ name: "T222", floor: "Tầng 2", s: "120" });
    await clickAt(2, 100, 100, 0.6, 0); // cú bấm đầu quyết định trang
    expect(/chọn đúng lớp ở ô Chỉ bắt nét của lớp/.test(await toast()) && (await page.eval(`document.querySelectorAll(".tk-pt:not(.aim)").length`)) === 0, "X7 chưa chọn lớp: góc tường sát đầu gạch chéo thì hỏi, và chỉ ra ô chọn lớp");
    const layers = await page.eval(`[...document.getElementById("tg-layer").options].map(o => o.textContent)`);
    expect(J(layers) === J(["Tất cả nét vẽ", "KT-Hatch", "KT-Tuong"]) && !(await page.eval(`document.getElementById("tg-l-layer").hidden`)) && /chọn lớp nét của tường/.test(await text("tg-status")), `X7 trang có lớp: hiện ô chọn, tên ngắn: ${J(layers)}`);
    const choose = (v) => page.eval(`(() => { const s = document.getElementById("tg-layer"); s.focus(); s.value = ${J(v)}; s.dispatchEvent(new Event("change")); return document.activeElement === s; })()`);
    expect((await choose("KT-Tuong")) === false && !/chọn lớp nét/.test(await text("tg-status")), "X7 chọn xong thì trả bàn phím về bản vẽ");
    await run(2, [[100, 100, 0.6, 0], [352, 100, -0.6, 0]], [100, 111]);
    expect(/5,040 m theo tim/.test(await toast()), `X7 bấm lệch 0,6 pt vẫn trúng góc tường: ${await out3()}`);
    if (shot) await page.screenshot(path.join(shot, "brick-layer.png"));
    await choose("");
    await page.clearToast();
    await clickAt(2, 100, 100, 0.6, 0);
    expect(/chọn đúng lớp/.test(await toast()), "X7 trả về Tất cả nét vẽ thì bắt mọi nét như cũ");
    await choose("KT-Tuong");
    await page.click("#tg-area-cancel");
    await asking();
    await page.click("#confirm-ok");
    await quiet();
    await brick({ name: "T222", floor: "Tầng 2", s: "120" });
    await clickAt(2, 100, 100, 0.6, 0);
    expect((await page.eval(`document.getElementById("tg-layer").value`)) === "KT-Tuong" && !(await toast()), "X7 lần vẽ sau nhớ lớp đã chọn");
    await page.click("#tg-area-cancel");
    await sleep(200);
    if (!(await page.eval(`document.getElementById("confirm-modal").hidden`))) await page.click("#confirm-ok");
    await quiet();
    await page.eval(`(scrollToPage(0), true)`);
    await sleep(400);
    await begin("tg-w-", { name: "V7", floor: "Tầng 2" });
    expect(await page.eval(`document.getElementById("tg-l-layer").hidden`), "X7 trang không có lớp thì không có ô chọn");
    await page.click("#tg-area-cancel");
    await quiet();

    // ---- X6
    const xlsx = path.join(out, "kl.xlsx");
    app.dialogs.answer({ showSaveDialog: [{ canceled: false, filePath: xlsx }] });
    await page.click("#tg-xlsx");
    await sleep(500);
    if (!(await page.eval(`document.getElementById("confirm-modal").hidden`))) await page.click("#confirm-ok");
    for (let i = 0; i < 50 && !fs.existsSync(xlsx); i++) await sleep(200);
    await sleep(300);
    const py = path.join(__dirname, "..", "..", ".venv", "Scripts", "python.exe");
    const [tx, kinds, sum, door, lintel, pl1, pl2] = JSON.parse(execFileSync(py, ["-X", "utf8", "-c", "import sys,json,openpyxl;w=openpyxl.load_workbook(sys.argv[1]);print(json.dumps([[[c.value for c in r] for r in w[n].iter_rows()] for n in ('Tường xây','Tường theo loại','Tổng hợp','Cửa','Lanh tô, bổ trụ, giằng','Trát','Trát theo đầu mục')]))", xlsx], { encoding: "utf8" }));
    const want = [["T220", "Gạch đặc", "Trục D", "Tầng 1", 1, 1, "5,040", 5.04, 0.22, 3.15, 15.876, 3.51, 1.243, 11.123, 22.246, 2.447, 0.274], ["T221", "Gạch đặc", "Trục D", "Tầng 1", 2, 1, "3,310", 3.31, 0.22, 3.48, 11.519, 0, 0, 11.519, 23.038, 2.534, 0]];
    expect(J(tx.slice(1, -1).map((r) => J(r.slice(0, 17))).sort()) === J(want.map(J).sort()), `X6 Excel trang Tường xây: ${J(tx.slice(1))}`);
    expect(J(kinds.slice(1, -1)) === J([["Gạch đặc", 0.22, "Tầng 1", 8.35, 22.642, 4.981]]), `X6 Excel trang Tường theo loại: ${J(kinds.slice(1))}`);
    expect(J(lintel.slice(1, -1).map((r) => [r[0], r[8], r[9]])) === J([["BT", 1, 0.139], ["GT", 1, 0.078], ["LT", 2, 0.057]]), `X8 Excel trang Lanh tô: ${J(lintel)}`);
    expect(J(pl1.slice(1, -1).map((r) => [r[0], r[8], r[11], r[13], r[17] || ""])) === J([["T220", 11.106, 12.366, 9.3, ""], ["T221", null, null, null, "chưa khai mặt trát"]]) && J(pl2.slice(1).map((r) => [r[1], r[3], r[4]])) === J([[null, null, 11.106], [null, null, 12.366], [0.22, 9.3, 2.046], [0.22, 2.7, 0.594]]), `X9 Excel trang Trát: ${J(pl1)} ${J(pl2)}`);
    const col = (h) => sum[0].indexOf(h);
    expect(J(sum.slice(1, -1).map((r) => [r[0], r[col("Bê tông (m³)")], r[col("Khối xây (m³)")]]).sort()) === J([["T220", null, 2.447], ["T221", null, 2.534], ["V1", 2.784, null]]), `X6 Tổng hợp hai cột: ${J(sum)}`);
    expect(J(door.slice(1, -1).map((r) => [r[0], r[3], ...r.slice(8)])) === J([["D2", "T220", 2.43, null, 0.535], ["S2", "T220", 1.08, null, 0.238]]), `X6 Excel trang Cửa: ${J(door)}`);
    await page.clearToast();
    await page.eval(`(async () => { await saveDoc(); return true; })()`, { timeout: 30000 });
    const disk = Store.read(await PDFDocument.load(fs.readFileSync(file)));
    expect(Core.masonry(disk.tags).l === 4981 && Core.concrete(disk.tags).l === 2784 && !disk.unread.length, `X6 đọc lại từ đĩa: ${J(Core.masonry(disk.tags))}`);
    await app.openPdf(fs.readFileSync(file), "mo-lai.pdf");
    await page.eval(`(document.getElementById("tk-panel").hidden && document.getElementById("btn-takeoff").click(), true)`);
    await page.click("#tk-mode-tags").catch(() => 0);
    await quiet();
    expect(/4,981 m³/.test(await text("tg-masonry")) && /2,784 m³/.test(await text("tg-concrete")), `X6 mở lại: ${await text("tg-masonry")}`);
    if (shot) await page.screenshot(path.join(shot, "brick-saved.png"));
    await page.eval(`(I18N.setLang("en"), true)`);
    await brick({ name: "T9", floor: "F9", h: "1200" });
    await run(0, [[100, 100], [300, 100]], [100, 111]);
    await clickAt(0, 560, 300);
    const VN = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
    const en = await page.eval(`(document.querySelectorAll("#tk-saved details").forEach(d => d.open = true), document.getElementById("tk-saved").innerText)`);
    const bad = en.replace(/[Tt]ầng \d|Trục D|Gạch đặc|Sàn|Vách|Tường xây/g, "").split("\n").filter((l) => VN.test(l));
    expect(!bad.length, `X6 tiếng Anh sạch chữ Việt: ${bad.join(" | ")}`);
    await page.eval(`(I18N.setLang("vi"), true)`);
    await page.click("#tg-area-cancel");
    await asking();
    await page.click("#confirm-ok");
    await sleep(200);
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
