#!/usr/bin/env node
"use strict";

// Quét corpus cho đường ghi tag bóc khối lượng (BI-152…159). `corpus-sweep.js` chỉ xoay trang, không gọi takeoff-store.js.
//
//   npm run sweep:takeoff                       quét đủ
//   npm run sweep:takeoff -- --filter rotate    chỉ file có 'rotate' trong tên
//   npm run sweep:takeoff -- --keep <thư mục>   giữ file có tag để xem hoặc để PyMuPDF chấm hình
//
// Mỗi file một tiến trình con có hạn giờ, đi đúng đường của `write()` trong takeoff-tags.js:
//   1. mở rồi lưu, không ghi gì: mức nền. File xấu đi ngay ở bước này là việc của `corpus-sweep.js`, không phải của tag;
//   2. ghi ở trang đầu và trang cuối: đếm, sàn, dầm, vách, tường xây, tỷ lệ trang, vùng tỷ lệ, bảng; thêm cao độ tầng;
//   3. mở lại: tag đúng chỗ, đúng số, không "không đọc được"; chú thích sẵn có còn đủ; qpdf không kêu hơn mức nền;
//   4. sửa một tag, xoá phần còn lại, lưu, mở lại: đúng một tag còn sống, chú thích sẵn có vẫn đủ.
// Mã thoát 1 khi có file không đạt ngoài KNOWN, hoặc khi một file KNOWN ra kết quả khác.

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync, spawn } = require("child_process");

const argv = process.argv.slice(2);
const arg = (name, def) => (argv.includes("--" + name) ? argv[argv.indexOf("--" + name) + 1] : def);
const CORPUS = path.resolve(arg("corpus", process.env.NABU_CORPUS_DIR || "D:\\GitHub\\_refs\\pdfjs-corpus\\test\\pdfs"));
const QPDF = path.resolve(arg("qpdf", process.env.NABU_QPDF || "D:\\GitHub\\_refs\\tools\\qpdf\\qpdf-12.4.2-msvc64\\bin\\qpdf.exe"));
const KEEP = arg("keep", "");

// File không đạt vì chính cây trang của nó hỏng. App báo "Không ghi được tag" và không đụng vào file, trừ boundingBox_invalid.
const KNOWN = {
  "boundingBox_invalid.pdf": "misplaced", // trang có MediaBox 0×0: pdf.js vẽ như khổ Letter, pageMap() ra 0×0 nên tag vẽ ra ngoài trang
  "filled-background.pdf": "write_fail", // cây trang hỏng, corpus-sweep.js cũng ghi edit_fail
  "operator_list_cycle.pdf": "write_fail", // trang không có MediaBox
};

// PNG 1x1 có kênh trong suốt, như ảnh tên cấu kiện mà canvas sinh ra.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");

function qpdfLevel(file) {
  try {
    execFileSync(QPDF, ["--check", file], { timeout: 30000, maxBuffer: 8 << 20, stdio: ["ignore", "pipe", "pipe"] });
    return { n: 0, text: "" };
  } catch (e) {
    const out = String(e.stdout || "") + String(e.stderr || "");
    return { n: e.status === 3 ? 1 : 2, text: (out.split(/\r?\n/).find((l) => /^(WARNING|ERROR|qpdf:)/i.test(l.trim())) || "").slice(0, 200), locked: /encryption method:/i.test(out) };
  }
}

async function one(file) {
  const PDFLib = require("pdf-lib");
  require("../renderer/pdflib-stream-length.js").applyStreamLengthFix(PDFLib);
  const Store = require("../renderer/takeoff-store.js");
  const Area = require("../renderer/takeoff-area.js");
  const Line = require("../renderer/takeoff-line.js");
  const Wall = require("../renderer/takeoff-wall.js");
  const { PDFDocument, PDFName, PDFDict } = PDFLib;

  const res = { file: path.basename(file), verdict: "ok", note: "" };
  const end = (verdict, note) => Object.assign(res, { verdict, note: String(note || "").slice(0, 300) });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nabu-tk-sweep-"));
  const check = (name, bytes) => {
    const p = path.join(tmp, name);
    fs.writeFileSync(p, bytes);
    return qpdfLevel(p);
  };
  // Chú thích không phải của ta, đếm theo trang.
  const others = (doc) => doc.getPages().map((p) => {
    const a = p.node.Annots();
    return a ? a.asArray().filter((r) => { const d = doc.context.lookup(r); return !(d instanceof PDFDict && d.get(PDFName.of("NabuTakeoff"))); }).length : 0;
  }).join();
  const spec = (t) => [t.size, t.calc, t.th, t.h, t.doors, t.conc].map((v) => v || "").join("|");
  const brief = (r) => JSON.stringify([
    r.tags.map((t) => [t.page, t.kind, t.name, t.floor, t.note, t.moved, t.outside, t.pts.map((p) => p.bbox.map((v) => Math.round(v * 10)))]),
    r.scales.map((s) => [s.page, s.n || 0, s.ok, Math.round(s.ratio * 100)]), r.tables.map((t) => [t.page, t.sig, t.moved]), r.set.levels, r.unread,
  ]);

  try {
    const bytes = fs.readFileSync(file);
    const orig = qpdfLevel(file);
    if (orig.locked) return end("encrypted");
    let doc;
    let pages;
    let before;
    let base;
    try {
      doc = await PDFDocument.load(bytes);
      pages = doc.getPages();
      before = others(doc);
      base = check("nen.pdf", await doc.save());
      doc = await PDFDocument.load(bytes); // save() có thể đã đụng vào tài liệu: ghi tag trên bản mở mới
      pages = doc.getPages();
    } catch (e) {
      return end(/encrypted/i.test(e.message) ? "encrypted" : "base_fail", e.message);
    }
    if (!pages.length) return end("base_fail", "0 trang");
    try {
      if ([pages[0], pages[pages.length - 1]].some((p) => { const m = Store.pageMap(p); return m.width > 0 && Math.min(m.width, m.height) < 20; })) return end("tiny_page"); // app không nhận hình bé cỡ này
    } catch (_) { /* cây trang hỏng: để bước ghi báo */ }

    // ---- ghi
    const trash = new Map();
    const want = [];
    let scaled = 0;
    let tables = 0;
    for (const no of new Set([1, pages.length])) {
      const map = Store.pageMap(pages[no - 1]);
      const [W, H] = [map.width, map.height];
      const at = (x, y) => [x * W, y * H];
      const box = (x, y) => [x * W, y * H, (x + 0.04) * W, (y + 0.03) * H];
      const art = { png: PNG, w: 0.05 * W, h: 0.02 * H };
      const T = (kind, name, pts, more) => ({ page: no, kind, name, size: "", cat: "Cột", floor: "Tầng 1", zone: "", mat: "B25", note: "ghi chú “đ”", sched: null, color: "#2563eb", pts, ...more });
      const list = [
        T("", "ĐC-1", [{ bbox: box(0.1, 0.1), src: "text" }, { bbox: box(0.5, 0.1), src: "manual" }, { bbox: box(0.9, 0.9), src: "shape" }], { size: "22x40", sched: 4 }),
        T("slab", "S1", [Area.region([at(0.1, 0.2), at(0.4, 0.2), at(0.4, 0.4), at(0.1, 0.4)], [[at(0.2, 0.25), at(0.3, 0.25), at(0.3, 0.3)]])], { h: "120" }),
        T("beam", "D1", [Line.segment([...at(0.1, 0.5), ...at(0.4, 0.5)])], { h: "400" }),
        T("wall", "V1", [Wall.wall([at(0.6, 0.2), at(0.8, 0.2), at(0.8, 0.4)], false, 1)], { calc: "len", th: "200", h: "3000" }),
        T("brick", "T220", [Wall.wall([at(0.6, 0.45), at(0.9, 0.45)], false, -1)], { cat: "Tường xây", th: "220", h: "3000", doors: "D2 900x2700 x1; S2 1800x600 x1", conc: "LT 1300x200 x1" }),
      ];
      for (const t of list) await Store.writeTag(doc, null, t, art, trash);
      const line = [...at(0.1, 0.8), ...at(0.5, 0.8)];
      const drop = [...at(0.1, 0.6), ...at(0.1, 0.8)];
      const scale = { page: no, a: line, la: 0.4 * W * 100, b: drop, lb: 0.2 * H * 100, snap: true };
      const img = await doc.embedPng(PNG);
      const fits = Math.min(0.4 * W, 0.2 * H) >= 10; // Vol.scaleOf không nhận đoạn chuẩn ngắn hơn 10 pt
      if (fits) scaled++;
      if (fits) Store.writeScale(doc, scale, "tỷ lệ", trash);
      if (fits) Store.writeScale(doc, { ...scale, box: [0.05 * W, 0.45 * H, 0.55 * W, 0.85 * H], la: scale.la / 2, lb: scale.lb / 2 }, "vùng", trash, { ref: img.ref, w: art.w, h: art.h });
      await Store.writeTable(doc, null, { page: no, at: map.toUser(...at(0.6, 0.6)), rot: map.rot, scope: "all", sig: "[]" }, { ...art, w: 0.3 * W, h: 0.1 * H }, "Bảng", trash);
      for (const t of list) want.push([no, t.kind, t.name, t.pts.map((p) => p.bbox), spec(t)]);
      tables++;
    }
    Store.writeSettings(doc, { levels: [{ name: "Tầng 1", z: 0 }, { name: "Tầng 2", z: 3600 }], rule: "slab" });
    await doc.flush();
    Store.sweep(doc, trash);
    const out = await doc.save();
    const after = Store.read(doc);
    const lvl = check("tag.pdf", out);
    if (KEEP) fs.writeFileSync(path.join(KEEP, res.file), out);
    if (lvl.n > Math.max(orig.n, base.n)) return end("output_worse", `nền ${base.n} → ${lvl.n}: ${lvl.text}`);

    // ---- mở lại
    let back = await PDFDocument.load(out);
    let r = Store.read(back);
    if (brief(r) !== brief(after)) return end("reread_differs", brief(r));
    if (back.getPageCount() !== pages.length) return end("pagecount_changed");
    if (others(back) !== before) return end("annots_lost", `${before} → ${others(back)}`);
    const got = r.tags.map((t) => [t.page, t.kind, t.name, t.pts.map((p) => p.bbox), spec(t)]);
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.05);
    const off = want.findIndex((w, i) => !got[i] || w.slice(0, 3).join() !== got[i].slice(0, 3).join() || w[4] !== got[i][4] || w[3].length !== got[i][3].length || !w[3].every((b, k) => near(b, got[i][3][k])));
    if (off >= 0 || got.length !== want.length) return end("misplaced", JSON.stringify([want[off], got[off], want.length, got.length]));
    if (r.unread.length || r.tags.some((t) => t.moved || t.outside) || r.scales.length !== 2 * scaled || r.scales.some((s) => !s.ok) || r.tables.length !== tables || r.set.levels.length !== 2) return end("bad_state", brief(r));

    // ---- sửa một, xoá hết phần còn lại
    const bin = new Map();
    await Store.writeTag(back, r.tags[0].id, { ...r.tags[0], name: "ĐC-9", pts: r.tags[0].pts.slice(0, 1) }, null, bin);
    for (const x of [...r.tags.slice(1), ...r.scales, ...r.tables]) if (!Store.remove(back, x.id, bin)) return end("remove_fail", x.id);
    await back.flush();
    Store.sweep(back, bin);
    const last = await back.save();
    const l2 = check("sua.pdf", last);
    if (l2.n > Math.max(orig.n, base.n)) return end("output_worse", `sau khi sửa, nền ${base.n} → ${l2.n}: ${l2.text}`);
    back = await PDFDocument.load(last);
    r = Store.read(back);
    if (r.tags.length !== 1 || r.tags[0].name !== "ĐC-9" || r.tags[0].pts.length !== 1 || r.scales.length || r.tables.length || r.unread.length) return end("edit_wrong", brief(r));
    if (others(back) !== before) return end("annots_lost", `sau khi sửa ${before} → ${others(back)}`);
    if (orig.n === 2) res.note = "gốc đã hỏng theo qpdf";
  } catch (e) {
    end("write_fail", e.stack);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return res;
}

async function all() {
  for (const p of [CORPUS, QPDF]) if (!fs.existsSync(p)) { console.error("Không thấy " + p + "\nXem docs/CORPUS-SWEEP.md."); process.exit(2); }
  const limitMs = Number(arg("timeout", 240000));
  const jobs = Number(arg("jobs", Math.max(2, Math.min(8, os.cpus().length - 1))));
  const want = String(arg("filter", "")).toLowerCase();
  const files = fs.readdirSync(CORPUS).filter((f) => /\.pdf$/i.test(f) && f.toLowerCase().includes(want)).sort();
  if (KEEP) fs.mkdirSync(KEEP, { recursive: true });
  const run = (file) => new Promise((resolve) => {
    const kid = spawn(process.execPath, [__filename, "--one", path.join(CORPUS, file), "--qpdf", QPDF, ...(KEEP ? ["--keep", path.resolve(KEEP)] : [])], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    let late = false;
    const timer = setTimeout(() => { late = true; kid.kill("SIGKILL"); }, limitMs);
    kid.stdout.on("data", (d) => (out += d));
    kid.stderr.on("data", (d) => (err += d));
    kid.on("close", (code) => {
      clearTimeout(timer);
      if (late) return resolve({ file, verdict: "timeout", note: limitMs + " ms" });
      try { resolve(JSON.parse(out.trim().split(/\r?\n/).pop())); } catch (_) { resolve({ file, verdict: "crash", note: (err || "exit " + code).slice(0, 300) }); }
    });
  });
  const t0 = Date.now();
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => { while (next < files.length) results.push(await run(files[next++])); }));
  const sum = {};
  for (const r of results) sum[r.verdict] = (sum[r.verdict] || 0) + 1;
  console.log(`\n=== Quét tag bóc khối lượng: ${files.length} file trong ${((Date.now() - t0) / 1000).toFixed(1)} s ===`);
  for (const [k, v] of Object.entries(sum).sort((a, b) => b[1] - a[1])) console.log("  " + k.padEnd(20) + String(v).padStart(5));
  // base_fail: pdf-lib không mở hoặc không lưu nổi chính file gốc, nên app cũng không tới được bước ghi tag.
  const bad = results.filter((r) => !["ok", "encrypted", "base_fail", "tiny_page"].includes(r.verdict) && KNOWN[r.file] !== r.verdict || (KNOWN[r.file] && KNOWN[r.file] !== r.verdict)).sort((a, b) => (a.file < b.file ? -1 : 1));
  for (const r of results.filter((x) => x.verdict === "base_fail")) console.log(`  (nền) ${r.file}: ${r.note.split("\n")[0]}`);
  for (const r of results.filter((x) => KNOWN[x.file] === x.verdict)) console.log(`  (đã biết) ${r.file}: ${r.verdict}`);
  for (const r of bad) console.log(`  ! ${r.file}: ${r.verdict} ${r.note}`);
  console.log(bad.length ? `\nHỎNG ${bad.length} file` : "\nĐẠT");
  process.exit(bad.length || !files.length ? 1 : 0);
}

if (argv.includes("--one")) one(arg("one")).then((r) => process.stdout.write(JSON.stringify(r) + "\n"));
else all();
