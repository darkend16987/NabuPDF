"use strict";

// BI-160 — XUẤT EXCEL từ màn So sánh bản vẽ, trong app Electron THẬT + sidecar THẬT.
//
//   E1  chế độ Bản vẽ có nút Xuất Excel; thanh công cụ không tràn khỏi cửa sổ
//   E2  bỏ tick một vùng ⇒ file trên đĩa thiếu đúng vùng đó; trang bị bỏ khỏi bản B vẫn có mặt
//   E3  mỗi dòng đủ hai ảnh; cột diễn giải nêu chữ đổi
//   E4  bỏ tick hết mà còn trang bị bỏ ⇒ nút vẫn bấm được; hai file giống nhau ⇒ không có nút
//   E5  hủy hộp Lưu ⇒ im lặng, không để lớp phủ treo
//
// Chạy:  cd desktop ; node e2e/compare-excel.e2e.js     (hoặc: npm run e2e -- compare-excel)
// NABU_E2E_KEEP=<thư mục> ⇒ giữ lại file .xlsx và ảnh màn hình để xem bằng mắt.

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");
const { launch } = require("./lib/app-driver");

const failures = [];
const expect = (cond, msg) => {
  console.log(`  ${cond ? "ok  " : "SAI "} ${msg}`);
  if (!cond) failures.push(msg);
};
const J = (x) => JSON.stringify(x);

async function drawing(newer) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const sheet = (no) => {
    const p = doc.addPage([1190, 842]);
    p.drawRectangle({ x: 20, y: 20, width: 1150, height: 802, borderWidth: 1, borderColor: rgb(0, 0, 0) });
    p.drawText(no, { x: 1000, y: 40, size: 12, font });
    return p;
  };
  const p = sheet("KC-101");
  const line = (x0, y0, x1, y1) => p.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 2 });
  p.drawRectangle({ x: 300, y: 300, width: 400, height: 250, borderWidth: 2, borderColor: rgb(0, 0, 0) });
  p.drawText(newer ? "D1 (220x500)" : "D1 (220x400)", { x: 450, y: 420, size: 14, font });
  if (newer) line(900, 150, 1000, 200);
  else line(100, 650, 250, 650);
  if (!newer) {
    const q = sheet("KC-102"); // tờ bị bỏ ở bản mới
    for (let y = 80; y < 760; y += 30) q.drawLine({ start: { x: 60, y }, end: { x: 1100, y }, thickness: 1 });
  }
  return Buffer.from(await doc.save());
}

const READ = `
import sys, json
from openpyxl import load_workbook
ws = load_workbook(sys.argv[1]).active
pics = {}
for im in ws._images:
    r = im.anchor._from.row + 1
    pics[r] = pics.get(r, "") + "AB"[im.anchor._from.col - 4]
print(json.dumps([[*(c.value for c in r[:4]), pics.get(r[0].row, ""), r[6].value] for r in ws.iter_rows(min_row=2)]))
`;

(async () => {
  const dir = process.env.NABU_E2E_KEEP || fs.mkdtempSync(path.join(os.tmpdir(), "nabu-cmpxl-"));
  const PY = path.join(__dirname, "..", "..", ".venv", "Scripts", "python.exe");
  const A = path.join(dir, "ket-cau A.pdf");
  const B = path.join(dir, "ket-cau B.pdf");
  fs.writeFileSync(A, await drawing(false));
  fs.writeFileSync(B, await drawing(true));
  const script = path.join(dir, "read.py");
  fs.writeFileSync(script, READ);
  const readXlsx = (f) => JSON.parse(execFileSync(PY, [script, f], { encoding: "utf8" }));

  const app = await launch();
  try {
    const page = await app.ready({ sidecar: true });
    const compare = async (a, b) => {
      app.dialogs.answer({ showOpenDialog: [[a], [b]] });
      await page.eval(`(window.Compare.open(), true)`);
      for (const s of ["a", "b"]) {
        await page.click(`#cmp2-pick-${s}`);
        await page.waitFor(`document.getElementById("cmp2-${s}-name").textContent !== "Chưa chọn"`, { what: "chọn file " + s });
      }
      await page.eval(`(() => { const m = document.getElementById("cmp2-mode"); m.value = "drawing"; m.onchange(); return true; })()`);
      await page.click("#cmp2-run");
      await page.waitFor(`!document.getElementById("compare-view").hidden && document.getElementById("overlay").hidden`, { timeout: 60000, what: "so sánh xong" });
    };
    const btn = () => page.eval(`(() => { const b = document.getElementById("compare-xlsx"); return { hidden: b.hidden, disabled: b.disabled }; })()`);
    const save = async (name) => {
      const f = path.join(dir, name);
      app.dialogs.answer({ showSaveDialog: [f] });
      await page.click("#compare-xlsx");
      for (let i = 0; i < 150 && !fs.existsSync(f); i++) await new Promise((r) => setTimeout(r, 200));
      await page.waitFor(`document.getElementById("overlay").hidden`, { what: "lớp phủ đóng" });
      return fs.existsSync(f) ? readXlsx(f) : null;
    };

    // ---- E1
    await compare(A, B);
    expect(J(await btn()) === J({ hidden: false, disabled: false }), `E1 nút Xuất Excel: ${J(await btn())}`);
    const over = await page.eval(`(() => { const b = document.querySelector("#compare-view .compare-bar"); return [b.scrollWidth - b.clientWidth, innerWidth]; })()`);
    expect(over[0] <= 0, `E1 thanh công cụ không tràn ngang (thừa ${over[0]} px, cửa sổ ${over[1]} px)`);
    if (process.env.NABU_E2E_KEEP) await page.screenshot(path.join(dir, "man-so-sanh.png"));

    // ---- E3 (đủ mọi vùng)
    const all = await save("tat-ca.xlsx");
    console.log("  " + J(all));
    expect(all && all.length === 4, `E3 đủ 4 điểm khác nhau: ${all && all.length}`);
    expect(all && all.every((r) => r[4] === (r[2] === "—" ? "A" : "AB")), `E3 dòng nào cũng đủ ảnh: ${J(all && all.map((r) => r[4]))}`);
    expect(all && all.some((r) => r[5].includes("“D1 (220x400)” → “D1 (220x500)”")), "E3 diễn giải nêu chữ đổi");

    // ---- E2
    const picked = await page.eval(`(() => { const rows = [...document.querySelectorAll(".cmp-change-row")]; const r = rows.find(x => x.querySelector(".cmp-change.ins")); r.querySelector(".cmp-pick").click(); return rows.length; })()`);
    const some = await save("bo-mot-vung.xlsx");
    expect(picked === 4 && some && some.length === 3 && !some.some((r) => r[3] === "Thêm"), `E2 bỏ tick vùng "thêm": ${J(some && some.map((r) => r[3]))}`);
    expect(some && some.some((r) => r[2] === "—"), "E2 trang bị bỏ khỏi bản B vẫn có mặt");

    // ---- E4
    await page.eval(`(document.getElementById("cmp-pick-all").click(), document.getElementById("cmp-pick-all").checked && document.getElementById("cmp-pick-all").click(), true)`);
    expect((await btn()).disabled === false, "E4 bỏ tick hết, còn trang bị bỏ ⇒ vẫn xuất được");
    const only = await save("chi-trang-bi-bo.xlsx");
    expect(only && only.length === 1 && only[0][2] === "—", `E4 chỉ còn trang bị bỏ: ${J(only)}`);

    // ---- E5
    await page.clearToast();
    app.dialogs.answer({ showSaveDialog: [null] });
    await page.click("#compare-xlsx");
    for (let i = 0; i < 100 && !app.dialogs.calls().length; i++) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 300));
    expect(await page.eval(`document.getElementById("overlay").hidden`), "E5 hủy hộp Lưu ⇒ lớp phủ đã đóng");
    expect(!/lỗi|Không/.test((await page.toast()).text), `E5 hủy ⇒ không báo lỗi: ${J((await page.toast()).text)}`);
    await page.click("#compare-close");

    await compare(A, A);
    expect((await btn()).hidden === true, "E4 hai file giống nhau ⇒ không có nút");
  } finally {
    await app.close();
    if (!process.env.NABU_E2E_KEEP) fs.rmSync(dir, { recursive: true, force: true });
  }

  console.log(failures.length ? `\nHỎNG ${failures.length}:\n - ${failures.join("\n - ")}` : "\nĐẠT");
  process.exit(failures.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
