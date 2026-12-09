"use strict";

// Lưới cho bản Lite = app không có OCR (BI-147). Mọi thứ ở đây là "ghim cấu trúc": một chỗ lệch là bản Lite
// lặng lẽ hỏng ở máy người dùng và không test hành vi nào khác thấy —
//   · cấu hình Lite trỏ sidecar CÓ OCR, hoặc kênh cập nhật của Full (máy Lite tự nâng thành Full),
//   · khoá registry dùng chung (cài hai bản đè nhau),
//   · một lối vào OCR không được ẩn (nút / menu / phím tắt vẫn bấm được vào sidecar không có OCR),
//   · luật viết lại chữ không còn khớp câu gốc (Lite lại hiện chữ "OCR"),
//   · edition.js nạp sau i18n.js (đổi ngôn ngữ trả lại chữ OCR).
//
// Chạy:  node desktop/test/edition.test.js      (hoặc: npm run test:edition)

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const DESKTOP = path.join(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(DESKTOP, ...p), "utf8");

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) pass++;
  else {
    fail++;
    console.error(`FAIL ${name}\n  expected ${b}\n  actual   ${a}`);
  }
}
const ok = (name, cond, detail) => check(name + (cond || !detail ? "" : ` — ${detail}`), !!cond, true);

// ---------------------------------------------------------------------------
// 1. resolveEdition — mặc định là FULL
// ---------------------------------------------------------------------------
const { resolveEdition } = require("../src/edition");
check("full: package.json không có cờ", resolveEdition({}, {}, true), "full");
check("full: không có package.json", resolveEdition(undefined, undefined, true), "full");
check("lite: cờ trong package.json (đã đóng gói)", resolveEdition({ nabuEdition: "lite" }, {}, true), "lite");
check("lite: cờ trong package.json (dev)", resolveEdition({ nabuEdition: "lite" }, {}, false), "lite");
check("cờ lạ ⇒ full", resolveEdition({ nabuEdition: "LITE " }, {}, true), "full");
check("env chỉ có hiệu lực khi CHƯA đóng gói", resolveEdition({}, { NABU_EDITION: "lite" }, false), "lite");
// Bản đã cài không được đổi edition vì một biến môi trường còn sót lại.
check("env bị bỏ qua khi đã đóng gói", resolveEdition({}, { NABU_EDITION: "lite" }, true), "full");

// ---------------------------------------------------------------------------
// 2. Cấu hình electron-builder: Lite khác Full ở đúng những chỗ phải khác
// ---------------------------------------------------------------------------
const FULL = read("electron-builder.yml");
const LITE = read("electron-builder-lite.yml");
/** Giá trị vô hướng của khoá cấp cao nhất; bỏ chú thích cuối dòng. */
const top = (yml, key) => {
  const m = new RegExp("^" + key + ":\\s*(.+?)\\s*(?:#.*)?$", "m").exec(yml);
  return m ? m[1].replace(/^["']|["']$/g, "") : undefined;
};
/** Giá trị vô hướng của khoá lồng 1 cấp: `section:\n  key: value`. */
const nested = (yml, section, key) => {
  const blk = new RegExp("^" + section + ":\\s*\\n((?:[ \\t]+.*\\n?|\\s*\\n)*)", "m").exec(yml);
  if (!blk) return undefined;
  const m = new RegExp("^[ \\t]+" + key + ":\\s*(.+?)\\s*(?:#.*)?$", "m").exec(blk[1]);
  return m ? m[1].replace(/^["']|["']$/g, "") : undefined;
};

ok("appId khác nhau", top(LITE, "appId") && top(LITE, "appId") !== top(FULL, "appId"));
check("appId Lite", top(LITE, "appId"), "com.nabupdf.lite");
check("appId Full không đổi", top(FULL, "appId"), "com.nabupdf.app");
ok("productName Lite khác Full", top(LITE, "productName") !== top(FULL, "productName"));
check("productName Lite", top(LITE, "productName"), "Nabu PDF Lite");

// Kênh cập nhật: Lite KHÔNG ĐƯỢC dùng repo của Full.
check("Full: repo phát hành không đổi", nested(FULL, "publish", "repo"), "NabuPDF-Releases");
ok("Lite: repo phát hành RIÊNG", nested(LITE, "publish", "repo") && nested(LITE, "publish", "repo") !== "NabuPDF-Releases");
check("Lite: repo phát hành", nested(LITE, "publish", "repo"), "NabuPDF-Lite-Releases");
check("Lite: cùng chủ repo", nested(LITE, "publish", "owner"), nested(FULL, "publish", "owner"));

// Sidecar đóng gói.
const sidecarFrom = (yml) => {
  const m = /-\s*from:\s*(\S+)\s*\n\s*to:\s*sidecar\b/.exec(yml);
  return m ? m[1] : undefined;
};
check("Full: sidecar có OCR", sidecarFrom(FULL), "../dist/sidecar");
check("Lite: sidecar KHÔNG OCR", sidecarFrom(LITE), "../dist-lite/sidecar");

// Cờ edition chèn vào package.json trong bộ cài; Full không có.
check("Lite: extraMetadata.nabuEdition", nested(LITE, "extraMetadata", "nabuEdition"), "lite");
ok("Lite: extraMetadata.name riêng (userData + thư mục updater)", nested(LITE, "extraMetadata", "name") === "nabu-pdf-lite");
ok("Full: KHÔNG có extraMetadata", !/^extraMetadata:/m.test(FULL));
const pkg = JSON.parse(read("package.json"));
ok("package.json (Full) không có nabuEdition", !("nabuEdition" in pkg));
ok("package.json name không bị đổi", pkg.name === "nabu-pdf-desktop", pkg.name);

// Thư mục ra + tên file + lối tắt.
check("Lite: thư mục ra riêng", nested(LITE, "directories", "output"), "dist-app-lite");
check("Full: thư mục ra không đổi", nested(FULL, "directories", "output"), "dist-app");
ok("Lite: artifactName có 'Lite'", /artifactName:\s*NabuPDF-Lite-/.test(LITE));
ok("Full: artifactName không đổi", /artifactName:\s*NabuPDF-\$\{version\}-\$\{arch\}/.test(FULL));
check("Lite: shortcutName", nested(LITE, "nsis", "shortcutName"), "Nabu PDF Lite");

// Registry: khoá menu chuột phải RIÊNG.
const nshFull = fs.readFileSync(path.join(DESKTOP, "build", "installer.nsh"), "utf8");
const nshLite = fs.readFileSync(path.join(DESKTOP, "build", "installer-lite.nsh"), "utf8");
const regKey = (s) => /!define NABU_COMBINE_KEY "([^"]+)"/.exec(s)?.[1];
ok("Lite: include installer-lite.nsh", /include:\s*build\/installer-lite\.nsh/.test(LITE));
ok("Full: include installer.nsh không đổi", /include:\s*build\/installer\.nsh/.test(FULL));
ok("khoá registry Lite ≠ Full", regKey(nshLite) && regKey(nshFull) && regKey(nshLite) !== regKey(nshFull));
ok("khoá registry Lite kết thúc NabuCombineLite", /\\NabuCombineLite$/.test(regKey(nshLite) || ""));
ok("nhãn menu Lite ≠ Full", /"MUIVerb" "Gộp bằng Nabu PDF Lite"/.test(nshLite) && /"MUIVerb" "Gộp bằng Nabu PDF"/.test(nshFull));
ok("installer-lite.nsh còn BOM UTF-8", fs.readFileSync(path.join(DESKTOP, "build", "installer-lite.nsh")).slice(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])));
// Hai file chỉ được lệch ở khoá + nhãn: phần lệnh phải y hệt.
const macros = (s) => s.slice(s.indexOf("!macro customInstall")).replace(/NabuCombineLite|NabuCombine/g, "K").replace(/Gộp bằng Nabu PDF Lite|Gộp bằng Nabu PDF/g, "L");
check("phần macro của hai file nsh khớp nhau (trừ khoá + nhãn)", macros(nshLite).replace(/\r\n/g, "\n"), macros(nshFull).replace(/\r\n/g, "\n"));

// Script npm.
for (const s of ["build:sidecar:lite", "build:lite", "prebuild:lite", "release:lite", "prerelease:lite", "checksums:lite"]) {
  ok(`package.json có script ${s}`, !!pkg.scripts[s]);
}
ok("build:lite dùng cấu hình Lite", /electron-builder-lite\.yml/.test(pkg.scripts["build:lite"]));
ok("release:lite dùng cấu hình Lite", /electron-builder-lite\.yml/.test(pkg.scripts["release:lite"]));
ok("build (Full) không bị chạm", pkg.scripts.build === "electron-builder --config electron-builder.yml");
ok("prebuild:lite kiểm sidecar Lite", /--edition lite/.test(pkg.scripts["prebuild:lite"]));
ok("prerelease:lite kiểm sidecar Lite", /--edition lite/.test(pkg.scripts["prerelease:lite"]));

// ---------------------------------------------------------------------------
// 3. Đường dẫn theo edition của script build
// ---------------------------------------------------------------------------
const { editionFrom, pathsFor } = require("../scripts/edition-paths");
check("editionFrom mặc định", editionFrom([], {}), "full");
check("editionFrom cờ", editionFrom(["--edition", "lite"], {}), "lite");
check("editionFrom env", editionFrom([], { NABU_EDITION: "lite" }), "lite");
check("cờ thắng env", editionFrom(["--edition", "full"], { NABU_EDITION: "lite" }), "full");
let threw = false;
try { editionFrom(["--edition", "lite2"], {}); } catch (_) { threw = true; }
ok("edition lạ ⇒ lỗi (không đoán)", threw);
ok("sidecar hai edition ở HAI thư mục", pathsFor("lite").sidecarOut !== pathsFor("full").sidecarOut);
ok("dist-app hai edition khác nhau", pathsFor("lite").distApp !== pathsFor("full").distApp);
ok("Full vẫn là dist/sidecar", /[\\/]dist[\\/]sidecar$/.test(pathsFor("full").sidecarOut));
ok("Lite là dist-lite/sidecar", /[\\/]dist-lite[\\/]sidecar$/.test(pathsFor("lite").sidecarOut));
const freshSrc = read("scripts", "check-sidecar-fresh.js");
ok("check-sidecar-fresh chặn marker của edition kia", /was built as/.test(freshSrc) && /edition/.test(freshSrc));

// ---------------------------------------------------------------------------
// 4. Giao diện: mọi lối vào OCR đều bị ẩn / chặn
// ---------------------------------------------------------------------------
const HTML = read("renderer", "index.html");
const APP = read("renderer", "app.js");
const TEXT_EDIT = read("renderer", "text-edit.js");
const CSS = read("renderer", "app.css");
const MAIN = read("src", "main.js");
const PRELOAD = read("src", "preload.js");

// 4a. edition.js đứng trước i18n.js, và i18n.js có mặt.
const iEd = HTML.indexOf('<script src="edition.js"></script>');
const iI18 = HTML.indexOf('<script src="i18n.js"></script>');
ok("index.html nạp edition.js", iEd > 0);
ok("edition.js đứng TRƯỚC i18n.js", iEd > 0 && iI18 > iEd);
// ...và trước app.js (app.js dùng window.Edition.lite lúc gọi hàm, nhưng khai báo thì phải có mặt từ đầu).
ok("edition.js đứng trước app.js", iEd > 0 && HTML.indexOf('<script src="app.js"></script>') > iEd);

// 4b. Đúng bốn phần tử mang data-ocr-only.
const ocrOnly = [...HTML.matchAll(/<(\w+)\b[^>]*\bid="([^"]+)"[^>]*\bdata-ocr-only\b|<(\w+)\b[^>]*\bdata-ocr-only\b[^>]*\bid="([^"]+)"/g)].map((m) => m[2] || m[4]).sort();
check("phần tử data-ocr-only", ocrOnly, ["btn-ocr", "btn-searchable", "ext-panel", "te-ocr"]);
ok("CSS ẩn [data-ocr-only] khi lite", /html\[data-edition="lite"\]\s*\[data-ocr-only\]\s*\{\s*display:\s*none\s*!important/.test(CSS));

// 4c. Chặn ở tầng HÀM (menu native và phím tắt không đi qua nút nào — BI-26): dòng đầu thân hàm.
const firstStmt = (src, fnRe) => {
  const m = fnRe.exec(src);
  if (!m) return null;
  return src.slice(m.index + m[0].length, m.index + m[0].length + 160);
};
for (const [name, re] of [
  ["openExtractPanel", /function openExtractPanel\(\) \{\r?\n/],
  ["runExtract", /async function runExtract\(\) \{\r?\n/],
  ["makeSearchable", /async function makeSearchable\(\) \{\r?\n/],
]) {
  ok(`app.js: ${name} chặn ở Lite ngay dòng đầu`, /^\s*if \(window\.Edition\.lite\) return;/.test(firstStmt(APP, re) || ""));
}
ok("text-edit.js: ocrSpan chặn ở Lite", /async function ocrSpan\(sp, ta\) \{\r?\n\s*if \(window\.Edition\.lite\) return;/.test(TEXT_EDIT));
ok("text-edit.js: không tự OCR ô chữ lỗi font ở Lite", /if \(sp\.suspect && !te\.edits\[sp\.id\] && !window\.Edition\.lite\) ocrSpan\(sp, ta\);/.test(TEXT_EDIT));

// 4d. Menu native bỏ hai mục OCR ở Lite; main trả edition cho preload.
ok("main.js: IS_LITE từ resolveEdition", /const EDITION = resolveEdition\(require\("\.\.\/package\.json"\), process\.env, app\.isPackaged\);/.test(MAIN));
ok("main.js: menu Công cụ bỏ extractAI + searchable khi Lite", /\.\.\.\(IS_LITE \? \[\] : \[\s*\{ label: L\.extractAI[^\n]*\n\s*\{ label: L\.searchable[^\n]*\n\s*\]\),/.test(MAIN));
ok("main.js: IPC app:edition đồng bộ", /ipcMain\.on\("app:edition", \(e\) => \{\s*e\.returnValue = EDITION;/.test(MAIN));
ok("main.js: app:info có edition", /app:info"[\s\S]{0,200}edition: EDITION/.test(MAIN));
ok("preload.js: edition = sendSync('app:edition')", /edition: ipcRenderer\.sendSync\("app:edition"\)/.test(PRELOAD));

// ---------------------------------------------------------------------------
// 5. renderer/edition.js: chạy thật trong vm, kiểm từng luật viết lại
// ---------------------------------------------------------------------------
function loadEdition(editionName) {
  const attrs = {};
  const win = {
    desktop: editionName === undefined ? undefined : { edition: editionName },
  };
  const doc = {
    readyState: "loading", // ⇒ apply() hoãn tới DOMContentLoaded (không chạy trong vm, không có DOM thật)
    documentElement: { setAttribute: (k, v) => (attrs[k] = v) },
    addEventListener: () => {},
  };
  vm.runInNewContext(read("renderer", "edition.js"), { window: win, document: doc, NodeFilter: { SHOW_TEXT: 4 } });
  return { Edition: win.Edition, attrs };
}

const full = loadEdition("full");
const lite = loadEdition("lite");
const none = loadEdition(undefined);
check("full: Edition.name", full.Edition.name, "full");
check("lite: Edition.name", lite.Edition.name, "lite");
check("không có window.desktop ⇒ full", none.Edition.lite, false);
check("lite đặt data-edition", lite.attrs["data-edition"], "lite");
ok("full KHÔNG đặt data-edition", !("data-edition" in full.attrs));
ok("Edition đóng băng", Object.isFrozen(lite.Edition));

const RULES = lite.Edition.RULES;
ok("có luật viết lại", RULES.length >= 10, String(RULES.length));
// Mỗi luật: nguồn gốc còn tồn tại, và say() áp đúng.
const SOURCES = ["index.html", "app.js", "text-edit.js", "find-replace.js", "batch-variants.js", "compare.js"]
  .map((f) => read("renderer", f))
  .join("\n")
  .replace(/&amp;/g, "&")
  .replace(/\r\n/g, "\n");
for (const [from, to] of RULES) {
  ok(`luật còn khớp nguồn: ${JSON.stringify(from).slice(0, 60)}`, SOURCES.includes(from));
  check(`say áp đúng: ${JSON.stringify(from).slice(0, 50)}`, lite.Edition.say("«" + from + "»"), "«" + to + "»");
  check(`full không đổi chữ: ${JSON.stringify(from).slice(0, 40)}`, full.Edition.say(from), from);
}
// Chữ không liên quan thì để nguyên; không phải chuỗi thì trả nguyên.
check("say: chuỗi lạ nguyên vẹn", lite.Edition.say("Mở PDF trước."), "Mở PDF trước.");
check("say: không phải chuỗi", lite.Edition.say(undefined), undefined);

// Sau khi viết lại, các câu người dùng THẤY ở Lite không còn hứa hẹn OCR: chỉ còn lời xin lỗi "không có OCR".
const promises = [
  "OCR: sẵn sàng",
  "OCR: lỗi",
  "OCR: đang tải…",
  "Engine xử lý trên máy: OCR, nén, tách, so sánh, sửa chữ. KHÔNG gồm tính năng AI — xem badge API bên cạnh.",
  "Đã có API key — Bóc tách và Dịch (AI) dùng được. Bấm để đổi key.",
  "Chưa có API key — Bóc tách và Dịch (AI) sẽ không chạy. Bấm để nhập key.",
  "Cần engine để mở PDF có mật khẩu — chờ badge 'OCR: sẵn sàng' rồi mở lại.",
  "PDF này là bản scan (không có text thật) — tính năng dịch giữ layout chỉ hỗ trợ PDF có text. Hãy chạy Searchable/OCR trước.",
  'PDF này là bản scan (không có text thật) — hãy chạy "OCR văn bản" trong Công cụ trước rồi thử lại.',
  'PDF này không có chữ thật (bản scan) — chạy "OCR văn bản" trong Công cụ trước.',
  "Trang này là ảnh scan — không có chữ để sửa. Hãy dùng Searchable hoặc Bóc tách.",
  "Đang so sánh (có thể OCR — tài liệu nhiều trang sẽ lâu)…",
  "Chữ lỗi font — bấm để tự OCR lấy lại chữ đúng",
];
for (const p of promises) {
  const out = lite.Edition.say(p);
  ok(`Lite hết hứa OCR: ${JSON.stringify(p).slice(0, 55)}`, !/OCR/.test(out.replace(/không có OCR/g, "")), out);
  ok(`mỗi câu gốc trên có thật trong nguồn: ${JSON.stringify(p).slice(0, 45)}`, SOURCES.includes(p), "câu đã đổi trong nguồn — cập nhật luật + danh sách này");
}

// Mọi chuỗi mới sinh ra cho badge / tooltip phải có mục tiếng Anh (i18n khớp theo chuỗi tiếng Việt GỐC của nút).
const I18N = read("renderer", "i18n.js").replace(/\r\n/g, "\n");
for (const key of [
  "Engine: sẵn sàng",
  "Engine: đang tải…",
  "Engine: lỗi",
  lite.Edition.say("Engine xử lý trên máy: OCR, nén, tách, so sánh, sửa chữ. KHÔNG gồm tính năng AI — xem badge API bên cạnh."),
  lite.Edition.say("Đã có API key — Bóc tách và Dịch (AI) dùng được. Bấm để đổi key."),
  lite.Edition.say("Chưa có API key — Bóc tách và Dịch (AI) sẽ không chạy. Bấm để nhập key."),
  lite.Edition.say("Cài đặt — API key cho Bóc tách"),
  lite.Edition.say("Chọn hoặc gõ tên model Gemini dùng cho Bóc tách / Dịch"),
  "Văn bản (nhanh)",
]) {
  ok(`i18n.js có mục EN cho: ${key.slice(0, 55)}`, I18N.includes(JSON.stringify(key)), "thiếu ⇒ giao diện tiếng Anh của Lite lẫn tiếng Việt");
}

console.log(`\nedition: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
