"use strict";

// Lưới cho takeoff-volume.js và phần bê tông của takeoff-core.js (BI-153).
//
// Đáp án ở đây TÍNH TAY (ghi phép tính cạnh số), không gọi lại công thức của mã. Người trong nghề chưa ký vào bộ số này;
// khi có số bóc tay của hồ sơ thật thì thêm vào nhóm G.
//
// Chạy: node desktop/test/takeoff-volume.test.js   (hoặc: npm run test:takeoff)

const V = require("../renderer/takeoff-volume.js");
const C = require("../renderer/takeoff-core.js");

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
const pts = (n, a) => Array.from({ length: n }, (_, i) => ({ bbox: [i * 50, 0, i * 50 + 8, 15], src: a ? "shape" : "text", ...(a ? { a: Array.isArray(a) ? a[i] : a } : null) }));
const T = (n, more) => ({ id: "x" + Math.random(), page: 1, name: "C-1", size: "22x40", cat: "", floor: "", zone: "", mat: "", note: "", sched: null, calc: "sec", sec: "220x400", unit: "", h: "", z0: "", z1: "", pts: pts(n, more && more.area), ...more });
const l = (t) => { const q = V.quantity(t); return q.state === "ok" ? V.litres(q.mm3) : q.why || q.state; };

// ---- A. ô nhập: gõ sai thì từ chối, không đoán ---------------------------------------------------
check("A1 chiều dài mm", ["700", " 3600 mm", "0700", ""].map((s) => V.parseLen(s)), ["700", "3600", "700", ""]);
check("A2 chiều dài: số lẻ, dấu chấm nghìn, số âm, 0, quá lớn đều từ chối", ["0,7", "1.200", "-700", "0", "100001", "7e2", "700x"].map((s) => V.parseLen(s)), Array(7).fill(undefined));
check("A3 cao độ", ["+3,600", "-0.700", "±0.000", "3.6", "13,45 m", "0", "-0", "", "−0,700"].map(V.parseLevel), ["3.600", "-0.700", "0.000", "3.600", "13.450", "0.000", "0.000", "", "-0.700"]);
check("A4 cao độ: 4 số lẻ, gõ nhầm mm, ± khác 0", ["3,6001", "3600", "-700", "450", "±3", "3,6,0", "+", "a"].map(V.parseLevel), Array(8).fill(undefined));
check("A4b công trình ở cao độ trên 100 m vẫn gõ được, chỉ cần đủ số lẻ", ["125,000", "+99"].map(V.parseLevel), ["125.000", "99.000"]);
check("A5 tiết diện", ["220x400", "220 X 400 mm", "220×400", "D400", "Ø 400", "d=400", "1,65 m2", "0.088m²", ""].map(V.parseSec), ["220x400", "220x400", "220x400", "D400", "D400", "D400", "1.65m2", "0.088m2", ""]);
check("A6 tiết diện gõ theo cm, ba số, hoặc thiếu thì từ chối", ["22x40", "D40", "1200x1800x370", "220x", "220", "0 m2", "220x400,5"].map(V.parseSec), Array(7).fill(undefined));
check("A7 thể tích một cái", ["1,25", "1.250 m3", "0.000001", ""].map(V.parseUnit), ["1.25", "1.25", "0.000001", ""]);
check("A8 thể tích 0, âm, 7 số lẻ", ["0", "-1", "1,2345678"].map(V.parseUnit), Array(3).fill(undefined));
check("A9 chuỗi chuẩn đọc lại ra chính nó", ["220x400", "D400", "1.65m2"].map(V.parseSec).concat(["-0.700", "13.450"].map(V.parseLevel), V.parseUnit("1.25"), V.parseLen("700")), ["220x400", "D400", "1.65m2", "-0.700", "13.450", "1.25", "700"]);
check("A10 tiết diện từ nhãn: cm, mm, tròn", ["22x40", "300x500", "D50", "D500", "22 X 40"].map(V.secFromLabel), ["220x400", "300x500", "D500", "D500", "220x400"]);
check("A11 lẫn cm với mm, ba số, trống, quá nhỏ thì không đoán", ["22x400", "60x400", "1200x1800x370", "", "4x40"].map(V.secFromLabel), ["", "", "", "", ""]);
check("A12 cao độ tầng xếp từ thấp lên cao", V.parseLevels("Tầng 2 = +3,900\n\nTầng 1: 0\nMóng = -1,5"), { levels: [{ name: "Móng", z: -1500 }, { name: "Tầng 1", z: 0 }, { name: "Tầng 2", z: 3900 }] });
check("A13 dòng sai, trùng tên, trùng cao độ", ["Tầng 1", "Tầng 1 = abc", "T1 = 0\nt1 = 3", "T1 = 0\nT2 = 0,000"].map((s) => V.parseLevels(s).bad), ["Tầng 1", "Tầng 1 = abc", "t1 = 3", "T2 = 0,000"]);

// ---- B. m³, đáp án tính tay ---------------------------------------------------------------------------
check("B1 8 cột 220x400, từ -0,700 đến +13,450: 8 × 0,088 × 14,15 = 9,9616", l(T(8, { z0: "-0.700", z1: "13.450" })), 9962);
check("B2 6 cột cao 2440: 6 × 0,088 × 2,44 = 1,28832", l(T(6, { h: "2440" })), 1288);
check("B3 cọc D400 dài 12 m, 10 cái: 10 × 0,125664 × 12 = 15,07968", l(T(10, { sec: "D400", h: "12000" })), 15080);
check("B3b cọc tròn giữ π tới cùng: 5 × π × 0,1² × 12,5 = 1,963495 (làm tròn diện tích trước thì ra 1,964)", l(T(5, { sec: "D200", h: "12500" })), 1963);
check("B4 diện tích nhập tay 1,65 m² × 0,7 × 2 = 2,31", l(T(2, { sec: "1.65m2", h: "700" })), 2310);
check("B5 thể tích một cái 1,25 × 3 = 3,75; chiều cao không được dùng tới", l(T(3, { calc: "unit", unit: "1.25", h: "700" })), 3750);
check("B6 hình 100×200 pt ở 10 mm/pt = 1000×2000 mm, dày 700: 1,4 mỗi cái", l(T(2, { calc: "shape", area: 20000, k: 10, h: "700" })), 2800);
check("B7 mỗi hình một diện tích riêng: (2 + 3) m² × 0,5 = 2,5", l(T(2, { calc: "shape", area: [20000, 30000], k: 10, h: "500" })), 2500);
check("B8 5 lên như Excel: 1 × 0,0025 × 0,2 = 0,0005 → 0,001", l(T(1, { sec: "50x50", h: "200" })), 1);
check("B9 ngay dưới 0,0005 thì xuống", V.litres(499999n), 0);
check("B10 số cực lớn không mất chữ số (vượt 2^53)", V.quantity(T(1000, { sec: "20000x20000", h: "99999" })).mm3, 39999600000000000n);
check("B11 một cao độ và chiều cao thì suy ra cao độ kia", (({ z0, z1, h }) => [z0, z1, h])(V.quantity(T(1, { z0: "3.600", h: "3300" }))), [3600, 6900, 3300]);
check("B12 …và ngược lại", (({ z0, z1, h }) => [z0, z1, h])(V.quantity(T(1, { z1: "6.900", h: "3300" }))), [3600, 6900, 3300]);
check("B13 chiều cao khớp đúng hai cao độ thì nhận", l(T(1, { z0: "0.000", z1: "3.000", h: "3000" })), 264);

// ---- C. thiếu hay mâu thuẫn thì nói lý do, không bao giờ ra số ------------------------------------------
const why = (n, m) => { const q = V.quantity(T(n, m)); return [q.state, q.why, q.mm3]; };
check("C1 chưa chọn cách tính", why(2, { calc: "" }), ["no", "calc", undefined]);
check("C2 không tính", why(2, { calc: "none" }), ["off", undefined, undefined]);
check("C3 thiếu tiết diện / thể tích / chiều cao / một cao độ", [why(1, { sec: "" })[1], why(1, { calc: "unit" })[1], why(1, {})[1], why(1, { z0: "0.000" })[1]], ["sec", "unit", "h", "z"]);
check("C4 cao độ ngược hoặc bằng nhau", [why(1, { z0: "3.000", z1: "0.000" })[1], why(1, { z0: "3.000", z1: "3.000" })[1]], ["zorder", "zorder"]);
check("C5 chiều cao mâu thuẫn với cao độ", why(1, { z0: "0.000", z1: "3.000", h: "2900" })[1], "clash");
{
  // Trang 1:56,7 (20 mm/pt) có vùng 1:28,3 (10 mm/pt) ở [100, 100, 300, 300].
  const page = { ok: true, k: 20 };
  const zone = { ok: true, k: 10, n: 1, box: [100, 100, 300, 300] };
  const box = (...b) => ({ bbox: b });
  const seg = (...s) => ({ seg: s, bbox: [Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3])] });
  const bb = (r) => [Math.min(...r.map((p) => p[0])), Math.min(...r.map((p) => p[1])), Math.max(...r.map((p) => p[0])), Math.max(...r.map((p) => p[1]))];
  const ring = (r, ...holes) => ({ ring: r, holes, bbox: bb(r) });
  const path = (closed, ...p) => ({ path: p, closed, bbox: bb(p) });
  const sq = (a, b) => [[a, a], [b, a], [b, b], [a, b]];
  const at = (p, list = [page, zone]) => { const r = V.scaleFor(list, p); return r.why || r.k; };
  check("Z1 trong vùng, ngoài vùng, vắt qua ranh", [at(box(110, 110, 120, 120)), at(box(10, 10, 20, 20)), at(box(90, 110, 110, 120))], [10, 20, "zone"]);
  check("Z2 đúng mép vùng: bên trong là trong, bên ngoài là ngoài", [at(box(100, 100, 300, 300)), at(box(99.97, 100, 200, 200)), at(box(50, 100, 100, 200)), at(seg(100, 50, 100, 350)), at(seg(50, 100, 350, 100))], [10, 10, 20, 20, 20]);
  check("Z2b lệch vài phần trăm point do làm tròn: vẫn là chạm mép, không phải vắt; nét nằm đúng trên mép vùng thuộc về vùng", [at(seg(50, 100.03, 350, 100.03)), at(seg(100, 150, 100, 250))], [20, 10]);
  check("Z3 đoạn xiên: khung bao chạm vùng mà nét không đi qua thì là ngoài", [at(seg(50, 140, 140, 50)), at(box(50, 50, 140, 140)), at(seg(50, 250, 250, 50)), at(seg(50, 200, 400, 200)), at(seg(150, 150, 250, 250))], [20, "zone", "zone", "zone", 10]);
  check("Z4 sàn bao trùm vùng là vắt; khoét lỗ quanh vùng thì là ngoài; sàn chữ L ôm góc vùng là ngoài", [at(ring(sq(50, 350))), at(ring(sq(50, 350), sq(90, 310))), at(ring([[50, 50], [350, 50], [350, 90], [90, 90], [90, 350], [50, 350]])), at(ring(sq(120, 280)))], ["zone", 20, 20, 10]);
  check("Z4b chỉ cạnh khép của hình bao cắt góc vùng: vẫn là vắt", at(ring([[90, 200], [90, 90], [310, 90]])), "zone");
  check("Z5 vách khép kín: cạnh khép cũng tính", [at(path(false, [90, 200], [90, 90], [310, 90])), at(path(true, [90, 200], [90, 90], [310, 90])), at(path(false, [150, 150], [250, 150]))], [20, "zone", 10]);
  check("Z6 không có tỷ lệ chung: ngoài vùng thì nói rõ; không có gì; hai tỷ lệ chung", [at(box(10, 10, 20, 20), [zone]), at(box(10, 10, 20, 20), []), at(box(10, 10, 20, 20), [page, page, zone]), at(box(110, 110, 120, 120), [page, page, zone])], ["outzone", "scale", "scales", 10]);
  check("Z7 vùng hỏng thì hình trong đó không rơi về tỷ lệ chung", [at(box(110, 110, 120, 120), [page, { ...zone, ok: false }]), at(box(10, 10, 20, 20), [page, { ...zone, ok: false }]), at(box(10, 10, 20, 20), [page, { ...zone, box: [0, 0, 900, 900], ok: false, lost: true }]), at(box(110, 110, 120, 120), [page, zone, { box: [0, 0, 900, 900], n: 2, ok: false, lost: true }])], ["badzone", 20, "badzone", 10]);
  const two = { ...zone, n: 2, k: 5, box: [200, 200, 400, 400] };
  check("Z8 hai vùng chồng nhau: phần chung không đoán, phần riêng vẫn dùng được", [at(box(210, 210, 220, 220), [page, zone, two]), at(box(110, 110, 120, 120), [page, zone, two]), at(box(350, 350, 360, 360), [page, zone, two])], ["zone", 10, 5]);
  const tag = (pts, list) => V.setScale({ calc: "shape", h: "1000", pts }, list);
  const p1 = { ...box(110, 110, 120, 120), a: 100 };
  const p2 = { ...box(10, 10, 20, 20), a: 100 };
  const mix = tag([{ ...p1 }, { ...p2 }], [page, zone]);
  check("Z9 một tag có hình ở hai tỷ lệ: mỗi hình một tỷ lệ, (100 × 10² + 100 × 20²) mm² × 1 m", [mix.pts.map((p) => [p.k, p.z]), V.quantity(mix).mm3], [[[10, 1], [20, 0]], 50000000n]);
  const half = tag([{ ...p1 }, { ...box(90, 110, 110, 120), a: 100 }], [page, zone]);
  check("Z10 một hình vắt qua ranh thì cả tag chưa tính, không ra số thiếu", [V.quantity(half).state, V.quantity(half).why], ["no", "zone"]);
  const old = tag([{ ...p1 }], [page]);
  check("Z11 trang không có vùng: chỉ gắn ở tag như cũ", [old.k, old.kwhy, Object.keys(old.pts[0])], [20, undefined, ["bbox", "a"]]);
  const lost = (was, list) => { const x = tag([{ ...p1, was }], list); return [x.k, x.kwhy, x.pts[0].z]; };
  check("Z13 vùng đã ghi kèm hình không còn trong file: chưa tính, không về tỷ lệ chung; khoanh lại vùng thì tính lại được", [lost(1, [page]), lost(-1, [page]), lost(1, [{ ...zone, box: [400, 400, 500, 500] }, page]), lost(1, [page, zone]), lost(7, [page, zone])],
    [[undefined, "lost", 1], [undefined, "lost", -1], [undefined, "lost", 1], [10, undefined, 1], [10, undefined, 1]]);
  const again = V.setScale(mix, [page]);
  check("Z12 gắn lại tỷ lệ sau khi bỏ vùng: không giữ số cũ", V.quantity(again).mm3, 80000000n);
}
check("C6 chưa có tỷ lệ, nhiều tỷ lệ", [why(1, { calc: "shape", area: 9, h: "700" })[1], why(1, { calc: "shape", area: 9, h: "700", kwhy: "scales" })[1]], ["scale", "scales"]);
check("C7 chỉ một điểm không có diện tích thì cả tag không tính", why(2, { calc: "shape", area: [9, 0], k: 1, h: "700" })[1], "area");
check("C8 hình của tag bị dời", why(1, { calc: "shape", area: 9, k: 1, h: "700", moved: true })[1], "moved");
check("C9 số liệu hỏng trong file không ra số", [why(1, { sec: "22x40", h: "700" })[1], why(1, { h: "7e9" })[1], why(1, { calc: "xx" })[1]], ["bad", "bad", "bad"]);
check("C9b hai cao độ cách nhau quá 100 m là gõ nhầm", why(1, { z0: "-90.000", z1: "20.000" })[1], "tall");
check("C10 tag rỗng", why(0, { h: "700" })[1], "empty");

// ---- D. bảng: tổng của các dòng đã làm tròn, đã tính + chưa tính + không tính = tổng số ---------------------
const mix = [T(8, { z0: "-0.700", z1: "13.450" }), T(3, { name: "C-9", sec: "" }), T(2, { name: "P", calc: "none" }), T(5, { name: "C-2", size: "", sec: "50x50", h: "200" })];
check("D1 kiểm tổng", C.concrete(mix), { l: 9962 + 3, done: 13, left: 3, off: 2 }); // 5 × 0,0025 × 0,2 = 0,0025 → 0,003
check("D2 chưa ai yêu cầu tính thì không có khối lượng", C.concrete([T(2, { calc: "" }), T(1, { calc: "none" })]), null);
const halves = [1, 2, 3].map((i) => T(1, { name: "K" + i, sec: "50x50", h: "200" })); // mỗi dòng 0,0005 → 0,001
check("D3 làm tròn từng dòng rồi cộng: 3 × 0,001 (không phải 0,0015 → 0,002)", C.concrete(halves).l, 3);
check("D4 hai trang cùng thuộc tính nhập một dòng rồi mới làm tròn: 2 × 0,0005 = 0,001", C.summary([T(1, { sec: "50x50", h: "200" }), T(1, { page: 2, sec: "50x50", h: "200" })]).map((r) => [r.count, r.l, r.pages]), [[2, 1, [1, 2]]]);
check("D5 khác chiều cao là hai dòng", C.summary([T(1, { h: "3000" }), T(1, { page: 2, h: "3300" })]).map((r) => r.l), [264, 290]);
check("D6 một trang thiếu tỷ lệ không kéo dòng kia thành thiếu, cũng không bị giấu", C.summary([T(1, { calc: "shape", area: 20000, k: 10, h: "700" }), T(1, { calc: "shape", area: 20000, page: 2, h: "700", kwhy: "scale" })]).map((r) => [r.state, r.l]).sort(), [["no", null], ["ok", 1400]]);
const m = C.drawingTable(mix, 1, "all", same, { sep: ",", note: { rule: "slab", dev: [[1, 0.014]] } });
check("D7 bảng vẽ: hai cột cuối", [m.header.slice(-3), m.rows.map((r) => r.slice(-3)), m.foot.slice(-3)], [["Số lượng", "Cách tính", "Bê tông (m³)"], [["8", "220x400 mm × 14,15 m", "9,962"], ["5", "50x50 mm × 0,2 m", "0,003"], ["3", "", "chưa tính"], ["2", "", "–"]], ["18", "", "9,965"]]);
check("D7b chưa tính được dòng nào thì tổng không phải 0,000", C.drawingTable([T(3, { sec: "" })], 1, "all", same).foot.pop(), "chưa tính");
check("D8 mọi dòng đủ cột", new Set([m.header, m.foot, ...m.rows].map((r) => r.length)).size, 1);
check("D9 chú thích dưới bảng; tỷ lệ lệch chỉ nhắc khi có số dựa vào nó", m.notes, ["Chưa tính bê tông cho 3 cấu kiện.", "Bê tông làm tròn từng dòng đến 0,001 m³ rồi cộng.", "Bê tông cột tính đến mặt sàn, gồm cả phần nằm trong dầm."]);
const cap = (o) => T(1, { calc: "shape", area: 20000, k: 10, h: "700", ...o });
check("D10 …và có nhắc", C.drawingTable([cap()], 1, "all", same, { sep: ",", note: { rule: "", dev: [[1, -0.014]] } }).notes.pop(), "Tỷ lệ trang 1: đoạn kiểm lệch 1,40%.");
const sig = (tags, note) => C.tableSig(tags, 1, "all", note);
check("D11 bảng cũ đi khi đổi chiều cao, tỷ lệ, quy tắc; bảng không có m³ thì không quan tâm", [
  sig([cap()]) !== sig([cap({ h: "701" })]), sig([cap()]) !== sig([cap({ k: 10.01 })]), sig([cap()], { rule: "slab", dev: [] }) !== sig([cap()], { rule: "beam", dev: [] }),
  sig([T(1, { calc: "" })], { rule: "slab", dev: [] }) === sig([T(1, { calc: "" })], { rule: "beam", dev: [] }),
], [true, true, true, true]);

// ---- E. chia theo tầng --------------------------------------------------------------------------------------------
const L = V.parseLevels("Tầng 1 = 0\nTầng 2 = 3,9\nTầng 3 = 7,5").levels;
const F = (tags) => { const f = V.byFloor(tags, L, C.concrete(tags).l, (t) => C.tagKey(t.name)); return [f.rows.map((r) => [(r.below ? "<" : "") + r.floor, r.name, r.n, r.l]), f.diff]; };
// 0,088 × 8 = 0,704 m²: dưới T1 0,7 m → 0,4928; T1 3,9 → 2,7456; T2 3,6 → 2,5344; T3 5,95 → 4,1888. Cộng 9,9616.
check("E1 cột chạy suốt được cắt ở từng cao độ", F([T(8, { z0: "-0.700", z1: "13.450" })]), [[["<Tầng 1", "C-1", 8, 493], ["Tầng 1", "C-1", 8, 2746], ["Tầng 2", "C-1", 8, 2534], ["Tầng 3", "C-1", 8, 4189]], 0]);
check("E2 cột dừng ở tầng 2 thì tầng 3 không còn nó", F([T(8, { z0: "0.000", z1: "7.500" })])[0].map((r) => r[0]), ["Tầng 1", "Tầng 2"]);
check("E3 không có cao độ thì theo ô Tầng, nhập chung với tầng cùng tên", F([T(1, { h: "1000", floor: "Tầng 2" }), T(1, { page: 2, name: "C-2", h: "1000" })])[0], [["Tầng 2", "C-1", 1, 88], ["", "C-2", 1, 88]]);
// Mỗi tầng 0,0025 × 3,9/3,6 …: chia nhỏ rồi làm tròn thì tổng có thể lệch, phần lệch phải được nói ra.
const thin = [T(1, { sec: "50x50", z0: "3.700", z1: "4.100" })]; // 0,0025 × 0,4 = 0,001; mỗi nửa 0,0005 → 0,001
check("E3b tên tầng gõ hoa thường khác nhau vẫn là một tầng, kể cả khi chưa khai cao độ", [F([T(1, { h: "1000", floor: "tầng  2" }), T(1, { page: 2, h: "1000", floor: "Tầng 2" })])[0], V.byFloor([T(1, { h: "1000", floor: "Mái" }), T(1, { h: "1000", floor: "MÁI" })], [], 176, (t) => t.name).rows.map((r) => [r.floor, r.n])], [[["Tầng 2", "C-1", 2, 176]], [["Mái", 2]]]);
check("E3c cột tròn chia tầng cũng giữ π: hai nửa cộng lại đúng tổng", F([T(5, { sec: "D200", z0: "0.000", z1: "7.500" })]), [[["Tầng 1", "C-1", 5, 613], ["Tầng 2", "C-1", 5, 565]], 0]);
check("E4 chênh do làm tròn được nêu, không giấu", F(thin), [[["Tầng 1", "C-1", 1, 1], ["Tầng 2", "C-1", 1, 1]], -1]);
check("E5 chưa khai cao độ tầng thì không bịa ra tầng", V.byFloor([T(8, { z0: "0.000", z1: "7.500" })], [], 5280, (t) => t.name).rows.map((r) => [r.floor, r.l]), [["", 5280]]);

// ---- R. bê tông cột đến đáy dầm, theo khoản 5.4 Phụ lục VI TT 13/2021 (lựa chọn) ------------------------------------
const LB = V.parseLevels("Tầng 1 = 0; dầm 0\nTầng 2 = 3,9; dầm 450\nTầng 3 = 7,2 dầm 450 mm\nTầng 4 = 10,5m, dầm 450\nMái = 13,45; beam 450").levels;
const B = (n, m) => T(n, { levels: LB, rule: "beam", ...m });
const FB = (tags) => { const f = V.byFloor(tags, LB, C.concrete(tags).l, (t) => C.tagKey(t.name)); return [f.rows.map((r) => [(r.below ? "<" : "") + r.floor, r.l]), f.diff]; };
check("R1 dòng cao độ kèm chiều cao dầm", LB.map((l) => [l.name, l.z, l.d]), [["Tầng 1", 0, 0], ["Tầng 2", 3900, 450], ["Tầng 3", 7200, 450], ["Tầng 4", 10500, 450], ["Mái", 13450, 450]]);
check("R2 dầm gõ theo cm, âm, cao hơn tầng, quá 5 m", ["T2 = 3,9; dầm 45", "T2 = 3,9; dầm -450", "T1 = 0\nT2 = 3; dầm 3000", "T2 = 9; dầm 6000", "T2 = 3,9; dầm"].map((s) => { const r = V.parseLevels(s); return [!!r.bad, r.why]; }), [[true, "beam"], [true, undefined], [true, "beam"], [true, "beam"], [true, undefined]]);
check("R3 viết ra rồi đọc lại ra chính nó, cả tiếng Việt lẫn tiếng Anh", [["dầm", ","], ["beam", "."]].map(([w, s]) => V.parseLevels(LB.concat({ name: "Tum", z: 16000 }).map((x) => V.levelLine(x, w, s)).join("\n")).levels), [0, 1].map(() => LB.concat({ name: "Tum", z: 16000 })));
const c8 = B(8, { z0: "-0.700", z1: "13.450" });
check("R4 8 cột 220x400, trừ 4 dầm cao 450: 0,704 × (14,15 − 1,8) = 8,6944", l(c8), 8694);
check("R5 người đọc thấy phép trừ", C.explain(C.summary([c8])[0], same, ",", true), "8 × 220x400 mm × (14,15 − 1,8) m");
// 0,704 × 0,7 = 0,4928; × (3,9 − 0,45) = 2,4288; × (3,3 − 0,45) = 2,0064 (hai tầng); × (2,95 − 0,45) = 1,76
check("R6 dầm trừ vào tầng nằm dưới nó, các tầng cộng lại đúng tổng", FB([c8]), [[["<Tầng 1", 493], ["Tầng 1", 2429], ["Tầng 2", 2006], ["Tầng 3", 2006], ["Tầng 4", 1760]], 0]);
check("R7 cột bắt đầu từ mặt sàn thì không trừ dầm của chính sàn đó: 0,088 × (3,3 − 0,45) = 0,2508", l(B(1, { z0: "3.900", z1: "7.200" })), 251);
check("R8 chân cột nằm lưng chừng trong dầm: chỉ trừ phần đi qua, 0,088 × (3,5 − 0,2 − 0,45) = 0,2508", l(B(1, { z0: "3.700", z1: "7.200" })), 251);
check("R9 cột tròn giữ π: 10 × π × 0,2² × 2,85 = 3,58142", l(B(10, { sec: "D400", z0: "3.900", z1: "7.200" })), 3581);
check("R10 cột tính theo hình cũng trừ: 2 m² × 2,85 = 5,7", l(B(1, { calc: "shape", area: 20000, k: 10, z0: "3.900", z1: "7.200" })), 5700);
check("R11 nhập thẳng chiều cao thì đúng số đã gõ, kể cả kèm một cao độ", [l(B(1, { h: "3300" })), l(B(1, { h: "3300", z0: "3.900" }))], [290, 290]);
check("R12 hai cao độ kèm chiều cao khớp thì vẫn trừ, không thành lối đi vòng", l(B(1, { h: "3300", z0: "3.900", z1: "7.200" })), 251);
const half = V.parseLevels("T1 = 0; dầm 0\nT2 = 3,6\nT3 = 7,2\nT4 = 10,8; dầm 600").levels;
check("R13 tầng đi qua chưa khai dầm: nêu đích danh, không coi là 0", l(B(1, { levels: half, z0: "-1.000", z1: "10.800" })), "beam:T2, T3");
check("R13b tầng ở chân cột chưa khai dầm thì không hỏi: 0,088 × (3,6 − 0,45) = 0,2772", l(B(1, { levels: V.parseLevels("T1 = 0\nT2 = 3,6; dầm 450").levels, z0: "0.000", z1: "3.600" })), 277);
check("R14 đỉnh cột không trùng tầng nào, hoặc chưa khai tầng: không ra số", [l(B(1, { z0: "0.000", z1: "3.450" })), l(B(1, { levels: [], z0: "0.000", z1: "3.900" }))], ["top", "top"]);
check("R15 cả đoạn nằm trong dầm", l(B(1, { z0: "3.500", z1: "3.900" })), "inbeam");
check("R16 mỗi lý do đều có câu giải thích", ["beam:T2, T3", "top", "inbeam"].map((w) => C.whyText(w, same)), ["chưa khai chiều cao dầm ở T2, T3", "đỉnh cột hoặc vách không trùng tầng nào đã khai cao độ, nên không biết trừ sàn, dầm nào", "cả đoạn cột hoặc vách nằm trong sàn hoặc dầm"]);
const cap6 = B(6, { name: "ĐC-1", h: "700", z1: "" });
const beamNote = { rule: "beam", dev: [] };
check("R17 ghi chú dưới bảng nói đúng cái gì được trừ, cái gì không", C.noteText([c8, cap6, B(2, { name: "X", z0: "0.000", z1: "1.000" }), B(3, { name: "Y", calc: "unit", unit: "1" })], beamNote, same, ","), ["Bê tông cột tính đến đáy dầm: đã trừ chiều cao dầm ở từng tầng.", "6 cấu kiện nhập thẳng chiều cao: tính đúng số đã gõ, không trừ sàn, dầm."]);
check("R18 đổi chiều cao dầm thì bảng cũ phải dựng lại", C.tableSig([c8], 1, "all", beamNote) !== C.tableSig([{ ...c8, levels: LB.map((x) => ({ ...x, d: x.d && 400 })) }], 1, "all", beamNote), true);
{
  const x = C.tagExportTables([c8, cap6], { t: same, sep: ",", levels: LB, info: [] });
  check("R19 Excel: chiều cao đã trừ, nên diện tích × chiều cao = m³", x[0].rows.map((r) => [r[0], r[13], r[14], r[15], r[16], Math.round(r[12] * r[15] * 1000)]), [["C-1", -0.7, 13.45, 12.35, 8.694, 8694], ["ĐC-1", null, null, 0.7, 0.37, 370]]);
}

// ---- S. bê tông cột đến đáy sàn (mặc định): sàn tính đủ diện tích, dầm đo thông thủy ------------------------------------
{
  const LS = V.parseLevels("Tầng 1 = 0; sàn 0\nTầng 2 = 3,9; sàn 120; dầm 450\nTầng 3 = 7,2; dầm 450; sàn 120\nTầng 4 = 10,5; sàn 120 mm\nMái = 13,45; slab 120").levels;
  const U = (n, m) => T(n, { levels: LS, rule: "under", ...m });
  check("S1 sàn và dầm khai trên cùng dòng, thứ tự nào cũng được", LS.map((x) => [x.z, x.s, x.d]), [[0, 0, undefined], [3900, 120, 450], [7200, 120, 450], [10500, 120, undefined], [13450, 120, undefined]]);
  check("S2 viết ra rồi đọc lại ra chính nó", [["dầm", ",", "sàn"], ["beam", ".", "slab"]].map(([b, s, w]) => JSON.stringify(V.parseLevels(LS.map((x) => V.levelLine(x, b, s, w)).join("\n")).levels) === JSON.stringify(LS)), [true, true]);
  check("S3 sàn gõ theo cm, dày hơn tầng, khai hai lần; tên tầng có chữ sàn thì không nhầm", ["T2 = 3; sàn 12", "T1 = 0\nT2 = 3; sàn 3000", "T2 = 3; sàn 120; sàn 150", "Sàn 2 = 3,6"].map((s) => { const r = V.parseLevels(s); return r.bad ? r.why : r.levels[0]; }), ["slab", "beam", "slab", { name: "Sàn 2", z: 3600 }]);
  const c = U(8, { z0: "0.000", z1: "13.450" });
  check("S4 như bảng bóc tay: 0,704 × (13,45 − 0,12 × 4) = 9,13088", l(c), 9131);
  check("S5 người đọc thấy phép trừ", C.explain(C.summary([c])[0], same, ",", true), "8 × 220x400 mm × (13,45 − 0,48) m");
  // 0,704 × (3,9 − 0,12) = 2,66112; × (3,3 − 0,12) = 2,23872 (hai tầng); × (2,95 − 0,12) = 1,99232
  check("S6 sàn trừ vào tầng nằm dưới nó", (() => { const f = V.byFloor([c], LS, 9131, (t) => t.name); return [f.rows.map((r) => r.l), f.diff]; })(), [[2661, 2239, 2239, 1992], 0]);
  check("S7 chưa khai chiều dày sàn thì nêu đích danh, dù đã khai dầm", [l(U(1, { levels: LB, z0: "0.000", z1: "7.200" })), C.whyText("slab:T2", same)], ["slab:Tầng 2, Tầng 3", "chưa khai chiều dày sàn ở T2"]);
  check("S8 cột rộng hơn dầm không bị sót: 0,16 × (3,3 − 0,12) = 0,5088", l(U(1, { sec: "400x400", z0: "3.900", z1: "7.200" })), 509);
  check("S9 ghi chú dưới bảng", C.noteText([c, cap6], { rule: "under", dev: [] }, same, ","), ["Bê tông cột tính đến đáy sàn: đã trừ chiều dày sàn ở từng tầng.", "6 cấu kiện nhập thẳng chiều cao: tính đúng số đã gõ, không trừ sàn, dầm."]);
  check("S10 đổi quy tắc thì bảng cũ phải dựng lại", C.tableSig([c], 1, "all", { rule: "under", dev: [] }) !== C.tableSig([{ ...c, rule: "beam", levels: LS.map((x) => ({ ...x, d: 120 })) }], 1, "all", { rule: "beam", dev: [] }), true);
}

// ---- F. tỷ lệ và bắt điểm ----------------------------------------------------------------------------------------------
check("F1 200 pt = 7200 mm, đoạn kiểm 100 pt = 3600", V.scaleOf([0, 0, 200, 0], 7200, [0, 0, 0, 100], 3600).k, 36);
check("F2 …không lệch, tỷ lệ 1:102", (({ dev, ratio }) => [dev, Math.round(ratio)])(V.scaleOf([0, 0, 200, 0], 7200, [0, 0, 0, 100], 3600)), [0, 102]);
check("F3 bản vẽ bị kéo 2% theo chiều dọc", Math.round(V.scaleOf([0, 0, 200, 0], 7200, [0, 0, 0, 102], 3600).dev * 1e6), 20000);
check("F4 đoạn ngắn, cùng một đoạn (kể cả bấm ngược), số hỏng", [V.scaleOf([0, 0, 5, 0], 1, [0, 0, 0, 100], 1).why, V.scaleOf([0, 0, 200, 0], 1, [0, 0, 200, 0.5], 1).why, V.scaleOf([0, 0, 200, 0], 1, [200, 0, 0, 0], 1).why, V.scaleOf([0, 0, 200, 0], 0, [0, 0, 0, 100], 1).why, V.scaleOf([0, 0, NaN, 0], 1, [0, 0, 0, 100], 1).why], ["short", "same", "same", "bad", "bad"]);
check("F5 bắt điểm gần nhất, trong bán kính", [V.snap([0, 0, 10, 10, 12, 10], 11.4, 10, 5), V.snap([0, 0, 10, 10], 30, 30, 5), V.snap([], 1, 1, 5)], [[12, 10], null, null]);

const two = [618.3, 299.7, 618.6, 296.4, 618.3, 299.9]; // góc đài thật: hai đầu nét cách nhau 3,3 pt, điểm thứ ba gần như trùng
check("F5b đầu nét theo lớp CAD: gộp theo tên ngắn, không phân biệt hoa thường, điểm chung hai lớp thì có ở cả hai", V.byLayer({ ends: [0, 1, 10, 11, 20, 21], layers: { "X|KT-Tuong": [0, 1], "X|B1$0$KT-TUONG": [1, 2], "KT-Hatch": [1], "0": [2] } }), [{ name: "0", ends: [20, 21], lines: [] }, { name: "KT-Hatch", ends: [10, 11], lines: [] }, { name: "KT-Tuong", ends: [0, 1, 10, 11, 20, 21], lines: [] }]);
check("F5c sidecar cũ, bản vẽ không có lớp", [V.byLayer({ ends: [0, 0] }), V.byLayer({ ends: [], layers: {} })], [[], []]);
check("F5d lớp kèm đoạn của chính nó, gộp theo tên ngắn; đoạn nối hai điểm của lớp mà thuộc lớp khác thì không lẫn vào", V.byLayer({ ends: [0, 0, 10, 0, 10, 10], segs: [0, 0, 10, 0, 10, 0, 10, 10, 10, 10, 0, 0], layers: { "X|KT-Tuong": [0, 1], "KT-TUONG": [1, 2], "KT-Hatch": [0, 2] }, seg_layers: { "X|KT-Tuong": [0], "KT-TUONG": [0, 1], "KT-Hatch": [2] } }).map((l) => [l.name, l.lines]), [["KT-Hatch", [10, 10, 0, 0]], ["KT-Tuong", [0, 0, 10, 0, 10, 0, 10, 10]]]);
check("F5e sidecar cũ không gửi đoạn: vẫn có lớp, không lỗi", V.byLayer({ ends: [0, 0], layers: { A: [0] } }), [{ name: "A", ends: [0, 0], lines: [] }]);
check("F6 hai đầu nét sát nhau: không chọn hộ", V.snap(two, 619.1, 297.9, 8, 2), "many");
check("F7 bấm sát hơn, hoặc phóng to (khoảng mơ hồ nhỏ lại), thì chọn được", [V.snap(two, 618.3, 299.6, 8, 2), V.snap(two, 618.5, 299.0, 3, 0.5)], [[618.3, 299.7], [618.3, 299.7]]);

// Giao điểm hai nét (BI-161). Nét ngang y = 50 cắt nét dọc x = 50; mọi đầu nét đều ở xa.
const plus = [0, 50, 100, 50, 50, 0, 50, 100];
check("F8 bắt giao điểm khi không có đầu nét nào gần", [V.snap(plus, 51, 49, 4, 0.33, plus), V.snap(plus, 51, 49, 4, 0.33), V.snap(plus, 51, 49, 4, 0.33, [])], [[50, 50], null, null]);
check("F8b ngoài bán kính thì không bắt, dù nét chạy sát con trỏ", [V.snap(plus, 54, 50, 3, 0.33, plus), V.snap(plus, 53, 53, 4, 0.33, plus)], [null, null]);
check("F9 điểm nào gần hơn thì thắng: giao điểm không bị kéo sang đầu nét bên cạnh, và ngược lại", [V.snap([...plus, 53, 50], 50.4, 50, 4, 0.33, plus), V.snap([...plus, 53, 50], 52.6, 50, 4, 0.33, plus)], [[50, 50], [53, 50]]);
check("F10 giao điểm và đầu nét gần ngang nhau: không chọn hộ", [V.snap([...plus, 53, 50], 51.4, 50, 4, 0.33, plus), V.snap([...plus, 53, 50], 51.6, 50, 4, 0.33, plus)], ["many", "many"]);
const twin = [...plus, 53, 0, 53, 100]; // nét dọc thứ hai cách 3 pt
check("F10b hai giao điểm sát nhau cũng vậy; bấm sát một cái thì chọn được", [V.snap(twin, 51.5, 50, 4, 0.33, twin), V.snap(twin, 50.2, 50, 4, 0.33, twin)], ["many", [50, 50]]);
check("F10c điểm thứ hai nằm ngay ngoài bán kính vẫn gây mơ hồ, như hai đầu nét", [V.snap([...plus, 57.9, 50], 54.05, 50, 4, 0.33, plus), V.snap([50, 50, 57.9, 50], 54.05, 50, 4, 0.33), V.snap(twin.map((v) => (v === 53 ? 58.2 : v)), 54.05, 50, 4.1, 0.33, twin.map((v) => (v === 53 ? 58.2 : v)))], ["many", "many", "many"]);
const corner = [0, 50, 100, 50, 50, 50.2, 50, 100]; // đầu nét dọc hụt 0,2 pt so với mép ngang
check("F11 chỗ đã có đầu nét thì kết quả y như khi chưa có giao điểm", [[50.1, 50], [49, 51], [52, 48]].map(([x, y]) => V.snap([...corner, 50, 49.9], x, y, 4, 0.33, [...corner, 50, 40, 50, 60])), [[50.1, 50], [49, 51], [52, 48]].map(([x, y]) => V.snap([...corner, 50, 49.9], x, y, 4, 0.33)));
check("F11b đầu nét ngay ngoài bán kính vẫn thay cho giao điểm trùng nó: không bắt gì, như trước", V.snap([54.4, 50], 50, 50, 4, 0.33, [53.95, 0, 53.95, 100, 0, 50, 100, 50]), null);
check("F12 nét không chạm nhau, nét gần song song (dưới 10°), nét vẽ chồng hai lần: không có giao điểm", [V.snap([], 50, 50, 4, 0.33, [0, 50, 100, 50, 50, 51, 50, 100]), V.snap([], 50, 50, 4, 0.33, [0, 50, 100, 50, 0, 45, 100, 55]), V.snap([], 50, 50, 4, 0.33, [0, 50, 100, 50, 100, 50, 0, 50])], [null, null, null]);
check("F13 nét xiên: giao điểm tính đúng, ba nét cùng qua một điểm là một điểm", [V.snap([], 21, 19, 4, 0.33, [0, 0, 60, 60, 0, 40, 40, 0]), V.snap([], 21, 19, 4, 0.33, [0, 0, 60, 60, 0, 40, 40, 0, 20, 0, 20, 90])], [[20, 20], [20, 20]]);

// ---- G. đọc được bằng máy tính bỏ túi --------------------------------------------------------------------------------------
const ex = (t) => { const r = C.summary([t])[0]; return C.explain(r, same, ",", true) + " = " + V.m3Text(r.l, ","); };
check("G1 tiết diện", ex(T(8, { z0: "-0.700", z1: "13.450" })), "8 × 220x400 mm × 14,15 m = 9,962");
check("G2 hình", ex(T(2, { calc: "shape", area: [16451.4, 16450.9], k: 10, h: "700" })), "tổng 3,29023 m² × 0,7 m = 2,303"); // 3,29023 × 0,7 = 2,303161
check("G3 diện tích gõ tay, thể tích một cái", [ex(T(2, { sec: "1.65m2", h: "700" })), ex(T(3, { calc: "unit", unit: "1.25" }))], ["2 × 1,65 m² × 0,7 m = 2,310", "3 × 1,25 m³ = 3,750"]);
check("G4 số luôn đủ ba số lẻ", [0, 5, 1000, 12345, -1].map((v) => V.m3Text(v, ",")), ["0,000", "0,005", "1,000", "12,345", "-0,001"]);

// ---- H. Excel ------------------------------------------------------------------------------------------------------------------
const X = C.tagExportTables(mix, { t: same, sep: ",", levels: L, info: [] });
const col = (t, name) => t.header.indexOf(name);
check("H1 tổng nằm đúng hai cột Số lượng và Bê tông", X[0].sum_cols, [col(X[0], "Số lượng"), col(X[0], "Bê tông (m³)")]);
check("H2 cộng cột Bê tông trong Excel = số trên màn hình", Math.round(X[0].rows.reduce((s, r) => s + (r[16] || 0), 0) * 1000), C.concrete(mix).l);
check("H3 dòng chưa tính: ô m³ TRỐNG chứ không phải 0, và có lý do", X[0].rows.filter((r) => r[0] === "C-9").map((r) => [r[16], r[17]]), [[null, "chưa nhập tiết diện"]]);
check("H4 diện tích × chiều cao = m³ của dòng", X[0].rows.filter((r) => r[16] != null).map((r) => V.litres(BigInt(Math.round(r[12] * 1e6)) * BigInt(Math.round(r[15] * 1000)))), X[0].rows.filter((r) => r[16] != null).map((r) => Math.round(r[16] * 1000)));
check("H5 bảng theo tầng cộng lại đúng tổng", [X[2].name, Math.round(X[2].rows.reduce((s, r) => s + r[4], 0) * 1000)], ["Bê tông theo tầng", C.concrete(mix).l]);
check("H5c bảng theo tầng nói rõ còn bao nhiêu cấu kiện chưa có trong đó", X[2].rows[X[2].rows.length - 1], ["Chưa tính được, không có trong bảng này", "", "", 3, null]);
check("H5b chênh do làm tròn thành một dòng, nên tổng vẫn bằng bảng tổng hợp", C.tagExportTables(thin, { t: same, sep: ",", levels: L, info: [] })[2].rows.map((r) => [r[0], r[4]]), [["Tầng 1", 0.001], ["Tầng 2", 0.001], ["Chênh do làm tròn", -0.001]]);
check("H6 mọi dòng đủ cột", X.slice(0, 3).map((t) => t.rows.every((r) => r.length === t.header.length)), [true, true, true]);
check("H6b tổng diện tích của cột tròn: 5 × π × 0,1² = 0,157080 m²", C.tagExportTables([T(5, { sec: "D200", h: "12500" })], { t: same })[0].rows[0][12], 0.15708);
check("H7 không yêu cầu bê tông thì file như cũ", C.tagExportTables([T(2, { calc: "" })], { t: same }).map((t) => [t.name, t.header.length, t.sum_cols]), [["Tổng hợp", 11, undefined], ["Chi tiết", 7, undefined], ["Ghi chú", 2, undefined]]);

// ---- I. đi qua các bước lưu và sửa tag của đợt 2 ----------------------------------------------------------------------------------
const shapeItems = C.countShapes([{ page: 1, shapes: [{ bbox: [0, 0, 10, 20], w: 10, h: 20, area: 188.4, perim: 60 }] }], [{ id: "s1", name: "ĐC-4", shape: { w: 10, h: 20, area: 188.4 } }], 0.02);
const fresh = C.rowsToTags(C.buildRows(shapeItems, null), shapeItems, true);
check("I1 diện tích hình đi theo điểm", fresh[0].pts, [{ bbox: [0, 0, 10, 20], src: "shape", a: 188.4 }]);
const manual = { ...T(0), id: "m", name: "ĐC-4", size: "", pts: [{ bbox: [2, 5, 12, 15], src: "manual" }] };
const plan = C.planSave(fresh, [manual], "add");
check("I2 điểm đặt tay được bổ sung diện tích, không thành hai điểm", plan.changes.map((c) => c.tag.pts), [[{ bbox: [2, 5, 12, 15], src: "manual", a: 188.4 }]]);
check("I3 đổi tên mẫu rồi lưu lại: ô bê tông đi theo", (({ calc, sec, h }) => [calc, sec, h])(C.planSave([{ ...fresh[0], name: "ĐC-5" }], [{ ...T(0), name: "ĐC-4", size: "", h: "700", pts: fresh[0].pts }], "add").changes.find((c) => !c.target).tag), ["sec", "220x400", "700"]);
check("I4 gộp hai tag khác cách tính: nói giá trị bị bỏ", C.planPatch([{ ...T(1), id: "a" }, { ...T(1), id: "b", name: "C-2", calc: "unit", pts: pts(2).slice(1) }], ["b"], { name: "C-1" }).lost, ["calc:unit"]);

// ---- K. đếm lại bằng hình khác, gộp tag: lượt soát độc lập tìm ra, m³ sai mà không báo ---------------------------------------
const sq = (side, x = 100) => ({ bbox: [x - side / 2, 100 - side / 2, x + side / 2, 100 + side / 2], src: "shape", a: side * side });
const S1 = (name, p, more) => ({ ...T(0), size: "", calc: "shape", sec: "", h: "700", k: 10, id: name, name, pts: p, ...more });
const F1 = (name, p) => ({ page: 1, name, size: "", pts: p });
const after = (pl, old) => old.filter((t) => !pl.changes.some((c) => c.target === t)).concat(pl.changes.map((c) => c.tag)).filter((t) => t.pts.length);
{
  const old = [S1("ĐC-1", [sq(120)])];
  const p = C.planSave([F1("ĐC-1", [sq(100)])], old, "add");
  check("K1 đếm lại bằng viền đài thay cho viền lót: lấy hình mới, 0,700 chứ không giữ 1,008, và phải hỏi", [p.resized, p.added, C.concrete(after(p, old)).l, tagN(after(p, old))], [1, 0, 700, 1]);
  const again = C.planSave([F1("ĐC-1", [sq(100)])], after(p, old), "add");
  check("K2 lưu lại lần nữa: không còn gì để đổi", [again.resized, again.changes.length], [0, 0]);
  check("K3 hai hình lồng nhau cùng tên trong một lần đếm: không chọn hộ", [C.planSave([F1("ĐC-1", [sq(120)]), F1("ĐC-1", [sq(100)])], [], "add").nested, p.nested], [["ĐC-1"], []]);
}
{
  const cap = [S1("ĐC-1", [sq(120)])];
  const p = C.planSave([F1("C-1", [sq(20)])], cap, "add");
  check("K4 cột đúng tâm đài: giữ cả hai, không bắt chuyển", [p.moved.n, after(p, cap).map((t) => [t.name, t.pts.length])], [0, [["ĐC-1", 1], ["C-1", 1]]]);
  check("K5 …nhưng có hỏi, vì viền lót đặt tên khác cũng trông y như vậy", C.doubled([F1("C-1", [sq(20)])], after(p, cap)), { n: 1, names: ["ĐC-1"] });
  check("K6 cùng một hình, đổi tên thì vẫn là chuyển", C.planSave([F1("ĐC-9", [sq(120)])], cap, "add").moved.n, 1);
}
{
  const old = [S1("M1", [sq(20)], { h: "500", floor: "T1" }), S1("M2", [sq(20, 300)], { h: "1200", floor: "T1" })];
  const p = C.planSave([F1("M", [sq(20), sq(20, 300)])], old, "add");
  const made = p.changes.find((c) => !c.target).tag;
  check("K7 hai tag khác chiều cao nhập vào mã mới: để trống và liệt kê, không lấy của tag đầu", [made.h, made.floor, made.calc, p.moved.lost, C.concrete(after(p, old))], ["", "T1", "shape", ["500", "1200"], { l: 0, done: 0, left: 2, off: 0 }]);
  const into = [S1("M", [sq(20, 600)], { h: "500" }), old[1]];
  check("K8 nhập vào tag có sẵn: nói chiều cao bị bỏ", C.planSave([F1("M", [sq(20, 300)])], into, "add").moved.lost, ["T1", "1200"]);
}
function tagN(list) { return C.tagTotal(list); }

console.log(`takeoff-volume: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
