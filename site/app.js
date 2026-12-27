// Nabu PDF landing — feature grid + live download links.
document.getElementById("year").textContent = new Date().getFullYear();

const I = {
  ai: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3z"/><path d="M5 3v4"/><path d="M3 5h4"/>',
  type: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/>',
  pages: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  pen: '<path d="m12 19 7-7 3 3-7 7-3-3z"/><path d="m18 13-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="m2 2 7.586 7.586"/><circle cx="11" cy="11" r="2"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  archive: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  convert: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/>',
  combine: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
  compare: '<circle cx="5" cy="6" r="3"/><path d="M12 6h5a2 2 0 0 1 2 2v7"/><path d="m15 9-3-3 3-3"/><circle cx="19" cy="18" r="3"/><path d="M12 18H7a2 2 0 0 1-2-2V9"/><path d="m9 15 3 3-3 3"/>',
  translate: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
  print: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/>',
  ruler: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3.5 2"/>',
  signature: '<path d="M3 17c2.5 0 3-9 4.5-9S9 15 10.5 15 12 9 13.5 9 15 13 17 13"/><path d="M3 21h18"/><path d="M17 13c1.5 0 2-2 3-2"/>',
  fullscreen: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  split: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 3v18"/>',
  move: '<path d="M12 2v20"/><path d="M2 12h20"/><path d="m5 9-3 3 3 3"/><path d="m9 5 3-3 3 3"/><path d="m15 19-3 3-3-3"/><path d="m19 9 3 3-3 3"/>',
};

// Overview, not a manual. Each card is ONE line: what the app can do for you. The how-to
// lives in the in-app Hướng dẫn sử dụng (F1) and HUONG-DAN-SU-DUNG.md; shortcuts, option
// lists and edge cases do NOT belong here — they made the grid unreadable and went stale
// every release. `full: true` marks what only the full edition has (the Lite edition has no OCR).
const FEATURES = [
  { i: "type", t: "Sửa nội dung PDF", d: "Sửa trực tiếp chữ thật, giữ đúng font và bố cục; tìm &amp; thay thế hàng loạt." },
  { i: "pages", t: "Quản lý trang", d: "Gộp, tách, chèn, xoay, sắp xếp, xoá và đánh số trang." },
  { i: "pen", t: "Chú thích &amp; đo đạc", d: "Hộp chữ, ghi chú, khoanh vùng, nét vẽ; đo kích thước đúng tỷ lệ bản vẽ." },
  { i: "ruler", t: "Bóc khối lượng bản vẽ", d: "Đếm cột, móng; đo dầm, vách, tường, sàn; tính m³ và xuất Excel." },
  { i: "compare", t: "So sánh &amp; chồng lớp", d: "Chỉ ra vùng khác biệt giữa hai bản PDF hoặc hai bản vẽ CAD/Revit." },
  { i: "signature", t: "Ký số &amp; bảo mật", d: "Ký số bằng USB token, đặt mật khẩu, ẩn trang bằng mã hoá AES-256." },
  { i: "archive", t: "Nén, in &amp; chuyển đổi", d: "Nén dung lượng, in từ A4 đến A0, chuyển PDF ↔ ảnh." },
  { i: "translate", t: "Dịch PDF bằng AI", d: "Dịch giữ nguyên bố cục và xuất ra một file PDF mới." },
  { i: "history", t: "Làm việc liền mạch", d: "Nhiều tài liệu bằng tab, chia đôi màn hình, tự lưu và khôi phục khi mất điện." },
  { i: "ai", t: "OCR &amp; bóc tách bằng AI", d: "OCR tiếng Việt, tạo PDF tìm-kiếm-được, bóc tách hợp đồng/hoá đơn ra Excel.", full: true },
];

document.getElementById("feature-grid").innerHTML = FEATURES.map((f) => `
  <div class="group rounded-2xl border border-slate-200 bg-white p-6 shadow-card transition-colors hover:border-brand-300">
    <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">
      <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[f.i]}</svg>
    </div>
    <h3 class="mt-5 flex flex-wrap items-center gap-2 text-lg font-bold">${f.t}${f.full ? '<span class="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-700">Bản đầy đủ</span>' : ""}</h3>
    <p class="mt-2 text-sm leading-relaxed text-ink-muted">${f.d}</p>
  </div>`).join("");

// Live download links from the latest GitHub release (falls back to the
// releases page hrefs already in the HTML).
fetch("https://api.github.com/repos/darkend16987/NabuPDF-Releases/releases/latest")
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((rel) => {
    const v = document.getElementById("dl-version");
    if (v && rel.tag_name) v.textContent = rel.tag_name;
    // The "Cập nhật mới nhất" band carries the same number. Filled in from the
    // release so the two can never disagree; the value in the HTML is the fallback
    // for an offline visitor or a rate-limited API.
    const wn = document.getElementById("whatsnew-version");
    if (wn && rel.tag_name) wn.textContent = rel.tag_name;
    const assets = rel.assets || [];
    const nsis = assets.find((a) => /-x64\.exe$/.test(a.name));
    if (nsis) document.getElementById("dl-installer").href = nsis.browser_download_url;
  })
  .catch(() => {});


// Bản Lite (không OCR) có kênh phát hành RIÊNG — repo khác, nên một lần tra cứu riêng.
// Chưa có release / lỗi mạng ⇒ giữ nguyên href trang releases đã có sẵn trong HTML.
fetch("https://api.github.com/repos/darkend16987/NabuPDF-Lite-Releases/releases/latest")
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((rel) => {
    const v = document.getElementById("dl-version-lite");
    if (v && rel.tag_name) v.textContent = rel.tag_name;
    const nsis = (rel.assets || []).find((a) => /-x64\.exe$/.test(a.name));
    if (nsis) document.getElementById("dl-installer-lite").href = nsis.browser_download_url;
  })
  .catch(() => {});
