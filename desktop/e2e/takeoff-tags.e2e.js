"use strict";

// BI-152 — TAG ĐẾM trong app Electron THẬT, chuột và phím thật.
//
//   V1  lưu kết quả thành tag ⇒ ghi ra đĩa ⇒ đọc lại độc lập bằng pdf-lib: đủ điểm, tổng khớp màn hình
//   V2  dấu của tag nằm ĐÚNG quanh nhãn trên trang vẽ ra, cả ở trang /Rotate 90 (đo bằng màu trên canvas)
//   V3  đếm lại sau khi đã lưu: tag của chính ta không bị đếm; lưu lại không nhân đôi
//   V4  sửa hàng loạt thuộc tính, Ctrl+Z trả lại; đổi tên trùng thì gộp
//   V5  thêm / bỏ điểm bằng chuột ở trang xoay, Ctrl+Z lùi một điểm; nút của phần khác bị chặn
//   V6  Ctrl+S giữa lúc đánh dấu: điểm được ghi vào file
//   V7  bảng trên bản vẽ: đứng thẳng ở trang xoay, tự cập nhật, tổng bảng = tổng điểm
//   V8  Chú thích → Áp dụng: tag còn nguyên
//   V9  đếm cùng cột bằng hình ⇒ so nhãn–hình; lưu ⇒ cảnh báo cộng hai lần
//   V10 xóa trang ⇒ tag của trang mất theo, bảng cũ được báo và dựng lại được
//   V11 mở lại file: đọc đúng, tiếng Anh không còn chữ Việt trong thẻ
//
// Chạy:  cd desktop ; node e2e/takeoff-tags.e2e.js     (hoặc: npm run e2e -- takeoff-tags)

const fs = require("fs");
const os = require("os");
const path = require("path");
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

async function fixture() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const rot of [0, 90]) {
    const p = doc.addPage([600, 420]);
    p.setRotation(degrees(rot));
    for (const x of [60, 160, 260]) {
      p.drawText("C-1 (22x40)", { x, y: 300, size: 8, font });
      p.drawRectangle({ x, y: 270, width: 8, height: 15, borderWidth: 0.6, borderColor: rgb(0, 0, 0) });
    }
    p.drawText("C-2 (30x30)", { x: 60, y: 200, size: 8, font });
    p.drawRectangle({ x: 400, y: 270, width: 8, height: 15, borderWidth: 0.6, borderColor: rgb(0, 0, 0) }); // cột không có nhãn
  }
  return Buffer.from(await doc.save());
}

const disk = async (file) => Store.read(await PDFDocument.load(fs.readFileSync(file)));
const brief = (tags) => tags.map((t) => [t.page, t.name, t.pts.length]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));

(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-tags-"));
  const file = path.join(out, "ban-ve.pdf");
  const app = await launch();
  const open = async (bytes) => {
    const page = await app.ready({ sidecar: true });
    await app.openPdf(bytes, "ban-ve.pdf", { srcPath: file });
    await page.eval(`(document.getElementById("btn-takeoff").click(), true)`);
    await page.waitFor(`!document.getElementById("tk-panel").hidden`, { what: "bảng mở" });
    return page;
  };
  try {
    fs.writeFileSync(file, await fixture());
    const page = await open(fs.readFileSync(file));
    const ev = (type, x, y, buttons) => page.cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
    // Bấm vào điểm (pt, theo trang đang hiển thị) của trang i.
    const clickAt = async (i, x, y) => {
      const [cx, cy] = await page.eval(`(async () => { const m = state.pageMetas[${i}], v = document.getElementById("viewer"); v.scrollTo({ top: v.scrollTop + m.canvas.getBoundingClientRect().top + ${y} * state.scale - innerHeight / 2, behavior: "instant" });
        await new Promise(r => setTimeout(r, 150)); const r = m.canvas.getBoundingClientRect(); return [r.left + ${x} * state.scale, r.top + ${y} * state.scale]; })()`);
      await ev("mouseMoved", cx, cy, 0);
      await ev("mousePressed", cx, cy, 1);
      await ev("mouseReleased", cx, cy, 0);
      await sleep(120);
    };
    const quiet = () => page.waitFor(`document.getElementById("tk-stop").hidden && !/Đang (ghi|đọc)/.test(document.getElementById("tg-status").textContent)`, { timeout: 30000, what: "ghi xong" });
    const scan = async (spec) => {
      await page.eval(`(document.getElementById("tk-pages").value = ${J(spec)}, true)`);
      await page.click("#tk-scan");
      await sleep(80);
      await quiet();
    };
    const ask = () => page.eval(`document.getElementById("confirm-modal").hidden ? null : document.getElementById("confirm-modal").innerText`);
    const waitAsk = () => page.waitFor(`!document.getElementById("confirm-modal").hidden`, { what: "hộp hỏi" });
    const pressOk = async (sel = "#confirm-ok") => { await page.click(sel); await sleep(200); await quiet(); };
    const tags = () => page.eval(`(async () => { const r = TakeoffStore.read(await PDFLib.PDFDocument.load(state.bytes)); return { tags: r.tags, tables: r.tables.map(t => [t.page, t.sig]), sig: r.tables.map(t => TakeoffCore.tableSig(r.tags, t.page, t.scope)) }; })()`);
    const list = () => page.eval(`[...document.querySelectorAll("#tg-rows .tg-row")].map(r => [r.querySelector(".tk-name").textContent, r.querySelector(".tk-pp").textContent, r.querySelector(".tk-count").textContent])`);
    const text = (id) => page.eval(`document.getElementById(${J(id)}).textContent`);
    const save = async () => {
      // Hai lần Lưu chồng nhau (Ctrl+S thật và nút Lưu): điểm đang đánh dấu chỉ được ghi một lần, không lần nào bỏ sót.
      await page.press("s", { ctrl: true });
      await page.eval(`(async () => { await Promise.all([saveDoc(), saveDoc()]); return true; })()`, { timeout: 30000 });
      const said = (await page.toast()).text;
      expect(/^Đã lưu/.test(said), `lưu file: "${said}"`);
      await page.clearToast();
    };
    const setField = (id, v) => page.eval(`(() => { const i = document.getElementById(${J(id)}); i.value = ${J(v)}; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    const pick = (i) => page.eval(`(document.querySelectorAll("#tg-rows .tg-go")[${i}].click(), true)`);

    // ---- V1
    await scan("1-2");
    await page.click("#tk-save-tags");
    await sleep(300);
    await quiet();
    expect((await ask()) === null, `V1 lưu lần đầu không phải trả lời gì: ${await ask()}`);
    expect(J(await list()) === J([["C-1", "tr. 1", "3"], ["C-2", "tr. 1", "1"], ["C-1", "tr. 2", "3"], ["C-2", "tr. 2", "1"]]), `V1 thẻ Đã lưu: ${J(await list())}`);
    expect((await text("tg-total")) === "Tổng: 8", `V1 tổng: ${await text("tg-total")}`);
    await save();
    let d = await disk(file);
    expect(J(brief(d.tags)) === J([[1, "C-1", 3], [1, "C-2", 1], [2, "C-1", 3], [2, "C-2", 1]]), `V1 đọc lại từ đĩa: ${J(brief(d.tags))}`);

    // ---- V2: trong khung của mỗi điểm, viền màu của tag phải có mực đúng màu ở cả bốn cạnh
    await page.eval(`(zoomStep(1), zoomStep(1), true)`);
    await sleep(1200);
    for (const i of [0, 1]) {
      await page.eval(`(scrollToPage(${i}), true)`);
      await sleep(900);
      const seen = await page.eval(`(async () => { const { tags } = TakeoffStore.read(await PDFLib.PDFDocument.load(state.bytes)); const m = state.pageMetas[${i}], k = m.canvas.width / m.page.getViewport({ scale: 1 }).width, g = m.canvas.getContext("2d");
        const res = []; for (const t of tags.filter(t => t.page === ${i + 1})) { const c = [1, 3, 5].map(n => parseInt(t.color.slice(n, n + 2), 16));
          for (const p of t.pts) { const hit = (x0, y0, x1, y1) => { const X = Math.round(x0 * k), Y = Math.round(y0 * k), W = Math.max(1, Math.round((x1 - x0) * k)), H = Math.max(1, Math.round((y1 - y0) * k)); const a = g.getImageData(X, Y, W, H).data; let n = 0; for (let j = 0; j < a.length; j += 4) if (Math.abs(a[j] - c[0]) + Math.abs(a[j + 1] - c[1]) + Math.abs(a[j + 2] - c[2]) < 120) n++; return n; };
            const [a, b, c2, e] = p.bbox, q = 3.5; res.push([hit(a - q, b - q, c2 + q, b), hit(a - q, e, c2 + q, e + q), hit(a - q, b, a, e), hit(c2, b, c2 + q, e)].every(n => n > 3)); } } return res; })()`);
      expect(seen.length === 4 && seen.every(Boolean), `V2 trang ${i + 1}: viền tag ôm đúng nhãn: ${J(seen)}`);
    }
    await page.eval(`(zoomStep(-1), zoomStep(-1), true)`);
    await sleep(600);

    // ---- V3
    await page.click("#tk-mode-label");
    expect((await page.eval(`document.querySelectorAll("#tk-rows .tk-row").length`)) === 2, "V3 kết quả đếm còn sau khi lưu tag");
    await scan("1-2");
    expect(/8 nhãn, 2 mã/.test(await text("tk-status")), `V3 đếm lại vẫn 8: ${await text("tk-status")}`);
    await page.click("#tk-save-tags");
    await sleep(400);
    expect(/không có gì mới/.test((await page.toast()).text), `V3 lưu lại: "${(await page.toast()).text}"`);
    await page.clearToast();
    await page.click("#tk-mode-tags");
    expect((await text("tg-total")) === "Tổng: 8", "V3 không nhân đôi");

    // ---- V4
    expect((await text("tg-all")) === "Bỏ chọn tất cả", "V4 vừa lưu xong thì các tag mới được chọn sẵn để gán thuộc tính");
    await setField("tg-floor", "Tầng 2");
    await page.click("#tg-apply");
    await sleep(300);
    await quiet();
    let t = await tags();
    expect(t.tags.length === 4 && t.tags.every((x) => x.floor === "Tầng 2") && J([...new Set(t.tags.map((x) => x.name))].sort()) === J(["C-1", "C-2"]), `V4 gán tầng cho cả 4 tag, mã giữ nguyên: ${J(t.tags.map((x) => [x.name, x.floor]))}`);
    await page.eval(`(document.activeElement.blur(), true)`);
    await page.press("z", { ctrl: true });
    await sleep(900);
    await quiet();
    t = await tags();
    expect(t.tags.length === 4 && t.tags.every((x) => !x.floor), `V4 Ctrl+Z trả lại: ${J(t.tags.map((x) => x.floor))}`);
    expect((await page.eval(`document.querySelectorAll(".tk-hl.tag").length`)) >= 4, "V4 sau Ctrl+Z ô bấm được trên bản vẽ vẫn còn");
    await page.click("#tk-mode-label");
    expect((await page.eval(`document.querySelectorAll("#tk-rows .tk-row").length`)) === 2, "V4 Ctrl+Z bước ghi tag không xóa kết quả đếm");
    await page.click("#tk-mode-tags");
    await pick(1);
    await sleep(300);
    await setField("tg-name", "C1");
    await setField("tg-size", "22 X 40");
    await page.click("#tg-apply");
    await waitAsk();
    expect(/Gộp/.test(await ask()), `V4 đổi tên trùng ⇒ hỏi gộp: ${J(await ask())}`);
    await pressOk();
    t = await tags();
    expect(J(brief(t.tags)) === J([[1, "C-1", 4], [2, "C-1", 3], [2, "C-2", 1]]), `V4 đã gộp: ${J(brief(t.tags))}`);
    await page.press("z", { ctrl: true });
    await sleep(900);
    await quiet();

    // ---- V5: trang 2 xoay 90
    await pick(2);
    await sleep(400);
    await page.click("#tg-points");
    await clickAt(1, 100, 500);
    await clickAt(1, 140, 500);
    expect((await text("tg-done")) === "Xong (2)", `V5 hai điểm mới: ${await text("tg-done")}`);
    await page.press("z", { ctrl: true });
    await sleep(150);
    expect((await text("tg-done")) === "Xong (1)", `V5 Ctrl+Z lùi một điểm: ${await text("tg-done")}`);
    const first = (await tags()).tags.find((x) => x.page === 2 && x.name === "C-1").pts[0].bbox;
    await clickAt(1, (first[0] + first[2]) / 2, (first[1] + first[3]) / 2);
    expect((await text("tg-done")) === "Xong (2)", "V5 bấm vào điểm đã có ⇒ đánh dấu bỏ");
    const before = await page.eval(`state.bytes.length`);
    await page.eval(`(async () => { state.selected = new Set([0]); renderPageList && 0; return true; })()`).catch(() => 0);
    const rot = await page.eval(`(() => { const b = document.getElementById("btn-edit").getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
    await ev("mousePressed", rot[0], rot[1], 1);
    await ev("mouseReleased", rot[0], rot[1], 0);
    await sleep(200);
    expect((await page.eval(`state.bytes.length`)) === before && !(await page.eval(`Editor.active`)) && /Bấm Xong/.test((await page.toast()).text), `V5 nút của phần khác bị chặn: "${(await page.toast()).text}"`);
    expect(await page.eval(`docHasUnsavedChanges()`), "V5 đóng cửa sổ lúc này sẽ hỏi lưu");
    await page.clearToast();

    // Vẽ lại trang hỏng SAU khi đã ghi: không được báo "chưa ghi", không được giữ bản nháp để ghi lần nữa.
    // Thả trang vào giữa lúc đánh dấu: điểm được ghi trước.
    {
      const at = Core.tagTotal((await tags()).tags);
      await page.click("#tg-cancel");
      await waitAsk();
      await pressOk();
      await pick(2);
      await sleep(300);
      await page.click("#tg-points");
      await clickAt(1, 200, 500);
      await page.eval(`(window.__rr = rerenderChanged, rerenderChanged = async () => { throw new Error("thử hỏng"); }, true)`);
      await page.click("#tg-done");
      await sleep(600);
      const said = (await page.toast()).text;
      const pend = await page.eval(`Takeoff.pending`);
      await page.eval(`(rerenderChanged = window.__rr, true)`);
      expect(/^Đã ghi tag nhưng/.test(said) && pend === 0 && Core.tagTotal((await tags()).tags) === at + 1, `V5 vẽ lại hỏng sau khi ghi: "${said}" ${pend}`);
      await page.clearToast();
      await page.click("#tg-points");
      await clickAt(1, 240, 500);
      await page.eval(`(async () => { const d = await PDFLib.PDFDocument.create(); d.addPage([200, 200]); await insertBuffersAt([await d.save()], state.numPages); return true; })()`, { timeout: 30000 });
      await quiet();
      expect((await page.eval(`state.numPages`)) === 3 && Core.tagTotal((await tags()).tags) === at + 2, "V5 thả trang vào giữa lúc đánh dấu: điểm không mất");
      for (let k = 0; k < 3; k++) {
        await page.eval(`(async () => { document.activeElement.blur(); await undo(); return true; })()`, { timeout: 30000 });
        await sleep(300);
        await quiet();
      }
      expect((await page.eval(`state.numPages`)) === 2 && Core.tagTotal((await tags()).tags) === at, "V5 mỗi việc một bước hoàn tác");
      await page.clearToast();
      await pick(2);
      await sleep(300);
      await page.click("#tg-points");
      await clickAt(1, 100, 500);
      await clickAt(1, (first[0] + first[2]) / 2, (first[1] + first[3]) / 2);
    }

    // ---- V6
    await save();
    d = await disk(file);
    const c1 = d.tags.find((x) => x.page === 2 && x.name === "C-1");
    const hand = c1.pts.filter((p) => p.src === "manual").map((p) => p.bbox.map(Math.round));
    expect(c1.pts.length === 3 && J(hand) === J([[95, 495, 105, 505]]), `V6 Ctrl+S ghi điểm đang đánh dấu, đúng chỗ đã bấm: ${c1.pts.length} ${J(hand)}`);
    expect(!(await page.eval(`Takeoff.picking`)) && !(await page.eval(`docHasUnsavedChanges()`)), "V6 ra khỏi chế độ đánh dấu, file sạch");

    // ---- V7
    await page.click("#tg-table");
    await clickAt(1, 60, 330);
    await sleep(400);
    await quiet();
    t = await tags();
    expect(t.tables.length === 1 && t.tables[0][0] === 2 && t.tables[0][1] === t.sig[0], `V7 bảng nằm ở trang 2, khớp tag: ${J(t.tables)}`);
    const sum = JSON.parse(t.tables[0][1]).reduce((a, r) => a + r[r.length - 1], 0);
    expect(sum === Core.tagTotal(t.tags), `V7 tổng bảng ${sum} = tổng điểm ${Core.tagTotal(t.tags)}`);
    await page.screenshot(path.join(process.env.TAGS_SHOT || out, "bang.png"));
    await pick(0);
    await sleep(400);
    await page.click("#tg-drop");
    await sleep(400);
    await quiet();
    t = await tags();
    expect(t.tables.length === 1 && t.tables[0][1] === t.sig[0] && Core.tagTotal(t.tags) === sum - 1, `V7 bỏ một điểm ⇒ bảng đổi theo cùng bước: ${Core.tagTotal(t.tags)}`);

    // ---- V8
    const kept = J(brief(t.tags));
    await page.click("#tk-close");
    await sleep(200);
    await page.click("#btn-edit");
    await page.waitFor(`Editor.active`, { what: "vào Chú thích" });
    await page.click(`#ed-tools .tool[data-tool="box"]`);
    const box = await page.eval(`(() => { const r = state.pageMetas.find(m => { const b = m.canvas.getBoundingClientRect(); return b.bottom > 200 && b.top < innerHeight - 200; }).canvas.getBoundingClientRect(); return [r.left + 40, Math.max(r.top, 150) + 60]; })()`);
    await ev("mouseMoved", box[0], box[1], 0);
    await ev("mousePressed", box[0], box[1], 1);
    for (let i = 1; i < 6; i++) await ev("mouseMoved", box[0] + i * 10, box[1] + i * 8, 1);
    await ev("mouseReleased", box[0] + 50, box[1] + 40, 0);
    await sleep(200);
    const drew = await page.eval(`Editor.hasUnsaved()`);
    await page.click("#btn-edit");
    await page.waitFor(`!Editor.active`, { timeout: 20000, what: "ra khỏi Chú thích" });
    await sleep(500);
    t = await tags();
    expect(drew && J(brief(t.tags)) === kept && t.tables.length === 1, `V8 vẽ chú thích rồi Áp dụng: tag còn nguyên: ${drew} ${J(brief(t.tags))}`);
    // Bôi đen trên trang có tag: phải hỏi trước; Quay lại thì chưa mất gì và vẫn ở chế độ sửa.
    await page.click("#btn-edit");
    await page.waitFor(`Editor.active`, { what: "vào Chú thích" });
    await sleep(700); // chú thích cũ của Nabu đang được nạp lên lớp sửa
    await page.click(`#ed-tools .tool[data-tool="redact"]`);
    await ev("mouseMoved", box[0], box[1] + 90, 0);
    await ev("mousePressed", box[0], box[1] + 90, 1);
    for (let i = 1; i < 6; i++) await ev("mouseMoved", box[0] + i * 10, box[1] + 90 + i * 4, 1);
    await ev("mouseReleased", box[0] + 50, box[1] + 110, 0);
    await sleep(200);
    await page.click("#btn-edit");
    await waitAsk();
    expect(/không còn được cộng/.test(await ask()), `V8 bôi đen trang có tag thì hỏi: ${J(await ask())}`);
    await page.click("#confirm-cancel");
    await sleep(300);
    expect((await page.eval(`Editor.active`)) && J(brief((await tags()).tags)) === kept, "V8 Quay lại: còn ở chế độ sửa, tag còn nguyên");
    await page.click("#btn-edit");
    await waitAsk();
    await page.click("#confirm-ok");
    await page.waitFor(`!Editor.active`, { timeout: 30000, what: "bôi đen xong" });
    await sleep(500);
    expect((await tags()).tags.length < JSON.parse(kept).length, "V8 đồng ý: trang thành ảnh, tag trên đó hết");
    await page.eval(`(async () => { await undo(); return true; })()`, { timeout: 30000 });
    await sleep(500);
    expect(J(brief((await tags()).tags)) === kept, "V8 Ctrl+Z lấy lại được tag");
    await page.clearToast();
    await page.eval(`(document.getElementById("btn-takeoff").click(), true)`);
    await quiet();

    // ---- V9
    await page.click("#tk-mode-label");
    await scan("1");
    await page.click("#tk-mode-shape");
    await page.eval(`(document.getElementById("tk-pages").value = "1", true)`);
    await page.click("#tk-sample");
    await clickAt(0, 64, 142);
    await sleep(200);
    await quiet();
    expect(!(await page.eval(`document.getElementById("tk-compare").hidden`)), "V9 hiện phần so nhãn với hình");
    const cmp = await page.eval(`document.getElementById("tk-compare").innerText`);
    expect(/có chỗ lệch/.test(cmp) && /C-1\s*3 nhãn · 3 hình/.test(cmp) && /1 hình không có nhãn/.test(cmp) && /C-2/.test(cmp), `V9 nội dung: ${J(cmp)}`);
    await page.click("#tk-save-tags");
    await waitAsk();
    expect(/cộng hai lần/.test(await ask()), `V9 hỏi trước khi cộng hai lần: ${J(await ask())}`);
    await pressOk("#confirm-cancel");
    expect(J(brief((await tags()).tags)) === kept, "V9 Hủy ⇒ không ghi gì");

    // ---- V10
    await page.eval(`(async () => { await deletePages([0]); return true; })()`, { timeout: 30000 }).catch(() => 0);
    await sleep(300);
    if (await ask()) await pressOk();
    await page.click("#tk-mode-tags");
    await quiet();
    t = await tags();
    expect(t.tags.every((x) => x.page === 1) && t.tags.length === 2, `V10 xóa trang 1 ⇒ còn tag của trang kia: ${J(brief(t.tags))}`);
    expect(/không còn khớp/.test(await text("tg-warn")), `V10 báo bảng cũ: ${await text("tg-warn")}`);
    await page.click("#tg-rebuild");
    await sleep(400);
    await quiet();
    t = await tags();
    expect(t.tables[0][1] === t.sig[0] && !/không còn khớp/.test(await text("tg-warn")), "V10 dựng lại bảng");
    // Bảng dài hơn trang: tag vẫn ghi được, bảng để nguyên và được báo.
    const many = await page.eval(`(async () => { const d = await PDFLib.PDFDocument.load(state.bytes); for (let i = 0; i < 260; i++) await TakeoffStore.writeTag(d, null, { page: 1, name: "D" + i, size: "", color: "#2563eb", pts: [{ bbox: [i, 5, i + 1, 6], src: "text" }] }, null, new Map()); await DocHistory.commitBytes(await d.save(), { render: false }); await renderAll(); return state.numPages; })()`, { timeout: 60000 });
    await quiet();
    await page.eval(`(document.getElementById("tg-new-name").value = "E-1", true)`);
    await page.click("#tg-new");
    await clickAt(0, 100, 560);
    await page.click("#tg-done");
    await sleep(900);
    await quiet();
    const e1 = (await tags()).tags.find((x) => x.name === "E-1");
    expect(many === 1 && e1 && e1.pts.length === 1 && !(await page.eval(`Takeoff.pending`)), `V10 bảng quá dài không chặn việc ghi tag: "${(await page.toast()).text}"`);
    expect(/không còn khớp/.test(await text("tg-warn")), "V10 bảng không dựng được thì được báo là cũ");
    await page.clearToast();
    await page.eval(`(async () => { await undo(); await undo(); return true; })()`, { timeout: 60000 });
    await sleep(500);
    await quiet();
    await save();
    expect(app.dialogs.unexpected().length === 0, `không hộp thoại bất ngờ: ${J(app.dialogs.unexpected())}`);

    // ---- V11
    d = await disk(file);
    await app.openPdf(fs.readFileSync(file), "mo-lai.pdf");
    await page.eval(`(document.getElementById("tk-panel").hidden && document.getElementById("btn-takeoff").click(), true)`);
    await page.click("#tk-mode-tags").catch(() => 0);
    await quiet();
    const l = await list();
    expect(l.length === d.tags.length && l.reduce((a, r) => a + Number(r[2]), 0) === Core.tagTotal(d.tags), `V11 mở lại: ${J(l)}`);
    await page.click("#tg-all");
    await page.eval(`(I18N.setLang("en"), true)`);
    await sleep(200);
    const en = await page.eval(`document.getElementById("tk-panel").innerText`);
    expect(!/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(en), `V11 tiếng Anh sạch chữ Việt: ${J(en.slice(0, 900))}`);
    await page.eval(`(I18N.setLang("vi"), true)`);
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
