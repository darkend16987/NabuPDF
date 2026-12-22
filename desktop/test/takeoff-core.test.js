"use strict";

// Lưới cho takeoff-core.js — chỗ duy nhất tạo ra số đếm cấu kiện (BI-151).
//
// Sai ở đây không có lỗi nào hiện ra, chỉ có một con số sai đi vào bảng khối lượng. Các ca lấy từ những
// kiểu nhãn và kiểu đọc nhầm đã gặp trên hồ sơ thật (đã ẩn danh).
//
// Chạy: node desktop/test/takeoff-core.test.js   (hoặc: npm run test:takeoff)

const fs = require("fs");
const path = require("path");
const C = require("../renderer/takeoff-core.js");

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

// ---- A. hiểu một nhãn ---------------------------------------------------------
const P = (s) => {
  const r = C.parseLabel(s);
  return r.kind === "code" ? [r.key, r.show, r.size, r.guess] : r.kind;
};
check("A1 mã kèm kích thước", P("C-2 (22x40)"), ["C2", "C-2", "22x40", false]);
check("A2 dính liền, chữ X hoa", P("DT-3(15X30)"), ["DT3", "DT-3", "15x30", false]);
check("A3 thiếu ngoặc đóng", P("GM-2 (40x60"), ["GM2", "GM-2", "40x60", false]);
check("A4 ba cách viết cùng một khóa", ["C3", "C-3", "C 3", "C – 3"].map((s) => C.parseLabel(s).key), ["C3", "C3", "C3", "C3"]);
check("A5 Đ1 (đài) và D1 (dầm) là hai khóa khác nhau", [P("ĐC-4"), P("DC-4")], [["ĐC4", "ĐC-4", null, false], ["DC4", "DC-4", null, false]]);
check("A6 mã hai cấp giữ nguyên cách viết", P("D3-10 (22x45)"), ["D3-10", "D3-10", "22x45", false]);
check("A6b mã ba cấp của bản vẽ kiến trúc", [P("L1.2-3"), C.parseLabel("L1-2-3").key], [["L1-2-3", "L1.2-3", null, false], "L1-2-3"]);
check("A7 D3-1 khác D31", C.parseLabel("D3-1").key === C.parseLabel("D31").key, false);
check("A8 hậu tố chữ là mã khác", [C.parseLabel("ĐC-5A").key, C.parseLabel("ĐC-5").key], ["ĐC5A", "ĐC5"]);
check("A9 chữ số đọc ra chữ cái: sửa nhưng đánh dấu đoán", [P("GT-I"), P("DT-S")], [["GT1", "GT-1", null, true], ["DT5", "DT-5", null, true]]);
check("A10 chỉ kích thước", [P("(22x45)"), P("220x450")], ["size", "size"]);
check("A11 không phải cấu kiện", ["3600", "+0.000", "TANG 2", "NGAY 12", "ngày 12", "d10", "MẶT BẰNG MÓNG", "220x400(220x450)", "L-13500", "", null, "THÉP D10"].map(P),
  Array(12).fill("other"));
check("A12 tên loại đứng trước mã", [P("CỘT C1"), P("DẦM D3-6 (22x45)")], [["C1", "C1", null, false], ["D3-6", "D3-6", "22x45", false]]);
check("A13 trông như mã mà hỏng: phải đưa ra xem lại", ["DM-", "D:-7"].map(P), ["unsure", "unsure"]);
check("A16 kích thước không ngoặc, có gạch, hai chấm, đường kính",
  ["C1 300x300", "C-1 22x40", "C1-300x300", "C1: 300x300", "C1 (D500)", "Cột C1 300x300"].map((s) => { const r = C.parseLabel(s); return [r.key, r.size]; }),
  [["C1", "300x300"], ["C1", "22x40"], ["C1", "300x300"], ["C1", "300x300"], ["C1", "D500"], ["C1", "300x300"]]);
check("A17 mã kèm thứ khác, số lượng ghi kèm: hỏi lại chứ không bỏ", ["C1 (22x40) H=3600", "2C1", "2xC1", "C1: xem chi tiết", "C1300x300"].map(P), Array(5).fill("unsure"));
check("A18 thép và câu ghi chú không làm rác danh sách xem lại", ["2D20", "4T16", "D10 A200", "D8a150", "06a100", "3D22", "LỖ 500x500", "MẶT CẮT 1-1", "Ghi chú: xem bản KC"].map(P), Array(9).fill("other"));
check("A15 nhiều mã trong một cụm: hỏi lại, không im lặng bỏ", ["C-2 C-3", "C1, C2", "C1/C2", "C-2 C-2 (22x40)"].map(P), Array(4).fill("unsure"));
check("A14 kích thước đọc được mà mã hỏng cũng phải xem lại", P("D:-7(22x35)"), "unsure");

// ---- B. đọc một trang -----------------------------------------------------------
const L = (text, x, y, more) => ({ text, bbox: [x, y, x + 12, y + 6], src: "outline", conf: 0.95, ...more });
{
  const r = C.readLabels(5, [L("C-1", 10, 10), L("(22x40)", 26, 10), L("C-2", 10, 100), L("(30x30)", 10, 107), L("(99x99)", 300, 300)]);
  check("B1 kích thước đứng rời ghép vào mã kề bên và mã ngay trên", r.items.map((i) => [i.show, i.size]), [["C-1", "22x40"], ["C-2", "30x30"]]);
  check("B2 không có gì phải xem lại", r.review, []);
}
{
  const r = C.readLabels(5, [L("C-1", 10, 10), L("C-1", 10, 24), L("(22x40)", 10, 17)]);
  check("B3 một kích thước chỉ được dùng cho MỘT mã", r.items.filter((i) => i.size).length, 1);
}
{
  const r = C.readLabels(5, [L("GT-I", 10, 10), L("C-1", 60, 10, { conf: 0.4 }), L("DM-", 90, 10), L("C-7", 120, 10, { bad: true }), L("3600", 150, 10, { conf: 0.1 })]);
  check("B4 đọc hỏng / hỏng mã thì KHÔNG đếm; đoán / không rõ thì đếm", r.items.map((i) => i.show), ["GT-1", "C-1"]);
  check("B5 …và cả bốn đều nằm trong danh sách xem lại, đúng lý do", r.review.map((i) => i.reason), ["guess", "low", "read", "font"]);
  const low = C.readLabels(5, [{ text: "C-1", bbox: [0, 0, 9, 5], src: "text" }]);
  check("B6 chữ thật không cần độ tin", low.review, []);
  const dm = r.review[2].id;
  const fixed = C.readLabels(5, [L("DM-", 90, 10)], new Map([[dm, { text: "dm-4 (22x40)" }]]));
  check("B7 gõ tay thì đếm đúng như đã gõ và hết phải xem lại", [fixed.items.map((i) => [i.key, i.size, i.typed]), fixed.review], [[["DM4", "22x40", true]], []]);
  const odd = C.readLabels(5, [L("DM-", 90, 10)], new Map([[dm, { text: "Cột tròn" }]]));
  check("B8 tên gõ tay không theo dạng mã vẫn được tôn trọng", odd.items.map((i) => i.show), ["Cột tròn"]);
}
check("B10 OCR trả chuỗi rỗng hoặc nuốt gạch (CI, Cl): phải xem lại", C.readLabels(5, [L("", 0, 0), L("CI", 40, 0), L("Cl", 80, 0), L("TL", 120, 0)]).review.map((r) => [r.raw, r.reason]), [["", "read"], ["CI", "read"], ["Cl", "read"]]);
{
  const id = C.itemId(5, L("", 10, 10).bbox);
  check("B11 xác nhận mã mà không gõ lại kích thước thì kích thước trên nhãn vẫn còn", C.readLabels(5, [L("C-2 (22x40)", 10, 10, { conf: 0.4 })], new Map([[id, { text: "C-2" }]])).items.map((i) => i.size), ["22x40"]);
}
check("B9 khóa mục ổn định dù tọa độ quét lại lệch rất nhỏ", C.itemId(5, [10, 10, 20, 16]) === C.itemId(5, [10.04, 10, 20.04, 16]), true);

// ---- B'. số trang người dùng gõ --------------------------------------------------------
check("P1 hiểu đúng", ["5", "5, 7-9", " 7 - 8 ;3", "2,2,"].map((s) => C.parsePages(s, 12)), [[5], [5, 7, 8, 9], [3, 7, 8], [2]]);
check("P2 sai một mẩu là từ chối cả, không lặng lẽ đếm trang khác", ["15", "3 5", "2, x7", "0", "9-7", "10-13", ",", "-3"].map((s) => C.parsePages(s, 12)), Array(8).fill(null));
check("P3 viết gọn", C.pageText([5, 7, 8, 9, 11, 12]), "5, 7-9, 11-12");

// ---- C. lọc theo mã --------------------------------------------------------------
{
  const codes = ["C-1", "C-2", "CT-1", "ĐC-4", "GM-2"].map((s) => C.parseLabel(s));
  const f = (spec) => codes.filter(C.prefixFilter(spec)).map((c) => c.show);
  check("C1 rỗng = tất cả", f(" "), ["C-1", "C-2", "CT-1", "ĐC-4", "GM-2"]);
  check("C2 C không kéo theo CT", f("C"), ["C-1", "C-2"]);
  check("C3 nhiều mã, chữ thường, DC khớp ĐC", f("dc; gm-"), ["ĐC-4", "GM-2"]);
  check("C4 đúng một mã, viết kiểu nào cũng được", [f("C1"), f("C-1")], [["C-1"], ["C-1"]]);
}

// ---- D. vùng ----------------------------------------------------------------------
{
  const at = (x, y) => [x - 1, y - 1, x + 1, y + 1];
  const inn = { page: 1, bbox: [0, 0, 50, 50], mode: "in" };
  const out = { page: 1, bbox: [10, 10, 20, 20], mode: "out" };
  check("D1 không vùng = tính hết", C.inRegions(1, at(99, 99), []), true);
  check("D2 trong / ngoài vùng đếm", [C.inRegions(1, at(5, 5), [inn]), C.inRegions(1, at(60, 5), [inn])], [true, false]);
  check("D3 vùng loại trừ thắng", C.inRegions(1, at(15, 15), [inn, out]), false);
  check("D4 vùng của trang 1 không ảnh hưởng trang 2", C.inRegions(2, at(60, 5), [inn, out]), true);
  check("D5 'mọi trang' thì có", C.inRegions(2, at(60, 5), [{ ...inn, all: true }]), false);
}

// ---- E. gộp và cộng ----------------------------------------------------------------
{
  const it = (n, show, size, page, more) => ({ id: "i" + n, page, bbox: [n * 10, 0, n * 10 + 4, 4], src: "outline", key: C.parseLabel(show).key, prefix: "C", show, size, off: false, ...more });
  const items = [
    it(1, "C-10", "22x40", 5), it(2, "C-2", "22x40", 5), it(3, "C2", null, 5), it(4, "C-2", "22x40", 6),
    it(5, "C-2", "30x30", 7), it(6, "C-2", null, 7), it(7, "C-2", "22x40", 5, { off: true }),
  ];
  const rows = C.buildRows(items, []);
  check("E1 C-2 trước C-10; khác kích thước là hai dòng", rows.map((r) => [r.show, r.size, r.count]), [["C-2", "22x40", 3], ["C-2", "30x30", 2], ["C-10", "22x40", 1]]);
  check("E2 số theo từng trang", rows[0].pages, [{ page: 5, count: 2 }, { page: 6, count: 1 }]);
  check("E3 mục đã bỏ không được cộng", C.total(rows), 6);
  const amb = C.buildRows([it(1, "C-1", "22x40", 5), it(2, "C-1", "30x30", 5), it(3, "C-1", null, 5)], []);
  check("E4 mã chưa rõ kích thước mà có hai khả năng thì để riêng, không đoán", amb.map((r) => [r.size, r.count]), [["", 1], ["22x40", 1], ["30x30", 1]]);
  check("E5 tên dòng: cách viết hay gặp nhất; hòa thì giữ Đ",
    [C.buildRows([it(1, "ĐC-4", null, 1), it(2, "DC-4", null, 1)], [])[0].show, C.buildRows([it(1, "ĐC-4", null, 1), it(2, "DC-4", null, 1), it(3, "DC-4", null, 1)], [])[0].show],
    ["ĐC-4", "DC-4"]);

  check("E5b OCR đánh rơi gạch ở đa số nhãn: vẫn hiện như bản vẽ viết",
    C.buildRows([it(1, "C1", null, 1), it(2, "C 1", null, 1), it(3, "C-1", null, 1)], [])[0].show, "C-1");

  const src = (s) => [it(1, "Đ1", null, 1, { src: s }), it(2, "Đ1", null, 1, { src: s }), it(3, "D1", null, 1, { src: s })];
  const pair = (s) => C.buildRows(src(s), []).map((r) => [r.show, r.count, r.mixed]);
  check("E9 chữ thật và SHX: Đ1 và D1 không bao giờ cộng chung", [pair("text"), pair("shx")], Array(2).fill([["D1", 1, false], ["Đ1", 2, false]]));
  check("E10 OCR rơi dấu: gộp, nhưng dòng đó phải được đánh dấu để báo", pair("outline"), [["Đ1", 3, true]]);
  check("E11 bảng chi tiết ghi đúng chữ đọc được của từng nhãn", C.exportTables(C.buildRows(src("outline"), []), src("outline"), {})[1].rows.map((r) => r[0]), ["Đ1", "Đ1", "D1"]);

  // Số trên màn hình = tổng bảng tổng hợp = số dòng chi tiết. Đây là lời hứa chính của bảng xuất.
  const [sum, det, note] = C.exportTables(rows, items, { info: [["File", "a.pdf"]] });
  const s = sum.rows.reduce((n, r) => n + r[sum.sum_col], 0);
  check("E6 ba con số khớp nhau", [C.total(rows), s, det.rows.length], [6, 6, 6]);
  check("E7 ô số lượng và số trang là số", sum.rows.every((r) => typeof r[2] === "number" && typeof r[3] === "number"), true);
  check("E8 mục đã bỏ không lọt vào chi tiết; ghi chú đi kèm", [det.rows.some((r) => r[4] === C.paperMm({ w: 72, h: 0 })[0]), note.rows], [false, [["File", "a.pdf"]]]);
}

// ---- F. theo hình ---------------------------------------------------------------------
{
  const S = (x, y, w, h, rot) => {
    const [a, b] = w <= h ? [w, h] : [h, w];
    return { bbox: rot ? [x, y, x + h, y + w] : [x, y, x + w, y + h], w: a, h: b, area: w * h, perim: 2 * (w + h), n: 4 };
  };
  const col = S(10, 10, 8, 15);
  const shapes = [S(0, 0, 100, 100), col, S(50, 10, 8.05, 15), S(80, 10, 8, 15, true), S(10, 60, 8, 20), S(40, 60, 11, 11)];
  check("F1 bấm vào cột trong ô sàn thì chọn cột, không chọn ô sàn", C.shapeAt(shapes, 14, 17) === col, true);
  check("F2 bấm chỗ trống", C.shapeAt([col], 200, 200), null);
  const one = (tol, samples) => C.countShapes([{ page: 7, shapes }], samples || [{ id: "s1", name: "Cột", shape: col }], tol).length;
  check("F3 cùng cỡ kể cả cột xoay 90°; 8x20 và 11x11 (cùng diện tích) thì không", one(0.02), 3);
  const circle = { ...S(0, 0, 11, 11), area: 95 };
  check("F4 cùng khung nhưng khác diện tích (tròn / vuông) là hai loại", C.sameShape(circle, S(0, 0, 11, 11), 0.02), false);
  const near = [{ id: "s1", name: "A", shape: S(0, 0, 8, 15) }, { id: "s2", name: "B", shape: S(0, 0, 8.4, 15.6) }];
  const got = C.countShapes([{ page: 7, shapes: [S(0, 0, 8.05, 15.1), S(30, 0, 8.4, 15.6)] }], near, 0.05);
  check("F5 hai mẫu gần cỡ nhau: mỗi hình thuộc đúng MỘT mẫu gần nhất", got.map((i) => i.show), ["A", "B"]);
  check("F6 cỡ trên giấy tính bằng mm", C.paperMm({ w: 72, h: 144 }), [25.4, 50.8]);
  const items = C.countShapes([{ page: 7, shapes }], [{ id: "s1", name: "Cột", shape: col }], 0.02, new Map([[C.shapeId(7, col), { off: true }]]));
  const rows = C.buildRows(items, []);
  check("F7 bỏ một hình bằng tay", [rows[0].count, rows[0].show], [2, "Cột"]);
  const cap = S(0, 0, 40, 40), pier = S(16, 12.5, 8, 15); // cột nằm giữa đài, cùng tâm
  const both = [{ id: "s1", name: "Cột", shape: pier }, { id: "s2", name: "Đài", shape: cap }];
  const left = C.countShapes([{ page: 7, shapes: [cap, pier] }], both, 0.02, new Map([[C.shapeId(7, cap), { off: true }]]));
  check("F9 bỏ đài không được bỏ luôn cột cùng tâm", C.buildRows(left, []).map((r) => [r.show, r.count]), [["Cột", 1]]);
  check("F8 tên cột nói rõ đây là cỡ trên giấy", C.exportTables(rows, items, { mode: "shape" })[0].header[1], "Cỡ trên giấy");
}

// ---- G. những chỗ nối trong app (ghim trên mã nguồn đang ship) ----------------------------
{
  const R = (f) => fs.readFileSync(path.join(__dirname, "..", "renderer", f), "utf8").replace(/\r\n/g, "\n");
  const panel = R("takeoff-panel.js");
  const app = R("app.js");
  check("G1 canRun() chặn bản quyền TRƯỚC mọi thứ (BI-26)", /function canRun\(\) \{\s*if \(gateProFeature\(\)\) return false;/.test(panel), true);
  check("G2 panel không tự cộng: không đếm .length của items ra màn hình", /tk\.items\.length\s*[,}]/.test(panel), false);
  check("G3 panel không sửa tài liệu", /state\.bytes\s*=[^=]|commitBytes|pushUndo/.test(panel), false);
  check("G4 PDF đi bằng Blob, không qua base64 (BI-24/BI-49)", /new Blob\(\[bytes\]/.test(panel) && !/b64|pdfJsonBody/.test(panel), true);
  check("G5 bytes đổi là bỏ kết quả, gọi từ CẢ renderAll lẫn rerenderChanged", (app.match(/window\.Takeoff\.invalidate\(\)/g) || []).length, 2);
  check("G6 lớp ô sáng đi theo zoom (BI-36)", app.includes('".tk-layer"') && panel.includes("layer.dataset.pscale"), true);
  check("G7 vào chế độ chỉnh sửa thì bảng đóng lại", /\(!has \|\| editing\) && window\.Takeoff && window\.Takeoff\.active\) window\.Takeoff\.close\(\)/.test(app), true);

  check("G10 sang mục khác thì ô gõ mã phải đổi theo, kể cả đang có con trỏ", /tk\.shown !== it\.id\) inp\.value/.test(panel), true);
  check("G11 không dùng PageRange.parseSpec (nó bỏ qua mẩu sai và kéo số vượt về trang cuối)", /PageRange\.parseSpec\(/.test(panel), false);

  // Mỗi câu tr("…") phải có bản tiếng Anh; quên thì người dùng EN thấy tiếng Việt mà không test nào báo.
  const dict = R("i18n.js");
  const said = new Set([...(panel + R("takeoff-core.js")).matchAll(/\b(?:tr|t|refuse)\(\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]));
  check("G8 mọi câu của bảng đều có trong từ điển", [...said].filter((s) => !dict.includes(JSON.stringify(s).replace(/\\\\/g, "\\") + ":") && s !== "OCR"), []);
  const html = R("index.html");
  const block = html.slice(html.indexOf('id="tk-panel"'), html.indexOf("<!-- Tìm & Thay thế."));
  const stat = [...block.matchAll(/(?:title|placeholder|aria-label)="([^"]+)"/g)].map((m) => m[1])
    .concat([...block.matchAll(/>([^<>\n]+)</g)].map((m) => m[1].trim())).filter((s) => /[^\d%\s✕]/.test(s));
  check("G9 chữ tĩnh của bảng cũng vậy", [...new Set(stat)].filter((s) => !dict.includes('"' + s + '":')), []);
}

console.log(`takeoff-core: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
