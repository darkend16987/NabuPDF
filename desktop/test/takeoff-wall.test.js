"use strict";

// Lưới cho vách vẽ tay và cửa (BI-156): takeoff-wall.js, và đường đi của nó qua takeoff-volume.js, takeoff-core.js, takeoff-store.js.
//
// Đáp án TÍNH TAY, ghi phép tính cạnh số. Trang giả có tỷ lệ 20 mm trên một point.
//
// Chạy: node desktop/test/takeoff-wall.test.js   (hoặc: npm run test:takeoff)

const { PDFDocument, PDFName, PDFHexString, degrees } = require("pdf-lib");
const W = require("../renderer/takeoff-wall.js");
const A = require("../renderer/takeoff-area.js");
const L = require("../renderer/takeoff-line.js");
const V = require("../renderer/takeoff-volume.js");
const C = require("../renderer/takeoff-core.js");
const S = require("../renderer/takeoff-store.js");

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const j = (x) => JSON.stringify(x, (_, v) => (typeof v === "bigint" ? String(v) + "n" : v === undefined ? "∅" : Object.is(v, -0) ? 0 : v));
  if (j(actual) === j(expected)) pass++;
  else {
    fail++;
    console.error(`FAIL ${name}\n  expected ${j(expected)}\n  actual   ${j(actual)}`);
  }
}
const same = (s, p) => s.replace(/\{(\w+)\}/g, (_, k) => (p ? p[k] : ""));
const K = 20;
/** Đoạn vách ghi bằng mm thật: P("0,0 5000,0 5000,3000", bên, khép kín). side = 1 là bên tay phải khi đi dọc đường. */
const P = (s, side = 1, closed = false) => W.wall(s.split(" ").map((q) => q.split(",").map((v) => v / K)), closed, side);
const wall = (pts, o) => ({ page: 1, kind: "wall", name: "V1", size: "", cat: "Vách", floor: "Tầng 1", zone: "", mat: "", note: "", sched: null, calc: "len", sec: "", unit: "", h: "3000", z0: "", z1: "", s: "", th: "200", doors: "", color: "#e11d48", k: K, pts, ...o });
const len = (p, t = 200) => W.mm(p, t / K, K);
const why = (tags, levels) => W.check(tags, levels).filter((t) => t.kind === "wall").map((t) => { const q = V.quantity(t); return q.state === "ok" ? V.litres(q.mm3) : q.why; });
const hints = (tags, levels) => W.check(tags, levels).filter((t) => t.kind === "wall").map((t) => t.hints.map((h) => h.what + ":" + h.name).join());

// ---- A. chiều dài theo tim, thân vách --------------------------------------------------------------------------------
check("A1 vách thẳng: tim dài bằng mép", [len(P("0,0 5000,0")), len(P("0,0 5000,0", -1)), len(P("0,0 3000,4000"))], [5000, 5000, 5000]);
// Chữ L phủ bì 5000 × 3000 dày 200: tim = 4900 + 2900 = 7800. Bấm theo mép ngoài hay mép trong đều phải ra 7800.
check("A2 chữ L: mép ngoài và mép trong ra cùng chiều dài tim", [len(P("0,0 5000,0 5000,3000")), len(P("0,200 4800,200 4800,3000", -1))], [7800, 7800]);
check("A2b chữ L ngược chiều đi thì đổi bên", len(P("5000,3000 5000,0 0,0", -1)), 7800);
// Lõi kín phủ bì 2600 × 2400 dày 200: tim = 2 × (2400 + 2200) = 9200.
check("A3 lõi kín: bấm mép ngoài hay lòng trong đều ra 9200", [len(P("0,0 2600,0 2600,2400 0,2400", 1, true)), len(P("200,200 2400,200 2400,2200 200,2200", -1, true))], [9200, 9200]);
const area = (p, t = 200) => { const b = W.body(p, t / K); return b && Math.round((A.area(b.ring) - b.holes.reduce((s, h) => s + A.area(h), 0)) * K * K); };
check("A4 diện tích thân vách = dài tim × dày (thẳng, L, lõi kín, xiên)", [...["0,0 5000,0", "0,0 5000,0 5000,3000"].map((s) => area(P(s))), area(P("0,0 2600,0 2600,2400 0,2400", 1, true)), Math.abs(area(P("0,0 3000,0 5000,1500")) - len(P("0,0 3000,0 5000,1500")) * 200) <= 100], [1000000, 1560000, 1840000, true]); // xiên: lệch tối đa nửa mm làm tròn × 200
check("A5 thân vách nằm đúng bên đã chọn", [A.bbox(W.body(P("0,0 5000,0"), 10).ring), A.bbox(W.body(P("0,0 5000,0", -1), 10).ring)], [[0, 0, 250, 10], [0, -10, 250, 0]]);
check("A6 bề dày không vừa: bậc 150 giữa hai góc ngoài, quay ngược 180 độ, tự cắt, lõi hẹp hơn hai lần bề dày", [P("0,0 3000,0 3000,150 0,150"), P("0,0 3000,0 0,0"), P("0,0 3000,0 3000,2000 1500,2000 1500,-1000"), P("0,0 390,0 390,3000 0,3000", 1, true)].map((p) => W.body(p, 200 / K)), [null, null, null, null]);
check("A6b bậc 150 giữa một góc ngoài và một góc trong thì vừa", !!W.body(P("0,0 3000,0 3000,150 6000,150"), 200 / K), true);
const so = (s, x, y, c) => { const r = W.sideOf(P(s).path, c, x / K, y / K); return [r.side, Math.round(r.d * K)]; };
check("A6c góc quay gần 160 độ: mũi vách nhô ra quá dài, không nhận", W.body(P("0,0 5000,0 300,1710", -1), 200 / K), null);
check("A7 cú bấm nằm bên nào, cách mép bao nhiêu", [so("0,0 5000,0", 2000, 200), so("0,0 5000,0", 2000, -250), so("0,0 0,5000", 200, 100), so("0,0 5000,0 5000,3000", 4800, 1000)], [[1, 200], [-1, 250], [-1, 200], [1, 200]]);
check("A7b bấm ngoài góc: hai đoạn cách đều vẫn ra đúng bên", [so("0,0 5000,0 5000,3000", 5300, -100), so("0,0 5000,0 5000,3000", 5100, -300), so("0,0 5000,0 5000,-3000", 5300, 100)], [[-1, 300], [-1, 300], [1, 300]]);
check("A8 làm tròn tới mm một lần cho cả đoạn", len(W.wall([[0, 0], [10.03, 0]], false, 1)), 201);

// ---- B. bê tông, diện tích, ván khuôn ----------------------------------------------------------------------------------
const q = (t) => { const r = V.quantity({ cross: "", ...t }); return r.state === "ok" ? [V.litres(r.mm3), r.gross, r.holes, r.form, r.reveal] : r.why; };
// Thành bể ở bảng bóc tay: 7,8 × 0,2 × 1,85 = 2,886 m³, một mặt 14,43 m².
check("B1 thành bể 7,8 × 0,2 × 1,85", q(wall([P("0,0 5000,0 5000,3000")], { h: "1850" })), [2886, 14430000, 0, 28860000, 0]);
// 5 m × 3 m − 2 cửa 0,9 × 2,2 (3,96) = 11,04 m² × 0,2 = 2,208. Má + lanh tô: 2 × 0,2 × (2 × 2,2 + 0,9) = 2,12 m².
check("B2 trừ hai cửa 900x2200", q(wall([P("0,0 5000,0")], { doors: "D1 900x2200 x2" })), [2208, 15000000, 3960000, 22080000, 2120000]);
// Lõi kín 9,2 m, từ 0,000 đến 3,600, sàn 120: 9,2 × 3,48 = 32,016; hai cửa 1000x2300 = 4,6 ⇒ 27,416 × 0,2 = 5,4832.
const LV = [{ name: "Tầng 1", z: 0, s: 0 }, { name: "Tầng 2", z: 3600, s: 120, d: 450 }, { name: "Tầng 3", z: 7200, s: 150, d: 500 }];
const core = P("0,0 2600,0 2600,2400 0,2400", 1, true);
const z = { h: "", z0: "0.000", z1: "3.600", levels: LV, rule: "under" };
check("B3 lõi kín hai cửa, cao trừ sàn", q(wall([core], { ...z, doors: "CT 1000x2300 x2" })), [5483, 32016000, 4600000, 54832000, 2 * 200 * (4600 + 1000)]);
check("B3b cột tính đến đáy dầm thì vách vẫn chỉ trừ sàn; quy tắc đến mặt sàn thì không trừ", [q(wall([core], { ...z, rule: "beam" }))[1], q(wall([core], { ...z, levels: undefined, rule: undefined }))[1]], [32016000, 33120000]);
check("B4 thiếu số liệu thì nêu lý do", [{ th: "" }, { h: "" }, { k: 0, kwhy: "scale" }, { moved: true }, { z0: "0.000", h: "" }, { calc: "shape" }, { th: "20" }, { doors: "D1" }, { ...z, z1: "3.500" }, { ...z, levels: [{ name: "Tầng 2", z: 3600 }] }].map((o) => q(wall([core], o))), ["th", "h", "scale", "moved", "z", "calc", "bad", "bad", "top", "slab:Tầng 2"]);
check("B5 cửa cao hơn vách, rộng hơn vách, hay chiếm hết vách: không ra số", ["D1 900x3100 x1", "D1 5100x2000 x1", "D1 2500x3000 x2", "D1 900x2200 x6", "S1 900x1400 x7"].map((doors) => q(wall([P("0,0 5000,0")], { doors }))).map((r) => (Array.isArray(r) ? r[2] : r)), ["dbig", "dbig", "dbig", "dbig", 8820000]);
check("B5b cửa rộng hơn từng đoạn vách, dù hẹp hơn tổng dài", q(wall([P("0,0 2500,0"), P("0,4000 2500,4000")], { doors: "D1 4000x2200 x1" })), "dbig");
check("B6 mỗi lý do đều có câu riêng", new Set(["th", "wall", "wfloor", "wbody", "dbig", "top", "inbeam", "bad"].map((w) => C.whyText(w, same))).size, 8);

// ---- C. đè nhau, cột, dầm ---------------------------------------------------------------------------------------------
const w1 = () => wall([P("0,0 5000,0")]); // thân từ y = 0 tới 200
const w2 = (s, o, side) => wall([P(s, side)], { name: "V2", ...o });
check("C1 vách gác vào mặt vách kia, lấn 20 mm vì nét lệch: vẫn ra số", [why([w1(), w2("2000,200 2000,3000")]), why([w1(), w2("2000,180 2000,3000")])], [[3000, 1680], [3000, 1692]]);
check("C1a gác bằng đầu CUỐI cũng vậy", why([w1(), w2("2000,3000 2000,180")]), [3000, 1692]);
check("C1b lấn 30 mm, vượt qua, vẽ trùng, vẽ lại từ mép bên kia: cả hai không ra số", ["2000,170 2000,3000", "2000,-1000 2000,3000", "0,0 5000,0"].map((s) => why([w1(), w2(s)])).concat([why([w1(), w2("0,200 5000,200", {}, -1)])]), Array(4).fill(["wall", "wall"]));
check("C1c hai vách áp lưng, nối đầu nhau thì yên", [why([w1(), w2("0,0 5000,0", {}, -1)]), why([w1(), w2("5000,0 8000,0")])], [[3000, 3000], [3000, 1800]]);
check("C1d góc chữ L vẽ thành hai vách cùng tới mép ngoài: ô góc 200 × 200 bị tính hai lần", why([w1(), w2("5000,0 5000,3000")]), ["wall", "wall"]);
check("C2 khác tầng, khác trang thì không liên quan; một bên trống tầng thì hỏi", [why([w1(), w2("0,0 5000,0", { floor: "Tầng 2" })]), why([w1(), w2("0,0 5000,0", { page: 2 })]), why([w1(), w2("0,0 5000,0", { floor: "" })])], [[3000, 3000], [3000, 3000], ["wfloor", "wfloor"]]);
const zz = (a, b, floor) => ({ h: "", z0: a, z1: b, floor });
check("C2b đủ cao độ thì so cao độ: vách suốt 3 tầng đè lên vách tầng 2 dù khác tên tầng; chồng nối tiếp thì yên", [why([wall([P("0,0 5000,0")], zz("0.000", "9.000", "Tầng 1")), w2("0,0 5000,0", zz("3.000", "6.000", "Tầng 2"))]), why([wall([P("0,0 5000,0")], zz("0.000", "3.000", "Tầng 1")), w2("0,0 5000,0", zz("3.000", "6.000", "Tầng 1"))])], [["wall", "wall"], [3000, 3000]]);
const v5 = () => wall([P("0,0 5000,0")], zz("-0.500", "7.200", "Tầng 1"));
check("C2c một bên có cao độ, bên kia gõ thẳng chiều cao: tra bảng tầng mới thấy đè nhau", [why([v5(), w2("0,0 5000,0", { floor: "Tầng 2", h: "3450" })], LV), why([wall([P("0,0 5000,0")], zz("0.000", "3.600", "Tầng 1")), w2("0,0 5000,0", { floor: "Tầng 2", h: "3450" })], LV), why([wall([P("0,0 5000,0")], zz("0.000", "3.650", "Tầng 1")), w2("0,0 5000,0", { floor: "Tầng 2", h: "3450" })], LV)], [["wall", "wall"], [3600, 3450], [3650, 3450]]);
const zh = (z0, h, floor, z1 = "") => ({ z0, z1, h, floor });
check("C2d một cao độ cộng chiều cao cũng đủ biết khoảng cao", [why([wall([P("0,0 5000,0")], zh("0.000", "7200", "Tầng 1")), w2("0,0 5000,0", zh("3.600", "3600", "Tầng 2"))]), why([wall([P("0,0 5000,0")], zh("0.000", "3000", "Tầng 1")), w2("0,0 5000,0", zh("3.000", "3000", "Tầng 1"))]), why([wall([P("0,0 5000,0")], zh("", "3000", "Tầng 1", "3.000")), w2("0,0 5000,0", zh("2.000", "1000", "Tầng 2"))])], [["wall", "wall"], [3000, 3000], ["wall", "wall"]]);
check("C3 hai đoạn của cùng một tag cũng soi", why([wall([P("0,0 5000,0"), P("4000,0 8000,0")])]), ["wall"]);
check("C4 sửa bề dày làm hỏng hình thì nói rõ", why([wall([P("0,0 3000,0 3000,350 0,350")], { th: "200" })]), ["wbody"]);
const col = (x0, y0, x1, y1, o) => ({ page: 1, kind: "", name: "C1", floor: "Tầng 1", calc: "shape", h: "3000", z0: "", z1: "", k: K, pts: [{ src: "shape", bbox: [x0, y0, x1, y1].map((v) => v / K), a: 100 }], ...o });
check("C5 cột nằm trong vách, cột ở đầu vách, cột chỉ chạm", [[2000, 0, 2400, 200], [4900, -100, 5300, 300], [5000, 0, 5400, 200], [2000, 200, 2400, 600]].map((b) => hints([w1(), col(...b)])), [["column:C1"], ["column:C1"], [""], [""]]);
check("C5b cột không tính bê tông, đếm theo nhãn, khác tầng: không nhắc", [{ calc: "none" }, { pts: [{ src: "text", bbox: [100, 0, 120, 10] }] }, { floor: "Tầng 2" }].map((o) => hints([w1(), col(2000, 0, 2400, 200, o)])), [[""], [""], [""]]);
const beam = (s, o) => ({ page: 1, kind: "beam", name: "D1", floor: "Tầng 1", sec: "220x450", calc: "len", k: K, pts: [L.segment(s.map((v) => v / K))], ...o });
check("C6 dầm dừng ở mặt vách thì yên; đâm vào vách, chạy dọc trong vách, bấm theo đúng mặt vách thì nhắc", [[2000, 200, 2000, 3000], [2000, 0, 2000, 3000], [1000, 100, 3000, 100], [1000, 200, 3000, 200], [1000, 300, 3000, 300]].map((s) => hints([w1(), beam(s)])), [[""], ["beam:D1"], ["beam:D1"], ["beam:D1"], [""]]);
check("C6a dầm bấm lệch mặt vách 3 mm vẫn nhắc", hints([w1(), beam([1000, 203, 3000, 203])]), ["beam:D1"]);
check("C6b dầm tầng 2 nằm trên đầu vách tầng 1 (0,000 đến 3,600): nhắc; dầm tầng 3 thì không", ["Tầng 2", "Tầng 3"].map((floor) => hints([wall([P("0,0 5000,0")], z), beam([1000, 100, 3000, 100], { floor })], LV)), [["beam:D1"], [""]]);

// ---- D. cửa --------------------------------------------------------------------------------------------------------------
const D = (s, known) => { const r = W.parseDoors(s, known); return r.bad == null ? W.doorText(r.list) : [r.why, r.bad]; };
check("D1 các cách gõ", ["D1 900x2200 x2", "d1 = 900 x 2200 x 2", "D1 900×2200*2", "D1: 900x2200x2; S1 1200x1400", " ", "ĐK-1 800x2100 x3\nD2 700x2100, D3 700x2100 x2"].map((s) => D(s)), ["D1 900x2200 x2", "D1 900x2200 x2", "D1 900x2200 x2", "D1 900x2200 x2; S1 1200x1400 x1", "", "ĐK-1 800x2100 x3; D2 700x2100 x1; D3 700x2100 x2"]);
const known = (n) => ({ D1: { w: 900, h: 2200 }, CX1: { w: 3000, h: 2700 } }[n]);
check("D2 cửa đã khai thì chỉ gõ mã và số lượng; mã có chữ X không bị hiểu là số lượng", ["D1", "D1 x2", "D1x12", "CX1", "CX1 x2"].map((s) => D(s, known)), ["D1 900x2200 x1", "D1 900x2200 x2", "D1 900x2200 x12", "CX1 3000x2700 x1", "CX1 3000x2700 x2"]);
check("D3 gõ sai thì nói sai ở đâu", ["D9 x2", "D1 90x220 x1", "D1 1000x2200 x1", "Cửa đi 900x2200", "D1 x0", "D1 2", "D2 90x220", "D9x2 900x2200", "2xD9 900x2200", "2xD1"].map((s) => D(s, known)), [["size", "D9"], ["cm", "D1 90x220 x1"], ["clash", "D1"], ["text", "Cửa đi 900x2200"], ["text", "D1 x0"], ["text", "D1 2"], ["cm", "D2 90x220"], ["text", "D9x2 900x2200"], ["text", "2xD9 900x2200"], ["text", "2xD1"]]);
check("D3b cùng mã hai kích thước trong một lần gõ", D("D9 900x2200 x1; D9 1000x2200 x1", known), ["clash", "D9"]);
check("D4 cùng loại thì cộng; dạng chuẩn đọc lại ra chính nó", [D("D1 900x2200 x1; D1 900x2200 x2"), V.PARSE.doors("D1 900x2200 x3; S1 1200x1400 x1")], ["D1 900x2200 x3", "D1 900x2200 x3; S1 1200x1400 x1"]);
check("D5 gộp hai diện thì cộng cửa, khác kích thước thì để riêng", [W.addDoors("D1 900x2200 x1", "D1 900x2200 x1; S1 1200x1400 x1"), W.addDoors("D1 900x2200 x1", "D1 800x2200 x1")], ["D1 900x2200 x2; S1 1200x1400 x1", "D1 900x2200 x1; D1 800x2200 x1"]);
const two = [wall([P("0,0 5000,0")], { doors: "D1 900x2200 x2" }), wall([P("0,4000 5000,4000")], { name: "V2", doors: "D1 900x2200 x1; S1 1200x1400 x1" })];
check("D6 danh mục: từng loại, tổng số, nằm ở vách nào", W.catalogue(two, [{ name: "D5", w: 700, h: 2100 }]).map((c) => [c.name, c.w, c.h, c.n, c.at.map((a) => a.tag.name + ":" + a.n).join(), c.sizes.length]), [["D1", 900, 2200, 3, "V1:2,V2:1", 1], ["D5", 700, 2100, 0, "", 1], ["S1", 1200, 1400, 1, "V2:1", 1]]);
check("D6b mã có hai kích thước thì lộ ra", W.catalogue([wall([], { doors: "D1 900x2200 x1" }), wall([], { doors: "D1 800x2200 x1" })]).map((c) => c.sizes), [["900x2200", "800x2200"]]);
check("D7 danh mục gõ tay", ["D1 = 900x2200\nS1 1200x1400", "D1 = 900x2200 x2", "D1 = 900x2200\nD1 = 800x2200", "D1", "D1 = 90x220"].map((s) => { const r = W.parseCatalogue(s); return r.bad == null ? r.list.length : r.bad; }), [2, "D1 = 900x2200 x2", "D1 = 800x2200", "D1", "D1 = 90x220"]);

check("D8 cửa chỉ có ở chính vách đang sửa: gõ gọn được, gõ kích thước mới cũng được", ["D1 x3", "D1 1000x2200 x1"].map((s) => D(s, () => ({ w: 900, h: 2200, soft: true }))), ["D1 900x2200 x3", "D1 1000x2200 x1"]);
check("D8b vừa gõ cỡ mới thì mục sau cùng mã theo cỡ mới", D("D1 1000x2200 x1; D1 x1", () => ({ w: 900, h: 2200, soft: true })), "D1 1000x2200 x2");

// ---- E. tổng hợp, Excel, sửa chung ---------------------------------------------------------------------------------------
W.check(two);
check("E1 cách ra con số", C.summary(two).map((r) => C.explain(r, same, ",") + " = " + V.m3Text(r.l, ",")), ["(tổng dài 5,000 m × 3 m − cửa 3,960 m²) × 0,2 m = 2,208", "(tổng dài 5,000 m × 3 m − cửa 3,660 m²) × 0,2 m = 2,268"]);
const X = C.tagExportTables(two, { t: same, sep: ",", levels: [], doors: [{ name: "D5", w: 700, h: 2100 }] });
const sheet = (n) => X.find((s) => s.name === n);
check("E2 trang Vách", sheet("Vách").rows, [["V1", "", "Tầng 1", 1, 1, "5,000", 5, 0.2, 3, 15, 3.96, 11.04, 22.08, 2.12, 2.208, ""], ["V2", "", "Tầng 1", 1, 1, "5,000", 5, 0.2, 3, 15, 3.66, 11.34, 22.68, 1.06 + 0.8, 2.268, ""]]);
check("E3 trang Cửa: từng loại trên từng diện, loại chưa dùng có dòng số 0", sheet("Cửa").rows, [["D1", 900, 2200, "V1", "", "Tầng 1", 1, 2, 3.96, 0.792], ["D1", 900, 2200, "V2", "", "Tầng 1", 1, 1, 1.98, 0.396], ["D5", 700, 2100, "", "", "", null, 0, null, null], ["S1", 1200, 1400, "V2", "", "Tầng 1", 1, 1, 1.68, 0.336]]);
check("E3b cột cộng đúng cột", [sheet("Vách"), sheet("Cửa")].map((s) => s.sum_cols.map((i) => s.header[i])), [["Tổng dài (m)", "Một mặt chưa trừ cửa (m²)", "Trừ cửa (m²)", "Một mặt (m²)", "Ván khuôn hai mặt (m²)", "Ván khuôn má cửa, lanh tô (m²)", "Bê tông (m³)"], ["Số cửa", "Diện tích trừ (m²)", "Bê tông trừ (m³)"]]);
check("E3c mỗi dòng đủ ô như tiêu đề, kể cả dòng chưa tính được", C.tagExportTables([wall([P("0,0 5000,0")], { th: "", doors: "D1 900x2200 x1" })], { t: same, sep: "," }).filter((s) => ["Vách", "Cửa"].includes(s.name)).map((s) => [s.rows[0].length - s.header.length, s.rows[0].slice(-1)[0]]), [[0, "chưa nhập bề dày vách"], [0, null]]);
// Theo tầng: vách 5 m không cửa, 0,000 → 7,200: tầng 1 cao 3,48 = 3,480; tầng 2 cao 3,45 = 3,450.
const tall = (o) => wall([P("0,0 5000,0")], { h: "", z0: "0.000", z1: "7.200", levels: LV, rule: "under", cross: "", ...o });
const floors = (t) => { const f = V.byFloor([t], LV, V.litres(V.quantity(t).mm3), (x) => x.name); return [f.rows.map((r) => [r.floor, r.sec, r.l]), f.diff]; };
check("E4 chia theo tầng", floors(tall()), [[["Tầng 1", "200", 3480], ["Tầng 2", "200", 3450]], 0]);
check("E4b nhiều tầng mà có cửa: không chia hộ, để một dòng; một tầng thì trừ đúng tầng đó", [floors(tall({ doors: "D1 900x2200 x2" })), floors(tall({ z1: "3.600", doors: "D1 900x2200 x2" }))], [[[["Tầng 1 – Tầng 2", "200", 6138]], 0], [[["Tầng 1", "200", 2688]], 0]]);
const ids = (ts) => ts.map((t, i) => ({ ...t, id: "t" + i }));
const patch = (ts, p) => { const r = C.planPatch(ids(ts), ts.map((_, i) => "t" + i), p); return [r.changed.map((t) => [t.name, t.pts.length, t.doors]), r.lost]; };
check("E5 gộp hai diện vách: cửa CỘNG, không lấy một bên", patch([wall([P("0,0 5000,0")], { doors: "D1 900x2200 x1" }), wall([P("0,4000 5000,4000")], { zone: "Trục B", doors: "D1 900x2200 x1" })], { zone: "Trục A" }), [[["V1", 2, "D1 900x2200 x2"]], []]);
check("E5b hai diện khác trục, khác dày, khác cao là hai tag", [{ zone: "Trục B" }, { th: "250" }, { h: "3300" }, { doors: "D1 900x2200 x1" }].map((o) => C.sameTag(wall([]), wall([], o))), [false, false, false, true]);
const mix = C.planPatch(ids([w1(), beam([0, 0, 100, 0]), col(0, 0, 9, 9)]), ["t0", "t1", "t2"], { th: "300", doors: "D1 900x2200 x1", sec: "400x400", calc: "sec" }).changed.map((t) => [t.kind, t.th, t.doors, t.sec, t.calc]);
check("E6 sửa chung: bề dày và cửa chỉ vào vách, tiết diện cột không vào vách", mix, [["wall", "300", "D1 900x2200 x1", "", "len"], ["beam", undefined, undefined, "220x450", "len"], ["", undefined, undefined, "400x400", "sec"]]);
const note = (tags, rule) => C.noteText(tags, { rule, dev: [[1, 0.02]] }, same, ",");
check("E7 ghi chú nói quy tắc của vách và tỷ lệ lệch", [note([tall()], "under"), note([w1()], "under").length, note([{ ...tall(), levels: undefined }], "slab")], [
  ["Vách: (tổng dài theo tim × cao − diện tích cửa) × dày; số lượng là số đoạn vách.", "Bê tông vách tính đến đáy sàn: đã trừ chiều dày sàn ở từng tầng.", "Tỷ lệ trang 1: đoạn kiểm lệch 2,00%."], 3,
  ["Vách: (tổng dài theo tim × cao − diện tích cửa) × dày; số lượng là số đoạn vách.", "Bê tông vách tính đến mặt sàn.", "Tỷ lệ trang 1: đoạn kiểm lệch 2,00%."]]);
check("E8 vách đến mặt sàn cộng sàn đủ diện tích là tính trùng", [C.doubleSlab([{ ...tall(), levels: undefined }], "slab"), C.doubleSlab([tall()], "under")], [true, false]);
check("E9 vách không bị coi là trùng với cột hay nhãn đếm được", [C.samePoint(P("0,0 5000,0"), { bbox: [0, 0, 250, 0], src: "manual" }), C.samePoint(P("0,0 5000,0"), P("0,0 5000,0")), C.samePoint(P("0,0 5000,0"), P("0,0 5000,0", -1))], [false, true, false]);

const dup = (a, b) => patch([wall([P("0,0 5000,0")], { doors: a }), wall([P("0,0 5000,0")], { floor: "Tầng 2", doors: b })], { floor: "Tầng 1" });
check("E5e gộp hai tag trùng hình: một diện ghi hai lần, cửa không nhân đôi; khác cửa thì báo phần bị bỏ", [dup("D1 900x2200 x1", "D1 900x2200 x1"), dup("D1 900x2200 x1", "S1 900x900 x1"), dup("", "S1 900x900 x1")], [[[["V1", 1, "D1 900x2200 x1"]], []], [[["V1", 1, "D1 900x2200 x1"]], ["S1 900x900 x1"]], [[["V1", 1, "S1 900x900 x1"]], []]]);
check("E5c gộp vách chưa có cửa với vách có cửa: cửa không bị cộng hai lần", patch([wall([P("0,0 5000,0")]), wall([P("0,4000 5000,4000")], { zone: "Trục B", doors: "D1 900x2200 x1" })], { zone: "Trục A" }), [[["V1", 2, "D1 900x2200 x1"]], []]);
check("E5d chỉ khác cao độ đỉnh cũng là hai tag", C.sameTag(wall([], z), wall([], { ...z, z1: "7.200" })), false);
check("E3d vách chưa tính được thì cửa chưa trừ gì: diện tích, bê tông để trống", C.tagExportTables([wall([P("0,0 5000,0")], { th: "", doors: "D1 900x2200 x1" })], { t: same, sep: "," }).find((s) => s.name === "Cửa").rows[0].slice(-3), [1, null, null]);

// ---- F. trong file PDF -------------------------------------------------------------------------------------------------------
(async () => {
  for (const rot of [0, 90, 180, 270]) {
    const doc = await PDFDocument.create();
    doc.addPage([700, 500]).setRotation(degrees(rot));
    const trash = new Map();
    S.writeScale(doc, { page: 1, a: [100, 20, 460, 20], la: 7200, b: [400, 60, 400, 260], lb: 4000, snap: true }, "", trash);
    const at = (p) => ({ ...p, path: p.path.map(([x, y]) => [x + 100, y + 80]) });
    const t = wall([at(P("0,0 5000,0 5000,3000")), at(P("1000,1000 3600,1000 3600,3400 1000,3400", 1, true))], { doors: "D1 900x1500 x2", zone: "Trục A", h: "1850" });
    await S.writeTag(doc, null, t, null, trash);
    S.writeSettings(doc, { levels: [], rule: "under", doors: [{ name: "D1", w: 900, h: 2200 }] });
    const back = S.read(await PDFDocument.load(await doc.save()));
    const g = back.tags[0];
    // 7,8 + 9,2 = 17 m × 1,85 − 2,7 = 28,75 m² × 0,2 = 5,750 m³
    check(`F1 xoay ${rot}: ghi rồi đọc lại`, [back.unread, g.pts.map((p) => [p.closed, p.side, p.path.length]), why([g]), g.th, g.doors, back.set.doors], [[], [[false, 1, 3], [true, 1, 4]], [5750], "200", "D1 900x1500 x2", [{ name: "D1", w: 900, h: 2200 }]]);
    check(`F1b xoay ${rot}: thân vách nằm đúng chỗ cũ`, A.bbox(W.body(g.pts[0], 10).ring).map(Math.round), [100, 80, 350, 230]);
  }
  const bad = async (d) => {
    const doc = await PDFDocument.create();
    doc.addPage([700, 500]);
    await S.writeTag(doc, null, wall([P("0,0 5000,0")]), null, new Map());
    const e = doc.getPages()[0].node.Annots().lookup(0);
    const data = JSON.parse(e.get(S.KEY).decodeText());
    d(data);
    e.set(S.KEY, PDFHexString.fromText(JSON.stringify(data)));
    const r = S.read(doc);
    return [r.tags.length, r.unread.length];
  };
  check("F2 hình hỏng, bên lạ, loại điểm khác: thành không đọc được, không đoán", await Promise.all([(d) => (d.pts[0][5].p = [1, 2, 3]), (d) => d.pts[0][5].p.push(9), (d) => (d.pts[0][5].s = 0), (d) => (d.pts[0][5].c = 1), (d) => (d.pts[0][4] = "l"), (d) => (d.pts[0][5].p[2] = d.pts[0][5].p[0], d.pts[0][5].p[3] = d.pts[0][5].p[1]), () => 0].map(bad)), [[0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [1, 0]]);
  const doc = await PDFDocument.create();
  doc.addPage([700, 500]);
  S.writeSettings(doc, { levels: [], rule: "under", doors: [{ name: "D1", w: 90, h: 2200 }] });
  check("F3 danh mục cửa hỏng thì khóa, không viết đè", S.read(doc).set.locked, true);
  S.writeSettings(doc, { levels: [], rule: "under", doors: [] });
  check("F3b không còn gì thì gỡ khóa khỏi file", doc.catalog.get(PDFName.of("NabuTakeoff")), undefined);
  const pile = await PDFDocument.create();
  pile.addPage([700, 500]);
  S.writeScale(pile, { page: 1, a: [100, 20, 460, 20], la: 7200, b: [400, 60, 400, 260], lb: 4000, snap: true }, "", new Map());
  const many = Array.from({ length: 12 }, (_, i) => `CUA-${i} 900x${2000 + i} x1`).join("; ");
  await S.writeTag(pile, null, wall([P("0,0 5000,0")], { doors: many }), null, new Map());
  await S.writeTag(pile, null, w2("1000,0 3000,0"), null, new Map());
  check("F5 đọc file thì soi luôn vách đè nhau; mười hai loại cửa đọc lại đủ", S.read(pile).tags.map((t) => [V.quantity(t).why, t.doors === many]), [["wall", true], ["wall", false]]);
  // Vách không có tỷ lệ vẫn ghi được (chỉ vẽ đường), và không ra số.
  await S.writeTag(doc, null, wall([P("0,0 5000,0")], { k: undefined }), null, new Map());
  check("F4 chưa có tỷ lệ", S.read(doc).tags.map((t) => V.quantity(t).why), ["scale"]);

  console.log(`takeoff-wall: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
