"use strict";

/**
 * Nabu PDF — tag đếm và bảng đếm NẰM TRONG file PDF (nửa đọc/ghi, không DOM). BI-152.
 *
 * Mỗi tag (một mã trên một trang) và mỗi bảng là một chú thích /Stamp chuẩn, có hình vẽ sẵn nên Acrobat và Foxit
 * vẫn hiện đúng. Dữ liệu để Nabu mở lại sửa được nằm ở khóa riêng /NabuTakeoff.
 *
 * VÌ SAO KHÔNG DÙNG /NabuKind. Mọi chú thích có /NabuKind bị stripManagedFromPage gỡ ra ở mỗi lần "Áp dụng" rồi viết
 * lại từ overlay của trình Chú thích. Trình đó (kể cả các bản Nabu đã phát hành) không biết loại này, nên tag sẽ biến
 * mất không một lời báo. Với khóa riêng, trình Chú thích coi tag là của phần mềm khác; cờ Locked làm nó để yên
 * (foreign-annot.js FLAG_SKIP) và người dùng Acrobat không kéo lệch được.
 *
 * TỌA ĐỘ. Trong file: hệ trục gốc của trang (chưa xoay), nên xoay trang không làm lệch điểm. Ra ngoài: point, gốc
 * trên-trái, trang đang hiển thị — cùng hệ với takeoff-core.js.
 *
 * TỶ LỆ TRANG (BI-153) cũng là một chú thích, không phải khóa trên trang: khóa trên trang bị mất khi tách file, còn chú
 * thích thì đi theo trang ở mọi lối. Có `box` (hệ gốc) và `n` thì nó là tỷ lệ riêng của một vùng (BI-159). Không in ra giấy.
 * Mất tỷ lệ trang thì trang thành "chưa có tỷ lệ". Mất một vùng thì hình trong nó đáng lẽ rơi về tỷ lệ trang và ra số sai, nên mỗi hình ghi
 * kèm số vùng của nó (`z`): vùng ấy không còn thì hình thành chưa tính.
 * Cao độ tầng và quy tắc chiều cao nằm ở khóa cấp tài liệu. Trang sang file khác thì gặp cao độ của file đó: mỗi cột, vách ghi kèm `lv`, dấu của
 * các đoạn sàn, dầm nó đang bị trừ (Vol.basis), nên khác đi là biết (BI-162). Dấu chỉ để đối chiếu, không bao giờ đem tính.
 *
 * Nạp sau pdf-lib; chỉ công bố window.TakeoffStore (BI-14).
 */
(function () {
  const PDFLib = (typeof window !== "undefined" && window.PDFLib) || (typeof require === "function" ? require("pdf-lib") : null);
  const { PDFName, PDFDict, PDFArray, PDFRef, PDFNumber, PDFRawStream, PDFStream, PDFHexString } = PDFLib;
  const Core = (typeof window !== "undefined" && window.TakeoffCore) || (typeof require === "function" ? require("./takeoff-core.js") : null);

  const Area = (typeof window !== "undefined" && window.TakeoffArea) || (typeof require === "function" ? require("./takeoff-area.js") : null);
  const Line = (typeof window !== "undefined" && window.TakeoffLine) || (typeof require === "function" ? require("./takeoff-line.js") : null);
  const Wall = (typeof window !== "undefined" && window.TakeoffWall) || (typeof require === "function" ? require("./takeoff-wall.js") : null);
  const Vol = (typeof window !== "undefined" && window.TakeoffVolume) || (typeof require === "function" ? require("./takeoff-volume.js") : null);

  const N = (s) => PDFName.of(s);
  const KEY = N("NabuTakeoff");
  const VERSION = 1;
  const FLAGS = 4 | 128 | 512; // Print + Locked + LockedContents
  const PAD = 2; // khung vẽ rộng hơn nhãn/hình bao nhiêu point
  const SRC = { text: "t", shx: "x", outline: "o", shape: "s", manual: "m", region: "r", line: "l", wall: "w" };
  const SRC_BACK = Object.fromEntries(Object.entries(SRC).map(([k, v]) => [v, k]));

  const r2 = (v) => Math.round(v * 100) / 100;
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const f = (v) => String(Math.round(v * 1000) / 1000);

  // ---- tọa độ -------------------------------------------------------------------

  /** Khung có thể ghi ngược góc ([595 842 0 0]): pdf.js lật lại, ta cũng vậy. */
  const upright = (b) => ({ x: Math.min(b.x, b.x + b.width), y: Math.min(b.y, b.y + b.height), width: Math.abs(b.width), height: Math.abs(b.height) });

  /** Phép đổi giữa trang đang hiển thị và hệ trục gốc. `rot` để dựng lại đúng hướng lúc chèn (bảng). */
  function pageMap(page, rot) {
    const m = upright(page.getMediaBox());
    const c = upright(page.getCropBox());
    // Như pdf.js và PyMuPDF: phần nhìn thấy là giao của CropBox và MediaBox.
    let x0 = Math.max(m.x, c.x);
    let y0 = Math.max(m.y, c.y);
    let x1 = Math.min(m.x + m.width, c.x + c.width);
    let y1 = Math.min(m.y + m.height, c.y + c.height);
    if (!(x1 > x0 && y1 > y0)) [x0, y0, x1, y1] = [m.x, m.y, m.x + m.width, m.y + m.height];
    const a = ((((rot == null ? page.getRotation().angle : rot) % 360) + 360) % 360) / 90;
    const toUser = [
      (x, y) => [x0 + x, y1 - y],
      (x, y) => [x0 + y, y0 + x],
      (x, y) => [x1 - x, y0 + y],
      (x, y) => [x1 - y, y1 - x],
    ][a];
    const toView = [
      (X, Y) => [X - x0, y1 - Y],
      (X, Y) => [Y - y0, X - x0],
      (X, Y) => [x1 - X, Y - y0],
      (X, Y) => [y1 - Y, x1 - X],
    ][a];
    const w = x1 - x0;
    const h = y1 - y0;
    const box = (g) => (b) => {
      const p = g(b[0], b[1]);
      const q = g(b[2], b[3]);
      return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
    };
    return { rot: a * 90, width: a % 2 ? h : w, height: a % 2 ? w : h, toUser, toView, boxToUser: box(toUser), boxToView: box(toView) };
  }

  // ---- đọc ----------------------------------------------------------------------

  const nums = (doc, arr) => (arr instanceof PDFArray ? arr.asArray().map((v) => { const n = doc.context.lookup(v); return n instanceof PDFNumber ? n.asNumber() : NaN; }) : []);
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max || 200) : "");
  /** Vùng sàn trong file: { o: [x, y, …], h: [[…], …] }. Hình hỏng hay tự cắt thì cả tag thành "không đọc được". */
  const flat = (a) => finite(a, Math.max(6, (a || []).length)) && a.length % 2 === 0 && a.every((v) => Math.abs(v) < 1e6);
  const pairs = (a) => a.reduce((o, v, i) => (i % 2 ? o[o.length - 1].push(v) : o.push([v]), o), []);
  const okRegion = (g) => !!g && flat(g.o) && Array.isArray(g.h) && g.h.every(flat) && [g.o, ...g.h].every((r) => Area.simple(pairs(r), 0.01));

  const okSeg = (s) => finite(s, 4) && s.length === 4 && s.every((v) => Math.abs(v) < 1e6) && Line.len(s) > 0.1;
  /** Đoạn vách trong file: { p: [x, y, …], c: 1 nếu khép kín, s: 1 | -1 }. */
  const okWall = (g) => !!g && Array.isArray(g.p) && finite(g.p, Math.max(4, g.p.length)) && g.p.length % 2 === 0 && g.p.every((v) => Math.abs(v) < 1e6) && (g.c === 0 || (g.c === 1 && g.p.length >= 6)) && (g.s === 1 || g.s === -1) &&
    pairs(g.p).every((q, i, a) => (i ? Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 0.1 : !g.c || Math.hypot(q[0] - a[a.length - 1][0], q[1] - a[a.length - 1][1]) > 0.1));
  /** Mỗi loại tag chỉ chứa đúng loại điểm của nó. Loại lạ (do bản Nabu mới hơn ghi) thì không đoán: thành "không đọc được". */
  const OK_POINT = { "": (p) => !["r", "l", "w"].includes(p[4]), slab: (p) => p[4] === "r" && okRegion(p[5]), beam: (p) => p[4] === "l" && okSeg(p[5]), wall: (p) => p[4] === "w" && okWall(p[5]), brick: (p) => p[4] === "w" && okWall(p[5]) };

  /** Khung của một vùng tỷ lệ, và số thứ tự của nó trên trang. */
  const okBox = (d) => finite(d.box, 4) && d.box.length === 4 && d.box[2] > d.box[0] + 1 && d.box[3] > d.box[1] + 1 && Number.isInteger(d.n) && d.n > 0;

  const finite = (a, n) => Array.isArray(a) && a.length >= n && a.slice(0, n).every((v) => typeof v === "number" && isFinite(v));

  /** Duyệt mọi chú thích của tính năng này. Cùng một object nằm ở hai trang thì đánh dấu để lúc ghi tách ra. */
  function* each(doc) {
    const pages = doc.getPages();
    const times = new Map();
    // node.Annots() ném lỗi khi /Annots không phải mảng (file hỏng): trang đó không có tag, còn việc ghép, tách vẫn phải xong.
    const annots = (p) => {
      const a = doc.context.lookup(p.node.get(PDFName.of("Annots")));
      return a instanceof PDFArray ? a : null;
    };
    for (const p of pages) for (const v of (annots(p) || { asArray: () => [] }).asArray()) if (v instanceof PDFRef) times.set(v.toString(), (times.get(v.toString()) || 0) + 1);
    for (let i = 0; i < pages.length; i++) {
      const arr = annots(pages[i]);
      if (!arr) continue;
      for (let j = 0; j < arr.size(); j++) {
        const raw = arr.get(j);
        const dict = doc.context.lookup(raw);
        if (!(dict instanceof PDFDict) || !dict.get(KEY)) continue;
        const name = raw instanceof PDFRef ? raw.toString() : "i" + j;
        yield { page: i + 1, node: pages[i], arr, j, raw, dict, shared: times.get(name) > 1, id: i + 1 + ":" + name };
      }
    }
  }

  function payload(doc, dict) {
    try {
      const v = doc.context.lookup(dict.get(KEY));
      const d = JSON.parse(v.decodeText());
      return d && typeof d === "object" ? d : null;
    } catch (_) {
      return null;
    }
  }

  /**
   * Mọi tag và bảng trong file. Cái không hiểu được (hỏng, hay do bản Nabu mới hơn ghi) nằm ở `unread` với số trang:
   * giao diện phải nói ra, và không hàm nào ở đây xóa hay viết đè nó.
   */
  function read(doc) {
    const tags = [];
    const tables = [];
    const scales = [];
    const unread = [];
    for (const e of each(doc)) {
      const d = payload(doc, e.dict);
      const rect = nums(doc, doc.context.lookup(e.dict.get(N("Rect"))));
      // Phần mềm khác dời hay co giãn chú thích: hình đã đi chỗ khác mà điểm thì chưa.
      const moved = !!d && finite(d.rect, 4) && finite(rect, 4) && d.rect.some((v, k) => Math.abs(v - rect[k]) > 1);
      if (d && d.v === VERSION && d.t === "count" && str(d.name) && Array.isArray(d.pts) && Object.hasOwn(OK_POINT, d.kind || "") && d.pts.every((p) => finite(p, 4) && OK_POINT[d.kind || ""](p)) && Vol.FIELDS.every((k) => d[k] == null || typeof d[k] === "string") && (d.z == null || (Array.isArray(d.z) && d.z.length === d.pts.length && d.z.every(Number.isInteger)))) {
        const map = pageMap(e.node);
        const ring = (a) => pairs(a).map((q) => map.toView(q[0], q[1]));
        const pts = d.kind === "slab" ? d.pts.map((p) => Area.region(ring(p[5].o), p[5].h.map(ring))) : d.kind === "beam" ? d.pts.map((p) => Line.segment(ring(p[5]).flat())) : Wall.is(d) ? d.pts.map((p) => Wall.wall(ring(p[5].p), p[5].c, p[5].s)) : d.pts.map((p) => ({ bbox: map.boxToView(p), src: SRC_BACK[p[4]] || "manual", ...(typeof p[5] === "number" && isFinite(p[5]) && p[5] > 0 ? { a: p[5] } : null) }));
        if (d.z) pts.forEach((p, i) => d.z[i] && (p.was = d.z[i]));
        tags.push({
          id: e.id, page: e.page, kind: d.kind || "", name: str(d.name), size: str(d.size), cat: str(d.cat), floor: str(d.floor), zone: str(d.zone),
          mat: str(d.mat), note: str(d.note, 500), sched: Number.isInteger(d.sched) && d.sched >= 0 ? d.sched : null,
          ...Object.fromEntries(Vol.FIELDS.map((k) => [k, str(d[k], k === "doors" || k === "conc" ? 100000 : 30)])),
          lv: str(d.lv, 100000),
          color: /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : "#e11d48", pts, moved,
          outside: pts.filter((p) => { const [x, y] = Core.centre(p.bbox); return x < 0 || y < 0 || x > map.width || y > map.height; }).length,
        });
      } else if (d && d.v === VERSION && d.t === "table" && finite(d.at, 2)) {
        tables.push({ id: e.id, page: e.page, at: d.at.slice(0, 2), rot: [0, 90, 180, 270].includes(d.rot) ? d.rot : 0, scope: d.scope === "page" ? "page" : "all", sig: str(d.sig, 1e7), moved });
      } else if (d && d.v === VERSION && d.t === "scale" && finite(d.a, 4) && finite(d.b, 4) && (d.box == null || okBox(d))) {
        // Tính lại từ hình học mỗi lần đọc, không tin một con số ghi sẵn. Hình bị dời hay co giãn thì đoạn chuẩn hết đúng.
        const s = Vol.scaleOf(d.a, d.la, d.b, d.lb);
        scales.push({ id: e.id, page: e.page, ...(d.box ? { box: pageMap(e.node).boxToView(d.box), n: d.n } : null), a: d.a, la: d.la, b: d.b, lb: d.lb, snap: d.snap === true, ok: !moved && s.k > 0 && Math.abs(s.dev) <= Vol.MAX_DEV, k: s.k, dev: s.dev, ratio: s.ratio });
      } else if (d && d.t === "scale" && d.box != null) {
        // Vùng hỏng, hoặc do bản mới hơn ghi. Phải giữ dấu của nó: coi như không có vùng thì hình bên trong rơi về tỷ lệ chung của trang.
        const map = pageMap(e.node);
        const seen = okBox(d);
        scales.push({ id: e.id, page: e.page, box: seen ? map.boxToView(d.box) : [0, 0, map.width, map.height], ...(seen ? { n: d.n } : { lost: true }), ok: false });
      } else {
        unread.push(e.page);
      }
    }
    for (const s of scales) if (s.lost) s.n = nextZone(scales.filter((x) => x.page === s.page));
    for (const t of tags) Vol.setScale(t, scales.filter((s) => s.page === t.page));
    Area.nest(tags);
    const set = readSettings(doc);
    if (set.rule !== "slab") for (const t of tags) Object.assign(t, { levels: set.levels, rule: set.rule }); // quantity() dựa vào đây để trừ sàn hoặc dầm
    Line.check(tags); // sau khi đã có tỷ lệ và quy tắc
    Wall.check(tags, set.levels);
    if (set.rc) for (const t of tags) if (t.kind === "brick") t.rc = set.rc; // Core.concrete() dựa vào đây
    return { tags, tables, scales, set, unread };
  }

  const RULES = ["under", "beam", "slab"];

  /** { levels: [{ name, z, s?, d? }] mm, rule, doors: [{ name, w, h }] danh mục cửa (chỉ để gõ nhanh, xem takeoff-wall.js) }, rc?: "sum" là cộng lanh tô, bổ trụ, giằng vào tổng bê tông, không có là tách riêng (BI-163): cột tính đến đáy sàn ("under"), đáy dầm hay mặt sàn ("slab"); chưa ghi gì là "under" (chủ dự án chốt 2026-12-24). `locked`: có dữ liệu mà không đọc được (hỏng, hoặc bản Nabu mới hơn) — không viết đè. */
  function readSettings(doc) {
    const out = { levels: [], rule: RULES[0], locked: false };
    if (!doc.catalog.get(KEY)) return out;
    const d = payload(doc, doc.catalog);
    const good = d && d.v === VERSION && RULES.includes(d.rule) && Array.isArray(d.levels) && d.levels.every((l) => l && str(l.name) && Number.isInteger(l.z)) && (d.doors == null || Wall.okCatalogue(d.doors)) && (d.rc == null || d.rc === "sum");
    const levels = good && d.levels.map((l) => ({ name: str(l.name), z: l.z, ...(l.s == null ? null : { s: l.s }), ...(l.d == null ? null : { d: l.d }) })).sort((a, b) => a.z - b.z);
    if (!good || !levels.every((_, i) => Vol.fits(levels, i))) return { ...out, locked: true };
    return { levels, rule: d.rule, ...(d.doors ? { doors: d.doors } : null), ...(d.rc ? { rc: d.rc } : null), locked: false };
  }

  // ---- ghi ----------------------------------------------------------------------

  function writeSettings(doc, set) {
    const doors = set.doors || [];
    if (!set.levels.length && set.rule === RULES[0] && !doors.length && !set.rc) doc.catalog.delete(KEY);
    else doc.catalog.set(KEY, PDFHexString.fromText(JSON.stringify({ v: VERSION, t: "set", levels: set.levels, rule: set.rule, ...(doors.length ? { doors } : null), ...(set.rc ? { rc: set.rc } : null) })));
  }

  /** Chép cao độ tầng và quy tắc chiều cao sang tài liệu dựng mới (bôi đen, tách trang): copyPages() không mang theo catalog. */
  function copySettings(from, to) {
    const v = from.catalog.lookup(KEY);
    if (v) to.catalog.set(KEY, v.clone ? v.clone(to.context) : v);
  }

  /**
   * Ghi dấu `lv` cho các tag mà `pick` nhận: chúng được tính theo cao độ ĐANG có trong tài liệu này. Chỉ sửa dấu, không đụng phần còn lại của tag.
   * Cao độ không đọc được (của bản mới hơn, hoặc hỏng) thì dấu là "?": sang file khác vẫn phải hỏi, không tính lặng lẽ theo file kia.
   */
  function stamp(doc, pick) {
    const by = new Map(read(doc).tags.map((t) => [t.id, t]));
    for (const e of each(doc)) {
      const t = by.get(e.id);
      if (!t || !pick(t) || t.lv === Vol.basis(t)) continue;
      const { lv, ...d } = payload(doc, e.dict);
      e.dict.set(KEY, PDFHexString.fromText(JSON.stringify(Vol.basis(t) ? { ...d, lv: Vol.basis(t) } : d)));
    }
  }

  /** Đóng dấu cho tag chưa có dấu dùng được. Gọi trước khi tag rời khỏi cao độ của tài liệu này: ghép sang file khác, hay ẩn trang. */
  const seal = (doc) => stamp(doc, (t) => !Vol.sealed(t));

  /** Ghi cao độ tầng. `keep`: id các tag của file khác mà người dùng muốn để riêng; mọi tag còn lại được tính theo cao độ mới. */
  function saveLevels(doc, set, keep) {
    writeSettings(doc, set);
    stamp(doc, (t) => !(keep && keep.has(t.id)));
  }

  /**
   * Gọi TRƯỚC khi chép trang của `other` sang `doc`: tag bên `other` (kể cả do v0.2.86 ghi, chưa có dấu) mang theo dấu của cao độ bên đó. `doc`
   * chưa khai cao độ nào thì nhận luôn của `other`, trừ khi không đọc được. Lựa chọn cộng hay tách lanh tô, bổ trụ, giằng (BI-163): bên nào có
   * tường ghi phần đó thì theo bên ấy; cả hai cùng có thì giữ của `doc`, khác nhau thì nhớ lại cho rcMixed() để nơi gọi báo ra. Gọi ở mọi lối ghép, chèn, thay trang, gộp file và bỏ ẩn trang.
   */
  function join(doc, other) {
    if (![...each(other)].length) return;
    seal(other);
    const [mine, theirs] = [readSettings(doc), readSettings(other)];
    if (mine.locked || theirs.locked) return;
    const has = (d) => read(d).tags.some((t) => Wall.concOf(t).length);
    const [here, there] = [has(doc), has(other)];
    const rc = there && !here ? theirs.rc : mine.rc;
    if (there && theirs.rc !== rc) mixed.set(doc, rc || "");
    // Chỉ có lựa chọn này thì vẫn là "chưa khai cao độ", nếu không một ô chọn không liên quan làm mất cao độ của file ghép.
    const adopt = !!other.catalog.get(KEY) && !mine.levels.length && mine.rule === RULES[0] && !mine.doors;
    if (adopt) seal(doc);
    if (adopt || rc !== mine.rc) writeSettings(doc, { ...(adopt ? theirs : mine), rc });
  }
  const mixed = new WeakMap();
  /** Vừa ghép với file chọn khác về lanh tô, bổ trụ, giằng: "sum" hoặc "" là cách của file này, đang áp dụng cho cả hai. undefined là không khác. */
  const rcMixed = (doc) => mixed.get(doc);

  /** Tên các cấu kiện đang chờ người dùng nói có tính theo cao độ của file này không. */
  const strangers = (doc) => [...new Set(read(doc).tags.filter(Vol.waits).map((t) => t.name))];

  /** Các object chỉ phục vụ hình vẽ của một chú thích: form /AP và ảnh trong nó. */
  function artRefs(doc, dict, out) {
    const ap = doc.context.lookup(dict.get(N("AP")));
    const n = ap instanceof PDFDict ? ap.get(N("N")) : null;
    if (!(n instanceof PDFRef)) return out;
    out.set(n.toString(), n);
    const form = doc.context.lookup(n);
    const res = form instanceof PDFStream ? doc.context.lookup(form.dict.get(N("Resources"))) : null;
    const xo = res instanceof PDFDict ? doc.context.lookup(res.get(N("XObject"))) : null;
    if (xo instanceof PDFDict) {
      for (const [, v] of xo.entries()) {
        if (!(v instanceof PDFRef)) continue;
        out.set(v.toString(), v);
        const img = doc.context.lookup(v);
        const mask = img instanceof PDFStream ? img.dict.get(N("SMask")) : null; // ảnh có nền trong suốt là hai object
        if (mask instanceof PDFRef) out.set(mask.toString(), mask);
      }
    }
    return out;
  }

  /** Xóa object hình vẽ cũ, trừ cái mà một tag hay bảng khác còn dùng (trang nhân đôi có thể chung hình). */
  function sweep(doc, trash) {
    const used = new Map();
    for (const e of each(doc)) artRefs(doc, e.dict, used);
    for (const [k, ref] of trash) if (!used.has(k)) doc.context.delete(ref);
  }

  function find(doc, id) {
    for (const e of each(doc)) if (e.id === id) return e;
    return null;
  }

  /** Ghi một chú thích: chép đè đúng object cũ (id không đổi) hoặc thêm mới. Trả id. */
  function put(doc, pageNo, old, body, trash) {
    const ctx = doc.context;
    const [x0, y0, x1, y1] = body.rect;
    const form = PDFRawStream.of(
      ctx.obj({ Type: "XObject", Subtype: "Form", FormType: 1, BBox: [x0, y0, x1, y1], Resources: body.resources }),
      new TextEncoder().encode(body.ops)
    );
    const data = { ...body.data, v: VERSION, rect: [x0, y0, x1, y1] };
    const dict = ctx.obj({ Type: "Annot", Subtype: "Stamp", Rect: [x0, y0, x1, y1], F: FLAGS, AP: { N: ctx.register(form) } });
    if (body.noPrint) dict.set(N("F"), ctx.obj(FLAGS & ~4));
    dict.set(N("T"), PDFHexString.fromText("Nabu PDF"));
    dict.set(N("Contents"), PDFHexString.fromText(body.contents));
    if (body.color) dict.set(N("C"), ctx.obj(body.color));
    dict.set(KEY, PDFHexString.fromText(JSON.stringify(data)));
    const page = doc.getPages()[pageNo - 1];
    if (old) {
      artRefs(doc, old.dict, trash);
      const nm = old.dict.get(N("NM"));
      if (nm && !old.shared) dict.set(N("NM"), nm);
      if (old.raw instanceof PDFRef && !old.shared) {
        ctx.assign(old.raw, dict);
        return old.id;
      }
      const ref = ctx.register(dict);
      old.arr.set(old.j, ref);
      return pageNo + ":" + ref.toString();
    }
    const ref = ctx.register(dict);
    dict.set(N("NM"), PDFHexString.fromText("nabu-tk-" + Date.now().toString(36) + "-" + ref.objectNumber));
    let arr = page.node.Annots();
    if (!arr) {
      arr = ctx.obj([]);
      page.node.set(N("Annots"), arr);
    }
    arr.push(ref);
    return pageNo + ":" + ref.toString();
  }

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

  /** Đặt ảnh vào ô (x, y, w, h) của trang ĐANG HIỂN THỊ, thẳng với người đọc dù trang có /Rotate. */
  function imageOp(map, x, y, w, h) {
    const o = map.toUser(x, y + h);
    const u = map.toUser(x + w, y + h);
    const v = map.toUser(x, y);
    return `q ${f(u[0] - o[0])} ${f(u[1] - o[1])} ${f(v[0] - o[0])} ${f(v[1] - o[1])} ${f(o[0])} ${f(o[1])} cm /Im0 Do Q`;
  }

  const union = (bs) => bs.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);

  /**
   * Ghi một tag. `id` = tag cũ cần thay (hoặc null). `art` = { png, w, h } là ảnh tên mã, vẽ cạnh các điểm đếm theo hình
   * hoặc đặt tay — nhãn thì bản vẽ đã có chữ sẵn. Số lượng không được ghi ở đâu ngoài /Contents (chỉ để đọc).
   */
  async function writeTag(doc, id, tag, art, trash) {
    const page = doc.getPages()[tag.page - 1];
    const map = pageMap(page);
    const ops = ["/GS0 gs", rgb(tag.color).map(f).join(" ") + " RG", rgb(tag.color).map(f).join(" ") + " rg", "1.1 w"];
    const drawn = [];
    const named = [];
    for (const p of tag.pts) {
      const b = p.bbox;
      if (p.ring) {
        const path = (r) => r.map(([x, y], i) => map.toUser(x, y).map(f).join(" ") + (i ? " l" : " m")).join(" ") + " h";
        ops.push([p.ring, ...p.holes].map(path).join(" ") + " B*"); // chẵn–lẻ: lỗ không bị tô
        drawn.push([b[0] - PAD, b[1] - PAD, b[2] + PAD, b[3] + PAD]);
        if (art) named.push(imageOp(map, b[0] + 4, b[1] + 4, art.w, art.h));
        if (art) drawn.push([b[0] + 4, b[1] + 4, b[0] + 4 + art.w, b[1] + 4 + art.h]);
        continue;
      }
      const v = [b[0] - PAD, b[1] - PAD, b[2] + PAD, b[3] + PAD];
      if (p.path) {
        // Tô đúng thân vách để người sau thấy vách nằm bên nào của đường đã bấm. Chưa có tỷ lệ thì chưa biết bề dày: chỉ vẽ đường.
        const at = (r) => r.map(([x, y], i) => map.toUser(x, y).map(f).join(" ") + (i ? " l" : " m")).join(" ");
        const g = tag.k > 0 && Wall.body(p, tag.th / (p.k || tag.k));
        const area = g ? Area.bbox(g.ring) : b;
        ops.push(g ? [g.ring, ...g.holes].map((r) => at(r) + " h").join(" ") + " B*" : "2 w " + at(p.path) + (p.closed ? " s" : " S") + " 1.1 w");
        drawn.push([area[0] - PAD, area[1] - PAD, area[2] + PAD, area[3] + PAD]);
        if (art) {
          const [x, y] = [(p.path[0][0] + p.path[1][0]) / 2 + 3, (p.path[0][1] + p.path[1][1]) / 2 + 3];
          named.push(imageOp(map, x, y, art.w, art.h));
          drawn.push([x, y, x + art.w, y + art.h]);
        }
        continue;
      }
      if (p.seg) {
        // Một nét dọc đoạn và hai vạch chặn ở hai đầu: người sau thấy ngay nhịp được đo từ đâu tới đâu.
        const [x0, y0, x1, y1] = p.seg;
        const n = Line.len(p.seg);
        const [ox, oy] = [(-(y1 - y0) / n) * 3, ((x1 - x0) / n) * 3];
        const go = (ax, ay, bx, by) => map.toUser(ax, ay).map(f).join(" ") + " m " + map.toUser(bx, by).map(f).join(" ") + " l S";
        ops.push("2 w " + go(x0, y0, x1, y1), "1.1 w " + go(x0 - ox, y0 - oy, x0 + ox, y0 + oy), go(x1 - ox, y1 - oy, x1 + ox, y1 + oy));
        drawn.push([v[0] - 2, v[1] - 2, v[2] + 2, v[3] + 2]);
        if (art) {
          const [x, y] = [(b[0] + b[2]) / 2 + 3, (b[1] + b[3]) / 2 + 3];
          named.push(imageOp(map, x, y, art.w, art.h));
          drawn.push([x, y, x + art.w, y + art.h]);
        }
        continue;
      }
      const u = map.boxToUser(v);
      drawn.push(v);
      ops.push(`${f(u[0])} ${f(u[1])} ${f(u[2] - u[0])} ${f(u[3] - u[1])} re B`);
      if (art && (p.src === "shape" || p.src === "manual")) {
        // Bên phải điểm; sát mép phải thì đặt sang trái để tên không rơi ra ngoài trang.
        const x = v[2] + 1 + art.w <= map.width ? v[2] + 1 : Math.max(0, v[0] - 1 - art.w);
        const y = Math.max(0, Math.min((b[1] + b[3] - art.h) / 2, map.height - art.h));
        named.push(imageOp(map, x, y, art.w, art.h));
        drawn.push([x, y, x + art.w, y + art.h]);
      }
    }
    const resources = { ExtGState: { GS0: { Type: "ExtGState", ca: 0.18 }, GS1: { Type: "ExtGState", ca: 1 } } };
    if (named.length) {
      const img = await doc.embedPng(art.png);
      resources.XObject = { Im0: img.ref };
      ops.push("/GS1 gs", ...named);
    }
    const out = map.boxToUser(union(drawn));
    const size = Core.normSize(tag.size);
    const set = readSettings(doc);
    const mine = { ...tag, rule: set.rule, levels: set.rule === "slab" ? undefined : set.levels };
    // Dấu còn đúng cao độ thì giữ: đổi màu hay thêm một điểm không phải là đã xem lại cao độ của file này.
    const lv = Vol.sealed(mine) ? tag.lv : set.locked ? "" : Vol.basis(mine);
    const user = (r) => r.flatMap(([x, y]) => map.toUser(x, y).map(r3));
    return put(doc, tag.page, id ? find(doc, id) : null, {
      rect: [out[0] - 1, out[1] - 1, out[2] + 1, out[3] + 1].map(r2),
      ops: ops.join("\n"),
      resources,
      color: rgb(tag.color).map(r2),
      contents: `${tag.name}${size ? " (" + size + ")" : ""}: ${tag.pts.length}`,
      data: {
        t: "count", ...(tag.kind ? { kind: tag.kind } : null), name: tag.name, size, cat: tag.cat || "", floor: tag.floor || "", zone: tag.zone || "", mat: tag.mat || "", note: tag.note || "",
        sched: tag.sched == null ? null : tag.sched, color: tag.color,
        ...Object.fromEntries(Vol.FIELDS.filter((k) => tag[k]).map((k) => [k, tag[k]])),
        ...(lv ? { lv } : null),
        ...(tag.pts.some((p) => p.z) ? { z: tag.pts.map((p) => p.z || 0) } : null), // số vùng tỷ lệ của từng hình, để biết khi vùng biến mất
        pts: tag.pts.map((p) => [...map.boxToUser(p.bbox).map(r2), SRC[p.src] || "m", ...(p.ring ? [{ o: user(p.ring), h: p.holes.map(user) }] : p.path ? [{ p: user(p.path), c: p.closed ? 1 : 0, s: p.side }] : p.seg ? [user([p.seg.slice(0, 2), p.seg.slice(2)])] : p.a > 0 ? [r3(p.a)] : [])]),
      },
    }, trash);
  }

  /** Ghi một bảng: table = { page, at: góc trên-trái theo hệ gốc, rot, scope, sig }, art = { png, w, h }. */
  async function writeTable(doc, id, table, art, contents, trash) {
    const map = pageMap(doc.getPages()[table.page - 1], table.rot);
    const [x, y] = map.toView(table.at[0], table.at[1]);
    const img = await doc.embedPng(art.png);
    return put(doc, table.page, id ? find(doc, id) : null, {
      rect: map.boxToUser([x, y, x + art.w, y + art.h]).map(r2),
      ops: imageOp(map, x, y, art.w, art.h),
      resources: { XObject: { Im0: img.ref } },
      contents,
      data: { t: "table", at: table.at.map(r2), rot: table.rot, scope: table.scope, sig: table.sig },
    }, trash);
  }

  /**
   * Ghi tỷ lệ của một trang, thay mọi tỷ lệ cũ của trang đó. s = { page, a, la, b, lb, snap }: hai đoạn [x0, y0, x1, y1]
   * trên trang đang hiển thị và chiều dài thật (mm). Hai đoạn được vẽ mảnh lên trang để người sau thấy tỷ lệ lấy từ đâu.
   * Có s.box thì là tỷ lệ riêng của vùng đó: không đụng tỷ lệ khác, vẽ thêm khung và `art` = { ref, w, h }, ảnh tên vùng đã nhúng.
   */
  function writeScale(doc, s, contents, trash, art) {
    const was = read(doc).scales.filter((x) => x.page === s.page);
    if (!s.box) for (const old of was) if (!old.box) remove(doc, old.id, trash);
    const map = pageMap(doc.getPages()[s.page - 1]);
    const user = (g) => [...map.toUser(g[0], g[1]), ...map.toUser(g[2], g[3])].map(r3);
    const a = user(s.a);
    const b = user(s.b);
    const line = (g) => {
      const n = Math.hypot(g[2] - g[0], g[3] - g[1]) || 1;
      const [ox, oy] = [(-(g[3] - g[1]) / n) * 3, ((g[2] - g[0]) / n) * 3];
      const tick = (x, y) => `${f(x - ox)} ${f(y - oy)} m ${f(x + ox)} ${f(y + oy)} l S`;
      return `${f(g[0])} ${f(g[1])} m ${f(g[2])} ${f(g[3])} l S ${tick(g[0], g[1])} ${tick(g[2], g[3])}`;
    };
    const box = s.box && map.boxToUser(s.box).map(r2);
    const sign = box && art ? map.boxToUser([s.box[0] + 3, s.box[1] + 3, s.box[0] + 3 + art.w, s.box[1] + 3 + art.h]) : box; // vùng hẹp: tên dài hơn khung
    const xs = [a[0], a[2], b[0], b[2], ...(box ? [box[0], box[2], sign[0], sign[2]] : [])];
    const ys = [a[1], a[3], b[1], b[3], ...(box ? [box[1], box[3], sign[1], sign[3]] : [])];
    const frame = !box ? "" : ` 0.76 0.15 0.83 RG [6 3] 0 d ${f(box[0])} ${f(box[1])} ${f(box[2] - box[0])} ${f(box[3] - box[1])} re S` + (art ? " " + imageOp(map, s.box[0] + 3, s.box[1] + 3, art.w, art.h) : "");
    return put(doc, s.page, null, {
      rect: [Math.min(...xs) - 5, Math.min(...ys) - 5, Math.max(...xs) + 5, Math.max(...ys) + 5].map(r2),
      ops: `0.8 w 0.76 0.15 0.83 RG ${line(a)} 0.03 0.57 0.7 RG ${line(b)}` + frame,
      resources: art ? { XObject: { Im0: art.ref } } : {},
      noPrint: true,
      contents,
      data: { t: "scale", a, la: s.la, b, lb: s.lb, snap: !!s.snap, ...(box ? { box, n: nextZone(was) } : null) },
    }, trash);
  }

  /** Số của vùng mới: không dùng lại số của vùng còn đó. */
  const nextZone = (scales) => 1 + Math.max(0, ...scales.map((x) => x.n || 0));

  function remove(doc, id, trash) {
    const e = find(doc, id);
    if (!e) return false;
    artRefs(doc, e.dict, trash);
    e.arr.remove(e.j);
    if (e.raw instanceof PDFRef && !e.shared && ![...each(doc)].some((o) => o.raw === e.raw)) doc.context.delete(e.raw);
    return true;
  }

  const api = { KEY, pageMap, read, writeTag, writeTable, writeScale, nextZone, writeSettings, saveLevels, copySettings, seal, join, strangers, rcMixed, remove, sweep };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.TakeoffStore = api;
})();
