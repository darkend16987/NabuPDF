"use strict";

// Lưới cho sàn vẽ tay (BI-154): takeoff-area.js, và đường đi của nó qua takeoff-volume.js, takeoff-core.js, takeoff-store.js.
//
// Đáp án TÍNH TAY, ghi phép tính cạnh số. Hình trong test tự dựng.
//
// Chạy: node desktop/test/takeoff-area.test.js   (hoặc: npm run test:takeoff)

const { PDFDocument, PDFName, PDFHexString, degrees } = require("pdf-lib");
const A = require("../renderer/takeoff-area.js");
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
const R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const spin = (r, deg, dx = 0, dy = 0) => { const t = (deg * Math.PI) / 180; return r.map(([x, y]) => [x * Math.cos(t) - y * Math.sin(t) + dx, x * Math.sin(t) + y * Math.cos(t) + dy]); };
const U = [[0, 0], [90, 0], [90, 60], [60, 60], [60, 20], [30, 20], [30, 60], [0, 60]]; // chữ U: 90×60 − 30×40 = 4200

// ---- A. hình học ------------------------------------------------------------------------------------------------
check("A1 diện tích, chu vi chữ U, vẽ xuôi hay ngược", [U, U.slice().reverse()].map((r) => [A.area(r), A.perimeter(r)]), [[4200, 380], [4200, 380]]);
check("A2 hình hợp lệ, cả hình lõm và hình có đỉnh thẳng hàng", [R(0, 0, 10, 10), U, [[0, 0], [5, 0], [10, 0], [10, 10], [0, 10]]].map((r) => A.simple(r)), [true, true, true]);
check("A3 số 8, tự chạm đỉnh vào cạnh, gập đôi, hai điểm trùng, hai đỉnh, quá nhỏ", [
  [[0, 0], [10, 10], [10, 0], [0, 10]], [[0, 0], [20, 0], [20, 10], [10, 0], [0, 10]], [[0, 0], [20, 0], [10, 0], [10, 10]],
  [[0, 0], [10, 0], [10, 0], [10, 10], [0, 10]], [[0, 0], [10, 0]], R(0, 0, 0.5, 0.5),
].map((r) => A.simple(r)), Array(6).fill(false));
check("A3c cạnh ngắn hơn 0,05 pt là hai cú bấm trùng nhau", A.simple([[0, 0], [10, 0], [10.03, 0], [10, 10], [0, 10]]), false);
check("A3b hai cạnh song song chồng lên nhau một phần cũng là tự chạm", A.simple([[0, 0], [30, 0], [30, 10], [20, 10], [20, 0], [10, 0], [10, 10], [0, 10]]), false);
check("A4 phần chung: chồng góc 5×5, chữ U với thanh ngang (hai khúc 30×10), rời nhau, chung cạnh", [
  A.overlap(R(0, 0, 10, 10), R(5, 5, 15, 15)), A.overlap(U, R(-10, 30, 100, 40)), A.overlap(U, R(31, 21, 59, 59)), A.overlap(R(0, 0, 10, 10), R(10, 0, 20, 10)),
].map((v) => Math.round(v * 1e9) / 1e9), [25, 600, 0, 0]);
check("A4b xoay cả hai hình thì phần chung không đổi", [17, 90, 133].every((d) => near(A.overlap(spin(U, d, 300, 200), spin(R(-10, 30, 100, 40), d, 300, 200)), 600, 1e-6)), true);
check("A4c hai hình lõm: U với U dịch (15, 10)", A.overlap(U, U.map(([x, y]) => [x + 15, y + 10])), 75 * 50 - 30 * 40 - 30 * 30 + 15 * 30); // khung chung 75×50, trừ hai khe lõm, bù phần hai khe chồng nhau
check("A5 quan hệ hai hình", [
  A.relation(R(2, 2, 8, 8), R(0, 0, 10, 10)), A.relation(R(0, 0, 10, 10), R(2, 2, 8, 8)), A.relation(R(0, 0, 10, 10), R(10, 0, 20, 10)),
  A.relation(R(0, 0, 10, 10), R(5, 5, 15, 15)), A.relation(R(0, 0, 10, 10), R(0, 0, 10, 10).reverse()), A.relation(R(0, 0, 5, 10), R(0, 0, 10, 10)), A.relation(R(32, 25, 58, 58), U),
], ["in", "around", "apart", "cross", "same", "in", "apart"]);
check("A5b lệch 0,02 pt do làm tròn thì vẫn là chung cạnh; lệch 1 pt trên cạnh dài 100 thì không", [A.relation(R(0, 0, 100, 100), R(99.98, 0, 200, 100)), A.relation(R(0, 0, 100, 100), R(88, 0, 200, 100))], ["apart", "cross"]);
check("A5c chồng 0,3 pt suốt cạnh 100 pt là chồng thật, không phải làm tròn", A.relation(R(0, 0, 100, 100), R(99.7, 0, 200, 100)), "cross");
const reg = [A.region(R(0, 0, 100, 100), [R(10, 10, 40, 40)])];
check("A6 hình vừa khép là lỗ, vùng mới, mảng sàn trong ô thông tầng, hay phải vẽ lại", [
  A.place(R(50, 50, 60, 60), reg), A.place(R(100, 0, 150, 100), reg), A.place(R(20, 20, 30, 30), reg), A.place(R(30, 30, 60, 60), reg), A.place(R(90, 50, 110, 60), reg),
  A.place(R(-5, -5, 105, 105), reg), A.place(R(10, 10, 40, 40), reg), A.place(R(40, 10, 60, 40), reg),
], [{ hole: 0 }, { region: true }, { region: true }, { why: "cross" }, { why: "cross" }, { why: "around" }, { why: "same" }, { hole: 0 }]);
check("A7 bắt vào cạnh hình đã vẽ: gần nhất, trong bán kính", [A.onEdge([R(0, 0, 100, 100)], 103, 50, 5), A.onEdge([R(0, 0, 100, 100)], 108, 50, 5), A.onEdge([], 0, 0, 5)], [[100, 50], null, null]);
check("A7b hai hình cùng trong bán kính thì lấy cạnh gần hơn, thứ tự nào cũng vậy", [[R(0, 0, 100, 100), R(106, 0, 200, 100)], [R(106, 0, 200, 100), R(0, 0, 100, 100)]].map((r) => A.onEdge(r, 102, 50, 5)), [[100, 50], [100, 50]]);

// Lượt soát độc lập tìm ra: hai hình có cạnh thẳng hàng mà tọa độ lẻ thì phần chung từng mất cả một góc.
const X1 = [[[0, 102.05], [102.05, 102.05], [102.05, 0], [0, 0]], [[102.05, 81.64], [81.64, 81.64], [81.64, 20.41], [102.05, 20.41]]];
const X2 = [[[85.038, 0], [170.076, 0], [170.076, 85.038], [85.038, 85.038]], [[56.692, 141.73], [113.384, 141.73], [113.384, 28.346], [56.692, 28.346]]];
const X3 = [[[28.346, 42.52], [56.693, 42.52], [56.693, 56.693], [28.346, 56.693]], [[14.173, 70.866], [56.693, 70.866], [56.693, 28.346], [14.173, 28.346]]];
check("A8 cạnh thẳng hàng, tọa độ lẻ: quan hệ đúng theo cả hai chiều", [X1, X2, X3].map(([a, b]) => [A.relation(a, b), A.relation(b, a)]), [["around", "in"], ["cross", "cross"], ["in", "around"]]);
{
  // Đối chiếu với phép tính khác hẳn: chữ nhật giao chữ nhật = tích hai khoảng chung. Tọa độ trên lưới để cạnh thẳng hàng thật nhiều.
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const box = () => { const x = rnd(9), y = rnd(9), u = [x, y, x + 1 + rnd(6), y + 1 + rnd(6)].map((v) => v * 14.1732283); const r = R(...u); const k = rnd(4); const q = r.slice(k).concat(r.slice(0, k)); return [u, rnd(2) ? q : q.reverse()]; };
  let worst = 0;
  for (let i = 0; i < 40000; i++) {
    const [[a, ra], [b, rb]] = [box(), box()];
    const want = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    worst = Math.max(worst, Math.abs(A.overlap(ra, rb) - want));
  }
  check("A8b 40.000 cặp chữ nhật trên lưới: phần chung đúng tới 1e-6 pt²", worst < 1e-6 || worst, true);
}

// ---- B. m³ ------------------------------------------------------------------------------------------------------
const K = 25.4 / 72 * 100; // mm thật trên một point ở tỷ lệ 1:100
const mm = (x0, y0, x1, y1) => R(x0 / K, y0 / K, x1 / K, y1 / K); // hình cho theo mm thật
const slab = (pts, m) => ({ id: "s" + Math.random(), page: 1, kind: "slab", name: "S1", size: "", cat: "Sàn", floor: "Tầng 2", zone: "", mat: "", note: "", sched: null, calc: "shape", sec: "", unit: "", h: "120", z0: "", z1: "", color: "#2563eb", k: K, pts, ...m });
const n1 = (tags) => A.nest(tags).map((t) => { const q = V.quantity(t); return q.state === "ok" ? V.litres(q.mm3) : q.why; });
// Số của bảng bóc tay: sàn 13,5 × 5,48 = 73,98; ô thang 3,53 × 2,265 = 7,99545; lỗ kỹ thuật 1,115 × 0,185 = 0,206275 m²
const t2 = () => A.region(mm(0, 0, 5480, 13500), [mm(220, 5000, 220 + 2265, 5000 + 3530), mm(5000, 5200, 5000 + 185, 5200 + 1115)]);
check("B1 (73,98 − 7,99545 − 0,206275) × 0,12 = 7,893393", n1([slab([t2()])]), [7893]);
check("B1b diện tích từng phần đúng tới mm²", A.parts(t2(), K), { out: 73980000, holes: [7995450, 206275], subs: [], net: 65778275 });
check("B2 thiếu chiều dày, thiếu tỷ lệ, hình bị dời, cách tính khác", n1([slab([t2()], { h: "" }), slab([t2()], { k: undefined, kwhy: "scale", floor: "3" }), slab([t2()], { moved: true, floor: "4" }), slab([t2()], { calc: "sec", sec: "220x400", floor: "5" })]), ["h", "scale", "moved", "calc"]);
// Sàn chính 10 × 10 dày 120; sàn dày 200 rộng 2 × 3 nằm trong: (100 − 6) × 0,12 = 11,28 và 6 × 0,2 = 1,2
const big = (m) => slab([A.region(mm(0, 0, 10000, 10000), [mm(7000, 7000, 9000, 9000)])], m);
const kid = (m) => slab([A.region(mm(1000, 1000, 3000, 4000), [])], { name: "S2", h: "200", ...m });
check("B3 sàn dày khác nằm trong: tự trừ khỏi sàn chính (100 − 4 − 6) × 0,12 = 10,8", n1([big(), kid()]), [10800, 1200]);
check("B3b đổi thứ tự cũng vậy; tên tầng khác hoa thường vẫn là một tầng", n1([kid({ floor: "tầng  2" }), big()]), [1200, 10800]);
{
  const t = [big(), kid()];
  n1(t);
  check("B3c tính lại nhiều lần không trừ dồn", n1(t), [10800, 1200]);
}
check("B3d hai kiểu gạch trong tên tầng là một tầng", n1([big({ floor: "Tầng 1–2" }), kid({ floor: "Tầng 1-2" })]), [10800, 1200]);
check("B3e một bên để trống tầng: không đoán, cả hai báo ra; nằm trong lỗ hoặc rời nhau thì không sao", [n1([big(), kid({ floor: "" })]), n1([big(), slab([A.region(mm(7500, 7500, 8500, 8500), [])], { floor: "", name: "S3" })]), n1([big(), slab([A.region(mm(10000, 0, 11000, 1000), [])], { floor: "", name: "S3" })])], [["floor", "floor"], [11520, 120], [11520, 120]]);
check("B5b sàn khác lấp vừa khít một lỗ: 96 × 0,12 và 4 × 0,2", n1([big(), slab([A.region(mm(7000, 7000, 9000, 9000), [])], { name: "S3", h: "200" })]), [11520, 800]);
check("B6b hai sàn con chồng nhau thì sàn mẹ cũng không ra số", n1([big(), kid(), kid({ name: "S5" })]), ["cross", "cross", "cross"]);
check("B4 khác tầng, khác trang thì không liên quan: 96 × 0,12 = 11,52", [n1([big(), kid({ floor: "Tầng 3" })]), n1([big(), kid({ page: 2 })])], [[11520, 1200], [11520, 1200]]);
check("B5 mảng sàn trong ô thông tầng: sàn chính không bị trừ thêm", n1([big(), slab([A.region(mm(7500, 7500, 8500, 8500), [])], { name: "S3" })]), [11520, 120]);
check("B6 chồng một phần, hoặc vẽ trùng hai lần: cả hai báo ra", [n1([big(), slab([A.region(mm(9000, 0, 12000, 5000), [])], { name: "S4" })]), n1([kid(), kid({ name: "S5" })]), n1([big(), slab([A.region(mm(6000, 6000, 8000, 8000), [])], { name: "S6" })])], [["cross", "cross"], ["cross", "cross"], ["cross", "cross"]]);
// Ba lớp lồng nhau: 100 − 4 − 6 = 90; 6 − 1 = 5; 1
check("B7 ba lớp lồng nhau: mỗi lớp chỉ trừ lớp ngay trong nó", n1([big(), slab([A.region(mm(1500, 1500, 2500, 2500), [])], { name: "S7", h: "100" }), kid()]), [10800, 100, 1000]);
// Sàn nhỏ có lỗ, trong lỗ lại có mảng sàn: sàn chính trừ một lần duy nhất phần 2×3
check("B8 mảng nằm trong lỗ của sàn nhỏ không bị sàn chính trừ lần nữa", n1([big(), slab([A.region(mm(1000, 1000, 3000, 4000), [mm(1500, 1500, 2500, 3500)])], { name: "S2", h: "200" }), slab([A.region(mm(1600, 1600, 2400, 2400), [])], { name: "S8", h: "100" })]), [10800, 800, 64]);
check("B9 hai sàn kề nhau chung cạnh: không trùng, không hở", n1([slab([A.region(mm(0, 0, 4000, 5000), [])]), slab([A.region(mm(4000, 0, 9000, 5000), [])], { name: "S9" })]), [2400, 3000]);
check("B10 sàn khai hai cao độ thì không tự trừ chính nó: 100 − 4 = 96 × 0,12", n1([big({ h: "", z0: "3.480", z1: "3.600", rule: "under", levels: [{ name: "T2", z: 3600, s: 120 }] })]), [11520]);

// ---- C. bảng, Excel, luật trùng tag -------------------------------------------------------------------------------
const col = { id: "c", page: 1, kind: "", name: "C-1", size: "22x40", cat: "Cột", floor: "", zone: "", mat: "", note: "", sched: null, calc: "sec", sec: "220x400", unit: "", h: "", z0: "0.000", z1: "3.600", color: "#e11d48", pts: [{ bbox: [20, 20, 26, 31], src: "shape", a: 66 }], rule: "slab" };
const two = A.nest([big(), kid(), col]);
check("C1 cách ra con số: tổng 90,000 m² × 0,12 m", C.summary(two).filter((r) => r.kind).map((r) => [r.name, C.explain(r, same, ",", true), r.l]), [["S1", "tổng 90,000 m² × 0,12 m", 10800], ["S2", "tổng 6,000 m² × 0,2 m", 1200]]);
const X = C.tagExportTables(two, { t: same, sep: ",", levels: [], info: [] });
const sheet = X.find((t) => t.name === "Sàn");
check("C2 trang Sàn: từng đường bao, từng lỗ một dòng", sheet.rows, [
  ["S1", "Tầng 2", 1, "Đường bao", 100, 40, 120], ["S1", "Tầng 2", 1, "Trừ lỗ 1", -4, 8, 120], ["S1", "Tầng 2", 1, "Trừ sàn khác nằm trong", -6, 10, 120], ["S2", "Tầng 2", 1, "Đường bao", 6, 10, 200],
]);
check("C3 cộng cột Diện tích = diện tích đem nhân ở bảng tổng hợp", [sheet.rows.reduce((s, r) => s + r[4], 0), X[0].rows.filter((r) => /^S/.test(r[0])).reduce((s, r) => s + r[12], 0)], [96, 96]);
check("C4 chưa có tỷ lệ thì ô để trống, không phải 0", C.tagExportTables([slab([t2()], { k: undefined, kwhy: "scale" })], { t: same }).find((t) => t.name === "Sàn").rows.map((r) => [r[4], r[5]]), [[null, null], [null, null], [null, null]]);
check("C5 cột đến mặt sàn cộng sàn đủ diện tích: nói ra là đang tính trùng", [C.noteText(two, { rule: "slab", dev: [] }, same, ","), C.noteText(two, { rule: "under", dev: [] }, same, ",").length], [[
  "Sàn: diện tích trong đường bao trừ các lỗ đã vẽ, không trừ cột và dầm.", "Cột tính đến mặt sàn mà sàn tính đủ diện tích: phần cột trong chiều dày sàn bị tính hai lần.", "Bê tông cột tính đến mặt sàn, gồm cả phần nằm trong dầm."], 2]);
check("C6 sàn không bị kể vào số cấu kiện nhập thẳng chiều cao", C.noteText(two.slice(0, 2), { rule: "under", dev: [[1, 0.02]] }, same, ","), ["Sàn: diện tích trong đường bao trừ các lỗ đã vẽ, không trừ cột và dầm.", "Tỷ lệ trang 1: đoạn kiểm lệch 2,00%."]);
check("C7 sàn S1 khác nhãn S1; khác tầng, khác chiều dày là tag khác", [C.sameTag(big(), big()), C.sameTag(big(), { ...col, name: "S1", size: "", floor: "Tầng 2", h: "120" }), C.sameTag(big(), big({ floor: "Tầng 3" })), C.sameTag(big(), big({ h: "150" }))], [true, false, false, false]);
const label = { page: 1, name: "S1", size: "", pts: [{ bbox: [140, 140, 143, 143], src: "text" }] }; // đúng tâm sàn chính (141,7)
check("C8 lưu nhãn S1 nằm giữa sàn: tag mới, không chuyển điểm, không báo trùng", [(({ changes, moved }) => [changes.length, changes[0].target, moved.n])(C.planSave([label], [big()], "add")), C.doubled([label], [big()]).n], [[1, null, 0], 0]);
{
  // Sàn 1: 10×5 = 50 m²; sàn 2: 4×5 = 20 m²; sàn 3: 8×5 = 40 m². Rời nhau nên không trừ nhau.
  const at = (x, w, h, more) => slab([A.region(mm(x, 0, x + w, 5000), [])], { name: "S" + x, h, floor: "Tầng 2", ...more });
  const gap = (tags, s, rule = "under", name = "Tầng 2") => C.slabGap(tags, { rule, levels: [{ name: "Tầng 1", z: 0 }, { name, z: 3600, ...(s == null ? null : { s }) }] });
  const [s1, s2, s3] = [at(0, 10000, "100"), at(20000, 4000, "120"), at(30000, 8000, "120")];
  check("C8b khai 120, vẽ 100: báo", gap([s1], 120), [{ name: "Tầng 2", s: 120, h: 100 }]);
  check("C8c có một mảng nhỏ dày 120 không làm hết lệch: 50 m² dày 100, 20 m² dày 120", gap([s1, s2], 120), [{ name: "Tầng 2", s: 120, h: 100 }]);
  check("C8d phần lớn đúng số khai: 20 + 40 = 60 m² dày 120, mảng 100 là sàn phụ", gap([s1, s2, s3], 120), []);
  check("C8e hai chiều dày bằng diện tích: khớp một cái là đủ", [gap([at(0, 4000, "100"), s2], 120), gap([s2, at(0, 4000, "100")], 120), gap([s2, at(0, 4000, "100")], 100)], [[], [], []]);
  check("C8f khai sàn 0 mà vẫn vẽ sàn: báo", gap([s1], 0), [{ name: "Tầng 2", s: 0, h: 100 }]);
  check("C8g chưa khai, tính đến mặt sàn, tầng khác, sàn chưa ra số: không báo", [gap([s1], null), gap([s1], 120, "slab"), gap([at(0, 10000, "100", { floor: "Mái" })], 120), gap([at(0, 10000, "100", { k: undefined })], 120), gap([], 120)], [[], [], [], [], []]);
  check("C8h tính đến đáy dầm: vách vẫn trừ theo chiều dày khai nên vẫn báo; tên tầng khác hoa thường là một", gap([s1, { kind: "wall", pts: [] }], 120, "beam", "TẦNG  2"), [{ name: "TẦNG  2", s: 120, h: 100 }]);
  check("C8i đến đáy dầm mà không có vách: chiều dày sàn khai không dùng tới, không báo", gap([s1], 120, "beam"), []);
}
check("C9 đổi tên thành sàn cùng tên, cùng tầng, cùng dày: nhập hai vùng, không mất vùng nào", (() => { const a = big({ id: "a" }); const b = slab([A.region(mm(20000, 0, 21000, 1000), [])], { id: "b", name: "S9" }); const p = C.planPatch([a, b], ["b"], { name: "S1" }); return [p.changed[0].pts.length, p.removed.map((t) => t.id)]; })(), [2, ["b"]]);
check("C9b nhập hai vùng cùng tâm: một nằm trong một, vẫn là hai hình khác nhau", C.planPatch([big({ id: "a" }), slab([A.region(mm(4000, 4000, 6000, 6000), [])], { id: "b", name: "S9" })], ["b"], { name: "S1" }).changed[0].pts.length, 2);
check("C9c sửa chung cột và sàn: tiết diện, cao độ không dính vào sàn; tầng thì có", (() => { const p = C.planPatch([big({ id: "a" }), { ...col, id: "c" }], ["a", "c"], { calc: "sec", sec: "300x300", z0: "0.000", z1: "3.000", floor: "T9" }); return p.changed.map((t) => [t.calc, t.sec, t.z0, t.z1, t.floor, t.h]); })(), [["shape", "", "", "", "T9", "120"], ["sec", "300x300", "0.000", "3.000", "T9", ""]]);
check("C10 lý do có câu giải thích", C.whyText("cross", same), "vùng sàn chồng lên vùng khác cùng tầng");

// ---- D. ghi vào PDF, đọc lại ----------------------------------------------------------------------------------------
(async () => {
  const reload = async (doc) => PDFDocument.load(await doc.save());
  const SC = { page: 1, a: [10, 10, 10 + 5000 / K, 10], la: 5000, b: [10, 10, 10, 10 + 5000 / K], lb: 5000, snap: true };
  for (const rot of [0, 90, 180, 270]) {
    let doc = await PDFDocument.create();
    const page = doc.addPage([700, 600]);
    page.setRotation(degrees(rot));
    page.setCropBox(20, 10, 600, 500);
    S.writeScale(doc, SC, "c", new Map());
    await S.writeTag(doc, null, slab([t2()]), null, new Map());
    doc = await reload(doc);
    const got = S.read(doc);
    const t = got.tags[0];
    const want = t2();
    const far = Math.max(...[want.ring, ...want.holes].flatMap((r, i) => r.map((q, j) => Math.hypot(q[0] - [t.pts[0].ring, ...t.pts[0].holes][i][j][0], q[1] - [t.pts[0].ring, ...t.pts[0].holes][i][j][1]))));
    check(`D1 trang xoay ${rot}, bị cắt: mọi đỉnh về đúng chỗ, m³ như cũ`, [t.kind, far < 0.002, C.concrete(got.tags).l, got.unread], ["slab", true, 7893, []]);
    // Sửa: thêm một vùng rồi ghi đè đúng tag đó
    const id = await S.writeTag(doc, t.id, { ...t, pts: [...t.pts, A.region(mm(6000, 0, 7000, 1000), [])] }, null, new Map());
    doc = await reload(doc);
    check(`D2 trang xoay ${rot}: thêm vùng 1 m²: 7,893393 + 0,12`, [id === t.id, S.read(doc).tags.length, C.concrete(S.read(doc).tags).l], [true, 1, 8013]);
  }
  {
    // Khe hở sát ngưỡng cho khép: ghi ra làm tròn 0,001 pt rồi vẫn phải đọc lại được.
    const ring = [[10.0004, 10.0003], [100.0002, 10.0003], [100.0002, 50.0001], [60.0001, 10.0053], [20.0003, 50.0001]];
    let doc = await PDFDocument.create();
    doc.addPage([700, 600]);
    await S.writeTag(doc, null, slab([A.region(ring, [])]), null, new Map());
    doc = await reload(doc);
    check("D7 hình đã cho khép thì ghi xong luôn đọc lại được", [A.simple(ring), S.read(doc).tags.length, S.read(doc).unread], [true, 1, []]);
  }
  {
    const doc = await PDFDocument.create();
    doc.addPage([700, 600]);
    S.writeScale(doc, SC, "c", new Map());
    await S.writeTag(doc, null, big(), null, new Map());
    const small = await S.writeTag(doc, null, kid(), null, new Map());
    check("D3 đọc file ra đã tự trừ sàn nằm trong", C.concrete(S.read(doc).tags).l, 12000);
    S.remove(doc, small, new Map());
    check("D4 xóa sàn nhỏ thì sàn chính tự đầy lại: 96 × 0,12", C.concrete(S.read(doc).tags).l, 11520);
    const small2 = doc.context.lookup(doc.getPages()[0].node.Annots().get(1));
    const look = Buffer.from(small2.lookup(PDFName.of("AP")).lookup(PDFName.of("N")).getUnencodedContents ? small2.lookup(PDFName.of("AP")).lookup(PDFName.of("N")).getUnencodedContents() : small2.lookup(PDFName.of("AP")).lookup(PDFName.of("N")).getContents());
    check("D6 vẽ trên PDF theo luật chẵn–lẻ: lỗ không bị tô", / h B\*/.test(look.toString("latin1")) || look.toString("latin1").slice(0, 200), true);
    const dict = doc.context.lookup(doc.getPages()[0].node.Annots().get(1));
    const raw = JSON.parse(dict.get(S.KEY).decodeText());
    for (const [what, pts, more] of [["tự cắt", [[0, 0, 9, 9, "r", { o: [0, 0, 10, 10, 10, 0, 0, 10], h: [] }]]], ["thiếu lỗ", [[0, 0, 9, 9, "r", { o: [0, 0, 10, 0, 10, 10] }]]], ["số lẻ tọa độ", [[0, 0, 9, 9, "r", { o: [0, 0, 10, 0, 10, 10, 5], h: [] }]]], ["tọa độ khổng lồ", [[0, 0, 9, 9, "r", { o: [0, 0, 1e160, 0, 1e160, 1e160], h: [] }]]], ["không có hình", [[0, 0, 9, 9, "r"]]], ["điểm đếm trong sàn", [[0, 0, 9, 9, "s", 81]]], ["vùng trong tag đếm", [[0, 0, 9, 9, "r", { o: [0, 0, 10, 0, 10, 10], h: [] }]], { kind: undefined }]]) {
      dict.set(PDFName.of("NabuTakeoff"), PDFHexString.fromText(JSON.stringify({ ...raw, pts, ...more })));
      const g = S.read(doc);
      check(`D5 vùng hỏng trong file (${what}): báo, không tính, không xóa`, [g.tags.length, g.unread], [0, [1]]);
    }
  }
  {
    // Sửa góc (BI-154). Sàn 300 × 300 có lỗ 50 × 100; đảo 20 × 20 nằm trong lỗ; vùng thứ ba chung cạnh x = 300.
    const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const regs = [{ ring: sq(0, 0, 300, 300), holes: [sq(50, 50, 100, 150)], was: 2 }, { ring: sq(60, 60, 80, 80), holes: [] }, { ring: sq(300, 0, 400, 300), holes: [] }];
    const at = (g) => g && [g.at, g.on.map((o) => [o.i, o.j, o.k].join()), g.add];
    check("E1 bấm gần góc, lỗ, cạnh, chỗ trống; góc và cạnh chung thì lấy cả hai hình", [at(A.grab(regs, 2, 1, 6)), at(A.grab(regs, 99, 51, 6)), at(A.grab(regs, 150, 2, 6)), at(A.grab(regs, 200, 200, 6)), at(A.grab(regs, 301, 299, 6)), at(A.grab(regs, 302, 150, 6))],
      [[[0, 0], ["0,-1,0"], false], [[100, 50], ["0,0,1"], false], [[150, 0], ["0,-1,0"], true], null, [[300, 300], ["0,-1,2", "2,-1,3"], false], [[300, 150], ["0,-1,1", "2,-1,3"], true]]);
    const move = (x, y, to) => { const n = A.reshape(regs, A.grab(regs, x, y, 6), to); return n && [A.refit(regs, n) || n.map((g) => A.area(g.ring) - g.holes.reduce((s, h) => s + A.area(h), 0)), n.map((g, i) => g === regs[i]), n[0].was]; };
    // 90000 − 5000 = 85000. Kéo góc (0,0) tới (−100,0): thêm tam giác 100 × 300 / 2 = 15000.
    check("E2 dời góc: diện tích tính lại từ các đỉnh, hình khác giữ nguyên object, giữ dấu vùng tỷ lệ", move(0, 0, [-100, 0]), [[100000, 400, 30000], [false, true, true], 2]);
    check("E3 góc chung dời cùng nhau, tổng hai hình không đổi", move(300, 300, [280, 300]), [[82000, 400, 33000], [false, true, false], 2]);
    check("E4 thêm góc trên cạnh dưới; bỏ góc", [move(150, 0, [150, -20])[0], move(0, 300, null)[0]], [[88000, 400, 30000], "out"]);
    check("E5 dời góc lỗ", move(50, 150, [40, 150])[0], [84500, 400, 30000]);
    check("E6 không nhận: tự cắt, lỗ lòi ra, hai lỗ chồng nhau, đè vùng khác, đảo lòi khỏi lỗ, đảo thành nằm trên sàn", [
      move(0, 0, [400, 200])[0], move(0, 0, [80, 80])[0],
      (() => { const two = [{ ring: sq(0, 0, 300, 300), holes: [sq(50, 50, 100, 150), sq(120, 50, 170, 150)] }]; return A.refit(two, A.reshape(two, A.grab(two, 100, 50, 6), [140, 50])); })(),
      (() => { const n = regs.map((g, i) => (i ? g : { ...g, ring: [[0, 0], [350, 0], [350, 300], [0, 300]] })); return A.refit(regs, n); })(),
      move(100, 150, [70, 70])[0],
      (() => { const n = regs.map((g, i) => (i ? g : { ...g, holes: [sq(150, 50, 200, 150)] })); return A.refit(regs, n); })(),
    ], ["simple", "out", "cross", "cross", "cross", "cross"]);
    const tri = [{ ring: [[0, 0], [100, 0], [0, 100]], holes: [] }];
    check("E7 hình tam giác không bỏ được góc; cầm lên đặt lại chỗ cũ thì hình y nguyên", [A.reshape(tri, A.grab(tri, 0, 0, 6), null), A.reshape(tri, A.grab(tri, 0, 0, 6), [0, 0])[0].ring], [null, tri[0].ring]);
    const old = [{ ring: sq(0, 0, 100, 100), holes: [] }, { ring: sq(50, 50, 150, 150), holes: [] }, { ring: sq(500, 0, 600, 100), holes: [] }];
    check("E8 chỗ chồng nhau có sẵn ở vùng khác không chặn việc sửa vùng này", A.refit(old, A.reshape(old, A.grab(old, 600, 100, 6), [620, 100])), "");
  }
  console.log(`takeoff-area: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
