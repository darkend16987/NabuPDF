"use strict";

// BI-148 — nhóm trong suốt NON-ISOLATED có blend mode, và soft mask trên trang rộng hơn 4096 px, trong APP ELECTRON THẬT.
//
// Lỗi gốc: PDF từ Illustrator — hình tròn Overlay opacity 75% thành đĩa trắng đục; dải gradient bị ngắn khi phóng to.
// Giá trị kỳ vọng tính từ công thức hoà trộn của đặc tả PDF (Multiply: B·S), không phải chép lại từ kết quả của app.
//
// Chạy:  cd desktop ; npm run e2e -- blend-groups      (không cần sidecar)

const { launch } = require("./lib/app-driver");

const failures = [];
const expect = (cond, msg) => {
  console.log(`  ${cond ? "ok  " : "SAI "} ${msg}`);
  if (!cond) failures.push(msg);
};

const B = [200, 40, 80]; // nền
const S = 127.5; // nguồn xám 0.5
const mul = (k) => B.map((b) => b * (1 - k) + ((b * S) / 255) * k); // Multiply với nguồn xám, opacity k

function buildPdf() {
  const objs = [];
  const add = (s) => objs.push(s);
  const stream = (dict, body) => `<<${dict}/Length ${body.length}>>\nstream\n${body}\nendstream`;
  const form = (iso, res, body, extra = "") =>
    stream(`/Type/XObject/Subtype/Form/BBox[0 0 400 400]/Group<</S/Transparency/I ${iso}/K false${extra}>>/Resources<<${res}>>`, body);
  const bg = "0.784314 0.156863 0.313725 rg";
  const at = (x, y, gs, name) => `q 1 0 0 1 ${x} ${y} cm /${gs} gs /${name} Do Q\n`;
  add("<</Type/Catalog/Pages 2 0 R>>");
  add("<</Type/Pages/Kids[3 0 R]/Count 1>>");
  add(
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 400]/Contents 4 0 R/Resources<<" +
      "/ExtGState<</One<</ca 1/BM/Normal>>/Half<</ca .5>>/Gray<</SMask<</S/Luminosity/G 9 0 R>>>>/Right<</SMask<</S/Luminosity/G 10 0 R>>>>>>" +
      "/XObject<</N 5 0 R/I 6 0 R/Nest 7 0 R/InIso 8 0 R>>>>>>",
  );
  add(
    stream(
      "",
      `${bg} 0 0 400 100 re f 0 100 200 100 re f 0 200 400 200 re f\n` +
        `q /Half gs ${bg} 200 100 100 100 re f Q\n` +
        at(0, 0, "Half", "N") + at(100, 0, "One", "N") + at(200, 0, "Half", "I") + at(300, 0, "Gray", "N") +
        at(0, 100, "Half", "Nest") + at(100, 100, "One", "InIso") + at(200, 100, "Half", "N") +
        "q /Right gs 1 g 200 300 200 100 re f Q\n",
    ),
  );
  const MUL = "/ExtGState<</M<</BM/Multiply>>>>";
  const paint = "/M gs .5 g 0 0 100 100 re f";
  add(form(false, MUL, paint));
  add(form(true, MUL, paint));
  add(form(false, "/XObject<</N 5 0 R>>", "/N Do"));
  add(form(true, "/ExtGState<</Half<</ca .5>>>>/XObject<</N 5 0 R>>", `${bg} 0 0 100 100 re f /Half gs /N Do`));
  add(form(false, "", ".5 g -400 -400 1200 1200 re f", "/CS/DeviceGray"));
  add(form(false, "", "1 g 300 0 100 400 re f", "/CS/DeviceGray"));
  let out = "%PDF-1.6\n";
  const off = objs.map((o, i) => {
    const p = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return p;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const CASES = [
  ["opacity 0.5, non-isolated + Multiply (hình tròn Illustrator)", 50, 50, mul(0.5)],
  ["opacity 1, non-isolated + Multiply", 150, 50, mul(1)],
  ["ISOLATED: không được thấy nền (đối chứng)", 250, 50, B.map((b) => b * 0.5 + S * 0.5)],
  ["soft mask xám 50%, non-isolated + Multiply", 350, 50, mul(0.5)],
  ["nhóm lồng nhóm", 50, 150, mul(0.5)],
  ["non-isolated bên trong một nhóm isolated", 150, 150, mul(0.5)],
  // nền chỉ đục 50%: 0.5·(½B) + 0.5·(½S + ½·B·S) rồi đặt lên giấy trắng với alpha 0.75
  ["nền bán trong suốt: không cộng đôi nền", 250, 150, B.map((b) => b / 4 + (S / 2 + (b * S) / 255 / 2) / 2 + 255 / 4)],
  ["ngoài mọi nhóm: nền giữ nguyên", 50, 350, B],
  ["soft mask: phần bị che", 250, 350, B],
  ["soft mask: phần được hiện", 350, 350, [255, 255, 255]],
];

(async () => {
  let app = null;
  try {
    app = await launch();
    const page = await app.ready({ sidecar: false });
    await app.openPdf(buildPdf(), "blend.pdf");
    const near = (a, b) => a && b.every((v, k) => Math.abs(v - a[k]) <= 3);
    const check = (where, got) =>
      CASES.forEach(([name, , , want], i) =>
        expect(near(got[i], want), `${where}: ${name} — ${JSON.stringify(got[i])} ~ ${JSON.stringify(want.map(Math.round))}`),
      );
    const read = `(c) => ${JSON.stringify(CASES.map(([, x, y]) => [x, y]))}.map(([x, y]) =>
      [...c.getContext("2d").getImageData(Math.floor(x / 400 * c.width), Math.floor((1 - y / 400) * c.height), 1, 1).data].slice(0, 3))`;

    await page.waitFor(`state.pageMetas[0] && !state.pageMetas[0].rendering && state.pageMetas[0].canvas.width > 300`, { timeout: 30000, what: "trang 1 vẽ xong" });
    check("khung xem", await page.eval(`(${read})(state.pageMetas[0].canvas)`));

    // 4800 px: trên ngưỡng 4096 mà pdf.js gốc thu nhỏ canvas của nhóm
    for (const scale of [1, 12]) {
      const got = await page.eval(
        `(async () => { const p = await state.pdf.getPage(1); const vp = p.getViewport({ scale: ${scale} });
          const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
          await p.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; return (${read})(c); })()`,
        { timeout: 60000 },
      );
      check(`${400 * scale} px`, got);
    }
    await page.eval(`(state.dirty = false, true)`);
  } catch (e) {
    failures.push("kịch bản lỗi: " + e.message);
    console.log("LỖI:", e.stack);
    if (app) console.log("--- log app (cuối) ---\n" + app.log().slice(-1200));
  } finally {
    if (app) await app.close().catch(() => {});
  }
  if (failures.length) {
    console.log("\nCÓ VẤN ĐỀ:");
    failures.forEach((f) => console.log("  - " + f));
    process.exit(1);
  }
  console.log("\nNhóm trong suốt và soft mask vẽ đúng.");
})();

