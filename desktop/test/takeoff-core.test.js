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

// ---- T. tag đã lưu (BI-152) --------------------------------------------------------------
{
  const at = (x, y, src) => ({ bbox: [x, y, x + 12, y + 6], src: src || "text" });
  const tag = (id, page, name, pts, more) => ({ id, page, name, size: "", cat: "", floor: "", zone: "", mat: "", note: "", sched: null, color: "#2563eb", pts, ...more });
  const n = (tags) => tags.map((t) => [t.name, t.page, t.pts.length]);

  check("T1 cùng mã dù viết khác; tên tự đặt so nguyên văn", [C.tagKey("C-1") === C.tagKey("c 1"), C.tagKey("ĐC-4") === C.tagKey("DC-4"), C.tagKey("Cột tròn") === C.tagKey("CỘT TRÒN")], [true, false, true]);
  check("T2 kích thước viết khác vẫn là một", ["22 X 40", "22×40", "22*40 "].map(C.normSize), ["22x40", "22x40", "22x40"]);
  check("T3 cùng vị trí: cùng cách đếm lệch ≤ 2 pt; khác cách đếm thì không", [
    C.samePoint(at(10, 10), at(11, 11)), C.samePoint(at(10, 10), at(13, 10)), C.samePoint(at(10, 10, "text"), at(10, 10, "outline")),
    C.samePoint(at(10, 10), at(10, 10, "shape")), C.samePoint(at(10, 10, "manual"), at(14, 10, "shape")),
  ], [true, false, true, false, true]);

  // Lưu: thêm, không nhân đôi, không tự xóa.
  const old = [tag("1", 1, "C-1", [at(10, 10), at(100, 10), at(200, 10, "manual")], { floor: "Tầng 1" })];
  const fresh = [{ page: 1, name: "C1", size: "", pts: [at(10, 10), at(300, 10)] }];
  const add = C.planSave(fresh, old, "add");
  check("T4 thêm: giữ điểm cũ, báo điểm không gặp lại", [add.added, add.same, add.stale, n(add.changes.map((c) => c.tag))], [1, 1, 1, [["C-1", 1, 4]]]);
  const rep = C.planSave(fresh, old, "replace");
  check("T5 thay: bỏ điểm cũ nhưng giữ điểm đặt tay và thuộc tính", [rep.changes[0].tag.pts.length, rep.changes[0].tag.floor, rep.changes[0].target.id], [3, "Tầng 1", "1"]);
  check("T6 không sửa vào tag đang hiện", old[0].pts.length, 3);
  check("T7 trang khác, kích thước khác: tag khác", C.planSave([{ page: 2, name: "C-1", size: "", pts: [at(1, 1)] }, { page: 1, name: "C-1", size: "22x40", pts: [at(1, 1)] }], old, "add").changes.map((c) => c.target), [null, null]);
  check("T8 điểm trùng ngay trong một lần đếm chỉ tính một", C.planSave([{ page: 9, name: "C-1", size: "", pts: [at(1, 1), at(1, 1)] }], [], "add").added, 1);

  // Đếm trùng hai cách, so nhãn với hình.
  const shapes = [0, 1, 2].map((k) => ({ id: "s" + k, page: 1, bbox: [100 * k, 50, 100 * k + 8, 65], src: "shape" }));
  const labels = [0, 1].map((k) => ({ id: "l" + k, page: 1, key: "C1", show: "C-1", size: null, bbox: [100 * k + 10, 40, 100 * k + 30, 46], src: "text" }));
  const beam = { id: "g", page: 1, key: "GM1", show: "GM-1", size: null, bbox: [60, 300, 80, 306], src: "text" };
  const cmp = C.compare([...labels, beam], shapes, [], [1]);
  check("T9 so nhãn với hình theo từng mã và từng vị trí", [cmp.rows.map((r) => [r.show, r.labels, r.shapes]), cmp.loneLabels, cmp.loneShapes], [[["C-1", 2, 2], ["GM-1", 1, 0]], ["g"], ["s2"]]);
  check("T10 hai nhãn tranh một hình: một–một, gần nhất được", [...C.nearPairs([{ page: 1, bbox: [9, 0, 20, 6] }, { page: 1, bbox: [30, 0, 40, 6] }], [{ page: 1, bbox: [0, 0, 8, 8] }]).ofLabel], [[0, 0]]);
  check("T11 không ghép nhãn với hình ở trang khác", C.nearPairs([{ page: 2, bbox: [9, 0, 20, 6] }], [{ page: 1, bbox: [0, 0, 8, 8] }]).ofLabel.size, 0);
  check("T12 chỉ so trang đã quét bằng cả hai cách, bỏ cái đã loại", [C.compare(labels, shapes, [], [2]).labels, C.compare([{ ...labels[0], off: true }, labels[1]], shapes, [], [1]).labels], [0, 1]);
  const lab = [{ page: 1, name: "C-1", size: "", pts: labels }];
  const shp = [tag("9", 1, "Cột", shapes)];
  check("T13 lưu nhãn cạnh hình đã đếm: báo sẽ cộng hai lần", C.doubled(lab, shp), { n: 2, names: ["Cột"] });
  check("T14 chiều ngược lại cũng vậy; cùng cách đếm thì không", [C.doubled([{ page: 1, name: "Cột", pts: shapes }], [tag("1", 1, "C-1", labels)]).n, C.doubled(lab, [tag("1", 1, "C-1", labels)]).n], [2, 0]);
  check("T15 cỡ của hình là cỡ trên giấy, không ghi thành kích thước cấu kiện", [true, false].map((s) => C.rowsToTags([{ show: "Mẫu 1", size: "8x15 mm", ids: ["s0", "s1"], pages: [{ page: 1, count: 2 }] }], shapes, s)[0].size), ["", "8x15 mm"]);

  // Sửa hàng loạt.
  const set = [tag("1", 1, "C-1", [at(1, 1)], { floor: "Tầng 1" }), tag("2", 1, "C-2", [at(50, 1), at(1, 1)], { mat: "B25", sched: 2 }), tag("3", 2, "C-1", [at(1, 1)])];
  check("T16 ô chung và ô nhiều giá trị", (({ name, floor, mat, cat, sched }) => [name, floor, mat, cat, sched])(C.commonFields(set.slice(0, 2))), [null, null, null, "", null]);
  check("T17 số theo bảng thống kê: trống, đúng, sai", ["", " 24 ", "2,5", "-1", "24 cây"].map((s) => String(C.parseCount(s))), ["null", "24", "undefined", "undefined", "undefined"]);
  const p1 = C.planPatch(set, ["1", "3"], { floor: "Tầng 2" });
  check("T18 chỉ đổi ô đã sửa, chỉ ở tag đang chọn", p1.changed.map((t) => [t.id, t.name, t.floor]), [["1", "C-1", "Tầng 2"], ["3", "C-1", "Tầng 2"]]);
  check("T19 không sửa vào danh sách đang hiện", set[0].floor, "Tầng 1");
  const p2 = C.planPatch(set, ["2"], { name: "C-1" });
  check("T20 đổi tên thành tag có sẵn: nhập một, không trùng điểm, không rơi thông tin", [p2.changed.map((t) => [t.id, t.pts.length, t.floor, t.mat, t.sched]), p2.removed.map((t) => t.id), p2.into], [[["1", 2, "Tầng 1", "B25", 2]], ["2"], ["C-1"]]);
  check("T21 hai tag trùng tên có sẵn mà không chọn thì để yên", C.planPatch([set[0], { ...set[0], id: "8" }, set[1]], ["2"], { floor: "x" }).removed, []);

  // Bảng: tổng bảng = tổng điểm, trong mọi cách gộp.
  const many = [];
  for (let i = 0; i < 40; i++) many.push(tag("m" + i, 1 + (i % 3), ["C-1", "C1", "C-2", "Cột tròn"][i % 4], Array.from({ length: (i * 7) % 5 + 1 }, (_, k) => at(20 * k, i)), { size: ["", "22x40", "22 X 40"][i % 3], floor: i % 5 ? "Tầng 1" : "", sched: i % 6 ? i : null }));
  const points = many.reduce((a, t) => a + t.pts.length, 0);
  const sumCol = (rows, c) => rows.reduce((a, r) => a + Number(r[c]), 0);
  const all = C.drawingTable(many, 1, "all", (s) => s);
  const x = C.tagExportTables(many, { t: (s) => s });
  check("T22 tổng bảng vẽ = tổng Excel = số dòng chi tiết = tổng số điểm", [sumCol(all.rows, all.header.length - 1), all.total, sumCol(x[0].rows, x[0].sum_col), x[1].rows.length, C.tagTotal(many)], Array(5).fill(points));
  check("T23 bảng của từng trang cộng lại bằng bảng mọi trang", [1, 2, 3].reduce((a, p) => a + C.drawingTable(many, p, "page", (s) => s).total, 0), points);
  check("T24 cột trống không hiện", all.header, ["STT", "Mã", "Kích thước", "Tầng", "Số lượng"]);
  check("T25 số theo thống kê: thiếu một tag thì không cộng nửa vời", C.summary([tag("1", 1, "C-1", [at(1, 1)], { sched: 4 }), tag("2", 2, "C-1", [at(1, 1)])]).map((r) => [r.count, r.sched]), [[2, null]]);
  const sig = C.tableSig(set, 1, "all");
  const sigOf = (f) => C.tableSig(set.map(f), 1, "all") === sig;
  check("T26 dấu vết bảng đổi khi bất cứ thứ gì bảng vẽ ra đổi: số, cách viết mã, số trang ở chân bảng",
    [sigOf((t) => ({ ...t })), sigOf((t, i) => (i ? t : { ...t, pts: [] })), sigOf((t) => ({ ...t, name: t.name.replace("-", "") })), sigOf((t) => ({ ...t, page: t.page + 1 }))], [true, false, false, false]);

  // Lưu lại sau khi đổi tên mẫu, sửa mã đọc nhầm hay vừa ghép được kích thước: chuyển điểm, không cộng thêm.
  const total = (plan, tags) => { const by = new Map(plan.changes.filter((c) => c.target).map((c) => [c.target.id, c.tag])); return C.tagTotal(tags.map((t) => by.get(t.id) || t)) + C.tagTotal(plan.changes.filter((c) => !c.target).map((c) => c.tag)); };
  const h1 = [tag("1", 1, "Hình 1", shapes, { floor: "Tầng 3", sched: 3 })];
  const mv = C.planSave([{ page: 1, name: "C1", size: "", pts: shapes }], h1, "add");
  check("T28 đổi tên mẫu rồi lưu lại: 3 vẫn là 3, thuộc tính đi theo", [total(mv, h1), { n: mv.moved.n, names: mv.moved.names }, mv.added, mv.changes.map((c) => [c.tag.name, c.tag.pts.length, c.tag.floor, c.tag.sched])], [3, { n: 3, names: ["Hình 1"] }, 0, [["Hình 1", 0, "Tầng 3", 3], ["C1", 3, "Tầng 3", 3]]]);
  const sz = C.planSave([{ page: 1, name: "C-1", size: "22x40", pts: labels }], [tag("1", 1, "C-1", labels)], "add");
  check("T29 lần sau ghép được kích thước: 2 nhãn vẫn là 2", [total(sz, [tag("1", 1, "C-1", labels)]), sz.moved.n], [2, 2]);
  const fix = C.planSave([{ page: 1, name: "C-7", size: "", pts: [labels[1]] }, { page: 1, name: "C-1", size: "", pts: [labels[0]] }], [tag("1", 1, "C-1", labels, { floor: "T1" })], "add");
  check("T30 sửa một nhãn đọc nhầm: chỉ nhãn đó chuyển, không mang thuộc tính của tag cũ", fix.changes.map((c) => [c.tag.name, c.tag.pts.length, c.tag.floor || ""]), [["C-1", 1, "T1"], ["C-7", 1, ""]]);
  check("T31 trang khác cùng tọa độ thì không chuyển", C.planSave([{ page: 2, name: "C1", size: "", pts: shapes }], h1, "add").moved.n, 0);

  // Hai hình mẫu cùng đặt một tên; và hai tag cùng mã có sẵn trên một trang (trang ghép từ file khác).
  const two = [{ page: 1, name: "C1", size: "", pts: [at(1, 1, "shape"), at(50, 1, "shape")] }, { page: 1, name: "C-1", size: "", pts: [at(90, 1, "shape")] }];
  const had = [tag("1", 1, "C1", [at(300, 1, "manual")])];
  check("T32 hai dòng cùng tên cộng vào một tag, không dòng nào đè dòng nào", [total(C.planSave(two, had, "add"), had), C.planSave(two, had, "add").changes.length, total(C.planSave(two, [], "add"), [])], [4, 1, 3]);
  const pair = [tag("1", 1, "C1", two[0].pts), tag("2", 1, "C1", two[1].pts)];
  check("T33 điểm đã có ở tag sinh đôi: không thêm, không báo cũ nhầm", [C.planSave(two, pair, "add").changes.length, total(C.planSave(two, pair, "replace"), pair)], [0, 3]);

  check("T34 điểm đặt tay trên cột, nhãn đứng cạnh: báo cộng hai lần, cả hai chiều", [
    C.doubled([{ page: 1, name: "C-1", pts: [labels[0]] }], [tag("1", 1, "C-1", [{ bbox: [0, 52, 10, 62], src: "manual" }])]).n,
    C.doubled([{ page: 1, name: "C-1", pts: [{ bbox: [0, 52, 10, 62], src: "manual" }] }], [tag("1", 1, "C-1", [labels[0]])]).n,
  ], [1, 1]);
  const g = C.planPatch([tag("1", 1, "C-1", [at(1, 1)], { sched: 10, note: "a", floor: "T1" }), tag("2", 1, "C-2", [at(50, 1)], { sched: 5, note: "b", floor: "T2" })], ["2"], { name: "C-1" });
  check("T35 gộp: ghi chú nối lại, giá trị phải bỏ thì được nêu ra", [g.changed[0].note, g.lost], ["a; b", ["T2", "5"]]);
  check("T27 cùng mã cùng màu, mã mới lấy màu chưa dùng", [C.pickColor("C1", set), C.pickColor("D-9", set) !== "#2563eb"], ["#2563eb", true]);
}

// ---- G. những chỗ nối trong app (ghim trên mã nguồn đang ship) ----------------------------
{
  const R = (f) => fs.readFileSync(path.join(__dirname, "..", "renderer", f), "utf8").replace(/\r\n/g, "\n");
  const panel = R("takeoff-panel.js");
  const tagsJs = R("takeoff-tags.js");
  const slabJs = R("takeoff-slab.js");
  const app = R("app.js");
  check("G1 bóc khối lượng miễn phí: không file nào của nó gọi cổng bản quyền", ["takeoff-panel.js", "takeoff-tags.js", "takeoff-core.js", "takeoff-store.js", "takeoff-volume.js", "takeoff-area.js", "takeoff-line.js", "takeoff-wall.js", "takeoff-slab.js"].filter((f) => /gateProFeature|licBlocked/.test(R(f))), []);
  check("G2 panel không tự cộng: không đếm .length của items ra màn hình", /tk\.items\.length\s*[,}]/.test(panel), false);
  check("G3 panel không sửa tài liệu", /state\.bytes\s*=[^=]|commitBytes|pushUndo/.test(panel), false);
  check("G4 PDF đi bằng Blob, không qua base64 (BI-24/BI-49)", /new Blob\(\[bytes\]/.test(panel) && !/b64|pdfJsonBody/.test(panel), true);
  check("G5 bytes đổi là bỏ kết quả, gọi từ CẢ renderAll lẫn rerenderChanged", (app.match(/window\.Takeoff\.invalidate\(\)/g) || []).length, 2);
  check("G6 lớp ô sáng đi theo zoom (BI-36)", app.includes('".tk-layer"') && panel.includes("layer.dataset.pscale"), true);
  check("G7 vào chế độ chỉnh sửa thì bảng đóng lại", /\(!has \|\| editing\) && window\.Takeoff && window\.Takeoff\.active\) window\.Takeoff\.close\(\)/.test(app), true);

  check("G12 mọi lần ghi tag đi qua một chỗ, qua canRun(), bằng commitBytes (BI-3)",
    [(tagsJs.match(/commitBytes\(/g) || []).length, /function mutate\(work, base = tg\.bytes\) \{\s*if \(tg\.busy \|\| !ctx\.canRun\(\)\) return Promise\.resolve\(false\);/.test(tagsJs), /state\.bytes\s*=[^=]/.test(tagsJs)], [1, true, false]);
  // Ghi bằng tag đọc từ bản trước Ctrl+Z là làm mất điểm mà vẫn báo thành công. Thao tác nào hỏi người dùng thì phải chốt bản gốc TRƯỚC khi hỏi.
  check("G12b không ghi khi tài liệu đã khác bản đang hiện (BI-153)", /if \(!base \|\| base !== state\.bytes \|\| base !== tg\.bytes\) return Promise\.resolve\(refuse\(/.test(tagsJs), true);
  const fns = tagsJs.split(/\n    (?=async function |function )/).filter((f) => /uiConfirm\(|okMove\(|okDouble\(/.test(f) && /mutate\(|applyChanges\(/.test(f));
  check("G12c thao tác có hộp hỏi đều chốt bản gốc", fns.map((f) => [/function (\w+)/.exec(f)[1], /const base = tg\.bytes;/.test(f) && /, base\)/.test(f)]), ["save", "applyForm", "secFromLabels", "removeSelected", "commitDraft", "saveCal", "removeScale", "saveSettings", "saveDoors"].map((n) => [n, true]));
  check("G13 Lưu, Lưu thành và chèn trang phải ghi điểm đang đánh dấu trước, hỏng thì dừng", (app.match(/if \(window\.Takeoff && !\(await window\.Takeoff\.finish\(\)\)\) return;/g) || []).length, 3);
  check("G10 sang mục khác thì ô gõ mã phải đổi theo, kể cả đang có con trỏ", /tk\.shown !== it\.id\) inp\.value/.test(panel), true);
  check("G11 không dùng PageRange.parseSpec (nó bỏ qua mẩu sai và kéo số vượt về trang cuối)", /PageRange\.parseSpec\(/.test(panel), false);

  // Mỗi câu tr("…") phải có bản tiếng Anh; quên thì người dùng EN thấy tiếng Việt mà không test nào báo.
  const dict = R("i18n.js");
  const said = new Set([...(panel + tagsJs + slabJs + R("takeoff-core.js")).matchAll(/\b(?:tr|t|refuse)\(\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1])
    .concat([...(slabJs + tagsJs).matchAll(/^      \w+: "(.+)",$/gm), ...slabJs.matchAll(/ : tr\("([^"]+)"/g), ...slabJs.matchAll(/ \? "([A-ZĐ][^"]{8,})"/g), ...slabJs.matchAll(/ : "([A-ZĐ][^"]{8,})"/g)].map((m) => m[1])));
  check("G12d vẽ sàn cũng chỉ ghi qua mutate(), và hình chưa khép thì không cho Lưu file (BI-154)", [/commitBytes|pushUndo|state\.bytes\s*=[^=]/.test(slabJs), /if \(a\.ring\.length\) return refuse\(/.test(slabJs), /if \(tg\.area\) return slab\.commit\(\);/.test(tagsJs)], [false, true, true]);
  check("G8 mọi câu của bảng đều có trong từ điển", [...said].filter((s) => !dict.includes(JSON.stringify(s).replace(/\\\\/g, "\\") + ":") && s !== "OCR"), []);
  const html = R("index.html");
  const block = html.slice(html.indexOf('id="tk-panel"'), html.indexOf("<!-- Tìm & Thay thế."));
  const stat = [...block.matchAll(/(?:title|placeholder|aria-label)="([^"]+)"/g)].map((m) => m[1])
    .concat([...block.matchAll(/>([^<>\n]+)</g)].map((m) => m[1].trim())).filter((s) => /[^\d%\s✕]/.test(s));
  check("G9 chữ tĩnh của bảng cũng vậy", [...new Set(stat)].filter((s) => !dict.includes('"' + s + '":')), []);
}

console.log(`takeoff-core: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
