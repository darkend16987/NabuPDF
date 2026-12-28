"use strict";

/**
 * Nabu PDF — phần TÍNH của "Đếm cấu kiện" (thuần, không DOM). BI-151.
 *
 * Đây là chỗ DUY NHẤT trong app tạo ra một con số đếm (m³ thì ở takeoff-volume.js, BI-153). Sidecar chỉ trả quan sát (nhãn này ở đây, hình kia
 * ở kia); bảng trên màn hình, ô sáng trên trang và file Excel đều lấy từ hàm trong file này — nên không
 * thể có chuyện màn hình ghi 8 mà file ghi 9.
 *
 * Luật chung: cái gì KHÔNG CHẮC thì đưa vào danh sách "cần xem lại", không lặng lẽ bỏ và không lặng lẽ đoán.
 *
 * Tọa độ: point, gốc trên-trái, trang đang hiển thị (đã xoay). Trang đánh số từ 1.
 */
(function () {
  const Area = (typeof window !== "undefined" && window.TakeoffArea) || (typeof require === "function" ? require("./takeoff-area.js") : null);
  const Line = (typeof window !== "undefined" && window.TakeoffLine) || (typeof require === "function" ? require("./takeoff-line.js") : null);
  const Wall = (typeof window !== "undefined" && window.TakeoffWall) || (typeof require === "function" ? require("./takeoff-wall.js") : null);
  const Vol = (typeof window !== "undefined" && window.TakeoffVolume) || (typeof require === "function" ? require("./takeoff-volume.js") : null);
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
          id, page, bbox: s.bbox, area: s.area, src: "shape", off: !!(ed.get(id) || {}).off, typed: false,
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

  // ---- tag đã lưu (đợt 2, BI-152) -----------------------------------------------
  //
  // Một TAG là một nhóm điểm cùng mã, cùng kích thước, trên MỘT trang:
  //   { id, page, kind, name, size, cat, floor, zone, mat, note, sched, calc, sec, unit, h, z0, z1, color, pts: [{ bbox, src, a? }] }
  // kind = "" là tag đếm; "slab" là sàn (BI-154): mỗi điểm là một vùng vẽ tay { …, src: "region", ring, holes, subs }.
  // "beam" là dầm (BI-155): mỗi điểm là một đoạn thông thủy { …, src: "line", seg: [x0, y0, x1, y1] }.
  // "wall" là vách (BI-156): mỗi điểm là một đoạn vách { …, src: "wall", path, closed, side }; tag có thêm th (dày) và doors (cửa).
  // "brick" là tường xây (BI-157): điểm như vách; thêm s (dầm hoặc sàn phía trên) và conc (bê tông trong tường); mat là loại gạch. Khối lượng của
  // nó là KHỐI XÂY: mọi chỗ cộng bê tông phải bỏ nó ra.
  // calc…z1 là các ô bê tông (takeoff-volume.js), a là diện tích hình trên giấy (pt²).
  // Thuộc tính nằm ở từng tag chứ không ở một danh mục chung: cùng mã C-1 nhưng trang 16 là tầng 1, trang 17 là
  // tầng 2; và danh mục cấp tài liệu bị mất khi ghép hoặc tách file. Số lượng LUÔN là pts.length, không lưu riêng.

  const FIELDS = ["name", "size", "cat", "floor", "zone", "mat", "note", "sched", ...Vol.FIELDS];
  const COLORS = ["#e11d48", "#2563eb", "#16a34a", "#d97706", "#7c3aed", "#0891b2", "#be185d", "#4d7c0f", "#b45309", "#4338ca"];

  /** "C-1" = "C1" = "c 1"; tên tự đặt ("Cột tròn") thì so nguyên văn, không phân biệt hoa thường. */
  function tagKey(name) {
    const p = parseLabel(clean(name).toUpperCase());
    return p.kind === "code" && !p.guess && !p.size ? p.key : clean(name).toUpperCase();
  }

  /** "22 X 40" = "22x40". */
  const normSize = (s) => clean(s).replace(/(\d)\s*[xX×*]\s*(?=\d)/g, "$1x");

  /** Sàn S1 với nhãn "S1" đếm được là hai thứ. Hai sàn, hai dầm cùng tên mà khác tầng hay khác kích thước cũng là hai tag. */
  const MEASURED = { slab: ["h"], beam: ["sec", "s"], wall: ["th", "h", "z0", "z1"], brick: ["th", "h", "z0", "z1", "s"] };
  const sameTag = (a, b) =>
    a.page === b.page && (a.kind || "") === (b.kind || "") && tagKey(a.name) === tagKey(b.name) && normSize(a.size) === normSize(b.size) &&
    (!MEASURED[a.kind] || (text(a.floor).toUpperCase() === text(b.floor).toUpperCase() && MEASURED[a.kind].every((f) => (a[f] || "") === (b[f] || "")))) &&
    (!Wall.is(a) || text(a.zone).toUpperCase() === text(b.zone).toUpperCase()) && // hai diện vách ở hai trục có cửa riêng
    (a.kind !== "brick" || text(a.mat).toUpperCase() === text(b.mat).toUpperCase()); // hai loại gạch là hai đầu mục

  const srcClass = (src) => (["shape", "manual", "region", "line", "wall"].includes(src) ? src : "label");

  /** Hai hình có khung gần bằng nhau. Cột 220x400 đứng giữa đài, hay viền bê tông lót quanh đài, thì không. */
  function sameSize(a, b) {
    return [0, 1].every((i) => {
      const x = a.bbox[i + 2] - a.bbox[i];
      const y = b.bbox[i + 2] - b.bbox[i];
      return Math.abs(x - y) <= Math.max(0.5, 0.03 * Math.max(x, y));
    });
  }
  const bothShape = (a, b) => a.src === "shape" && b.src === "shape";

  /** Hai điểm là MỘT cấu kiện: cùng chỗ, và nếu đều đếm theo hình thì cùng cỡ (cột nằm đúng tâm đài là hai cấu kiện). */
  const samePoint = (a, b) => sameSpot(a, b) && !(bothShape(a, b) && !sameSize(a, b));

  /** Hai điểm nằm cùng chỗ. Khác cách đếm (nhãn / hình) thì không bao giờ trùng ở đây — việc đó của nearPairs. */
  function sameSpot(a, b) {
    if (a.ring || b.ring) return !!(a.ring && b.ring) && Area.relation(a.ring, b.ring) === "same"; // cột đứng giữa sàn không phải là sàn
    if (a.seg || b.seg) return !!(a.seg && b.seg) && [b.seg, [...b.seg.slice(2), ...b.seg.slice(0, 2)]].some((s) => s.every((v, i) => Math.abs(v - a.seg[i]) <= 0.5));
    if (a.path || b.path) return !!(a.path && b.path) && a.closed === b.closed && a.side === b.side && a.path.length === b.path.length && a.path.every((p, i) => Math.hypot(p[0] - b.path[i][0], p[1] - b.path[i][1]) <= 0.5);
    const [ax, ay] = centre(a.bbox);
    const [bx, by] = centre(b.bbox);
    const ca = srcClass(a.src);
    const cb = srcClass(b.src);
    if (ca === cb && Math.hypot(ax - bx, ay - by) <= 2) return true;
    return (ca === "manual" || cb === "manual") && (hits(a.bbox, bx, by) || hits(b.bbox, ax, ay));
  }

  /**
   * Ghép nhãn với hình nằm cạnh nó, một–một, gần nhất trước. labels, shapes = [{ page, bbox }].
   * Nhãn xa hơn 6 lần chiều cao chữ thì coi như không thuộc về hình nào. Trên hồ sơ thật, nhãn cột xa nhất cách cột
   * 4,8 lần chiều cao chữ, còn cột kế bên cách 18 lần.
   */
  function nearPairs(labels, shapes) {
    const cand = [];
    labels.forEach((l, i) => {
      const b = l.bbox;
      const reach = 6 * Math.min(b[2] - b[0], b[3] - b[1]);
      shapes.forEach((s, j) => {
        if (s.page !== l.page) return;
        const c = s.bbox;
        const d = Math.hypot(Math.max(b[0] - c[2], c[0] - b[2], 0), Math.max(b[1] - c[3], c[1] - b[3], 0));
        if (d <= reach) cand.push([d, i, j]);
      });
    });
    cand.sort((a, b) => a[0] - b[0]);
    const ofLabel = new Map();
    const ofShape = new Map();
    for (const [, i, j] of cand) {
      if (ofLabel.has(i) || ofShape.has(j)) continue;
      ofLabel.set(i, j);
      ofShape.set(j, i);
    }
    return { ofLabel, ofShape };
  }

  /**
   * So hai cách đếm, theo từng mã và từng vị trí. Chỉ xét các trang đã quét bằng CẢ HAI cách.
   * loneLabels / loneShapes là id của những cái không có bạn — chính là chỗ phải mở bản vẽ ra xem.
   */
  function compare(labelItems, shapeItems, regions, pages) {
    const live = (items) => items.filter((it) => !it.off && pages.includes(it.page) && inRegions(it.page, it.bbox, regions));
    const shapes = live(shapeItems);
    const labels = live(labelItems);
    const { ofLabel, ofShape } = nearPairs(labels, shapes);
    const at = new Map(labels.map((l, i) => [l.id, i]));
    const byKey = new Map();
    for (const r of buildRows(labels, null)) {
      if (!byKey.has(r.key)) byKey.set(r.key, { key: r.key, show: r.show, labels: 0, shapes: 0 });
      const g = byKey.get(r.key);
      g.labels += r.count;
      g.shapes += r.ids.filter((id) => ofLabel.has(at.get(id))).length;
    }
    return {
      rows: [...byKey.values()],
      labels: labels.length,
      shapes: shapes.length,
      loneLabels: labels.filter((_, i) => !ofLabel.has(i)).map((l) => l.id),
      loneShapes: shapes.filter((_, j) => !ofShape.has(j)).map((s) => s.id),
    };
  }

  /** Dòng kết quả → tag chưa ghi: mỗi dòng, mỗi trang một tag. */
  function rowsToTags(rows, items, isShape) {
    const byId = new Map(items.map((it) => [it.id, it]));
    const out = [];
    for (const r of rows) {
      for (const p of r.pages) {
        const pts = r.ids.map((id) => byId.get(id)).filter((it) => it.page === p.page).map((it) => ({ bbox: it.bbox, src: it.src, ...(it.area > 0 ? { a: it.area } : null) })); // a: diện tích trên giấy (pt²)
        // Cỡ của hình là cỡ TRÊN GIẤY: không được ghi thành kích thước cấu kiện.
        out.push({ page: p.page, name: r.show, size: isShape ? "" : r.size, pts });
      }
    }
    return out;
  }

  /**
   * Hai dòng kết quả cùng tên, cùng kích thước trên một trang (hai hình mẫu cùng đặt là "C1") là MỘT tag. Hai hình lồng nhau
   * cùng tên thì không biết lấy diện tích nào: tên vào `nested`, người gọi phải từ chối.
   */
  function mergeFresh(fresh, nested) {
    const out = [];
    for (const f of fresh) {
      let g = out.find((t) => sameTag(t, f));
      if (!g) out.push((g = { ...f, pts: [] }));
      for (const p of f.pts) {
        const twin = g.pts.find((q) => sameSpot(p, q));
        if (!twin) g.pts.push(p);
        else if (nested && !samePoint(p, twin)) nested.add(f.name);
      }
    }
    return out;
  }

  /**
   * Đưa các tag mới vào danh sách đã có mà không nhân đôi. mode = "add" (giữ điểm cũ) | "replace" (bỏ điểm cũ mà lần
   * đếm này không thấy; điểm đặt tay luôn được giữ). Trả { changes: [{ target|null, tag }], added, same, stale, moved }:
   * `tag` là nội dung đầy đủ phải ghi (hết điểm thì xóa tag), `stale` là số điểm cũ không gặp lại (đã bỏ nếu mode là
   * replace). Một vị trí chỉ thuộc về một mã: điểm đang nằm ở tag khác (đổi tên mẫu, sửa mã đọc nhầm, vừa ghép được
   * kích thước) thì được CHUYỂN sang, và `moved` = { n, names, lost } để giao diện hỏi trước; `lost` là các giá trị của tag cũ
   * không đi theo được. `resized` là số điểm có sẵn mà lần đếm này thấy một hình khác cỡ ở đúng chỗ đó: lấy hình mới.
   */
  function planSave(fresh, tags, mode) {
    const nested = new Set();
    const list = mergeFresh(fresh, nested);
    const names = new Set();
    let moved = 0;
    const givers = new Map(); // tag mới → các tag cũ nhường điểm cho nó. Nhường HẾT thì chỉ là đổi tên, thuộc tính đi theo
    const work = tags.map((t) => {
      const rivals = list.filter((f) => f.page === t.page && !sameTag(f, t));
      const pts = t.pts.filter((q) => {
        const f = rivals.find((r) => r.pts.some((p) => samePoint(p, q)));
        if (!f) return true;
        moved++;
        names.add(t.name);
        givers.set(f, (givers.get(f) || new Set()).add(t));
        return false;
      });
      return { target: t, tag: { ...t, pts } };
    });
    const made = [];
    let added = 0;
    let same = 0;
    let stale = 0;
    let resized = 0;
    const lost = new Set();
    for (const f of list) {
      const twins = work.filter((w) => sameTag(w.target, f));
      const old = [...(givers.get(f) || [])];
      const drops = (final) => {
        for (const g of old) for (const k of FIELDS.slice(2)) if (text(g[k]) && text(g[k]) !== text(final[k])) lost.add(k === "calc" ? "calc:" + g.calc : text(g[k]));
      };
      for (const w of twins) {
        w.tag.pts = w.tag.pts.filter((q) => {
          const seen = srcClass(q.src) === "manual" || f.pts.some((p) => sameSpot(p, q));
          if (!seen) stale++;
          return seen || mode !== "replace";
        }).map((q) => {
          // Điểm lưu từ trước chưa có diện tích (đặt tay, bản cũ) mà lần đếm này có: bổ sung, nếu không thì không bao giờ ra m³.
          const p = f.pts.find((x) => x.a && sameSpot(x, q));
          if (!p) return q;
          if (!q.a) return { ...q, a: p.a };
          if (Math.abs(p.a - q.a) <= 0.03 * Math.max(p.a, q.a)) return q;
          resized++;
          return q.src === "shape" ? p : { ...q, a: p.a };
        });
      }
      const extra = f.pts.filter((p) => !twins.some((w) => w.tag.pts.some((q) => sameSpot(p, q))));
      same += f.pts.length - extra.length;
      added += extra.length;
      if (twins.length) {
        twins[0].tag.pts = twins[0].tag.pts.concat(extra);
        keepAlien(twins[0].tag, old);
        drops(twins[0].tag);
      } else if (extra.length) {
        const gone = old.length && old.every((o) => work.find((w) => w.target === o).tag.pts.length === 0);
        // Các tag cũ ghi khác nhau thì để TRỐNG: lấy của một tag là gán chiều cao của nó cho cấu kiện của tag kia.
        const agree = (k) => (old.every((o) => text(o[k]) === text(old[0][k])) ? old[0][k] : k === "sched" ? null : "");
        const from = gone ? Object.fromEntries(FIELDS.slice(2).map((k) => [k, f[k] == null || f[k] === "" ? agree(k) : f[k]])) : null;
        const tag = { ...f, ...from, pts: extra };
        if (gone) keepAlien(tag, old);
        drops(tag);
        made.push({ target: null, tag });
      }
    }
    const touched = work.filter((w) => w.tag.pts.length !== w.target.pts.length || w.tag.pts.some((p, i) => p !== w.target.pts[i]));
    return { changes: [...touched, ...made], added: added - moved < 0 ? 0 : added - moved, same, stale, resized, nested: [...nested].sort(byCode), moved: { n: moved, names: [...names].sort(byCode), lost: [...lost] } };
  }

  /**
   * Các điểm sắp ghi nằm ngay cạnh một điểm đã đếm bằng CÁCH KHÁC: cùng một cây cột, sắp bị cộng hai lần. Điểm đặt tay
   * nằm trên cột nên ở đây được coi như hình. Hai hình lồng nhau khác tên cũng hỏi: cột trên đài thì đúng là hai, còn viền
   * bê tông lót quanh đài thì là một. Trả { n, names }. `tags` là các tag sẽ còn lại sau khi ghi.
   */
  function doubled(fresh, tags) {
    const flat = (list, label) => list.flatMap((t) => t.pts.filter((p) => !p.ring && !p.seg && !p.path && (srcClass(p.src) === "label") === label).map((p) => ({ page: t.page, bbox: p.bbox, name: t.name })));
    const names = new Set();
    let n = 0;
    for (const mine of [true, false]) {
      const a = flat(fresh, mine);
      const b = flat(tags, !mine);
      const [l, s] = mine ? [a, b] : [b, a];
      const { ofLabel } = nearPairs(l, s);
      n += ofLabel.size;
      for (const [i, j] of ofLabel) names.add((mine ? s[j] : l[i]).name);
    }
    for (const f of fresh) {
      for (const t of tags) {
        if (t.page !== f.page || sameTag(t, f)) continue;
        const k = f.pts.filter((p) => t.pts.some((q) => bothShape(p, q) && sameSpot(p, q) && !sameSize(p, q))).length;
        n += k;
        if (k) names.add(t.name);
      }
    }
    return { n, names: [...names].sort(byCode) };
  }

  /** Giá trị chung của các tag đang chọn; null = mỗi tag một khác. */
  function commonFields(tags) {
    const out = {};
    for (const f of FIELDS) {
      const vals = new Set(tags.map((t) => (t[f] == null ? "" : String(t[f]))));
      out[f] = vals.size === 1 ? [...vals][0] : null;
    }
    return out;
  }

  /** Đọc ô "số theo bảng thống kê": "" → null, số nguyên ≥ 0 → số, còn lại → undefined (gõ sai). */
  function parseCount(text) {
    const s = clean(text);
    if (!s) return null;
    return /^\d{1,6}$/.test(s) ? Number(s) : undefined;
  }

  /**
   * Sửa hàng loạt: `patch` chỉ chứa ô người dùng ĐÃ sửa. Đổi tên thành một tag có sẵn trên cùng trang thì hai tag nhập
   * làm một (không trùng điểm). Trả { changed: [tag], removed: [tag], into: [tên], lost: [giá trị bị bỏ khi gộp] }.
   */
  function planPatch(tags, ids, patch) {
    const pick = new Set(ids);
    // Mỗi loại chỉ nhận ô của mình. Chọn chung cột với sàn rồi ghi tiết diện, cao độ: phần đó không dành cho sàn, mà ô của nó thì ẩn khi chọn
    // riêng sàn nên người dùng không xóa được.
    const OWN = {
      "": { not: ["s", "th", "doors", "conc", "tf", "tp"], calc: (v) => v !== "len" },
      slab: { not: ["sec", "unit", "z0", "z1", "s", "th", "doors", "conc", "tf", "tp"], calc: (v) => v === "shape" || v === "none" },
      beam: { not: ["unit", "h", "z0", "z1", "sched", "th", "doors", "conc", "tf", "tp"], calc: (v) => v === "len" || v === "none" },
      wall: { not: ["sec", "unit", "s", "sched", "conc", "tf", "tp"], calc: (v) => v === "len" || v === "none" },
      brick: { not: ["sec", "unit", "sched"], calc: (v) => v === "len" || v === "none" },
    };
    // Của dầm là chiều dày sàn, của tường là dầm hoặc sàn phía trên: chọn lẫn hai loại thì không biết số gõ vào dành cho loại nào.
    if (["beam", "brick"].every((k) => tags.some((t) => pick.has(t.id) && t.kind === k))) for (const k of ["beam", "brick"]) OWN[k].not.push("s");
    // Tiết diện gõ cho cả cột lẫn dầm là gõ cho cột: ô của dầm chỉ nhận khi mọi tag đang chọn là dầm.
    if (tags.some((t) => pick.has(t.id) && t.kind !== "beam")) OWN.beam.not.push("sec");
    const mine = (kind) => Object.fromEntries(Object.entries(patch).filter(([k, v]) => !OWN[kind].not.includes(k) && !(k === "calc" && !OWN[kind].calc(v))));
    const next = tags.map((t) => ({ ...t, ...(pick.has(t.id) ? mine(t.kind || "") : null) })); // bản sao: không bao giờ sửa vào danh sách đang hiện
    const removed = [];
    const into = [];
    const lost = new Set();
    const bare = []; // diện tường khai trát khác nhau nên phần trát để trống sau khi gộp
    /** Khai trát của một diện, chỉ phần có tác dụng: chiều cao trát trong không nghĩa gì khi không có mặt trong. */
    const coat = (t) => (t.tf || "") + "/" + (Vol.FACES[t.tf] && Vol.FACES[t.tf][0] ? t.tp || "" : "");
    const changed = new Set(next.filter((t) => pick.has(t.id)));
    const kept = [];
    for (const t of next) {
      const twin = kept.find((k) => sameTag(k, t));
      if (!twin || !(pick.has(t.id) || pick.has(twin.id))) {
        kept.push(t);
        continue;
      }
      twin.pts = twin.pts.slice();
      const had = twin.pts.length;
      for (const p of t.pts) if (!twin.pts.some((q) => sameSpot(p, q))) twin.pts.push(p);
      // Hai ô trát để trống là có nghĩa ("chưa khai", "hết chiều cao tường"): lấy của bên kia thì m² trát đổi mà không ai biết. Khác nhau thì
      // để cả diện thành chưa khai, và nói ra (BI-164).
      if (coat(twin) !== coat(t)) {
        twin.tf = twin.tp = "";
        bare.push(twin.name);
      }
      // Ô mà tag giữ lại để trống thì lấy của tag bị nhập, không đánh rơi thông tin nào người dùng đã gõ.
      for (const f of FIELDS) {
        if (t[f] == null || t[f] === "" || t[f] === twin[f]) continue;
        if (["doors", "conc", "tf", "tp"].includes(f)) continue;
        if (twin[f] == null || twin[f] === "") twin[f] = t[f];
        else if (f === "note") twin.note += "; " + t.note;
        else if (f !== "name" && f !== "size") lost.add(f === "calc" ? "calc:" + t.calc : String(t[f]));
      }
      // Cửa của hai diện thì CỘNG: hai bên cùng ghi "D1 x1" là hai cửa. Trùng hết hình thì là MỘT diện ghi hai lần: không cộng.
      for (const f of ["doors", "conc"]) {
        if (t[f] && (!twin[f] || twin.pts.length > had)) twin[f] = Wall.addDoors(twin[f], t[f]);
        else if (t[f] && t[f] !== twin[f]) lost.add(t[f]);
      }
      keepAlien(twin, [t]);
      changed.add(twin);
      changed.delete(t);
      removed.push(tags.find((x) => x.id === t.id));
      into.push(twin.name);
    }
    return { changed: [...changed], removed, into, lost: [...lost], bare };
  }

  /**
   * Điểm của một tag đang chờ xem lại cao độ (BI-162) vào `tag`: `tag` cũng phải chờ, nếu không thì nhập tag hay đếm lại là lặng lẽ tính chúng
   * theo sàn, dầm của file này. Hai cao độ của `tag` khác hẳn thì dấu không còn nghĩa và nơi ghi tự bỏ.
   */
  function keepAlien(tag, from) {
    const far = from.find(Vol.alien);
    if (far && !Vol.alien(tag)) tag.lv = far.lv;
  }

  const tagTotal = (tags) => tags.reduce((n, t) => n + t.pts.length, 0);
  const text = (v) => (v == null ? "" : clean(v));

  /**
   * Bảng tổng hợp từ tag — dùng chung cho bảng vẽ lên PDF và file Excel. Tổng `count` = tổng số điểm.
   * Hai tag chỉ nhập một dòng khi mọi thuộc tính đều giống nhau. `sched` chỉ có khi MỌI tag của dòng đều đã nhập số.
   * Bê tông: `state`/`why` như Vol.quantity, `l` là phần nghìn m³ ĐÃ làm tròn của dòng (null nếu chưa tính được). Dòng nào
   * cũng hoặc tính được trọn, hoặc không: tag thiếu số liệu đứng dòng riêng chứ không làm dòng khác thiếu ngầm.
   */
  function summary(tags) {
    const rows = new Map();
    const need = Vol.needs(tags);
    for (const t of tags) {
      const ask = need(t);
      const q = ask ? Vol.quantity(t) : { state: "off" };
      const how = ask ? [q.state, q.why, ...Vol.FIELDS.filter((f) => f !== "tf" && f !== "tp").map((f) => text(t[f]))] : []; // khai trát không được làm đổi dòng, tức đổi làm tròn, của khối xây
      const k = [t.kind || "", tagKey(t.name), normSize(t.size), ...["cat", "floor", "zone", "mat", "note"].map((f) => text(t[f])), ...how].join("\u0001");
      if (!rows.has(k)) {
        rows.set(k, {
          kind: t.kind || "", key: tagKey(t.name), name: t.name, size: normSize(t.size), cat: text(t.cat), floor: text(t.floor), zone: text(t.zone), mat: text(t.mat), note: text(t.note),
          count: 0, sched: 0, pages: new Set(), state: q.state, why: q.why, calc: t.calc || "", sec: t.sec || "", unit: t.unit || "", th: t.th || "", len: 0, holes: 0, conc: 0, face: 0, h: q.h, cut: q.cut, z0: q.z0, z1: q.z1, area: q.area == null ? null : 0n, rc: 0, mm3: 0n,
        });
      }
      const r = rows.get(k);
      r.count += t.pts.length;
      r.sched = r.sched == null || t.sched == null ? null : r.sched + t.sched;
      r.pages.add(t.page);
      if (q.state === "ok") {
        r.mm3 += q.mm3;
        r.len += q.len || 0;
        r.holes += q.holes || 0;
        r.conc += q.conc || 0;
        r.face += q.face || 0;
        r.rc += t.rc === "sum" ? rcOf(t) : 0;
        if (q.area != null) r.area += q.area;
      }
      if (dash(t.name) > dash(r.name)) r.name = t.name;
    }
    return [...rows.values()]
      .map(({ mm3, ...r }) => ({ ...r, l: r.state === "ok" ? Vol.litres(mm3) : null, pages: [...r.pages].sort((a, b) => a - b) }))
      .sort((a, b) => byCode(a.cat, b.cat) || byCode(a.floor, b.floor) || byCode(a.key, b.key) || byCode(a.size, b.size) || byCode(a.zone, b.zone));
  }

  /** Lanh tô, bổ trụ, giằng của một diện tường: [{ name, w, h, n, l }], `l` là phần nghìn m³ đã làm tròn của từng mã. */
  const rcItems = (t) => Wall.concOf(t).map((c) => ({ ...c, l: Vol.litres(BigInt(c.w * c.h * c.n) * BigInt(t.th || 0)) }));
  const rcOf = (t) => rcItems(t).reduce((s, c) => s + c.l, 0);

  /**
   * Bê tông lanh tô, bổ trụ, giằng của mọi tường (BI-163): { l, n, left, sum }. `left` là số diện tường có ghi mà tường chưa tính được, `sum` là
   * file này cộng nó vào tổng bê tông. null nếu không tường nào ghi. Là đầu mục riêng: tổng bê tông không gồm nó trừ khi `sum`.
   */
  function embedded(tags) {
    const own = tags.filter((t) => Wall.concOf(t).length).map((t) => [t, Vol.quantity(t).state]).filter(([, s]) => s !== "off");
    if (!own.length) return null;
    const done = own.filter(([, s]) => s === "ok").map(([t]) => t);
    return { l: done.reduce((s, t) => s + rcOf(t), 0), n: done.reduce((s, t) => s + rcItems(t).reduce((k, c) => k + c.n, 0), 0), left: own.length - done.length, sum: own[0][0].rc === "sum" };
  }

  /**
   * Tổng bê tông = tổng các dòng đã làm tròn. done + left + off = tổng số cấu kiện. null nếu chưa tag nào được yêu cầu tính. File chọn cộng bê
   * tông trong tường thì `l` gồm nó và có thêm `rc` = phần đó; các số đếm vẫn chỉ kể cấu kiện bê tông.
   */
  function concrete(tags) {
    const inWall = embedded(tags);
    const rc = inWall && inWall.sum && inWall.l ? inWall.l : 0;
    tags = tags.filter((t) => t.kind !== "brick");
    if (!Vol.asked(tags)) return rc ? { l: rc, done: 0, left: 0, off: 0, rc } : null;
    const out = { l: rc, done: 0, left: 0, off: 0, ...(rc ? { rc } : null) };
    for (const r of summary(tags)) {
      out.l += r.l || 0;
      out[r.state === "ok" ? "done" : r.state === "no" ? "left" : "off"] += r.count;
    }
    return out;
  }

  /** Tổng tường xây: { l: phần nghìn m³, face: mm² một mặt, done, left, off } theo số đoạn tường. null nếu không có tường nào cần tính. */
  function masonry(tags) {
    tags = tags.filter((t) => t.kind === "brick");
    if (!Vol.asked(tags)) return null;
    const out = { l: 0, face: 0, done: 0, left: 0, off: 0 };
    for (const r of summary(tags)) {
      out.l += r.l || 0;
      out.face += r.face;
      out[r.state === "ok" ? "done" : r.state === "no" ? "left" : "off"] += r.count;
    }
    return out;
  }

  const sq = (mm2) => Math.round(mm2 / 1000); // phần nghìn m²

  /** Trát của từng diện tường đã khai hoặc còn thiếu: [{ tag, p, inn, out, jambA, sillA }], diện tích là phần nghìn m² ĐÃ làm tròn. Rỗng khi chưa diện nào khai. */
  function plasterRows(tags) {
    const own = tags.filter((t) => t.kind === "brick");
    if (!own.some((t) => t.tf)) return [];
    return own.filter((t) => t.tf || Vol.quantity(t).state !== "off").map((tag) => {
      const p = Vol.plaster(tag) || { state: "no", why: "tf" };
      return { tag, p, ...(p.state === "ok" ? { inn: sq(p.inn), out: sq(p.out), jambA: sq(p.jamb * tag.th), sillA: sq(p.sill * tag.th) } : null) };
    });
  }

  /** Tổng trát (BI-164): { inn, out } phần nghìn m², { jamb, sill } mm, số diện { done, left, blank }: chưa tính được, chưa khai. null khi chưa diện nào khai. */
  function plastered(tags) {
    const rows = plasterRows(tags);
    if (!rows.length) return null;
    const ok = rows.filter((r) => r.p.state === "ok");
    const sum = (f) => ok.reduce((s, r) => s + f(r), 0);
    const no = rows.filter((r) => r.p.state === "no");
    return { inn: sum((r) => r.inn), out: sum((r) => r.out), jamb: sum((r) => r.p.jamb), sill: sum((r) => r.p.sill), done: ok.length, left: no.filter((r) => r.p.why !== "tf").length, blank: no.filter((r) => r.p.why === "tf").length };
  }

  /** Vì sao một tag chưa có m³. */
  function whyText(why, t) {
    if (/^beam:/.test(why)) return t("chưa khai chiều cao dầm ở {list}", { list: why.slice(5) });
    if (/^slab:/.test(why)) return t("chưa khai chiều dày sàn ở {list}", { list: why.slice(5) });
    switch (why) {
      case "top": return t("đỉnh cột hoặc vách không trùng tầng nào đã khai cao độ, nên không biết trừ sàn, dầm nào");
      case "levels": return t("sàn, dầm ở cao độ này khác với lúc đếm, có thể vì trang lấy từ file khác");
      case "inbeam": return t("cả đoạn cột hoặc vách nằm trong sàn hoặc dầm");
      case "calc": return t("chưa chọn cách tính");
      case "sec": return t("chưa nhập tiết diện");
      case "unit": return t("chưa nhập thể tích một cái");
      case "h": return t("chưa nhập chiều cao hoặc cao độ");
      case "z": return t("mới có một cao độ");
      case "zorder": return t("cao độ cuối không cao hơn cao độ đầu");
      case "tall": return t("chiều cao lớn hơn 100 m");
      case "clash": return t("chiều cao không khớp với hai cao độ");
      case "scale": return t("trang chưa có tỷ lệ");
      case "scales": return t("trang có nhiều tỷ lệ");
      case "zone": return t("có hình vắt qua ranh vùng tỷ lệ");
      case "badzone": return t("vùng tỷ lệ của hình không còn dùng được, hãy xoá rồi khoanh lại");
      case "lost": return t("vùng tỷ lệ của hình không còn trong file, hãy khoanh lại vùng");
      case "outzone": return t("có hình nằm ngoài các vùng tỷ lệ, mà trang chưa có tỷ lệ chung");
      case "skew": return t("tỷ lệ của trang không còn dùng được");
      case "floor": return t("nằm đè lên một sàn khác mà một bên chưa khai tầng");
      case "cross": return t("vùng sàn chồng lên vùng khác cùng tầng");
      case "line": return t("đoạn dầm chồng lên đoạn khác cùng tầng");
      case "lfloor": return t("đoạn dầm chồng lên dầm khác mà một bên chưa khai tầng");
      case "th": return t("chưa nhập bề dày");
      case "wall": return t("vách đè lên vách khác cùng chỗ");
      case "wfloor": return t("vách đè lên vách khác mà một bên chưa khai tầng");
      case "wbody": return t("bề dày vách không vừa với đường đã vẽ");
      case "dbig": return t("có cửa cao hơn hoặc rộng hơn vách, hoặc quá nhiều cửa cho diện vách này");
      case "xwall": return t("tường đè lên tường khác cùng chỗ");
      case "xfloor": return t("tường đè lên tường khác mà một bên chưa khai tầng");
      case "xbody": return t("bề dày tường không vừa với đường đã vẽ");
      case "over": return t("chưa nhập dầm hoặc sàn phía trên tường");
      case "under": return t("dầm hoặc sàn phía trên không thấp hơn chiều cao tường");
      case "xbig": return t("có cửa hoặc bê tông trong tường cao hơn hay rộng hơn tường, hoặc quá nhiều cho diện tường này");
      case "tf": return t("chưa khai mặt trát");
      case "tdoor": return t("có cửa cao hơn chiều cao trát trong");
      case "tnone": return t("tường đang để “Không tính khối lượng”");
      case "bsec": return t("tiết diện dầm phải là rộng x cao, ví dụ 220x450");
      case "s": return t("chưa nhập chiều dày sàn");
      case "thin": return t("chiều dày sàn không nhỏ hơn chiều cao dầm");
      case "area": return t("có điểm không gắn với hình khép kín");
      case "moved": return t("hình của tag đã bị dời");
      case "empty": return t("không có điểm nào");
      default: return t("số liệu trong tag không hợp lệ");
    }
  }

  /** Cách ra con số của một dòng: người đọc bấm máy tính theo đúng các số này phải ra đúng m³. `n` = kèm số lượng. */
  function explain(r, t, sep, n) {
    if (r.state !== "ok") return "";
    const times = n ? r.count + " × " : "";
    if (r.calc === "unit") return times + r.unit.replace(".", sep) + " m³";
    const h = (r.cut ? `(${Vol.mText(r.h + r.cut, sep)} − ${Vol.mText(r.cut, sep)})` : Vol.mText(r.h, sep)) + " m";
    const less = (v, say) => (v ? " − " + t(say, { s: Vol.m2Text(v, sep) }) : "");
    if (Wall.is(r)) return `(${t("tổng dài {s} m", { s: Vol.m3Text(r.len, sep) })} × ${h}${less(r.holes, "cửa {s} m²")}${less(r.conc, "bê tông trong tường {s} m²")}) × ${Vol.mText(+r.th, sep)} m`;
    if (r.calc === "len") return t("tổng dài {s} m", { s: Vol.m3Text(r.len, sep) }) + " × " + Vol.mText(+r.sec.split("x")[0], sep) + " m × " + h;
    if (r.calc === "shape") return t("tổng {s} m²", { s: Vol.m2Text(r.area, sep) }) + " × " + h;
    return times + (/m2$/.test(r.sec) ? r.sec.replace("m2", " m²").replace(".", sep) : r.sec + " mm") + " × " + h;
  }

  /**
   * Nội dung bảng vẽ lên bản vẽ. Cột nào cả bảng đều trống thì không hiện. `sig` để biết bảng đã cũ hay chưa.
   * o = { sep, note: { rule, dev: [[trang, độ lệch]] } }: quy tắc chiều cao và các trang có tỷ lệ kiểm chưa khớp.
   */
  function drawingTable(tags, page, scope, t, o) {
    const { sep = ".", note = null } = o || {};
    const mine = scope === "page" ? tags.filter((x) => x.page === page) : tags;
    const rows = summary(mine);
    const sum = concrete(mine);
    const mas = masonry(mine);
    const cols = [
      ["name", t("Mã")],
      ["cat", t("Hạng mục")],
      ["size", t("Kích thước")],
      ["floor", t("Tầng")],
      ["zone", t("Khu vực")],
      ["mat", t("Vật liệu")],
      ["note", t("Ghi chú")],
    ].filter(([f]) => f === "name" || rows.some((r) => r[f]));
    const pages = [...new Set(mine.map((x) => x.page))].sort((a, b) => a - b);
    // Bê tông và khối xây là hai cột, hai tổng: không có ô nào cộng chung.
    const cell = (r, own) => (!own ? (r.rc && own === false ? Vol.m3Text(r.rc, sep) : "") : r.state === "ok" ? Vol.m3Text(r.l, sep) : r.state === "off" ? "–" : t("chưa tính"));
    const vol = (r) => [explain(r, t, sep), ...(sum ? [cell(r, r.kind !== "brick")] : []), ...(mas ? [cell(r, r.kind === "brick" ? true : null)] : [])];
    const ask = sum || mas;
    const foot = (s) => (s.done || s.rc ? Vol.m3Text(s.l, sep) : t("chưa tính"));
    const notes = [];
    if (ask) {
      if (sum && sum.left) notes.push(t("Chưa tính bê tông cho {n} cấu kiện.", { n: sum.left }));
      if (mas && mas.left) notes.push(t("Chưa tính khối xây cho {n} đoạn tường.", { n: mas.left }));
      notes.push(mas ? t("Khối lượng làm tròn từng dòng đến 0,001 m³ rồi cộng.") : t("Bê tông làm tròn từng dòng đến 0,001 m³ rồi cộng."));
      notes.push(...noteText(mine, note, t, sep));
    }
    return {
      header: [t("STT"), ...cols.map((c) => c[1]), t("Số lượng"), ...(ask ? [t("Cách tính")] : []), ...(sum ? [t("Bê tông (m³)")] : []), ...(mas ? [t("Khối xây (m³)")] : [])],
      rows: rows.map((r, i) => [String(i + 1), ...cols.map(([f]) => r[f]), String(r.count), ...(ask ? vol(r) : [])]),
      foot: ["", t("Tổng"), ...cols.slice(1).map(() => ""), String(tagTotal(mine)), ...(ask ? [""] : []), ...(sum ? [foot(sum)] : []), ...(mas ? [foot(mas)] : [])],
      right: [0, cols.length + 1, ...(ask ? [cols.length + 3] : []), ...(sum && mas ? [cols.length + 4] : [])],
      total: tagTotal(mine),
      notes,
      pages,
      sig: tableSig(tags, page, scope, note),
    };
  }

  /** Cột, vách chạy tới mặt sàn cộng với sàn đủ diện tích là tính trùng. */
  const doubleSlab = (tags, rule) => rule === "slab" && tags.some((x) => (!x.kind || x.kind === "wall") && x.z0 && x.z1 && Vol.quantity(x).state === "ok");

  /** Cột dừng ở đáy dầm thì phần nút thuộc về dầm; dầm đo thông thủy thì không ai tính phần đó. */
  const lostJoint = (tags, rule) => rule === "beam" && tags.some((x) => x.kind === "beam" && Vol.quantity(x).state === "ok") && tags.some((x) => !x.kind && x.z0 && x.z1 && Vol.quantity(x).state === "ok");

  /** "3", hoặc "3, vùng 1" khi tỷ lệ là của một vùng: đứng sau chữ "trang". */
  const scaleName = (page, n, t) => (n ? t("{p}, vùng {n}", { p: page, n }) : page); // giữ nguyên kiểu số: nó nằm trong chữ ký của bảng đã đặt

  const RC_SUM = "Tổng bê tông gồm {v} m³ lanh tô, bổ trụ, giằng trong tường xây.";
  const RC_APART = "Bê tông lanh tô, bổ trụ, giằng trong tường xây: {v} m³, tách riêng, không nằm trong tổng bê tông.";

  /** Quy tắc chiều cao và các trang có đoạn kiểm lệch, chỉ kể những trang mà số m³ dựa vào. */
  function noteText(tags, note, t, sep) {
    const out = [];
    if (!note) return out;
    const slabs = tags.filter((x) => x.kind === "slab" && Vol.quantity(x).state === "ok");
    if (slabs.length) out.push(t("Sàn: diện tích trong đường bao trừ các lỗ đã vẽ, không trừ cột và dầm."));
    const beams = tags.filter((x) => x.kind === "beam" && Vol.quantity(x).state === "ok");
    if (beams.length) out.push(t("Dầm: tổng dài các đoạn thông thủy × rộng × (cao − chiều dày sàn); số lượng là số đoạn."));
    const walls = tags.filter((x) => x.kind === "wall" && Vol.quantity(x).state === "ok");
    if (walls.length) out.push(t("Vách: (tổng dài theo tim × cao − diện tích cửa) × dày; số lượng là số đoạn vách."));
    if (walls.some((x) => x.z0 && x.z1)) out.push(note.rule === "slab" ? t("Bê tông vách tính đến mặt sàn.") : t("Bê tông vách tính đến đáy sàn: đã trừ chiều dày sàn ở từng tầng."));
    const bricks = tags.filter((x) => x.kind === "brick" && Vol.quantity(x).state === "ok");
    if (bricks.length) out.push(t("Tường xây: (tổng dài theo tim × cao đến đáy dầm hoặc sàn phía trên − cửa − lanh tô, bổ trụ, giằng) × dày; không cộng vào bê tông. Số lượng là số đoạn tường."));
    const rc = embedded(tags);
    if (rc && rc.l) out.push(t(rc.sum ? RC_SUM : RC_APART, { v: Vol.m3Text(rc.l, sep) }));
    const pl = plastered(tags);
    if (pl && pl.done) out.push(t("Trát tường trong {a} m², tường ngoài {b} m²: đã trừ cửa, không trừ lanh tô, bổ trụ, giằng. Má cửa hai bên và cạnh trên dài {c} m.", { a: Vol.m3Text(pl.inn, sep), b: Vol.m3Text(pl.out, sep), c: Vol.m3Text(pl.jamb, sep) }));
    if (pl && pl.left + pl.blank) out.push(t("Chưa có trát của {n} diện tường.", { n: pl.left + pl.blank }));
    if (rc && rc.left) out.push(t("Chưa có bê tông lanh tô, bổ trụ, giằng của {n} diện tường chưa tính được.", { n: rc.left }));
    if (lostJoint(tags, note.rule)) out.push(t("Cột tính đến đáy dầm thì dầm phải đo suốt qua cột. Dầm đo thông thủy là sót bê tông ở nút cột–dầm."));
    if (slabs.length && doubleSlab(tags, note.rule)) out.push(walls.length ? t("Cột, vách tính đến mặt sàn mà sàn tính đủ diện tích: phần cột, vách trong chiều dày sàn bị tính hai lần.") : t("Cột tính đến mặt sàn mà sàn tính đủ diện tích: phần cột trong chiều dày sàn bị tính hai lần."));
    const typed = walls.filter((x) => !(x.z0 && x.z1));
    tags = tags.filter((x) => !x.kind);
    if (note.rule === "slab" && (tags.length || (!walls.length && !bricks.length))) out.push(t("Bê tông cột tính đến mặt sàn, gồm cả phần nằm trong dầm."));
    if (note.rule !== "slab") {
      const done = tags.map((x) => [x, Vol.quantity(x)]).filter(([, q]) => q.state === "ok" && q.h != null);
      const two = done.filter(([x]) => x.z0 && x.z1);
      if (two.length) out.push(note.rule === "beam" ? t("Bê tông cột tính đến đáy dầm: đã trừ chiều cao dầm ở từng tầng.") : t("Bê tông cột tính đến đáy sàn: đã trừ chiều dày sàn ở từng tầng."));
      const bare = [...done.filter((x) => !two.includes(x)).map(([x]) => x), ...typed];
      if (bare.length) out.push(t("{n} cấu kiện nhập thẳng chiều cao: tính đúng số đã gõ, không trừ sàn, dầm.", { n: tagTotal(bare) }));
    }
    const used = new Set([...tags, ...slabs, ...beams, ...walls, ...bricks].filter((x) => x.calc === "shape" || x.calc === "len").flatMap((x) => x.pts.map((p) => x.page + ":" + (p.z || 0))));
    for (const [p, dev, n] of note.dev || []) {
      if (used.has(p + ":" + (n || 0)) && Math.abs(dev) > Vol.WARN_DEV) out.push(t("Tỷ lệ trang {p}: đoạn kiểm lệch {d}%.", { p: scaleName(p, n, t), d: pctText(dev, sep) }));
    }
    return out;
  }

  const pctText = (dev, sep) => (Math.round(Math.abs(dev) * 10000) / 100).toFixed(2).replace(".", sep || ".");

  /** Dấu vết của mọi thứ bảng vẽ ra (kể cả số trang ở chân bảng), không phụ thuộc ngôn ngữ. */
  function tableSig(tags, page, scope, note) {
    const mine = scope === "page" ? tags.filter((x) => x.page === page) : tags;
    const ask = Vol.asked(mine);
    const vol = (r) => (ask ? [r.state === "ok" ? r.l : r.state, explain(r, (s, p) => s + JSON.stringify(p || ""), ".")] : []);
    const rows = summary(mine).map((r) => [r.name, r.size, r.cat, r.floor, r.zone, r.mat, r.note, r.pages, r.count, ...vol(r), ...(r.kind === "brick" ? [r.kind] : [])]);
    return JSON.stringify(ask ? [...rows, noteText(mine, note, (s, p) => s + JSON.stringify(p || ""), ".")] : rows);
  }

  /** Xuất tag ra Excel/CSV, cùng định dạng với exportTables. o = { t, info, levels, sep }. */
  function tagExportTables(tags, opts) {
    const o = opts || {};
    const t = o.t || ((s) => s);
    const SRC = { text: t("Chữ trong PDF"), shx: t("Chữ SHX của AutoCAD"), outline: t("OCR"), shape: t("Hình"), manual: t("Đặt tay"), region: t("Vẽ vùng"), line: t("Vẽ đoạn"), wall: t("Vẽ vách") };
    const mm = (v) => Math.round(v * PT_TO_MM * 10) / 10;
    const all = concrete(tags);
    const mas = masonry(tags);
    const ask = all || mas;
    const m = (v) => (v == null ? null : v / 1000);
    const m2 = (v) => (v == null ? null : Number(v) / 1e6);
    const vol = (r) => [r.state === "ok" ? explain(r, t, o.sep || ".", true) : "", m2(r.area), m(r.z0), m(r.z1), m(r.h), ...(all ? [r.kind === "brick" ? m(r.rc || null) : m(r.l)] : []), ...(mas ? [r.kind === "brick" ? m(r.l) : null] : []), r.state === "no" ? whyText(r.why, t) : r.state === "off" ? (r.kind === "brick" ? t("không tính") : all ? t("không tính bê tông") : "") : ""];
    const sum = summary(tags).map((r) => [r.name, r.cat, r.size, r.floor, r.zone, r.mat, r.note, pageText(r.pages), r.count, r.sched, r.sched == null ? null : r.count - r.sched, ...(ask ? vol(r) : [])]);
    const detail = [];
    const zones = all && tags.some((g) => g.pts.some((p) => p.z > 0));
    for (const g of tags) {
      for (const p of g.pts) {
        const [x, y] = centre(p.bbox);
        detail.push([g.name, normSize(g.size), text(g.floor), g.page, g.kind === "brick" ? t("Vẽ tường") : SRC[p.src] || p.src, mm(x), mm(y), ...(all ? [p.a > 0 && g.k > 0 && !g.moved ? m2(Vol.pointArea(p, p.k || g.k)) : null] : []), ...(zones ? [p.z > 0 ? p.z : null] : [])]);
      }
    }
    const size = t("Kích thước");
    const out = [
      {
        name: t("Tổng hợp"),
        header: [
          t("Mã"), t("Hạng mục"), size, t("Tầng"), t("Khu vực"), t("Vật liệu"), t("Ghi chú"), t("Trang"), t("Số lượng"), t("Theo bảng thống kê"), t("Lệch"),
          ...(ask ? [t("Cách tính"), t("Tổng diện tích (m²)"), t("Từ cao độ (m)"), t("Đến cao độ (m)"), t("Chiều cao (m)"), ...(all ? [t("Bê tông (m³)")] : []), ...(mas ? [t("Khối xây (m³)")] : []), t("Chưa tính vì")] : []),
        ],
        rows: sum, sum_col: 8, ...(ask ? { sum_cols: all && mas ? [8, 16, 17] : [8, 16] } : null), sum_label: t("Tổng"),
      },
      { name: t("Chi tiết"), header: [t("Mã"), size, t("Tầng"), t("Trang"), t("Nguồn"), t("X trên giấy (mm)"), t("Y trên giấy (mm)"), ...(all ? [t("Diện tích hình (m²)")] : []), ...(zones ? [t("Vùng tỷ lệ (trống: tỷ lệ trang)")] : [])], rows: detail },
    ];
    const slab = slabRows(tags, t);
    if (slab.length) {
      out.push({
        name: t("Sàn"),
        header: [t("Mã"), t("Tầng"), t("Trang"), t("Phần"), t("Diện tích (m²)"), t("Chu vi (m)"), t("Chiều dày (mm)")],
        rows: slab, sum_cols: [4], sum_label: t("Tổng"),
      });
    }
    const beam = beamRows(tags, t, o.sep || ".");
    if (beam.length) {
      out.push({
        name: t("Dầm"),
        header: [t("Mã"), t("Tầng"), t("Trang"), t("Số đoạn"), t("Chiều dài từng đoạn (m)"), t("Tổng dài (m)"), t("Rộng (m)"), t("Cao đã trừ sàn (m)"), t("Ván khuôn thành (m²)"), t("Ván khuôn đáy (m²)"), t("Bê tông (m³)"), t("Chưa tính vì")],
        rows: beam, sum_cols: [5, 8, 9, 10], sum_label: t("Tổng"),
      });
    }
    const wall = wallRows(tags, t, o.sep || ".");
    if (wall.length) {
      out.push({
        name: t("Vách"),
        header: [t("Mã"), t("Trục, vị trí"), t("Tầng"), t("Trang"), t("Số đoạn"), t("Dài theo tim từng đoạn (m)"), t("Tổng dài (m)"), t("Dày (m)"), t("Cao đã trừ sàn (m)"), t("Một mặt chưa trừ cửa (m²)"), t("Trừ cửa (m²)"), t("Một mặt (m²)"), t("Ván khuôn hai mặt (m²)"), t("Ván khuôn má cửa, lanh tô (m²)"), t("Bê tông (m³)"), t("Chưa tính vì")],
        rows: wall, sum_cols: [6, 9, 10, 11, 12, 13, 14], sum_label: t("Tổng"),
      });
    }
    const brick = brickRows(tags, t, o.sep || ".");
    if (brick.length) {
      out.push({
        name: t("Tường xây"),
        header: [t("Mã"), t("Loại gạch"), t("Trục, vị trí"), t("Tầng"), t("Trang"), t("Số đoạn"), t("Dài theo tim từng đoạn (m)"), t("Tổng dài (m)"), t("Dày (m)"), t("Cao đến đáy dầm, sàn (m)"), t("Một mặt chưa trừ (m²)"), t("Trừ cửa (m²)"), t("Trừ bê tông trong tường (m²)"), t("Một mặt (m²)"), t("Hai mặt (m²)"), t("Khối xây (m³)"), t("Bê tông trong tường (m³)"), t("Chưa tính vì")],
        rows: brick, sum_cols: [7, 10, 11, 12, 13, 14, 15, 16], sum_label: t("Tổng"),
      });
      out.push({
        name: t("Tường theo loại"),
        header: [t("Loại gạch"), t("Dày (m)"), t("Tầng"), t("Tổng dài (m)"), t("Một mặt (m²)"), t("Khối xây (m³)")],
        rows: brickKinds(brick, o.levels || []), sum_cols: [3, 4, 5], sum_label: t("Tổng"),
      });
    }
    const pls = plasterRows(tags);
    if (pls.length) {
      out.push({
        name: t("Trát"),
        header: [t("Mã"), t("Trục, vị trí"), t("Tầng"), t("Trang"), t("Tổng dài (m)"), t("Trừ cửa một mặt (m²)"), t("Số mặt trong"), t("Cao trát trong (m)"), t("Trát trong (m²)"), t("Số mặt ngoài"), t("Cao trát ngoài (m)"), t("Trát ngoài (m²)"), t("Rộng má cửa (m)"), t("Má cửa, hai bên và cạnh trên (m)"), t("Má cửa, hai bên và cạnh trên (m²)"), t("Cạnh dưới ô cửa (m)"), t("Cạnh dưới ô cửa (m²)"), t("Ghi chú")],
        rows: pls.map((r) => plasterRow(r, t, o.sep || ".")), sum_cols: [8, 11, 13, 14, 15, 16], sum_label: t("Tổng"),
      });
      out.push({ name: t("Trát theo đầu mục"), header: [t("Đầu mục"), t("Rộng (m)"), t("Tầng"), t("Dài (m)"), t("Diện tích (m²)")], rows: plasterKinds(pls, o.levels || [], t) });
    }
    const rcs = rcRows(tags);
    if (rcs.length) {
      out.push({
        name: t("Lanh tô, bổ trụ, giằng"),
        header: [t("Mã"), t("Rộng trên mặt tường (mm)"), t("Cao trên mặt tường (mm)"), t("Dày (mm)"), t("Mã tường"), t("Trục, vị trí"), t("Tầng"), t("Trang"), t("Số lượng"), t("Bê tông (m³)")],
        rows: rcs, sum_cols: [8, 9], sum_label: t("Tổng"),
      });
    }
    const door = doorRows(tags, o.doors);
    const mixed = tags.some((x) => x.kind === "brick" && Wall.doorsOf(x).length);
    if (door.length) {
      out.push({
        name: t("Cửa"),
        header: [t("Mã cửa"), t("Rộng (mm)"), t("Cao (mm)"), mixed ? t("Mã vách, tường") : t("Mã vách"), t("Trục, vị trí"), t("Tầng"), t("Trang"), t("Số cửa"), t("Diện tích trừ (m²)"), t("Bê tông trừ (m³)"), ...(mixed ? [t("Khối xây trừ (m³)")] : [])],
        rows: mixed ? door : door.map((r) => r.slice(0, 10)), sum_cols: mixed ? [7, 8, 9, 10] : [7, 8, 9], sum_label: t("Tổng"),
      });
    }
    if (all && (all.done || all.rc)) {
      const f = Vol.byFloor(tags, o.levels || [], all.l, (x) => tagKey(x.name));
      const rows = f.rows.map((r) => [floorText(r, t), r.name, r.size || r.sec, r.n, m(r.l)]);
      if (f.diff) rows.push([t("Chênh do làm tròn"), "", "", null, m(f.diff)]);
      if (all.left) rows.push([t("Chưa tính được, không có trong bảng này"), "", "", all.left, null]);
      out.push({ name: t("Bê tông theo tầng"), header: [t("Tầng"), t("Mã"), size, t("Số cấu kiện có ở tầng"), t("Bê tông (m³)")], rows, sum_cols: [4], sum_label: t("Tổng") });
    }
    out.push({ name: t("Ghi chú"), header: [t("Mục"), t("Nội dung")], rows: o.info || [], notes: true });
    return out;
  }

  /** Mỗi đường bao, mỗi lỗ một dòng (lỗ mang dấu trừ), như cách người bóc ghi: cộng cột Diện tích ra đúng diện tích đem nhân. */
  function slabRows(tags, t) {
    const out = [];
    for (const g of tags) {
      if (g.kind !== "slab") continue;
      const ok = g.k > 0 && !g.moved && !g.cross; // chưa có tỷ lệ, hoặc không rõ bê tông thuộc về ai: để trống
      const row = (k, what, ring, mm2, sign) => out.push([g.name, text(g.floor), g.page, what, ok ? (sign * mm2) / 1e6 : null, ok ? Math.round(Area.perimeter(ring) * k) / 1000 : null, g.h ? Number(g.h) : null]);
      for (const p of g.pts) {
        const k = p.k || g.k || 0;
        const a = Area.parts(p, k);
        row(k, t("Đường bao"), p.ring, a.out, 1);
        p.holes.forEach((h, i) => row(k, t("Trừ lỗ {n}", { n: i + 1 }), h, a.holes[i], -1));
        (p.subs || []).forEach((h, i) => row(k, t("Trừ sàn khác nằm trong"), h, a.subs[i], -1));
      }
    }
    return out;
  }

  /** Mỗi tag dầm một dòng, có đủ chiều dài từng nhịp để dò lại trên bản vẽ. */
  function beamRows(tags, t, sep) {
    const m2 = (v) => Math.round(v / 1000) / 1000;
    return tags.filter((g) => g.kind === "beam").map((g) => {
      const q = Vol.quantity(g);
      const head = [g.name, text(g.floor), g.page, g.pts.length];
      if (q.state !== "ok") return [...head, "", null, null, null, null, null, null, q.state === "no" ? whyText(q.why, t) : t("không tính bê tông")];
      return [...head, spans(g, sep).join(" + "), q.len / 1000, Line.size(g.sec).b / 1000, q.h / 1000, m2(q.sides), m2(q.soffit), Vol.litres(q.mm3) / 1000, ""];
    });
  }

  /** Chiều dài từng đoạn của một tag dầm hoặc vách, "5,040". */
  const spans = (g, sep) => (g.th ? Vol.lengths(g) : g.pts.map((p) => Line.mm(p.seg, p.k || g.k))).map((v) => Vol.m3Text(v, sep));

  /** Mỗi diện vách một dòng: dài, dày, cao, trừ cửa, như cách người bóc ghi. */
  function wallRows(tags, t, sep) {
    const m2 = (v) => Math.round(v / 1000) / 1000;
    return tags.filter((g) => g.kind === "wall").map((g) => {
      const q = Vol.quantity(g);
      const head = [g.name, text(g.zone), text(g.floor), g.page, g.pts.length];
      if (q.state !== "ok") return [...head, "", ...Array(9).fill(null), q.state === "no" ? whyText(q.why, t) : t("không tính bê tông")];
      return [...head, spans(g, sep).join(" + "), q.len / 1000, g.th / 1000, q.h / 1000, m2(q.gross), m2(q.holes), m2(q.gross - q.holes), m2(q.form), m2(q.reveal), Vol.litres(q.mm3) / 1000, ""];
    });
  }

  /** Mỗi diện tường xây một dòng, như bảng bóc tay: dài, dày, cao, trừ cửa, trừ lanh tô, bổ trụ, giằng. */
  function brickRows(tags, t, sep) {
    const m2 = (v) => Math.round(v / 1000) / 1000;
    return tags.filter((g) => g.kind === "brick").map((g) => {
      const q = Vol.quantity(g);
      const head = [g.name, text(g.mat), text(g.zone), text(g.floor), g.page, g.pts.length];
      if (q.state !== "ok") return [...head, "", ...Array(10).fill(null), q.state === "no" ? whyText(q.why, t) : t("không tính")];
      return [...head, spans(g, sep).join(" + "), q.len / 1000, g.th / 1000, q.h / 1000, m2(q.gross), m2(q.holes), m2(q.conc), m2(q.face), m2(2 * q.face), Vol.litres(q.mm3) / 1000, rcOf(g) / 1000, ""];
    });
  }

  /** Mỗi diện tường một dòng trát: dài × cao − cửa cho từng mặt, má cửa ở cột riêng. */
  /** Chiều cao trát khai cao hơn tường nên không dùng (xem Vol.plaster); rỗng khi dùng đúng số đã khai. */
  const overText = (p, t, sep) => (p.over ? t("cao trát trong khai {a} m, cao hơn tường nên lấy {b} m", { a: Vol.mText(p.over, sep), b: Vol.mText(p.hIn, sep) }) : "");

  function plasterRow({ tag: g, p, inn, out, jambA, sillA }, t, sep) {
    const head = [g.name, text(g.zone), text(g.floor), g.page];
    if (p.state !== "ok") return [...head, ...Array(13).fill(null), p.state === "off" ? t("không trát") : whyText(p.why, t)];
    const door = p.jamb > 0;
    return [...head, p.len / 1000, sq(p.holes) / 1000, p.nIn, p.nIn ? p.hIn / 1000 : null, inn / 1000, p.nOut, p.nOut ? p.h / 1000 : null, out / 1000, door ? g.th / 1000 : null, ...[p.jamb, jambA, p.sill, sillA].map((v) => (door ? v / 1000 : null)), overText(p, t, sep)];
  }

  /** Cộng theo đầu mục dự toán và tầng; má cửa tách theo bề rộng. Cộng số ĐÃ làm tròn nên khớp với trang "Trát". */
  function plasterKinds(rows, levels, t) {
    const by = new Map();
    const add = (rank, what, wide, floor, len, area) => {
      if (!area) return;
      const i = levels.findIndex((l) => Area.floorOf({ floor: l.name }) === Area.floorOf({ floor }));
      const k = [rank, wide, Area.floorOf({ floor })].join("\u0001");
      if (!by.has(k)) by.set(k, { rank, at: i < 0 ? levels.length : i, row: [what, wide ? wide / 1000 : null, floor, len == null ? null : 0, 0] });
      const { row } = by.get(k);
      if (len != null) row[3] = Math.round(row[3] * 1000 + len) / 1000;
      row[4] = Math.round(row[4] * 1000 + area) / 1000;
    };
    for (const { tag: g, p, inn, out, jambA, sillA } of rows) {
      if (p.state !== "ok") continue;
      add(0, t("Trát tường trong"), 0, text(g.floor), null, inn);
      add(1, t("Trát tường ngoài"), 0, text(g.floor), null, out);
      add(2, t("Trát má cửa, hai bên và cạnh trên"), Number(g.th), text(g.floor), p.jamb, jambA);
      add(3, t("Cạnh dưới ô cửa, chỉ tính khi có trát (cửa sổ)"), Number(g.th), text(g.floor), p.sill, sillA);
    }
    return [...by.values()].sort((a, b) => a.rank - b.rank || a.row[1] - b.row[1] || a.at - b.at || byCode(a.row[2], b.row[2])).map((x) => x.row);
  }

  /** Mỗi mã lanh tô, bổ trụ, giằng trên mỗi diện tường một dòng, như phần LANH TÔ của bảng bóc tay. Tường chưa tính được thì để trống m³. */
  const rcRows = (tags) => tags.flatMap((g) => {
    const { state } = Vol.quantity(g);
    return state === "off" ? [] : rcItems(g).map((c) => [c.name, c.w, c.h, Number(g.th) || null, g.name, text(g.zone), text(g.floor), g.page, c.n, state === "ok" ? c.l / 1000 : null]);
  }).sort((a, b) => byCode(a[0], b[0]) || a[1] - b[1] || a[2] - b[2]);

  /** Cộng các dòng của brickRows() theo loại gạch, bề dày, tầng: đúng cách tách đầu mục dự toán. Cộng số ĐÃ làm tròn nên khớp với trang kia. */
  function brickKinds(rows, levels) {
    const by = new Map();
    for (const r of rows) {
      if (r[15] == null) continue;
      const at = levels.findIndex((l) => text(l.name).toUpperCase() === r[3].toUpperCase());
      const k = [r[1].toUpperCase(), r[8], r[3].toUpperCase()].join("\u0001");
      if (!by.has(k)) by.set(k, { at: at < 0 ? levels.length : at, row: [r[1], r[8], r[3], 0, 0, 0] });
      const o = by.get(k).row;
      [7, 13, 15].forEach((c, i) => (o[3 + i] = Math.round((o[3 + i] + r[c]) * 1000) / 1000));
    }
    return [...by.values()].sort((a, b) => byCode(a.row[0], b.row[0]) || a.row[1] - b.row[1] || a.at - b.at || byCode(a.row[2], b.row[2])).map((x) => x.row);
  }

  /** Mỗi loại cửa trên mỗi diện vách, tường một dòng; cột cuối là khối xây, chỉ có số ở dòng của tường. Loại đã khai ở danh mục mà chưa trừ ở vách nào thì vẫn có dòng, số lượng 0: để dò với bảng thống
   *  kê cửa. Vách chưa tính được thì chưa trừ gì cả: diện tích và bê tông để trống. */
  function doorRows(tags, declared) {
    return Wall.catalogue(tags, declared).flatMap((c) => (c.at.length ? c.at : [null]).map((a) => {
      if (!a) return [c.name, c.w, c.h, "", "", "", null, 0, null, null, null];
      const ok = Vol.quantity(a.tag).state === "ok";
      const isBrick = a.tag.kind === "brick";
      const mm2 = a.w * a.h * a.n;
      return [c.name, a.w, a.h, a.tag.name, text(a.tag.zone), text(a.tag.floor), a.tag.page, a.n, ok ? mm2 / 1e6 : null, ...[!isBrick, isBrick].map((own) => (ok && own ? Vol.litres(BigInt(mm2) * BigInt(a.tag.th)) / 1000 : null))];
    }));
  }

  /** Dầm trừ một chiều dày sàn khác mọi sàn vẽ cùng trang, cùng tầng; chưa vẽ sàn thì so với cao độ tầng đã khai. */
  const thinBeams = (tags, levels) => tags.filter((b) => {
    if (b.kind !== "beam" || !b.s || b.s === "0") return false;
    const near = tags.filter((x) => x.kind === "slab" && x.page === b.page && Area.floorOf(x) === Area.floorOf(b));
    if (near.length) return !near.some((x) => x.h === b.s);
    const l = b.floor && (levels || []).find((v) => Area.floorOf({ floor: v.name }) === Area.floorOf(b));
    return !!l && l.s != null && String(l.s) !== b.s;
  });

  /**
   * Tầng khai một chiều dày sàn (dùng để trừ cột, vách) mà sàn đã vẽ cho tầng đó lại dày khác: [{ name, s, h }]. So với chiều dày chiếm nhiều
   * diện tích NHẤT, vì một tầng có thêm mảng sàn dày hơn hay mỏng hơn là bình thường. Chỉ kể sàn đã ra diện tích. Cột tính đến mặt sàn, hay
   * đến đáy dầm mà không có vách, thì không dùng tới chiều dày khai.
   */
  const slabGap = (tags, set) => (set.rule === "slab" || (set.rule === "beam" && !tags.some((x) => x.kind === "wall")) ? [] : set.levels).filter((l) => l.s != null).flatMap((l) => {
    const by = new Map();
    for (const x of tags) {
      const q = x.kind === "slab" && Area.floorOf(x) === Area.floorOf({ floor: l.name }) ? Vol.quantity(x) : {};
      if (q.state === "ok") by.set(q.h, (by.get(q.h) || 0n) + q.area);
    }
    const [most] = [...by].sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0));
    return !most || by.get(l.s) === most[1] ? [] : [{ name: l.name, s: l.s, h: most[0] }];
  });

  /** Tường khai dầm hoặc sàn phía trên khác cả hai số đã khai ở cao độ tầng ngay đỉnh tường, và cũng không phải chiều cao dầm nào đã vẽ. */
  const oddOver = (tags, levels) => tags.filter((b) => {
    if (b.kind !== "brick" || !Number(b.s)) return false;
    const at = Wall.span(b);
    const l = at && (levels || []).find((v) => v.z === at[1]);
    if (!l || l.s == null || l.d == null || [l.s, l.d].includes(Number(b.s))) return false;
    return !tags.some((x) => x.kind === "beam" && (Line.size(x.sec) || {}).h === Number(b.s));
  });

  const floorText = (r, t) => (r.below ? t("Dưới {name}", { name: r.floor }) : r.floor || t("Chưa gán tầng"));

  /** Màu cho một mã: mã đã có màu thì giữ, chưa có thì lấy màu ít dùng nhất. */
  function pickColor(name, tags) {
    const twin = tags.find((t) => tagKey(t.name) === tagKey(name));
    if (twin) return twin.color;
    const used = new Map(COLORS.map((c) => [c, new Set()]));
    for (const t of tags) if (used.has(t.color)) used.get(t.color).add(tagKey(t.name));
    return [...used].sort((a, b) => a[1].size - b[1].size)[0][0];
  }

  const api = {
    LOW_CONF, clean, parseLabel, centre, itemId, shapeId, parsePages, pageText, inRegions, readLabels, prefixFilter,
    shapeAt, sameShape, countShapes, paperMm, buildRows, total, exportTables,
    FIELDS, tagKey, normSize, sameTag, mergeFresh, samePoint, nearPairs, compare, rowsToTags, planSave, doubled, commonFields, parseCount,
    planPatch, tagTotal, summary, concrete, embedded, masonry, plasterRows, plastered, overText, whyText, explain, drawingTable, tableSig, noteText, doubleSlab, lostJoint, spans, scaleName, thinBeams, slabGap, oddOver, pctText, floorText, tagExportTables, pickColor,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.TakeoffCore = api;
})();
