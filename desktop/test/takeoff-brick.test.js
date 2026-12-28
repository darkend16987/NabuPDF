"use strict";

// Lưới cho TƯỜNG XÂY vẽ tay (BI-157): nhánh "brick" ở takeoff-wall.js, takeoff-volume.js, takeoff-core.js, takeoff-store.js.
//
// Đáp án TÍNH TAY, ghi phép tính cạnh số. Trang giả có tỷ lệ 20 mm trên một point. Điều quan trọng nhất: khối xây không bao giờ lọt vào tổng bê tông.
//
// Chạy: node desktop/test/takeoff-brick.test.js   (hoặc: npm run test:takeoff)

const { PDFDocument, PDFHexString, degrees } = require("pdf-lib");
const W = require("../renderer/takeoff-wall.js");
const V = require("../renderer/takeoff-volume.js");
const C = require("../renderer/takeoff-core.js");
const S = require("../renderer/takeoff-store.js");

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const j = (x) => JSON.stringify(x, (_, v) => (typeof v === "bigint" ? String(v) + "n" : v === undefined ? "∅" : v));
  if (j(actual) === j(expected)) pass++;
  else {
    fail++;
    console.error(`FAIL ${name}\n  expected ${j(expected)}\n  actual   ${j(actual)}`);
  }
}
const same = (s, p) => s.replace(/\{(\w+)\}/g, (_, k) => (p ? p[k] : ""));
const K = 20;
const P = (s, side = 1, closed = false) => W.wall(s.split(" ").map((q) => q.split(",").map((v) => v / K)), closed, side);
const base = { page: 1, size: "", floor: "Tầng 1", zone: "", mat: "", note: "", sched: null, calc: "len", sec: "", unit: "", z0: "", z1: "", s: "", doors: "", color: "#e11d48", k: K };
const brick = (pts, o) => ({ ...base, kind: "brick", name: "T220", cat: "Tường xây", h: "3000", th: "220", conc: "", pts, ...o });
const wall = (pts, o) => ({ ...base, kind: "wall", name: "V1", cat: "Vách", h: "3000", th: "200", pts, ...o });
const col = (o) => ({ ...base, kind: "", name: "C1", cat: "Cột", calc: "sec", sec: "400x400", h: "3000", pts: [{ bbox: [0, 0, 20, 20], src: "shape", a: 400 }], ...o });
const L2 = { z0: "0.000", z1: "3.600" };
const q = (t) => { const r = V.quantity({ cross: "", ...t }); return r.state === "ok" ? [V.litres(r.mm3), r.gross, r.holes, r.conc, r.face] : r.why; };
const seen = (tags, levels) => W.check(tags, levels).map((t) => [t.cross || "", (t.hints || []).map((h) => h.what + ":" + h.name).join()].join("|"));

// ---- A. khối lượng ---------------------------------------------------------------------------------------------------
// Dưới dầm 450: 5,04 × (3,6 − 0,45) = 15,876 m² × 0,22 = 3,49272.
check("A1 tường dưới dầm", q(brick([P("0,0 5040,0")], { ...L2, h: "", s: "450" })), [3493, 15876000, 0, 0, 15876000]);
// Cùng tầng, dưới sàn 120: 3,31 × 3,48 = 11,5188 × 0,22 = 2,534136.
check("A2 tường dưới sàn", q(brick([P("0,0 3310,0")], { ...L2, h: "", s: "120" })), [2534, 11518800, 0, 0, 11518800]);
// Trừ 0,9 × 2,7 + 1,8 × 0,6 = 3,51 ⇒ 12,366 × 0,22 = 2,72052.
check("A3 trừ cửa đi và cửa sổ", q(brick([P("0,0 5040,0")], { ...L2, h: "", s: "450", doors: "D2 900x2700 x1; S2 1800x600 x1" })), [2721, 15876000, 3510000, 0, 12366000]);
// Lanh tô 1,3 × 0,1 × 2 + bổ trụ 0,2 × 3,15 + giằng 5,04 × 0,07 = 0,26 + 0,63 + 0,3528 = 1,2428 ⇒ 11,1232 × 0,22 = 2,447104.
const full = { ...L2, h: "", s: "450", doors: "D2 900x2700 x1; S2 1800x600 x1", conc: "LT 1300x100 x2; BT 200x3150 x1; GT 5040x70 x1" };
check("A4 trừ lanh tô, bổ trụ, giằng", q(brick([P("0,0 5040,0")], full)), [2447, 15876000, 3510000, 1242800, 11123200]);
check("A5 góc tường đo theo tim, bấm mép ngoài hay mép trong đều vậy", [q(brick([P("0,0 5000,0 5000,3000")]))[1], q(brick([P("0,220 4780,220 4780,3000", -1)]))[1]], [(4890 + 2890) * 3000, (4890 + 2890) * 3000]);
check("A6 gõ thẳng chiều cao: ô phía trên trống là chiều cao xây, có số thì trừ", [q(brick([P("0,0 1000,0")], { h: "1200" }))[1], q(brick([P("0,0 1000,0")], { h: "3600", s: "450" }))[1]], [1200000, 3150000]);
check("A7 khai hai cao độ mà chưa nói phía trên là gì: chưa tính, không coi là 0", [q(brick([P("0,0 1000,0")], { ...L2, h: "" })), q(brick([P("0,0 1000,0")], { ...L2, h: "", s: "0" }))[1]], ["over", 3600000]);
check("A8 thiếu hay sai thì nói lý do", [{ th: "" }, { h: "" }, { s: "3000" }, { s: "20" }, { calc: "" }, { k: 0, kwhy: "scale" }, { moved: true }, { cross: "xwall" }, { conc: "LT 1300x20 x1" }].map((o) => q(brick([P("0,0 5000,0")], o))), ["th", "h", "under", "bad", "calc", "scale", "moved", "xwall", "bad"]);
check("A9 cửa hay bê tông chắc chắn không vừa", [{ doors: "D1 900x3100 x1" }, { doors: "D1 5100x500 x1" }, { doors: "D1 900x2200 x6" }, { conc: "GT 6000x100 x1" }, { doors: "D1 4000x3000 x1", conc: "BT 1000x3000 x1" }].map((o) => q(brick([P("0,0 5000,0")], o))), Array(5).fill("xbig"));
check("A9b cửa kính, giằng dài đúng bằng khoảng cột mà bấm chuột hụt 10 mm: vẫn nhận; hụt 30 mm thì không", ["0,0 4990,0", "0,0 4970,0"].map((s) => { const r = q(brick([P(s)], { conc: "GT 5000x100 x1" })); return Array.isArray(r) ? r[3] : r; }), [500000, "xbig"]);
check("A10 vách vẫn đòi đúng từng mm như cũ", V.quantity({ ...wall([P("0,0 4990,0")], { doors: "D1 5000x500 x1" }), cross: "" }).why, "dbig");

// ---- B. đè nhau, lấn nhau -------------------------------------------------------------------------------------------------
const x = "0,0 5000,0";
check("B1 tường đè tường: cả hai không ra số", seen([brick([P(x)]), brick([P("1000,100 3000,100")], { name: "T2" })]), ["xwall|", "xwall|"]);
check("B2 một bên chưa khai tầng", seen([brick([P(x)]), brick([P("1000,100 3000,100")], { name: "T2", floor: "" })]), ["xfloor|", "xfloor|"]);
check("B3 gác vào mặt nhau, khác tầng: không sao", [seen([brick([P(x)]), brick([P("2000,220 2000,3000", -1)], { name: "T2" })]), seen([brick([P(x)]), brick([P(x)], { name: "T2", floor: "Tầng 2" })])], [["|", "|"], ["|", "|"]]);
check("B4 tường lấn vào vách bê tông: vách vẫn đúng, tường được nhắc, không bên nào mất số", seen([wall([P(x)]), brick([P("4900,0 8000,0")])]), ["|", "|rc:V1"]);
check("B4b thứ tự tag không đổi kết quả", seen([brick([P("4900,0 8000,0")]), wall([P(x)])]), ["|rc:V1", "|"]);
check("B5 tường lấn cột thì nhắc; dầm nằm trên tường thì không", seen([brick([P(x)]), col(), { ...base, kind: "beam", name: "D1", sec: "220x450", s: "120", pts: [{ bbox: [0, 0, 250, 11], src: "line", seg: [0, 0, 250, 0] }] }])[0], "|column:C1");
const lv = [{ name: "Tầng 1", z: 0 }, { name: "Tầng 2", z: 3600, s: 120, d: 450 }, { name: "Tầng 3", z: 7200 }];
check("B6 tường chạy qua cao độ một tầng ở giữa thì nhắc; đứng giữa hai tầng thì không", [seen([brick([P(x)], { h: "", z0: "0.000", z1: "7.200", s: "450" })], lv), seen([brick([P(x)], { h: "", ...L2, s: "450" })], lv)], [["|floor:Tầng 2"], ["|"]]);
check("B7 tường tầng trên đứng trên tường tầng dưới: không đè nhau", seen([brick([P(x)], { h: "", ...L2, s: "450" }), brick([P(x)], { h: "", z0: "3.600", z1: "7.200", s: "450", floor: "Tầng 2" })], lv), ["|", "|"]);
check("B8 bề dày không vừa", seen([brick([P("0,0 3000,0 3000,150 0,150")])]), ["xbody|"]);

// ---- C. khối xây đứng riêng ------------------------------------------------------------------------------------------------
const bk = brick([P("0,0 5000,0")], { mat: "Gạch đặc" }); // 5 × 3 × 0,22 = 3,3; một mặt 15
const mix = [col(), wall([P("0,9000 5000,9000")]), bk]; // cột 0,16 × 3 = 0,48; vách 5 × 3 × 0,2 = 3
check("C1 tổng bê tông không có khối xây", [C.concrete(mix), C.concrete([bk])], [{ l: 3480, done: 2, left: 0, off: 0 }, null]);
check("C2 tổng khối xây riêng", [C.masonry(mix), C.masonry([col()]), C.masonry([bk, brick([P(x)], { th: "" })])], [{ l: 3300, face: 15000000, done: 1, left: 0, off: 0 }, null, { l: 3300, face: 15000000, done: 1, left: 1, off: 0 }]);
check("C3 bê tông theo tầng bỏ tường ra", [V.byFloor(mix, lv, 3480, (t) => t.name).rows.map((r) => [r.name, r.l]), V.byFloor(mix, [], 3480, (t) => t.name).diff], [[["C1", 480], ["V1", 3000]], 0]);
const tb = C.drawingTable(mix, 1, "all", same, { sep: ",", note: { rule: "under", dev: [] } });
check("C4 bảng trên bản vẽ: hai cột, hai tổng", [tb.header.slice(-3), tb.rows.map((r) => r.slice(-2)), tb.foot.slice(-3), tb.right.map((i) => tb.header[i])], [["Cách tính", "Bê tông (m³)", "Khối xây (m³)"], [["0,480", ""], ["", "3,300"], ["3,000", ""]], ["", "3,480", "3,300"], ["STT", "Số lượng", "Bê tông (m³)", "Khối xây (m³)"]]);
const only = C.drawingTable([bk], 1, "all", same, { sep: ",", note: { rule: "slab", dev: [[1, 0.02]] } });
check("C5 chỉ có tường: không có cột bê tông, ghi chú không nói về cột, vẫn nhắc tỷ lệ lệch", [only.header.slice(-2), only.foot.slice(-1), only.notes.some((s) => /Bê tông cột/.test(s)), only.notes.some((s) => /đoạn kiểm lệch/.test(s)), only.notes.some((s) => /^Tường xây: /.test(s))], [["Cách tính", "Khối xây (m³)"], ["3,300"], false, true, true]);
check("C6 bảng cũ hay mới: đổi vách thành tường cùng số liệu cũng phải khác", C.tableSig([wall([P(x)], { name: "A", cat: "" })], 1, "all", null) === C.tableSig([brick([P(x)], { name: "A", cat: "", th: "200" })], 1, "all", null), false);
check("C7 cách tính bấm máy lại được", C.explain(C.summary([brick([P("0,0 5040,0")], full)])[0], same, ","), "(tổng dài 5,040 m × (3,6 − 0,45) m − cửa 3,510 m² − bê tông trong tường 1,2428 m²) × 0,22 m");

// ---- D. Excel ---------------------------------------------------------------------------------------------------------------
const bad = brick([P("0,5000 1000,5000")], { name: "T9", th: "" });
const book = C.tagExportTables([...mix, brick([P("0,0 5040,0")], { ...full, name: "T1", zone: "Trục D", mat: "gạch đặc", page: 2 }), bad], { t: same, sep: ",", levels: lv, doors: [] });
const sheet = (n) => book.find((s) => s.name === n);
check("D1 trang Tường xây", sheet("Tường xây").rows, [
  ["T220", "Gạch đặc", "", "Tầng 1", 1, 1, "5,000", 5, 0.22, 3, 15, 0, 0, 15, 30, 3.3, 0, ""],
  ["T1", "gạch đặc", "Trục D", "Tầng 1", 2, 1, "5,040", 5.04, 0.22, 3.15, 15.876, 3.51, 1.243, 11.123, 22.246, 2.447, 0.274, ""], // 0,057 + 0,139 + 0,078: cộng các dòng đã làm tròn của trang "Lanh tô, bổ trụ, giằng"
  ["T9", "", "", "Tầng 1", 1, 1, "", ...Array(10).fill(null), "chưa nhập bề dày"],
]);
check("D2 cộng theo loại gạch, bề dày, tầng; khớp với trang trên", sheet("Tường theo loại").rows, [["Gạch đặc", 0.22, "Tầng 1", 10.04, 26.123, 5.747]]);
const kinds = [["T1", "220", "Tầng 2"], ["T2", "110", "Tầng 2"], ["T3", "220", "Tầng 1"], ["T4", "220", "TẦNG 2"], ["T5", "220", "Sân"]].map(([name, th, floor], i) => brick([P(`0,${i * 1000} 1000,${i * 1000}`)], { name, th, floor, mat: "Gạch đặc" }));
check("D2b khác bề dày, khác tầng là khác dòng; xếp theo thứ tự tầng", C.tagExportTables(kinds, { t: same, sep: ",", levels: lv, doors: [] }).find((s) => s.name === "Tường theo loại").rows.map((r) => r.slice(1, 4)), [[0.11, "Tầng 2", 1], [0.22, "Tầng 1", 1], [0.22, "Tầng 2", 2], [0.22, "Sân", 1]]);
check("D3 mỗi trang đủ ô như tiêu đề, cột cộng là cột số", ["Tổng hợp", "Tường xây", "Tường theo loại", "Cửa"].map((n) => [...new Set(sheet(n).rows.map((r) => r.length - sheet(n).header.length))].concat(sheet(n).sum_cols.every((c) => sheet(n).rows.every((r) => r[c] == null || typeof r[c] === "number")))), Array(4).fill([0, true]));
const top = sheet("Tổng hợp");
const at = (h) => top.header.indexOf(h);
check("D4 trang Tổng hợp: bê tông và khối xây ở hai cột, cả hai đều được cộng", [["Bê tông (m³)", "Khối xây (m³)"].map((h) => Math.round(top.rows.reduce((s, r) => s + (r[at(h)] || 0), 0) * 1000)), top.sum_cols.map((c) => top.header[c])], [[3480, 5747], ["Số lượng", "Bê tông (m³)", "Khối xây (m³)"]]);
check("D5 trang Cửa: khối xây trừ ở cột riêng", [sheet("Cửa").header.slice(-2), sheet("Cửa").rows.map((r) => [r[0], r[3], ...r.slice(7)])], [["Bê tông trừ (m³)", "Khối xây trừ (m³)"], [["D2", "T1", 1, 2.43, null, 0.535], ["S2", "T1", 1, 1.08, null, 0.238]]]);
const old = C.tagExportTables([col(), wall([P("0,9000 5000,9000")], { doors: "D1 900x2200 x1" })], { t: same, sep: ",", levels: [], doors: [] });
check("D6 file không có tường xây thì mọi trang như cũ", [old.map((s) => s.name), old[0].header.slice(-2), old[0].sum_cols, old.find((s) => s.name === "Cửa").header.slice(-1), old.find((s) => s.name === "Cửa").rows[0].length], [["Tổng hợp", "Chi tiết", "Vách", "Cửa", "Bê tông theo tầng", "Ghi chú"], ["Bê tông (m³)", "Chưa tính vì"], [8, 16], ["Bê tông trừ (m³)"], 10]);

// ---- G. bê tông lanh tô, bổ trụ, giằng: tách riêng hay cộng vào tổng (BI-163) --------------------------------------------------
// T1: LT 1,3×0,1×0,22×2 = 0,0572 → 0,057; BT 0,2×3,15×0,22 = 0,1386 → 0,139; GT 5,04×0,07×0,22 = 0,0776 → 0,078. Cộng 0,274.
const t1 = (o) => brick([P("0,0 5040,0")], { ...full, name: "T1", ...o });
const sumUp = (tags) => tags.map((t) => (t.kind === "brick" ? { ...t, rc: "sum" } : t));
const with1 = [...mix, t1()];
check("G1 tách riêng: tổng bê tông y như cũ, có đầu mục riêng", [C.concrete(with1), C.embedded(with1)], [{ l: 3480, done: 2, left: 0, off: 0 }, { l: 274, n: 4, left: 0, sum: false }]);
check("G2 cộng vào tổng: 3,480 + 0,274; khối xây không đổi", [C.concrete(sumUp(with1)), C.masonry(sumUp(with1)).l, C.masonry(with1).l], [{ l: 3754, done: 2, left: 0, off: 0, rc: 274 }, 5747, 5747]);
check("G3 file chỉ có tường: tách riêng thì không có tổng bê tông, cộng thì tổng là chính nó", [C.concrete([t1()]), C.concrete(sumUp([t1()]))], [null, { l: 274, done: 0, left: 0, off: 0, rc: 274 }]);
check("G4 tường chưa tính được: không có số, và nói thiếu mấy diện; người dùng bảo không tính thì thôi; không ghi gì thì không có đầu mục", [C.embedded([t1({ th: "" })]), C.concrete(sumUp([col(), t1({ th: "" })])), C.embedded([t1({ calc: "none" })]), C.embedded([bk])], [{ l: 0, n: 0, left: 1, sum: false }, { l: 480, done: 1, left: 0, off: 0 }, null, null]);
const book2 = (tags) => { const b = C.tagExportTables(tags, { t: same, sep: ",", levels: lv, doors: [] }); return (n) => b.find((s) => s.name === n); };
const [apart, joined] = [book2(with1), book2(sumUp(with1))];
check("G5 trang riêng, mỗi mã một dòng, giống nhau ở cả hai cách", [apart("Lanh tô, bổ trụ, giằng").rows, joined("Lanh tô, bổ trụ, giằng").rows.length], [[["BT", 200, 3150, 220, "T1", "", "Tầng 1", 1, 1, 0.139], ["GT", 5040, 70, 220, "T1", "", "Tầng 1", 1, 1, 0.078], ["LT", 1300, 100, 220, "T1", "", "Tầng 1", 1, 2, 0.057]], 3]);
const colSum = (s, h) => Math.round(s.rows.reduce((k, r) => k + (r[s.header.indexOf(h)] || 0), 0) * 1000);
check("G6 cột Bê tông ở trang Tổng hợp cộng ra đúng tổng, cả hai cách", [colSum(apart("Tổng hợp"), "Bê tông (m³)"), colSum(joined("Tổng hợp"), "Bê tông (m³)"), colSum(joined("Tổng hợp"), "Khối xây (m³)")], [3480, 3754, 5747]);
check("G7 theo tầng: cộng thì lanh tô nằm ở tầng của chân tường, không rơi vào dòng chênh làm tròn", [apart("Bê tông theo tầng").rows.map((r) => [r[0], r[1], r[4]]), joined("Bê tông theo tầng").rows], [[["Tầng 1", "C1", 0.48], ["Tầng 1", "V1", 3]], [["Tầng 1", "BT", "200x3150x220", 1, 0.139], ["Tầng 1", "C1", "400x400", 1, 0.48], ["Tầng 1", "GT", "5040x70x220", 1, 0.078], ["Tầng 1", "LT", "1300x100x220", 2, 0.057], ["Tầng 1", "V1", "200", 1, 3]]]);
const up = (o, lvls) => { const f = V.byFloor(sumUp([t1({ conc: "GT 5040x70 x1", ...o })]), lvls || lv, 78, (t) => t.name); return [f.rows.map((r) => [r.floor, r.below, r.l]), f.diff]; };
check("G8 tầng lấy theo cao độ chân tường; dưới tầng thấp nhất; không cao độ thì theo ô Tầng", [up({ z0: "3.600", z1: "7.200" }), up({ z0: "-1.000", z1: "3.600" }), up({ z0: "", z1: "", h: "3600", floor: "TẦNG 2" }), up({ floor: "" }, [])], [[[["Tầng 2", false, 78]], 0], [[["Tầng 1", true, 78]], 0], [[["Tầng 2", false, 78]], 0], [[["", false, 78]], 0]]);
const tb2 = (tags) => C.drawingTable(tags, 1, "all", (s, p) => same(s, p), { sep: ",", note: { rule: "under", dev: [] } });
const [ta, ts] = [tb2(with1), tb2(sumUp(with1))];
const conc3 = (b) => b.rows.map((r) => r[b.header.indexOf("Bê tông (m³)")]);
check("G9 bảng trên bản vẽ: cột bê tông cộng ra chân bảng ở cả hai cách, và có dòng nói lanh tô ở đâu", [conc3(ta), ta.foot.slice(-2), conc3(ts), ts.foot.slice(-2), [ta, ts].map((b) => b.notes.filter((s) => /lanh tô, bổ trụ, giằng (trong|của)/.test(s)))], [["0,480", "", "", "3,000"], ["3,480", "5,747"], ["0,480", "0,274", "", "3,000"], ["3,754", "5,747"], [["Bê tông lanh tô, bổ trụ, giằng trong tường xây: 0,274 m³, tách riêng, không nằm trong tổng bê tông."], ["Tổng bê tông gồm 0,274 m³ lanh tô, bổ trụ, giằng trong tường xây."]]]);
check("G10 đổi cách thì bảng đã đặt bị coi là cũ; file không có lanh tô thì không", [ta.sig === ts.sig, tb2(mix).sig === tb2(sumUp(mix)).sig], [false, true]);
check("G11 bảng chỉ có tường: tách riêng không mọc cột bê tông; cộng thì có và ra số", [tb2([t1()]).header.slice(-2), tb2(sumUp([t1()])).header.slice(-2), tb2(sumUp([t1()])).foot.slice(-2)], [["Cách tính", "Khối xây (m³)"], ["Bê tông (m³)", "Khối xây (m³)"], ["0,274", "2,447"]]);

// ---- H. trát (BI-164), đáp án lấy theo cách tính của bảng bóc tay --------------------------------------------------------------------
const pq = (o, pts = "0,0 5040,0") => { const p = V.plaster({ ...brick([P(pts)], o), cross: "" }); return p && (p.state === "ok" ? [p.inn, p.out, p.jamb, p.sill] : p.why || p.state); };
const D1 = { ...L2, h: "", s: "450", doors: "D2 900x2700 x1; S2 1800x600 x1" };
// 5,04 × 3,15 − 0,9 × 2,7 − 1,8 × 0,6 = 12,366 mỗi mặt. Má: 2 × 2,7 + 0,9 = 6,3 và 2 × 0,6 + 1,8 = 3,0; cạnh dưới 0,9 + 1,8.
check("H1 tường bao: một mặt trong, một mặt ngoài", pq({ ...D1, tf: "mix" }), [12366000, 12366000, 9300, 2700]);
check("H2 lanh tô, bổ trụ, giằng không trừ khỏi trát; khối xây vẫn trừ", [pq({ ...full, tf: "in" }), q(brick([P("0,0 5040,0")], { ...full, tf: "in" }))[0]], [[12366000, 0, 9300, 2700], 2447]);
// Tường trong nhà cao 3,15, trát tới 2,9: 2 × (3,15 × 2,9 − 0,9 × 2,4) = 13,95.
const inner = { h: "3150", th: "110", doors: "D5 900x2400 x1" };
check("H3 tường trong hai mặt, trát tới trên trần", pq({ ...inner, tf: "in2", tp: "2900" }, "0,0 3150,0"), [13950000, 0, 5700, 900]);
check("H4 chiều cao trát trong không đụng tới mặt ngoài; bỏ trống là hết tường", [pq({ ...inner, tf: "mix", tp: "2900" }, "0,0 3150,0"), pq({ ...inner, tf: "out2" , tp: "2900" }, "0,0 3150,0"), pq({ ...inner, tf: "in" }, "0,0 3150,0")], [[6975000, 7762500, 5700, 900], [0, 15525000, 5700, 900], [7762500, 0, 5700, 900]]);
check("H5 chưa khai khác với không trát; số sai thì nói lý do", [pq({ ...D1 }), pq({ ...D1, tf: "0" }), pq({ ...D1, tf: "in", tp: "3151" }), pq({ ...D1, tf: "in", tp: "2600" }), pq({ ...D1, tf: "in", th: "" }), pq({ ...D1, tf: "in", calc: "none" }), pq({ ...D1, tf: "out", tp: "9999" }), pq({ ...D1, tf: "in", s: "" })], [null, "off", [12366000, 0, 9300, 2700], "tdoor", "th", "tnone", [0, 12366000, 9300, 2700], "over"]);
check("H6 mã mặt trát lạ, kể cả tên có sẵn của object: không đoán", ["x", "toString", "constructor"].map((tf) => [V.PARSE.tf(tf), q(brick([P(x)], { tf }))]), Array(3).fill([undefined, "bad"]));
check("H7 cột, vách không có trát", [V.plaster({ ...wall([P(x)]), tf: "in" }), V.plaster(col({ tf: "in" }))], [null, null]);
const T = (name, o, y = 0) => brick([P(`0,${y} 5040,${y}`)], { ...D1, name, ...o });
const some = [T("A", { tf: "mix" }), brick([P("0,3000 3150,3000")], { ...inner, name: "B", tf: "in2", tp: "2900" }), T("C", { tf: "0" }, 6000), T("D", {}, 9000), T("E", { tf: "in", tp: "9000" }, 12000)];
check("H8 tổng: 12,366 + 13,950 trong; 12,366 ngoài; má 9,3 + 5,7; E khai cao trát 9 m nên lấy 3,15, thêm 12,366 và má 6,3 + 3,0; một diện chưa khai", [C.plastered(some), C.plastered([T("D", {})]), C.plastered([col()])], [{ inn: 38682, out: 12366, jamb: 24300, sill: 6300, done: 3, left: 0, blank: 1 }, null, null]);
const bp = C.tagExportTables(some, { t: same, sep: ",", levels: lv, doors: [] });
const tr1 = bp.find((s) => s.name === "Trát");
check("H9 trang Trát: mỗi diện một dòng, thiếu thì có lý do", tr1.rows, [
  ["A", "", "Tầng 1", 1, 5.04, 3.51, 1, 3.15, 12.366, 1, 3.15, 12.366, 0.22, 9.3, 2.046, 2.7, 0.594, ""],
  ["B", "", "Tầng 1", 1, 3.15, 2.16, 2, 2.9, 13.95, 0, null, 0, 0.11, 5.7, 0.627, 0.9, 0.099, ""],
  ["C", "", "Tầng 1", 1, ...Array(13).fill(null), "không trát"],
  ["D", "", "Tầng 1", 1, ...Array(13).fill(null), "chưa khai mặt trát"],
  ["E", "", "Tầng 1", 1, 5.04, 3.51, 1, 3.15, 12.366, 0, null, 0, 0.22, 9.3, 2.046, 2.7, 0.594, "cao trát trong khai 9 m, cao hơn tường nên lấy 3,15 m"],
]);
check("H10 theo đầu mục: trong, ngoài, má cửa tách theo bề rộng, cạnh dưới để riêng", bp.find((s) => s.name === "Trát theo đầu mục").rows, [
  ["Trát tường trong", null, "Tầng 1", null, 38.682], ["Trát tường ngoài", null, "Tầng 1", null, 12.366],
  ["Trát má cửa, hai bên và cạnh trên", 0.11, "Tầng 1", 5.7, 0.627], ["Trát má cửa, hai bên và cạnh trên", 0.22, "Tầng 1", 18.6, 4.092],
  ["Cạnh dưới ô cửa, chỉ tính khi có trát (cửa sổ)", 0.11, "Tầng 1", 0.9, 0.099], ["Cạnh dưới ô cửa, chỉ tính khi có trát (cửa sổ)", 0.22, "Tầng 1", 5.4, 1.188],
]);
const fl = C.tagExportTables([T("A", { tf: "in", floor: "Tầng 2" }), T("B", { tf: "in", floor: "Tầng 1" }, 3000), T("C", { tf: "in", floor: "TẦNG 2" }, 6000)], { t: same, sep: ",", levels: lv, doors: [] }).find((s) => s.name === "Trát theo đầu mục").rows;
check("H10b tầng xếp theo cao độ, chữ hoa chữ thường là một", fl.filter((r) => r[0] === "Trát tường trong").map((r) => [r[2], r[4]]), [["Tầng 1", 12.366], ["Tầng 2", 24.732]]);
check("H11 trang Trát: đủ ô, cột cộng là cột số", [[...new Set(tr1.rows.map((r) => r.length - tr1.header.length))], tr1.sum_cols.map((c) => tr1.header[c])], [[0], ["Trát trong (m²)", "Trát ngoài (m²)", "Má cửa, hai bên và cạnh trên (m)", "Má cửa, hai bên và cạnh trên (m²)", "Cạnh dưới ô cửa (m)", "Cạnh dưới ô cửa (m²)"]]);
const noTf = (tags) => tags.map(({ tf, tp, ...t }) => t);
const book3 = (tags) => C.tagExportTables(tags, { t: same, sep: ",", levels: lv, doors: [] });
check("H12 chưa diện nào khai: không mọc trang, dòng ghi chú nào; khai rồi thì mọi trang khác vẫn y như cũ", [book3(noTf(some)).some((s) => /Trát/.test(s.name)), JSON.stringify(book3(some).filter((s) => !/^Trát/.test(s.name))) === JSON.stringify(book3(noTf(some)))], [false, true]);
// Hai diện cùng thuộc tính nhập một dòng khối xây rồi mới làm tròn; khai trát khác nhau không được tách chúng ra: 2 × 0,0025 = 0,005, không phải 0,006.
const tiny = ["in", "out"].map((tf, i) => brick([P(`0,${i * 1000} 50,${i * 1000}`)], { name: "T1", h: "500", th: "100", tf }));
check("H13 khai trát không làm đổi m³ khối xây", [C.masonry(tiny).l, C.masonry(noTf(tiny)).l, C.summary(tiny).length], [5, 5, 1]);
const sg = (tags) => { const b = C.drawingTable(tags, 1, "all", same, { sep: ",", note: { rule: "under", dev: [] } }); return [b.sig, b.notes.filter((s) => /[Tt]rát/.test(s))]; };
check("H14 bảng trên bản vẽ có dòng trát, và đổi khai trát thì bảng thành cũ", [sg(some)[1], sg(some)[0] === sg(noTf(some))[0], sg(noTf(some))[1]], [["Trát tường trong 38,682 m², tường ngoài 12,366 m²: đã trừ cửa, không trừ lanh tô, bổ trụ, giằng. Má cửa hai bên và cạnh trên dài 24,300 m.", "Chưa có trát của 1 diện tường."], false, []]);
check("H15 chọn lẫn nhiều loại rồi khai trát: chỉ tường nhận", C.planPatch([brick([], { id: "a" }), wall([], { id: "b" }), col({ id: "c" })], ["a", "b", "c"], { tf: "in", tp: "2900" }).changed.map((t) => [t.tf || "", t.tp || ""]), [["in", "2900"], ["", ""], ["", ""]]);
const fuse = (a, b) => { const p = C.planPatch([{ ...T("A", a), id: "a" }, { ...T("B", b, 3000), id: "b" }], ["b"], { name: "A" }); return [p.changed[0].tf || "", p.changed[0].tp || "", p.bare.length, p.lost]; };
check("H16 gộp hai diện: khai trát khác nhau, kể cả một bên để trống, thì thành chưa khai và nói ra; giống nhau thì giữ", [fuse({ tf: "in" }, { tf: "out" }), fuse({}, { tf: "in2" }), fuse({ tf: "in2" }, {}), fuse({ tf: "in" }, { tf: "in", tp: "2900" }), fuse({ tf: "in", tp: "2900" }, { tf: "in" }), fuse({ tf: "in", tp: "2900" }, { tf: "in", tp: "2900" }), fuse({ tf: "out", tp: "2900" }, { tf: "out" }), fuse({}, {})],
  [...Array(5).fill(["", "", 1, []]), ["in", "2900", 0, []], ["out", "2900", 0, []], ["", "", 0, []]]);

// Tường dưới dầm 450 cao 2,85, trần 2,8 trát tới 2,9 như bảng bóc tay: lấy 2,85 ⇒ 2 × (5,04 × 2,85 − 0,9 × 2,4) = 24,408.
const low = (tp, o) => { const p = V.plaster({ ...brick([P("0,0 5040,0")], { h: "3300", s: "450", th: "110", doors: "D5 900x2400 x1", tf: "in2", tp, ...o }), cross: "" }); return [p.state, p.inn, p.out, p.hIn, p.over, C.overText(p, same, ",")]; };
check("H17 cao trát khai cao hơn tường thì lấy chiều cao tường và nói ra; vừa bằng hay thấp hơn thì không nói", ["2900", "2850", "2800", ""].map((v) => low(v)), [
  ["ok", 24408000, 0, 2850, 2900, "cao trát trong khai 2,9 m, cao hơn tường nên lấy 2,85 m"], ["ok", 24408000, 0, 2850, 0, ""], ["ok", 23904000, 0, 2800, 0, ""], ["ok", 24408000, 0, 2850, 0, ""],
]);
check("H18 chỉ có mặt ngoài thì cao trát trong không có nghĩa, không ghi chú", low("2900", { tf: "out" }), ["ok", 0, 12204000, 2850, 0, ""]);

// ---- E. sửa, gộp --------------------------------------------------------------------------------------------------------------
const id = (tags) => tags.map((t, i) => ({ ...t, id: "t" + i }));
const two = (a, b) => id([brick([P("0,0 5000,0")], a), brick([P(b.at || "0,3000 5000,3000")], b.o)]);
const merge = (tags, patch) => { const r = C.planPatch(tags, ["t1"], patch); return [r.changed.map((t) => [t.pts.length, t.doors, t.conc]), r.removed.length, r.lost]; };
check("E1 gộp hai diện: cửa cộng, bê tông trong tường cộng (kể cả giằng cao 70)", merge(two({ zone: "A", doors: "D1 900x2200 x1", conc: "GT 5000x70 x1" }, { o: { zone: "B", doors: "D1 900x2200 x2", conc: "GT 5000x70 x1; BT 200x3000 x1" } }), { zone: "A" }), [[[2, "D1 900x2200 x3", "GT 5000x70 x2; BT 200x3000 x1"]], 1, ["B"].slice(1)]);
check("E2 gộp hai tag trùng hình: không cộng, cái khác thì nói ra", merge(two({ zone: "A", conc: "GT 5000x70 x1" }, { at: "0,0 5000,0", o: { zone: "B", conc: "GT 5000x100 x1" } }), { zone: "A" }), [[[1, "", "GT 5000x70 x1"]], 1, ["GT 5000x100 x1"]]);
check("E3 khác loại gạch, khác dầm phía trên, khác bề dày là khác tag", [{ mat: "Gạch lỗ" }, { s: "120" }, { th: "110" }, { zone: "B" }, {}].map((o) => C.sameTag(brick([], { s: "450" }), brick([], { s: "450", ...o }))), [false, false, false, false, true]);
const mixed = id([brick([P(x)]), { ...base, kind: "beam", name: "D1", sec: "220x450", s: "120", pts: [] }, wall([P(x)]), col(), { ...base, kind: "slab", name: "S1", calc: "shape", h: "120", pts: [] }]);
const put = (patch, ids = ["t0", "t1", "t2", "t3", "t4"]) => C.planPatch(mixed, ids, patch).changed.map((t) => [t.s, t.conc || "", t.sec, t.doors]);
check("E4 mỗi loại chỉ nhận ô của mình; s chọn lẫn dầm với tường thì không ghi", put({ s: "450", conc: "LT 1300x100 x1", doors: "D1 900x2200 x1" }), [["", "LT 1300x100 x1", "", "D1 900x2200 x1"], ["120", "", "220x450", ""], ["", "", "", "D1 900x2200 x1"], ["", "", "400x400", ""], ["", "", "", ""]]);
check("E5 s ghi được khi chỉ chọn tường, hay chỉ chọn dầm", [put({ s: "450" }, ["t0"])[0][0], put({ s: "150" }, ["t1"])[0][0]], ["450", "150"]);
check("E6 bê tông trong tường: từ 50 mm, giằng 70 được; cửa vẫn từ 100", [V.PARSE.conc("gt 5000×70"), V.PARSE.conc("GT 5000x40"), V.PARSE.doors("D1 900x70"), V.PARSE.conc("")], ["GT 5000x70 x1", undefined, undefined, ""]);
check("E7 danh mục cửa gồm cả tường, không gồm lanh tô", W.catalogue([brick([P(x)], { doors: "D1 900x2200 x2", conc: "LT 1300x100 x1" }), wall([P(x)], { doors: "D1 900x2200 x1" })], []).map((c) => [c.name, c.n]), [["D1", 3]]);

const own = [brick([], { name: "T1", conc: "BT 200x3150 x1" }), brick([], { name: "T2", conc: "LT 1300x100 x1" }), brick([], { name: "T3", conc: "BT 300x3150 x1; LT 1300x100 x4" })];
const conc = (text, ...mine) => { const r = W.parseDoors(text, W.concKnown(mine.map((i) => own[i]), own), W.THIN); return r.bad == null ? W.doorText(r.list) : r.why; };
check("E8 gõ lại mỗi mã: lấy cỡ của chính tường đang sửa; tường khác ghi nhiều cỡ, hay đang chọn nhiều cỡ, thì hỏi", [conc("BT x2", 0), conc("BT x2", 2), conc("LT x3", 0), conc("BT x2", 1), conc("BT x3", 0, 2), conc("BT 250x3150", 0)], ["BT 200x3150 x2", "BT 300x3150 x2", "LT 1300x100 x3", "size", "size", "BT 250x3150 x1"]);
const count = col({ calc: "", pts: [{ bbox: [900, 900, 920, 920], src: "text" }] });
check("E9 vẽ tường không bắt cột đang chỉ đếm phải có m³", [C.summary([count, bk]).map((r) => [r.name, r.state]), C.tagExportTables([count, bk], { t: same, levels: [], doors: [] })[0].rows.map((r) => r[r.length - 1])], [[["C1", "off"], ["T220", "ok"]], ["", ""]]);
const top3 = { h: "", ...L2 };
const odd = (o, lvls, ...more) => C.oddOver([brick([P(x)], { ...top3, ...o }), ...more], lvls || lv).length;
check("E10 bảng tầng đổi dầm sau khi vẽ thì nhắc; đúng dầm, đúng sàn, dầm phụ đã vẽ, không khai đủ thì không", [odd({ s: "600" }), odd({ s: "450" }), odd({ s: "120" }), odd({ s: "0" }), odd({ s: "350" }, null, { ...base, kind: "beam", sec: "110x350", pts: [] }), odd({ s: "600" }, [{ name: "Tầng 2", z: 3600, s: 120 }])], [1, 0, 0, 0, 0, 0]);

// ---- F. ghi vào PDF rồi đọc lại --------------------------------------------------------------------------------------------------
(async () => {
  for (const rot of [0, 90, 180, 270]) {
    const doc = await PDFDocument.create();
    doc.addPage([700, 500]).setRotation(degrees(rot));
    const t = brick([P("1000,1000 5000,1000 5000,4000"), P("6000,1000 8000,1000 8000,3000 6000,3000", 1, true)], { ...full, tf: "mix", tp: "2900", mat: "Gạch đặc", zone: "Trục D" });
    await S.writeTag(doc, null, t, null, new Map());
    const back = S.read(await PDFDocument.load(await doc.save()));
    const g = back.tags[0];
    check(`F1 xoay ${rot}: còn nguyên mọi ô và hình`, [back.unread, g.kind, g.mat, g.s, g.doors, g.conc, g.tf, g.tp, g.pts.map((p) => [W.mm(p, 11, K), p.closed, p.side])], [[], "brick", "Gạch đặc", "450", full.doors, full.conc, "mix", "2900", t.pts.map((p) => [W.mm(p, 11, K), p.closed, p.side])]);
  }
  const bad = async (hurt) => {
    const doc = await PDFDocument.create();
    doc.addPage([700, 500]);
    await S.writeTag(doc, null, brick([P(x)]), null, new Map());
    const e = doc.context.lookup(doc.getPage(0).node.Annots().get(0));
    const d = JSON.parse(e.get(S.KEY).decodeText());
    hurt(d);
    e.set(S.KEY, PDFHexString.fromText(JSON.stringify(d)));
    const r = S.read(doc);
    return [r.tags.length, r.unread.length];
  };
  check("F3 hình hỏng, loại điểm khác: thành không đọc được, không đoán", await Promise.all([(d) => (d.pts[0][4] = "l"), (d) => (d.pts[0][5].s = 0), (d) => d.pts[0][5].p.push(9), (d) => (d.conc = 5), (d) => (d.s = 450), () => 0].map(bad)), [[0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [1, 0]]);
  const doc = await PDFDocument.create();
  doc.addPage([700, 500]);
  const many = Array.from({ length: 300 }, (_, i) => `LT${i} 1300x100 x1`).join("; ");
  await S.writeTag(doc, null, brick([P(x)], { conc: many }), null, new Map());
  S.writeSettings(doc, { levels: lv, rule: "slab", doors: [] });
  await S.writeTag(doc, null, brick([P("0,3000 5000,3000")], { h: "", z0: "0.000", z1: "7.200", s: "450" }), null, new Map());
  const got = S.read(await PDFDocument.load(await doc.save())).tags;
  check("F2 chuỗi bê tông dài không bị cắt; quy tắc cột 'đến mặt sàn' không đụng tới tường; nhắc tầng ở giữa", [got[0].conc === many, V.quantity({ ...got[1], k: K }).h, got[1].hints], [true, 6750, [{ what: "floor", name: "Tầng 2" }]]);

  // Lựa chọn nằm ở cấp file: ghi, đọc lại, đi theo khi tách trang; giá trị lạ (bản mới hơn) thì khóa chứ không đoán.
  const set = async (s, hurt) => {
    const d = await PDFDocument.create();
    d.addPage([700, 500]);
    await S.writeTag(d, null, brick([P("0,0 5040,0")], { ...full, pts: [P("1000,1000 6040,1000")] }), null, new Map());
    S.writeSettings(d, s);
    if (hurt) d.catalog.set(S.KEY, PDFHexString.fromText(JSON.stringify({ v: 1, t: "set", levels: [], rule: "under", rc: "khac" })));
    const out = await PDFDocument.create();
    S.copySettings(d, out);
    const r = S.read(await PDFDocument.load(await d.save()));
    return [r.set.rc || "", r.set.locked, r.tags[0].rc || "", !!d.catalog.get(S.KEY), S.read(out).set.rc || ""];
  };
  check("G12 ghi và đọc lại lựa chọn", [await set({ levels: [], rule: "under", rc: "sum" }), await set({ levels: [], rule: "under" }), await set({ levels: [], rule: "under" }, true)], [["sum", false, "sum", true, "sum"], ["", false, "", false, ""], ["", true, "", true, ""]]);

  // Ghép file (BI-163): số của file này không tự đổi, bê tông của file kia không lặng lẽ rơi khỏi tổng.
  const SC = { page: 1, a: [10, 10, 10 + 5000 / K, 10], la: 5000, b: [10, 10, 10, 10 + 5000 / K], lb: 5000, snap: true };
  const file = async (tag, s) => {
    const d = await PDFDocument.create();
    d.addPage([700, 500]);
    if (tag) await S.writeTag(d, null, tag, null, new Map());
    S.writeScale(d, SC, "c", new Map());
    S.writeSettings(d, { levels: [], rule: "under", ...s });
    return d;
  };
  const lt = (name) => brick([P("1000,1000 6040,1000")], { ...full, name });
  const plain = () => brick([P("1000,1000 6040,1000")], { name: "K" });
  const joinUp = async (host, other) => {
    S.join(host, other);
    for (const p of await host.copyPages(other, other.getPageIndices())) host.addPage(p);
    const r = S.read(await PDFDocument.load(await host.save()));
    return [(C.concrete(r.tags) || {}).l || 0, r.set.levels.length, S.rcMixed(host)];
  };
  check("G13 hai file cùng có lanh tô mà chọn khác nhau: giữ cách của file này và báo; giống nhau thì không báo", [await joinUp(await file(lt("A")), await file(lt("B"), { rc: "sum" })), await joinUp(await file(lt("A"), { rc: "sum" }), await file(lt("B"))), await joinUp(await file(lt("A"), { rc: "sum" }), await file(lt("B"), { rc: "sum" }))], [[0, 0, ""], [548, 0, "sum"], [548, 0, undefined]]);
  check("G14 chỉ file kia có lanh tô: theo cách của file kia, kể cả khi file này đã khai cao độ", [await joinUp(await file(plain()), await file(lt("B"), { rc: "sum" })), await joinUp(await file(plain(), { levels: lv }), await file(lt("B"), { rc: "sum" })), await joinUp(await file(plain(), { rc: "sum" }), await file(lt("B")))], [[274, 0, undefined], [274, 3, undefined], [0, 0, undefined]]);
  check("G15 đã chọn cộng mà chưa khai cao độ: vẫn nhận cao độ của file ghép, giữ lựa chọn", await joinUp(await file(lt("A"), { rc: "sum" }), await file(plain(), { levels: lv })), [274, 3, undefined]);

  console.log(`takeoff-brick: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
