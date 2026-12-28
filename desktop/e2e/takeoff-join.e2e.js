"use strict";

// Ghép trang có tag của file khác (BI-162) và so chiều dày sàn vẽ với chiều dày khai, trong app thật.
//
// Cột 220x400 từ 0 đến 3,6 m, tính đến đáy sàn, đáp án tính tay:
//   file A sàn 200: 0,088 × 3,4 = 0,2992 → 0,299      file B sàn 120: 0,088 × 3,48 = 0,30624 → 0,306
//   B đem tính theo A: 0,299
//
//   J1  chèn trang của B vào A ⇒ toast nói ngay và có nút mở phần đếm; cột của B "chưa tính", cột của A không đổi
//   J2  ghi cao độ tầng ⇒ hỏi; "Để riêng" thì vẫn chưa tính, "Tính theo cao độ này" thì ra số
//   J3  Ctrl+Z trả lại đúng trạng thái chờ; ghép về file cùng cao độ thì không hỏi gì
//   J4  thay trang, ghép file, gộp file: cùng một cách
//   J5  sàn vẽ dày khác số khai ⇒ nhắc; khai lại cho khớp thì hết
//   J6  "Tách thành nhiều file" qua sidecar thật ⇒ file con còn cao độ tầng
//   J8  hai file chọn khác nhau về bê tông lanh tô ⇒ giữ cách của file này và báo (BI-163); gộp hai diện tường khai trát khác nhau ⇒
//       phần trát để trống, hộp hỏi nói ra (BI-164)
//   J7  tiếng Anh không sót chữ Việt
//
// Chạy:  cd desktop ; node e2e/takeoff-join.e2e.js     (hoặc: npm run e2e -- takeoff-join)

const fs = require("fs");
const os = require("os");
const path = require("path");
const { PDFDocument, PDFHexString } = require("pdf-lib");
const { launch } = require("./lib/app-driver");
const Store = require("../renderer/takeoff-store.js");
const Area = require("../renderer/takeoff-area.js");
const Wall = require("../renderer/takeoff-wall.js");

const failures = [];
const expect = (cond, msg) => {
  console.log(`  ${cond ? "ok  " : "SAI "} ${msg}`);
  if (!cond) failures.push(msg);
};
const J = (x) => JSON.stringify(x);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lv = (s) => [{ name: "Tầng 1", z: 0, s: 0, d: 0 }, { name: "Tầng 2", z: 3600, s, d: 500 }];

/** Một trang có cột `name`; `old` = như v0.2.86 đã ghi (chưa có dấu đối chiếu). */
async function make(name, levels, { old, slab } = {}) {
  const doc = await PDFDocument.create();
  doc.addPage([600, 400]);
  if (levels) Store.writeSettings(doc, { levels, rule: "under" });
  const base = { page: 1, size: "", color: "#2563eb" };
  await Store.writeTag(doc, null, { ...base, name, calc: "sec", sec: "220x400", z0: "0.000", z1: "3.600", pts: [{ bbox: [100, 50, 111, 70], src: "text" }] }, null, new Map());
  if (slab) {
    Store.writeScale(doc, { page: 1, a: [0, 0, 100, 0], la: 2000, b: [0, 0, 0, 100], lb: 2000, snap: true }, "tỷ lệ", new Map());
    await Store.writeTag(doc, null, { ...base, name: "S1", kind: "slab", calc: "shape", h: slab, floor: "Tầng 2", pts: [Area.region([[200, 100], [450, 100], [450, 300], [200, 300]], [])] }, null, new Map());
  }
  if (old) {
    for (const r of doc.getPage(0).node.Annots().asArray()) {
      const a = doc.context.lookup(r);
      const { lv: _, ...d } = JSON.parse(a.get(Store.KEY).decodeText());
      a.set(Store.KEY, PDFHexString.fromText(J(d)));
    }
  }
  return Buffer.from(await doc.save());
}

/** Mỗi tường 5 × 3 m dày 200, lanh tô 1300x100 x2 = 0,052 m³. */
async function walls(list, rc) {
  const doc = await PDFDocument.create();
  doc.addPage([600, 400]);
  Store.writeScale(doc, { page: 1, a: [0, 0, 100, 0], la: 2000, b: [0, 0, 0, 100], lb: 2000, snap: true }, "tỷ lệ", new Map());
  for (const [i, o] of list.entries()) await Store.writeTag(doc, null, { page: 1, size: "", color: "#2563eb", kind: "brick", calc: "len", th: "200", h: "3000", s: "", floor: "Tầng 1", conc: "LT 1300x100 x2", pts: [Wall.wall([[100, 50 + 60 * i], [350, 50 + 60 * i]], false, 1)], ...o }, null, new Map());
  if (rc) Store.writeSettings(doc, { levels: [], rule: "under", rc });
  return Buffer.from(await doc.save());
}

(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-join-"));
  const save = (name, bytes) => { const f = path.join(out, name); fs.writeFileSync(f, bytes); return f; };
  const A = save("a.pdf", await make("A-1", lv(200)));
  const B = save("b.pdf", await make("B-1", lv(120)));
  const OLD = save("b-cu.pdf", await make("B-1", lv(120), { old: true }));
  const SAME = save("c.pdf", await make("C-1", lv(200)));
  const S = save("san.pdf", await make("A-1", lv(120), { slab: "100" }));
  const app = await launch();
  try {
    const page = await app.ready({ sidecar: true });
    const open = async (f) => { await app.openPdf(fs.readFileSync(f), path.basename(f), { srcPath: f }); await page.clearToast(); };
    const quiet = async () => {
      await sleep(120);
      await page.waitFor(`document.getElementById("overlay").hidden && !/Đang (ghi|đọc)/.test(document.getElementById("tg-status").textContent)`, { timeout: 30000, what: "xong việc" });
    };
    const text = (id) => page.eval(`document.getElementById(${J(id)}).textContent`);
    const field = (id, v) => page.eval(`(() => { const i = document.getElementById(${J(id)}); i.value = ${J(v)}; i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    const show = () => page.eval(`(async () => TakeoffStore.read(await PDFLib.PDFDocument.load(state.bytes)).tags.map(t => { const q = TakeoffVolume.quantity(t); return [t.name, q.state === "ok" ? TakeoffVolume.litres(q.mm3) : q.why]; }))()`, { timeout: 30000 });
    const asking = () => page.waitFor(`!document.getElementById("confirm-modal").hidden`, { what: "hộp hỏi" });
    const insert = async (f, at = 1) => { await page.eval(`(async () => { const b = Uint8Array.from(atob(${J(fs.readFileSync(f).toString("base64"))}), c => c.charCodeAt(0)); await insertBuffersAt([b], ${at}); return true; })()`, { timeout: 60000 }); await quiet(); };
    const levels = async () => { await page.click("#tg-levels-save"); };
    const WAIT = [["A-1", 299], ["B-1", "levels"]];

    // ---- J1
    await open(A);
    await page.eval(`(async () => { await insertBuffersAt([Uint8Array.from(atob(${J(fs.readFileSync(B).toString("base64"))}), c => c.charCodeAt(0))], 1, "b.pdf"); return true; })()`, { timeout: 60000 });
    expect(/^Đã nhận 1 trang từ b\.pdf\. Chưa tính khối lượng của B-1/.test(await text("toast")), `J1 kéo trang từ cửa sổ khác: ${await text("toast")}`);
    for (const f of [B, OLD]) {
      await open(A);
      await insert(f);
      const t = await page.eval(`(() => { const x = document.getElementById("toast"); return [x.textContent, (x.querySelector("button") || {}).textContent]; })()`);
      expect(/^Đã chèn 1 trang .*Chưa tính khối lượng của B-1: sàn, dầm ở đó khác file này hoặc chưa khai\./.test(t[0]) && t[1] === "Mở phần đếm", `J1 ${path.basename(f)}: toast: ${J(t)}`);
      expect(J(await show()) === J(WAIT), `J1 cột của B chưa tính, của A giữ nguyên: ${J(await show())}`);
    }
    await page.click("#toast button");
    await page.waitFor(`!document.getElementById("tk-panel").hidden && document.querySelectorAll("#tg-rows .tg-row").length === 2`, { what: "bảng mở với hai tag" });
    await quiet();
    const warn = await text("tg-warn");
    expect(/có thể vì trang lấy từ file khác: B-1 tr\. 2 \(1\)/.test(warn) && /Muốn tính B-1 tr\. 2 theo cao độ của file này/.test(warn) && !/A-1/.test(warn), `J1 bảng nói lý do và cách xử lý: ${warn}`);
    expect(/Bê tông: 0,299 m³ · chưa tính 1/.test(await text("tg-concrete")), `J1 tổng: ${await text("tg-concrete")}`);
    if (process.env.TAGS_SHOT) await page.screenshot(path.join(process.env.TAGS_SHOT, "join.png"));

    // ---- J2
    await page.eval(`(document.getElementById("tg-levels").closest("details").open = true)`);
    await levels();
    await asking();
    expect(/^B-1 tr\. 2 đã đếm theo sàn, dầm khác/.test(await text("confirm-msg")), `J2 hỏi: ${await text("confirm-msg")}`);
    const steps = () => page.eval(`history.undo.length`);
    const was = await steps();
    await page.eval(`(document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })), true)`);
    await quiet();
    expect((await page.eval(`document.getElementById("confirm-modal").hidden`)) && (await steps()) === was, "J2 Esc ở hộp hỏi thì không ghi gì");
    await levels();
    await asking();
    await page.click("#confirm-third");
    await quiet();
    expect((await steps()) === was + 1 && J(await show()) === J(WAIT), `J2 để riêng thì vẫn chưa tính: ${J(await show())}`);
    await levels();
    await asking();
    await page.click("#confirm-ok");
    await quiet();
    expect(J(await show()) === J([["A-1", 299], ["B-1", 299]]) && !/Chưa tính/.test(await text("tg-warn")), `J2 đồng ý thì ra số: ${J(await show())} ${await text("tg-warn")}`);
    await levels();
    await quiet();
    expect(await page.eval(`document.getElementById("confirm-modal").hidden`), "J2 lần sau không hỏi lại");

    // ---- J3
    const back = async (want) => { for (let i = 0; i < 4 && J(await show()) !== J(want); i++) { await page.eval(`(async () => { await undo(); return true; })()`, { timeout: 30000 }); await quiet(); } return show(); };
    expect(J(await back(WAIT)) === J(WAIT), "J3 Ctrl+Z trả lại trạng thái chờ xem lại");
    await field("tg-levels", "Tầng 1 = 0; sàn 0; dầm 0\nTầng 2 = 3,6; sàn 120; dầm 500");
    await levels();
    await quiet();
    expect((await page.eval(`document.getElementById("confirm-modal").hidden`)) && J(await show()) === J([["A-1", 306], ["B-1", 306]]), `J3 khai lại đúng như file B thì khỏi hỏi: ${J(await show())}`);
    await open(A);
    await insert(SAME);
    expect(/^Đã chèn 1 trang [^.]*\.$/.test(await text("toast")) && J(await show()) === J([["A-1", 299], ["C-1", 299]]), `J3 cùng cao độ thì không nhắc: ${await text("toast")}`);

    // ---- J4
    await open(A);
    await insert(SAME);
    await page.eval(`(() => { state.selected = new Set([1]); window.__op = replaceSelectedWith(Uint8Array.from(atob(${J(fs.readFileSync(B).toString("base64"))}), c => c.charCodeAt(0)), "b.pdf"); return true; })()`);
    await page.waitFor(`!document.getElementById("replace-modal").hidden`, { what: "hộp thay trang" });
    await page.click("#replace-ok");
    await page.eval(`(async () => { await window.__op; return true; })()`, { timeout: 30000 });
    expect(J(await show()) === J(WAIT) && /Chưa tính khối lượng của B-1/.test(await text("toast")), `J4 thay trang: ${J(await show())}`);
    await open(A);
    app.dialogs.answer({ showOpenDialog: [[B]] });
    await page.eval(`(window.__op = mergeFiles(), true)`);
    await page.waitFor(`!document.getElementById("pos-modal").hidden`, { what: "hộp vị trí" });
    await page.eval(`(() => { const m = document.getElementById("pos-mode"); m.value = "end"; m.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
    await page.click("#pos-ok");
    await page.eval(`(async () => { await window.__op; return true; })()`, { timeout: 30000 });
    expect(J(await show()) === J(WAIT) && /Chưa tính khối lượng của B-1/.test(await text("toast")), `J4 ghép file: ${J(await show())}`);
    await open(A); // tài liệu sạch, để gộp xong không bị hỏi bỏ thay đổi
    const joined = path.join(out, "gop.pdf");
    app.dialogs.answer({ showSaveDialog: [joined] });
    await page.eval(`(async () => { const b = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0)); combineList = [{ name: "a", bytes: b(${J(fs.readFileSync(A).toString("base64"))}), pages: 1 }, { name: "b", bytes: b(${J(fs.readFileSync(B).toString("base64"))}), pages: 1 }]; await runCombine(); return true; })()`, { timeout: 60000 });
    expect(J(await show()) === J(WAIT) && /Chưa tính khối lượng của B-1/.test(await text("toast")), `J4 gộp file: giữ cao độ của file đầu: ${J(await show())} ${await text("toast")}`);
    await page.clearToast();

    // ---- J5
    await open(S);
    await quiet();
    if (await page.eval(`document.getElementById("tk-panel").hidden`)) await page.eval(`(document.getElementById("btn-takeoff").click(), true)`);
    await page.click("#tk-mode-tags");
    await page.waitFor(`document.querySelectorAll("#tg-rows .tg-row").length === 2`, { what: "tag của file có sàn" });
    await quiet();
    expect(/khác với sàn đã vẽ.*: Tầng 2 \(khai 120, vẽ 100\)/.test(await text("tg-warn")), `J5 nhắc: ${await text("tg-warn")}`);
    await page.eval(`(document.getElementById("tg-levels").closest("details").open = true)`);
    await field("tg-levels", "Tầng 1 = 0; sàn 0; dầm 0\nTầng 2 = 3,6; sàn 100; dầm 500");
    await levels();
    await quiet();
    // 0,088 × 3,5 = 0,308; sàn 250 × 200 pt × (20 mm)² = 20 m² × 0,1 = 2
    expect(!/khác với sàn đã vẽ/.test(await text("tg-warn")) && J((await show()).map((x) => x[1])) === J([308, 2000]), `J5 khai lại thì hết nhắc: ${J(await show())}`);

    // ---- J6
    await open(A);
    await insert(SAME);
    const parts = await page.eval(`(async () => {
      let s = ""; const b = state.bytes; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
      const r = await (await sidecarFetch("/split", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pdf_b64: btoa(s), mode: "every", size: 1 }) })).json();
      return [r.success, r.count, r.data_b64]; })()`, { timeout: 60000 });
    const zip = save("tach.zip", Buffer.from(parts[2] || "", "base64"));
    const py = path.join(__dirname, "..", "..", ".venv", "Scripts", "python.exe");
    require("child_process").execFileSync(py, ["-c", "import sys,zipfile;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])", zip, path.join(out, "tach")]);
    const kids = [];
    for (const f of fs.readdirSync(path.join(out, "tach")).sort()) {
      await open(path.join(out, "tach", f));
      kids.push(...(await show()));
    }
    expect(parts[1] === 2 && J(kids) === J([["A-1", 299], ["C-1", 299]]), `J6 file con vẫn ra đúng số: ${J(kids)}`);

    // ---- J8
    const W1 = save("w1.pdf", await walls([{ name: "T1" }]));
    const W2 = save("w2.pdf", await walls([{ name: "T2" }], "sum"));
    const conc = () => page.eval(`(async () => (TakeoffCore.concrete(TakeoffStore.read(await PDFLib.PDFDocument.load(state.bytes)).tags) || {}).l || 0)()`);
    await open(W1);
    await insert(W2);
    expect(/nay đều tách riêng khỏi tổng bê tông/.test(await text("toast")) && (await conc()) === 0, `J8 chèn file cộng vào file tách: ${await text("toast")} ${await conc()}`);
    await open(W2);
    await insert(W1);
    expect(/nay đều cộng vào tổng bê tông/.test(await text("toast")) && (await conc()) === 104, `J8 chiều ngược lại: ${await text("toast")} ${await conc()}`);
    await open(W2);
    await insert(W2);
    expect(/^Đã chèn 1 trang [^.]*\.$/.test(await text("toast")) && (await conc()) === 104, `J8 cùng một cách thì không báo: ${await text("toast")}`);
    await open(save("w3.pdf", await walls([{ name: "T1", tf: "in" }, { name: "T2", tf: "in", tp: "2000" }])));
    if (await page.eval(`document.getElementById("tk-panel").hidden`)) await page.eval(`(document.getElementById("btn-takeoff").click(), true)`);
    await page.click("#tk-mode-tags");
    await page.waitFor(`document.querySelectorAll("#tg-rows .tg-row").length === 2`, { what: "hai diện tường" });
    await quiet();
    expect(/trong 25,000 m²/.test(await text("tg-plaster")), `J8 trát trước khi gộp 15 + 10: ${await text("tg-plaster")}`);
    await page.eval(`([...document.querySelectorAll("#tg-rows .tg-row")].find(r => r.querySelector(".tk-name").textContent === "T2").querySelector(".tg-go").click(), true)`);
    await sleep(300);
    await field("tg-name", "T1");
    await page.click("#tg-apply");
    await asking();
    expect(/phần trát để trống/.test(await text("confirm-msg")), `J8 hộp hỏi: ${await text("confirm-msg")}`);
    await page.click("#confirm-ok");
    await quiet();
    expect(/chưa khai 1 diện/.test(await text("tg-plaster")) || (await page.eval(`document.getElementById("tg-plaster").hidden`)), `J8 gộp xong phần trát để trống: ${await text("tg-plaster")}`);
    await page.clearToast();

    // ---- J7
    await open(A);
    await page.eval(`(I18N.setLang("en"), true)`);
    await insert(B);
    const said = await page.eval(`(() => { const x = document.getElementById("toast"); return [x.childNodes[0].textContent.split(". ").slice(1).join(". "), x.querySelector("button").textContent]; })()`);
    await page.click("#toast button");
    await page.waitFor(`document.querySelectorAll("#tg-rows .tg-row").length === 2 && document.getElementById("tg-warn").textContent && !document.getElementById("tg-levels-save").disabled`, { what: "bảng tiếng Anh" });
    await sleep(300);
    const VN = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹấầậẩẫắằặẳẵếềệểễốồộổỗớờợởỡứừựửữ]/i;
    const en = [...said, await text("tg-warn")];
    await page.click("#tg-levels-save");
    await asking();
    en.push(await text("confirm-msg"), await text("confirm-ok"), await text("confirm-third"), await text("confirm-cancel"));
    await page.click("#confirm-cancel");
    expect(en.every((x) => x && !VN.test(x)), `J7 tiếng Anh sạch: ${J(en)}`);
    await page.eval(`(I18N.setLang("vi"), true)`);
  } catch (err) {
    failures.push(err.stack || String(err));
  } finally {
    await app.close();
    fs.rmSync(out, { recursive: true, force: true });
  }
  console.log(failures.length ? `\nHỎNG (${failures.length}):\n${failures.join("\n")}` : "\nĐẠT");
  process.exit(failures.length ? 1 : 0);
})();
