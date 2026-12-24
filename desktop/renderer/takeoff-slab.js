"use strict";

/**
 * Nabu PDF — vẽ bao sàn bằng chuột trong thẻ "Đã lưu" (nửa DOM). BI-154.
 *
 * Khai mã, tầng, chiều dày TRƯỚC rồi mới vẽ. Bấm từng góc, bấm lại góc đầu (hoặc Enter) để khép. Hình khép nằm trong sàn đang vẽ
 * là một LỖ, nằm ngoài là một vùng nữa. Mọi thứ là bản nháp cho tới khi bấm Xong: cả lượt vẽ là một lần ghi, một bước Ctrl+Z.
 * Hình tự cắt, hoặc chồng một phần lên hình khác, thì không cho khép: lúc đó người dùng còn nhớ mình vừa bấm sai ở đâu.
 *
 * Trạng thái là `tg.area` của takeoff-tags.js, để endModes(), khóa nút và Lưu file nhìn thấy nó như mọi bản nháp khác.
 * Hình học ở takeoff-area.js. Nạp trước takeoff-tags.js; chỉ công bố window.TakeoffSlab (BI-14).
 */
(function () {
  const Area = window.TakeoffArea;
  const Vol = window.TakeoffVolume;
  const Core = window.TakeoffCore;
  const $ = (id) => document.getElementById(id);
  const tr = (vi, params) => (window.t ? window.t(vi, params) : vi);
  const NS = "http://www.w3.org/2000/svg";

  function svg(name, attrs, title) {
    const n = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (title) n.appendChild(document.createElementNS(NS, "title")).textContent = title;
    return n;
  }
  const path = (rings) => rings.map((r) => "M" + r.map((p) => p[0] + " " + p[1]).join("L") + "Z").join("");

  /** host = { ctx, tg, load, mutate, put, refuse, done, sep, endModes, loadEnds } của takeoff-tags.js. */
  function create(host) {
    const { ctx, tg, refuse, sep } = host;
    const redraw = () => (ctx.drawAll(), ctx.sync());

    /** Tag đang vẽ tiếp: cùng mã, tầng, chiều dày trên trang này. */
    const origin = (a) => tg.tags.find((t) => Core.sameTag({ ...a.base, page: a.page }, t)) || null;

    function toPage(a, page) {
      a.page = page;
      const t = origin(a);
      a.regions = a.first = t ? t.pts.map((p) => ({ ring: p.ring, holes: p.holes })) : [];
    }

    /** `page` có giá trị khi vẽ thêm vào một tag có sẵn: khi đó không được nhảy sang trang khác. */
    async function start(base, page) {
      if (tg.busy || !ctx.canRun()) return;
      if (!(await host.load()) || tg.error || tg.busy) return refuse("Không đọc được tag trong file này.");
      host.endModes();
      const a = (tg.area = { base, fixed: !!page, page: 0, ring: [], regions: [], steps: [], ends: null, why: "" });
      toPage(a, page || currentPageIndex() + 1);
      $("viewer").classList.add("capture-mode");
      ctx.drawAll();
      await host.loadEnds(a);
    }

    function startNew() {
      const name = $("tg-s-name").value.trim();
      const h = Vol.parseLen($("tg-s-h").value);
      if (!name) return $("tg-s-name").focus(), refuse("Gõ mã sàn trước đã, ví dụ S1.");
      if (!h || !Vol.okDepth("s", Number(h))) return $("tg-s-h").focus(), refuse("Chiều dày sàn tính bằng mm, từ 50 đến 3000, ví dụ 120.");
      return start({ kind: "slab", name, size: "", cat: tr("Sàn"), floor: $("tg-s-floor").value.trim(), zone: "", mat: "", note: "", sched: null, calc: "shape", sec: "", unit: "", h, z0: "", z1: "" });
    }

    const keep = (a) => a.steps.push({ ring: a.ring, regions: a.regions });

    function undo() {
      const a = tg.busy ? null : tg.area; // đang ghi mà lùi thì ghi một đằng, hiện một nẻo
      const last = a && a.steps.pop();
      if (!last) return;
      a.ring = last.ring;
      a.regions = last.regions;
      redraw();
    }

    /** Các đường bao và lỗ đã có trên trang, để hai sàn kề nhau chung đúng một cạnh. */
    const drawn = (a) => {
      const own = origin(a);
      return [...tg.tags.filter((t) => t.kind === "slab" && t.page === a.page && t !== own).flatMap((t) => t.pts), ...a.regions].flatMap((r) => [r.ring, ...r.holes]);
    };

    /** Cú bấm ở (x, y) sẽ rơi vào đâu: { at, close | loose | many }. Cùng một hàm cho lúc rê chuột và lúc bấm. */
    function aim(a, x, y) {
      const s = state.scale;
      if (a.ring.length >= 3 && Math.hypot(a.ring[0][0] - x, a.ring[0][1] - y) <= Math.min(8, 6 / s)) return { at: a.ring[0], close: true };
      const r = Math.min(8, 12 / s);
      const rings = drawn(a);
      const hit = Vol.snap([...a.ends, ...[...rings, a.ring].flat().flatMap((p) => [p[0], p[1]])], x, y, r, 1 / s);
      if (hit === "many") return { at: [x, y], many: true };
      const at = hit || Area.onEdge(rings, x, y, r);
      return at ? { at } : { at: [x, y, 1], loose: true }; // số thứ ba: điểm bấm tay
    }

    async function click(page, x, y) {
      const a = tg.area;
      if (page !== a.page) {
        if (a.fixed || a.steps.length) return toast(tr("Đang vẽ sàn ở trang {p}, hãy bấm trên trang đó.", { p: a.page }), "bad");
        toPage(a, page);
        ctx.drawAll();
        await host.loadEnds(a);
        if (tg.area !== a || a.page !== page) return;
      }
      if (!a.ends) return; // chưa đọc xong nét vẽ thì cú bấm này không bắt được điểm
      const to = aim(a, x, y);
      if (to.many) return toast(tr("Chỗ này có nhiều đầu nét sát nhau. Hãy phóng to rồi bấm lại để không bắt nhầm."), "bad");
      if (to.close) return close();
      const last = a.ring[a.ring.length - 1];
      if (last && Math.hypot(last[0] - to.at[0], last[1] - to.at[1]) < 0.1) return; // bấm đúp
      keep(a);
      a.ring = [...a.ring, to.at];
      redraw();
    }

    const BAD = {
      cross: "Hình này chồng một phần lên hình đã vẽ. Hãy lùi lại và bắt đúng cạnh chung.",
      around: "Hình này bao trùm một hình đã vẽ. Hãy vẽ sàn lớn trước, rồi mới vẽ lỗ hoặc sàn nhỏ bên trong.",
      same: "Hình này trùng với hình đã vẽ.",
    };

    /** Khép hình. Không khép được thì mọi góc còn nguyên để người dùng lùi lại và sửa. */
    function close() {
      const a = tg.area;
      if (tg.busy) return false;
      const ring = a.ring.map((p) => [p[0], p[1]]);
      if (ring.length < 3) return refuse("Cần ít nhất ba góc.");
      if (!Area.simple(ring)) return refuse("Đường bao tự cắt hoặc tự chạm. Hãy lùi lại (Ctrl+Z) và bấm các góc lần lượt đi vòng quanh.");
      const to = Area.place(ring, a.regions);
      if (to.why) return refuse(BAD[to.why]);
      const next = to.region ? [...a.regions, { ring, holes: [] }] : a.regions.map((r, i) => (i === to.hole ? { ring: r.ring, holes: [...r.holes, ring] } : r));
      const foe = clash(a, next);
      if (foe) {
        toast(tr("Hình này chồng một phần lên sàn {name} cùng tầng. Hãy lùi lại và bắt đúng cạnh chung.", { name: foe }), "bad");
        return false;
      }
      keep(a);
      a.ring = [];
      a.regions = next;
      redraw();
      const m = mm2(a, ring);
      toast((to.region ? tr("Đã khép đường bao.") : tr("Đã trừ lỗ.")) + (m ? " " + m : ""), "good");
      return true;
    }

    const asTag = (a, regions) => ({ ...a.base, page: a.page, pts: regions.map((r) => Area.region(r.ring, r.holes)) });

    /** Tên sàn khác mà `regions` làm cho chồng nhau, so với trước khi khép hình. */
    function clash(a, regions) {
      const own = origin(a);
      const others = tg.tags.filter((t) => t.kind === "slab" && t !== own);
      const crossed = (regs) => new Set(Area.nest([...others.map((t) => ({ ...t, pts: t.pts.map((p) => ({ ...p })) })), asTag(a, regs)]).filter((t) => t.cross === "cross").map((t) => t.id || ""));
      const was = crossed(a.regions);
      const now = [...crossed(regions)].filter((id) => !was.has(id));
      const t = others.find((o) => now.includes(o.id));
      return t ? t.name : now.length ? a.base.name : null;
    }

    const scale = (a) => (tg.scales.find((s) => s.page === a.page && s.ok) || {}).k;
    const m2 = (v) => Vol.m3Text(Math.round(v / 1000), sep()); // mm² → m², đúng ba số lẻ
    const mm2 = (a, ring) => (scale(a) ? m2(Area.area(ring) * scale(a) ** 2) + " m²" : "");
    /** Luôn đủ ba số lẻ, như diện tích (m3Text viết phần nghìn bất kỳ). */
    const metres = (a, pt) => Vol.m3Text(Math.round(pt * scale(a)), sep()) + " m";

    /** Ghi bản nháp. false = còn dở, nơi gọi (kể cả Lưu file) phải dừng. */
    async function commit() {
      const a = tg.area;
      if (!a.ring.length && a.regions === a.first) return stop(), true; // chưa vẽ gì, hoặc đã bỏ hết
      if (a.ring.length) return refuse("Hình đang vẽ chưa khép. Bấm vào góc đầu tiên để khép, hoặc Ctrl+Z để lùi.");
      const own = origin(a);
      const tag = own ? { ...own, pts: asTag(a, a.regions).pts } : { color: Core.pickColor(a.base.name, tg.tags), ...asTag(a, a.regions) };
      let id = null;
      const ok = await host.mutate(async (doc, trash, touch) => {
        id = await host.put(doc, own && own.id, tag, trash, touch);
      });
      if (!ok) return false;
      tg.sel = new Set([id]);
      tg.form = "";
      stop();
      host.done(tr("Đã ghi sàn {name}. Nhớ lưu file PDF (Ctrl+S).", { name: a.base.name }));
      return true;
    }

    function stop() {
      host.endModes();
      redraw();
    }

    async function cancel() {
      const a = tg.area;
      if (a.steps.length && !(await uiConfirm(tr("Bỏ phần sàn vừa vẽ?"), { okText: tr("Bỏ"), cancelText: tr("Vẽ tiếp") }))) return;
      if (tg.area === a) stop();
    }

    /** Enter: khép hình đang vẽ, hoặc xong. Esc: bỏ hình đang vẽ dở (lấy lại được bằng Ctrl+Z), hoặc xong. */
    const enter = () => (tg.area.ring.length ? close() : host.finish());
    function escape() {
      const a = tg.area;
      if (tg.busy || !a.ring.length) return host.finish();
      keep(a);
      a.ring = [];
      redraw();
    }

    // ---- hiện ------------------------------------------------------------------------------------

    function status() {
      const a = tg.area;
      if (!a.ends) return tr("Đang đọc nét vẽ của trang {p}…", { p: a.page });
      const n = a.ring.length;
      const say = n
        ? n < 3 ? tr("Bấm góc kế tiếp, đi vòng quanh. Ctrl+Z: lùi một bước.") : tr("Bấm góc kế tiếp; bấm lại góc đầu hoặc Enter để khép hình.")
        : a.regions.length ? tr("Vẽ một hình trong sàn để trừ lỗ, ngoài sàn để thêm vùng. Hết thì bấm Xong.") : tr("Trang {p}: bấm từng góc của đường bao sàn {name}.", { p: a.page, name: a.base.name });
      return [a.why, say].filter(Boolean).join(" ");
    }

    function numbers(a) {
      const out = [];
      if (!scale(a)) out.push(tr("Trang này chưa đặt tỷ lệ: vẽ được, nhưng chưa ra m² và m³."));
      else {
        const n = a.ring.length;
        if (n > 1) out.push(tr("Cạnh vừa vẽ: {v}", { v: metres(a, Math.hypot(a.ring[n - 1][0] - a.ring[n - 2][0], a.ring[n - 1][1] - a.ring[n - 2][1])) }));
        out.push(...regionText(a.regions, scale(a)));
      }
      const loose = a.ring.filter((p) => p[2]).length;
      if (loose) out.push(tr("{n} điểm không bắt được vào nét vẽ (màu cam).", { n: loose }));
      return out.join("\n");
    }

    /** Cách ra diện tích, từng vùng: đủ để bấm máy tính lại và đối chiếu bảng bóc tay. */
    function regionText(regions, k) {
      return regions.map((r, i) => {
        const p = Area.parts(r, k);
        const cut = [...p.holes.map((v) => tr("lỗ {v}", { v: m2(v) })), ...p.subs.map((v) => tr("sàn khác {v}", { v: m2(v) }))];
        return (regions.length > 1 ? tr("Vùng {n}: ", { n: i + 1 }) : "") + tr("bao {a} m², chu vi {p} m", { a: m2(p.out), p: Vol.m3Text(Math.round(Area.perimeter(r.ring) * k), sep()) }) +
          (cut.length ? "; " + tr("trừ {list}", { list: cut.join(", ") }) + " = " + m2(p.net) + " m²" : "");
      });
    }

    function render(lock) {
      const a = tg.area;
      $("tg-area").hidden = !a;
      $("tg-slab").hidden = !!a || !!tg.draft;
      for (const id of ["tg-s-name", "tg-s-floor", "tg-s-h", "tg-s-go"]) $(id).disabled = lock;
      if (!a) return;
      $("tg-area-title").textContent = [a.base.name, a.base.floor, tr("dày {h} mm", { h: a.base.h || "?" }), tr("tr. {p}", { p: a.page })].filter(Boolean).join(" · ");
      $("tg-area-out").textContent = numbers(a);
      $("tg-area-close").disabled = tg.busy || a.ring.length < 3;
      $("tg-area-undo").disabled = tg.busy || !a.steps.length;
      $("tg-area-done").disabled = $("tg-area-cancel").disabled = tg.busy;
    }

    /** Vẽ vào lớp sáng: chỉ NÉT của sàn bắt chuột, để cột và tag nằm trong lòng sàn vẫn bấm được. */
    function layer(p, root, s) {
      const a = tg.area && tg.area.page === p ? tg.area : null;
      const tags = tg.tags.filter((t) => t.page === p && t.kind === "slab");
      if (!a && !tags.length) return;
      const g = svg("svg", { class: "tk-svg", viewBox: `0 0 ${parseFloat(root.style.width) / s} ${parseFloat(root.style.height) / s}`, preserveAspectRatio: "none" });
      const own = a && origin(a);
      for (const t of tags) {
        if (t === own) continue;
        t.pts.forEach((r, k) => {
          const cur = !tg.area && tg.cur && tg.cur.id === t.id && tg.cur.k === k;
          const n = svg("path", { class: "tk-area" + (cur ? " current" : "") + (tg.area ? " still" : tg.sel.has(t.id) ? " sel" : ""), d: path([r.ring, ...r.holes]) }, `${t.name} (${k + 1}/${t.pts.length})`);
          n.dataset.tag = t.id;
          n.dataset.k = k;
          n.style.setProperty("--tag", t.color);
          g.appendChild(n);
        });
      }
      if (a) {
        for (const r of a.regions) g.appendChild(svg("path", { class: "tk-area new", "fill-rule": "evenodd", d: path([r.ring, ...r.holes]) }));
        if (a.ring.length) {
          g.appendChild(svg("polyline", { class: "tk-line", points: a.ring.map((q) => q[0] + "," + q[1]).join(" ") }));
          g.appendChild(svg("line", { class: "tk-line tk-rubber", x1: 0, y1: 0, x2: 0, y2: 0, visibility: "hidden" }));
        }
      }
      root.appendChild(g);
      if (!a) return;
      for (const [i, q] of a.ring.entries()) root.appendChild(dot(q, s, (q[2] ? " loose" : "") + (i ? "" : " first")));
      const at = dot([0, 0], s, " aim");
      at.hidden = true;
      root.appendChild(at);
    }

    function dot(q, s, cls) {
      const n = document.createElement("div");
      n.className = "tk-pt" + cls;
      n.style.cssText = `left:${q[0] * s}px;top:${q[1] * s}px`;
      return n;
    }

    /** Rê chuột: hiện trước đúng điểm sẽ được bắt, và cạnh sắp có. */
    function hover(e) {
      const a = tg.area;
      if (!a || !a.ends || tg.busy) return;
      const m = state.pageMetas && state.pageMetas[a.page - 1];
      const root = m && m.wrap && m.wrap.querySelector(".tk-layer");
      const at = root && root.querySelector(".tk-pt.aim");
      if (!at) return;
      const box = m.canvas.getBoundingClientRect();
      const s = state.scale;
      const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
      const rubber = root.querySelector(".tk-rubber");
      at.hidden = !inside;
      if (rubber) rubber.setAttribute("visibility", inside ? "visible" : "hidden");
      if (!inside) return;
      const to = aim(a, (e.clientX - box.left) / s, (e.clientY - box.top) / s);
      const q = Number(root.dataset.pscale) || s; // lớp đang kéo giãn theo số này khi zoom chưa vẽ lại xong
      at.style.left = to.at[0] * q + "px";
      at.style.top = to.at[1] * q + "px";
      at.classList.toggle("loose", !!(to.loose || to.many));
      at.classList.toggle("close", !!to.close);
      if (!rubber) return;
      const last = a.ring[a.ring.length - 1];
      for (const [k, v] of [["x1", last[0]], ["y1", last[1]], ["x2", to.at[0]], ["y2", to.at[1]]]) rubber.setAttribute(k, v);
    }
    window.addEventListener("mousemove", hover);

    $("tg-s-go").onclick = startNew;
    for (const id of ["tg-s-name", "tg-s-floor", "tg-s-h"]) {
      $(id).addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        e.stopPropagation();
        startNew();
      });
    }
    $("tg-area-close").onclick = () => tg.area && close();
    $("tg-area-undo").onclick = undo;
    $("tg-area-done").onclick = () => host.finish();
    $("tg-area-cancel").onclick = () => tg.area && cancel();

    return { start, click, undo, commit, enter, escape, status, render, layer, regionText, count: () => (tg.area ? tg.area.steps.length : 0) };
  }

  window.TakeoffSlab = { create };
})();
