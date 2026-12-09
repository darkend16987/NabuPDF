"use strict";

// Bản phát hành của app: "full" (có OCR) hay "lite" (không OCR) — BI-147.
//
// MỘT cây mã, hai bộ cài. Khác nhau đúng ba thứ, và cả ba đều đến từ cùng một nguồn này:
//   1. sidecar đóng gói (dist-lite/sidecar: không torch / vietocr / rapidocr / onnxruntime / model),
//   2. cấu hình electron-builder-lite.yml (appId, tên, kênh cập nhật, khoá registry RIÊNG),
//   3. giao diện: ẩn mọi lối vào OCR (renderer/edition.js đọc giá trị main trả về ở đây).
//
// NGUỒN SỰ THẬT: trường `nabuEdition` trong package.json BÊN TRONG bộ cài. electron-builder-lite.yml
// chèn nó bằng `extraMetadata`, nên bản Full (không có trường này) và chạy từ mã nguồn (dev) đều ra "full"
// — không ai phải nhớ đặt cờ gì để Full còn nguyên như trước.
//
// Vì sao không dùng biến môi trường làm nguồn chính: người dùng tự đặt được, và một bản Lite
// "tình cờ" thành Full nhờ một biến môi trường còn sót thì sẽ hiện lại nút OCR trỏ vào sidecar không có
// OCR. NABU_EDITION chỉ được đọc để PROBE/DEV chuyển edition mà khỏi dựng bộ cài (xem resolveEdition).

/**
 * @param {object} pkg   nội dung package.json của app (đã đóng gói hoặc dev)
 * @param {object} [env] process.env — chỉ dùng khi app CHƯA đóng gói (probe/dev)
 * @param {boolean} [packaged] app.isPackaged
 * @returns {"lite"|"full"}
 */
function resolveEdition(pkg, env, packaged) {
  if (pkg && pkg.nabuEdition === "lite") return "lite";
  if (!packaged && env && env.NABU_EDITION === "lite") return "lite";
  return "full";
}

module.exports = { resolveEdition };
