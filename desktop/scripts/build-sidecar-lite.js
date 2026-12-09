#!/usr/bin/env node
"use strict";

// Dựng sidecar bản Lite (không OCR) vào dist-lite/sidecar rồi đóng dấu commit — BI-147.
//   npm run build:sidecar:lite
//
// Khác bản Full ở ba điểm, tất cả nằm trong sidecar.spec (đọc NABU_EDITION) chứ không ở đây:
//   · không thu torch / vietocr / rapidocr / onnxruntime / skimage / scipy ... (~750 MB),
//   · không đóng model VietOCR ⇒ KHÔNG chạy tools/fetch_vietocr_model.py (không cần tải 152 MB),
//   · thả file cờ `edition-lite` để sidecar tự biết mình là Lite.
// Chạy bằng Node thay vì chuỗi `set X=Y&& …` trong package.json: cú pháp đặt biến môi trường của cmd/PowerShell
// khác nhau, còn spawn với `env` thì giống nhau ở mọi nơi.
//
// Build dài (vài phút → hàng chục phút): chạy nền, và KIỂM FILE trên đĩa sau khi xong (xem CLAUDE.md).

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { pathsFor } = require("./edition-paths");

const P = pathsFor("lite");
const py = path.join(P.root, ".venv", "Scripts", "python.exe");
if (!fs.existsSync(py)) {
  console.error(`[build-sidecar-lite] không thấy ${py} — tạo venv theo SETUP.md trước.`);
  process.exit(1);
}

const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", cwd: P.root, ...opts });
  if (r.status !== 0) {
    console.error(`[build-sidecar-lite] thất bại: ${cmd} ${args.join(" ")} (mã ${r.status})`);
    process.exit(r.status || 1);
  }
};

run(py, ["-m", "PyInstaller", "sidecar.spec", "--noconfirm", "--distpath", "dist-lite", "--workpath", "build-lite"], {
  env: { ...process.env, NABU_EDITION: "lite" },
});
run(process.execPath, [path.join(__dirname, "write-sidecar-marker.js"), "--edition", "lite"]);

// Kiểm tại chỗ thay vì tin mã thoát: file cờ phải có, và sidecar.exe phải có.
const flag = path.join(P.sidecarOut, "_internal", "edition-lite");
const exe = path.join(P.sidecarOut, "sidecar.exe");
for (const f of [exe, flag]) {
  if (!fs.existsSync(f)) {
    console.error(`[build-sidecar-lite] THIẾU ${f} sau khi build.`);
    process.exit(1);
  }
}
console.log("[build-sidecar-lite] OK:", P.sidecarOut);
