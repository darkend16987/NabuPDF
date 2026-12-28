"use strict";

// Lưới cho takeoff-store.js — tag đếm và bảng đếm nằm trong file PDF (BI-152).
//
// Điều phải giữ: lưu, mở lại, sửa, lưu — không mất và không nhân đôi điểm nào; đúng chỗ ở trang xoay và trang bị cắt;
// trình Chú thích của Nabu (bản này và các bản cũ) để yên các tag; cái không đọc được thì được báo, không bị xóa.
//
// Chạy: node desktop/test/takeoff-store.test.js   (hoặc: npm run test:takeoff)

const zlib = require("zlib");
const PDFLib = require("pdf-lib");
const { PDFDocument, PDFName, PDFDict, PDFHexString, degrees } = PDFLib;
const C = require("../renderer/takeoff-core.js");
const S = require("../renderer/takeoff-store.js");
const M = require("../renderer/managed-codec.js");
const F = require("../renderer/foreign-annot.js");
const A = require("../renderer/annot-scan.js");

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) pass++;
  else {
    fail++;
    console.error(`FAIL ${name}\n  expected ${b}\n  actual   ${a}`);
  }
}

// PNG 1x1 dựng tay: test không có canvas. Có kênh trong suốt như ảnh canvas thật, nên trong PDF nó thành HAI object.
function png() {
  const crcT = [...Array(256)].map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); const o = Buffer.alloc(8); o.writeUInt32BE(d.length, 0); const e = Buffer.alloc(4); e.writeUInt32BE(crc(b), 0); return Buffer.concat([o.subarray(0, 4), b, e]); };
  const ih = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", zlib.deflateSync(Buffer.from([0, 255, 0, 0, 128]))), chunk("IEND", Buffer.alloc(0))]);
}
const ART = { png: png(), w: 30, h: 9 };
const pt = (x, y, src, w = 12, h = 6) => ({ bbox: [x, y, x + w, y + h], src: src || "text" });
const T = (page, name, pts, more) => ({ page, name, size: "22x40", cat: "Cột", floor: "Tầng 1", zone: "", mat: "B25", note: "ghi chú “đ”", sched: 4, color: "#2563eb", pts, ...more });
const reload = async (doc) => PDFDocument.load(await doc.save());
const slim = (t) => [t.page, t.name, t.size, t.cat, t.floor, t.mat, t.note, t.sched, t.color, t.pts.map((p) => [p.src, ...p.bbox.map(Math.round)])];
const objects = (doc) => doc.context.enumerateIndirectObjects().length;

async function blank(n = 1, size = [600, 400]) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < n; i++) doc.addPage(size).drawText("x", { x: 1, y: 1 });
  return doc;
}

(async () => {
  // ---- A. vòng lưu – mở – sửa – lưu, ở cả bốn góc xoay và trang bị cắt ---------------
  for (const rot of [0, 90, 180, 270]) {
    let doc = await blank();
    const page = doc.getPages()[0];
    page.setRotation(degrees(rot));
    page.setCropBox(50, 30, 500, 300);
    const map = S.pageMap(page);
    check(`A1 khung trang đang hiển thị, xoay ${rot}`, [map.width, map.height], rot % 180 ? [300, 500] : [500, 300]);
    const tag = T(1, "ĐC-4", [pt(20, 30), pt(100, 200, "shape"), pt(60, 90, "manual", 10, 10)]);
    await S.writeTag(doc, null, tag, ART, new Map());
    doc = await reload(doc);
    let r = S.read(doc);
    check(`A2 mở lại đủ thuộc tính và điểm, xoay ${rot}`, r.tags.map(slim), [slim(tag)]);
    check(`A3 không báo nhầm bị dời hay nằm ngoài trang, xoay ${rot}`, [r.tags[0].moved, r.tags[0].outside, r.unread], [false, 0, []]);
    const next = { ...r.tags[0], pts: [...r.tags[0].pts.slice(1), pt(200, 100)] };
    await S.writeTag(doc, r.tags[0].id, next, ART, new Map());
    doc = await reload(doc);
    r = S.read(doc);
    check(`A4 sửa rồi lưu: thay chứ không nhân đôi, xoay ${rot}`, r.tags.map(slim), [slim(next)]);
  }

  // Mốc độc lập với phép đổi của ta: viewport của pdf.js, thứ vẽ trang lên màn hình.
  {
    const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
    for (const rot of [0, 90, 180, 270]) {
      const doc = await blank();
      const page = doc.getPages()[0];
      page.setRotation(degrees(rot));
      page.setCropBox(50, 30, 700, 300); // lòi ra ngoài MediaBox
      const view = await (await pdfjs.getDocument({ data: new Uint8Array(await doc.save()), verbosity: 0 }).promise).getPage(1);
      const vp = view.getViewport({ scale: 1 });
      const map = S.pageMap(page);
      check(`A5 khớp viewport của pdf.js, xoay ${rot}`, [map.width, map.height, ...map.toUser(70, 40), ...map.toView(300, 200)].map(Math.round),
        [vp.width, vp.height, ...vp.convertToPdfPoint(70, 40), ...vp.convertToViewportPoint(300, 200)].map(Math.round));
    }
  }

  {
    const doc = await blank();
    const page = doc.getPages()[0];
    page.node.set(PDFName.of("MediaBox"), doc.context.obj([600, 400, 0, 0]));
    page.node.delete(PDFName.of("CropBox"));
    const map = S.pageMap(page);
    check("A6 MediaBox ghi ngược góc vẫn ra trang bình thường", [map.width, map.height, map.toUser(10, 20)], [600, 400, [10, 380]]);
  }

  // ---- B. xoay trang SAU khi đếm: điểm vẫn bám đúng chỗ trên bản vẽ ---------------------
  {
    let doc = await blank();
    await S.writeTag(doc, null, T(1, "C-1", [pt(100, 50)]), null, new Map());
    const user = S.pageMap(doc.getPages()[0]).boxToUser([100, 50, 112, 56]);
    doc.getPages()[0].setRotation(degrees(90));
    doc = await reload(doc);
    const t = S.read(doc).tags[0];
    check("B1 cùng một chỗ trong hệ trục gốc", S.pageMap(doc.getPages()[0]).boxToUser(t.pts[0].bbox).map(Math.round), user.map(Math.round));
  }

  // ---- C. không phình file, không xóa nhầm hình của tag khác ------------------------------
  {
    let doc = await blank();
    let trash = new Map();
    let id = await S.writeTag(doc, null, T(1, "C-1", [pt(100, 50, "shape")]), ART, trash);
    doc = await reload(doc);
    const n = objects(doc);
    for (let k = 0; k < 5; k++) {
      trash = new Map();
      await S.writeTag(doc, S.read(doc).tags[0].id, T(1, "C-1", [pt(100 + k, 50, "shape")]), ART, trash);
      await doc.flush();
      S.sweep(doc, trash);
      doc = await reload(doc);
    }
    check("C1 ghi lại 5 lần, số object không tăng", objects(doc), n);
    id = S.read(doc).tags[0].id;
    trash = new Map();
    check("C2 xóa tag", [S.remove(doc, id, trash), S.read(doc).tags.length, S.remove(doc, id, trash)], [true, 0, false]);
    S.sweep(doc, trash);
    doc = await reload(doc);
    check("C3 xóa sạch cả hình vẽ và ảnh", [...doc.context.enumerateIndirectObjects()].filter(([, o]) => o.dict && String(o.dict.get(PDFName.of("Subtype")) || "").match(/Form|Image/)).length, 0);
  }
  {
    // Nhân đôi trang: hai tag có thể dùng chung một hình. Sửa cái này không được làm trắng cái kia.
    let doc = await blank();
    await S.writeTag(doc, null, T(1, "C-1", [pt(100, 50, "shape")]), ART, new Map());
    const [p2] = await doc.copyPages(doc, [0]);
    doc.addPage(p2);
    const annots = (i) => doc.getPages()[i].node.Annots();
    const ap = doc.context.lookup(annots(0).get(0)).get(PDFName.of("AP"));
    doc.context.lookup(annots(1).get(0)).set(PDFName.of("AP"), ap);
    const trash = new Map();
    await S.writeTag(doc, S.read(doc).tags[0].id, T(1, "C-1", [pt(10, 10)]), null, trash);
    S.sweep(doc, trash);
    doc = await reload(doc);
    const other = doc.context.lookup(doc.context.lookup(doc.getPages()[1].node.Annots().get(0)).lookup(PDFName.of("AP")).get(PDFName.of("N")));
    check("C4 hình dùng chung vẫn còn cho tag kia", !!other, true);
    check("C5 mỗi trang một tag", S.read(doc).tags.map((t) => [t.page, t.pts.length, Math.round(t.pts[0].bbox[0])]), [[1, 1, 10], [2, 1, 100]]);
  }
  {
    // Cùng MỘT object chú thích ở hai trang: ghi trang 1 không được đổi luôn trang 2.
    let doc = await blank(2);
    await S.writeTag(doc, null, T(1, "C-1", [pt(100, 50)]), null, new Map());
    const [a, b] = doc.getPages();
    b.node.set(PDFName.of("Annots"), doc.context.obj([a.node.Annots().get(0)]));
    await S.writeTag(doc, S.read(doc).tags[0].id, T(1, "C-1", [pt(10, 10), pt(50, 50)]), null, new Map());
    doc = await reload(doc);
    check("C6 ghi trang 1 không đổi trang 2", S.read(doc).tags.map((t) => [t.page, t.pts.length]), [[1, 2], [2, 1]]);
    await S.writeTag(doc, S.read(doc).tags[1].id, T(2, "C-1", [pt(1, 1), pt(5, 50), pt(90, 9)]), null, new Map());
    check("C7 rồi ghi trang 2", S.read(await reload(doc)).tags.map((t) => [t.page, t.pts.length]), [[1, 2], [2, 3]]);
  }

  // ---- D. trình Chú thích của Nabu để yên ------------------------------------------------
  {
    const doc = await blank();
    await S.writeTag(doc, null, T(1, "C-1", [pt(100, 50)]), null, new Map());
    await S.writeTable(doc, null, { page: 1, at: [50, 300], rot: 0, scope: "all", sig: "[]" }, { ...ART, w: 200, h: 80 }, "Bảng đếm", new Map());
    const refs = doc.getPages()[0].node.Annots().asArray();
    check("D1 stripManagedAnnots (mỗi lần Áp dụng) không gỡ", [M.stripManagedAnnots(doc), S.read(doc).tags.length, S.read(doc).tables.length], [0, 1, 1]);
    check("D2 không bị nhấc vào overlay", refs.map((r) => F.readForeign(PDFLib, doc, r, doc.context.lookup(r), F.replyTargets(PDFLib, doc)).skip), ["flags", "flags"]);
    const list = A.scanDoc(PDFLib, doc);
    check("D3 danh sách Chú thích gọi đúng tên", list.map((i) => [A.labelOf(i), i.text]), [["Tag đếm", "C-1 (22x40): 1"], ["Bảng đếm", "Bảng đếm"]]);
  }

  // ---- E. bảng ----------------------------------------------------------------------------
  {
    let doc = await blank();
    doc.getPages()[0].setRotation(degrees(90));
    const map = S.pageMap(doc.getPages()[0]);
    await S.writeTable(doc, null, { page: 1, at: map.toUser(40, 60), rot: 90, scope: "page", sig: "x" }, { ...ART, w: 200, h: 80 }, "b", new Map());
    doc = await reload(doc);
    let t = S.read(doc).tables[0];
    check("E1 đọc lại", [t.scope, t.sig, t.rot, t.moved, S.pageMap(doc.getPages()[0]).toView(...t.at).map(Math.round)], ["page", "x", 90, false, [40, 60]]);
    // Xoay trang rồi dựng lại bảng to hơn: góc trên-trái và hướng chữ giữ như lúc chèn.
    doc.getPages()[0].setRotation(degrees(0));
    await S.writeTable(doc, t.id, { ...t, sig: "y" }, { ...ART, w: 200, h: 120 }, "b", new Map());
    doc = await reload(doc);
    t = S.read(doc).tables;
    check("E2 dựng lại tại chỗ, không thành hai bảng", [t.length, t[0].sig, t[0].at.map(Math.round), t[0].rot], [1, "y", map.toUser(40, 60).map(Math.round), 90]);
    const rect = doc.context.lookup(doc.getPages()[0].node.Annots().get(0)).lookup(PDFName.of("Rect")).asArray().map((v) => Math.round(v.asNumber()));
    check("E3 trang đã xoay về 0 mà bảng vẫn nằm theo hướng lúc chèn (rộng 120, cao 200 trong hệ gốc)", [rect[2] - rect[0], rect[3] - rect[1]], [120, 200]);
  }

  // ---- F. dữ liệu lạ: báo ra, không ném lỗi, không xóa --------------------------------------
  {
    let doc = await blank(2);
    await S.writeTag(doc, null, T(1, "C-1", [pt(100, 50)]), null, new Map());
    const add = (page, raw) => {
      const d = doc.context.obj({ Type: "Annot", Subtype: "Stamp", Rect: [0, 0, 9, 9] });
      d.set(S.KEY, PDFHexString.fromText(raw));
      let arr = doc.getPages()[page - 1].node.Annots();
      if (!arr) doc.getPages()[page - 1].node.set(PDFName.of("Annots"), (arr = doc.context.obj([])));
      arr.push(doc.context.register(d));
    };
    add(2, "{hỏng");
    add(2, JSON.stringify({ v: 2, t: "count", name: "C-9", pts: [] }));
    add(2, JSON.stringify({ v: 1, t: "count", name: "C-9", pts: [[1, 2, "a", 3]] }));
    doc = await reload(doc);
    const r = S.read(doc);
    check("F1 hỏng, bản mới hơn, điểm sai kiểu", [r.tags.length, r.unread], [1, [2, 2, 2]]);
    const d = doc.context.lookup(doc.getPages()[0].node.Annots().get(0));
    check("F2 dict vẫn là chú thích chuẩn, có khóa Locked và được in", [d instanceof PDFDict, d.lookup(PDFName.of("F")).asNumber() & (4 | 128)], [true, 132]);
    d.set(PDFName.of("Rect"), doc.context.obj([0, 0, 50, 50]));
    check("F3 phần mềm khác dời chú thích: báo", S.read(doc).tags[0].moved, true);
    doc.getPages()[0].setCropBox(300, 0, 300, 400);
    check("F4 cắt trang sau khi đếm: biết có điểm nằm ngoài", S.read(doc).tags[0].outside, 1);
  }

  // ---- G. ghép và tách trang bằng pdf-lib: tag đi theo trang ---------------------------------
  {
    const src = await blank(3);
    for (const p of [1, 2, 3]) await S.writeTag(src, null, T(p, "C-" + p, [pt(10 * p, 50)]), null, new Map());
    const out = await PDFDocument.create();
    for (const p of await out.copyPages(await reload(src), [2, 0])) out.addPage(p);
    check("G1 tách hai trang, đảo thứ tự", S.read(await reload(out)).tags.map((t) => [t.page, t.name]), [[1, "C-3"], [2, "C-1"]]);
  }

  // ---- H. nối với takeoff-core: đếm lại rồi lưu lại không nhân đôi -----------------------------
  {
    let doc = await blank();
    const fresh = [{ page: 1, name: "C-1", size: "22x40", pts: [pt(20, 30), pt(120, 30)] }];
    const save = async (list, mode) => {
      const plan = C.planSave(list, S.read(doc).tags, mode);
      for (const c of plan.changes) await S.writeTag(doc, c.target && c.target.id, { color: "#2563eb", ...c.tag }, null, new Map());
      doc = await reload(doc);
      return [plan.added, plan.same, plan.stale, C.tagTotal(S.read(doc).tags)];
    };
    check("H1 lưu lần đầu", await save(fresh, "add"), [2, 0, 0, 2]);
    check("H2 lưu lại y hệt: không thêm gì", await save(fresh, "add"), [0, 2, 0, 2]);
    check("H3 thêm một, thiếu một: giữ điểm cũ", await save([{ ...fresh[0], pts: [pt(20, 30), pt(220, 30)] }], "add"), [1, 1, 1, 3]);
    check("H4 thay bằng kết quả mới", await save([{ ...fresh[0], pts: [pt(20, 30)] }], "replace"), [0, 1, 2, 1]);
  }

  // ---- I. tỷ lệ trang và ô bê tông (BI-153) ---------------------------------------------------------
  const SC = (page, more) => ({ page, a: [100, 100, 300, 100], la: 5400, b: [100, 100, 100, 200], lb: 2700, snap: true, ...more }); // 27 mm/pt
  const CAP = (page, more) => T(page, "ĐC-4", [{ ...pt(50, 60, "shape", 40, 60), a: 2400 }, { ...pt(150, 60, "shape", 40, 60), a: 2400.125 }], { size: "", calc: "shape", h: "700", z0: "-1.500", ...more });
  for (const rot of [0, 90, 180, 270]) {
    let doc = await blank();
    doc.getPages()[0].setRotation(degrees(rot));
    doc.getPages()[0].setCropBox(30, 20, 520, 340);
    await S.writeTag(doc, null, CAP(1), ART, new Map());
    check(`I1 chưa đặt tỷ lệ thì trang không có tỷ lệ, xoay ${rot}`, [S.read(doc).tags[0].k, S.read(doc).tags[0].kwhy], [undefined, "scale"]);
    S.writeScale(doc, SC(1), "tỷ lệ", new Map());
    doc = await reload(doc);
    const r = S.read(doc);
    check(`I2 tỷ lệ đọc lại đúng, xoay ${rot}`, [r.scales.length, Math.round(r.scales[0].k * 1e6) / 1e6, Math.abs(r.scales[0].dev) < 1e-6, r.scales[0].ok, r.scales[0].snap, r.unread], [1, 27, true, true, true, []]);
    check(`I3 ô bê tông và diện tích từng điểm còn nguyên, xoay ${rot}`, [r.tags[0].calc, r.tags[0].h, r.tags[0].z0, r.tags[0].z1, r.tags[0].sec, r.tags[0].pts.map((p) => p.a)], ["shape", "700", "-1.500", "", "", [2400, 2400.125]]);
    check(`I4 m³ = (2400 + 2400,125) × 27² × 700, xoay ${rot}`, C.concrete(r.tags).l, 2450); // 1749600 + 1749691 mm² = 3,499291 m² × 0,7 = 2,449504
    // Vùng hiện x 30…550, y 20…360. Đoạn chuẩn (100,100)–(300,100), đoạn kiểm (100,100)–(100,200) trên màn hình; khung rộng thêm 5.
    const box = { 0: [125, 155, 335, 265], 90: [125, 115, 235, 325], 180: [245, 115, 455, 225], 270: [345, 55, 455, 265] }[rot];
    const mark = doc.getPages()[0].node.Annots().asArray().map((x) => doc.context.lookup(x)).find((x) => x.lookup(S.KEY).decodeText().includes("scale"));
    check(`I4b hai đoạn được vẽ đúng chỗ đã bấm, xoay ${rot}`, mark.lookup(PDFName.of("Rect")).asArray().map((n) => Math.round(n.asNumber())), box);
    doc.getPages()[0].setRotation(degrees(rot + 90));
    check(`I5 xoay trang sau đó không làm đổi m³, từ ${rot}`, C.concrete(S.read(await reload(doc)).tags).l, 2450);
  }
  {
    let doc = await blank(3);
    for (const p of [1, 2, 3]) await S.writeTag(doc, null, CAP(p), ART, new Map());
    const before = objects(doc);
    S.writeScale(doc, SC(1), "a", new Map());
    const one = objects(doc);
    const trash = new Map();
    S.writeScale(doc, SC(1, { la: 5000, lb: 2500 }), "b", trash);
    S.sweep(doc, trash);
    check("I6 đặt lại thì thay, không chồng, không để lại object thừa", [S.read(doc).scales.map((s) => [s.page, s.la]), objects(doc) - one, one > before], [[[1, 5000]], 0, true]);
    check("I7 tỷ lệ trang này không lan sang trang khác", S.read(doc).tags.map((t) => t.kwhy || "có"), ["có", "scale", "scale"]);
    const d = S.read(doc).scales[0];
    const raw = doc.getPages()[0].node.Annots().asArray().map((x) => doc.context.lookup(x)).find((x) => x.lookup(S.KEY).decodeText().includes("scale"));
    check("I8 không in ra giấy, bị khóa", [raw.lookup(PDFName.of("F")).asNumber() & 4, raw.lookup(PDFName.of("F")).asNumber() & 128], [0, 128]);
    check("I9 danh sách chú thích gọi đúng tên", A.scanDoc(PDFLib, doc).filter((i) => A.labelOf(i) === "Tỷ lệ trang").length, 1);
    const arr = doc.getPages()[0].node.Annots();
    arr.push(doc.context.register(raw.clone(doc.context)));
    check("I10 hai tỷ lệ trên một trang: không tự chọn", S.read(doc).tags[0].kwhy, "scales");
    arr.remove(arr.size() - 1);
    raw.set(PDFName.of("Rect"), doc.context.obj([0, 0, 50, 50]));
    check("I11 hình tỷ lệ bị phần mềm khác co giãn: hết dùng được", [S.read(doc).scales[0].ok, S.read(doc).tags[0].kwhy, d.ok], [false, "skew", true]);
    S.writeScale(doc, SC(3, { lb: 2500 }), "lệch 8%", new Map());
    check("I11b đoạn kiểm lệch quá 5% ghi trong file: không dùng", [S.read(doc).scales.find((s) => s.page === 3).ok, S.read(doc).tags[2].kwhy], [false, "skew"]);
    const out = await PDFDocument.create();
    S.writeScale(doc, SC(2), "c", new Map());
    for (const p of await out.copyPages(await reload(doc), [1])) out.addPage(p);
    check("I12 tách trang: tỷ lệ đi theo, m³ còn đúng", C.concrete(S.read(await reload(out)).tags).l, 2450);
  }
  for (const rot of [0, 90, 180, 270]) {
    // Trang chung 27 mm/pt; vùng [40, 50, 100, 130] quanh hình thứ nhất, 13,5 mm/pt.
    let doc = await blank();
    doc.getPages()[0].setRotation(degrees(rot));
    doc.getPages()[0].setCropBox(30, 20, 520, 340);
    await S.writeTag(doc, null, CAP(1), ART, new Map());
    S.writeScale(doc, SC(1), "trang", new Map());
    const k1 = S.read(doc).scales[0].k;
    const zone = { page: 1, box: [40, 50, 110, 140], a: [45, 55, 105, 55], la: 60 * k1 / 2, b: [45, 55, 45, 135], lb: 80 * k1 / 2, snap: true };
    S.writeScale(doc, zone, "vùng 1", new Map());
    doc = await reload(doc);
    let r = S.read(doc);
    check(`Z1 vùng và tỷ lệ trang cùng sống, khung đọc lại đúng chỗ, xoay ${rot}`, [r.scales.map((s) => [s.n || 0, s.ok, Math.round(s.k * 10) / 10]), r.scales[1].box.map(Math.round), r.unread], [[[0, true, 27], [1, true, 13.5]], [40, 50, 110, 140], []]);
    check(`Z2 hình thứ nhất theo vùng, hình thứ hai theo trang, xoay ${rot}`, [r.tags[0].pts.map((p) => [Math.round(p.k * 10) / 10, p.z]), C.concrete(r.tags).l], [[[13.5, 1], [27, 0]], 1531]); // (2400 × 13,5² + 2400,125 × 27²) × 0,7
    const trash = new Map();
    S.writeScale(doc, SC(1, { la: 2 * SC(1).la, lb: 2 * SC(1).lb }), "đặt lại trang", trash);
    r = S.read(doc);
    check(`Z3 đặt lại tỷ lệ trang không đụng vùng, xoay ${rot}`, r.scales.map((s) => [s.n || 0, Math.round(s.k * 10) / 10]).sort(), [[0, 54], [1, 13.5]]);
    S.writeScale(doc, { ...zone, box: [140, 50, 210, 140], a: [145, 55, 205, 55], b: [145, 55, 145, 135] }, "vùng 2", trash);
    r = S.read(doc);
    check(`Z4 vùng thứ hai có số mới, hai hình hai vùng, xoay ${rot}`, [r.scales.map((s) => s.n || 0).sort(), r.tags[0].pts.map((p) => p.z)], [[0, 1, 2], [1, 2]]);
    S.remove(doc, r.scales.find((s) => s.n === 1).id, trash);
    r = S.read(doc);
    check(`Z5 bỏ vùng 1 thì số của vùng 2 giữ nguyên, hình thứ nhất về tỷ lệ trang, xoay ${rot}`, [r.tags[0].pts.map((p) => p.z), S.nextZone(r.scales)], [[0, 2], 3]);
    const out = await PDFDocument.create();
    for (const p of await out.copyPages(await reload(doc), [0])) out.addPage(p);
    check(`Z6 tách trang: vùng đi theo, xoay ${rot}`, C.concrete(S.read(await reload(out)).tags).l, C.concrete(r.tags).l);
    const mark = doc.getPages()[0].node.Annots().asArray().map((x) => doc.context.lookup(x)).find((x) => x.lookup(S.KEY).decodeText().includes('"n":2'));
    const edit = (f) => { const d = JSON.parse(mark.lookup(S.KEY).decodeText()); f(d); const was = mark.get(S.KEY); mark.set(S.KEY, PDFHexString.fromText(JSON.stringify(d))); const x = S.read(doc); mark.set(S.KEY, was); return [x.unread, x.tags[0].kwhy, x.scales.length]; };
    check(`Z7 vùng hỏng kiểu nào thì hình trong đó cũng chưa tính, không rơi về tỷ lệ trang, xoay ${rot}`, [edit((d) => (d.v = 2)), edit((d) => delete d.a), edit((d) => (d.box = [1, 2, 300, 300, 5])), edit((d) => (d.box = [1, 2, 3])), edit((d) => (d.box[2] = d.box[0])), edit((d) => (d.n = 0)), edit((d) => (d.la = 1))], Array(7).fill([[], "badzone", 2]));
    {
      const d = JSON.parse(mark.lookup(S.KEY).decodeText());
      const r = mark.lookup(PDFName.of("Rect")).asArray().map((x) => x.asNumber());
      check(`Z7b khung chú thích ôm trọn vùng, để thấy hết nét đứt, xoay ${rot}`, [r[0] < d.box[0], r[1] < d.box[1], r[2] > d.box[2], r[3] > d.box[3]], [true, true, true, true]);
    }
    mark.set(PDFName.of("Rect"), doc.context.obj([0, 0, 50, 50]));
    check(`Z8 vùng bị phần mềm khác dời: hình trong vùng chưa tính, không rơi về tỷ lệ trang, xoay ${rot}`, S.read(doc).tags[0].kwhy, "badzone");
  }
  {
    // Mỗi hình ghi kèm số vùng. Phần mềm khác xoá hẳn vùng thì hình thành chưa tính.
    let doc = await blank();
    S.writeScale(doc, SC(1), "trang", new Map());
    const raw = async (d) => (await reload(d)).getPages()[0].node.Annots().asArray().map((x) => x).length;
    const tagData = (d) => { const a = d.getPages()[0].node.Annots(); return JSON.parse(a.lookup(a.size() - 1).lookup(S.KEY).decodeText()); };
    const V2 = require("../renderer/takeoff-volume.js");
    const write = async (id) => S.writeTag(doc, id, V2.setScale(id ? S.read(doc).tags[0] : CAP(1), S.read(doc).scales), ART, new Map());
    let id = await write(null);
    check("Z11 trang không có vùng: file không có khóa z, như bản trước", ["z" in tagData(doc), await raw(doc)], [false, 2]);
    S.remove(doc, id, new Map());
    S.writeScale(doc, { page: 1, box: [40, 50, 110, 140], a: [45, 55, 105, 55], la: 600, b: [45, 55, 45, 135], lb: 800, snap: true }, "vùng", new Map());
    id = await write(null);
    check("Z12 có vùng thì ghi số vùng từng hình", tagData(doc).z, [1, 0]);
    S.remove(doc, S.read(doc).scales.find((s) => s.n).id, new Map());
    let r = S.read(await reload(doc));
    check("Z13 vùng bị xoá khỏi file: chưa tính, nói đúng lý do", [r.tags[0].k, r.tags[0].kwhy, r.scales.length], [undefined, "lost", 1]);
    await write(S.read(doc).tags[0].id);
    r = S.read(await reload(doc));
    check("Z14 sửa tag lúc đó rồi ghi lại cũng không làm mất dấu", [r.tags[0].kwhy, r.tags[0].pts.map((p) => p.was || 0)], ["lost", [1, 0]]);
    const mark = doc.getPages()[0].node.Annots();
    const dict = mark.lookup(mark.size() - 1);
    const good = tagData(doc);
    const bad = (z) => { dict.set(S.KEY, PDFHexString.fromText(JSON.stringify({ ...good, z }))); const x = S.read(doc); return [x.tags.length, x.unread]; };
    check("Z15 số vùng hỏng thì cả tag là không đọc được", [bad([1]), bad("1"), bad([1, 0.5]), bad([1, 0])], [[0, [1]], [0, [1]], [0, [1]], [1, []]]);
  }
  {
    // Tên vùng là một ảnh: nét vẽ gọi đúng tên mà resources có.
    const doc = await blank();
    const ref = (await doc.embedPng(ART.png)).ref;
    S.writeScale(doc, { page: 1, box: [40, 50, 110, 140], a: [45, 55, 105, 55], la: 600, b: [45, 55, 45, 135], lb: 800, snap: true }, "vùng", new Map(), { ref, w: 90, h: 9 });
    const r = doc.getPages()[0].node.Annots().lookup(0).lookup(PDFName.of("Rect")).asArray().map((x) => x.asNumber());
    check("Z9b tên vùng dài hơn khung thì khung chú thích rộng theo, không cắt chữ", r[2] - r[0] >= 93, true);
    const look = async (d, i) => { const n = (await reload(d)).getPages()[0].node.Annots().lookup(i).lookup(PDFName.of("AP")).lookup(PDFName.of("N")); return [Buffer.from(PDFLib.decodePDFRawStream(n).decode()).toString("latin1"), n.dict.lookup(PDFName.of("Resources")).lookup(PDFName.of("XObject"))]; };
    const [ops, xo] = await look(doc, 0);
    check("Z9 ảnh tên vùng có trong resources, khung vẽ nét đứt", [/\/(\w+) Do/.exec(ops)[1], xo.keys().map(String), /\[6 3\] 0 d/.test(ops)], ["Im0", ["/Im0"], true]);
    // Vách 200 mm trong vùng 10 mm/pt dày 20 pt trên giấy; ngoài vùng không có tỷ lệ chung nên không vẽ thân.
    const Wall = require("../renderer/takeoff-wall.js");
    const v = (pts) => ({ ...T(1, "V1", pts.map((p) => Wall.wall(p, false, 1))), size: "", kind: "wall", cat: "Vách", calc: "len", th: "200", h: "3000" });
    const both = v([[[50, 70], [90, 70]], [[200, 70], [240, 70]]]);
    S.writeScale(doc, SC(1), "trang", new Map());
    const V2 = require("../renderer/takeoff-volume.js");
    V2.setScale(both, S.read(doc).scales);
    await S.writeTag(doc, null, both, ART, new Map());
    const [body] = await look(doc, 2);
    const span = (y) => Math.round((Math.max(...y) - Math.min(...y)) * 10) / 10;
    const paths = body.split(/ h\b/).map((s) => [...s.matchAll(/[-\d.]+ ([-\d.]+) [ml]\b/g)].map((m) => Number(m[1]))).filter((y) => y.length === 4);
    check("Z10 thân vách trong file dày theo tỷ lệ của từng đoạn: 200/10 và 200/27 point", paths.slice(0, 2).map(span), [20, 7.4]);
  }
  {
    let doc = await blank();
    check("I13 file chưa có gì thì tính đến đáy sàn", S.read(doc).set, { levels: [], rule: "under", locked: false });
    S.writeSettings(doc, { levels: [{ name: "Tầng 1", z: 0 }, { name: "Móng “đ”", z: -1500 }], rule: "slab" });
    doc = await reload(doc);
    check("I14 cao độ tầng đọc lại, từ thấp lên cao", S.read(doc).set, { levels: [{ name: "Móng “đ”", z: -1500 }, { name: "Tầng 1", z: 0 }], rule: "slab", locked: false });
    const other = await PDFDocument.create();
    S.copySettings(doc, other);
    S.copySettings(await blank(), other);
    check("I14b bôi đen dựng tài liệu mới: cao độ tầng đi theo", S.read(await reload(other)).set.levels.length, 2);
    {
      // Khóa ở catalog không đi theo copyPages(): chỗ nào dựng tài liệu mới từ các trang cũ cũng phải tự mang cao độ theo.
      const fs = require("fs");
      const dir = require("path").join(__dirname, "../renderer");
      const OK = ["foreign-annot.js: soi một trang ra ảnh", "page-vault.js: gói một trang trước khi mã hóa"]; // hai chỗ không ra file cho người dùng
      const bare = fs.readdirSync(dir).filter((f) => f.endsWith(".js")).flatMap((f) => {
        const parts = fs.readFileSync(dir + "/" + f, "utf8").split(/await PDFDocument\.create\(\)/);
        return parts.slice(1).filter((s) => !/TakeoffStore|TS\.copySettings/.test(s.split("\n").slice(0, 80).join("\n").split(/\n  ?}\n/)[0])).map(() => f);
      });
      check("I14d mọi chỗ dựng tài liệu mới đều mang cao độ tầng theo, trừ " + OK.join("; "), bare, ["foreign-annot.js", "page-vault.js"]);
    }
    const withBeam = [{ name: "Tầng 1", z: 0, d: 0 }, { name: "Tầng 2", z: 3600, s: 120, d: 450 }, { name: "Mái", z: 7200 }];
    S.writeSettings(doc, { levels: withBeam, rule: "beam" });
    doc = await reload(doc);
    check("I14c chiều cao dầm đọc lại đủ: 0 khác với chưa khai", S.read(doc).set, { levels: withBeam, rule: "beam", locked: false });
    {
      const d2 = await blank();
      await S.writeTag(d2, null, T(1, "C-1", [pt(100, 50)], { calc: "sec", sec: "220x400", z0: "0.000", z1: "3.600" }), null, new Map());
      const l = (rule) => { S.saveLevels(d2, { levels: withBeam, rule }); return C.concrete(S.read(d2).tags).l; };
      check("I14e quy tắc của file quyết định trừ gì: 0,088 × 3,6 = 0,3168; × (3,6 − 0,45) = 0,2772; × (3,6 − 0,12) = 0,30624", [l("slab"), l("beam"), l("under")], [317, 277, 306]);
    }
    for (const d of [45, 3600, 450.5, "450", -1]) {
      doc.catalog.set(S.KEY, PDFHexString.fromText(JSON.stringify({ v: 1, t: "set", rule: "beam", levels: [{ name: "Tầng 1", z: 0 }, { name: "Tầng 2", z: 3600, d }] })));
      check(`I14d chiều cao dầm hỏng trong file (${JSON.stringify(d)}): báo và khóa, không tính bừa`, S.read(doc).set, { levels: [], rule: "under", locked: true });
    }
    for (const x of [{ s: 12 }, { s: 3600 }, { s: "120" }, { rule: "la" }]) {
      doc.catalog.set(S.KEY, PDFHexString.fromText(JSON.stringify({ v: 1, t: "set", rule: x.rule || "under", levels: [{ name: "Tầng 1", z: 0 }, { name: "Tầng 2", z: 3600, ...(x.s ? { s: x.s } : null) }] })));
      check(`I14f chiều dày sàn hỏng, quy tắc lạ (${JSON.stringify(x)}): báo và khóa`, S.read(doc).set.locked, true);
    }
    S.writeSettings(doc, { levels: [], rule: "under" });
    check("I15 xóa hết thì khóa cũng hết", [!!doc.catalog.get(S.KEY), S.read(doc).set.locked], [false, false]);
    doc.catalog.set(S.KEY, PDFHexString.fromText('{"v":2,"levels":[]}'));
    check("I16 do bản mới hơn ghi: báo và khóa lại", S.read(doc).set, { levels: [], rule: "under", locked: true });
  }

  {
    // Ghép trang của file khác (BI-162). Cột C-1 220x400 từ 0 đến 3,6: file B sàn 120 ⇒ 0,088 × 3,48 = 0,30624; file A sàn 200 ⇒ 0,088 × 3,4 = 0,2992.
    const V = require("../renderer/takeoff-volume.js");
    const lv = (s, d, z = 3600) => [{ name: "Tầng 1", z: 0, s: 0, d: 0 }, { name: "Tầng 2", z, s, d }];
    const col = (name, more) => T(1, name, [pt(100, 50)], { calc: "sec", sec: "220x400", z0: "0.000", z1: "3.600", ...more });
    const make = async (tags, levels, rule = "under", old) => {
      const d = await blank();
      if (levels) S.writeSettings(d, { levels, rule });
      for (const t of tags) await S.writeTag(d, null, t, ART, new Map());
      if (old) edit(d, (x) => delete x.lv); // như v0.2.86 đã ghi
      return reload(d);
    };
    const edit = (d, fn) => { for (const p of d.getPages()) for (const r of (p.node.Annots() || { asArray: () => [] }).asArray()) { const a = d.context.lookup(r); const x = JSON.parse(a.get(S.KEY).decodeText()); fn(x); a.set(S.KEY, PDFHexString.fromText(JSON.stringify(x))); } };
    const add = async (host, other, ask = true) => {
      if (ask) S.join(host, other);
      for (const p of await host.copyPages(other, other.getPageIndices())) host.addPage(p);
      return reload(host);
    };
    const show = (d) => S.read(d).tags.map((t) => { const q = V.quantity(t); return [t.name, q.state === "ok" ? V.litres(q.mm3) : q.why]; });
    const A = (rule) => make([col("A-1")], lv(200, 500), rule);

    check("J1 khác chiều dày sàn: cột của trang ghép chưa tính, cột của file này vẫn đúng", show(await add(await A(), await make([col("C-1")], lv(120, 500)))), [["A-1", 299], ["C-1", "levels"]]);
    check("J2 file ghép do v0.2.86 ghi, chưa có dấu: vẫn bắt được", show(await add(await A(), await make([col("C-1")], lv(120, 500), "under", true))), [["A-1", 299], ["C-1", "levels"]]);
    check("J3 cùng cao độ, cùng sàn: không hỏi gì, dù dầm khai khác (không dùng tới)", show(await add(await A(), await make([col("C-1")], lv(200, 700)))), [["A-1", 299], ["C-1", 299]]);
    check("J4 tính đến đáy dầm thì chiều cao dầm mới là cái phải giống: 0,088 × 3,1 = 0,2728", [show(await add(await A("beam"), await make([col("C-1")], lv(120, 500), "beam"))), show(await add(await A("beam"), await make([col("C-1")], lv(200, 600), "beam")))], [[["A-1", 273], ["C-1", 273]], [["A-1", 273], ["C-1", "levels"]]]);
    check("J5 khác quy tắc: B tính đến mặt sàn, A trừ sàn; và ngược lại", [show(await add(await A(), await make([col("C-1")], lv(200, 500), "slab"))), show(await add(await A("slab"), await make([col("C-1")], lv(200, 500))))], [[["A-1", 299], ["C-1", "levels"]], [["A-1", 317], ["C-1", "levels"]]]);
    check("J6 file này không có tầng ở đỉnh cột: nói đúng lý do đó", show(await add(await make([], lv(200, 500, 4000)), await make([col("C-1")], lv(120, 500)))), [["C-1", "top"]]);
    check("J7 file ghép chưa khai cao độ: không tự lấy sàn của file này mà ra số", show(await add(await A(), await make([col("C-1")], null))), [["A-1", 299], ["C-1", "levels"]]);
    check("J7b và cũng không coi là như nhau khi file này tính đến mặt sàn", show(await add(await A("slab"), await make([col("C-1")], null))), [["A-1", 317], ["C-1", "levels"]]);
    {
      const other = await make([col("C-1")], null, "under", true);
      other.catalog.set(S.KEY, PDFHexString.fromText('{"v":2,"levels":[]}'));
      check("J7c cao độ của file ghép không đọc được: vẫn hỏi, không tính lặng lẽ theo file này", show(await add(await A(), other)), [["A-1", 299], ["C-1", "levels"]]);
    }
    {
      const mid = await add(await A(), await make([col("C-1")], lv(120, 500)));
      check("J7d chuyển tay qua hai file: cấu kiện chưa được xem lại thì sang file thứ ba vẫn chưa tính", show(await add(await make([], lv(200, 500)), mid)), [["A-1", 299], ["C-1", "levels"]]);
    }
    {
      const d = await add(await make([col("A-1")], null), await make([col("C-1")], lv(120, 500)));
      check("J8 file này chưa khai gì: nhận cao độ của file ghép, cột cũ của nó không vì thế mà ra số", [S.read(d).set.levels.length, show(d)], [2, [["A-1", "levels"], ["C-1", 306]]]);
      check("J8b như J8, với tag do v0.2.86 ghi", show(await add(await make([col("A-1")], null, "under", true), await make([col("C-1")], lv(120, 500), "under", true))), [["A-1", "levels"], ["C-1", 306]]);
      const none = await blank();
      S.join(none, await make([], lv(120, 500)));
      check("J8c file ghép không có tag nào thì không mang cao độ của nó sang", !!none.catalog.get(S.KEY), false);
    }
    {
      let d = await PDFDocument.create();
      for (const f of [await make([], null), await make([col("B-1")], lv(120, 500)), await make([col("C-1")], lv(200, 500))]) d = await add(d, f);
      check("J9 gộp ba file: giữ cao độ của file đầu tiên có khai, file sau khác thì chưa tính", [show(d), S.strangers(d)], [[["B-1", 306], ["C-1", "levels"]], ["C-1"]]);
    }
    {
      const typed = [col("Đ-1", { z0: "", z1: "", h: "700" }), T(1, "D-1", [{ bbox: [0, 10, 100, 10], src: "line", seg: [0, 10, 100, 10] }], { kind: "beam", calc: "len", sec: "220x500", s: "120" })];
      const d = await add(await A(), await make(typed, lv(120, 500)));
      check("J10 cấu kiện không dựa vào cao độ tầng thì không bị đụng: 0,088 × 0,7 = 0,0616; dầm chỉ thiếu tỷ lệ", show(d), [["A-1", 299], ["Đ-1", 62], ["D-1", "scale"]]);
      check("J10b và không mang dấu nào", S.read(d).tags.map((t) => !!t.lv), [true, false, false]);
    }
    {
      let d = await add(await A(), await make([col("C-1")], lv(120, 500)));
      const c = () => S.read(d).tags.find((t) => t.name === "C-1");
      await S.writeTag(d, c().id, { ...c(), color: "#2563eb", note: "x", pts: [...c().pts, pt(200, 50)] }, ART, new Map());
      check("J11 đổi màu, thêm điểm: vẫn chưa tính", show(d = await reload(d))[1], ["C-1", "levels"]);
      S.saveLevels(d, S.read(d).set, new Set([c().id]));
      check("J12 ghi cao độ mà để riêng: vẫn chưa tính", show(d = await reload(d))[1], ["C-1", "levels"]);
      const was = S.read(d).tags.map(({ lv: _, levels: __, ...t }) => t);
      S.saveLevels(d, S.read(d).set);
      d = await reload(d);
      check("J13 người dùng nhận cao độ của file này: 2 × 0,088 × 3,4 = 0,5984", show(d)[1], ["C-1", 598]);
      check("J13b ghi dấu không đổi gì khác trong tag", S.read(d).tags.map(({ lv: _, levels: __, ...t }) => t), was);
      S.saveLevels(d, { levels: lv(120, 500), rule: "under" });
      check("J14 đổi cao độ của chính file thì mọi tag tính lại ngay, không ai thành lạ", show(d), [["A-1", 306], ["C-1", 612]]);
    }
    {
      const d = await add(await A(), await make([col("C-1")], lv(120, 500)));
      const c = S.read(d).tags.find((t) => t.name === "C-1");
      await S.writeTag(d, c.id, { ...c, z1: "", z0: "", h: "3000" }, ART, new Map());
      check("J15 gõ thẳng chiều cao là hết phụ thuộc: 0,088 × 3 = 0,264", show(d)[1], ["C-1", 264]);
      const e = S.read(d).tags.find((t) => t.name === "C-1");
      await S.writeTag(d, e.id, { ...e, h: "", z0: "0.000", z1: "3.600" }, ART, new Map());
      check("J15b rồi gõ lại hai cao độ trong file này là theo file này", show(d)[1], ["C-1", 299]);
    }
    {
      // Vách luôn trừ sàn, kể cả khi cột tính đến đáy dầm.
      const w = (d) => V.basis({ kind: "wall", z0: "0.000", z1: "3.600", levels: lv(120, d), rule: "beam" });
      check("J16 dấu của vách theo sàn, của cột theo dầm", [w(500), w(600), V.basis({ z0: "0.000", z1: "3.600", levels: lv(120, 500), rule: "beam" })], ["0~3600:3480-3600", "0~3600:3480-3600", "0~3600:3100-3600"]);
      check("J17 dấu không đọc được trong chính file của nó thì coi như chưa có; đọc được mà không khớp thì không ra số", ["rác", "0~3600:9-9", 5, null].map((x) => { const t = { z0: "0.000", z1: "3.600", lv: typeof x === "string" ? x : "", levels: lv(120, 500), rule: "under" }; return V.alien(t); }), [false, true, false, false]);
    }
    {
      const plain = await blank();
      const before = (await plain.save()).length;
      S.join(plain, await blank());
      check("J18 hai file không bóc khối lượng: không thêm gì", [(await plain.save()).length, !!plain.catalog.get(S.KEY)], [before, false]);
      const host = await A();
      host.catalog.set(S.KEY, PDFHexString.fromText('{"v":2,"levels":[]}'));
      const d = await add(host, await make([col("C-1")], lv(120, 500)));
      check("J19 cao độ của file này do bản mới hơn ghi: không viết đè", [S.read(d).set.locked, show(d).map((x) => x[1])], [true, ["top", "top"]]);
    }
    {
      const from = await make([col("C-1")], lv(120, 500));
      const part = await PDFDocument.create();
      for (const p of await part.copyPages(from, [0])) part.addPage(p);
      S.copySettings(from, part);
      check("J20 tách ra rồi ghép về đúng file cũ: không hỏi gì", show(await add(from, await reload(part))), [["C-1", 306], ["C-1", 306]]);
      const plan = C.planSave([{ page: 1, name: "C-9", size: "", pts: [pt(100, 50)] }], S.read(await add(await blank(), from)).tags.map((t) => ({ ...t, page: 1, lv: "0~3600:1-2" })), "add");
      check("J21 đếm lại dưới tên khác, nhận hết điểm của tag cũ: dấu đi theo cùng cao độ", plan.changes.filter((x) => !x.target).map((x) => [x.tag.name, x.tag.z1, x.tag.lv]), [["C-9", "3.600", "0~3600:1-2"]]);
    }
    {
      // Nhập tag, đếm lại: điểm của cấu kiện đang chờ xem lại thì không được thành "đã tính" (soát độc lập 2026-12-28).
      const at = (x) => [pt(x, 50)];
      const d = await add(await make([col("A-1")], lv(200, 500)), await make([T(1, "C-0", at(300), { calc: "" }), col("C-1")], lv(120, 500)));
      const page2 = S.read(d).tags.filter((t) => t.page === 2);
      const id = (n) => page2.find((t) => t.name === n).id;
      const native = { ...S.read(d).tags[0], id: "n", page: 2, name: "C-2", pts: at(400) };
      const write = async (plan) => { // ghi thật như panel, rồi đọc lại
        const w = await reload(d);
        for (const t of (plan.changed || plan.changes.map((c) => c.tag)).filter((x) => x.pts.length)) await S.writeTag(w, null, { color: "#2563eb", ...t, name: "KQ" }, ART, new Map());
        return show(await reload(w)).filter((x) => x[0] === "KQ");
      };
      const merged = [];
      for (const [tags, from, to] of [[page2, "C-1", "C-0"], [page2, "C-0", "C-1"], [[native, ...page2], "C-1", "C-2"], [[...page2, native], "C-1", "C-2"]]) {
        merged.push(await write(C.planPatch(tags, [tags.find((t) => t.name === from).id], { name: to })));
      }
      check("J23 nhập tag chờ xem lại với tag khác, theo thứ tự nào cũng vẫn chờ", merged, Array(4).fill([["KQ", "levels"]]));
      const far = page2.find((t) => t.name === "C-1");
      const again = (tags, name, pts) => C.planSave([{ page: 2, name, size: native.size, pts }], tags, "add");
      const near = [...far.pts, ...native.pts];
      check("J24 đếm lại dưới tên mới, gồm cả điểm của tag thuộc file này", await write(again([far, native], "C-9", near)), [["KQ", "levels"]]);
      const into = again([far, native], "C-2", near).changes.find((c) => c.target && c.tag.pts.length === 2);
      check("J25 đếm lại vào một tag của file này", await write({ changed: [into.tag] }), [["KQ", "levels"]]);
      check("J26 hai tag cùng của file này nhập lại thì không chờ gì: 2 × 0,088 × 3,4 = 0,5984", await write(C.planPatch([native, { ...native, id: "m", name: "C-3", pts: at(500) }], ["m"], { name: "C-2" })), [["KQ", 598]]);
    }
    {
      const bad = await make([col("C-1")], lv(120, 500));
      edit(bad, (x) => { x.lv = "rác"; });
      check("J27 dấu hỏng trong file ghép: đóng dấu lại rồi mới ghép", show(await add(await A(), bad)), [["A-1", 299], ["C-1", "levels"]]);
      const lock = await make([col("C-1", { z1: "3.300" })], [...lv(120, 500), { name: "Lửng", z: 3300, s: 120, d: 0 }].sort((a, b) => a.z - b.z));
      lock.catalog.set(S.KEY, PDFHexString.fromText('{"v":2,"levels":[]}'));
      const t = S.read(lock).tags[0];
      await S.writeTag(lock, t.id, { ...t, z1: "3.600" }, ART, new Map());
      check("J28b và không ghi dấu đoán mò vào file", S.read(lock).tags[0].lv, "");
      check("J28 sửa cao độ cột khi cao độ tầng không đọc được, rồi ghép: vẫn chờ", show(await add(await A(), await reload(lock))), [["A-1", 299], ["C-1", "levels"]]);
      const none = await make([col("A-1")], null);
      const got = await add(none, lock);
      check("J29 file chưa khai cao độ không nhận thứ không đọc được, nên vẫn khai được", [S.read(got).set.locked, S.read(got).set.levels.length], [false, 0]);
    }
    {
      const d = await add(await A(), await make([col("C-1", { calc: "unit", unit: "1,25" }), col("C-2", { calc: "none" }), col("C-3")], lv(120, 500)));
      check("J30 chỉ báo cấu kiện thật sự chưa ra số vì cao độ: C-1 tính theo khối lượng gõ sẵn, C-2 chỉ đếm", S.strangers(d), ["C-3"]);
    }
    {
      const odd = await make([col("C-1")], lv(120, 500));
      odd.addPage([200, 200]).node.set(PDFName.of("Annots"), odd.context.obj({}));
      check("J31 trang có /Annots hỏng: vẫn ghép được", show(await add(await A(), odd)), [["A-1", 299], ["C-1", "levels"]]);
    }
    {
      const app = require("fs").readFileSync(require("path").join(__dirname, "../renderer/app.js"), "utf8");
      const sites = app.split(/\n(?=async function )/).filter((f) => /copyPages\(other|replaceInDoc\(doc|combineList\) \{/.test(f) && /copyPages|replaceInDoc/.test(f));
      check("J22 mọi lối ghép, chèn, thay, gộp đều gọi join() trước khi chép trang và báo sau khi xong", sites.map((f) => [/function (\w+)/.exec(f)[1], f.indexOf("TakeoffStore.join(") > 0 && f.indexOf("TakeoffStore.join(") < f.search(/await (doc\.copyPages|out\.copyPages|PR\.replaceInDoc)\(/), f.includes("toastJoined(") && !/[^.]\btoast\((`|t\(")Đã /.test(f)]), [["mergeFiles", true, true], ["insertBuffersAt", true, true], ["replaceSelectedWith", true, true], ["runCombine", true, true]]);
      // Chỗ chép trang mới thì phải quyết: trang của TÀI LIỆU KHÁC ⇒ join() trước, thêm dòng ở đây.
      const dir = require("path").join(__dirname, "../renderer");
      const copies = require("fs").readdirSync(dir).filter((f) => f.endsWith(".js")).flatMap((f) => [...require("fs").readFileSync(require("path").join(dir, f), "utf8").matchAll(/await (\w+\.copyPages\([\w.]+),/g)].map((m) => f + ": " + m[1])).sort();
      check("J32 mọi chỗ chép trang trong app", copies, [
        "app.js: doc.copyPages(other", "app.js: doc.copyPages(other", // ghép, chèn: join
        "app.js: out.copyPages(src", "app.js: out.copyPages(src", // tách trang: cùng một file; gộp file: join
        "editor-bake.js: out.copyPages(src", "page-move.js: out.copyPages(src", "page-nup.js: out.copyPages(src", // cùng một file
        "page-range.js: doc.copyPages(src", // thay trang: app.js gọi join trước replaceInDoc
        "page-vault.js: doc.copyPages(r.src", // bỏ ẩn trang: join
        "page-vault.js: out.copyPages(doc", "page-vault.js: sub.copyPages(doc", // cùng một file
      ]);
    }
  }

  console.log(`takeoff-store: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
