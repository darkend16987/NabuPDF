"use strict";

/**
 * Nabu PDF — thẻ "Đã lưu" của bảng Đếm cấu kiện (nửa DOM). BI-152.
 *
 * Tag đếm và bảng đếm nằm trong chính file PDF (takeoff-store.js đọc/ghi, takeoff-core.js tính). Mỗi thao tác ghi ngay
 * vào tài liệu bằng commitBytes nên Ctrl+Z hoàn tác được từng bước và không có trạng thái "chưa áp dụng" — trừ lúc
 * đang THÊM/BỎ ĐIỂM bằng chuột: các điểm nằm trong bản nháp cho tới khi bấm Xong (ghi một lần cho cả lượt, vì mỗi lần
 * ghi phải vẽ lại trang). Lúc có bản nháp thì mọi lệnh khác bị chặn hoặc phải gọi finish() trước.
 *
 * Mọi bảng trên bản vẽ được dựng lại trong CÙNG lần ghi với tag: bảng không bao giờ cũ hơn tag do Nabu ghi.
 *
 * Nạp SAU app.js, takeoff-core.js, takeoff-store.js và TRƯỚC takeoff-panel.js; chỉ công bố window.TakeoffTags (BI-14).
 */
(function () {
  const Core = window.TakeoffCore;
  const Store = window.TakeoffStore;
  const $ = (id) => document.getElementById(id);
  const tr = (vi, params) => (window.t ? window.t(vi, params) : vi);
  const INPUTS = { name: "tg-name", size: "tg-size", cat: "tg-cat", floor: "tg-floor", zone: "tg-zone", mat: "tg-mat", note: "tg-note", sched: "tg-sched" };
  const MARK = 10; // cạnh của một điểm đặt tay (pt)

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /**
   * ctx (do takeoff-panel.js đưa vào):
   *   canRun()       cổng bản quyền, tài liệu, engine — như mọi lối vào khác của bảng
   *   shown()        thẻ Đã lưu đang hiện
   *   keep(bytes)    kết quả đếm đang có vẫn đúng với bytes này (ta chỉ thêm chú thích, mà lần quét bỏ qua chú thích)
   *   drawAll()      vẽ lại lớp sáng;  goToPage(p, bbox)  cuộn tới một chỗ;  sync()  vẽ lại cả bảng
   */
  function create(ctx) {
    const tg = {
      bytes: null, // phiên bản tài liệu mà `tags`, `tables` nói về
      tags: [],
      tables: [],
      unread: [],
      error: null,
      loadSeq: 0,
      sel: new Set(),
      cur: null, // { id, k }: điểm đang xem
      form: "", // các id mà ô thuộc tính đang nói về
      touched: new Set(), // ô người dùng đã sửa
      draft: null, // { base, add: [{ page, bbox, src }], order: [điểm thêm | { id, k } điểm bỏ] }
      said: false, // write() đã hiện một lời báo mà lời "xong" không được đè lên
      placing: null, // null | { id: null | id bảng cần dời }
      busy: false,
      running: null, // lần ghi đang chạy (hoặc vừa xong)
      finishing: null,
    };

    const byId = (id) => tg.tags.find((t) => t.id === id) || null;
    const selected = () => tg.tags.filter((t) => tg.sel.has(t.id));

    // ---- đọc ------------------------------------------------------------------

    function take(data) {
      tg.tags = data.tags;
      tg.tables = data.tables;
      tg.unread = data.unread;
      tg.sel = new Set([...tg.sel].filter(byId));
      if (tg.cur && !(byId(tg.cur.id) && byId(tg.cur.id).pts[tg.cur.k])) tg.cur = null;
      tg.form = "";
    }

    function forget() {
      tg.loadSeq++;
      tg.bytes = null;
      tg.error = null;
      endModes();
      take({ tags: [], tables: [], unread: [] });
    }

    /** Đọc tag của tài liệu hiện tại nếu chưa đọc. Trả true khi `tg` nói đúng về state.bytes. */
    async function load() {
      const bytes = state.bytes;
      if (tg.bytes === bytes) return !!bytes;
      if (tg.draft && tg.bytes && !tg.busy) {
        // Tài liệu đổi ngay dưới bản nháp (cửa sổ khác thả trang vào…): vị trí đã bấm không còn chắc đúng trang nữa.
        const n = draftCount();
        endModes();
        if (n) toast(tr("Tài liệu vừa thay đổi nên {n} điểm chưa ghi đã bị bỏ, hãy đánh dấu lại.", { n }), "bad");
      }
      const seq = ++tg.loadSeq;
      let data = null;
      let error = null;
      try {
        data = Store.read(await window.PDFLib.PDFDocument.load(bytes));
      } catch (err) {
        error = err.message;
      }
      if (seq !== tg.loadSeq || state.bytes !== bytes) return false;
      tg.bytes = bytes;
      tg.error = error;
      take(data || { tags: [], tables: [], unread: [] });
      ctx.drawAll(); // ô sáng của bản cũ đã bị gỡ; không vẽ lại thì người dùng bấm vào điểm có sẵn mà không biết
      ctx.sync();
      return !error;
    }

    // ---- hình vẽ (canvas) --------------------------------------------------------

    const FONT = '"Segoe UI", Arial, sans-serif';

    async function toPng(w, h, scale, paint) {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * scale));
      c.height = Math.max(1, Math.round(h * scale));
      const g = c.getContext("2d");
      g.scale(c.width / w, c.height / h);
      paint(g);
      const blob = await new Promise((r) => c.toBlob(r, "image/png"));
      if (!blob) throw new Error(tr("Không vẽ được bảng."));
      return { png: new Uint8Array(await blob.arrayBuffer()), w, h };
    }

    function measure(font, text) {
      const g = (measure.g = measure.g || document.createElement("canvas").getContext("2d"));
      g.font = font;
      return g.measureText(text).width;
    }

    /** Tên mã đặt cạnh điểm đếm theo hình hoặc đặt tay. */
    function nameArt(tag) {
      const font = "bold 7px " + FONT;
      const w = Math.ceil(measure(font, tag.name)) + 2;
      return toPng(w, 9, 4, (g) => {
        g.font = font;
        g.textBaseline = "middle";
        g.lineJoin = "round";
        g.strokeStyle = "#fff";
        g.lineWidth = 2;
        g.strokeText(tag.name, 1, 4.8);
        g.fillStyle = tag.color;
        g.fillText(tag.name, 1, 4.8);
      });
    }

    /** Bảng đếm. Cỡ chữ theo khổ giấy; bảng dài hơn trang thì thu chữ, thu tới mức không đọc nổi thì từ chối. */
    async function tableArt(model, map) {
      const cut = (v) => (v.length > 40 ? v.slice(0, 39) + "…" : v); // ghi chú dài: bảng trên bản vẽ cắt bớt, Excel giữ đủ
      const lines = [model.header, ...model.rows.map((r) => r.map(cut)), ["", tr("Tổng"), ...model.header.slice(3).map(() => ""), String(model.total)]];
      const last = model.header.length - 1;
      const foot = tr("Đếm trên trang {p}", { p: Core.pageText(model.pages) || "–" });
      let fs = Math.max(7, Math.min(18, Math.min(map.width, map.height) / 90));
      const lay = () => {
        const cols = model.header.map((_, c) => Math.max(...lines.map((l, r) => measure(`${r === 0 || r === lines.length - 1 ? "bold " : ""}${fs}px ${FONT}`, l[c]))) + fs * 1.2);
        return { cols, row: fs * 1.75, w: cols.reduce((a, b) => a + b, 0), h: fs * 1.75 * lines.length + fs * 1.5 };
      };
      let L = lay();
      const over = Math.max(L.w / (map.width * 0.95), L.h / (map.height * 0.95));
      if (over > 1) {
        fs /= over;
        if (fs < 4) throw new Error(tr("Bảng quá lớn so với trang. Hãy chèn bảng “Chỉ trang này”, hoặc đặt ở trang khổ lớn hơn."));
        L = lay();
      }
      return toPng(L.w, L.h, Math.min(4, Math.sqrt(16e6 / (L.w * L.h))), (g) => {
        g.fillStyle = "#fff";
        g.fillRect(0, 0, L.w, L.h);
        g.fillStyle = "#e5e7eb";
        g.fillRect(0, 0, L.w, L.row);
        g.textBaseline = "middle";
        g.strokeStyle = "#111827";
        g.lineWidth = Math.max(0.4, fs / 16);
        lines.forEach((line, r) => {
          let x = 0;
          g.font = `${r === 0 || r === lines.length - 1 ? "bold " : ""}${fs}px ${FONT}`;
          line.forEach((v, c) => {
            g.strokeRect(x, r * L.row, L.cols[c], L.row);
            g.fillStyle = "#111827";
            const right = c === last || c === 0;
            g.textAlign = right ? "right" : "left";
            g.fillText(v, right ? x + L.cols[c] - fs * 0.6 : x + fs * 0.6, (r + 0.53) * L.row);
            x += L.cols[c];
          });
        });
        g.font = `${fs * 0.8}px ${FONT}`;
        g.textAlign = "left";
        g.fillStyle = "#4b5563";
        g.fillText(foot, fs * 0.3, lines.length * L.row + fs * 0.75);
      });
    }

    // ---- ghi --------------------------------------------------------------------

    /**
     * Một thao tác = một lần ghi = một bước hoàn tác. `work(doc, trash, touch)` sửa tài liệu và gọi touch(trang) cho
     * trang phải vẽ lại; trả false nếu không có gì để ghi. Mọi thứ có thể ném lỗi đều xong TRƯỚC commitBytes (BI-3).
     */
    function mutate(work) {
      if (tg.busy || !ctx.canRun()) return Promise.resolve(false);
      return (tg.running = write(work)); // finish() chờ lần ghi này: Lưu file không được chạy trước nó
    }

    async function write(work) {
      const bytes = state.bytes;
      tg.busy = true;
      ctx.sync();
      try {
        const doc = await window.PDFLib.PDFDocument.load(bytes);
        const trash = new Map();
        const pages = new Set();
        const touch = (p) => pages.add(p - 1);
        const did = await work(doc, trash, touch);
        if (did === false) return false;
        const table = await refreshTables(doc, trash, touch);
        if (did === "tables" && !table.done) throw table.error || new Error(tr("Tài liệu vừa thay đổi, hãy thử lại."));
        await doc.flush(); // ảnh vừa nhúng phải thành object thật trước khi sweep nhìn ai còn dùng gì
        Store.sweep(doc, trash);
        const out = await doc.save();
        if (state.bytes !== bytes) throw new Error(tr("Tài liệu vừa thay đổi, hãy thử lại."));
        const after = Store.read(doc);
        ctx.keep(bytes, out);
        await window.DocHistory.commitBytes(out, { render: false });
        tg.loadSeq++;
        tg.bytes = out;
        tg.error = null;
        take(after);
        // Đã ghi xong. Vẽ lại hỏng thì vẫn phải trả true: báo "chưa ghi" là người dùng làm lại và số bị cộng hai lần.
        try {
          await rerenderChanged(pages);
          if (table.error) toast(tr("Đã ghi tag nhưng chưa cập nhật được bảng trên bản vẽ: {msg}", { msg: table.error.message }), "bad");
          tg.said = !!table.error;
        } catch (err) {
          tg.said = true;
          toast(tr("Đã ghi tag nhưng chưa vẽ lại được trang: {msg}", { msg: err.message }), "bad");
        }
        return true;
      } catch (err) {
        toast(tr("Không ghi được tag: {msg}", { msg: err.message }), "bad");
        return false;
      } finally {
        tg.busy = false;
        ctx.sync();
      }
    }

    /**
     * Dựng lại các bảng có số liệu khác với số đang vẽ. Bảng không đổi thì không đụng tới. Một bảng dựng không được
     * (dài quá trang) thì để nguyên bản cũ — dấu vết lệch nên bảng điều khiển sẽ báo — chứ không chặn việc ghi tag.
     */
    async function refreshTables(doc, trash, touch) {
      const now = Store.read(doc);
      const out = { done: 0, error: null };
      for (const tb of now.tables) {
        if (tb.sig === Core.tableSig(now.tags, tb.page, tb.scope) && !tb.moved) continue;
        try {
          await drawTable(doc, tb.id, tb, now.tags, trash, touch);
          out.done++;
        } catch (err) {
          out.error = err;
        }
      }
      return out;
    }

    /** Báo thành công, trừ khi write() vừa nói một điều quan trọng hơn. */
    const done = (msg) => tg.said || toast(msg, "good");

    async function drawTable(doc, id, tb, tags, trash, touch) {
      const model = Core.drawingTable(tags, tb.page, tb.scope, tr);
      const map = Store.pageMap(doc.getPages()[tb.page - 1], tb.rot);
      const art = await tableArt(model, map);
      // Đặt sát mép thì kéo bảng vào trong trang, không để cụt mất cột Số lượng.
      const [x, y] = map.toView(tb.at[0], tb.at[1]);
      const at = map.toUser(Math.max(0, Math.min(x, map.width - art.w)), Math.max(0, Math.min(y, map.height - art.h)));
      await Store.writeTable(doc, id, { ...tb, at, sig: model.sig }, art, tr("Bảng đếm cấu kiện: {n}", { n: model.total }), trash);
      touch(tb.page);
    }

    async function put(doc, id, tag, trash, touch) {
      const named = tag.pts.some((p) => p.src === "shape" || p.src === "manual");
      await Store.writeTag(doc, id, tag, named ? await nameArt(tag) : null, trash);
      touch(tag.page);
    }

    /** Ghi kế hoạch của planSave. Tag mới được chọn sẵn để người dùng gán thuộc tính ngay. */
    async function applyChanges(changes) {
      const known = tg.tags.slice();
      const want = changes.map((c) => ({ page: c.tag.page, name: c.tag.name, size: c.tag.size }));
      const ok = await mutate(async (doc, trash, touch) => {
        if (!changes.length) return false;
        for (const { target, tag } of changes) {
          const full = { color: Core.pickColor(tag.name, known), ...tag };
          known.push(full);
          if (full.pts.length) await put(doc, target && target.id, full, trash, touch);
          else if (target) {
            Store.remove(doc, target.id, trash);
            touch(target.page);
          }
        }
      });
      if (ok) {
        tg.sel = new Set(tg.tags.filter((t) => want.some((w) => Core.sameTag(w, t))).map((t) => t.id));
        tg.form = "";
      }
      return ok;
    }

    /** Lưu kết quả đếm đang có thành tag. Trả true nếu đã ghi. */
    async function save(fresh) {
      if (!(await load())) return refuse(tg.error ? "Không đọc được tag trong file này." : "Tài liệu vừa thay đổi, hãy thử lại.");
      let plan = Core.planSave(fresh, tg.tags, "add");
      if (!(await okMove(plan.moved))) return false;
      if (plan.stale) {
        const pick = await uiConfirm(
          tr("Trên các trang này đã có tag cùng mã, trong đó {n} điểm không xuất hiện ở lần đếm này. Điểm đặt tay luôn được giữ.", { n: plan.stale }),
          { title: tr("Lưu thành tag"), okText: tr("Giữ điểm cũ, thêm điểm mới"), thirdText: tr("Thay bằng lần đếm này"), cancelText: tr("Hủy") }
        );
        if (!pick) return false;
        if (pick === "third") plan = Core.planSave(fresh, tg.tags, "replace");
      }
      if (!plan.changes.length) {
        toast(tr("Các điểm này đã có trong tag, không có gì mới để lưu."), "");
        return false;
      }
      if (!(await okDouble(Core.doubled(fresh, planned(plan))))) return false;
      if (!(await applyChanges(plan.changes))) return false;
      done(plan.added ? tr("Đã thêm {n} điểm vào tag. Nhớ lưu file PDF (Ctrl+S).", { n: plan.added }) : tr("Đã cập nhật tag. Nhớ lưu file PDF (Ctrl+S)."));
      return true;
    }

    /** Các tag sẽ có sau khi ghi `plan`, không kể tag mới tạo. */
    function planned(plan) {
      const by = new Map(plan.changes.filter((c) => c.target).map((c) => [c.target.id, c.tag]));
      return tg.tags.map((t) => by.get(t.id) || t);
    }

    /** Vị trí này đang thuộc một mã khác: chuyển sang chứ không đếm hai lần, nhưng phải hỏi. */
    async function okMove(m) {
      if (!m.n) return true;
      return !!(await uiConfirm(tr("{n} vị trí này đang thuộc tag khác ({list}). Chuyển sang mã mới? Mỗi vị trí chỉ được đếm một lần.", { n: m.n, list: m.names.join(", ") }), {
        title: tr("Đổi mã của điểm đã lưu"),
        okText: tr("Chuyển"),
        cancelText: tr("Hủy"),
      }));
    }

    /** Cùng một cây cột sắp bị đếm hai lần, một lần bằng nhãn và một lần bằng hình: phải hỏi. */
    async function okDouble(d) {
      if (!d.n) return true;
      return !!(await uiConfirm(
        tr("{n} vị trí nằm ngay cạnh tag đã đếm bằng cách khác ({list}). Nếu là cùng một cấu kiện, chúng sẽ bị cộng hai lần.", { n: d.n, list: d.names.join(", ") }),
        { title: tr("Có thể đếm trùng"), okText: tr("Vẫn ghi"), cancelText: tr("Hủy") }
      ));
    }

    function refuse(vi) {
      toast(tr(vi), "bad");
      return false;
    }

    // ---- sửa thuộc tính ------------------------------------------------------------

    async function applyForm() {
      const tags = selected();
      if (!tags.length || !tg.touched.size) return;
      const patch = {};
      for (const f of tg.touched) {
        const v = $(INPUTS[f]).value.trim();
        if (f === "name") {
          if (!v) return refuse("Mã không được để trống.");
          patch.name = v;
        } else if (f === "sched") {
          const n = Core.parseCount(v);
          if (n === undefined) return refuse("Số theo bảng thống kê phải là số nguyên, hoặc để trống.");
          patch.sched = n;
        } else patch[f] = f === "size" ? Core.normSize(v) : v;
      }
      const plan = Core.planPatch(tg.tags, tags.map((t) => t.id), patch);
      if (plan.removed.length) {
        for (const r of plan.removed) {
          const twin = plan.changed.find((t) => t.page === r.page && Core.tagKey(t.name) === Core.tagKey(patch.name || r.name));
          const rest = twin ? tg.tags.filter((t) => t.id === twin.id) : [];
          if (!(await okDouble(Core.doubled([r], rest)))) return;
        }
        const lost = plan.lost.length ? "\n\n" + tr("Giá trị khác nhau sẽ lấy theo tag được giữ, bỏ: {list}", { list: plan.lost.join(", ") }) : "";
        const go = await uiConfirm(tr("Trên cùng trang đã có tag {list}. Gộp làm một?", { list: [...new Set(plan.into)].join(", ") }) + lost, {
          title: tr("Gộp tag"),
          okText: tr("Gộp"),
          cancelText: tr("Hủy"),
        });
        if (!go) return;
      }
      const ids = new Set(plan.changed.map((t) => t.id));
      const ok = await mutate(async (doc, trash, touch) => {
        for (const t of plan.changed) await put(doc, t.id, { ...t, color: patch.name ? Core.pickColor(t.name, tg.tags.filter((x) => !ids.has(x.id)).concat({ name: t.name, color: t.color })) : t.color }, trash, touch);
        for (const t of plan.removed) {
          Store.remove(doc, t.id, trash);
          touch(t.page);
        }
      });
      if (ok) done(tr("Đã sửa {n} tag.", { n: plan.changed.length }));
    }

    async function removeSelected() {
      const tags = selected();
      if (!tags.length) return;
      const ok = await uiConfirm(tr("Xoá {n} tag với {k} điểm khỏi file PDF? Có thể hoàn tác bằng Ctrl+Z.", { n: tags.length, k: Core.tagTotal(tags) }), {
        title: tr("Xoá tag"),
        okText: tr("Xoá"),
        cancelText: tr("Hủy"),
      });
      if (!ok) return;
      await mutate(async (doc, trash, touch) => {
        for (const t of tags) {
          Store.remove(doc, t.id, trash);
          touch(t.page);
        }
      });
    }

    async function dropPoint() {
      const t = tg.cur && byId(tg.cur.id);
      if (!t) return;
      const k = tg.cur.k;
      const pts = t.pts.filter((_, i) => i !== k);
      await mutate(async (doc, trash, touch) => {
        if (pts.length) return put(doc, t.id, { ...t, pts }, trash, touch);
        Store.remove(doc, t.id, trash);
        touch(t.page);
      });
    }

    // ---- thêm / bỏ điểm bằng chuột (bản nháp) ----------------------------------------

    async function startDraft(base) {
      if (tg.busy || !ctx.canRun()) return;
      if (!(await load()) || tg.error || tg.busy) return refuse("Không đọc được tag trong file này."); // đánh dấu được mà không ghi được thì mất công
      tg.placing = null;
      tg.cur = null;
      tg.draft = { base, add: [], order: [] };
      $("viewer").classList.add("capture-mode");
      ctx.drawAll();
      ctx.sync();
    }

    const draftCount = () => (tg.draft ? tg.draft.order.length : 0);

    function endModes() {
      tg.draft = null;
      tg.placing = null;
      $("viewer").classList.remove("capture-mode");
    }

    /** Tag thuộc về bản nháp: cùng mã, cùng kích thước, ở bất kỳ trang nào. */
    const inDraft = (t) => Core.sameTag({ ...tg.draft.base, page: t.page }, t);

    function draftClick(page, x, y) {
      const d = tg.draft;
      const near = (b) => x >= b[0] - 3 && x <= b[2] + 3 && y >= b[1] - 3 && y <= b[3] + 3;
      const a = d.add.findIndex((p) => p.page === page && near(p.bbox));
      if (a >= 0) {
        d.order.splice(d.order.indexOf(d.add[a]), 1);
        d.add.splice(a, 1);
        return ctx.drawAll(), ctx.sync();
      }
      for (const t of tg.tags) {
        if (t.page !== page || !inDraft(t)) continue;
        const k = t.pts.findIndex((p) => near(p.bbox));
        if (k < 0) continue;
        const mark = d.order.find((o) => o.id === t.id && o.k === k);
        if (mark) d.order.splice(d.order.indexOf(mark), 1);
        else d.order.push({ id: t.id, k });
        return ctx.drawAll(), ctx.sync();
      }
      const p = { page, bbox: [x - MARK / 2, y - MARK / 2, x + MARK / 2, y + MARK / 2], src: "manual" };
      d.add.push(p);
      d.order.push(p);
      ctx.drawAll();
      ctx.sync();
    }

    function undoPoint() {
      const d = tg.draft;
      const last = d && d.order.pop();
      if (!last) return;
      const i = d.add.indexOf(last);
      if (i >= 0) d.add.splice(i, 1);
      ctx.drawAll();
      ctx.sync();
    }

    /**
     * Ghi bản nháp. Trả true nếu không còn gì đang chờ. Ghi hỏng thì bản nháp CÒN NGUYÊN (người dùng vừa bấm tay
     * từng điểm), và nơi gọi — Lưu file — phải dừng lại.
     */
    function finish() {
      tg.finishing = tg.finishing || commitDraft().finally(() => (tg.finishing = null)); // bấm Ctrl+S hai lần vẫn chỉ ghi một lần
      return tg.finishing;
    }

    async function commitDraft() {
      await tg.running;
      const d = tg.draft;
      if (!d) {
        if (tg.placing) endModes(), ctx.sync();
        return true;
      }
      if (!d.order.length) {
        endModes();
        ctx.drawAll();
        ctx.sync();
        return true;
      }
      // Bỏ trước (theo đúng đối tượng điểm nên chỉ số không bị xô), thêm sau, qua cùng một luật chống trùng với lần đếm máy.
      const drop = new Set(d.order.filter((o) => o.id != null && byId(o.id)).map((o) => byId(o.id).pts[o.k]));
      const left = tg.tags.map((t) => (t.pts.some((p) => drop.has(p)) ? { ...t, pts: t.pts.filter((p) => !drop.has(p)) } : t));
      const fresh = [...new Set(d.add.map((p) => p.page))].map((page) => ({
        ...d.base, id: undefined, page, ...(page === d.base.page ? null : { floor: "", zone: "", note: "" }), // trang khác thường là tầng khác
        pts: d.add.filter((p) => p.page === page).map((p) => ({ bbox: p.bbox, src: p.src })),
      }));
      const plan = Core.planSave(fresh, left, "add");
      for (const t of left) {
        const now = byId(t.id);
        const c = plan.changes.find((x) => x.target === t);
        if (c) c.target = now;
        else if (t !== now) plan.changes.push({ target: now, tag: t });
      }
      if (!(await okMove(plan.moved)) || !(await okDouble(Core.doubled(fresh, planned(plan))))) return false;
      if (plan.changes.length && !(await applyChanges(plan.changes))) return false;
      endModes();
      ctx.drawAll();
      ctx.sync();
      return true;
    }

    async function cancelDraft() {
      if (draftCount() && !(await uiConfirm(tr("Bỏ {n} thay đổi vừa đánh dấu?", { n: draftCount() }), { okText: tr("Bỏ"), cancelText: tr("Tiếp tục đánh dấu") }))) return;
      endModes();
      ctx.drawAll();
      ctx.sync();
    }

    function startNew() {
      const name = $("tg-new-name").value.trim();
      if (!name) {
        $("tg-new-name").focus();
        return refuse("Gõ mã cần đếm trước đã.");
      }
      const p = Core.parseLabel(name.toUpperCase());
      const base = { name: p.kind === "code" ? p.show : name, size: (p.kind === "code" && p.size) || "", cat: "", floor: "", zone: "", mat: "", note: "", sched: null };
      $("tg-new-name").value = "";
      startDraft(base);
    }

    // ---- bảng trên bản vẽ --------------------------------------------------------------

    function startPlacing(id) {
      if (tg.busy || !ctx.canRun()) return;
      if (tg.placing) endModes();
      else {
        tg.placing = { id };
        $("viewer").classList.add("capture-mode");
      }
      ctx.sync();
    }

    async function placeTable(page, x, y) {
      const { id } = tg.placing;
      const scope = $("tg-scope").value === "page" ? "page" : "all";
      endModes();
      await mutate(async (doc, trash, touch) => {
        const now = Store.read(doc);
        const old = id ? now.tables.find((t) => t.id === id) : null;
        const map = Store.pageMap(doc.getPages()[page - 1]);
        if (old) {
          Store.remove(doc, id, trash); // có thể sang trang khác nên xóa rồi chèn mới
          touch(old.page);
        }
        const tb = { page, at: map.toUser(x, y), rot: map.rot, scope: old ? old.scope : scope };
        await drawTable(doc, null, tb, now.tags, trash, touch);
      });
    }

    async function removeTable(id) {
      await mutate(async (doc, trash, touch) => {
        const tb = tg.tables.find((t) => t.id === id);
        if (!tb || !Store.remove(doc, id, trash)) return false;
        touch(tb.page);
      });
    }

    const staleTables = () => tg.tables.filter((tb) => tb.sig !== Core.tableSig(tg.tags, tb.page, tb.scope));

    // ---- vẽ bảng điều khiển ---------------------------------------------------------------

    function warnings() {
      const out = [];
      if (tg.error) out.push(tr("Không đọc được tag trong file này: {msg}", { msg: tg.error }));
      if (tg.unread.length) out.push(tr("Trang {p}: có {n} tag không đọc được (hỏng, hoặc do bản Nabu mới hơn ghi). Chúng không được cộng và được giữ nguyên trong file.", { p: Core.pageText([...new Set(tg.unread)]), n: tg.unread.length }));
      const stale = staleTables();
      if (stale.length) out.push(tr("Bảng ở trang {p} không còn khớp với tag (trang bị xoá, thêm, sắp lại, hoặc bảng quá lớn). Bấm “Dựng lại bảng”.", { p: Core.pageText([...new Set(stale.map((t) => t.page))]) }));
      const moved = tg.tags.filter((t) => t.moved);
      if (moved.length) out.push(tr("{list}: hình của tag đã bị phần mềm khác dời đi, không còn nằm đúng điểm đếm.", { list: moved.map(label).join(", ") }));
      const lost = tg.tags.filter((t) => t.outside);
      if (lost.length) out.push(tr("{list}: có điểm nằm ngoài phần trang nhìn thấy (trang đã bị cắt) nhưng vẫn đang được cộng.", { list: lost.map(label).join(", ") }));
      const diff = tg.tags.filter((t) => t.sched != null && t.sched !== t.pts.length);
      if (diff.length) out.push(tr("Lệch với bảng thống kê: {list}", { list: diff.map((t) => `${label(t)} ${t.pts.length}/${t.sched}`).join(", ") }));
      return out;
    }

    const label = (t) => `${t.name} ${tr("tr. {p}", { p: t.page })}`;

    function status() {
      if (tg.busy) return tr("Đang ghi vào PDF…");
      if (tg.draft) return tr("Bấm lên bản vẽ để thêm điểm {name}, bấm vào điểm đã có để bỏ. Ctrl+Z: lùi một điểm.", { name: tg.draft.base.name });
      if (tg.placing) return tr("Bấm lên bản vẽ vào chỗ đặt góc trên bên trái của bảng. Esc để thôi.");
      if (tg.bytes !== state.bytes) return tr("Đang đọc tag trong file…");
      if (!tg.tags.length) return tr("File này chưa có tag. Đếm Theo nhãn hoặc Theo hình rồi bấm “Lưu thành tag”, hoặc đếm tay bên dưới.");
      return "";
    }

    function render() {
      const lock = tg.busy || !!tg.draft || !!tg.placing || !!tg.error || tg.bytes !== state.bytes;
      $("tg-status").textContent = status();
      const warn = $("tg-warn");
      warn.textContent = "";
      if (tg.bytes === state.bytes) for (const w of warnings()) warn.appendChild(el("li", "", w));

      const box = $("tg-rows");
      box.textContent = "";
      const sorted = tg.tags.slice().sort((a, b) => a.page - b.page || Core.tagKey(a.name).localeCompare(Core.tagKey(b.name), "vi", { numeric: true }));
      for (const t of sorted) {
        const row = el("div", "tk-row tg-row" + (tg.sel.has(t.id) ? " current" : ""));
        row.dataset.tag = t.id;
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = tg.sel.has(t.id);
        cb.disabled = lock;
        cb.setAttribute("aria-label", label(t));
        const dot = el("span", "tg-dot");
        dot.style.background = t.color;
        const go = el("button", "tg-go");
        go.type = "button";
        go.append(el("span", "tk-name", t.name), el("span", "tk-size", [t.size, t.cat, t.floor].filter(Boolean).join(" · ")), el("span", "tk-pp", tr("tr. {p}", { p: t.page })));
        const bad = t.sched != null && t.sched !== t.pts.length;
        go.appendChild(el("span", "tk-count" + (bad ? " tg-bad" : ""), bad ? `${t.pts.length}/${t.sched}` : String(t.pts.length)));
        row.append(cb, dot, go);
        box.appendChild(row);
      }
      const sum = $("tg-total");
      sum.hidden = !tg.tags.length;
      const sel = selected();
      sum.textContent = sel.length && sel.length < tg.tags.length
        ? tr("Đang chọn: {k} · Tổng: {n}", { k: Core.tagTotal(sel), n: Core.tagTotal(tg.tags) })
        : tr("Tổng: {n}", { n: Core.tagTotal(tg.tags) });
      $("tg-all").disabled = lock || !tg.tags.length;
      $("tg-all").textContent = sel.length && sel.length === tg.tags.length ? tr("Bỏ chọn tất cả") : tr("Chọn tất cả");

      const cur = tg.cur && byId(tg.cur.id);
      $("tg-cur").hidden = !cur || !!tg.draft;
      if (cur) $("tg-pos").textContent = `${cur.name} · ${tg.cur.k + 1}/${cur.pts.length}`;
      $("tg-drop").disabled = lock;

      $("tg-draft").hidden = !tg.draft;
      $("tg-done").textContent = tr("Xong ({n})", { n: draftCount() });
      $("tg-done").disabled = $("tg-cancel").disabled = tg.busy;
      $("tg-newbar").hidden = !!tg.draft;
      $("tg-new").disabled = $("tg-new-name").disabled = lock;

      renderForm(sel, lock);

      $("tg-table").disabled = tg.busy || !!tg.draft || !tg.tags.length || tg.bytes !== state.bytes;
      $("tg-table").classList.toggle("active", !!tg.placing);
      $("tg-scope").disabled = lock;
      $("tg-rebuild").hidden = !staleTables().length;
      $("tg-rebuild").disabled = lock;
      const list = $("tg-tables");
      list.textContent = "";
      for (const tb of tg.tables) {
        const row = el("div", "tk-row tg-row");
        const go = el("button", "tg-go", tr("Bảng ở trang {p}", { p: tb.page }) + " · " + (tb.scope === "page" ? tr("chỉ trang đó") : tr("mọi trang")));
        go.type = "button";
        go.dataset.go = tb.id;
        const mv = el("button", "", tr("Dời"));
        mv.dataset.move = tb.id;
        const rm = el("button", "", tr("Xoá"));
        rm.dataset.del = tb.id;
        for (const b of [mv, rm]) {
          b.type = "button";
          b.disabled = lock;
        }
        row.append(go, mv, rm);
        list.appendChild(row);
      }
      $("tg-xlsx").disabled = $("tg-csv").disabled = lock || !tg.tags.length;
    }

    /** Ô thuộc tính. Đang gõ dở thì không ghi đè; đổi lựa chọn thì nạp lại hết (nếu không, chữ của tag trước sẽ ghi sang tag này). */
    function renderForm(sel, lock) {
      $("tg-form").hidden = !sel.length || !!tg.draft;
      const ids = sel.map((t) => t.id).join("|");
      if (ids !== tg.form) {
        tg.form = ids;
        tg.touched.clear();
        const c = Core.commonFields(sel);
        for (const f of Core.FIELDS) {
          const inp = $(INPUTS[f]);
          inp.value = c[f] == null ? "" : c[f];
          inp.placeholder = c[f] == null ? tr("(nhiều giá trị)") : "";
        }
        for (const f of ["cat", "floor", "zone", "mat"]) {
          const dl = $("tg-list-" + f);
          dl.textContent = "";
          const seen = new Set(tg.tags.map((t) => t[f]).filter(Boolean));
          if (f === "cat") for (const v of ["Cột", "Cọc", "Đài móng", "Móng", "Dầm", "Giằng", "Sàn", "Vách"]) seen.add(tr(v));
          for (const v of seen) {
            const o = el("option");
            o.value = v;
            dl.appendChild(o);
          }
        }
      }
      $("tg-form-title").textContent = sel.length === 1 ? label(sel[0]) : tr("Sửa {n} tag đang chọn — chỉ ô nào bạn sửa mới được ghi", { n: sel.length });
      for (const f of Core.FIELDS) $(INPUTS[f]).disabled = lock;
      $("tg-apply").disabled = lock || !tg.touched.size;
      $("tg-delete").disabled = lock;
      $("tg-points").hidden = sel.length !== 1;
      $("tg-points").disabled = lock;
    }

    /** Vẽ vào lớp sáng của trang `p` (từ 1). `box(cls, bbox, scale, pad)` là của panel. */
    function layer(p, root, box, s) {
      const d = tg.draft;
      if (tg.bytes !== state.bytes) return;
      for (const t of tg.tags) {
        if (t.page !== p) continue;
        const mine = d && inDraft(t);
        t.pts.forEach((pt, k) => {
          const gone = d && d.order.some((o) => o.id === t.id && o.k === k);
          const cur = !d && tg.cur && tg.cur.id === t.id && tg.cur.k === k;
          const n = box("tk-hl tag" + (gone ? " off" : "") + (cur ? " current" : "") + (d ? (mine ? "" : " dim") : tg.sel.has(t.id) ? " sel" : ""), pt.bbox, s, 2);
          n.dataset.tag = t.id;
          n.dataset.k = k;
          n.style.setProperty("--tag", t.color);
          n.title = `${t.name} (${k + 1}/${t.pts.length})`;
          root.appendChild(n);
        });
      }
      if (d) {
        for (const a of d.add) {
          if (a.page !== p) continue;
          const n = box("tk-hl add", a.bbox, s, 0);
          n.title = tr("Điểm mới — bấm để bỏ");
          root.appendChild(n);
        }
      }
    }

    // ---- đi tới từng điểm ---------------------------------------------------------------------

    function goPoint(id, k) {
      const t = byId(id);
      if (!t) return;
      tg.cur = { id, k: ((k % t.pts.length) + t.pts.length) % t.pts.length };
      ctx.sync();
      ctx.goToPage(t.page, t.pts[tg.cur.k].bbox);
    }

    function onLayerClick(node) {
      if (tg.busy) return;
      tg.sel = new Set([node.dataset.tag]);
      tg.cur = { id: node.dataset.tag, k: Number(node.dataset.k) };
      ctx.drawAll();
      ctx.sync();
    }

    function onPageClick(page, x, y) {
      if (tg.busy) return;
      if (tg.placing) placeTable(page, x, y);
      else if (tg.draft) draftClick(page, x, y);
    }

    // ---- xuất ------------------------------------------------------------------------------------

    function exportTables() {
      const info = [
        [tr("File"), state.name || "document.pdf"],
        [tr("Nguồn số liệu"), tr("Tag đã lưu trong file PDF")],
        [tr("Trang có tag"), Core.pageText([...new Set(tg.tags.map((t) => t.page))].sort((a, b) => a - b))],
        ...warnings().map((w) => [tr("Lưu ý"), w]),
        [tr("Lưu ý"), tr("Mã đếm theo nhãn là số NHÃN trên bản vẽ. Dầm, giằng liên tục có thể có nhiều nhãn cho một cấu kiện.")],
      ];
      return Core.tagExportTables(tg.tags, { t: tr, info });
    }

    // ---- gắn nút -----------------------------------------------------------------------------------

    for (const f of Core.FIELDS) {
      $(INPUTS[f]).addEventListener("input", () => {
        tg.touched.add(f);
        $("tg-apply").disabled = false;
      });
      $(INPUTS[f]).addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        applyForm();
      });
    }
    $("tg-apply").onclick = applyForm;
    $("tg-delete").onclick = removeSelected;
    $("tg-points").onclick = () => selected().length === 1 && startDraft({ ...selected()[0], sched: null });
    $("tg-new").onclick = startNew;
    $("tg-new-name").addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      startNew();
    });
    $("tg-done").onclick = finish;
    $("tg-cancel").onclick = cancelDraft;
    $("tg-all").onclick = () => {
      tg.sel = new Set(tg.sel.size === tg.tags.length ? [] : tg.tags.map((t) => t.id));
      ctx.drawAll();
      ctx.sync();
    };
    $("tg-rows").onclick = (e) => {
      const row = e.target.closest("[data-tag]");
      if (!row || tg.busy || tg.draft) return;
      const id = row.dataset.tag;
      if (e.target.type === "checkbox") {
        tg.sel.has(id) ? tg.sel.delete(id) : tg.sel.add(id);
        ctx.drawAll();
        return ctx.sync();
      }
      if (!e.target.closest(".tg-go")) return;
      if (e.ctrlKey) {
        tg.sel.has(id) ? tg.sel.delete(id) : tg.sel.add(id);
        ctx.drawAll();
        return ctx.sync();
      }
      tg.sel = new Set([id]);
      goPoint(id, tg.cur && tg.cur.id === id ? tg.cur.k + 1 : 0); // bấm lại cùng dòng = sang điểm kế
    };
    $("tg-prev").onclick = () => tg.cur && goPoint(tg.cur.id, tg.cur.k - 1);
    $("tg-next").onclick = () => tg.cur && goPoint(tg.cur.id, tg.cur.k + 1);
    $("tg-drop").onclick = dropPoint;
    $("tg-table").onclick = () => startPlacing(null);
    $("tg-rebuild").onclick = () => mutate(async () => "tables"); // write() tự dựng lại bảng nào đã cũ
    $("tg-tables").onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.move) startPlacing(b.dataset.move);
      else if (b.dataset.del) removeTable(b.dataset.del);
      else {
        const tb = tg.tables.find((t) => t.id === b.dataset.go);
        const m = tb && state.pageMetas[tb.page - 1];
        if (!m) return;
        const [x, y] = m.page.getViewport({ scale: 1 }).convertToViewportPoint(tb.at[0], tb.at[1]);
        ctx.goToPage(tb.page, [x, y, x + 1, y + 1]);
      }
    };

    return {
      get picking() {
        return !!(tg.draft || tg.placing);
      },
      get pending() {
        return draftCount();
      },
      get adding() {
        return !!tg.draft;
      },
      get busy() {
        return tg.busy;
      },
      load, forget, save, finish, undoPoint, render, layer, onLayerClick, onPageClick, exportTables, warnings,
      stopPlacing: () => tg.placing && (endModes(), ctx.sync()),
      count: () => tg.tags.length,
    };
  }

  window.TakeoffTags = { create };
})();
