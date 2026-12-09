"use strict";

/**
 * Nabu PDF — bản phát hành "full" / "lite" ở phía giao diện (BI-147).
 *
 * Lite = bản không có OCR. Sidecar đóng gói không có engine OCR (src/utils/edition.py), nên mọi lối vào
 * OCR trên giao diện phải biến mất: nút Bóc tách, mục "OCR văn bản", "OCR ô này", chế độ so sánh OCR,
 * và những câu chữ hứa hẹn OCR. File này làm phần "biến mất / đổi chữ" ở MỘT chỗ.
 *
 * Nguồn edition: window.desktop.edition (preload hỏi main bằng sendSync, nên có từ trước script đầu tiên).
 * Không có `window.desktop` (probe trong trình duyệt thường) ⇒ "full": hành vi cũ, không đổi gì.
 *
 * Làm gì khi lite:
 *   1. <html data-edition="lite">  — app.css ẩn mọi phần tử `[data-ocr-only]` (không xoá khỏi DOM: app.js
 *      còn gọi $("btn-ocr").disabled = … mỗi lần updateToolbar, xoá node là TypeError ⇒ app trắng, BI-14).
 *   2. Viết lại chữ tĩnh trong index.html theo bảng RULES (cùng bảng phục vụ chuỗi động qua Edition.say).
 *   3. Chế độ so sánh: bỏ "text" và "ocr", đổi nhãn "auto" (compare.js đặt mặc định "auto").
 *
 * THỨ TỰ NẠP QUAN TRỌNG: file này phải đứng TRƯỚC i18n.js. i18n dựng sổ đăng ký từ DOM lúc DOMContentLoaded
 * và ghi nhớ chuỗi tiếng Việt GỐC của từng nút; viết lại chữ SAU đó thì lần đổi ngôn ngữ kế tiếp sẽ trả về chữ
 * cũ (có chữ OCR). Viết trước ⇒ chuỗi mới là chuỗi gốc, và chỉ cần có mục EN tương ứng trong i18n.js.
 * (global-scope.test.js ghim luật này.)
 *
 * Mọi chuỗi trong RULES nhắm vào MỘT câu cụ thể đã đọc trong index.html / app.js. Đổi câu gốc ⇒ luật không khớp
 * ⇒ bản Lite lại hiện chữ OCR: edition.test.js kiểm từng luật còn khớp với nguồn.
 */
(function () {
  var lite = false;
  try {
    lite = !!(window.desktop && window.desktop.edition === "lite");
  } catch (_) {}

  // [chuỗi gốc (tiếng Việt, đúng như trong nguồn), chuỗi ở bản Lite]. Khớp theo chuỗi con.
  var RULES = [
    // Badge engine: "OCR: sẵn sàng" → "Engine: sẵn sàng" (cả "OCR: …", "OCR: lỗi", "OCR: đang tải…", và các
    // câu nhắc "chờ badge 'OCR: sẵn sàng'").
    ["OCR: ", "Engine: "],
    ["Engine xử lý trên máy: OCR, nén, tách, so sánh, sửa chữ.", "Engine xử lý trên máy: nén, tách, so sánh, sửa chữ."],
    // Hai tính năng AI → còn Dịch.
    ["Bóc tách và Dịch (AI)", "Dịch (AI)"],
    ["Cài đặt — API key cho Bóc tách", "Cài đặt — API key cho Dịch AI"],
    ["Gemini dùng cho Bóc tách / Dịch", "Gemini dùng cho Dịch"],
    // Công cụ ▾
    ["Xử lý tài liệu: OCR văn bản, dịch,", "Xử lý tài liệu: dịch,"],
    // Màn hình trống
    ["· OCR & bóc tách dữ liệu —", "· Sửa nội dung · Nén · Ký số —"],
    // Cài đặt
    ["Không nhập key thì các tính năng PDF + OCR + Searchable vẫn dùng bình thường.", "Không nhập key thì mọi tính năng PDF vẫn dùng bình thường (chỉ Dịch bằng AI cần key)."],
    ["bộ công cụ PDF & OCR tiếng Việt", "bộ công cụ PDF tiếng Việt (bản Lite — không có OCR)"],
    ["tạo searchable và bóc tách hợp đồng bằng AI.", "dịch bằng AI."],
    // So sánh
    ["PDF scan sẽ được OCR để so sánh (chậm hơn).", "Bản Lite chỉ so sánh được PDF có chữ thật (không phải bản scan)."],
    ["(có thể OCR — tài liệu nhiều trang sẽ lâu)", "(tài liệu nhiều trang sẽ lâu)"],
    // Xuất Office
    [' — nếu là scan hãy chạy "OCR văn bản" trước', ""],
    // Sửa chữ: ô chữ lỗi font (bảng mã .Vn cổ) — bản Full tự OCR lấy lại chữ đúng, Lite thì không có OCR.
    ["Chữ lỗi font — bấm để tự OCR lấy lại chữ đúng", "Chữ lỗi font — nội dung đọc ra có thể sai, bấm để gõ lại"],
    ["Chữ lỗi font — bấm vào ô để OCR lấy lại chữ đúng rồi mới di chuyển.", "Chữ lỗi font — bản Lite không có OCR để lấy lại chữ đúng. Bấm vào ô, gõ lại chữ rồi mới di chuyển."],
    // Thông báo khi gặp PDF scan (app.js / find-replace.js / batch-variants.js / text-edit.js)
    [" Hãy chạy Searchable/OCR trước.", " Bản Lite không có OCR nên chưa xử lý được bản scan."],
    [' — hãy chạy "OCR văn bản" trong Công cụ trước rồi thử lại.', ". Bản Lite không có OCR nên chưa xử lý được bản scan."],
    [' — chạy "OCR văn bản" trong Công cụ trước.', ". Bản Lite không có OCR nên chưa xử lý được bản scan."],
    [" Hãy dùng Searchable hoặc Bóc tách.", " Bản Lite không có OCR nên chưa xử lý được bản scan."],
    ["Chưa có key. Bóc tách và Dịch (AI)", "Chưa có key. Dịch (AI)"],
  ];
  // Ngoại lệ không nằm trong RULES: câu "Tính năng <b>Bóc tách</b> dùng AI Google Gemini …" ở Cài đặt bị thẻ <b> cắt
  // làm ba nút chữ nên không khớp theo chuỗi con — nó được sửa riêng trong apply().

  /** Viết lại một chuỗi tiếng Việt theo RULES. Bản Full: trả nguyên. Dùng cho chuỗi động: t(Edition.say("…")). */
  function say(s) {
    if (!lite || typeof s !== "string") return s;
    for (var i = 0; i < RULES.length; i++) {
      var from = RULES[i][0];
      var to = RULES[i][1];
      if (from !== to && s.indexOf(from) >= 0) s = s.split(from).join(to);
    }
    return s;
  }

  window.Edition = Object.freeze({ name: lite ? "lite" : "full", lite: lite, say: say, RULES: RULES });
  if (!lite) return;

  document.documentElement.setAttribute("data-edition", "lite");

  function apply() {
    // 2. Chữ tĩnh: nút chữ + title/placeholder/aria-label.
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    var n;
    while ((n = walker.nextNode())) {
      var p = n.parentElement;
      if (!p || p.tagName === "SCRIPT" || p.tagName === "STYLE") continue;
      var v = n.nodeValue;
      if (v && v.trim()) {
        var out = say(v);
        if (out !== v) n.nodeValue = out;
      }
    }
    document.body.querySelectorAll("[title],[placeholder],[aria-label]").forEach(function (el) {
      ["title", "placeholder", "aria-label"].forEach(function (a) {
        var cur = el.getAttribute(a);
        if (!cur) return;
        var out = say(cur);
        if (out !== cur) el.setAttribute(a, out);
      });
    });

    // Cài đặt: "Tính năng <b>Bóc tách</b> dùng AI Google Gemini để đọc hợp đồng nên cần API key."
    var notes = document.querySelectorAll("#set-modal .cmp-note");
    notes.forEach(function (p) {
      var b = p.querySelector("b");
      if (b && b.textContent.trim() === "Bóc tách" && /Tính năng\s*$/.test((p.firstChild && p.firstChild.nodeValue) || "")) {
        b.textContent = "Dịch";
        var after = b.nextSibling;
        if (after && after.nodeValue) {
          after.nodeValue = after.nodeValue.replace(
            " dùng AI Google Gemini để đọc hợp đồng nên cần API key.",
            " tài liệu bằng AI Google Gemini nên cần API key."
          );
        }
      }
    });

    // 3. So sánh: không còn "text" / "ocr"; "auto" đổi nhãn (compare.js luôn đặt mặc định "auto").
    var sel = document.getElementById("cmp2-mode");
    if (sel) {
      Array.prototype.slice.call(sel.options).forEach(function (o) {
        if (o.value === "ocr" || o.value === "text") o.remove();
        else if (o.value === "auto") o.textContent = "Văn bản (nhanh)";
      });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
  else apply();
})();
