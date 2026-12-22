"use strict";

// Lưới cho bản vá nhóm trong suốt của pdf.js (renderer/pdfjs-groups.js + scripts/vendor-libs.js, BI-148).
// Phần thuần: nhóm nào cần nền thật, và file vendor còn mang hai chỗ sửa. PIXEL thì ở `npm run e2e -- blend-groups`.
//
// Chạy:  npm run test:groups

const fs = require("fs");
const path = require("path");
const R = path.join(__dirname, "..", "renderer");
const { createScanner, applyGroupFix } = require(path.join(R, "pdfjs-groups.js"));

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  ok ? pass++ : fail++;
  console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` — got ${JSON.stringify(actual)}`}`);
}

const OPS = { setGState: 9, beginGroup: 76, endGroup: 77, executeOperatorList: undefined };
const mk = () => ({ fnArray: [], argsArray: [] });
const begin = (l, g) => (l.fnArray.push(76), l.argsArray.push([g]), g);
const end = (l, g) => (l.fnArray.push(77), l.argsArray.push([g]));
const bm = (l, v) => (l.fnArray.push(9), l.argsArray.push([[["ca", 1], ["BM", v]]]));

{
  const s = createScanner(OPS);
  const l = mk();
  const plain = begin(l, { n: 1 }); bm(l, "source-over"); end(l, plain);
  const outer = begin(l, { n: 2 }); const inner = begin(l, { n: 3 }); bm(l, "overlay"); end(l, inner); end(l, outer);
  const after = begin(l, { n: 4 }); end(l, after);
  s.scan(l);
  check("nhóm chỉ có Normal: không cần nền", s.needsBackdrop(plain), false);
  check("nhóm chứa Overlay: cần nền", s.needsBackdrop(inner), true);
  check("nhóm cha của nó: cũng cần nền", s.needsBackdrop(outer), true);
  check("nhóm đứng sau: không bị lây", s.needsBackdrop(after), false);
}
for (const [name, extra] of [["isolated", { isolated: true }], ["soft mask", { smask: {} }]]) {
  const s = createScanner(OPS);
  const l = mk();
  const outer = begin(l, {}); const wall = begin(l, extra); const inner = begin(l, {});
  bm(l, "multiply"); end(l, inner); end(l, wall); end(l, outer);
  s.scan(l);
  check(`blend bên trong nhóm ${name}: nhóm trong cần nền, nhóm ngoài thì không`, [s.needsBackdrop(inner), s.needsBackdrop(outer)], [true, false]);
}
{
  const s = createScanner(OPS);
  const l = mk();
  const g = begin(l, {});
  s.scan(l);
  check("operator list tới từng khúc: nhóm chưa đóng coi là cần nền", s.needsBackdrop(g), true);
  const iso = begin(l, { isolated: true });
  s.scan(l);
  check("nhóm ISOLATED chưa đóng: vẫn không bao giờ cần nền", s.needsBackdrop(iso), false);
  end(l, iso);
  end(l, g);
  s.scan(l);
  check("khúc sau tới, nhóm đóng mà không có blend: hết cần", s.needsBackdrop(g), false);
}
{
  class CG { beginGroup() {} endGroup() {} executeOperatorList() {} }
  const before = CG.prototype.beginGroup;
  CG.prototype[76] = before;
  check("vá được", applyGroupFix(CG, { OPS }), true);
  check("vá cả tên lẫn SỐ (pdf.js gọi theo số)", CG.prototype[76] !== before && CG.prototype[76] === CG.prototype.beginGroup, true);
  check("vá lần hai: thôi", applyGroupFix(CG, { OPS }), false);
  check("thiếu CanvasGraphics: báo false, không ném", applyGroupFix(undefined, { OPS }), false);
}
{
  const v = fs.readFileSync(path.join(R, "vendor", "pdf.min.js"), "utf8");
  check("vendor: có lộ CanvasGraphics", v.split("globalThis.pdfjsCanvasGraphics=CanvasGraphics;").length, 2);
  check("vendor: canvas nhóm không bị thu nhỏ ở 4096 px (soft mask lệch chỗ)", /const o=16384,l=16;class CachedCanvases/.test(v), true);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
