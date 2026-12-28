"use strict";

/**
 * Nabu PDF — hình học của VÙNG SÀN vẽ tay (thuần, không DOM). BI-154.
 *
 * Một vùng = một đường bao `ring` và các lỗ `holes`, mỗi cái là [[x, y], …] theo point trên trang đang hiển thị. Diện tích
 * và chu vi luôn tính lại từ các đỉnh, không bao giờ tin một con số ghi sẵn trong file.
 *
 * SÀN DÀY KHÁC NẰM TRONG SÀN CHÍNH: người dùng vẽ thêm một vùng với chiều dày của nó, nest() tự trừ phần đó khỏi sàn chính.
 * Không ghi phép trừ vào file, vì xóa sàn nhỏ đi mà quên bù lại thì sàn chính thiếu bê tông không một lời báo.
 *
 * Nạp trước takeoff-volume.js; chỉ công bố window.TakeoffArea (BI-14).
 */
(function () {
  // Hai cạnh đáng lẽ trùng nhau mà lệch chừng này (pt) thì vẫn coi là trùng: tọa độ ghi trong file làm tròn 0,001 pt, còn cú bấm
  // bắt vào đỉnh thì trùng hẳn. Ở tỷ lệ 1:100 là 1,8 mm.
  const SLIP = 0.05;

  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const edges = (r) => r.map((p, i) => [p, r[(i + 1) % r.length]]);

  function signed(ring) {
    let s = 0;
    for (let i = 1; i + 1 < ring.length; i++) s += cross(ring[0], ring[i], ring[i + 1]);
    return s / 2;
  }
  const area = (ring) => Math.abs(signed(ring));
  const perimeter = (ring) => edges(ring).reduce((s, [a, b]) => s + len(a, b), 0);
  const bbox = (ring) => [Math.min(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[1]))];

  /** Điểm gần (x, y) nhất trên đoạn ab. */
  function foot(a, b, x, y) {
    const d = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    const t = d ? Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / d)) : 0;
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  }

  function gap([a, b], [c, d]) {
    if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0;
    return Math.min(len(a, foot(c, d, ...a)), len(b, foot(c, d, ...b)), len(c, foot(a, b, ...c)), len(d, foot(a, b, ...d)));
  }

  /**
   * Hình không tự cắt, không tự chạm. Hình số 8 có diện tích là HIỆU của hai nửa: phải từ chối. `tol` nhỏ hơn khi đọc file: tọa độ ghi
   * ra làm tròn 0,001 pt, cùng một ngưỡng thì hình vừa cho khép có thể ghi xong lại không đọc được.
   */
  function simple(ring, tol = SLIP) {
    if (ring.length < 3 || area(ring) < 20 * tol) return false;
    const e = edges(ring);
    for (let i = 0; i < e.length; i++) {
      if (len(...e[i]) < tol) return false;
      for (let j = i + 2; j < e.length; j++) if (!(i === 0 && j === e.length - 1) && gap(e[i], e[j]) < tol / 10) return false;
    }
    return true;
  }

  /** Phần chung của hai tam giác cùng chiều dương: cắt lần lượt theo ba cạnh. */
  function clip(tri, by) {
    let out = tri;
    for (const [a, b] of edges(by)) {
      const src = out;
      out = [];
      for (let i = 0; i < src.length; i++) {
        const p = src[i];
        const q = src[(i + 1) % src.length];
        const dp = cross(a, b, p);
        const dq = cross(a, b, q);
        if (dp >= 0) out.push(p);
        // Cùng một phép so với dòng trên. Đừng lọc t về (0, 1): cạnh thẳng hàng cho dq cỡ −1e-13, t tròn thành đúng 1, bỏ nó là mất
        // cả một góc, và sàn nằm trọn trong sàn khác thành "rời nhau" mà không ai báo.
        if (dp >= 0 !== dq >= 0) {
          const t = dp / (dp - dq);
          out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
        }
      }
      if (out.length < 3) return 0;
    }
    return area(out);
  }

  const fan = (ring) => {
    const out = [];
    for (let i = 1; i + 1 < ring.length; i++) {
      const s = cross(ring[0], ring[i], ring[i + 1]);
      if (s) out.push([Math.sign(s), s > 0 ? [ring[0], ring[i], ring[i + 1]] : [ring[0], ring[i + 1], ring[i]]]);
    }
    return out;
  };

  /** Diện tích phần chung của hai hình bất kỳ (lõm cũng được): cộng có dấu trên các tam giác, đúng tuyệt đối như công thức dây giày. */
  function overlap(a, b) {
    const p = bbox(a);
    const q = bbox(b);
    if (p[0] >= q[2] || q[0] >= p[2] || p[1] >= q[3] || q[1] >= p[3]) return 0;
    const fb = fan(b);
    let s = 0;
    for (const [i, t] of fan(a)) for (const [j, u] of fb) s += i * j * clip(t, u);
    return Math.abs(s);
  }

  const slack = (ring) => SLIP * perimeter(ring);

  /** Quan hệ của hình `a` với hình `b`: "same" | "in" (a nằm trong b) | "around" (a bao ngoài b) | "apart" | "cross". */
  function relation(a, b) {
    const o = overlap(a, b);
    const inB = area(a) - o <= slack(a);
    const inA = area(b) - o <= slack(b);
    if (inA && inB) return "same";
    if (inB) return "in";
    if (inA) return "around";
    return o <= Math.min(slack(a), slack(b)) ? "apart" : "cross";
  }

  /**
   * Hình vừa khép thuộc về đâu trong các vùng đã có: { hole: i } là lỗ của vùng i, { region: true } là vùng mới, { why } là phải vẽ
   * lại ("cross": chồng một phần; "around": bao trùm hình đã vẽ; "same": trùng hình đã vẽ).
   */
  function place(ring, regions) {
    for (let i = 0; i < regions.length; i++) {
      const r = relation(ring, regions[i].ring);
      if (r === "apart") continue;
      if (r !== "in") return { why: r };
      let island = false;
      for (const h of regions[i].holes) {
        const k = relation(ring, h);
        if (k === "in") island = true; // mảng sàn nằm trong ô thông tầng: là một vùng sàn khác
        else if (k !== "apart") return { why: k };
      }
      if (!island) return { hole: i };
    }
    return { region: true };
  }

  /**
   * Các vùng sau khi dời, thêm hay bỏ góc còn vẽ ra được không, theo đúng luật của place(): "" là được; "simple": tự cắt; "out": lỗ không
   * còn nằm gọn trong đường bao; "cross": chồng lên hình khác. Chỉ soi vùng đã đổi (khác object với `was`), để một chỗ sai có từ trước ở
   * vùng khác không chặn việc sửa vùng này.
   */
  function refit(was, next) {
    const inHole = (x, y) => y.holes.some((h) => ["in", "same"].includes(relation(x.ring, h)));
    for (const [i, r] of next.entries()) {
      if (r === was[i]) continue;
      const old = [was[i].ring, ...was[i].holes];
      if ([r.ring, ...r.holes].some((h) => !old.includes(h) && !simple(h))) return "simple";
      if (r.holes.some((h) => relation(h, r.ring) !== "in")) return "out";
      if (r.holes.some((h, n) => r.holes.some((q, m) => m < n && relation(h, q) !== "apart"))) return "cross";
      if (next.some((q, n) => n !== i && relation(r.ring, q.ring) !== "apart" && !inHole(r, q) && !inHole(q, r))) return "cross";
    }
    return "";
  }

  /**
   * Chỗ bấm (x, y) trong bán kính r nhằm vào góc hay cạnh nào của các vùng: { at, on: [{ i, j, k }], add } hoặc null. `i` là vùng, `j` là lỗ
   * (−1 là đường bao), `k` là góc; `add` thì là cạnh nối góc k với góc sau nó. Hai vùng chung một góc thì trả cả hai: dời cùng nhau, không hở ra.
   */
  function grab(regions, x, y, r) {
    const all = regions.flatMap((g, i) => [g.ring, ...g.holes].map((ring, n) => ({ i, j: n - 1, ring })));
    let at = null;
    for (const p of all.flatMap((q) => q.ring)) if (len(p, [x, y]) <= (at ? len(at, [x, y]) - 1e-9 : r)) at = p;
    const pick = (hits) => all.map(({ i, j, ring }) => ({ i, j, k: ring.findIndex((p, k) => hits(p, ring[(k + 1) % ring.length])) })).filter((o) => o.k >= 0);
    if (at) return { at: [at[0], at[1]], on: pick((p) => len(p, at) <= SLIP), add: false };
    const q = onEdge(all.map((o) => o.ring), x, y, r);
    return q && { at: q, on: pick((a, b) => len(foot(a, b, ...q), q) <= SLIP), add: true };
  }

  /** Các vùng sau khi đưa góc đang cầm tới `to` (null: bỏ góc đó). Vùng không đụng tới giữ nguyên object. null nếu có hình còn dưới ba góc. */
  function reshape(regions, held, to) {
    const next = regions.map((g, i) => {
      const mine = held.on.filter((o) => o.i === i);
      if (!mine.length) return g;
      const one = (ring, j) => {
        const o = mine.find((q) => q.j === j);
        if (!o) return ring;
        const out = [...ring];
        out.splice(held.add ? o.k + 1 : o.k, held.add ? 0 : 1, ...(to ? [[to[0], to[1]]] : []));
        return out;
      };
      return { ...g, ring: one(g.ring, -1), holes: g.holes.map(one) };
    });
    return next.some((g) => [g.ring, ...g.holes].some((ring) => ring.length < 3)) ? null : next;
  }

  /** Chuẩn hóa như Core.clean (nạp sau file này), kể cả các kiểu gạch: "Tầng 1–2" và "Tầng 1-2" là một. */
  const floorOf = (t) => String(t.floor || "").normalize("NFC").replace(/[‐-―−]/g, "-").replace(/\s+/g, " ").trim().toUpperCase();

  /**
   * Quan hệ giữa các vùng sàn cùng trang, cùng tầng (một mặt bằng điển hình có thể vẽ cho nhiều tầng: khác tầng thì không
   * liên quan). Gắn vào từng vùng `subs`: các đường bao nằm ngay trong nó, phải trừ đi; gắn vào tag `cross`: "" nếu yên;
   * "cross" nếu có vùng chồng một phần hoặc trùng vùng khác, vì không biết bê tông thuộc về ai; "floor" nếu nằm đè lên một sàn mà đúng
   * một bên để trống tầng: không biết có phải trừ nhau không. Cả hai bên đều phải báo ra.
   */
  function nest(tags) {
    const all = tags.filter((t) => t.kind === "slab").flatMap((t) => t.pts.map((p) => ({ t, p, floor: floorOf(t), size: area(p.ring), up: null })));
    for (const x of all) {
      x.p.subs = [];
      x.t.cross = "";
    }
    const clash = (x, y) => (x.t.cross = y.t.cross = "cross") && (x.bad = y.bad = true);
    /** Vùng `x` nằm trọn trong một lỗ của `y`: không đụng gì tới bê tông của y. Lấp vừa khít lỗ cũng vậy. */
    const inHole = (x, y) => y.p.holes.some((h) => ["in", "same"].includes(relation(x.p.ring, h)));
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        if (all[i].t.page !== all[j].t.page) continue;
        const [x, y] = [all[i], all[j]];
        if (x.floor !== y.floor) {
          if (x.floor && y.floor) continue; // một mặt bằng điển hình vẽ cho hai tầng
          if (relation(x.p.ring, y.p.ring) !== "apart" && !inHole(x, y) && !inHole(y, x)) for (const q of [x, y]) q.t.cross = q.t.cross || "floor";
          continue;
        }
        const r = relation(all[i].p.ring, all[j].p.ring);
        if (r === "same" || r === "cross") clash(all[i], all[j]);
        const [kid, big] = r === "in" ? [all[i], all[j]] : r === "around" ? [all[j], all[i]] : [];
        if (kid && (!kid.up || big.size < kid.up.size)) kid.up = big;
      }
    }
    for (const x of all) {
      if (!x.up) continue;
      if (inHole(x, x.up)) continue;
      if (x.up.p.holes.some((h) => relation(x.p.ring, h) !== "apart")) clash(x, x.up);
      else x.up.p.subs.push(x.p.ring);
    }
    // Hai sàn con chồng nhau thì sàn mẹ trừ phần chung hai lần: con số của nó cũng không dùng được.
    for (const x of all) if (x.bad && x.up && x.up.p.subs.includes(x.p.ring)) x.up.t.cross = "cross";
    return tags;
  }

  /** Vùng sàn thành một điểm của tag. `a` chỉ để biết là có diện tích; con số thật do parts() tính. */
  const region = (ring, holes) => ({ bbox: bbox(ring), src: "region", ring, holes, a: area(ring) - holes.reduce((s, h) => s + area(h), 0) });

  /** Diện tích thật từng phần, mm² nguyên; `k` là số mm thật trên một point. net = out − các lỗ − các sàn khác nằm trong. */
  function parts(p, k) {
    const mm2 = (r) => Math.round(area(r) * k * k);
    const out = mm2(p.ring);
    const holes = p.holes.map(mm2);
    const subs = (p.subs || []).map(mm2);
    return { out, holes, subs, net: out - [...holes, ...subs].reduce((s, v) => s + v, 0) };
  }

  /** Điểm gần nhất nằm TRÊN CẠNH của các hình đã vẽ, trong bán kính r, hoặc null: để hai sàn kề nhau chung đúng một cạnh. */
  function onEdge(rings, x, y, r) {
    let best = null;
    for (const ring of rings) {
      for (const [a, b] of edges(ring)) {
        const q = foot(a, b, x, y);
        const d = len(q, [x, y]);
        if (d <= r) [best, r] = [q, d];
      }
    }
    return best;
  }

  const api = { signed, area, perimeter, bbox, simple, overlap, relation, place, refit, grab, reshape, nest, region, parts, onEdge, floorOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.TakeoffArea = api;
})();
