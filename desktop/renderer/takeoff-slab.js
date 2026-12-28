"use strict";

/**
 * Nabu PDF — vẽ bao sàn, đoạn dầm, vách và tường xây bằng chuột trong thẻ "Đã lưu" (nửa DOM). BI-154, BI-155, BI-156, BI-157.
 *
 * Khai mã, tầng, chiều dày TRƯỚC rồi mới vẽ. Bấm từng góc, bấm lại góc đầu (hoặc Enter) để khép. Hình khép nằm trong sàn đang vẽ
 * là một LỖ, nằm ngoài là một vùng nữa. Mọi thứ là bản nháp cho tới khi bấm Xong: cả lượt vẽ là một lần ghi, một bước Ctrl+Z.
 * Hình tự cắt, hoặc chồng một phần lên hình khác, thì không cho khép: lúc đó người dùng còn nhớ mình vừa bấm sai ở đâu.
 *
 * SỬA GÓC (`a.edit`): cũng là bản nháp đó, nạp sẵn các vùng của một sàn đã ghi. Bấm một góc là cầm nó (`a.pick`), bấm lần nữa là đặt xuống;
 * bấm lên cạnh là thêm góc. Mỗi lần đặt đều soi lại hình như lúc khép, sai thì không nhận và góc còn trên tay.
 *
 * DẦM (`base.kind === "beam"`): mỗi nhịp là hai cú bấm dọc theo một mép dầm, từ mặt cột tới mặt cột; bấm xong đầu thứ hai là xong một
 * đoạn. Phải đặt tỷ lệ trang trước: bấm nhầm sang mép bên kia, hay chồng lên dầm đã vẽ, chỉ nhận ra được khi biết bề rộng thật.
 *
 * VÁCH (`base.kind === "wall"`): bấm từng điểm dọc một mép vách; bấm lại điểm cuối là hết đoạn, bấm lại điểm đầu là vách khép kín
 * (`shut`); cú bấm sau đó, vào mép bên kia, nói thân vách nằm bên nào. Biết thân vách rồi thì vách đè lên vách khác là từ chối ngay.
 *
 * TƯỜNG XÂY (`base.kind === "brick"`) vẽ y như vách, chỉ khác những gì phải khai trước; mọi nhánh isWall() ở đây là của cả hai.
 *
 * Trạng thái là `tg.area` của takeoff-tags.js, để endModes(), khóa nút và Lưu file nhìn thấy nó như mọi bản nháp khác.
 * Hình học ở takeoff-area.js, takeoff-line.js và takeoff-wall.js. Nạp trước takeoff-tags.js; chỉ công bố window.TakeoffSlab (BI-14).
 */
(function () {
  const Area = window.TakeoffArea;
  const Line = window.TakeoffLine;
  const Wall = window.TakeoffWall;
  const Vol = window.TakeoffVolume;
  const Core = window.TakeoffCore;
  const $ = (id) => document.getElementById(id);
  const tr = (vi, params) => (window.t ? window.t(vi, params) : vi);
  const NS = "http://www.w3.org/2000/svg";
  const WALL_IDS = ["name", "th", "floor", "zone", "z0", "z1", "h"].flatMap((f) => ["tg-w-" + f, "tg-x-" + f]).concat("tg-x-mat", "tg-x-s");

  function svg(name, attrs, title) {
    const n = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (title) n.appendChild(document.createElementNS(NS, "title")).textContent = title;
    return n;
  }
  /** `t` = { th, k } của vách: có tỷ lệ thì vẽ cả thân vách, chưa có thì chỉ vẽ đường đã bấm. */
  function outline(p, t) {
    if (!p.path) return p.seg ? `M${p.seg[0]} ${p.seg[1]}L${p.seg[2]} ${p.seg[3]}` : path([p.ring, ...p.holes]);
    const g = t.k > 0 && Wall.body(p, t.th / (p.k || t.k));
    return g ? path([g.ring, ...g.holes]) : path([p.path]).slice(0, p.closed ? undefined : -1);
  }
  const path = (rings) => rings.map((r) => "M" + r.map((p) => p[0] + " " + p[1]).join("L") + "Z").join("");

  /** host = { ctx, tg, load, mutate, put, refuse, done, sep, endModes, loadEnds } của takeoff-tags.js. */
  function create(host) {
    const { ctx, tg, refuse, sep } = host;
    const redraw = () => (ctx.drawAll(), ctx.sync());
    const scalesOf = (page) => tg.scales.filter((s) => s.page === page);
    const zoned = (a) => scalesOf(a.page).some((s) => s.box);
    /** Tỷ lệ của một đường đang vẽ (cả đường, không chỉ điểm đầu); chưa có điểm nào thì của trang. Các hình đã khép thì đọc p.k do asTag() gắn. */
    const scaleOn = (a, ring, closed) => {
      const path = (ring.length ? ring : [[-1e9, -1e9]]).map((p) => [p[0], p[1]]);
      return Vol.scaleFor(scalesOf(a.page), { path, closed, bbox: Area.bbox(path) });
    };
    const scale = (a) => scaleOn(a, a.ring).k;

    const isBeam = (a) => a.base.kind === "beam";
    const isWall = (a) => Wall.is(a.base);
    const what = (a) => tr(a.base.kind === "brick" ? "tường" : "vách");
    const deny = (vi, params) => (toast(tr(vi, params), "bad"), false);
    /** Dầm, vách phải biết bề rộng thật mới soi được cú bấm lệch mép và chỗ đè nhau, nên cần tỷ lệ trước khi vẽ. */
    const noScale = (a, page) => (isBeam(a) || isWall(a)) && !scalesOf(page).some((s) => s.ok);
    const askScale = (p) => toast(tr("Trang {p} chưa có tỷ lệ. Hãy đặt tỷ lệ trang trước khi đo dầm, vách, tường.", { p }), "bad");
    /** Lớp nét CAD người dùng chọn cho từng loại, nhớ trong phiên. Trang không có lớp đó thì bắt mọi nét như cũ. Đo trên mặt bằng kiến trúc
     *  thật, bấm lệch tới 3 px ở mức 300%: bắt mọi nét thì 44–47% trúng góc tường, 10–11% bắt nhầm điểm cách hơn 20 mm; chỉ lớp tường thì
     *  95–98% và dưới 1% (đầu nét gạch chéo nằm dày trên mép tường). */
    const chosen = {};
    const picked = (a) => (a.layers || []).find((l) => l.name === chosen[a.base.kind]) || null;
    const endsOf = (a) => (picked(a) || a).ends;
    const linesOf = (a) => (picked(a) || a).lines;
    /** Tag đang vẽ tiếp: cùng mã, tầng, kích thước trên trang này. */
    const origin = (a) => (a.edit ? tg.tags.find((t) => t.id === a.base.id) : tg.tags.find((t) => Core.sameTag({ ...a.base, page: a.page }, t))) || null;

    function toPage(a, page) {
      a.page = page;
      const t = origin(a);
      a.regions = a.first = t ? t.pts.map((p) => (p.path ? { path: p.path, closed: p.closed, side: p.side } : p.seg ? { seg: p.seg } : { ring: p.ring, holes: p.holes })).map((r, i) => (t.pts[i].was ? { ...r, was: t.pts[i].was } : r)) : [];
    }

    /** `page` có giá trị khi vẽ thêm vào một tag có sẵn: khi đó không được nhảy sang trang khác. */
    async function start(base, page, edit) {
      if (tg.busy || !ctx.canRun()) return;
      if (!(await host.load()) || tg.error || tg.busy) return refuse("Không đọc được tag trong file này.");
      const at = page || currentPageIndex() + 1;
      if (noScale({ base }, at)) {
        $("tg-scale").open = true;
        askScale(at);
        return false;
      }
      if (base.kind === "beam" && !Line.size(base.sec)) return refuse("Dầm này chưa có tiết diện dạng rộng x cao. Hãy nhập tiết diện rồi vẽ thêm nhịp.");
      if (Wall.is(base) && !base.th) return refuse("Chưa có bề dày. Hãy nhập bề dày rồi vẽ thêm đoạn.");
      host.endModes();
      const a = (tg.area = { base, edit: !!edit, pick: null, fixed: !!page, page: 0, ring: [], shut: "", regions: [], steps: [], ends: null, why: "" });
      toPage(a, at);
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

    /** Chiều dày sàn của một tầng, nếu file đã khai: ở cao độ tầng, hoặc ở các sàn đã vẽ cho tầng đó khi chúng cùng dày. */
    function slabOf(floor) {
      const key = Area.floorOf({ floor });
      if (!key) return "";
      const l = tg.set.levels.find((x) => Area.floorOf({ floor: x.name }) === key);
      if (l && l.s != null) return String(l.s);
      const seen = new Set(tg.tags.filter((t) => t.kind === "slab" && Area.floorOf(t) === key).map((t) => t.h));
      return seen.size === 1 ? [...seen][0] : "";
    }

    function startBeam() {
      const name = $("tg-b-name").value.trim();
      const sec = Vol.parseSec($("tg-b-sec").value);
      const w = Line.size(sec);
      if (!name) return $("tg-b-name").focus(), refuse("Gõ mã dầm trước đã, ví dụ D2-1.");
      if (!w) {
        $("tg-b-sec").focus();
        const mm = Vol.secFromLabel($("tg-b-sec").value);
        if (!Line.size(mm)) return refuse("Tiết diện dầm tính bằng mm, rộng x cao, ví dụ 220x450.");
        toast(tr("Tiết diện tính bằng mm. Nếu {a} là cm thì gõ {b}.", { a: $("tg-b-sec").value.trim(), b: mm }), "bad");
        return false;
      }
      const s = Vol.parseSlab($("tg-b-s").value);
      if (!s) return $("tg-b-s").focus(), refuse("Gõ chiều dày sàn trên dầm, tính bằng mm, từ 50 đến 3000, ví dụ 120. Dầm không nằm dưới sàn thì gõ 0.");
      if (Number(s) >= w.h) return $("tg-b-s").focus(), refuse("Chiều dày sàn phải nhỏ hơn chiều cao dầm.");
      return start({ kind: "beam", name, size: "", cat: tr("Dầm"), floor: $("tg-b-floor").value.trim(), zone: "", mat: "", note: "", sched: null, calc: "len", sec, unit: "", h: "", z0: "", z1: "", s });
    }

    /** Vách đứng trên sàn tầng này, tới tầng kế trên: hai cao độ lấy từ bảng cao độ tầng, nếu đã khai cả hai. */
    function spanOf(floor) {
      const key = Area.floorOf({ floor });
      const i = key ? tg.set.levels.findIndex((x) => Area.floorOf({ floor: x.name }) === key) : -1;
      const z = i >= 0 && i + 1 < tg.set.levels.length ? [tg.set.levels[i].z, tg.set.levels[i + 1].z] : null;
      return z ? z.map((v) => Vol.levelText(v).replace(".", sep())) : ["", ""];
    }

    // Hai cao độ do app điền theo tầng: đổi tầng thì điền lại, gõ tay ô nào thì từ đó để yên. Gõ thẳng chiều cao thì bỏ số app đã điền. Lúc bấm
    // Vẽ cũng điền lại: bảng cao độ tầng, hay cả tài liệu, có thể đã đổi từ lần điền trước.
    function autoLevels(pre) {
      const [z0, z1, h, floor] = ["z0", "z1", "h", "floor"].map((f) => $(pre + f));
      let zs = "";
      const now = () => z0.value.trim() + "|" + z1.value.trim();
      const fill = (v) => ([z0.value, z1.value] = v, (zs = now()));
      const auto = () => !h.value.trim() && (now() === "|" || now() === zs) && fill(spanOf(floor.value));
      floor.addEventListener("change", auto);
      h.addEventListener("input", () => now() === zs && fill(["", ""]));
      return auto;
    }
    const zAuto = { "tg-w-": autoLevels("tg-w-"), "tg-x-": autoLevels("tg-x-") };

    /** Dầm, sàn đã khai cho tầng ngay trên: chỉ là gợi ý để chọn. App không biết tường này nằm dưới dầm hay dưới sàn nên không tự điền. */
    function hintOver() {
      const key = Area.floorOf({ floor: $("tg-x-floor").value });
      const i = key ? tg.set.levels.findIndex((x) => Area.floorOf({ floor: x.name }) === key) : -1;
      const up = (i >= 0 && tg.set.levels[i + 1]) || {};
      $("tg-x-over").textContent = "";
      for (const [v, say] of [[up.d, "dầm"], [up.s, "sàn"]]) {
        if (v == null) continue;
        const o = document.createElement("option");
        o.value = v;
        o.label = tr(say) + " " + v;
        $("tg-x-over").appendChild(o);
      }
    }

    function startWall(kind) {
      const brick = kind === "brick";
      const pre = brick ? "tg-x-" : "tg-w-";
      zAuto[pre]();
      const val = (f) => $(pre + f).value.trim();
      const at = (f, vi) => ($(pre + f).focus(), refuse(vi));
      const name = val("name");
      const th = Vol.PARSE.th(val("th"));
      const [z0, z1] = ["z0", "z1"].map((f) => Vol.parseLevel(val(f)));
      const h = Vol.parseLen(val("h"));
      if (!name) return at("name", brick ? "Gõ mã tường trước đã, ví dụ T220." : "Gõ mã vách trước đã, ví dụ V1.");
      if (!th) return at("th", "Bề dày tính bằng mm, từ 50 đến 3000, ví dụ 200.");
      if (z0 === undefined || z1 === undefined) return at(z0 === undefined ? "z0" : "z1", "Cao độ tính bằng mét, tối đa 3 số lẻ, ví dụ -0,700 hoặc +3,600. Từ 100 m trở lên phải ghi đủ số lẻ, ví dụ 125,000.");
      if (h === undefined) return at("h", "Chiều cao tính bằng mm, số nguyên, ví dụ 700.");
      const got = Vol.height({ h, z0, z1 });
      if (got.why) {
        $(pre + "z0").focus();
        return deny("Chưa rõ {what} cao bao nhiêu: {why}.", { what: tr(brick ? "tường" : "vách"), why: Core.whyText(got.why, tr) });
      }
      const s = brick ? Vol.parseSlab(val("s")) : "";
      if (s === undefined || (brick && !s && z0 && z1)) return at("s", "Gõ chiều cao dầm hoặc chiều dày sàn ngay trên tường, tính bằng mm, từ 50 đến 3000, ví dụ 450 hoặc 120. Tường không chạm dầm, sàn thì gõ 0.");
      if (Number(s) >= got.h) return at("s", "Dầm hoặc sàn phía trên phải thấp hơn chiều cao tường.");
      return start({ kind, name, size: "", cat: tr(brick ? "Tường xây" : "Vách"), floor: val("floor"), zone: val("zone"), mat: brick ? val("mat") : "", note: "", sched: null, calc: "len", sec: "", unit: "", h, z0, z1, s, th, doors: "", ...(brick ? { conc: "" } : null) });
    }

    const keep = (a) => a.steps.push({ ring: a.ring, regions: a.regions, shut: a.shut });

    function undo() {
      const a = tg.busy ? null : tg.area; // đang ghi mà lùi thì ghi một đằng, hiện một nẻo
      if (a && a.pick) return (a.pick = null), redraw();
      const last = a && a.steps.pop();
      if (!last) return;
      a.ring = last.ring;
      a.regions = last.regions;
      a.shut = last.shut;
      redraw();
    }

    /** Các đường bao và lỗ đã có trên trang, để hai sàn kề nhau chung đúng một cạnh. */
    const drawn = (a) => {
      const own = origin(a);
      const line = (p) => (p.path ? [p.path] : p.ring ? [p.ring, ...p.holes] : p.seg ? [[p.seg.slice(0, 2), p.seg.slice(2)]] : []);
      if (isBeam(a) || isWall(a)) return [...tg.tags.filter((t) => t.page === a.page && t !== own).flatMap((t) => t.pts), ...a.regions].flatMap(line);
      return [...tg.tags.filter((t) => t.kind === "slab" && t.page === a.page && t !== own).flatMap((t) => t.pts), ...a.regions].flatMap((r) => [r.ring, ...r.holes]);
    };

    /** Cú bấm ở (x, y) sẽ rơi vào đâu: { at, close | loose | many | moved | stub }. Cùng một hàm cho lúc rê chuột và lúc bấm.
     *  `raw` (giữ Shift): không kéo thẳng. Dầm xiên ngắn hay dầm bẹt cũng lệch dưới một bề rộng dầm, app không phân biệt được. */
    function aim(a, x, y, raw) {
      const s = state.scale;
      if (isWall(a)) return aimWall(a, x, y, raw);
      if (a.edit) return aimCorner(a, x, y);
      if (a.ring.length >= 3 && Math.hypot(a.ring[0][0] - x, a.ring[0][1] - y) <= Math.min(8, 6 / s)) return { at: a.ring[0], close: true };
      const r = Math.min(8, 12 / s);
      const rings = drawn(a);
      const hit = Vol.snap([...endsOf(a), ...[...rings, a.ring].flat().flatMap((p) => [p[0], p[1]])], x, y, r, 1 / s, linesOf(a));
      if (hit === "many") return { at: [x, y], many: true };
      // Với dầm thì không bắt vào giữa cạnh sàn: điểm đó nằm đúng trên mép dầm nhưng ở chỗ bất kỳ dọc theo nhịp.
      const at = hit || (isBeam(a) ? null : Area.onEdge(rings, x, y, r));
      const to = at ? { at } : { at: [x, y, 1], loose: true }; // số thứ ba: điểm bấm tay
      if (raw || !isBeam(a) || !a.ring.length) return to;
      const fit = Line.straighten(a.ring[0], to.at, Line.size(a.base.sec).b / scale(a));
      return fit.why ? { ...to, stub: true } : { ...to, at: fit.at, moved: fit.moved };
    }

    /** Như aim(), lúc sửa góc: chưa cầm góc nào thì tìm góc hoặc cạnh ({ at, held }); đang cầm thì tìm chỗ đặt ({ at, same }: trả về chỗ cũ). */
    function aimCorner(a, x, y) {
      const s = state.scale;
      const r = Math.min(8, 12 / s);
      if (!a.pick) {
        const held = Area.grab(a.regions, x, y, r);
        return held ? { at: held.at, held } : { at: [x, y], loose: true };
      }
      const from = a.pick.at;
      const off = (p) => Math.hypot(p[0] - from[0], p[1] - from[1]);
      const back = off([x, y]);
      const own = a.pick.on.map((o) => (o.j < 0 ? a.regions[o.i].ring : a.regions[o.i].holes[o.j]));
      const rings = drawn(a);
      const hit = Vol.snap([...endsOf(a), ...rings.flat().filter((p) => off(p) > 0.1).flatMap((p) => [p[0], p[1]])], x, y, r, 1 / s, linesOf(a));
      if (hit === "many") return { at: [x, y], many: true };
      // Chính cạnh đang kéo thì không bắt vào: góc sẽ dính vào cạnh cũ, không kéo ra được.
      const at = hit || Area.onEdge(rings.filter((q) => !own.includes(q)), x, y, r);
      if (at ? off(at) <= 0.1 : back <= Math.min(8, 6 / s)) return { at: from, same: true };
      if (at && back <= Math.min(8, 6 / s) && back < Math.hypot(at[0] - x, at[1] - y)) return { at: from, same: true };
      return at ? { at } : { at: [x, y], loose: true };
    }

    /**
     * Như aim(), cho vách: { at, end | close | skew | stub | side }. Bắt trúng điểm cuối là hết đoạn, trúng điểm đầu là khép kín. Khác với
     * dầm, cú bấm bắt vào đầu nét của mép BÊN KIA không được kéo thẳng mà bị từ chối (`skew`): ở góc vách, kéo thẳng thì sai đúng một
     * bề dày mà trông vẫn hợp lý.
     */
    function aimWall(a, x, y, raw) {
      const s = state.scale;
      const k = scale(a);
      // Bấm mép bên kia chỉ để biết thân nằm bên nào: vách mỏng hơn bán kính bắt điểm, một giao điểm trên đường gốc kéo cú bấm về sai bên.
      const hit = Vol.snap([...endsOf(a), ...[...drawn(a), a.ring].flat().flatMap((p) => [p[0], p[1]])], x, y, Math.min(8, 12 / s), 1 / s, a.shut ? null : linesOf(a));
      if (a.shut) {
        const at = Array.isArray(hit) ? hit : [x, y];
        return { at, loose: at !== hit, side: Wall.sideOf(a.ring, a.shut === "closed", at[0], at[1]) };
      }
      if (hit === "many") return { at: [x, y], many: true };
      const n = a.ring.length;
      const is = (p) => hit && Math.hypot(p[0] - hit[0], p[1] - hit[1]) < 0.1;
      if (n >= 3 && is(a.ring[0])) return { at: a.ring[0], close: true };
      const to = hit ? { at: hit } : { at: [x, y, 1], loose: true };
      if (!n) return to;
      const last = a.ring[n - 1];
      if (is(last)) return { at: last, end: true };
      if (raw) return to;
      const th = a.base.th / k;
      if (hit) {
        const off = Math.min(Math.abs(hit[0] - last[0]), Math.abs(hit[1] - last[1]));
        return off * k > 10 && off <= th * 1.05 ? { ...to, skew: true } : to;
      }
      const fit = Line.straighten(last, to.at, th);
      return fit.why ? { ...to, stub: true } : { ...to, at: fit.at };
    }

    function wallClick(a, to) {
      if (a.shut) return plant(a, to.side, !to.loose);
      if (to.skew) return refuse("Điểm này lệch khỏi mép đang đi chưa tới một bề dày, có thể là mép bên kia. Hãy bấm đúng mép đang đi; chỗ xiên hoặc giật bậc thật thì giữ Shift khi bấm.");
      if (to.stub) return refuse("Hai điểm quá gần nhau so với bề dày nên không rõ hướng. Hãy phóng to và bấm vào đầu nét, hoặc giữ Shift khi bấm.");
      if (to.close || to.end) return to.end && a.ring.length < 2 ? false : shut(a, to.close ? "closed" : "open");
      const last = a.ring[a.ring.length - 1];
      if (last && Line.mm([...last.slice(0, 2), ...to.at.slice(0, 2)], scale(a)) < 20) return false;
      keep(a);
      a.ring = [...a.ring, to.at];
      redraw();
      return true;
    }

    /** Hết đường đã bấm; còn thiếu thân vách nằm bên nào. */
    function shut(a, how) {
      if (tg.busy || a.shut) return false;
      if (a.ring.length < (how === "closed" ? 3 : 2)) return refuse(how === "closed" ? "Cần ít nhất ba góc." : "Mỗi đoạn cần ít nhất hai điểm.");
      if (how === "closed" && zoned(a) && scaleOn(a, a.ring, true).why === "zone") return deny(OVER_EDGE);
      keep(a);
      a.shut = how;
      redraw();
      return true;
    }

    /** Cú bấm vào mép bên kia: thành một đoạn vách, trừ khi bề dày không vừa hoặc nó đè lên vách đã vẽ. */
    function plant(a, by, snapped) {
      const k = scale(a);
      const th = Number(a.base.th);
      const w = { path: a.ring.map((p) => [p[0], p[1]]), closed: a.shut === "closed", side: by.side };
      if (!Wall.body(w, th / k)) return refuse("Bề dày đã khai không vừa với đường này: có đoạn ngắn hơn bề dày ở góc, hoặc nó tự đè lên mình. Hãy bấm mép bên kia, hoặc lùi lại (Ctrl+Z) để vẽ lại.");
      if (asTag(a, [w]).kwhy === "zone") return deny("Thân {what} lấn qua ranh của một vùng tỷ lệ. Hãy lùi lại và khoanh vùng rộng hơn, hoặc bấm mép bên kia.", { what: what(a) });
      const own = origin(a);
      const mine = (regions) => ({ ...asTag(a, regions), levels: tg.set.levels });
      const others = tg.tags.filter((t) => t !== own);
      const lies = (tags) => ["wall", "wfloor", "xwall", "xfloor"].includes(Wall.check(tags, tg.set.levels).pop().cross); // "wbody", "xbody" là lỗi của đoạn cũ, không phải đoạn này
      const foe = others.find((t) => t.kind === a.base.kind && lies([{ ...t }, mine([w])])) || (lies([mine([...a.regions, w])]) ? a.base : null);
      if (foe) {
        return deny("Đoạn này đè lên {what} {name} đã vẽ. Chỗ {what} này gác vào {what} kia thì dừng ở mặt; ở góc thì vẽ liền một đường.", { what: what(a), name: foe.name });
      }
      const hints = Wall.check([...others.map((t) => ({ ...t })), mine([w])], tg.set.levels).pop().hints;
      const near = hints.find((h) => h.what !== "floor") || hints[0]; // lấn vào nhau là lỗi ngay ở đoạn này; danh sách lưu ý vẫn nói đủ
      const loose = a.ring.some((p) => p[2]);
      keep(a);
      a.ring = [];
      a.shut = "";
      a.regions = [...a.regions, { ...w, ...(loose ? { loose: true } : null) }];
      redraw();
      // Bấm trúng đầu nét của mép kia mà khoảng cách khác bề dày đã khai: gõ nhầm bề dày, hoặc nhầm vách.
      const d = Math.round(by.d * k);
      const thick = snapped && d > 0.3 * th && d < 3 * th && Math.abs(d - th) > Math.max(10, 0.03 * th);
      const got = tr("Đoạn {what} {v} theo tim.", { what: what(a), v: Vol.m3Text(Wall.mm(w, th / k, k), sep()) + " m" });
      const say = near ? tr(NEAR[near.what === "column" ? "post" : near.what], { name: near.name, what: what(a) }) : thick ? tr("Đã nhận, nhưng trên bản vẽ hai mép cách nhau {d} mm, khác bề dày đã khai {th} mm.", { d, th }) : "";
      toast(say ? say + " " + got : got, say ? "bad" : "good");
      return true;
    }

    /** Đầu thứ hai của một nhịp: thêm đoạn, trừ khi nó nằm đè lên dầm đã vẽ. */
    function span(a, to) {
      const seg = [...a.ring[0].slice(0, 2), ...to.at.slice(0, 2)];
      if (to.stub) return refuse("Hai điểm nằm chéo nhau trong một bề rộng dầm nên không rõ dầm chạy hướng nào. Hãy bấm cả hai đầu trên cùng một mép dầm; dầm xiên thì giữ Shift khi bấm.");
      const k = scale(a);
      if (Line.mm(seg, k) < 50) return refuse("Đoạn này ngắn hơn 50 mm.");
      const own = origin(a);
      const foe = Line.meets(seg, a.base, a.page, k, [...tg.tags.filter((t) => t !== own), asTag(a, a.regions)]);
      if (foe && foe.what === "over") {
        toast(tr("Đoạn này chồng lên dầm {name} đã vẽ. Nếu là hai dầm sát nhau, hãy bấm theo mép ngoài của mỗi dầm.", { name: foe.name }), "bad");
        return false;
      }
      // Không thêm bước lùi: Ctrl+Z bỏ cả nhịp. Lùi về "mới có một đầu" thì cú bấm kế tiếp nối từ đầu cũ đó, thành một nhịp sai.
      const loose = a.ring[0][2] || to.at[2];
      a.ring = [];
      a.regions = [...a.regions, { seg, ...(loose ? { loose: true } : null) }];
      redraw();
      const v = metres(k, Line.len(seg));
      const got = to.moved ? tr("Nhịp {v}, đã kéo thẳng theo phương ngang hoặc dọc. Dầm xiên thật thì lùi lại (Ctrl+Z) và giữ Shift khi bấm.", { v }) : tr("Nhịp {v}.", { v });
      const edge = asTag(a, [{ seg }]).pts[0].edge;
      const say = foe ? tr(NEAR[foe.what], { name: foe.name }) : edge ? tr("Đã nhận, nhưng dầm nằm sát ranh vùng tỷ lệ. Hãy xem dầm thuộc hình vẽ nào, và khoanh vùng rộng hơn nếu cần.") : "";
      toast(say ? say + " " + got : got, say ? "bad" : "good");
      return true;
    }

    async function click(page, x, y, shift) {
      const a = tg.area;
      if (page !== a.page) {
        if (a.fixed || a.steps.length) return toast(tr("Đang vẽ ở trang {p}, hãy bấm trên trang đó.", { p: a.page }), "bad");
        if (noScale(a, page)) return askScale(page);
        toPage(a, page);
        ctx.drawAll();
        await host.loadEnds(a);
        if (tg.area !== a || a.page !== page) return;
      }
      if (!a.ends) return; // chưa đọc xong nét vẽ thì cú bấm này không bắt được điểm
      const to = aim(a, x, y, shift);
      if (to.many) return toast(tr(a.layers.length && !picked(a) ? "Chỗ này có nhiều đầu nét hoặc giao điểm sát nhau. Hãy phóng to rồi bấm lại, hoặc chọn đúng lớp ở ô Chỉ bắt nét của lớp." : "Chỗ này có nhiều đầu nét hoặc giao điểm sát nhau. Hãy phóng to rồi bấm lại để không bắt nhầm."), "bad");
      if (a.edit) return corner(a, to);
      if (!a.shut && !inZone(a, to.at)) return;
      if (isWall(a)) return wallClick(a, to);
      if (to.close) return close();
      const last = a.ring[a.ring.length - 1];
      if (last && Math.hypot(last[0] - to.at[0], last[1] - to.at[1]) < 0.1) return; // bấm đúp
      if (last && isBeam(a)) return span(a, to);
      keep(a);
      a.ring = [...a.ring, to.at];
      redraw();
    }

    /** Trang có vùng tỷ lệ riêng: mỗi hình nằm gọn trong một vùng, hoặc ngoài mọi vùng. Nói ngay ở cú bấm làm nó vắt qua ranh. */
    function inZone(a, at) {
      if (!zoned(a)) return true;
      const got = scaleOn(a, [...a.ring, at]);
      if (got.why === "zone") return deny(OVER_EDGE);
      return !!got.k || !(isBeam(a) || isWall(a)) || deny("Chưa đo được ở đây: {why}.", { why: Core.whyText(got.why, tr) });
    }
    const OVER_EDGE = "Hình này vắt qua ranh của một vùng tỷ lệ. Mỗi hình phải nằm gọn trong một vùng, hoặc nằm ngoài mọi vùng.";

    /** Vẫn nhận đoạn, nhưng phải nói ngay lúc người dùng còn đang nhìn vào chỗ đó. */
    const NEAR = {
      beside: "Đã nhận, nhưng đoạn này nằm sát song song với dầm {name}. Nếu đó là hai mép của cùng một dầm thì hãy lùi lại (Ctrl+Z).",
      through: "Đã nhận, nhưng đoạn này lấn vào dầm {name}. Dầm gác thì dừng ở mặt gần của dầm kia. Hai dầm cắt nhau thì dầm cao hơn chạy suốt, dầm kia vẽ thành hai đoạn.",
      post: "Đã nhận, nhưng {what} lấn vào cột {name} đã đếm: phần chung bị tính hai lần. Hãy dừng ở mặt cột.",
      rc: "Đã nhận, nhưng tường lấn vào vách bê tông {name}: phần chung bị tính hai lần. Tường thì dừng ở mặt vách.",
      floor: "Đã nhận, nhưng tường chạy qua cao độ {name}: app chỉ trừ dầm, sàn ở đỉnh tường. Tường cao nhiều tầng thì vẽ từng tầng.",
      beam: "Đã nhận, nhưng dầm {name} chạy vào trong thân vách này: phần chung bị tính hai lần. Dầm thì dừng ở mặt vách.",
    };

    /** Cầm một góc lên, hoặc đặt góc đang cầm xuống. */
    function corner(a, to) {
      if (a.pick) {
        if (!to.same) return bend(a, to);
        a.pick = null;
      } else if (to.held) a.pick = to.held;
      else return refuse("Bấm vào một góc của sàn để dời, hoặc bấm lên cạnh để thêm góc.");
      redraw();
      return true;
    }

    const BENT = {
      simple: "Đặt ở đó thì đường bao tự cắt hoặc tự chạm.",
      out: "Đặt ở đó thì lỗ không còn nằm gọn trong sàn.",
      cross: "Đặt ở đó thì hai hình của sàn này chồng lên nhau.",
    };

    /** Đưa góc đang cầm tới `to.at`; `to` là null thì bỏ góc. Không hợp lệ thì hình giữ nguyên và góc còn trên tay. */
    function bend(a, to) {
      if (tg.busy || !a.pick) return false;
      const { at, on, add } = a.pick;
      const next = Area.reshape(a.regions, a.pick, to && to.at);
      if (!next) return refuse("Hình chỉ còn ba góc nên không bỏ được góc nào.");
      const bad = Area.refit(a.regions, next);
      if (bad) return refuse(BENT[bad]);
      const rings = on.map((o) => (o.j < 0 ? next[o.i].ring : next[o.i].holes[o.j]));
      if (zoned(a) && rings.some((r) => scaleOn(a, r, true).why === "zone")) return deny(OVER_EDGE);
      const foe = clash(a, next);
      if (foe) return deny("Đặt ở đó thì chồng một phần lên sàn {name} cùng tầng. Nếu cả cạnh chung dời đi thì sửa sàn {name} trước.", { name: foe });
      keep(a);
      a.regions = next;
      a.pick = null;
      redraw();
      // Sàn kề bên không tự dời theo: nói ra, vì giữa hai sàn vừa có một khe hở mà nhìn ở mức thu nhỏ không thấy.
      const own = origin(a);
      const touch = (t) => t.kind === "slab" && t !== own && t.page === a.page && Area.floorOf(t) === Area.floorOf(a.base) && t.pts.some((p) => [p.ring, ...p.holes].some((r) => Area.onEdge([r], at[0], at[1], 0.05)));
      const beside = tg.tags.find(touch);
      const got = to ? (add ? tr("Đã thêm góc.") : tr("Đã dời góc.")) : tr("Đã bỏ góc.");
      const say = beside ? tr("Sàn {name} kề bên vẫn giữ cạnh cũ: nếu cạnh chung dời đi thì sửa cả sàn đó.", { name: beside.name }) : to && to.loose ? tr("Chỗ này không bắt được vào nét vẽ nào.") : "";
      toast(say ? got + " " + say : got, say ? "bad" : "good");
      return true;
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
      if (isWall(a)) return shut(a, "closed");
      if (isBeam(a)) return refuse("Nhịp đang vẽ mới có một đầu. Bấm đầu còn lại, hoặc Ctrl+Z để bỏ.");
      const ring = a.ring.map((p) => [p[0], p[1]]);
      if (ring.length < 3) return refuse("Cần ít nhất ba góc.");
      if (!Area.simple(ring)) return refuse("Đường bao tự cắt hoặc tự chạm. Hãy lùi lại (Ctrl+Z) và bấm các góc lần lượt đi vòng quanh.");
      const to = Area.place(ring, a.regions);
      if (to.why) return refuse(BAD[to.why]);
      if (zoned(a) && scaleOn(a, ring, true).why === "zone") return deny(OVER_EDGE); // cạnh khép cắt qua ranh vùng
      const next = to.region ? [...a.regions, { ring, holes: [] }] : a.regions.map((r, i) => (i === to.hole ? { ...r, holes: [...r.holes, ring] } : r));
      const foe = clash(a, next);
      if (foe) {
        toast(tr("Hình này chồng một phần lên sàn {name} cùng tầng. Hãy lùi lại và bắt đúng cạnh chung.", { name: foe }), "bad");
        return false;
      }
      keep(a);
      a.ring = [];
      a.regions = next;
      redraw();
      if (to.region && asTag(a, [next[next.length - 1]]).kwhy === "zone") return toast(tr("Đã khép, nhưng đường bao ôm trọn một vùng tỷ lệ nên chưa tính được. Hãy vẽ lỗ quanh vùng đó."), "bad"), true;
      const m = mm2(a, ring);
      toast((to.region ? tr("Đã khép đường bao.") : tr("Đã trừ lỗ.")) + (m ? " " + m : ""), "good");
      return true;
    }

    const asTag = (a, regions) => Vol.setScale({ ...a.base, page: a.page, pts: regions.map((r) => (r.path ? Wall.wall(r.path, r.closed, r.side) : r.seg ? Line.segment(r.seg) : Area.region(r.ring, r.holes))).map((p, i) => (regions[i].was ? { ...p, was: regions[i].was } : p)) }, scalesOf(a.page));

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

    const m2 = (v) => Vol.m3Text(Math.round(v / 1000), sep()); // mm² → m², đúng ba số lẻ
    const mm2 = (a, ring) => { const { k } = scaleOn(a, ring); return k ? m2(Area.area(ring) * k ** 2) + " m²" : ""; };
    /** Luôn đủ ba số lẻ, như diện tích (m3Text viết phần nghìn bất kỳ). */
    const metres = (k, pt) => Vol.m3Text(Math.round(pt * k), sep()) + " m";

    /** Ghi bản nháp. false = còn dở, nơi gọi (kể cả Lưu file) phải dừng. */
    async function commit() {
      const a = tg.area;
      if (!a.ring.length && a.regions === a.first) return stop(), true; // chưa vẽ gì, hoặc đã bỏ hết
      if (a.ring.length && isBeam(a)) return close();
      if (a.shut) return deny("Còn thiếu một cú bấm vào mép bên kia của {what}. Bấm nốt, hoặc Ctrl+Z để lùi.", { what: what(a) });
      if (a.ring.length && isWall(a)) return deny("Đoạn {what} đang vẽ chưa xong. Bấm lại điểm cuối để kết thúc, hoặc Ctrl+Z để lùi.", { what: what(a) });
      if (a.ring.length) return refuse("Hình đang vẽ chưa khép. Bấm vào góc đầu tiên để khép, hoặc Ctrl+Z để lùi.");
      const own = origin(a);
      const now = asTag(a, a.regions); // mang theo tỷ lệ: để tô đúng thân vách
      const tag = own ? { ...own, pts: now.pts, k: now.k, kwhy: now.kwhy } : { color: Core.pickColor(a.base.name, tg.tags), ...now };
      let id = null;
      const ok = await host.mutate(async (doc, trash, touch) => {
        id = await host.put(doc, own && own.id, tag, trash, touch);
      });
      if (!ok) return false;
      tg.sel = new Set([id]);
      tg.form = "";
      stop();
      host.done(tr(isWall(a) ? "Đã ghi {what} {name}. Có cửa thì nhập ở ô Cửa. Nhớ lưu file PDF (Ctrl+S)." : isBeam(a) ? "Đã ghi dầm {name}. Nhớ lưu file PDF (Ctrl+S)." : a.edit ? "Đã sửa hình sàn {name}. Nhớ lưu file PDF (Ctrl+S)." : "Đã ghi sàn {name}. Nhớ lưu file PDF (Ctrl+S).", { name: a.base.name, what: what(a) }));
      return true;
    }

    function stop() {
      host.endModes();
      redraw();
    }

    async function cancel() {
      const a = tg.area;
      if (a.steps.length && !(await uiConfirm(a.edit ? tr("Bỏ các góc vừa sửa?") : tr("Bỏ phần vừa vẽ?"), { okText: tr("Bỏ"), cancelText: a.edit ? tr("Sửa tiếp") : tr("Vẽ tiếp") }))) return;
      if (tg.area === a) stop();
    }

    /** Enter: khép hình đang vẽ, hoặc xong. Esc: bỏ hình đang vẽ dở (lấy lại được bằng Ctrl+Z), hoặc xong. */
    const enter = () => (!tg.area.ring.length ? host.finish() : !isWall(tg.area) ? close() : tg.area.shut ? commit() : shut(tg.area, "open"));
    function escape() {
      const a = tg.area;
      if (a.pick && !tg.busy) return (a.pick = null), redraw();
      if (tg.busy || !a.ring.length) return host.finish();
      keep(a);
      a.ring = [];
      a.shut = "";
      redraw();
    }

    // ---- hiện ------------------------------------------------------------------------------------

    function status() {
      const a = tg.area;
      if (!a.ends) return tr("Đang đọc nét vẽ của trang {p}…", { p: a.page });
      if (a.edit) {
        const q = { name: a.base.name, n: a.pick ? a.pick.on.length : 0 };
        const say = !a.pick ? tr("Bấm vào góc cần dời của sàn {name}, hoặc bấm lên cạnh để thêm góc. Hết thì bấm Xong.", q)
          : a.pick.add ? tr("Bấm chỗ đặt góc mới. Esc: thôi.") : tr("Bấm chỗ mới của góc này, hoặc phím Delete để bỏ góc. Esc: giữ nguyên.");
        return [a.why, say, q.n > 1 && tr("Góc này chung của {n} hình, sẽ dời cùng nhau.", q)].filter(Boolean).join(" ");
      }
      const n = a.ring.length;
      if (isWall(a)) {
        const p = { p: a.page, name: a.base.name, what: what(a) };
        const say = a.shut ? tr("Bấm vào mép bên kia của {what}, để biết thân {what} nằm bên nào.", p)
          : n > 1 ? tr("Bấm góc kế tiếp trên cùng mép. Bấm lại điểm cuối để hết đoạn, bấm lại điểm đầu nếu {what} khép kín.", p)
          : n ? tr("Bấm điểm kế tiếp dọc theo cùng một mép {what}, đi liền qua ô cửa.", p)
          : a.regions.length ? tr("Bấm đoạn kế tiếp của {what} {name}. Hết thì bấm Xong.", p) : tr("Trang {p}: bấm điểm đầu của {what} {name}, trên một mép {what}.", p);
        const tip = !a.steps.length && a.layers.length && !picked(a) && tr("Bản vẽ có lớp CAD: chọn lớp nét của {what} ở ô bên dưới để không bắt nhầm nét khác.", p);
        return [a.why, say, tip].filter(Boolean).join(" ");
      }
      if (isBeam(a)) {
        const say = n ? tr("Bấm đầu còn lại của nhịp, trên cùng một mép dầm.") : a.regions.length ? tr("Bấm nhịp kế tiếp của dầm {name}. Hết thì bấm Xong.", { name: a.base.name }) : tr("Trang {p}: bấm hai đầu từng nhịp của dầm {name}, từ mặt cột tới mặt cột.", { p: a.page, name: a.base.name });
        return [a.why, say].filter(Boolean).join(" ");
      }
      const say = n
        ? n < 3 ? tr("Bấm góc kế tiếp, đi vòng quanh. Ctrl+Z: lùi một bước.") : tr("Bấm góc kế tiếp; bấm lại góc đầu hoặc Enter để khép hình.")
        : a.regions.length ? tr("Vẽ một hình trong sàn để trừ lỗ, ngoài sàn để thêm vùng. Hết thì bấm Xong.") : tr("Trang {p}: bấm từng góc của đường bao sàn {name}.", { p: a.page, name: a.base.name });
      return [a.why, say].filter(Boolean).join(" ");
    }

    function numbers(a) {
      const out = [];
      if (isWall(a)) {
        const n = a.ring.length;
        if (n > 1) out.push(tr("Cạnh vừa vẽ: {v}", { v: metres(scale(a), Math.hypot(a.ring[n - 1][0] - a.ring[n - 2][0], a.ring[n - 1][1] - a.ring[n - 2][1])) }));
        const loose = a.ring.filter((p) => p[2]).length;
        const rough = a.regions.filter((r) => r.loose).length;
        return [...out, ...wallText({ ...(origin(a) || a.base), ...asTag(a, a.regions), doors: (origin(a) || a.base).doors, conc: (origin(a) || a.base).conc, levels: tg.set.rule === "slab" ? undefined : tg.set.levels }), loose && tr("{n} điểm không bắt được vào nét vẽ (màu cam).", { n: loose }), rough && tr("{n} đoạn có điểm không bắt được vào nét vẽ.", { n: rough })].filter(Boolean).join("\n");
      }
      if (isBeam(a)) {
        const loose = a.regions.filter((r) => r.loose).length;
        return [...beamText(asTag(a, a.regions)), loose && tr("{n} nhịp có đầu không bắt được vào nét vẽ.", { n: loose })].filter(Boolean).join("\n");
      }
      const n = a.ring.length;
      const t = asTag(a, a.regions);
      if (!zoned(a) && !scale(a)) out.push(tr("Trang này chưa đặt tỷ lệ: vẽ được, nhưng chưa ra m² và m³."));
      else {
        const why = n ? scaleOn(a, a.ring).why : a.regions.length && t.kwhy;
        if (why) out.push(tr("Chưa ra m² và m³: {why}.", { why: Core.whyText(why, tr) }));
        if (n > 1 && scale(a)) out.push(tr("Cạnh vừa vẽ: {v}", { v: metres(scale(a), Math.hypot(a.ring[n - 1][0] - a.ring[n - 2][0], a.ring[n - 1][1] - a.ring[n - 2][1])) }));
        out.push(...regionText(t));
      }
      const loose = a.ring.filter((p) => p[2]).length;
      if (loose) out.push(tr("{n} điểm không bắt được vào nét vẽ (màu cam).", { n: loose }));
      return out.join("\n");
    }

    /** Chiều dài từng nhịp và ván khuôn của một tag dầm, để dò với bảng bóc tay. */
    function beamText(t) {
      if (!t.pts.length || !(t.k > 0)) return [];
      const each = Core.spans(t, sep());
      const total = t.pts.reduce((s, p) => s + Line.mm(p.seg, p.k || t.k), 0);
      const q = Vol.quantity({ ...t, moved: false, cross: "" });
      return [
        tr("{n} nhịp: {list} m", { n: each.length, list: each.join(" + ") + (each.length > 1 ? " = " + Vol.m3Text(total, sep()) : "") }),
        ...(q.state === "ok" ? [tr("Ván khuôn: thành {a} m², đáy {b} m²", { a: m2(q.sides), b: m2(q.soffit) })] : []),
      ];
    }

    /** Chiều dài từng đoạn, diện tích một mặt, cửa đã trừ của một tag vách, tường; vách thì thêm ván khuôn. */
    function wallText(t) {
      if (!t.pts.length || !(t.k > 0) || !t.th || t.pts.some((p) => !Wall.body(p, t.th / (p.k || t.k)))) return [];
      const each = Core.spans(t, sep());
      const total = Vol.lengths(t).reduce((s, v) => s + v, 0);
      const q = Vol.quantity({ ...t, moved: false, cross: "" });
      const out = [tr("{n} đoạn, dài theo tim: {list} m", { n: each.length, list: each.join(" + ") + (each.length > 1 ? " = " + Vol.m3Text(total, sep()) : "") })];
      if (q.state !== "ok") return out;
      const less = [q.holes && tr("cửa {s} m²", { s: m2(q.holes) }), q.conc && tr("bê tông trong tường {s} m²", { s: m2(q.conc) })].filter(Boolean);
      out.push(tr("Một mặt: {a} m²", { a: m2(q.gross) }) + less.map((s) => " − " + s).join("") + (less.length ? " = " + m2(q.gross - q.holes - (q.conc || 0)) + " m²" : ""));
      if (t.kind === "brick") return [...out, tr("Hai mặt: {a} m², chưa kể má cửa", { a: m2(2 * q.face) }), ...plasterText({ ...t, moved: false, cross: "" })];
      out.push(tr("Ván khuôn: hai mặt {a} m²", { a: m2(q.form) }) + (q.reveal ? ", " + tr("má cửa và lanh tô {b} m²", { b: m2(q.reveal) }) : "") + "; " + tr("chưa kể hai đầu vách"));
      return out;
    }

    /** Trát của một diện tường, đủ để bấm máy tính lại. */
    function plasterText(t) {
      const p = Vol.plaster(t);
      if (!p || p.state === "off") return [];
      if (p.state === "no") return [tr("Chưa tính trát: {why}.", { why: Core.whyText(p.why, tr) })];
      const face = (n, h, a) => `${n > 1 ? n + " × " : ""}(${Vol.m3Text(p.len, sep())} × ${Vol.mText(h, sep())}${p.holes ? " − " + tr("cửa {s}", { s: m2(p.holes) }) : ""}) = ${m2(a)} m²`;
      return [
        ...(p.nIn ? [tr("Trát trong: {v}", { v: face(p.nIn, p.hIn, p.inn) }) + (p.over ? "; " + Core.overText(p, tr, sep()) : "")] : []),
        ...(p.nOut ? [tr("Trát ngoài: {v}", { v: face(p.nOut, p.h, p.out) })] : []),
        ...(p.jamb ? [tr("Má cửa rộng {w} m: hai bên và cạnh trên {a} m; cạnh dưới {b} m, tính thêm khi có trát", { w: Vol.mText(+t.th, sep()), a: Vol.m3Text(p.jamb, sep()), b: Vol.m3Text(p.sill, sep()) })] : []),
      ];
    }

    /** Cách ra diện tích, từng hình: đủ để bấm máy tính lại và đối chiếu bảng bóc tay. */
    function regionText(t) {
      const regions = t.k > 0 ? t.pts : [];
      return regions.map((r, i) => {
        const k = r.k || t.k;
        const p = Area.parts(r, k);
        const cut = [...p.holes.map((v) => tr("lỗ {v}", { v: m2(v) })), ...p.subs.map((v) => tr("sàn khác {v}", { v: m2(v) }))];
        return (regions.length > 1 ? tr("Hình {n}: ", { n: i + 1 }) : "") + tr("bao {a} m², chu vi {p} m", { a: m2(p.out), p: Vol.m3Text(Math.round(Area.perimeter(r.ring) * k), sep()) }) +
          (cut.length ? "; " + tr("trừ {list}", { list: cut.join(", ") }) + " = " + m2(p.net) + " m²" : "");
      });
    }

    function render(lock) {
      const a = tg.area;
      $("tg-area").hidden = !a;
      $("tg-slab").hidden = $("tg-beam").hidden = $("tg-wall").hidden = $("tg-brick").hidden = !!a || !!tg.draft;
      for (const id of [...WALL_IDS, "tg-w-go", "tg-x-go", "tg-b-name", "tg-b-sec", "tg-b-s", "tg-b-floor", "tg-b-go", "tg-s-name", "tg-s-floor", "tg-s-h", "tg-s-go"]) $(id).disabled = lock;
      if (!a) return hintOver();
      $("tg-area-title").textContent = [a.base.name, a.base.floor, a.base.zone, isBeam(a) ? a.base.sec : tr("dày {h} mm", { h: (isWall(a) ? a.base.th : a.base.h) || "?" }), tr("tr. {p}", { p: a.page })].filter(Boolean).join(" · ");
      $("tg-area-out").textContent = numbers(a);
      const pick = $("tg-layer");
      const list = a.layers || [];
      $("tg-l-layer").hidden = !list.length;
      pick.textContent = "";
      for (const [v, say] of [["", tr("Tất cả nét vẽ")], ...list.map((l) => [l.name, l.name])]) {
        const o = document.createElement("option");
        o.value = v;
        o.textContent = say;
        pick.appendChild(o);
      }
      pick.value = (picked(a) || { name: "" }).name;
      $("tg-area-cut").hidden = !a.edit;
      $("tg-area-cut").disabled = tg.busy || !a.pick || a.pick.add;
      $("tg-area-close").hidden = isBeam(a) || a.edit;
      $("tg-area-close").disabled = tg.busy || a.ring.length < 3 || !!a.shut;
      $("tg-area-end").hidden = !isWall(a);
      $("tg-area-end").disabled = tg.busy || a.ring.length < 2 || !!a.shut;
      $("tg-area-undo").disabled = tg.busy || !(a.steps.length || a.pick);
      $("tg-area-done").disabled = $("tg-area-cancel").disabled = tg.busy;
    }

    /** Vẽ vào lớp sáng: chỉ NÉT của sàn bắt chuột, để cột và tag nằm trong lòng sàn vẫn bấm được. */
    function layer(p, root, s) {
      const a = tg.area && tg.area.page === p ? tg.area : null;
      const tags = tg.tags.filter((t) => t.page === p && t.kind);
      if (!a && !tags.length) return;
      const g = svg("svg", { class: "tk-svg", viewBox: `0 0 ${parseFloat(root.style.width) / s} ${parseFloat(root.style.height) / s}`, preserveAspectRatio: "none" });
      const own = a && origin(a);
      for (const t of tags) {
        if (t === own) continue;
        t.pts.forEach((r, k) => {
          const cur = !tg.area && tg.cur && tg.cur.id === t.id && tg.cur.k === k;
          const n = svg("path", { class: "tk-area" + (cur ? " current" : "") + (tg.area ? " still" : tg.sel.has(t.id) ? " sel" : ""), d: outline(r, t) }, `${t.name} (${k + 1}/${t.pts.length})`);
          n.dataset.tag = t.id;
          n.dataset.k = k;
          n.style.setProperty("--tag", t.color);
          g.appendChild(n);
        });
      }
      if (a) {
        const t = asTag(a, a.regions);
        for (const r of t.pts) g.appendChild(svg("path", { class: r.seg ? "tk-seg-new" : "tk-area new", "fill-rule": "evenodd", d: outline(r, t) }));
        if (a.pick) g.appendChild(svg("path", { class: "tk-line tk-bend", d: "" }));
        if (a.shut) g.appendChild(svg("path", { class: "tk-area new tk-ghost", "fill-rule": "evenodd", d: "" }));
        if (a.ring.length) {
          g.appendChild(svg("polyline", { class: "tk-line", points: (a.shut === "closed" ? [...a.ring, a.ring[0]] : a.ring).map((q) => q[0] + "," + q[1]).join(" ") }));
          if (!a.shut) g.appendChild(svg("line", { class: "tk-line tk-rubber", x1: 0, y1: 0, x2: 0, y2: 0, visibility: "hidden" }));
        }
      }
      root.appendChild(g);
      if (!a) return;
      if (isBeam(a)) for (const r of a.regions) for (const q of [r.seg.slice(0, 2), r.seg.slice(2)]) root.appendChild(dot(q, s, r.loose ? " loose" : ""));
      if (a.edit) for (const q of a.regions.flatMap((r) => [r.ring, ...r.holes]).flat()) root.appendChild(dot(q, s, a.pick && Math.hypot(q[0] - a.pick.at[0], q[1] - a.pick.at[1]) <= 0.05 ? " held" : ""));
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
      const to = aim(a, (e.clientX - box.left) / s, (e.clientY - box.top) / s, e.shiftKey);
      const q = Number(root.dataset.pscale) || s; // lớp đang kéo giãn theo số này khi zoom chưa vẽ lại xong
      at.style.left = to.at[0] * q + "px";
      at.style.top = to.at[1] * q + "px";
      at.classList.toggle("loose", !!(to.loose || to.many || to.stub || to.skew));
      at.classList.toggle("close", !!(to.close || to.end || (to.held && !to.held.add)));
      const bent = root.querySelector(".tk-bend");
      if (bent && a.pick) {
        bent.setAttribute("d", !inside ? "" : a.pick.on.map((o) => {
          const ring = o.j < 0 ? a.regions[o.i].ring : a.regions[o.i].holes[o.j];
          const [p, n] = [ring[(o.k + (a.pick.add ? 0 : ring.length - 1)) % ring.length], ring[(o.k + 1) % ring.length]];
          return `M${p[0]} ${p[1]}L${to.at[0]} ${to.at[1]}L${n[0]} ${n[1]}`;
        }).join(""));
      }
      const ghost = root.querySelector(".tk-ghost");
      if (ghost && to.side) {
        const g = Wall.body({ path: a.ring, closed: a.shut === "closed", side: to.side.side }, a.base.th / scale(a));
        ghost.setAttribute("d", g ? path([g.ring, ...g.holes]) : "");
      }
      if (!rubber) return;
      const last = a.ring[a.ring.length - 1];
      for (const [k, v] of [["x1", last[0]], ["y1", last[1]], ["x2", to.at[0]], ["y2", to.at[1]]]) rubber.setAttribute(k, v);
    }
    window.addEventListener("mousemove", hover);

    $("tg-s-go").onclick = startNew;
    $("tg-b-go").onclick = startBeam;
    $("tg-w-go").onclick = () => startWall("wall");
    $("tg-x-go").onclick = () => startWall("brick");
    $("tg-x-floor").addEventListener("change", hintOver);
    $("tg-layer").onchange = (e) => {
      if (!tg.area) return;
      chosen[tg.area.base.kind] = e.target.value;
      e.target.blur(); // phím Enter, Ctrl+Z sau đó là của bản vẽ
      redraw();
    };
    let filled = ""; // số do app điền: đổi tầng thì phải điền lại, số người dùng tự gõ thì để yên
    $("tg-b-s").addEventListener("input", () => (filled = ""));
    $("tg-b-floor").addEventListener("change", () => {
      const now = $("tg-b-s").value.trim();
      if (!now || now === filled) $("tg-b-s").value = filled = slabOf($("tg-b-floor").value);
    });
    for (const id of [...WALL_IDS, "tg-s-name", "tg-s-floor", "tg-s-h", "tg-b-name", "tg-b-sec", "tg-b-s", "tg-b-floor"]) {
      $(id).addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        e.stopPropagation();
        if (id === "tg-b-floor" || id === "tg-w-floor" || id === "tg-x-floor") e.target.dispatchEvent(new Event("change"));
        id.startsWith("tg-w") ? startWall("wall") : id.startsWith("tg-x") ? startWall("brick") : id.startsWith("tg-b") ? startBeam() : startNew();
      });
    }
    $("tg-area-close").onclick = () => tg.area && close();
    $("tg-area-end").onclick = () => tg.area && shut(tg.area, "open");
    $("tg-area-cut").onclick = () => cut();
    $("tg-area-undo").onclick = undo;
    $("tg-area-done").onclick = () => host.finish();
    $("tg-area-cancel").onclick = () => tg.area && cancel();

    /** Phím Delete và nút Bỏ góc này. */
    const cut = () => !!(tg.area && tg.area.pick && !tg.area.pick.add) && bend(tg.area, null);

    return { start, click, undo, cut, commit, enter, escape, status, render, layer, regionText, beamText, wallText, count: () => (tg.area ? tg.area.steps.length : 0) };
  }

  window.TakeoffSlab = { create };
})();
