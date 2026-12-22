"use strict";

/**
 * Nabu PDF — phần TÍNH của "Đếm cấu kiện" (thuần, không DOM). BI-151.
 *
 * Đây là chỗ DUY NHẤT trong app tạo ra một con số đếm. Sidecar chỉ trả quan sát (nhãn này ở đây, hình kia
 * ở kia); bảng trên màn hình, ô sáng trên trang và file Excel đều lấy từ hàm trong file này — nên không
 * thể có chuyện màn hình ghi 8 mà file ghi 9.
 *
 * Luật chung: cái gì KHÔNG CHẮC thì đưa vào danh sách "cần xem lại", không lặng lẽ bỏ và không lặng lẽ đoán.
 *
 * Tọa độ: point, gốc trên-trái, trang đang hiển thị (đã xoay). Trang đánh số từ 1.
 */
(function () {
  const PT_TO_MM = 25.4 / 72;
  // OCR dưới mức này thì dù đọc ra một mã hợp lệ vẫn phải để người dùng nhìn lại.
  const LOW_CONF = 0.7;

  const CODE = /^([A-ZĐ]{1,4})([\s\-.]{0,3})(\d{1,3}(?:[-.]\d{1,3}){0,2}[A-Z]?)'?$/;
  // "CỘT C1", "DẦM D3-6": tên loại đứng trước mã. Chỉ nhận đúng các từ này — "THÉP D10", "BÊ TÔNG B25" thì không.
  const KIND_WORD = /^(?:CỘT|COT|CỌC|COC|ĐÀI|DAI|MÓNG|MONG|DẦM|DAM|GIẰNG|GIANG|SÀN|SAN|VÁCH|VACH|TƯỜNG|TUONG|COLUMN|PILE|BEAM|FOOTING|SLAB|WALL)\s+(?=[A-ZĐ]{1,4}[\s\-.]{0,3}\d)/;
  const SIZE = /^\(?\s*(\d{2,4})\s*[xX×*]\s*(\d{2,4})\s*\)?$/;
  // Chữ cái OCR hay đọc nhầm từ chữ số, chỉ sửa ở phần SỐ của mã ("GT-I" → "GT-1") và luôn đánh dấu là đoán.
  const LOOKALIKE = { I: "1", L: "1", "|": "1", O: "0", Q: "0", S: "5", B: "8", Z: "2" };

  // OCR trả chuỗi rỗng, hoặc nuốt mất gạch rồi đọc số 1 thành chữ: "CI", "Cl", "GTI".
  const UNREAD = /^(?:[A-ZĐ]{1,3}[Il|])?$/;

  function clean(text) {
    return String(text == null ? "" : text)
      .normalize("NFC")
      .replace(/[‐-―−]/g, "-")
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Hiểu một nhãn. Trả { kind, key, show, size, guess }:
   *   code    mã cấu kiện. `key` để gộp ("C3" = "C-3" = "C 3"), `show` là cách bản vẽ viết. Đ và D là hai
   *           khóa khác nhau (Đ1 là đài, D1 là dầm); chỉ buildRows mới gộp, và chỉ cho nhãn đọc bằng OCR.
   *   size    chỉ có kích thước, "(22x45)" — sẽ được ghép vào mã đứng cạnh.
   *   other   số, ghi chú, chữ thường: không phải cấu kiện.
   *   unsure  trông như mã mà không đọc chắc được: phải đưa ra cho người dùng.
   */
  function parseLabel(raw) {
    const text = clean(raw);
    const up = text.toUpperCase();
    const s = SIZE.exec(up);
    if (s) return { kind: "size", size: s[1] + "x" + s[2] };

    let head = up;
    let size = null;
    // Kích thước đi kèm: "(22x40)", " 300x300", "-300x300", ": 300x300", "(D500)". Phải có dấu ngăn, vì
    // "C1300x300" không biết là C1 + 300 hay C + 1300.
    const tail = /^(.*?)([\s:,\-(]+)(?:(\d{2,4})\s*[X×*]\s*(\d{2,4})|[DØΦ]\s*(\d{2,4}))\s*\)?$/.exec(up);
    const paren = !!tail && tail[2].includes("(");
    if (tail && tail[1] && (tail[3] || paren)) {
      head = tail[1].trim();
      size = tail[3] ? tail[3] + "x" + tail[4] : "D" + tail[5];
    }
    const word = KIND_WORD.exec(head);
    if (word) head = head.slice(word[0].length);
    const m = CODE.exec(head);
    // Chữ thường ("ngày 12", "d10") và từ dài tách rời số ("TANG 2", "TRUC 1") không phải mã cấu kiện.
    if (m && !(m[1].length > 3 && /\s/.test(m[2])) && (word || text.startsWith(m[1]))) return code(m[1], m[3], size, false, head);

    // "GT-I", "DT-S": phần chữ + gạch + MỘT ký tự giống số.
    const g = /^([A-ZĐ]{1,4})-([ILOQSBZ|])$/.exec(head);
    if (g) return code(g[1], LOOKALIKE[g[2]], size, true, g[1] + "-" + LOOKALIKE[g[2]]);
    if (size && !SIZE.test(head) && /[A-ZĐ]/.test(head) && head.length <= 9 && (paren || /\d/.test(head) || /^[A-ZĐ]{1,4}$/.test(head))) return { kind: "unsure", size, show: text };
    if (/^(?=.*\d)(?=.*[A-ZĐ])(?=.*[-/])\S{2,9}$/.test(head) && !/\d{4}/.test(head)) return { kind: "unsure", show: text };
    if (/^[A-ZĐ]{1,4}-$/.test(head)) return { kind: "unsure", show: text };
    // Thép: "2D20", "4T16", "D10 A200", "D8A150", và "Ø6a100" mà OCR đọc thành "06a100".
    if (/^\d{1,2}\s*[A@]\s*\d{2,3}$/.test(head)) return { kind: "other", show: text };
    if (/^\d{0,2}\s*X?\s*[DTØΦ]\s?\d{1,2}(?:\s*[A@]\s*\d{2,3})?$/.test(head)) return { kind: "other", show: text };
    // "C-2 C-3", "C1, C2": nhiều mã trong một cụm. Không biết là mấy cấu kiện ⇒ hỏi, đừng im lặng bỏ qua.
    const many = head.split(/[\s,;+&]+/).filter(Boolean);
    if (many.length > 1 && many.length < 7 && many.every((x) => CODE.test(x))) return { kind: "unsure", show: text };
    // "2C1", "2xC1" (số lượng ghi kèm); "C1 (22x40) H=3600", "C1: xem chi tiết" (mã rồi tới thứ khác).
    if (/^\d{1,2}\s*X?\s*[A-ZĐ]{1,4}-?\d{1,3}[A-Z]?$/.test(up)) return { kind: "unsure", show: text };
    // "C1300x300" viết liền: C1 cỡ 300x300 hay C cỡ 1300x300? Trừ thép hình (H300x150, PL200x10…).
    if (/^(?!(?:H|I|U|V|L|PL|BOX|RHS|SHS|CHS)\d)[A-ZĐ]{1,4}\d{3,7}[X×*]\d{2,4}$/.test(up)) return { kind: "unsure", show: text };
    if (text.length <= 24 && /^[A-ZĐ]{1,4}-?\d{1,3}(?:[-.]\d{1,3}){0,2}[A-Z]?[\s:(,/]/.test(text)) return { kind: "unsure", show: text };
    return { kind: "other", show: text };
  }

  const fold = (s) => s.replace(/Đ/g, "D");

  function code(prefix, num, size, guess, show) {
    return { kind: "code", key: prefix + num.replace(/\./g, "-"), prefix, show, size, guess };
  }

  // ---- hình học --------------------------------------------------------------

  const centre = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const hits = (b, x, y) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];

  /** Khóa ổn định của một mục: quét lại cùng trang thì lựa chọn bỏ/sửa của người dùng vẫn bám đúng chỗ. */
  function itemId(page, bbox) {
    const [x, y] = centre(bbox);
    return page + ":" + Math.round(x * 2) + ":" + Math.round(y * 2);
  }

  /** Khóa của một HÌNH phải gồm cả cỡ: cột nằm giữa đài có cùng tâm, bỏ đài không được bỏ luôn cột. */
  const shapeId = (page, s) => "s" + itemId(page, s.bbox) + ":" + Math.round(s.w * 2) + ":" + Math.round(s.h * 2);

  /** Các trang trong "5, 7-9" (từ 1), hoặc null nếu có bất kỳ mẩu nào sai hay vượt số trang — không đoán hộ. */
  function parsePages(spec, count) {
    const out = new Set();
    for (const tok of String(spec).split(/[,;]/)) {
      if (!tok.trim()) continue;
      const m = /^\s*(\d+)\s*(?:[-‐-―−]\s*(\d+)\s*)?$/.exec(tok);
      if (!m) return null;
      const a = Number(m[1]);
      const b = m[2] ? Number(m[2]) : a;
      if (a < 1 || b < a || b > count) return null;
      for (let p = a; p <= b; p++) out.add(p);
    }
    return out.size ? [...out].sort((x, y) => x - y) : null;
  }

  /** [5, 7, 8, 9] → "5, 7-9". */
  function pageText(pages) {
    const out = [];
    for (const p of pages) {
      const last = out[out.length - 1];
      if (last && last[1] === p - 1) last[1] = p;
      else out.push([p, p]);
    }
    return out.map(([a, b]) => (a === b ? a : a + "-" + b)).join(", ");
  }

  /**
   * Mục có được tính theo các vùng không. region = { page, bbox, mode: "in"|"out", all }.
   * `all` = áp cho mọi trang. Trang nào có ít nhất một vùng "in" thì chỉ tính trong các vùng đó;
   * trang không có vùng "in" nào thì tính cả trang. Vùng "out" luôn thắng.
   */
  function inRegions(page, bbox, regions) {
    const [x, y] = centre(bbox);
    const mine = (regions || []).filter((r) => r.all || r.page === page);
    if (mine.some((r) => r.mode === "out" && hits(r.bbox, x, y))) return false;
    const ins = mine.filter((r) => r.mode === "in");
    return !ins.length || ins.some((r) => hits(r.bbox, x, y));
  }

  // ---- đếm theo nhãn ----------------------------------------------------------

  /** Khoảng cách từ nhãn kích thước tới mã nó thuộc về; Infinity nếu không kề nhau. */
  function sizeDistance(c, s) {
    const h = Math.min(c[2] - c[0], c[3] - c[1], s[2] - s[0], s[3] - s[1]);
    const dx = Math.max(s[0] - c[2], c[0] - s[2], 0);
    const dy = Math.max(s[1] - c[3], c[1] - s[3], 0);
    if (dx > 1.6 * h || dy > 1.6 * h || (dx > 0.3 * h && dy > 0.3 * h)) return Infinity;
    return Math.hypot(dx, dy);
  }

  /**
   * Nhãn thô của MỘT trang → mục đếm được. edits = Map(id → { off?, text? }) do người dùng sửa.
   * Trả { items, review }: `review` là nhãn phải nhìn lại (có `reason`: read | low | guess | font).
   * Mục "low"/"guess" VẪN được đếm (đang nằm trong items) — review chỉ để kiểm; "read"/"font" thì KHÔNG đếm
   * cho tới khi người dùng gõ mã vào.
   */
  function readLabels(page, labels, edits) {
    const ed = edits || new Map();
    const items = [];
    const sizes = [];
    const review = [];
    for (const l of labels || []) {
      const id = itemId(page, l.bbox);
      const e = ed.get(id) || {};
      const typed = typeof e.text === "string";
      const p = parseLabel(typed ? clean(e.text).toUpperCase() : l.text); // gõ "c1" cũng là C1
      // Sửa hoặc xác nhận mã mà không gõ lại kích thước thì kích thước ghi trên nhãn vẫn còn đó.
      const own = typed ? parseLabel(l.text).size || null : null;
      const base = { id, page, bbox: l.bbox, src: l.src, raw: l.text, off: !!e.off, typed };
      if (l.bad && !typed) {
        review.push({ ...base, reason: "font" });
      } else if (p.kind === "code") {
        const it = { ...base, key: p.key, prefix: p.prefix, show: p.show, size: p.size || own };
        items.push(it);
        if (!typed && p.guess) review.push({ ...it, reason: "guess" });
        else if (!typed && l.src === "outline" && !(l.conf >= LOW_CONF)) review.push({ ...it, reason: "low" });
      } else if (p.kind === "size") {
        sizes.push({ bbox: l.bbox, size: p.size });
      } else if (typed && clean(e.text)) {
        // Người dùng tự gõ một tên không theo dạng mã ("CỘT TRÒN"): tôn trọng nguyên văn.
        const t = clean(e.text);
        items.push({ ...base, key: t.toUpperCase(), prefix: t, show: t, size: own });
      } else if (!typed && (p.kind === "unsure" || (l.src === "outline" && UNREAD.test(clean(l.text))))) {
        review.push({ ...base, reason: "read" });
      }
    }
    // Ghép kích thước đứng rời: gần nhất trước, mỗi kích thước dùng một lần.
    const pairs = [];
    items.forEach((it, i) => {
      if (it.size) return;
      sizes.forEach((s, j) => {
        const d = sizeDistance(it.bbox, s.bbox);
        if (d < Infinity) pairs.push([d, i, j]);
      });
    });
    pairs.sort((a, b) => a[0] - b[0]);
    const usedSize = new Set();
    for (const [, i, j] of pairs) {
      if (items[i].size || usedSize.has(j)) continue;
      items[i].size = sizes[j].size;
      usedSize.add(j);
    }
    return { items, review };
  }

  /** "C, GM" → chỉ các mã có phần chữ đúng bằng một trong số đó; "C1" → đúng mã đó. Rỗng = mọi mã. */
  function prefixFilter(spec) {
    const want = String(spec || "")
      .toUpperCase()
      .split(/[\s,;]+/)
      .map((s) => fold(s).replace(/^([A-Z]+)[-.]+/, "$1").replace(/[-.]+$/, ""))
      .filter(Boolean);
    return (item) =>
      !want.length || want.some((w) => w === fold(item.key) || w === fold(String(item.prefix).toUpperCase()));
  }

  // ---- đếm theo hình ----------------------------------------------------------

  /** Hình nhỏ nhất chứa điểm bấm — cột nằm trong ô sàn thì bấm vào cột phải ra cột. */
  function shapeAt(shapes, x, y) {
    let best = null;
    for (const s of shapes || []) {
      if (hits(s.bbox, x, y) && (!best || s.area < best.area)) best = s;
    }
    return best;
  }

  /**
   * Cùng kích thước: hai cạnh và diện tích lệch không quá `tol` (0.02 = 2%), cộng 0,15 pt cho sai số làm tròn
   * tọa độ của PDF. So cạnh đã sắp ngắn/dài nên cột xoay 90° hay xoay chéo vẫn khớp.
   */
  function sameShape(a, b, tol) {
    const near = (p, q) => Math.abs(p - q) <= tol * Math.max(p, q) + 0.15;
    const slack = 0.15 * (a.w + a.h);
    return near(a.w, b.w) && near(a.h, b.h) && Math.abs(a.area - b.area) <= 2 * tol * Math.max(a.area, b.area) + slack;
  }

  /**
   * Đếm mọi hình mẫu cùng lúc: samples = [{ id, name, shape }], scans = [{ page, shapes }].
   * Một hình khớp hai mẫu gần cỡ nhau thì chỉ thuộc về mẫu gần nhất — không bao giờ được đếm hai lần.
   */
  function countShapes(scans, samples, tol, edits) {
    const ed = edits || new Map();
    const gap = (a, b) => Math.abs(a.w - b.w) + Math.abs(a.h - b.h);
    const items = [];
    for (const { page, shapes } of scans) {
      for (const s of shapes || []) {
        let best = null;
        for (const m of samples) {
          if (sameShape(s, m.shape, tol) && (!best || gap(s, m.shape) < gap(s, best.shape))) best = m;
        }
        if (!best) continue;
        const id = shapeId(page, s);
        items.push({
          id, page, bbox: s.bbox, src: "shape", off: !!(ed.get(id) || {}).off, typed: false,
          key: best.id, prefix: best.id, show: best.name, size: paperMm(best.shape).join(" × ") + " mm",
        });
      }
    }
    return items;
  }

  /** Kích thước TRÊN GIẤY (mm). Chưa hiệu chuẩn tỷ lệ nên không bao giờ được gọi là kích thước thật. */
  function paperMm(shape) {
    const r = (v) => Math.round(v * PT_TO_MM * 10) / 10;
    return [r(shape.w), r(shape.h)];
  }

  // ---- gộp --------------------------------------------------------------------

  /** So mã theo kiểu người đọc: C-2 đứng trước C-10. */
  const byCode = (a, b) => String(a).localeCompare(String(b), "vi", { numeric: true });

  const dash = (name) => (/^[A-ZĐ]+-/.test(name) ? 1 : 0);

  /**
   * Gộp mục thành dòng: { key, show, size, count, pages: [{page, count}], ids }.
   * Mục bị bỏ (`off`) hoặc ngoài vùng không bao giờ được cộng. Cùng mã khác kích thước là hai dòng;
   * mã chưa rõ kích thước nhập vào dòng duy nhất cùng mã trên CÙNG TRANG nếu có đúng một.
   *
   * OCR hay đánh rơi nét ngang của Đ, nên nhãn OCR "DC-4" nhập vào "ĐC-4" nếu có nhãn OCR đọc ra Đ; dòng như vậy
   * mang `mixed` để giao diện nói ra. Chữ thật và chữ SHX không rơi dấu: Đ1 và D1 luôn là hai dòng.
   */
  function buildRows(items, regions) {
    const kept = items.filter((it) => !it.off && inRegions(it.page, it.bbox, regions));
    const ocr = (it) => it.src === "outline" && !it.typed;
    const barred = new Map(); // mã bỏ dấu → mã có Đ, theo các nhãn OCR
    for (const it of kept) if (ocr(it) && it.key !== fold(it.key)) barred.set(fold(it.key), it.key);
    const live = kept.map((it) => (ocr(it) && barred.has(it.key) ? { ...it, key: barred.get(it.key), mixed: true } : it));
    const known = new Map(); // trang|mã → Set kích thước
    for (const it of live) {
      if (!it.size) continue;
      const k = it.page + "|" + it.key;
      if (!known.has(k)) known.set(k, new Set());
      known.get(k).add(it.size);
    }
    const rows = new Map();
    for (const it of live) {
      const opts = known.get(it.page + "|" + it.key);
      const size = it.size || (opts && opts.size === 1 ? [...opts][0] : "");
      const k = it.key + "|" + size;
      if (!rows.has(k)) rows.set(k, { id: k, key: it.key, size, count: 0, names: new Map(), byPage: new Map(), ids: [], mixed: false });
      const r = rows.get(k);
      r.count++;
      r.ids.push(it.id);
      if (it.mixed) r.mixed = true;
      r.names.set(it.show, (r.names.get(it.show) || 0) + 1);
      r.byPage.set(it.page, (r.byPage.get(it.page) || 0) + 1);
    }
    return [...rows.values()]
      .map((r) => ({
        id: r.id,
        key: r.key,
        size: r.size,
        count: r.count,
        ids: r.ids,
        mixed: r.mixed,
        // Có gạch nối trước đã (OCR đánh rơi gạch chứ không tự thêm), rồi cách viết gặp nhiều nhất, rồi có Đ.
        show: [...r.names].sort((a, b) => dash(b[0]) - dash(a[0]) || b[1] - a[1] || byCode(b[0], a[0]))[0][0],
        pages: [...r.byPage].sort((a, b) => a[0] - b[0]).map(([page, count]) => ({ page, count })),
      }))
      .sort((a, b) => byCode(a.key, b.key) || byCode(a.size, b.size));
  }

  const total = (rows) => rows.reduce((n, r) => n + r.count, 0);

  /**
   * Bảng để xuất. Cộng của bảng tổng hợp = số dòng của bảng chi tiết = tổng trên màn hình, vì cả ba lấy từ
   * cùng `rows`. `t` là hàm dịch; `info` là các dòng [nhãn, giá trị] ghi ở bảng cuối (file, trang, ghi chú).
   */
  function exportTables(rows, items, opts) {
    const o = opts || {};
    const t = o.t || ((s) => s);
    const byId = new Map(items.map((it) => [it.id, it]));
    const SRC = { text: t("Chữ trong PDF"), shx: t("Chữ SHX của AutoCAD"), outline: t("OCR"), shape: t("Hình") };
    // Với hình thì cỡ là cỡ TRÊN GIẤY; để trống tên cột là người đọc tưởng đó là kích thước thật.
    const size = o.mode === "shape" ? t("Cỡ trên giấy") : t("Kích thước ghi trên nhãn");
    const sum = [];
    const detail = [];
    for (const r of rows) {
      for (const p of r.pages) sum.push([r.show, r.size, p.page, p.count]);
      for (const id of r.ids) {
        const it = byId.get(id);
        const [x, y] = centre(it.bbox);
        detail.push([it.show, r.size, it.page, it.typed ? t("Sửa tay") : SRC[it.src] || it.src, Math.round(x * PT_TO_MM * 10) / 10, Math.round(y * PT_TO_MM * 10) / 10]);
      }
    }
    return [
      { name: t("Tổng hợp"), header: [t("Mã"), size, t("Trang"), t("Số lượng")], rows: sum, sum_col: 3, sum_label: t("Tổng") },
      { name: t("Chi tiết"), header: [t("Mã"), size, t("Trang"), t("Nguồn"), t("X trên giấy (mm)"), t("Y trên giấy (mm)")], rows: detail },
      { name: t("Ghi chú"), header: [t("Mục"), t("Nội dung")], rows: o.info || [], notes: true },
    ];
  }

  const api = {
    LOW_CONF, clean, parseLabel, centre, itemId, shapeId, parsePages, pageText, inRegions, readLabels, prefixFilter,
    shapeAt, sameShape, countShapes, paperMm, buildRows, total, exportTables,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.TakeoffCore = api;
})();
