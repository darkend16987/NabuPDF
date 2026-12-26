"use strict";

// BI-152 + BI-130 — FILE ĐÃ KÝ có tag bóc khối lượng, trong app Electron THẬT, ghi đĩa THẬT, OpenSSL chấm chữ ký.
//
//   G1  đếm, lưu tag, đặt bảng, ghi cao độ tầng ⇒ "Lưu nối thêm": byte cũ còn nguyên, chữ ký hợp lệ, đọc lại từ đĩa đủ tag
//   G2  mở lại từ đĩa, sửa thuộc tính + xoá một tag ⇒ nối lần hai: chữ ký vẫn hợp lệ, tag đã xoá không sống lại, bảng đổi theo
//   G3  tag trong file ký có hình thật: một trình vẽ độc lập (PyMuPDF) thấy mực đúng chỗ, không chỉ có dữ liệu ẩn
//
// "OpenSSL xác nhận" KHÔNG phải "Acrobat/Foxit cho là không bị sửa": thêm chú thích sau khi ký thì trình đọc có thể vẫn cảnh báo.
// Cần openssl và .venv; thiếu ⇒ thoát mã 2.   Chạy:  cd desktop ; npm run e2e -- takeoff-signed

const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { PDFDocument, StandardFonts, degrees } = require("pdf-lib");
const { launch, DESKTOP } = require("./lib/app-driver");
const Store = require("../renderer/takeoff-store.js");

const ROOT = path.join(DESKTOP, "..");
const PY = path.join(ROOT, ".venv", "Scripts", "python.exe");
const PYENV = { encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf-8" } };
const skip = (why) => { console.log("BỎ QUA: " + why); process.exit(2); };
if (!fs.existsSync(PY)) skip(`không thấy ${PY}`);
try { execFileSync("openssl", ["version"], { stdio: "ignore" }); } catch (_) { skip("không có openssl trong PATH"); }

const failures = [];
const expect = (cond, msg) => { console.log(`  ${cond ? "ok  " : "SAI "} ${msg}`); if (!cond) failures.push(msg); };
const J = (x) => JSON.stringify(x);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function drawing() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const rot of [0, 90]) {
    const p = doc.addPage([600, 420]);
    p.setRotation(degrees(rot));
    for (const x of [60, 160, 260]) p.drawText("C-1 (22x40)", { x, y: 300, size: 8, font });
    p.drawText("C-2 (30x30)", { x: 60, y: 200, size: 8, font });
  }
  return Buffer.from(await doc.save());
}
function verify(file) {
  try { return { code: 0, out: execFileSync(PY, [path.join(ROOT, "tools", "verify_pdf_signatures.py"), file], PYENV).trim() }; }
  catch (e) { return { code: e.status, out: String(e.stdout || "").trim() }; }
}
const disk = async (file) => Store.read(await PDFDocument.load(fs.readFileSync(file)));
const brief = (tags) => tags.map((t) => [t.page, t.name, t.pts.length]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
// Số điểm ảnh đổi khi vẽ có và không có chú thích, trong khung (hệ đang hiển thị) của từng tag.
const INK = `import sys,json,fitz
d=fitz.open(sys.argv[1]);out=[]
for pno,box in json.loads(sys.argv[2]):
    p=d[pno-1];c=fitz.Rect(box)+(-4,-4,4,4)
    a,b=[p.get_pixmap(matrix=fitz.Matrix(3,3),clip=c,annots=x).samples for x in (True,False)]
    out.append(sum(1 for i in range(0,len(a),3) if a[i:i+3]!=b[i:i+3]))
print(json.dumps(out))`;

(async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-tk-signed-"));
  const DOC = path.join(work, "ban-ve.pdf");
  fs.writeFileSync(path.join(work, "goc.pdf"), await drawing());
  let app;
  try {
    const fx = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, "tools", "signed_fixture.js"), path.join(work, "fx")], { encoding: "utf8", env: { ...process.env, NABU_FIXTURE_IN: path.join(work, "goc.pdf") } }).trim().split(/\r?\n/).pop());
    const ORIGINAL = fs.readFileSync(fx.signed);
    fs.writeFileSync(DOC, ORIGINAL);
    if (verify(DOC).code !== 0) skip("file ký gốc không hợp lệ theo OpenSSL");

    app = await launch();
    const page = await app.ready({ sidecar: true });
    const quiet = () => page.waitFor(`document.getElementById("tk-stop").hidden && !/Đang (ghi|đọc)/.test(document.getElementById("tg-status").textContent)`, { timeout: 30000, what: "ghi xong" });
    const nTags = (n) => page.waitFor(`document.querySelectorAll("#tg-rows .tg-row").length === ${n}`, { what: `${n} tag trong thẻ Đã lưu` });
    const text = (id) => page.eval(`document.getElementById(${J(id)}).textContent`);
    const set = (id, v) => page.eval(`(() => { const i = document.getElementById(${J(id)}); i.value = ${J(v)}; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    const clickAt = async (i, x, y) => {
      const [cx, cy] = await page.eval(`(async () => { const m = state.pageMetas[${i}], v = document.getElementById("viewer"); v.scrollTo({ top: v.scrollTop + m.canvas.getBoundingClientRect().top + ${y} * state.scale - innerHeight / 2, behavior: "instant" });
        await new Promise(r => setTimeout(r, 150)); const r = m.canvas.getBoundingClientRect(); return [r.left + ${x} * state.scale, r.top + ${y} * state.scale]; })()`);
      for (const [type, buttons] of [["mouseMoved", 0], ["mousePressed", 1], ["mouseReleased", 0]]) await page.cdp.send("Input.dispatchMouseEvent", { type, x: cx, y: cy, button: "left", buttons, clickCount: 1 });
      await sleep(150);
    };
    const open = async () => {
      await app.openPdf(fs.readFileSync(DOC), "ban-ve.pdf", { srcPath: DOC });
      await page.eval(`(document.getElementById("tk-panel").hidden && document.getElementById("btn-takeoff").click(), true)`);
      await page.waitFor(`!document.getElementById("tk-panel").hidden`, { what: "bảng mở" });
    };
    // Lưu bằng đúng hàm của Ctrl+S, chọn nút đầu của hộp hỏi (Lưu nối thêm).
    const saveAppend = async (what) => {
      const before = fs.readFileSync(DOC);
      app.dialogs.answer({ showMessageBox: [0] });
      await page.clearToast();
      await page.eval(`(async () => { await saveDoc(); return true; })()`, { timeout: 60000 });
      const box = app.dialogs.calls().map((c) => c.options.buttons);
      const said = (await page.toast()).text;
      const now = fs.readFileSync(DOC);
      const v = verify(DOC);
      expect(box.length === 1 && /Lưu nối thêm/.test(box[0][0]) && /^Đã lưu nối thêm/.test(said), `${what} hỏi một lần rồi nối: "${said}"`);
      expect(now.length > before.length && now.subarray(0, before.length).equals(before), `${what} byte cũ còn nguyên, thêm ${now.length - before.length} B`);
      expect(v.code === 0, `${what} OpenSSL: chữ ký còn hợp lệ (${v.out})`);
    };

    // ---- G1
    await open();
    await page.eval(`(document.getElementById("tk-pages").value = "1-2", true)`);
    await page.click("#tk-scan");
    await sleep(80);
    await quiet();
    await page.click("#tk-save-tags");
    await nTags(4);
    await quiet();
    await set("tg-levels", "Tầng 1 = 0\nTầng 2 = 3,6");
    await page.click("#tg-levels-save");
    await sleep(300);
    await quiet();
    await page.click("#tg-table");
    await clickAt(1, 60, 330);
    await page.waitFor(`document.querySelectorAll("#tg-tables > *").length > 0`, { what: "bảng" });
    await quiet();
    await saveAppend("G1");
    let d = await disk(DOC);
    expect(J(brief(d.tags)) === J([[1, "C-1", 3], [1, "C-2", 1], [2, "C-1", 3], [2, "C-2", 1]]), `G1 đọc lại từ đĩa: ${J(brief(d.tags))}`);
    expect(d.tables.length === 1 && d.set.levels.length === 2 && !d.unread.length, `G1 bảng và cao độ tầng: ${d.tables.length} ${J(d.set.levels)}`);

    // ---- G3
    const boxes = d.tags.flatMap((t) => t.pts.map((p) => [t.page, p.bbox]));
    const ink = JSON.parse(execFileSync(PY, ["-c", INK, DOC, J(boxes)], PYENV));
    expect(ink.length === 8 && ink.every((n) => n > 100), `G3 PyMuPDF vẽ ra dấu ở cả 8 điểm: ${J(ink)}`);

    // ---- G2
    await open();
    await nTags(4);
    await page.eval(`(document.querySelectorAll("#tg-rows .tg-go")[0].click(), true)`);
    await sleep(200);
    await set("tg-zone", "Khu A");
    await page.click("#tg-apply");
    await sleep(300);
    await quiet();
    await page.eval(`(document.querySelectorAll("#tg-rows .tg-go")[1].click(), true)`);
    await sleep(200);
    await page.click("#tg-delete");
    await sleep(300);
    if (!(await page.eval(`document.getElementById("confirm-modal").hidden`))) await page.click("#confirm-ok");
    await nTags(3);
    await quiet();
    await saveAppend("G2");
    d = await disk(DOC);
    expect(J(brief(d.tags)) === J([[1, "C-1", 3], [2, "C-1", 3], [2, "C-2", 1]]), `G2 tag đã xoá không sống lại: ${J(brief(d.tags))}`);
    expect(d.tags.filter((t) => t.zone === "Khu A").length === 1, `G2 thuộc tính mới có trong file: ${J(d.tags.map((t) => t.zone))}`);
    const total = JSON.parse(d.tables[0].sig).reduce((a, r) => a + r[r.length - 1], 0);
    expect(total === 7, `G2 bảng trên bản vẽ đổi theo: ${total}`);
    await open();
    await nTags(3);
    expect((await text("tg-total")) === "Tổng: 7", `G2 mở lại trong app: ${await text("tg-total")}`);
    expect(app.dialogs.unexpected().length === 0, "không hộp thoại bất ngờ");
  } catch (e) {
    failures.push(e.message);
    console.log("LỖI:", e.stack);
  } finally {
    if (app) await app.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
  console.log(failures.length ? `\nHỎNG ${failures.length}:\n - ${failures.join("\n - ")}` : "\nĐẠT");
  process.exit(failures.length ? 1 : 0);
})();
