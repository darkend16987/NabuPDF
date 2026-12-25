"use strict";

// BI-159 — nhiều tỷ lệ trên một trang: dầm, vách, tường, sàn, ghi chú và Excel đọc tỷ lệ của từng hình, không phải của tag.
// Luật chọn tỷ lệ cho một hình nằm ở takeoff-volume.test.js (Z1–Z12), lưu vào file ở takeoff-store.test.js (Z1–Z8).
//
// Trang: 20 mm trên một point; vùng 1 [100, 100, 300, 300]: 10 mm trên một point.

const L = require("../renderer/takeoff-line.js");
const W = require("../renderer/takeoff-wall.js");
const A = require("../renderer/takeoff-area.js");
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
const SCALES = [{ page: 1, ok: true, k: 20 }, { page: 1, ok: true, k: 10, n: 1, box: [100, 100, 300, 300] }];
const tag = (o, pts) => V.setScale({ page: 1, kind: "", name: "", size: "", cat: "", floor: "Tầng 1", zone: "", mat: "", note: "", sched: null, sec: "", unit: "", h: "", z0: "", z1: "", s: "", color: "#e11d48", pts, ...o }, SCALES);
const beam = (o, ...segs) => tag({ kind: "beam", name: "D1", cat: "Dầm", calc: "len", sec: "220x450", s: "100", ...o }, segs.map((s) => L.segment(s)));
const wall = (o, ...paths) => tag({ kind: "wall", name: "V1", cat: "Vách", calc: "len", th: "200", h: "3000", ...o }, paths.map((p) => W.wall(p, false, 1)));
const slab = (o, ...rings) => tag({ kind: "slab", name: "S1", cat: "Sàn", calc: "shape", h: "100", ...o }, rings.map((r) => A.region(r, [])));
const sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const l = (t) => { const q = V.quantity(t); return q.state === "ok" ? V.litres(q.mm3) : q.why; };

// ---- A. một tag, hai tỷ lệ ----------------------------------------------------------------------------------------------
// Đoạn 100 pt: ngoài vùng 2 m, trong vùng 1 m.
const d = beam({}, [0, 20, 100, 20], [150, 150, 250, 150]);
check("A1 dầm: 2,000 + 1,000 m; 3 × 0,22 × 0,35 = 0,231 m³", [C.spans(d, ","), l(d)], [["2,000", "1,000"], 231]);
const v = wall({}, [[0, 20], [100, 20]], [[150, 150], [250, 150]]);
check("A2 vách: 3 m × 0,2 × 3 = 1,800 m³", [C.spans(v, ","), V.lengths(v), l(v)], [["2,000", "1,000"], [2000, 1000], 1800]);
// Vách gấp khúc: mặt ngoài 100 + 100 pt, tim lùi nửa bề dày ở góc. Trong vùng: 1000 + 1000 − 200 = 1800; ngoài: 2000 + 2000 − 200 = 3800.
const bent = wall({}, [[150, 150], [250, 150], [250, 250]], [[320, 20], [420, 20], [420, 120]]);
check("A3 vách gấp khúc: bề dày đổi ra point theo tỷ lệ của từng đoạn", V.lengths(bent), [1800, 3800]);
const t = wall({ kind: "brick", cat: "Tường xây", name: "T1", th: "100", h: "", z0: "0.000", z1: "3.000", s: "0" }, [[0, 20], [100, 20]], [[150, 150], [250, 150]]);
check("A4 tường xây: 3 m × 0,1 × 3 = 0,900 m³", l(t), 900);
const s = slab({}, sq(0, 0, 50, 50), sq(150, 150, 200, 200));
check("A5 sàn: 1 + 0,25 m², dày 100", l(s), 125);

// ---- B. Excel, ghi chú ---------------------------------------------------------------------------------------------------
const sheet = (tags, name) => C.tagExportTables(tags, { t: same, sep: ",", levels: [], info: [] }).find((x) => x.name === name).rows;
check("B1 trang Sàn: diện tích, chu vi từng hình theo tỷ lệ của nó", sheet([s], "Sàn").map((r) => [r[4], r[5]]), [[1, 4], [0.25, 2]]);
check("B2 trang Dầm: từng nhịp, tổng 3 m; thành 2 × 3 × 0,35, đáy 3 × 0,22", sheet([d], "Dầm"), [["D1", "Tầng 1", 1, 2, "2,000 + 1,000", 3, 0.22, 0.35, 2.1, 0.66, 0.231, ""]]);
check("B3 một hình không rõ tỷ lệ: hình đó để trống, tag nói lý do", [l(slab({}, sq(0, 0, 50, 50), sq(50, 150, 150, 200))), C.whyText("zone", same), C.whyText("outzone", same)], ["zone", "có hình vắt qua ranh vùng tỷ lệ", "có hình nằm ngoài các vùng tỷ lệ, mà trang chưa có tỷ lệ chung"]);
check("B3b trang Chi tiết: diện tích từng hình", sheet([s], "Chi tiết").map((r) => r.slice(-2)), [[1, null], [0.25, 1]]);
check("B3c file không có vùng thì không mọc thêm cột", C.tagExportTables([V.setScale(slab({}, sq(0, 0, 50, 50)), [SCALES[0]])], { t: same, sep: ",", levels: [], info: [] }).find((x) => x.name === "Chi tiết").header.length, 8);
const note = (tags) => C.noteText(tags, { rule: "", dev: [[1, 0.02], [1, 0.03, 1], [1, 0.04, 2]] }, same, ",").filter((x) => /^Tỷ lệ/.test(x));
check("B4 nhắc đoạn kiểm lệch: chỉ vùng có hình dùng tới, gọi đúng tên vùng", [note([s]), note([slab({}, sq(150, 150, 200, 200))]), note([slab({}, sq(0, 0, 50, 50))])], [
  ["Tỷ lệ trang 1: đoạn kiểm lệch 2,00%.", "Tỷ lệ trang 1, vùng 1: đoạn kiểm lệch 3,00%."], ["Tỷ lệ trang 1, vùng 1: đoạn kiểm lệch 3,00%."], ["Tỷ lệ trang 1: đoạn kiểm lệch 2,00%."],
]);
check("B4b chữ ký bảng ở trang không có vùng giữ nguyên như bản trước: số trang là số, không phải chữ", [C.scaleName(3, undefined, same), C.scaleName(3, 0, same), C.scaleName(3, 1, same)], [3, 3, "3, vùng 1"]);
const sig = (x, dev) => C.tableSig([x], 1, "all", { rule: "", dev });
check("B5 đổi tỷ lệ của vùng thì bảng đã đặt phải báo cũ", sig(s, []) !== sig(V.setScale(JSON.parse(JSON.stringify(s)), [SCALES[0], { ...SCALES[1], k: 11 }]), []), true);

// ---- C. trùng nhau ----------------------------------------------------------------------------------------------------------
const cross = (...tags) => L.check(tags).map((x) => x.cross || x.hints.map((h) => h.what).join());
// Hai dầm cách nhau 6 pt: trong vùng là 60 mm (chồng thân dầm 220), và nếu đo bằng 20 mm/pt thì là 120 mm.
check("C1 hai dầm trong vùng trùng nhau vẫn bị bắt", cross(beam({}, [150, 150, 250, 150]), beam({ name: "D2" }, [150, 152, 250, 152])), ["line", "line"]);
check("C2 dầm ở hai bên ranh vùng là hai hình vẽ khác nhau", cross(beam({}, [150, 101, 250, 101]), beam({ name: "D2" }, [150, 99, 250, 99])), ["", ""]);
// Cách nhau 16 pt song song: trong vùng 160 mm (thân dầm rộng 220 chồng nhau), ở 20 mm/pt là 320 mm (không chạm).
const gap = (dy, y) => cross(beam({}, [150, y, 250, y]), beam({ name: "D2" }, [150, y + dy, 250, y + dy]));
check("C3 khoảng cách giữa hai dầm đo bằng tỷ lệ của vùng, kể cả khi điểm đầu của tag nằm ngoài vùng", [gap(16, 150)[0] !== "", gap(16, 20)[0] !== "", cross(beam({}, [0, 20, 100, 20], [150, 150, 250, 150]), beam({ name: "D2" }, [0, 60, 100, 60], [150, 166, 250, 166]))[0] !== ""], [true, false, true]);
const meets = (seg, k, ...tags) => { const r = L.meets(seg, { sec: "220x450", floor: "Tầng 1" }, 1, k, tags); return r && r.what; };
check("C4 nhắc khi vẽ: chỉ so với đoạn cùng tỷ lệ", [meets([150, 150, 250, 150], 10, d), meets([150, 99, 250, 99], 20, beam({}, [150, 101, 250, 101]))], ["over", null]);
const wc = (...tags) => W.check(tags, []).map((x) => x.cross);
check("C5 vách: trùng trong vùng thì bắt, ở hai bên ranh thì không", [wc(v, wall({ name: "V2" }, [[150, 150], [250, 150]])).map(Boolean), wc(wall({}, [[150, 101], [250, 101]]), wall({ name: "V2" }, [[150, 99], [250, 99]])).map(Boolean)], [[true, true], [false, false]]);
// Thân vách 200 mm: trong vùng dày 20 pt, ngoài vùng 10 pt. Hai vách song song cách 15 pt chỉ chồng nhau khi ở trong vùng.
const para = (y, extra) => wc(wall({}, ...extra, [[150, y], [250, y]]), wall({ name: "V2" }, [[150, y + 15], [250, y + 15]])).map(Boolean);
check("C6 thân vách dày bao nhiêu point là theo tỷ lệ của từng đoạn", [para(150, [[[0, 20], [90, 20]]]), para(40, [])], [[true, true], [false, false]]);

// ---- D. bề dày lấn qua ranh -----------------------------------------------------------------------------------------------
// Vách 200 mm, thân về phía y lớn hơn (side 1 khi đi từ trái sang phải) hoặc ngược lại. Ngoài vùng dày 10 pt, trong vùng 20 pt.
const at = (y, side, o) => { const x = V.setScale({ ...v, ...o, pts: [W.wall([[150, y], [250, y]], false, side)] }, SCALES); return x.kwhy || x.k; };
check("D1 đường bấm ngoài ranh 0,5 pt mà thân nằm trong vùng: không ra số; thân quay ra ngoài, hoặc cách đủ xa thì tính", [at(99.5, 1), at(99.5, -1), at(89, 1), at(91, 1)], ["zone", 20, 20, "zone"]);
check("D2 đường bấm trong vùng mà thân lòi ra ngoài khung: không ra số", [at(110, 1), at(110, -1), at(121, -1), at(100, 1)], [10, "zone", 10, 10]);
check("D3 tường xây cũng vậy; mỏng hơn thì khoảng cần chừa ngắn hơn", [at(94, 1, { kind: "brick", th: "100" }), at(96, 1, { kind: "brick", th: "100" })], [20, "zone"]);
// Dầm rộng 220 không biết thân bên nào: ngoài vùng 11 pt, trong vùng 22 pt.
const near = (y) => { const x = beam({}, [150, y, 250, y]); return [x.k, !!x.pts[0].edge]; };
check("D4 dầm sát ranh vẫn ra số nhưng bị đánh dấu để nhắc", [near(99), near(88), near(110), near(130)], [[20, true], [20, false], [10, true], [10, false]]);
const tall = (x) => !!beam({}, [x, 150, x, 250]).pts[0].edge;
check("D5 dầm đứng cũng vậy", [tall(99), tall(88), tall(110), tall(130)], [true, false, true, false]);

console.log(`takeoff-zone: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
