"use strict";

/**
 * Nabu PDF — hình học của ĐOẠN DẦM vẽ tay (thuần, không DOM). BI-155.
 *
 * Một đoạn = [x0, y0, x1, y1] theo point trên trang đang hiển thị, là một nhịp THÔNG THỦY: hai đầu nằm ở mặt cột, hoặc mặt dầm mà
 * nó gác vào. Người dùng bấm dọc theo một mép dầm (đầu nét chỉ có ở mép), nên app biết chiều dài mà KHÔNG biết thân dầm nằm bên nào
 * của đường đã bấm. Mọi phép so dưới đây phải đúng với cả hai khả năng; không chắc thì là lời nhắc, không phải lời từ chối.
 *
 * Nạp sau takeoff-area.js, trước takeoff-volume.js; chỉ công bố window.TakeoffLine (BI-14).
 */
(function () {
  const Area = (typeof window !== "undefined" && window.TakeoffArea) || (typeof require === "function" ? require("./takeoff-area.js") : null);

  const TOUCH = 20; // mm thật: hai đoạn nối đầu nhau chờm lên chừng này thì vẫn là nối đầu (lớp hoàn thiện, nét vẽ lệch)

  const len = (s) => Math.hypot(s[2] - s[0], s[3] - s[1]);
  const bbox = (s) => [Math.min(s[0], s[2]), Math.min(s[1], s[3]), Math.max(s[0], s[2]), Math.max(s[1], s[3])];
  /** Chiều dài thật, mm nguyên. Làm tròn MỘT lần ở đây; các phép nhân sau đó là chính xác. */
  const mm = (s, k) => Math.round(len(s) * k);
  const segment = (seg) => ({ bbox: bbox(seg), src: "line", seg });

  /** Tiết diện dầm "220x450" → { b, h } (rộng, cao), hoặc null: dầm tròn hay dầm khai bằng diện tích thì không tách được phần trong sàn. */
  function size(sec) {
    const m = /^(\d+)x(\d+)$/.exec(sec || "");
    return m ? { b: +m[1], h: +m[2] } : null;
  }

  /**
   * Đầu thứ hai của đoạn, sau khi bỏ độ lệch do bấm nhầm sang MÉP BÊN KIA của dầm: lệch không quá bề rộng dầm (`b`, point) thì kéo
   * thẳng theo phương ngang hoặc dọc. Nhịp 265 mm của dầm rộng 220 mà bấm chéo thì dài thành 344. Trả { at, moved } hoặc { why: "stub" }:
   * lệch cả hai phương trong một bề rộng dầm thì không biết dầm chạy hướng nào.
   */
  function straighten(from, to, b) {
    const dx = Math.abs(to[0] - from[0]);
    const dy = Math.abs(to[1] - from[1]);
    const off = Math.min(dx, dy);
    if (off < 1e-6 || off > b * 1.05) return { at: to, moved: false };
    if (Math.max(dx, dy) <= b * 1.05 && off > b * 0.05) return { why: "stub" };
    return { at: dx > dy ? [to[0], from[1], ...to.slice(2)] : [from[0], to[1], ...to.slice(2)], moved: off > 0.05 };
  }

  /** Khoảng của điểm (x, y) dọc theo và vuông góc với đoạn s, tính từ đầu thứ nhất. */
  function along(s, x, y) {
    const l = len(s);
    const [ux, uy] = [(s[2] - s[0]) / l, (s[3] - s[1]) / l];
    return [(x - s[0]) * ux + (y - s[1]) * uy, (y - s[1]) * ux - (x - s[0]) * uy];
  }

  /**
   * Quan hệ của hai đoạn dầm rộng ba, bb (mm), k là mm thật trên một point:
   *   "over"     nằm đè dọc theo nhau: chắc chắn tính hai lần
   *   "through"  đường này vượt qua đường kia: thân hai dầm đè nhau, dù mỗi thân nằm bên nào của đường đã bấm. Kể cả đầu dầm gác
   *              bấm lố sang mặt xa của dầm đỡ (lố 220 mm là thừa đúng một bề rộng dầm)
   *   "beside"   gần song song, sát trong một bề rộng dầm: có thể là hai mép của cùng một dầm
   *   ""         không đụng nhau (kể cả nối đầu, hay gác đúng vào mặt dầm kia)
   */
  function relation(a, ba, b, bb, k) {
    // Hai chiều cho kết quả khác nhau khi hai đoạn hơi lệch góc: lấy bên nặng hơn, để lúc vẽ và lúc đọc file nói cùng một điều.
    const both = [oneWay(a, ba, b, bb, k), oneWay(b, bb, a, ba, k)];
    return ["over", "through", "beside"].find((w) => both.includes(w)) || "";
  }
  function oneWay(a, ba, b, bb, k) {
    const p = along(a, b[0], b[1]);
    const q = along(a, b[2], b[3]);
    const la = len(a);
    const lb = len(b);
    const sin = Math.abs(p[1] - q[1]) / lb;
    const flat = sin <= 0.26; // dưới 15 độ: dầm xiên 5 m bấm chéo sang mép bên kia đã lệch 2,5 độ
    const lo = Math.max(0, Math.min(p[0], q[0]));
    const o = Math.min(la, Math.max(p[0], q[0])) - lo; // phần chờm nhau dọc theo a
    /** Trong phần chờm nhau, b cách đường của a không quá `d` mm trên bao nhiêu mm dài. */
    const close = (d) => {
      if (o <= 0) return 0;
      const slope = (q[1] - p[1]) / (q[0] - p[0]);
      const off = p[1] + (lo - p[0]) * slope;
      if (Math.abs(slope) < 1e-9) return Math.abs(off) * k <= d ? o * k : 0;
      const t = [(-d / k - off) / slope, (d / k - off) / slope].sort((x, y) => x - y);
      return Math.max(0, Math.min(o, t[1]) - Math.max(0, t[0])) * k;
    };
    if (flat && o * k > TOUCH + sin * Math.max(ba, bb) && close(0.6 * Math.min(ba, bb)) >= (o * k) / 2) return "over";
    const t = p[1] / (p[1] - q[1]); // không cắt nhau thì t nằm ngoài 0…1, `inside` tự loại
    const inside = (v, l) => Math.min(v, l - v) * k > TOUCH;
    if (inside(p[0] + t * (q[0] - p[0]), la) && inside(t * lb, lb)) return "through";
    return flat && close(1.1 * Math.max(ba, bb)) >= Math.min((Math.min(la, lb) * k) / 2, 600) ? "beside" : "";
  }

  /** Phần đoạn nằm trong khung chữ nhật, tính bằng point. */
  function within(s, box) {
    let t0 = 0;
    let t1 = 1;
    for (const i of [0, 1]) {
      const d = s[i + 2] - s[i];
      const [lo, hi] = [box[i] - s[i], box[i + 2] - s[i]];
      if (Math.abs(d) < 1e-9) {
        if (lo > 0 || hi < 0) return 0;
        continue;
      }
      t0 = Math.max(t0, Math.min(lo / d, hi / d));
      t1 = Math.min(t1, Math.max(lo / d, hi / d));
    }
    return Math.max(0, t1 - t0) * len(s);
  }

  /**
   * Dầm rộng `b` mm bấm theo đường `s` có chạy qua khung cột `box` không: đường đó đi qua khung, hoặc cả bề ngang cột nằm gọn trong một
   * bên thân dầm (dầm rộng hơn cột). Khung nới 5 mm vì file ghi khung tới 0,01 pt mà ghi đầu đoạn tới 0,001 pt: dầm biên bấm đúng theo
   * mặt cột đọc lại thì lệch ra ngoài vài phần nghìn point.
   */
  function hits(s, b, box, k) {
    const pad = 5 / k;
    if (within(s, [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad]) * k > 50) return true;
    const c = [[0, 1], [2, 1], [2, 3], [0, 3]].map(([i, j]) => along(s, box[i], box[j]));
    const [t, d] = [c.map((v) => v[0]), c.map((v) => v[1] * k)];
    if ((Math.min(len(s), Math.max(...t)) - Math.max(0, Math.min(...t))) * k <= 50) return false;
    return (Math.min(...d) >= -5 && Math.max(...d) <= b + 5) || (Math.max(...d) <= 5 && Math.min(...d) >= -b - 5);
  }

  /** Dầm ở tầng khai cao độ z thì chỉ gặp cột đi tới hoặc đi qua z. Không biết cao độ thì coi như có gặp. */
  function reaches(c, floor) {
    const l = floor && (c.levels || []).find((v) => Area.floorOf({ floor: v.name }) === floor);
    return !l || (Number(c.z0) * 1000 < l.z && l.z <= Math.round(Number(c.z1) * 1000));
  }

  /** Một đoạn sắp vẽ so với các tag dầm đã có trên trang của nó: { what, name } nặng nhất, hoặc null. */
  function meets(seg, base, page, k, tags) {
    const me = size(base.sec);
    let soft = null;
    for (const t of tags) {
      const w = t.kind === "beam" && t.page === page && size(t.sec);
      if (!w || !me || !nearFloor(base, t)) continue;
      for (const p of t.pts) {
        if (p.k && p.k !== k) continue; // ở vùng tỷ lệ khác: không cùng một hình vẽ
        const what = relation(seg, me.b, p.seg, w.b, k);
        if (what === "over") return { what, name: t.name };
        if (what && (!soft || what === "through")) soft = { what, name: t.name };
      }
    }
    return soft;
  }
  const nearFloor = (a, b) => !Area.floorOf(a) || !Area.floorOf(b) || Area.floorOf(a) === Area.floorOf(b);

  /**
   * Soi các tag dầm của cả file. Gắn vào từng tag dầm:
   *   cross  "" | "line" (chồng đoạn khác cùng tầng) | "lfloor" (chồng nhau mà đúng một bên khai tầng): không ra số
   *   hints  [{ what: "beside" | "through" | "column", name }]: vẫn ra số, nhưng phải nhắc người dùng xem lại
   * Cột chỉ xét cái đếm theo hình, có tính bê tông, nhập bằng hai cao độ và không tính đến đáy dầm: cột đó đã gồm phần nút, dầm vẽ
   * xuyên qua là tính hai lần. Cột đếm theo nhãn hay đặt tay thì app không biết khung cột nằm đâu.
   */
  function check(tags) {
    const beams = tags.filter((t) => t.kind === "beam");
    for (const t of beams) {
      t.cross = "";
      t.hints = [];
    }
    const hint = (t, what, o) => t.hints.some((h) => h.what === what && h.name === o.name) || t.hints.push({ what, name: o.name });
    const all = beams.flatMap((t) => (t.k > 0 && size(t.sec) ? t.pts.map((p) => ({ t, k: p.k || t.k, seg: p.seg, b: size(t.sec).b, floor: Area.floorOf(t) })) : []));
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const [x, y] = [all[i], all[j]];
        if (x.t.page !== y.t.page || x.k !== y.k || (x.floor !== y.floor && x.floor && y.floor)) continue;
        const what = relation(x.seg, x.b, y.seg, y.b, x.k);
        if (what === "over") {
          const why = x.floor === y.floor ? "line" : "lfloor";
          for (const o of [x, y]) o.t.cross = o.t.cross === "line" ? "line" : why;
        } else if (what) {
          hint(x.t, what, y.t);
          if (x.t !== y.t) hint(y.t, what, x.t);
        }
      }
    }
    for (const c of tags) {
      if (c.kind || !["sec", "shape"].includes(c.calc) || !c.z0 || !c.z1 || c.rule === "beam") continue;
      for (const x of all) if (x.t.page === c.page && reaches(c, x.floor) && c.pts.some((p) => p.src === "shape" && hits(x.seg, x.b, p.bbox, x.k))) hint(x.t, "column", c);
    }
    return tags;
  }

  const api = { len, mm, bbox, segment, size, straighten, relation, within, hits, meets, check };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.TakeoffLine = api;
})();
