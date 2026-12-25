"use strict";

// BI-159 — NHIỀU TỶ LỆ TRÊN MỘT TRANG, trong app Electron THẬT, chuột và phím thật.
//
// Bản vẽ tự dựng, hai trang (trang 2 xoay 90): hình chính 20 mm thật trên một point, chi tiết 10 mm. Đáp án tính tay:
//   sàn chính 200×100 pt = 4 × 2 m = 8 m²; sàn ở chi tiết cũng 200×100 pt = 2 × 1 m = 2 m²; dày 100 ⇒ 0,800 + 0,200 = 1,000 m³
//   lấy nhầm tỷ lệ chung cho chi tiết thì ra 1,600 m³
//
//   N1  khoanh vùng: khung hiện theo chuột; quá nhỏ, ôm đoạn chuẩn của trang thì từ chối; Ctrl+Z lùi từng bước
//   N2  đoạn chuẩn ngoài vùng thì từ chối; ghi xong có số vùng, tỷ lệ trang còn nguyên
//   N3  một tag sàn có hình ở cả hai tỷ lệ; hình vắt qua ranh, hình bao trùm vùng thì từ chối
//   N4  dầm, tường trong vùng đo theo tỷ lệ vùng; ngoài vùng mà trang chưa có tỷ lệ thì nói vì sao
//   N5  đặt lại tỷ lệ trang bằng đoạn trong vùng thì từ chối; vùng chồng vùng thì từ chối
//   N6  xoá vùng: hỏi và nói rõ hình nào đổi tỷ lệ; hoàn tác được
//   N7  trang /Rotate 90; lưu, mở lại; Excel ghi tỷ lệ từng vùng; tiếng Anh sạch
//
// Chạy:  cd desktop ; node e2e/takeoff-zone.e2e.js     (hoặc: npm run e2e -- takeoff-zone)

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
const MAIN = box(100, 300, 300, 400);
const DETAIL = box(100, 60, 300, 160);

async function fixture() {
  const doc = await PDFDocument.create();
  for (const rot of [0, 90]) {
    const p = doc.addPage([700, 500]);
    p.setRotation(degrees(rot));
    const line = (x0, y0, x1, y1) => p.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 0.5, color: rgb(0, 0, 0) });
    for (const b of [MAIN, DETAIL]) b.forEach(([x, y], i) => line(x, y, ...b[(i + 1) % 4]));
    line(100, 450, 460, 450); // 7200 mm
    line(560, 400, 560, 200); // 4000 mm
    line(100, 190, 300, 190); // chi tiết: 2000 mm
    line(320, 60, 320, 160); // chi tiết: 1000 mm
  }
  return Buffer.from(await doc.save());
}

(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-zone-"));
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
    const read = () => page.eval(`(async () => { const r = TakeoffStore.read(await PDFLib.PDFDocument.load(state.bytes)); return { l: (TakeoffCore.concrete(r.tags) || {}).l, scales: r.scales.map(s => [s.page, s.n || 0, Math.round(s.k * 1000) / 1000, s.ok]), stale: r.tables.filter(t => t.sig !== TakeoffCore.tableSig(r.tags, t.page, t.scope, { rule: r.set.rule, dev: r.scales.map(s => [s.page, s.dev, s.n]) })).length, tables: r.tables.length, tags: r.tags.length }; })()`);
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

    const cal = async (i, btn, clicks, a, b) => {
      await page.eval(`(scrollToPage(${i}), document.getElementById("tg-scale").open = true)`);
      await sleep(400);
      await page.click(btn);
      await quiet();
      for (const p of clicks) await clickAt(i, ...p);
      await field("tg-cal-a", a);
      await field("tg-cal-b", b);
      await page.click("#tg-cal-save");
      await quiet();
    };
    const PAGE = [[100, 450, 1, 1], [460, 450, 1, 1], [560, 400, 1, 1], [560, 200, 1, 1]];
    const FOUR = [[100, 190, 1, 1], [300, 190, 1, 1], [320, 60, 1, 1], [320, 160, 1, 1]];
    const CORNERS = [[80, 210], [345, 40]];
    const refused = async (re, msg) => { const t = await toast(); expect(re.test(t), msg + ": " + t); };
    const measure = async (kind, f) => {
      const id = { beam: "tg-b-", brick: "tg-x-" }[kind];
      await page.eval(`(document.getElementById("tg-${kind}").open = true)`);
      for (const [k, v] of Object.entries(f)) await field(id + k, v);
      await page.click("#" + id + "go");
      await sleep(300);
      await quiet();
    };
    const zoneBox = () => page.eval(`(() => { const n = document.querySelector(".tk-zone"); return n && [n.style.left, n.style.top, n.style.width, n.style.height].map(v => Math.round(parseFloat(v) / state.scale)); })()`);
    const done = async () => { await page.click("#tg-area-done"); await quiet(); };

    await page.click("#tk-mode-tags");
    await quiet();
    await cal(0, "#tg-cal-start", PAGE, "7200", "4000");
    await page.clearToast();

    // ---- N1
    await page.click("#tg-zone-start");
    await quiet();
    expect(/một góc của VÙNG/.test(await text("tg-cal-say")), `N1 hỏi vùng trước: ${await text("tg-cal-say")}`);
    await clickAt(0, ...CORNERS[0]);
    expect(/góc đối diện/.test(await text("tg-cal-say")), "N1 rồi hỏi góc đối diện");
    const at = await page.eval(`(() => { const r = state.pageMetas[0].canvas.getBoundingClientRect(); return [r.left + 200 * state.scale, r.top + 400 * state.scale]; })()`);
    await ev("mouseMoved", at[0], at[1], 0);
    await sleep(100);
    expect(J(await zoneBox()) === J([80, 290, 120, 110]), `N1 khung hiện theo chuột: ${J(await zoneBox())}`);
    await clickAt(0, 90, 205);
    await refused(/quá nhỏ/, "N1 vùng quá nhỏ");
    await clickAt(0, 400, 460);
    await refused(/đoạn đã dùng để đặt tỷ lệ chung/, "N1 vùng ôm đoạn chuẩn của trang");
    await clickAt(0, ...CORNERS[1]);
    expect(J(await zoneBox()) === J([80, 290, 265, 170]) && /ĐOẠN CHUẨN/.test(await text("tg-cal-say")), `N1 khoanh xong: ${J(await zoneBox())}`);
    const undoLen = await depth();
    await ctrlZ();
    expect(/góc đối diện/.test(await text("tg-cal-say")) && (await depth()) === undoLen, "N1 Ctrl+Z lùi một góc, không hoàn tác tài liệu");
    await clickAt(0, ...CORNERS[1]);

    // ---- N2
    await clickAt(0, 100, 300);
    await refused(/ngoài vùng vừa khoanh/, "N2 đoạn chuẩn ngoài vùng");
    for (const p of FOUR) await clickAt(0, ...p);
    await field("tg-cal-a", "2000");
    await field("tg-cal-b", "1000");
    if (shot) await page.screenshot(path.join(shot, "zone-cal.png"));
    await page.click("#tg-cal-save");
    await quiet();
    expect(/trang 1, vùng 1: khoảng 1:28,3/.test(await toast()), "N2 báo đúng vùng");
    expect(J((await read()).scales) === J([[1, 0, 20, true], [1, 1, 10, true]]), `N2 hai tỷ lệ trên một trang: ${J((await read()).scales)}`);
    expect(/Trang 1: khoảng 1:56,7.*Trang 1, vùng 1: khoảng 1:28,3/.test(await text("tg-scale-list")), `N2 danh sách: ${await text("tg-scale-list")}`);

    // ---- N3
    await begin("S1", "100", "Tầng 1");
    await shape(0, MAIN);
    expect(/bao 8,000 m²/.test(await text("tg-area-out")), `N3 hình chính theo tỷ lệ trang: ${await text("tg-area-out")}`);
    await page.clearToast();
    await clickAt(0, 100, 160);
    await clickAt(0, 100, 300);
    await refused(/vắt qua ranh/, "N3 cạnh đi từ trong vùng ra ngoài");
    expect((await dots()) === 1, "N3 cú bấm bị từ chối không thêm góc");
    await ctrlZ();
    for (const p of [[60, 230], [60, 20], [400, 20], [400, 230]]) await clickAt(0, ...p);
    await page.clearToast();
    await page.click("#tg-area-close");
    await refused(/vẽ lỗ quanh vùng/, "N3 hình bao trùm cả vùng: nhận nhưng chưa tính");
    expect(/Chưa ra m² và m³: có hình vắt qua ranh/.test(await text("tg-area-out")), `N3 ô số nói lý do: ${await text("tg-area-out")}`);
    for (let i = 0; i < 5; i++) await ctrlZ();
    await shape(0, DETAIL);
    expect(/8,000 m².*\n.*bao 2,000 m²/.test(await text("tg-area-out")), `N3 hình trong vùng theo tỷ lệ vùng: ${await text("tg-area-out")}`);
    if (shot) await page.screenshot(path.join(shot, "zone-slab.png"));
    await done();
    expect((await total()) === 1000, `N3 (8 + 2) × 0,1 = 1,000 m³: ${await total()}`);
    await page.clearToast();

    // ---- N4
    await measure("beam", { name: "D1", sec: "220x450", s: "100", floor: "Tầng 1" });
    await clickAt(0, 100, 190);
    await clickAt(0, 300, 190);
    expect(/2,000/.test(await text("tg-area-out")), `N4 dầm trong vùng dài 2,000 m: ${await text("tg-area-out")}`);
    await done();
    expect((await total()) === 1000 + 154, `N4 cộng 2 × 0,22 × 0,35 = 0,154: ${await total()}`);
    await page.clearToast();
    await measure("brick", { name: "T100", th: "100", floor: "Tầng 1", z0: "0,000", z1: "3,000", s: "100" });
    for (const p of [[100, 60], [100, 160], [100, 160]]) await clickAt(0, ...p);
    await clickAt(0, 110, 110);
    expect(/1,000 m theo tim/.test(await toast()) && /1,000 m/.test(await text("tg-area-out")), `N4 tường trong vùng dài 1,000 m: ${await text("tg-area-out")}`);
    await done();
    await page.clearToast();

    // Vách, tường bấm sát ngoài ranh mà thân nằm trong vùng: đo theo tỷ lệ trang là gấp đôi.
    await measure("brick", { name: "T100", th: "100", floor: "Tầng 1", z0: "0,000", z1: "3,000", s: "100" });
    for (const p of [[150, 212], [250, 212], [250, 212]]) await clickAt(0, ...p);
    await page.clearToast();
    await clickAt(0, 200, 202);
    await refused(/lấn qua ranh của một vùng/, "N4 thân tường lấn vào vùng");
    await page.click("#tg-area-cancel");
    await asking();
    await page.click("#confirm-ok");
    await quiet();

    // ---- N5
    await page.eval(`(document.getElementById("tg-scale").open = true)`);
    await page.click("#tg-zone-start");
    await quiet();
    for (const p of [[80, 420], [320, 280], [100, 400], [300, 400], [300, 300], [300, 400]]) await clickAt(0, ...p);
    await field("tg-cal-a", "2000");
    await field("tg-cal-b", "1000");
    await page.click("#tg-cal-save");
    await asking();
    expect(/làm đổi số của các hình đã đo: S1 tr\. 1\./.test(await text("confirm-msg")), `N5 khoanh vùng lên hình đã đo thì hỏi: ${await text("confirm-msg")}`);
    await page.click("#confirm-cancel");
    await sleep(200);
    expect((await read()).scales.length === 2, "N5 Quay lại thì chưa ghi vùng");
    await page.click("#tg-cal-save");
    await asking();
    await page.click("#confirm-ok");
    await quiet();
    // Mỗi hình phải mang theo số vùng của nó: phần mềm khác xoá vùng thì hình thành chưa tính, không rơi về tỷ lệ trang.
    const gone = await page.eval(`(async () => { const d = await PDFLib.PDFDocument.load(state.bytes); const r = TakeoffStore.read(d); for (const s of r.scales) if (s.n) TakeoffStore.remove(d, s.id, new Map()); return [TakeoffCore.concrete(r.tags).l, r.tags.find(t => t.name === "S1").pts.map(p => p.was), TakeoffStore.read(d).tags.map(t => t.kwhy)]; })()`);
    expect(J(gone) === J([554, [2, 1], ["lost", "lost", "lost"]]), `N5 vùng mới đổi số hình cũ: (2 + 2) × 0,1 + 0,154 = 0,554; vùng mất thì chưa tính: ${J(gone)}`);
    await ctrlZ();
    await quiet();
    await page.clearToast();
    expect((await total()) === 1154, `N5 hoàn tác một bước: ${await total()}`);
    await page.eval(`(document.getElementById("tg-scale").open = true)`);
    await page.click("#tg-cal-start");
    await quiet();
    await clickAt(0, 100, 190);
    await refused(/trong vùng 1/, "N5 tỷ lệ trang lấy từ đoạn trong vùng");
    await page.click("#tg-cal-stop");
    await page.click("#tg-zone-start");
    await quiet();
    await clickAt(0, 200, 150);
    await clickAt(0, 500, 20);
    await refused(/chồng lên vùng 1/, "N5 vùng chồng vùng");
    await page.click("#tg-cal-stop");
    await quiet();

    // ---- N6
    const del = async (k) => { await page.eval(`(() => { document.querySelectorAll("#tg-scale-list [data-del]")[${k}].click(); return true; })()`); };
    await del(1);
    await asking();
    expect(/tỷ lệ chung của trang \(1:56,7\): .*S1.*D1.*T100|tỷ lệ chung của trang \(1:56,7\): .*D1.*S1/.test(await text("confirm-msg")), `N6 xoá vùng thì nói hình nào đổi: ${await text("confirm-msg")}`);
    await page.click("#confirm-cancel");
    await sleep(200);
    expect((await read()).scales.length === 2, "N6 Hủy thì vùng còn nguyên");
    await del(1);
    await asking();
    await page.click("#confirm-ok");
    await quiet();
    expect((await total()) === 1600 + 308, `N6 xoá vùng: (8 + 8) × 0,1 + 4 × 0,22 × 0,35 = 1,908: ${await total()}`);
    expect(await page.eval(`(async () => TakeoffStore.read(await PDFLib.PDFDocument.load(state.bytes)).tags.every((t) => t.pts.every((p) => !p.was)))()`), "N6 các hình không còn mang số của vùng đã xoá");
    await ctrlZ();
    await quiet();
    expect((await total()) === 1154, `N6 hoàn tác thì vùng trở lại: ${await total()}`);

    // ---- N7
    await cal(1, "#tg-zone-start", [...CORNERS, ...FOUR], "2000", "1000");
    await page.clearToast();
    await begin("S2", "100", "Tầng 1");
    await shape(1, DETAIL);
    await done();
    expect((await total()) === 1354, `N7 trang xoay 90, chỉ có vùng: cộng 0,200: ${await total()}`);
    await page.clearToast();
    await measure("beam", { name: "D2", sec: "220x450", s: "100", floor: "Tầng 1" });
    await clickAt(1, 100, 450);
    await refused(/nằm ngoài các vùng tỷ lệ, mà trang chưa có tỷ lệ chung/, "N4 ngoài vùng, trang chưa có tỷ lệ");
    await page.click("#tg-area-cancel");
    await quiet();
    const saved = path.join(out, "luu.pdf");
    fs.writeFileSync(saved, Buffer.from(await page.eval(`(() => { let s = ""; for (const b of state.bytes) s += String.fromCharCode(b); return btoa(s); })()`), "base64"));
    const back = Store.read(await PDFDocument.load(fs.readFileSync(saved)));
    expect(J(back.scales.map((s) => [s.page, s.n || 0, s.ok])) === J([[1, 0, true], [1, 1, true], [2, 1, true]]) && Core.concrete(back.tags).l === 1354 && !back.unread.length, `N7 mở lại file đã lưu: ${J(back.scales.map((s) => [s.page, s.n]))}`);
    await page.eval(`(I18N.setLang("en"), true)`);
    await sleep(500);
    const en = await page.eval(`document.getElementById("tg-scale").innerText`);
    expect(/Page 1, area 1: about 1:28\.3/.test(en) && /separate scale/.test(en), `N7 tiếng Anh: ${en.replace(/\n/g, " | ").slice(0, 300)}`);
  } finally {
    await app.close();
    fs.rmSync(out, { recursive: true, force: true });
  }
  console.log(failures.length ? `\nHỎNG ${failures.length}:\n - ` + failures.join("\n - ") : "\nĐẠT");
  process.exit(failures.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
