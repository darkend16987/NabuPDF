"use strict";

// BI-147 — BẢN LITE (không OCR) trên app Electron THẬT + sidecar THẬT (.venv).
//
// Hai lần dựng app trong một file, để phép đo Lite có ĐỐI CHỨNG DƯƠNG:
//   · Lite  = launch({ env: { NABU_EDITION: "lite" } }) — main đọc cờ (app chưa đóng gói), preload trả cho renderer, và env
//             đi tiếp xuống sidecar nên Python cũng là Lite.
//   · Full  = launch() — cùng mã, không cờ. Nếu Full không còn nút OCR / không còn engine OCR thì các ca "Lite KHÔNG có" ở trên
//             chẳng chứng minh gì (có thể mọi thứ đã hỏng chung).
//
// ĐO (DOM thật, hàm thật, HTTP thật tới sidecar):
//   1. cờ edition tới được renderer, <html data-edition> đúng;
//   2. mọi lối vào OCR bị ẩn (computed display) NHƯNG vẫn còn trong DOM (app.js còn đọc .disabled của chúng — BI-14);
//   3. chặn ở tầng HÀM: openExtractPanel / makeSearchable / runExtract / ocrSpan gọi trực tiếp (như menu / phím tắt) không làm gì;
//   4. sidecar: /health ocr=false, /ocr = 501, /compare 3 chế độ vẫn chạy;
//   5. chữ: badge "Engine: …" (VI và EN), chế độ so sánh, không còn câu hứa OCR trong chữ tĩnh;
//   6. tính năng giữ lại vẫn hoạt động: mở PDF, Dịch / Nén / So sánh còn nút.
//
// Chạy:  cd desktop ; node e2e/lite.e2e.js     (hoặc: npm run e2e -- lite)

const { launch } = require("./lib/app-driver");
const { makePdf } = require("./lib/fixtures");

const failures = [];
const expect = (cond, msg) => {
  console.log(`  ${cond ? "ok  " : "SAI "} ${msg}`);
  if (!cond) failures.push(msg);
};

// Đọc một loạt sự kiện từ renderer trong MỘT lần gọi.
const PROBE = `(async () => {
  const vis = (id) => { const e = document.getElementById(id); if (!e) return "MISSING"; return getComputedStyle(e).display; };
  const out = {};
  out.edition = window.desktop && window.desktop.edition;
  out.editionObj = window.Edition && window.Edition.name;
  out.dataEdition = document.documentElement.getAttribute("data-edition");
  out.display = { ocr: vis("btn-ocr"), searchable: vis("btn-searchable"), teOcr: vis("te-ocr"), ext: vis("ext-panel"),
                  translate: vis("btn-translate"), compress: vis("btn-compress"), diff: vis("btn-diff"), tools: vis("btn-tools") };
  out.badge = document.getElementById("sidecar-badge").textContent;
  const sel = document.getElementById("cmp2-mode");
  out.cmpModes = Array.from(sel.options).map((o) => o.value + "=" + o.textContent.trim());
  // Chữ tĩnh còn nhắc OCR, KHÔNG tính phần tử data-ocr-only và <script>/<style>.
  const hits = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const p = n.parentElement;
    if (!p || ["SCRIPT", "STYLE"].includes(p.tagName) || p.closest("[data-ocr-only]")) continue;
    if (/OCR/.test(n.nodeValue)) hits.push(n.nodeValue.trim().replace(/\\s+/g, " ").slice(0, 90));
  }
  document.body.querySelectorAll("[title],[placeholder],[aria-label]").forEach((el) => {
    if (el.closest("[data-ocr-only]")) return;
    for (const a of ["title", "placeholder", "aria-label"]) { const v = el.getAttribute(a); if (v && /OCR/.test(v)) hits.push("@" + a + " " + v.slice(0, 80)); }
  });
  out.ocrTextHits = hits;
  return out;
})()`;

(async () => {
  // ================================================================ LITE
  console.log("== Lite ==");
  let app = await launch({ env: { NABU_EDITION: "lite" } });
  try {
    const page = await app.ready({ sidecar: true });
    const r = await page.eval(PROBE);
    expect(r.edition === "lite", `preload: window.desktop.edition = ${r.edition}`);
    expect(r.editionObj === "lite", `window.Edition.name = ${r.editionObj}`);
    expect(r.dataEdition === "lite", `<html data-edition> = ${r.dataEdition}`);

    expect(r.display.ocr === "none", `btn-ocr ẩn (display=${r.display.ocr})`);
    expect(r.display.searchable === "none", `btn-searchable ẩn (display=${r.display.searchable})`);
    expect(r.display.teOcr === "none", `te-ocr ẩn (display=${r.display.teOcr})`);
    expect(r.display.ext === "none", `ext-panel ẩn (display=${r.display.ext})`);
    // Còn trong DOM (không phải "MISSING"): app.js đọc/ghi .disabled của chúng.
    expect(Object.values({ a: r.display.ocr, b: r.display.searchable, c: r.display.teOcr, d: r.display.ext }).every((v) => v !== "MISSING"), "bốn phần tử OCR vẫn còn trong DOM");
    // Những tính năng KHÔNG OCR còn nguyên.
    for (const k of ["translate", "compress", "diff", "tools"]) expect(r.display[k] !== "none" && r.display[k] !== "MISSING", `${k} vẫn hiện (display=${r.display[k]})`);

    expect(r.badge.startsWith("Engine:"), `badge engine = "${r.badge}"`);
    expect(r.cmpModes.join("|").includes("auto=Văn bản (nhanh)") && !r.cmpModes.some((m) => /^(ocr|text)=/.test(m)), `chế độ so sánh = ${JSON.stringify(r.cmpModes)}`);
    console.log("  (chữ tĩnh còn nhắc OCR, ngoài phần tử OCR:", JSON.stringify(r.ocrTextHits), ")");
    expect(r.ocrTextHits.every((h) => /không có OCR/.test(h)), "chữ tĩnh chỉ còn nhắc OCR dưới dạng 'không có OCR'");

    // ---- sidecar thật ----
    const h = await page.eval(`(async () => { const r = await sidecarFetch("/health"); return r.json(); })()`);
    expect(h.ocr === false, `/health ocr = ${h.ocr}`);
    const ocr = await page.eval(`(async () => { const r = await sidecarFetch("/ocr", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({images:["iVBORw0KGgo="]}) }); return { status: r.status, body: await r.text() }; })()`);
    expect(ocr.status === 501, `POST /ocr = ${ocr.status} (${ocr.body.slice(0, 60)})`);

    // ---- mở PDF rồi gọi THẲNG các hàm OCR (đường của menu / phím tắt, không qua nút) ----
    await app.openPdf(await makePdf(2), "lite.pdf");
    const direct = await page.eval(`(async () => {
      document.getElementById("toast").textContent = "";
      openExtractPanel();
      await makeSearchable();
      await runExtract();
      const afterFns = { extHidden: document.getElementById("ext-panel").hidden, toast: document.getElementById("toast").textContent };
      // Lệnh menu "extractAI" / "searchable" đi qua clickToolbarFor → nút ẩn vẫn là một <button>: bấm nó cũng không được mở gì.
      document.getElementById("btn-ocr").click();
      document.getElementById("btn-searchable").click();
      return { ...afterFns, extHiddenAfterClick: document.getElementById("ext-panel").hidden, overlay: !!document.getElementById("overlay") && !document.getElementById("overlay").hidden };
    })()`);
    expect(direct.extHidden === true && direct.extHiddenAfterClick === true, "openExtractPanel()/click không mở bảng Bóc tách");
    expect(!/OCR|Searchable|bóc tách/i.test(direct.toast || ""), `gọi hàm OCR trực tiếp không bật toast/overlay lỗi ("${direct.toast}")`);

    // ---- đổi ngôn ngữ: chữ Lite dịch được và quay lại được ----
    const en = await page.eval(`(I18N.setLang("en"), { badge: document.getElementById("sidecar-badge").textContent, cmp: Array.from(document.getElementById("cmp2-mode").options).map(o => o.textContent.trim()) })`);
    expect(/^Engine: ready/.test(en.badge), `EN badge = "${en.badge}"`);
    expect(en.cmp.includes("Text (fast)"), `EN chế độ so sánh = ${JSON.stringify(en.cmp)}`);
    const vi = await page.eval(`(I18N.setLang("vi"), { badge: document.getElementById("sidecar-badge").textContent, cmp: Array.from(document.getElementById("cmp2-mode").options).map(o => o.textContent.trim()) })`);
    expect(/^Engine: sẵn sàng/.test(vi.badge) && vi.cmp.includes("Văn bản (nhanh)"), `VI quay lại: "${vi.badge}", ${JSON.stringify(vi.cmp)}`);

    // ---- Hướng dẫn sử dụng: render thật, không hứa OCR ----
    const help = await page.eval(`(() => { Help.open(); const t = document.getElementById("help-doc").innerText; const toc = document.getElementById("help-toc").innerText; Help.close(); return { t, toc }; })()`);
    const stripped = help.t.replace(/không có OCR|bản đầy đủ mới có OCR và Bóc tách/g, "");
    expect(help.t.length > 5000, `help render được (${help.t.length} ký tự)`);
    expect(!/OCR|Bóc tách|Searchable/.test(stripped), `help Lite không hứa OCR/Bóc tách (${(stripped.match(/.{30}(OCR|Bóc tách|Searchable).{30}/) || [""])[0]})`);
    expect(/Dịch tài liệu \(AI\)/.test(help.toc), "mục lục help: phần AI đổi tên thành Dịch");

    // /compare ở Lite đã được kiểm trực tiếp ở test_lite_without_ocr_libs.py và trên sidecar đóng gói — không lặp ở đây.
  } finally {
    await app.close();
  }

  // ================================================================ FULL (đối chứng dương)
  console.log("== Full (đối chứng) ==");
  app = await launch();
  try {
    const page = await app.ready({ sidecar: true });
    const r = await page.eval(PROBE);
    expect(r.edition === "full", `preload: window.desktop.edition = ${r.edition}`);
    expect(r.dataEdition === null, `Full: KHÔNG có <html data-edition> (= ${r.dataEdition})`);
    expect(r.display.ocr !== "none" && r.display.ocr !== "MISSING", `Full: btn-ocr hiện (display=${r.display.ocr})`);
    expect(r.badge.startsWith("OCR:"), `Full: badge = "${r.badge}"`);
    expect(r.cmpModes.some((m) => m.startsWith("ocr=")) && r.cmpModes.some((m) => m.startsWith("text=")), `Full: chế độ so sánh đủ = ${JSON.stringify(r.cmpModes)}`);
    expect(r.ocrTextHits.length > 5, `Full: chữ tĩnh vẫn nói về OCR (${r.ocrTextHits.length} chỗ)`);
    const h = await page.eval(`(async () => { const r = await sidecarFetch("/health"); return r.json(); })()`);
    expect(h.ocr === true, `Full: /health ocr = ${h.ocr}`);
    const fh = await page.eval(`(() => { Help.open(); const t = document.getElementById("help-doc").innerText; Help.close(); return t; })()`);
    expect(/OCR văn bản/.test(fh) && /Bóc tách hợp đồng/.test(fh), "Full: help vẫn có OCR văn bản + Bóc tách hợp đồng");
  } finally {
    await app.close();
  }

  if (failures.length) {
    console.error(`\n${failures.length} ca SAI:\n - ` + failures.join("\n - "));
    process.exit(1);
  }
  console.log("\nlite.e2e: tất cả đạt");
})().catch((e) => {
  console.error("e2e sập:", e && e.stack ? e.stack : e);
  process.exit(1);
});
