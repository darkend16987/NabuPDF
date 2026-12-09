"use strict";

// Đường dẫn theo edition cho các script build (BI-147) — MỘT chỗ, để bốn script khỏi tự suy ra rồi lệch nhau.
//
//   full  → ../dist/sidecar        → desktop/dist-app
//   lite  → ../dist-lite/sidecar   → desktop/dist-app-lite
//
// Hai edition ở HAI thư mục khác nhau là cố ý: dist/sidecar là thứ bộ cài Full đóng gói và là thứ
// check-sidecar-fresh.js đóng dấu — một lần build Lite ghi đè lên nó sẽ lặng lẽ đóng sidecar KHÔNG OCR vào bộ
// cài Full (hoặc ngược lại), đúng loại lỗi chỉ lộ ra ở máy người dùng.
//
// Chọn edition: cờ `--edition lite` trên dòng lệnh, hoặc NABU_EDITION=lite (cùng biến mà sidecar.spec đọc).
// Không có gì ⇒ full.

const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const DESKTOP = path.resolve(__dirname, "..");

function editionFrom(argv, env) {
  const i = argv.indexOf("--edition");
  const fromArg = i >= 0 ? argv[i + 1] : undefined;
  const v = String(fromArg || (env && env.NABU_EDITION) || "full").trim().toLowerCase();
  if (v !== "full" && v !== "lite") throw new Error(`edition không hợp lệ: "${v}" (full | lite)`);
  return v;
}

function pathsFor(edition) {
  const lite = edition === "lite";
  return {
    edition,
    root: ROOT,
    desktop: DESKTOP,
    sidecarOut: path.join(ROOT, lite ? "dist-lite" : "dist", "sidecar"),
    distApp: path.join(DESKTOP, lite ? "dist-app-lite" : "dist-app"),
    npmBuildSidecar: lite ? "build:sidecar:lite" : "build:sidecar",
  };
}

module.exports = { editionFrom, pathsFor };
