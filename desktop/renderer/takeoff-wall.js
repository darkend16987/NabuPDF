"use strict";

/**
 * Nabu PDF — hình học của VÁCH bê tông, TƯỜNG xây vẽ tay và danh sách CỬA của từng diện (thuần, không DOM). BI-156, BI-157.
 *
 * Một đoạn vách = { path: [[x, y], …], closed, side } theo point trên trang đang hiển thị: đường bấm dọc MỘT mép vách, và thân vách nằm
 * bên nào của đường đó. Khác với dầm (takeoff-line.js), ở đây app biết đúng thân vách nằm đâu, nên:
 *   - chiều dài lấy theo TIM. Đo theo mép ngoài thì mỗi góc bị tính trùng, đo theo mép trong thì thiếu;
 *   - hai vách, vách với cột, vách với dầm có đè lên nhau hay không là phép đo diện tích, không phải phỏng đoán.
 *
 * `side` tính trên trang ĐANG HIỂN THỊ: 1 là bên tay phải của người đi dọc đường đã bấm, -1 là bên tay trái. Xoay trang không lật hình
 * nên dấu này không đổi theo /Rotate.
 *
 * CỬA ghi trọn trong tag ("D1 900x2200 x2; S1 1200x1400 x1"), không trỏ sang danh mục: ghép file hay tách trang thì cửa đi theo vách, và D1
 * của hồ sơ khác không bao giờ âm thầm thế chỗ D1 của hồ sơ này.
 *
 * TƯỜNG XÂY (kind "brick") vẽ y như vách. Lanh tô, bổ trụ, giằng nằm trong tường ghi ở `conc`, cùng cách viết với cửa: mỗi thứ là một hình chữ
 * nhật nhìn trên mặt tường. Tường đè lên tường là sai; tường lấn vào vách bê tông thì vách vẫn đúng, nên chỉ nhắc ở tường.
 *
 * Nạp sau takeoff-line.js, trước takeoff-volume.js; chỉ công bố window.TakeoffWall (BI-14).
 */
(function () {
  const Area = (typeof window !== "undefined" && window.TakeoffArea) || (typeof require === "function" ? require("./takeoff-area.js") : null);
  const Line = (typeof window !== "undefined" && window.TakeoffLine) || (typeof require === "function" ? require("./takeoff-line.js") : null);

  const SLACK = 10; // mm: mỗi vách co vào chừng này trước khi so, nên hai vách chạm nhau hay lấn 20 mm vì nét vẽ lệch vẫn là chạm

  const is = (t) => t.kind === "wall" || t.kind === "brick";
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const segs = (path, closed) => path.map((p, i) => [p, path[(i + 1) % path.length]]).slice(0, closed ? path.length : -1);
  const unit = ([a, b]) => { const l = dist(a, b); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };

  /** Dời cả đường sang bên tay phải một khoảng d (âm là bên trái), góc nối nhọn. null nếu có chỗ quay gần 180 độ. */
  function offset(path, closed, d) {
    const n = segs(path, closed).map(unit).map(([x, y]) => [-y, x]);
    const out = [];
    for (let i = 0; i < path.length; i++) {
      const b = n[i] || n[n.length - 1];
      const a = i ? n[i - 1] : closed ? n[n.length - 1] : b;
      const c = 1 + a[0] * b[0] + a[1] * b[1];
      if (c < 0.1) return null;
      out.push([path[i][0] + ((a[0] + b[0]) / c) * d, path[i][1] + ((a[1] + b[1]) / c) * d]);
    }
    return out;
  }

  /** Mép bên kia của vách dày `t` point, hoặc null nếu bề dày không vừa: có đoạn ngắn đến mức mép kia lộn ngược. */
  function far(w, t) {
    const o = offset(w.path, w.closed, w.side * t);
    if (!o) return null;
    const [a, b] = [segs(w.path, w.closed), segs(o, w.closed)];
    return a.every((s, i) => (s[1][0] - s[0][0]) * (b[i][1][0] - b[i][0][0]) + (s[1][1] - s[0][1]) * (b[i][1][1] - b[i][0][1]) > 1e-6) ? o : null;
  }

  /** Hình chiếu của vách dày `t` point: { ring, holes }, hoặc null nếu bề dày không vừa hay vách tự đè lên mình. */
  function body(w, t) {
    const o = t > 0 && far(w, t);
    if (!o) return null;
    if (!w.closed) {
      const ring = [...w.path, ...o.slice().reverse()];
      return Area.simple(ring) ? { ring, holes: [] } : null;
    }
    const [ring, hole] = Area.area(o) > Area.area(w.path) ? [o, w.path] : [w.path, o];
    return Area.simple(ring) && Area.simple(hole) && Area.relation(hole, ring) === "in" ? { ring, holes: [hole] } : null;
  }

  /** Chiều dài theo tim, mm nguyên: trung bình của hai mép, làm tròn MỘT lần cho cả đoạn vách. */
  function mm(w, t, k) {
    const sum = (p) => segs(p, w.closed).reduce((s, e) => s + dist(...e), 0);
    return Math.round(((sum(w.path) + sum(far(w, t))) / 2) * k);
  }

  const bbox = (path) => Area.bbox(path);
  const wall = (path, closed, side) => ({ bbox: bbox(path), src: "wall", path, closed: !!closed, side });

  /** Bên của đường mà điểm (x, y) nằm, theo đoạn gần nó nhất: { side, d } với d là khoảng cách vuông góc tới đường thẳng của đoạn đó. */
  function sideOf(path, closed, x, y) {
    let best = null;
    for (const s of segs(path, closed)) {
      const [ux, uy] = unit(s);
      const along = (x - s[0][0]) * ux + (y - s[0][1]) * uy;
      const d = (y - s[0][1]) * ux - (x - s[0][0]) * uy;
      const l = dist(...s);
      const near = Math.hypot(d, Math.max(0, -along, along - l));
      // Ngoài góc thì hai đoạn cách đều nhau (cùng gần nhất ở đỉnh): đoạn nào có khoảng vuông góc lớn hơn mới nói đúng bên.
      if (!best || near < best.near - 1e-6 || (near < best.near + 1e-6 && Math.abs(d) > Math.abs(best.d))) best = { near, d };
    }
    return { side: best.d < 0 ? -1 : 1, d: Math.abs(best.d) };
  }

  /** Các mảnh tứ giác lồi của vách sau khi co mỗi phía `e` point (âm là nới ra). [] nếu co thì hết. */
  function quads(w, t, e) {
    let p = offset(w.path, w.closed, w.side * e);
    if (!p || t <= 2 * e) return [];
    if (!w.closed) {
      p = p.slice();
      const [a, b] = [unit([p[0], p[1]]), unit([p[p.length - 2], p[p.length - 1]])];
      const n = p.length - 1;
      if (dist(p[0], p[1]) <= (n > 1 ? e : 2 * e) || dist(p[n - 1], p[n]) <= (n > 1 ? e : 2 * e)) return [];
      p[0] = [p[0][0] + a[0] * e, p[0][1] + a[1] * e];
      p[n] = [p[n][0] - b[0] * e, p[n][1] - b[1] * e];
    }
    const o = offset(p, w.closed, w.side * (t - 2 * e));
    if (!o) return [];
    const q = segs(o, w.closed);
    return segs(p, w.closed).map(([a, b], i) => [a, b, q[i][1], q[i][0]]);
  }

  const covers = (as, bs, k) => as.some((a) => bs.some((b) => Area.overlap(a, b) * k * k > 100));

  /** Hai đoạn vách (dày ta, tb mm) có đè lên nhau quá nét vẽ lệch không. */
  const overlaps = (a, ta, b, tb, k) => covers(quads(a, ta / k, SLACK / k), quads(b, tb / k, SLACK / k), k);

  /** Khung cột có lấn vào thân vách không. */
  function onColumn(w, t, box, k) {
    const e = SLACK / k;
    const [x0, y0, x1, y1] = [box[0] + e, box[1] + e, box[2] - e, box[3] - e];
    return x1 > x0 && y1 > y0 && covers(quads(w, t / k, e), [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], k);
  }

  /** Phần của đoạn dầm `s` nằm trong thân vách, mm. Nới 5 mm vì dầm thường bấm đúng theo mặt vách. */
  function inside(s, w, t, k) {
    let sum = 0;
    for (const q of quads(w, t / k, -5 / k)) {
      const turn = Math.sign(Area.signed(q));
      let [lo, hi] = [0, 1];
      for (let i = 0; i < 4; i++) {
        const [a, b] = [q[i], q[(i + 1) % 4]];
        const f = (x, y) => turn * ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]));
        const [p0, p1] = [f(s[0], s[1]), f(s[2], s[3])];
        if (p0 < 0 && p1 < 0) hi = -1;
        else if (p0 < 0) lo = Math.max(lo, p0 / (p0 - p1));
        else if (p1 < 0) hi = Math.min(hi, p0 / (p0 - p1));
      }
      sum += Math.max(0, hi - lo) * Line.len(s) * k;
    }
    return sum;
  }

  // ---- quan hệ giữa các tag ---------------------------------------------------------------------------

  /** Khoảng cao [từ, đến] mm từ hai cao độ, hoặc một cao độ và chiều cao; null nếu không cao độ nào. */
  function span(t) {
    const [z0, z1] = [t.z0, t.z1].map((v) => (v ? Math.round(Number(v) * 1000) : null));
    if (z0 != null && z1 != null) return [z0, z1];
    if (!t.h || (z0 == null && z1 == null)) return null;
    return z0 != null ? [z0, z0 + Number(t.h)] : [z1 - Number(t.h), z1];
  }
  const levelOf = (t, levels) => (Area.floorOf(t) && (levels || []).find((l) => Area.floorOf({ floor: l.name }) === Area.floorOf(t))) || null;

  /**
   * Hai cấu kiện cùng chỗ trên mặt bằng có gặp nhau theo chiều cao không: "yes" | "no" | "maybe" (đúng một bên khai tầng). Đủ cao độ thì
   * tin cao độ, vì vách chạy suốt nhiều tầng chỉ ghi tên một tầng. Một bên chỉ có tên tầng và chiều cao thì coi như nó đứng trên mặt sàn
   * tầng đó; đây là suy ra, nên phải gặp nhau quá nửa bên thấp hơn mới kể: chiều cao gõ dư vài phân không phải là hai vách đè nhau.
   */
  function stacked(a, b, levels) {
    const [p, q] = [span(a), span(b)];
    const meet = (u, v) => Math.min(u[1], v[1]) - Math.max(u[0], v[0]);
    if (p && q) return meet(p, q) > 0 ? "yes" : "no";
    const [f, g] = [Area.floorOf(a), Area.floorOf(b)];
    if (f === g) return "yes";
    if (!f || !g) return "maybe";
    const [bare, s] = p ? [b, p] : [a, q];
    const l = s && bare.h && levelOf(bare, levels);
    return l && meet(s, [l.z, l.z + Number(bare.h)]) * 2 > Math.min(s[1] - s[0], Number(bare.h)) ? "yes" : "no";
  }

  /** Dầm ghi tầng nào thì nằm ngay dưới cao độ tầng đó: vách có cao độ thì so bằng cao độ, không thì so tên tầng. */
  function holdsBeam(w, b, levels) {
    const f = Area.floorOf(b);
    const l = levelOf(b, levels);
    const s = span(w);
    if (l && s) return s[0] < l.z && l.z <= s[1];
    return !f || !Area.floorOf(w) || f === Area.floorOf(w);
  }

  /**
   * Soi các tag vách và tường của cả file, `levels` là bảng cao độ tầng. Gắn vào từng tag:
   *   cross  "" | "wbody" (bề dày không vừa với đường đã vẽ) | "wall" (đè lên vách khác) | "wfloor" (đè nhau mà đúng một bên khai tầng):
   *          không ra số. Của tường xây là "xbody" | "xwall" | "xfloor"
   *   hints  [{ what: "column" | "beam" | "rc" | "floor", name }]: vẫn ra số, nhưng phải nhắc. Cột chỉ xét cái đếm theo hình, có tính bê tông;
   *          "rc" là tường lấn vào vách bê tông, "floor" là tường chạy qua cao độ của một tầng ở giữa (dầm, sàn ở đó không bị trừ).
   */
  function check(tags, levels) {
    const hint = (t, what, name) => t.hints.some((h) => h.what === what && h.name === name) || t.hints.push({ what, name });
    const all = [];
    for (const t of tags.filter(is)) {
      t.cross = "";
      t.hints = [];
      const s = t.kind === "brick" && span(t);
      if (s) for (const l of levels || []) if (l.z > s[0] && l.z < s[1]) hint(t, "floor", l.name);
      if (!(t.k > 0) || !(Number(t.th) > 0)) continue;
      const bodies = t.pts.map((p) => body(p, t.th / (p.k || t.k)));
      if (bodies.includes(null)) t.cross = t.kind === "wall" ? "wbody" : "xbody";
      else t.pts.forEach((p, i) => all.push({ t, p, k: p.k || t.k, th: Number(t.th), box: bbox(bodies[i].ring) }));
    }
    const apart = (a, b) => a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3];
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const [x, y] = [all[i], all[j]];
        if (x.t.page !== y.t.page || apart(x.box, y.box)) continue; // thân không bao giờ lấn qua ranh vùng tỷ lệ (scaleFor), nên hai thân chạm nhau là cùng tỷ lệ
        const how = stacked(x.t, y.t, levels);
        if (how === "no" || !overlaps(x.p, x.th, y.p, y.th, x.k)) continue;
        if (x.t.kind !== y.t.kind) {
          const [b, w] = x.t.kind === "brick" ? [x, y] : [y, x];
          hint(b.t, "rc", w.t.name);
          continue;
        }
        const [sure, half] = x.t.kind === "wall" ? ["wall", "wfloor"] : ["xwall", "xfloor"];
        for (const o of [x, y]) o.t.cross = how === "yes" || o.t.cross === sure ? sure : half;
      }
    }
    for (const o of tags) {
      for (const x of all) {
        if (x.t.page !== o.page) continue;
        if (o.kind === "beam" && x.t.kind === "wall" && holdsBeam(x.t, o, levels) && o.pts.some((p) => inside(p.seg, x.p, x.th, x.k) > 50)) hint(x.t, "beam", o.name);
        if (!o.kind && ["sec", "shape"].includes(o.calc) && stacked(x.t, o, levels) !== "no" && o.pts.some((p) => p.src === "shape" && onColumn(x.p, x.th, p.bbox, x.k))) hint(x.t, "column", o.name);
      }
    }
    return tags;
  }

  // ---- cửa --------------------------------------------------------------------------------------------

  const tidy = (s) => String(s == null ? "" : s).normalize("NFC").replace(/[‐-―−]/g, "-").replace(/\s+/g, " ").trim().toUpperCase().replace(/[×*]/g, "X");
  const THIN = 50; // lanh tô, giằng mỏng hơn cửa nhiều: giằng cao 70 là chuyện thường
  const okSide = (v, min) => v >= min && v <= 20000;
  // Dấu X của số lượng phải đứng sau khoảng trắng hoặc chữ số: "D1x2" là 2 cửa D1, còn "CX1" là mã cửa.
  const DOOR = /^([^\s=:;,]+?)(?:[ =:]+(\d{1,5}) ?X ?(\d{1,5}))?(?:(?: |(?<=\d))X ?(\d{1,4}))?$/;

  // "D1x2 900x2200" và "2xD1 900x2200": số lượng đứng nhầm chỗ. Nhận làm mã cửa mới thì chỉ trừ một cửa mà không ai biết.
  const ODD = /\dX\d|^\d+X/;

  /**
   * "D1 900x2200 x2; S1 x1" (cách nhau bằng dấu chấm phẩy, dấu phẩy hoặc xuống dòng; không ghi số lượng là 1). `known(mã)` trả { w, h, soft } của
   * cửa đã khai; soft là kích thước đang có ở chính vách này, gõ số khác thì lấy số mới. Trả { list: [{ name, w, h, n }] } hoặc { bad: phần gõ sai, why }:
   *   "text" không hiểu | "size" chưa biết kích thước | "cm" cạnh dưới `min` mm (cửa 100) | "clash" khác kích thước đã khai (kèm `was`)
   */
  function parseDoors(text, known, min = 100) {
    const list = [];
    for (const raw of String(text || "").split(/[;,\r\n]+/)) {
      const s = tidy(raw);
      if (!s) continue;
      const m = DOOR.exec(s);
      const n = m ? Number(m[4] || 1) : 0;
      if (!m || !/[A-ZĐ0-9]/.test(m[1]) || ODD.test(m[1]) || m[1].length > 20 || n < 1 || n > 999) return { bad: raw.trim(), why: "text" };
      const had = known && known(m[1]);
      const was = had && !had.soft ? had : (known && list.find((d) => d.name === m[1])) || had; // vừa gõ cỡ nào thì dùng cỡ đó
      if (!m[2] && !was) return { bad: m[1], why: "size" };
      const [w, h] = m[2] ? [+m[2], +m[3]] : [was.w, was.h];
      if (!okSide(w, min) || !okSide(h, min)) return { bad: raw.trim(), why: "cm" };
      if (was && !was.soft && (was.w !== w || was.h !== h)) return { bad: m[1], why: "clash", was: was.w + "x" + was.h };
      list.push({ name: m[1], w, h, n });
    }
    return { list: join(list) };
  }

  /** Cùng mã, cùng kích thước thì cộng số lượng. Cùng mã khác kích thước thì để riêng: giao diện phải nói ra. */
  function join(list) {
    const out = [];
    for (const d of list) {
      const twin = out.find((o) => o.name === d.name && o.w === d.w && o.h === d.h);
      if (twin) twin.n += d.n;
      else out.push({ ...d });
    }
    return out;
  }

  const doorText = (list) => list.map((d) => `${d.name} ${d.w}x${d.h} x${d.n}`).join("; ");
  const doorsOf = (t) => (is(t) && t.doors && parseDoors(t.doors).list) || [];
  /** Lanh tô, bổ trụ, giằng trong một diện tường xây. */
  const concOf = (t) => (t.kind === "brick" && t.conc && parseDoors(t.conc, null, THIN).list) || [];
  /**
   * Kích thước của lanh tô, bổ trụ đã gõ mà người dùng chỉ gõ lại mã: lấy của các tường đang sửa, không có thì của tường khác. Bổ trụ cùng mã
   * cao theo từng diện là chuyện thường, nên có hơn một cỡ thì không chọn hộ.
   */
  const concKnown = (mine, all) => (name) => {
    for (const list of [mine, all]) {
      const got = [...new Map(list.flatMap(concOf).filter((c) => c.name === name).map((c) => [c.w + "x" + c.h, c])).values()];
      if (got.length) return got.length === 1 ? { w: got[0].w, h: got[0].h, soft: true } : undefined;
    }
    return undefined;
  };
  const addDoors = (a, b) => doorText(join([a, b].flatMap((s) => parseDoors(s, null, THIN).list || [])));

  /** Mọi loại cửa của file: khai ở danh mục trước, rồi tới cửa chỉ có ở vách. [{ name, w, h, n, at: [{ tag, w, h, n }], sizes }], `sizes` là mọi kích
   *  thước đang dùng cho mã đó: nhiều hơn một là có chỗ sai. */
  function catalogue(tags, declared) {
    const by = new Map((declared || []).map((d) => [d.name, { ...d, n: 0, at: [], sizes: [d.w + "x" + d.h] }]));
    for (const t of tags) {
      for (const d of doorsOf(t)) {
        if (!by.has(d.name)) by.set(d.name, { name: d.name, w: d.w, h: d.h, n: 0, at: [], sizes: [] });
        const c = by.get(d.name);
        c.n += d.n;
        c.at.push({ tag: t, w: d.w, h: d.h, n: d.n });
        if (!c.sizes.includes(d.w + "x" + d.h)) c.sizes.push(d.w + "x" + d.h);
      }
    }
    return [...by.values()].sort((a, b) => a.name.localeCompare(b.name, "vi", { numeric: true }));
  }

  /** "D1 = 900x2200" mỗi dòng một loại. Trả { list: [{ name, w, h }] } hoặc { bad: dòng sai }. */
  function parseCatalogue(text) {
    const list = [];
    for (const raw of String(text || "").split(/[;,\r\n]+/)) {
      if (!raw.trim()) continue;
      const m = DOOR.exec(tidy(raw));
      const got = m && m[2] && !m[4] ? parseDoors(raw).list : null;
      if (!got || list.some((d) => d.name === got[0].name)) return { bad: raw.trim() };
      list.push({ name: got[0].name, w: got[0].w, h: got[0].h });
    }
    return { list };
  }
  const okCatalogue = (list) => Array.isArray(list) && list.every((d) => d && typeof d.name === "string" && Number.isInteger(d.w) && Number.isInteger(d.h)) &&
    JSON.stringify(parseCatalogue(list.map((d) => `${d.name} ${d.w}x${d.h}`).join("\n")).list) === JSON.stringify(list.map(({ name, w, h }) => ({ name, w, h })));

  const api = { THIN, is, span, concOf, concKnown, offset, body, mm, wall, sideOf, overlaps, onColumn, inside, check, parseDoors, doorText, doorsOf, addDoors, catalogue, parseCatalogue, okCatalogue };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.TakeoffWall = api;
})();
