"use strict";

// Lưới cho dầm vẽ tay (BI-155): takeoff-line.js, và đường đi của nó qua takeoff-volume.js, takeoff-core.js, takeoff-store.js.
//
// Đáp án TÍNH TAY, ghi phép tính cạnh số. Trang giả có tỷ lệ 20 mm trên một point.
//
// Chạy: node desktop/test/takeoff-line.test.js   (hoặc: npm run test:takeoff)

const { PDFDocument, PDFName, PDFHexString, degrees } = require("pdf-lib");
const L = require("../renderer/takeoff-line.js");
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
const K = 20;
/** Đoạn ghi bằng mm thật. */
const mm = (...v) => v.map((x) => x / K);
const beam = (segs, o) => ({ page: 1, kind: "beam", name: "D2-1", size: "", cat: "Dầm", floor: "Tầng 2", zone: "", mat: "", note: "", sched: null, calc: "len", sec: "220x450", unit: "", h: "", z0: "", z1: "", s: "120", color: "#e11d48", k: K, pts: segs.map((s) => L.segment(mm(...s))), ...o });
const why = (tags) => L.check(tags).map((t) => { const q = V.quantity(t); return q.state === "ok" ? V.litres(q.mm3) : q.why; });
const hints = (tags) => L.check(tags).filter((t) => t.kind === "beam").map((t) => t.hints.map((h) => h.what + ":" + h.name).join());

// ---- A. hình học -----------------------------------------------------------------------------------------------------
check("A1 dài 3-4-5: 300 × 400 point ở 20 mm là 10.000 mm", L.mm([0, 0, 300, 400], K), 10000);
check("A1b làm tròn tới mm: 10,03 point là 200,6 mm", L.mm([0, 0, 10.03, 0], K), 201);
const st = (a, b, w = 11) => { const r = L.straighten(a, b, w); return r.why || [...r.at, r.moved]; };
check("A2 bấm sang mép bên kia (lệch 11 pt = 220 mm): kéo về phương ngang, dọc", [st([0, 0], [252, 11]), st([5, 5], [-6, 100])], [[252, 0, true], [5, 100, true]]);
check("A2b dầm xiên thật (lệch quá một bề rộng) thì để nguyên; thẳng sẵn thì không báo", [st([0, 0], [252, 12]), st([0, 0], [252, 0])], [[252, 12, false], [252, 0, false]]);
check("A2c nhịp 265 mm bấm chéo: vẫn ra 265 (13,25 pt); ngắn hơn bề rộng mà chéo thì hỏi lại", [st([0, 0], [11, 13.25]), st([0, 0], [11, 5]), st([0, 0], [0, 5])], [[0, 13.25, true], "stub", [0, 5, false]]);
check("A2d dấu bấm tay của điểm được giữ", L.straighten([0, 0], [252, 3, 1], 11).at, [252, 0, 1]);
const rel = (a, b, wa = 220, wb = 220) => [L.relation(mm(...a), wa, mm(...b), wb, K), L.relation(mm(...b), wb, mm(...a), wa, K)];
const two = (x) => [x, x];
check("A3 trùng hẳn, ngược chiều, chồng một phần, nằm trong", [rel([0, 0, 5000, 0], [0, 0, 5000, 0]), rel([0, 0, 5000, 0], [5000, 0, 0, 0]), rel([0, 0, 5000, 0], [4000, 0, 9000, 0]), rel([0, 0, 5000, 0], [1000, 100, 2000, 100])], [two("over"), two("over"), two("over"), two("over")]);
check("A3b nối đầu, chờm 20 mm, cách một cột", [rel([0, 0, 5000, 0], [5000, 0, 9000, 0]), rel([0, 0, 5000, 0], [4980, 0, 9000, 0]), rel([0, 0, 5000, 0], [5400, 0, 9000, 0])], [two(""), two(""), two("")]);
check("A3c chờm 21 mm đã là chồng", rel([0, 0, 5000, 0], [4979, 0, 9000, 0]), two("over"));
check("A4 hai mép của một dầm 220; dầm cách 300 thì là dầm khác", [rel([0, 0, 5000, 0], [0, 220, 5000, 220]), rel([0, 0, 5000, 0], [0, 300, 5000, 300])], [two("beside"), two("")]);
check("A4b song song mà chỉ chờm nhau một góc ngắn thì không nhắc", rel([0, 0, 5000, 0], [4500, 220, 9500, 220]), two(""));
check("A4c hai mép của một dầm, chờm nhau 2,4 m trên 5 m: vẫn nhắc", rel([0, 0, 5000, 0], [2600, 220, 7600, 220]), two("beside"));
check("A5 cắt giữa hai dầm", rel([0, 0, 5000, 0], [2500, -2000, 2500, 2000]), two("through"));
check("A5b gác đúng vào đường đã bấm, hay dừng trước nó một bề rộng: không đụng", [rel([0, 0, 5000, 0], [2500, 0, 2500, 3000]), rel([0, 0, 5000, 0], [2500, 220, 2500, 3000])], [two(""), two("")]);
check("A5c đầu dầm gác lố sang mặt xa: thân dầm đỡ nằm bên nào thì cũng tính trùng, phải nhắc; lố 20 mm thì bỏ qua", [21, 100, 220, 240].map((v) => rel([0, 0, 5000, 0], [2500, -v, 2500, 3000])).concat([rel([0, 0, 5000, 0], [2500, -20, 2500, 3000])]), [two("through"), two("through"), two("through"), two("through"), two("")]);
check("A5e góc chữ L: một dầm chạy hết góc thì không sao, cả hai cùng chạy hết thì nhắc", [rel([-5000, 0, 220, 0], [0, 0, 0, 3000]), rel([-5000, 0, 220, 0], [0, -220, 0, 3000])], [two(""), two("through")]);
check("A7 dầm xiên vẽ hai lần, lần sau bấm chéo mép (lệch 220 trên 5 m)", [rel([0, 0, 3000, 4000], [-176, 132, 3000, 4000]), rel([0, 0, 3000, 4000], [176, -132, 2824, 4132])], [two("over"), two("over")]);
check("A7b hai dầm chụm đầu, chếch nhau 10 độ: không phải trùng, nhưng sát nhau ở gần cột thì nhắc", rel([0, 0, 5000, 0], [0, 0, 4924, 868]), two("beside"));
check("A7c hai nhịp nối đầu, gãy góc 10 độ, bấm ở hai mép khác nhau: không đụng", rel([0, 0, 5000, 0], [4962, 217, 9886, 1085]), two(""));
check("A5d cắt xiên 45° ở giữa", rel([0, 0, 5000, 0], [1500, -1000, 3500, 1000]), two("through"));
check("A7d gãy góc 10 độ, chờm 40 mm chỉ vì bấm khác mép: không phải chồng", rel([0, 0, 5000, 0], [4960, 100, 9884, 968]), two(""));
check("A8 hai đoạn lệch góc: đổi thứ tự vẫn ra một kết quả, và là kết quả nặng hơn", [rel([0, 0, 2000, 0], [-600, 150, 2000, 350]), rel([0, 0, 5000, 0], [1620, -20, -1220, 520]), rel([0, 0, 3360, 0], [2480, 100, 2720, 160])], [two("beside"), two("over"), two("over")]);
check("A6 phần đoạn nằm trong khung cột: xuyên 400, chạm mặt cột 0, chạy dọc mặt cột vẫn kể", [L.within([0, 5, 100, 5], [40, 0, 60, 10]), L.within([60, 5, 100, 5], [40, 0, 60, 10]), L.within([0, 10, 100, 10], [40, 0, 60, 10]), L.within([0, 11, 100, 11], [40, 0, 60, 10])].map((v) => Math.round(v * 1e6) / 1e6), [20, 0, 20, 0]);

// ---- B. m³: bốn dòng đầu lấy đúng cách ghi của bảng bóc tay, số tính lại bằng tay ---------------------------------------
const four = [0, 1, 2, 3].map((i) => [0, i * 3000, 5040, i * 3000]);
check("B1 4 × 5,04 × 0,22 × 0,33 = 1,463616", why([beam(four)]), [1464]);
const q1 = V.quantity(beam(four));
check("B1b ván khuôn: thành 20,16 × 0,33 × 2 = 13,3056; đáy 20,16 × 0,22 = 4,4352", [q1.len, q1.h, q1.cut, q1.sides, q1.soffit], [20160, 330, 120, 13305600, 4435200]);
check("B2 dầm 220x350: 2 × 3,53 × 0,22 × 0,23 = 0,357236", why([beam([[0, 0, 3530, 0], [0, 2000, 3530, 2000]], { sec: "220x350" })]), [357]);
check("B3 không nằm dưới sàn (gõ 0): 5,04 × 0,22 × 0,45 = 0,49896", why([beam([four[0]], { s: "0" })]), [499]);
check("B4 thiếu hay sai số liệu: nêu lý do, không ra 0", [{ sec: "" }, { sec: "D400" }, { s: "" }, { s: "450" }, { s: "12" }, { k: undefined, kwhy: "scale" }, { moved: true }, { calc: "" }, { calc: "shape" }].map((o) => why([beam([four[0]], o)])[0]), ["sec", "bsec", "s", "thin", "bad", "scale", "moved", "calc", "calc"]);
check("B4b cách tính của dầm không dùng cho tag khác", V.quantity({ kind: "", calc: "len", sec: "220x450", s: "120", k: K, pts: [{ bbox: [0, 0, 1, 1], src: "shape", a: 9 }] }).why, "calc");
check("B5 không tính bê tông", V.quantity(beam(four, { calc: "none" })).state, "off");
check("B6 ô chiều dày sàn: 0, 120, 120 mm; cm và số lẻ thì không nhận", ["", "0", "120", "120 mm", "12", "0,12"].map(V.parseSlab), ["", "0", "120", "120", undefined, undefined]);
check("B7 chia theo tầng: theo ô Tầng, có tiết diện", V.byFloor([beam(four), beam([[0, 0, 3530, 0]], { floor: "Tầng 3", sec: "220x350", name: "D3-3" })], [{ name: "Tầng 2", z: 3600 }], 1643, (t) => t.name).rows.map((r) => [r.floor, r.name, r.sec, r.n, r.l]), [["Tầng 2", "D2-1", "220x450", 4, 1464], ["Tầng 3", "D3-3", "220x350", 1, 179]]);

// ---- C. chồng nhau, nhắc, gộp ---------------------------------------------------------------------------------------------
const D = (seg, o) => beam([seg], { name: "D2-2", ...o });
check("C1 hai dầm chồng nhau cùng tầng: cả hai không ra số; khác tầng thì không sao", [why([beam([four[0]]), D([1000, 0, 3000, 0])]), why([beam([four[0]]), D([1000, 0, 3000, 0], { floor: "Tầng 3" })])], [["line", "line"], [366, 145]]);
check("C1b một bên để trống tầng: không đoán; hai kiểu gạch là một tầng", [why([beam([four[0]]), D([1000, 0, 3000, 0], { floor: "" })]), why([beam([four[0]], { floor: "Tầng 1–2" }), D([1000, 0, 3000, 0], { floor: "tầng 1-2" })])], [["lfloor", "lfloor"], ["line", "line"]]);
check("C1c hai nhịp chồng nhau trong cùng một tag", why([beam([four[0], [4000, 0, 6000, 0]])]), ["line"]);
check("C1d trang khác thì không liên quan", why([beam([four[0]]), D(four[0], { page: 2 })]), [366, 366]);
check("C2 cắt nhau, nghi hai mép: vẫn ra số nhưng nhắc cả hai bên", [hints([beam([four[0]]), D([2500, -2000, 2500, 2000])]), hints([beam([four[0]]), D([0, 220, 5040, 220])])], [["through:D2-2", "through:D2-1"], ["beside:D2-2", "beside:D2-1"]]);
const col = (o) => ({ page: 1, kind: "", name: "C-1", size: "", floor: "", calc: "sec", sec: "220x400", h: "", z0: "0.000", z1: "3.600", rule: "under", pts: [{ bbox: mm(2000, -200, 2400, 200), src: "shape", a: 1 }], ...o });
check("C3 dầm xuyên cột đã đếm: nhắc; cột tính đến đáy dầm, nhập thẳng chiều cao, hay chỉ có nhãn thì không", [col(), col({ rule: "beam" }), col({ z0: "", z1: "", h: "3600" }), col({ pts: [{ bbox: mm(2000, -200, 2400, 200), src: "outline" }] }), col({ page: 2 })].map((c) => hints([beam([four[0]]), c])[0]), ["column:C-1", "", "", "", ""]);
check("C3b đo thông thủy hai bên cột thì không nhắc", hints([beam([[0, 0, 2000, 0], [2400, 0, 5040, 0]]), col()]), [""]);
const pier = (o, b = {}) => hints([beam([[0, -200, 5040, -200]], b), col(o)])[0];
check("C3c dầm biên bấm đúng theo mặt cột: file làm tròn lệch vài phần nghìn point vẫn phải nhắc", [0, 0.004, -0.004].map((v) => pier({ pts: [{ bbox: [100, -10 + v, 120, 10], src: "shape", a: 1 }] })), ["column:C-1", "column:C-1", "column:C-1"]);
const slim = { pts: [{ bbox: mm(2000, -110, 2400, 110), src: "shape", a: 1 }] };
check("C3d dầm rộng 400 chạy qua cột rộng 220 nằm gọn trong thân dầm: nhắc; dầm 220 thì chưa chắc", [pier(slim, { sec: "400x450" }), pier(slim)], ["column:C-1", ""]);
const lv = [{ name: "Tầng 1", z: 0 }, { name: "Tầng 2", z: 3600 }, { name: "Tầng 3", z: 6900 }];
check("C3e cột không tính bê tông, hay cột không tới tầng của dầm: không nhắc nhầm", [pier({ calc: "none" }), pier({ levels: lv }), pier({ levels: lv }, { floor: "Tầng 3" }), pier({ levels: lv }, { floor: "Tầng 1" }), pier({ levels: lv }, { floor: "" })], ["", "column:C-1", "", "", "column:C-1"]);
const m = (seg, base, tags) => { const r = L.meets(mm(...seg), beam([], base), 1, K, tags); return r && r.what + ":" + r.name; };
check("C4 lúc vẽ: chồng thì nặng hơn cắt nhau, dù đứng sau trong danh sách", [m([0, 0, 5000, 0], {}, [D([2500, -2000, 2500, 2000]), D([100, 0, 900, 0], { name: "D9" })]), m([0, 0, 5000, 0], {}, [D([2500, -2000, 2500, 2000])]), m([0, 0, 5000, 0], {}, [D([0, 0, 5000, 0], { floor: "Tầng 3" }), D([0, 0, 5000, 0], { page: 2 })]), m([0, 0, 5000, 0], { floor: "" }, [D([0, 0, 5000, 0])])], ["over:D9", "through:D2-2", null, "over:D2-2"]);
check("C4b vừa sát mép dầm này vừa lấn vào dầm kia: nói chuyện lấn trước, bất kể thứ tự", [[D([0, 220, 5000, 220]), D([2500, -2000, 2500, 2000], { name: "D9" })], [D([2500, -2000, 2500, 2000], { name: "D9" }), D([0, 220, 5000, 220])]].map((x) => m([0, 0, 5000, 0], {}, x)), ["through:D9", "through:D9"]);
check("C5 cùng tên mà khác tầng, tiết diện, dày sàn là tag khác; khác hạng mục thì vẫn là một", [{ floor: "Tầng 3" }, { sec: "220x400" }, { s: "150" }, { cat: "x" }, { kind: "" }].map((o) => C.sameTag(beam([]), beam([], o))), [false, false, false, true, false]);
const patch = (o) => C.planPatch([beam([four[0]], { id: "a" }), beam([four[0].slice(2).concat(four[0].slice(0, 2)), four[1]], { id: "b", floor: "Tầng 3" })], ["a", "b"], o);
const joined = patch({ floor: "T9" });
check("C6 gộp hai dầm: nhịp trùng (kể cả ngược chiều) chỉ còn một", [joined.changed.length, joined.changed[0].pts.length, joined.removed.length], [1, 2, 1]);
check("C7 ô không thuộc về dầm thì không dính vào", (({ calc, sec, unit, h, z0, z1, s, sched }) => [calc, sec, unit, h, z0, z1, s, sched])(C.planPatch([beam([four[0]], { id: "a" })], ["a"], { calc: "shape", sec: "300x500", unit: "1", h: "9", z0: "0.000", z1: "1.000", s: "150", sched: 7 }).changed[0]), ["len", "300x500", "", "", "", "", "150", null]);
const mixed = (o) => C.planPatch([beam([four[0]], { id: "a" }), col({ id: "b" })], ["a", "b"], o).changed.map((t) => t.kind + t.sec);
check("C7c sửa chung cột với dầm: tiết diện gõ cho cột không ghi đè lên dầm", [mixed({ calc: "sec", sec: "400x400" }), mixed({ sec: "400x400" })], [["beam220x450", "400x400"], ["beam220x450", "400x400"]]);
check("C7b dày sàn, cách tính của dầm không dính vào cột và sàn", C.planPatch([col({ id: "a", s: "" }), { ...col({ id: "b", kind: "slab", calc: "shape", s: "" }) }], ["a", "b"], { calc: "len", s: "150" }).changed.map((t) => [t.calc, t.s]), [["sec", ""], ["shape", ""]]);
check("C8 đếm nhãn trên dầm đã vẽ: không chuyển điểm, không báo trùng", (() => { const fresh = [{ page: 1, name: "C5", size: "", pts: [{ bbox: mm(1000, -100, 1400, 100), src: "manual" }] }]; const t = [beam([four[0]], { id: "a" })]; const label = [{ ...fresh[0], pts: [{ ...fresh[0].pts[0], src: "outline" }] }]; return [C.planSave(fresh, t, "add").moved.n, C.doubled(fresh, t).n, C.doubled(label, t).n]; })(), [0, 0, 0]);

// ---- E. chữ, bảng, Excel ------------------------------------------------------------------------------------------------
const row = C.summary([beam(four)])[0];
check("E1 cách ra con số bấm máy được: 20,16 × 0,22 × (0,45 − 0,12)", C.explain(row, same, ",", true), "tổng dài 20,160 m × 0,22 m × (0,45 − 0,12) m");
const sheets = C.tagExportTables([beam(four), D([0, 9000, 3530, 9000], { s: "" })], { t: same, sep: "," });
const sheet = sheets.find((x) => x.name === "Dầm");
check("E2 trang Dầm: từng nhịp, ván khuôn, m³; thiếu số liệu thì nêu lý do", sheet.rows, [["D2-1", "Tầng 2", 1, 4, "5,040 + 5,040 + 5,040 + 5,040", 20.16, 0.22, 0.33, 13.306, 4.435, 1.464, ""], ["D2-2", "Tầng 2", 1, 1, "", null, null, null, null, null, null, "chưa nhập chiều dày sàn"]]);
check("E2b cột cộng đúng là tổng dài, hai loại ván khuôn, m³", sheet.sum_cols.map((i) => sheet.header[i]), ["Tổng dài (m)", "Ván khuôn thành (m²)", "Ván khuôn đáy (m²)", "Bê tông (m³)"]);
check("E3 không có dầm thì không có trang Dầm", C.tagExportTables([col()], { t: same }).some((x) => x.name === "Dầm"), false);
const nt = (tags, rule) => C.noteText(tags, { rule, dev: [[1, 0.02]] }, same, ",").map((s) => s.slice(0, 24));
check("E4 ghi chú: cách đo dầm, tỷ lệ lệch; không gọi dầm là cấu kiện nhập thẳng chiều cao", nt([beam(four)], "under"), ["Dầm: tổng dài các đoạn t", "Tỷ lệ trang : đoạn kiểm "].map((s, i) => (i ? "Tỷ lệ trang 1: đoạn kiểm" : s)));
const pillar = col({ levels: [{ name: "T2", z: 3600, s: 120, d: 450 }] });
check("E5 cột đến đáy dầm đi với dầm thông thủy là sót nút: báo; đến đáy sàn thì không", [["beam", { ...pillar, rule: "beam" }], ["under", pillar]].map(([r, c]) => C.lostJoint([beam(four), c], r)), [true, false]);
const slab = (h, o) => ({ page: 1, kind: "slab", name: "S1", floor: "Tầng 2", h, pts: [], ...o });
check("E6 dày sàn ở dầm khác sàn đã vẽ cùng tầng: báo; có một sàn khớp, dầm gõ 0, tầng khác thì không", [[beam(four), slab("150")], [beam(four), slab("150"), slab("120")], [beam(four, { s: "0" }), slab("150")], [beam(four), slab("150", { floor: "Tầng 3" })]].map((x) => C.thinBeams(x).length), [1, 0, 0, 0]);
check("E6b chưa vẽ sàn thì so với cao độ tầng đã khai; đã vẽ thì sàn vẽ là chuẩn", [[[beam(four)], 150], [[beam(four)], 120], [[beam(four)], undefined], [[beam(four), slab("120")], 150]].map(([x, s]) => C.thinBeams(x, [{ name: "tầng 2", z: 3600, s }]).length), [1, 0, 0, 0]);
check("E7 dấu vết bảng đổi khi thêm nhịp", C.tableSig([beam(four)], 1, "all") !== C.tableSig([beam(four.slice(1))], 1, "all"), true);

// ---- F. ghi vào PDF rồi đọc lại --------------------------------------------------------------------------------------------
const reload = async (doc) => PDFDocument.load(await doc.save({ useObjectStreams: false }));
const SC = { page: 1, a: [10, 10, 370, 10], la: 7200, b: [10, 10, 10, 210], lb: 4000, snap: true }; // 20 mm trên một point
(async () => {
  for (const rot of [0, 90, 180, 270]) {
    let doc = await PDFDocument.create();
    const p = doc.addPage([700, 500]);
    p.setRotation(degrees(rot));
    p.setCropBox(20, 30, 640, 450);
    S.writeScale(doc, SC, "c", new Map());
    const segs = [[1000, 1000, 6040, 1000], [1000, 2000, 4000, 6000]]; // 5040 và 5000 (3-4-5)
    await S.writeTag(doc, null, beam(segs), null, new Map());
    doc = await reload(doc);
    const got = S.read(doc);
    const t = got.tags[0];
    const far = Math.max(...t.pts.flatMap((g, i) => g.seg.map((v, j) => Math.abs(v - segs[i][j] / K))));
    check(`F1 trang xoay ${rot}, bị cắt: hai đầu về đúng chỗ; 10,04 × 0,22 × 0,33 = 0,728904`, [t.kind, t.s, far < 0.002, C.concrete(got.tags).l, got.unread], ["beam", "120", true, 729, []]);
    const id = await S.writeTag(doc, t.id, { ...t, pts: t.pts.slice(0, 1) }, null, new Map());
    doc = await reload(doc);
    check(`F2 trang xoay ${rot}: ghi đè đúng tag; 5,04 × 0,22 × 0,33 = 0,365904`, [id === t.id, S.read(doc).tags.length, C.concrete(S.read(doc).tags).l], [true, 1, 366]);
  }
  {
    const doc = await PDFDocument.create();
    doc.addPage([700, 600]);
    S.writeScale(doc, SC, "c", new Map());
    await S.writeTag(doc, null, beam([four[0]]), null, new Map());
    await S.writeTag(doc, null, D([1000, 0, 3000, 0]), null, new Map());
    check("F3 đọc file ra đã soi chồng nhau", S.read(doc).tags.map((t) => t.cross), ["line", "line"]);
    const dict = doc.context.lookup(doc.getPages()[0].node.Annots().get(1));
    const raw = JSON.parse(dict.get(S.KEY).decodeText());
    const bad = [["đoạn dài 0", { pts: [[0, 0, 9, 9, "l", [1, 1, 1, 1]]] }], ["thiếu số", { pts: [[0, 0, 9, 9, "l", [1, 1, 5]]] }], ["khổng lồ", { pts: [[0, 0, 9, 9, "l", [0, 0, 1e9, 0]]] }], ["điểm đếm trong dầm", { pts: [[0, 0, 9, 9, "s"]] }], ["đoạn dầm trong tag đếm", { kind: undefined }], ["loại lạ", { kind: "wall" }], ["loại trùng tên hàm có sẵn", { kind: "toString" }]];
    for (const [what, more] of bad) {
      dict.set(PDFName.of("NabuTakeoff"), PDFHexString.fromText(JSON.stringify({ ...raw, ...more })));
      const g = S.read(doc);
      check(`F4 dữ liệu hỏng (${what}): báo, không tính, không xóa`, [g.tags.length, g.unread], [1, [1]]);
    }
  }
  console.log(`takeoff-line: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
