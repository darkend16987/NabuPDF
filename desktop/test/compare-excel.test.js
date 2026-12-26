"use strict";

// Xuất Excel từ màn So sánh (BI-160) — phần chọn dòng gửi sang sidecar, cắt thẳng từ renderer/compare.js.
// Sai ở đây thì file Excel vẫn đẹp, chỉ thiếu một khác biệt hoặc ghép nhầm vị trí A/B.
//
// Chạy:  cd desktop ; npm test -- compare-excel

const fs = require("fs");
const path = require("path");

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) pass++;
  else {
    fail++;
    process.stderr.write(`FAIL ${name}\n  expected ${b}\n  actual   ${a}\n`);
  }
}

const read = (f) => fs.readFileSync(path.join(__dirname, "..", "renderer", f), "utf8");
const SRC = read("compare.js");
function lift(name) {
  const at = SRC.indexOf("function " + name + "(");
  if (at < 0) throw new Error(`${name}() không còn trong compare.js`);
  let depth = 0;
  for (let i = SRC.indexOf("{", at); i < SRC.length; i++) {
    if (SRC[i] === "{") depth++;
    else if (SRC[i] === "}" && --depth === 0) return SRC.slice(at, i + 1);
  }
  throw new Error("ngoặc không khớp: " + name);
}
const make = new Function("cmp", `${lift("canSelect")}\n${lift("excelRows")}\nreturn excelRows;`);

const cmp = {
  mode: "drawing",
  aBoxes: { 0: [[1, 2, 3, 4, "rep"], [5, 6, 7, 8, "del"]], 1: [[0, 0, 9, 9, "del"]] },
  bBoxes: { 0: [[11, 12, 13, 14, "rep"], [15, 16, 17, 18, "del"]], 2: [[0, 0, 8, 8, "ins"]] },
  changes: [
    { type: "replace", a_page: 0, b_page: 0, a_box: [0, 0], b_box: [0, 0] },
    { type: "delete", a_page: 0, b_page: 0, a_box: [0, 1], b_box: [0, 1] },
    { type: "delete", a_page: 1, b_page: null, a_box: [1, 0], b_box: null },
    { type: "insert", a_page: null, b_page: 2, a_box: null, b_box: [2, 0] },
  ],
  sel: new Set([0, 1, 3]),
};
const rows = make(cmp);

check("đủ mọi khác biệt, hộp A và B đúng bên, bỏ nhãn loại ở cuối hộp", rows(), [
  { type: "replace", a_page: 0, b_page: 0, a_box: [1, 2, 3, 4], b_box: [11, 12, 13, 14] },
  { type: "delete", a_page: 0, b_page: 0, a_box: [5, 6, 7, 8], b_box: [15, 16, 17, 18] },
  { type: "delete", a_page: 1, b_page: null, a_box: [0, 0, 9, 9], b_box: null },
  { type: "insert", a_page: null, b_page: 2, a_box: null, b_box: [0, 0, 8, 8] },
]);
cmp.sel = new Set([1]);
check("bỏ tick thì không xuất; trang bị bỏ khỏi B (không tick được) vẫn có mặt", rows().map((r) => [r.type, r.a_page]), [["delete", 0], ["delete", 1]]);
cmp.sel = new Set();
cmp.changes = [cmp.changes[2]];
check("chỉ có trang bị bỏ: không có ô tick nào, vẫn xuất", rows().length, 1);

// Nối dây: nút có thật, được gắn, và hai PDF đi qua pdfJsonBody (BI-24), không qua JSON.stringify.
const body = lift("exportExcel");
check("nút có trong index.html và được gắn", [/id="compare-xlsx"[^>]*hidden/.test(read("index.html")), /on\("compare-xlsx", exportExcel\)/.test(SRC)], [true, true]);
check("hai PDF đi qua pdfJsonBody", /pdfJsonBody\(\s*\{ pdf_a_b64: cmp\.a\.bytes, pdf_b_b64: cmp\.b\.bytes \}/.test(body), true);
check("tooltip có bản tiếng Anh", read("i18n.js").includes('"' + read("index.html").match(/id="compare-xlsx"[^>]*title="([^"]+)"/)[1] + '"'), true);

console.log(`\ncompare-excel: ${pass} pass, ${fail} fail`);
process.exitCode = fail ? 1 : 0;
