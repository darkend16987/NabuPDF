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
 * BÊ TÔNG (BI-153): các ô cách tính, tiết diện, chiều cao, cao độ là thuộc tính của tag; tỷ lệ trang đặt bằng bốn cú bấm
 * (hai đầu đoạn chuẩn, hai đầu đoạn kiểm), bắt vào đầu nét vector. Mọi con số do takeoff-volume.js tính.
 *
 * SÀN (BI-154): vẽ bao và lỗ bằng chuột ở takeoff-slab.js, DẦM (BI-155) cũng vậy, mỗi nhịp hai cú bấm. VÁCH và CỬA (BI-156): vẽ ở takeoff-slab.js, cửa ghi trong từng tag, danh mục cửa của cả file ở saveDoors(). Trạng thái `tg.area` đi qua cùng các cửa finish(), endModes(), khóa nút.
 *
 * Nạp SAU app.js, takeoff-core.js, takeoff-store.js, takeoff-slab.js và TRƯỚC takeoff-panel.js; chỉ công bố window.TakeoffTags (BI-14).
 */
(function () {
  const Core = window.TakeoffCore;
  const Store = window.TakeoffStore;
  const Vol = window.TakeoffVolume;
  const Line = window.TakeoffLine;
  const Wall = window.TakeoffWall;
  const $ = (id) => document.getElementById(id);
  const tr = (vi, params) => (window.t ? window.t(vi, params) : vi);
  const INPUTS = { name: "tg-name", size: "tg-size", cat: "tg-cat", floor: "tg-floor", zone: "tg-zone", mat: "tg-mat", note: "tg-note", sched: "tg-sched", calc: "tg-calc", sec: "tg-sec", unit: "tg-unit", h: "tg-h", z0: "tg-z0", z1: "tg-z1", s: "tg-sl", th: "tg-th", doors: "tg-dr", conc: "tg-cn", tf: "tg-tf", tp: "tg-tp" };
  const PICKS = ["calc", "tf"]; // ô chọn, không phải ô gõ
  const HINTS = { sec: "220x400, D400", unit: "1,25", h: "700", z0: "-0,700", z1: "+3,600", s: "120", th: "200", doors: "D1 900x2200 x2; S1 x1", conc: "LT1 1300x100 x2", tp: "2900" };
  const MARK = 10; // cạnh của một điểm đặt tay (pt)

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /**
   * ctx (do takeoff-panel.js đưa vào):
   *   canRun()       tài liệu, engine, chế độ chỉnh sửa — như mọi lối vào khác của bảng
   *   shown()        thẻ Đã lưu đang hiện
   *   keep(bytes)    kết quả đếm đang có vẫn đúng với bytes này (ta chỉ thêm chú thích, mà lần quét bỏ qua chú thích)
   *   ends(page)     điểm bắt của một trang, do sidecar đọc từ nét vector
   *   drawAll()      vẽ lại lớp sáng;  goToPage(p, bbox)  cuộn tới một chỗ;  sync()  vẽ lại cả bảng
   */
  function create(ctx) {
    const tg = {
      bytes: null, // phiên bản tài liệu mà `tags`, `tables` nói về
      tags: [],
      tables: [],
      scales: [],
      set: { levels: [], rule: "under", locked: false },
      unread: [],
      error: null,
      loadSeq: 0,
      sel: new Set(),
      cur: null, // { id, k }: điểm đang xem
      formSep: "", // dấu thập phân đang dùng trong các ô
      form: "", // các id mà ô thuộc tính đang nói về
      touched: new Set(), // ô người dùng đã sửa
      draft: null, // { base, add: [{ page, bbox, src }], order: [điểm thêm | { id, k } điểm bỏ] }
      said: false, // write() đã hiện một lời báo mà lời "xong" không được đè lên
      placing: null, // null | { id: null | id bảng cần dời }
      cal: null, // đang đặt tỷ lệ: { page, box: null (cả trang) | [góc, góc đối diện] của vùng, pts: [{ x, y, snap }], ends: null | [x, y, …], why }
      area: null, // đang vẽ sàn hoặc dầm: { base, fixed, page, ring, regions, steps, ends, why }
      setShown: null, // cao độ tầng mà ô nhập đang nói về
      doorsShown: null, // danh mục cửa mà ô nhập đang nói về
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
      tg.scales = data.scales;
      tg.set = data.set;
      tg.unread = data.unread;
      tg.sel = new Set([...tg.sel].filter(byId));
      if (tg.cur && !(byId(tg.cur.id) && byId(tg.cur.id).pts[tg.cur.k])) tg.cur = null;
      tg.form = "";
    }

    const NOTHING = () => ({ tags: [], tables: [], scales: [], set: { levels: [], rule: "under", locked: false }, unread: [] });

    function forget() {
      tg.loadSeq++;
      tg.bytes = null;
      tg.error = null;
      endModes();
      take(NOTHING());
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
      if (tg.area && tg.bytes && !tg.busy) {
        const n = slab.count();
        endModes();
        if (n) toast(tr("Tài liệu vừa thay đổi nên phần đang vẽ chưa ghi đã bị bỏ, hãy vẽ lại."), "bad");
      }
      if (tg.cal && tg.bytes && !tg.busy) {
        endModes();
        toast(tr("Tài liệu vừa thay đổi, hãy đặt lại tỷ lệ trang."), "bad");
      }
      const seq = ++tg.loadSeq;
      ctx.sync(); // khóa các nút ngay: danh sách đang hiện là của bản cũ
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
      take(data || NOTHING());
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
      const lines = [model.header, ...model.rows.map((r) => r.map(cut)), model.foot];
      const foot = [tr("Đếm trên trang {p}", { p: Core.pageText(model.pages) || "–" }), ...model.notes];
      let fs = Math.max(7, Math.min(18, Math.min(map.width, map.height) / 90));
      const lay = () => {
        const cols = model.header.map((_, c) => Math.max(...lines.map((l, r) => measure(`${r === 0 || r === lines.length - 1 ? "bold " : ""}${fs}px ${FONT}`, l[c]))) + fs * 1.2);
        const tw = cols.reduce((a, b) => a + b, 0);
        const fw = Math.max(...foot.map((l) => measure(`${fs * 0.8}px ${FONT}`, l))) + fs * 0.6;
        return { cols, row: fs * 1.75, tw, w: Math.max(tw, fw), h: fs * 1.75 * lines.length + fs * (0.4 + 1.1 * foot.length) };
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
        g.fillRect(0, 0, L.tw, L.row);
        g.textBaseline = "middle";
        g.strokeStyle = "#111827";
        g.lineWidth = Math.max(0.4, fs / 16);
        lines.forEach((line, r) => {
          let x = 0;
          g.font = `${r === 0 || r === lines.length - 1 ? "bold " : ""}${fs}px ${FONT}`;
          line.forEach((v, c) => {
            g.strokeRect(x, r * L.row, L.cols[c], L.row);
            g.fillStyle = "#111827";
            const right = model.right.includes(c);
            g.textAlign = right ? "right" : "left";
            g.fillText(v, right ? x + L.cols[c] - fs * 0.6 : x + fs * 0.6, (r + 0.53) * L.row);
            x += L.cols[c];
          });
        });
        g.font = `${fs * 0.8}px ${FONT}`;
        g.textAlign = "left";
        g.fillStyle = "#4b5563";
        foot.forEach((l, i) => g.fillText(l, fs * 0.3, lines.length * L.row + fs * (0.75 + 1.1 * i)));
      });
    }

    // ---- ghi --------------------------------------------------------------------

    /**
     * Một thao tác = một lần ghi = một bước hoàn tác. `work(doc, trash, touch)` sửa tài liệu và gọi touch(trang) cho
     * trang phải vẽ lại; trả false nếu không có gì để ghi. Mọi thứ có thể ném lỗi đều xong TRƯỚC commitBytes (BI-3).
     */
    function mutate(work, base = tg.bytes) {
      if (tg.busy || !ctx.canRun()) return Promise.resolve(false);
      // `work` dùng các tag đã đọc từ `base`. Ctrl+Z ngay trước đó, hay trong lúc hộp hỏi đang mở, mà vẫn ghi là đè tag cũ lên
      // tài liệu vừa hoàn tác: điểm biến mất mà vẫn báo thành công.
      if (!base || base !== state.bytes || base !== tg.bytes) return Promise.resolve(refuse("Tài liệu vừa thay đổi, hãy thử lại."));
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
        if (tb.sig === Core.tableSig(now.tags, tb.page, tb.scope, noteOf(now)) && !tb.moved) continue;
        try {
          await drawTable(doc, tb.id, tb, now, trash, touch);
          out.done++;
        } catch (err) {
          out.error = err;
        }
      }
      return out;
    }

    /** Báo thành công, trừ khi write() vừa nói một điều quan trọng hơn. */
    const done = (msg) => tg.said || toast(msg, "good");

    const sep = () => (window.I18N && window.I18N.getLang() === "en" ? "." : ",");
    /** Điều phải ghi dưới bảng để người đọc hiểu đúng m³. */
    const noteOf = (d) => ({ rule: d.set.rule, dev: d.scales.map((s) => [s.page, s.dev, s.n]) });
    /** "3" hoặc "3, vùng 1": đứng sau chữ "trang". */
    const place = (s) => Core.scaleName(s.page, s.n, tr);

    async function drawTable(doc, id, tb, now, trash, touch) {
      const model = Core.drawingTable(now.tags, tb.page, tb.scope, tr, { sep: sep(), note: noteOf(now) });
      const map = Store.pageMap(doc.getPages()[tb.page - 1], tb.rot);
      const art = await tableArt(model, map);
      // Đặt sát mép thì kéo bảng vào trong trang, không để cụt mất cột Số lượng.
      const [x, y] = map.toView(tb.at[0], tb.at[1]);
      const at = map.toUser(Math.max(0, Math.min(x, map.width - art.w)), Math.max(0, Math.min(y, map.height - art.h)));
      await Store.writeTable(doc, id, { ...tb, at, sig: model.sig }, art, tr("Bảng đếm cấu kiện: {n}", { n: model.total }), trash);
      touch(tb.page);
    }

    async function put(doc, id, tag, trash, touch, scales = tg.scales) {
      tag = rescale(tag, scales); // điểm vừa thêm, bớt hay đổi bề dày thì tỷ lệ gắn sẵn không còn đúng
      const named = tag.pts.some((p) => p.src === "shape" || p.src === "manual" || p.ring || p.seg || p.path);
      const made = await Store.writeTag(doc, id, tag, named ? await nameArt(tag) : null, trash);
      touch(tag.page);
      return made;
    }

    const rescale = (t, scales) => Vol.setScale({ ...t, pts: t.pts.map((p) => ({ ...p })) }, scales.filter((s) => s.page === t.page));

    /** Tag có con số đổi khi các tỷ lệ thành `next`. Thêm vùng thì chỉ kể cái đang có số; xoá vùng thì kể cả cái chưa có số bỗng ra số. */
    function shifted(page, next, gone) {
      const sum = (t) => t.k > 0 && t.pts.map((p) => p.k || t.k).join();
      return tg.tags.filter((t) => {
        if (t.page !== page || t.moved || !["shape", "len"].includes(t.calc) || !(gone || t.k > 0)) return false;
        return sum(t) !== sum(rescale(gone ? unmark(t, gone) : t, next));
      });
    }
    /** Người dùng tự xoá vùng `n`: các hình trong nó, hoặc vắt qua ranh, được tính lại từ đầu. */
    const unmark = (t, n) => ({ ...t, pts: t.pts.map((p) => (p.was === n || p.was < 0 ? { ...p, was: 0 } : p)) });

    /** Ghi kế hoạch của planSave. Tag mới được chọn sẵn để người dùng gán thuộc tính ngay. */
    async function applyChanges(changes, base) {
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
      }, base);
      if (ok) {
        tg.sel = new Set(tg.tags.filter((t) => want.some((w) => Core.sameTag(w, t))).map((t) => t.id));
        tg.form = "";
      }
      return ok;
    }

    /** Lưu kết quả đếm đang có thành tag. Trả true nếu đã ghi. */
    async function save(fresh) {
      if (!(await load())) return refuse(tg.error ? "Không đọc được tag trong file này." : "Tài liệu vừa thay đổi, hãy thử lại.");
      const base = tg.bytes;
      let plan = Core.planSave(fresh, tg.tags, "add");
      if (plan.nested.length) {
        toast(tr("Có hai hình lồng nhau cùng mang tên {list}. Hãy đặt tên khác cho một hình mẫu, hoặc xóa hình mẫu thừa.", { list: plan.nested.join(", ") }), "bad");
        return false;
      }
      if (!(await okMove(plan.moved))) return false;
      if (plan.resized && !(await uiConfirm(
        tr("{n} điểm đã lưu nay có một hình khác diện tích ở đúng chỗ đó. Lấy hình của lần đếm này? Diện tích và m³ sẽ đổi theo.", { n: plan.resized }),
        { title: tr("Hình khác diện tích"), okText: tr("Lấy hình mới"), cancelText: tr("Hủy") }
      ))) return false;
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
      if (!(await applyChanges(plan.changes, base))) return false;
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
      return !!(await uiConfirm(tr("{n} vị trí này đang thuộc tag khác ({list}). Chuyển sang mã mới? Mỗi vị trí chỉ được đếm một lần.", { n: m.n, list: m.names.join(", ") }) +
        (m.lost.length ? "\n\n" + tr("Các giá trị này của tag cũ không đi theo được, hãy kiểm lại sau khi ghi: {list}", { list: m.lost.map(lostName).join(", ") }) : ""), {
        title: tr("Đổi mã của điểm đã lưu"),
        okText: tr("Chuyển"),
        cancelText: tr("Hủy"),
      }));
    }

    /** Cùng một cây cột sắp bị đếm hai lần, một lần bằng nhãn và một lần bằng hình: phải hỏi. */
    async function okDouble(d) {
      if (!d.n) return true;
      return !!(await uiConfirm(
        tr("{n} vị trí nằm ngay cạnh, hoặc lồng trong, cấu kiện đã đếm ({list}). Nếu là cùng một cấu kiện, chúng sẽ bị cộng hai lần.", { n: d.n, list: d.names.join(", ") }),
        { title: tr("Có thể đếm trùng"), okText: tr("Vẫn ghi"), cancelText: tr("Hủy") }
      ));
    }

    function refuse(vi) {
      toast(tr(vi), "bad");
      return false;
    }

    // ---- sửa thuộc tính ------------------------------------------------------------

    const BAD = {
      calc: "Hãy chọn cách tính.",
      sec: "Tiết diện tính bằng mm, ví dụ 220x400 hoặc D400; hoặc diện tích, ví dụ 0,088 m2. Mỗi cạnh từ 50 mm trở lên.",
      unit: "Thể tích một cái tính bằng m³, ví dụ 1,25.",
      h: "Chiều cao tính bằng mm, số nguyên, ví dụ 700.",
      s: "Chiều dày sàn tính bằng mm, từ 50 đến 3000, ví dụ 120. Dầm không nằm dưới sàn thì gõ 0.",
      th: "Bề dày tính bằng mm, từ 50 đến 3000, ví dụ 200.",
      tp: "Chiều cao trát tính bằng mm, số nguyên, ví dụ 2900. Bỏ trống là trát hết chiều cao tường.",
      z0: "Cao độ tính bằng mét, tối đa 3 số lẻ, ví dụ -0,700 hoặc +3,600. Từ 100 m trở lên phải ghi đủ số lẻ, ví dụ 125,000.",
      z1: "Cao độ tính bằng mét, tối đa 3 số lẻ, ví dụ -0,700 hoặc +3,600. Từ 100 m trở lên phải ghi đủ số lẻ, ví dụ 125,000.",
    };

    const OVER_BAD = "Gõ chiều cao dầm hoặc chiều dày sàn ngay trên tường, tính bằng mm, từ 50 đến 3000, ví dụ 450 hoặc 120. Tường không chạm dầm, sàn thì gõ 0.";
    const CONC_BAD = {
      text: "Chưa hiểu phần này: {bad}. Mỗi loại gõ mã, rộng x cao nhìn trên mặt tường, số lượng, ví dụ LT1 1300x100 x2; mã không có khoảng trắng.",
      size: "Chưa rõ kích thước {bad}: chưa gõ lần nào, hoặc các tường đang ghi khác nhau. Hãy gõ kèm rộng x cao, ví dụ LT1 1300x100 x2.",
      cm: "Kích thước tính bằng mm, từ 50 đến 20000: {bad}",
    };
    const DOOR_BAD = {
      text: "Chưa hiểu phần này: {bad}. Mỗi loại cửa gõ mã, rộng x cao, số lượng, ví dụ D1 900x2200 x2; mã không có khoảng trắng.",
      size: "Chưa biết kích thước cửa {bad}. Lần đầu dùng thì gõ kèm rộng x cao, ví dụ D1 900x2200 x2.",
      cm: "Kích thước cửa tính bằng mm, từ 100 đến 20000: {bad}",
      clash: "Cửa {bad} đã khai là {was}. Muốn đổi kích thước thì sửa ở Danh mục cửa.",
    };

    /** Đọc ô Bê tông trong tường của các tường đang chọn. */
    function readConc(text, tags) {
      const got = Wall.parseDoors(text, Wall.concKnown(tags, tg.tags), Wall.THIN);
      if (got.bad == null) return Wall.doorText(got.list);
      toast(tr(CONC_BAD[got.why], { bad: got.bad }), "bad");
      return undefined;
    }

    /** Đọc ô Cửa của các vách, tường đang chọn. Trả chuỗi chuẩn, hoặc undefined sau khi đã nói sai ở đâu. */
    function readDoors(text, tags) {
      const by = (list, soft) => new Map(Wall.catalogue(list, soft ? [] : tg.set.doors).map((c) => [c.name, { w: c.w, h: c.h, soft }]));
      const [mine, rest] = [by(tags, true), by(tg.tags.filter((t) => !tags.includes(t)), false)];
      const got = Wall.parseDoors(text, (name) => rest.get(name) || mine.get(name));
      if (got.bad == null) return Wall.doorText(got.list);
      toast(tr(DOOR_BAD[got.why], { bad: got.bad, was: got.was }), "bad");
      return undefined;
    }

    async function applyForm() {
      const tags = selected();
      const base = tg.bytes;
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
        } else if (f === "doors") {
          patch.doors = readDoors(v, tags);
          if (patch.doors === undefined) return;
        } else if (f === "conc") {
          patch.conc = readConc(v, tags);
          if (patch.conc === undefined) return;
        } else if (Vol.PARSE[f]) {
          const c = Vol.PARSE[f](v);
          if (c === undefined) return refuse(f === "s" && tags.every((t) => t.kind === "brick") ? OVER_BAD : BAD[f]);
          if (f === "h" && c && tags.some((t) => t.kind === "slab") && !Vol.okDepth("s", Number(c))) return refuse("Chiều dày sàn tính bằng mm, từ 50 đến 3000, ví dụ 120.");
          if (f === "sec" && c && tags.every((t) => t.kind === "beam") && !Line.size(c)) return refuse("Tiết diện dầm tính bằng mm, rộng x cao, ví dụ 220x450.");
          patch[f] = c;
        } else patch[f] = f === "size" ? Core.normSize(v) : v;
      }
      const plan = Core.planPatch(tg.tags, tags.map((t) => t.id), patch);
      if (plan.removed.length) {
        for (const r of plan.removed) {
          const twin = plan.changed.find((t) => t.page === r.page && Core.tagKey(t.name) === Core.tagKey(patch.name || r.name));
          const rest = twin ? tg.tags.filter((t) => t.id === twin.id) : [];
          if (!(await okDouble(Core.doubled([r], rest)))) return;
        }
        const lost = plan.lost.length ? "\n\n" + tr("Giá trị khác nhau sẽ lấy theo tag được giữ, bỏ: {list}", { list: plan.lost.map(lostName).join(", ") }) : "";
        const bare = plan.bare.length ? "\n\n" + tr("Mặt trát hoặc chiều cao trát khai khác nhau nên phần trát để trống, gộp xong hãy khai lại.") : "";
        const sums = [["doors", "Cửa sau khi gộp: {list}"], ["conc", "Bê tông trong tường sau khi gộp: {list}"]].map(([f, say]) => {
          const list = plan.changed.filter((t) => t[f] && plan.into.includes(t.name)).map((t) => `${label(t)}: ${t[f]}`).join("; ");
          return list ? "\n\n" + tr(say, { list }) : "";
        }).join("");
        const go = await uiConfirm(tr("Trên cùng trang đã có tag {list}. Gộp làm một?", { list: [...new Set(plan.into)].join(", ") }) + sums + lost + bare, {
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
      }, base);
      if (ok) done(tr("Đã sửa {n} tag.", { n: plan.changed.length }));
    }

    const lostName = (v) => (v.startsWith("calc:") ? calcName(v.slice(5)) : v);
    const calcName = (v) => ({ none: tr("Không tính khối lượng"), sec: tr("Tiết diện × chiều cao"), shape: tr("Diện tích hình trên bản vẽ × chiều cao"), unit: tr("Nhập thể tích một cái"), len: tr("Chiều dài × rộng × cao") }[v] || tr("Chưa chọn"));

    /** Lấy tiết diện từ kích thước ghi trên nhãn. Nhãn không ghi đơn vị nên phải cho người dùng xem kết quả quy đổi rồi mới ghi. */
    async function secFromLabels() {
      const base = tg.bytes;
      const got = selected().filter((t) => !t.kind).map((t) => ({ t, sec: Vol.secFromLabel(t.size) }));
      const ok = got.filter((g) => g.sec);
      if (!ok.length) return refuse("Không suy được tiết diện từ kích thước trên nhãn. Hãy gõ vào ô Tiết diện.");
      const list = [...new Set(ok.map((g) => `${g.t.name}: ${g.t.size} → ${g.sec} mm`))].join("\n");
      const rest = [...new Set(got.filter((g) => !g.sec).map((g) => g.t.name))].join(", ");
      const yes = await uiConfirm(tr("Số nhỏ hơn 100 trên nhãn được hiểu là cm:") + "\n\n" + list + (rest ? "\n\n" + tr("Không suy được, phải gõ tay: {list}", { list: rest }) : ""), {
        title: tr("Lấy tiết diện từ nhãn"),
        okText: tr("Đúng, ghi vào tag"),
        cancelText: tr("Hủy"),
      });
      if (!yes) return;
      const wrote = await mutate(async (doc, trash, touch) => {
        for (const { t, sec } of ok) await put(doc, t.id, { ...t, calc: "sec", sec }, trash, touch);
      }, base);
      if (wrote) done(tr("Đã sửa {n} tag.", { n: ok.length }));
    }

    async function removeSelected() {
      const tags = selected();
      const base = tg.bytes;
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
      }, base);
    }

    async function dropPoint() {
      const t = tg.cur && byId(tg.cur.id);
      if (!t) return;
      const k = tg.cur.k;
      const pts = t.pts.filter((_, i) => i !== k);
      const ok = await mutate(async (doc, trash, touch) => {
        if (pts.length) return put(doc, t.id, { ...t, pts }, trash, touch);
        Store.remove(doc, t.id, trash);
        touch(t.page);
      });
      // App không biết cửa nào nằm ở đoạn nào, nên không tự bớt; im lặng thì người dùng trừ thừa mà không hay.
      if (ok && pts.length && (t.doors || t.conc)) toast(tr("{name} vẫn đang trừ: {list}. Cái nào nằm ở đoạn vừa bỏ thì sửa lại ở ô Cửa hoặc ô Bê tông trong tường.", { name: t.name, list: [t.doors, t.conc].filter(Boolean).join("; ") }), "bad");
    }

    /** Bỏ lỗ vẽ sau cùng của vùng sàn đang xem. */
    async function dropHole() {
      const t = tg.cur && byId(tg.cur.id);
      const k = tg.cur && tg.cur.k;
      if (!t || !t.pts[k].holes || !t.pts[k].holes.length) return;
      const pts = t.pts.map((p, i) => (i === k ? { ...p, holes: p.holes.slice(0, -1) } : p));
      await mutate((doc, trash, touch) => put(doc, t.id, { ...t, pts }, trash, touch));
    }

    // ---- thêm / bỏ điểm bằng chuột (bản nháp) ----------------------------------------

    async function startDraft(base) {
      if (tg.busy || !ctx.canRun()) return;
      if (!(await load()) || tg.error || tg.busy) return refuse("Không đọc được tag trong file này."); // đánh dấu được mà không ghi được thì mất công
      tg.placing = null;
      tg.cal = null;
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
      tg.cal = null;
      tg.area = null;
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
      if (tg.area) return slab.undo();
      if (tg.cal) return (tg.cal.pts.length ? tg.cal.pts : tg.cal.box || []).pop(), ctx.drawAll(), ctx.sync();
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
      if (tg.area) return slab.commit();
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
      const base = tg.bytes;
      const drop = new Set(d.order.filter((o) => o.id != null && byId(o.id)).map((o) => byId(o.id).pts[o.k]));
      const left = tg.tags.map((t) => (t.pts.some((p) => drop.has(p)) ? { ...t, pts: t.pts.filter((p) => !drop.has(p)) } : t));
      const fresh = [...new Set(d.add.map((p) => p.page))].map((page) => ({
        ...d.base, id: undefined, page, ...(page === d.base.page ? null : { floor: "", zone: "", note: "", h: "", z0: "", z1: "", unit: "" }), // trang khác thường là tầng khác; thể tích một cái đã gồm chiều cao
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
      if (plan.changes.length && !(await applyChanges(plan.changes, base))) return false;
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

    // ---- tỷ lệ trang ------------------------------------------------------------------

    /** Đặt tỷ lệ cho trang đang xem. Bốn cú bấm: hai đầu đoạn chuẩn rồi hai đầu đoạn kiểm. `zone`: của riêng một vùng, khoanh trước bằng hai góc. */
    async function startCal(zone) {
      if (tg.busy || !ctx.canRun()) return;
      if (!(await load()) || tg.busy) return refuse("Không đọc được tag trong file này.");
      endModes();
      tg.cal = { page: currentPageIndex() + 1, box: zone ? [] : null, pts: [], ends: null, why: "" };
      $("tg-cal-a").value = $("tg-cal-b").value = "";
      $("tg-scale").open = true;
      $("viewer").classList.add("capture-mode");
      await loadEnds(tg.cal);
    }

    /** Đọc điểm bắt của trang. Đọc không được thì vẫn đặt tay được, nhưng phải nói là không bắt điểm. */
    async function loadEnds(cal) {
      const { page } = cal; // bản đặt tỷ lệ, hoặc bản vẽ sàn: cùng có page, ends, why
      cal.ends = null;
      cal.lines = [];
      cal.layers = [];
      cal.why = "";
      ctx.sync();
      let ends = [];
      let lines = [];
      let layers = [];
      try {
        const got = await ctx.ends(page);
        ends = got.ends;
        lines = got.segs || []; // sidecar cũ không gửi: chỉ bắt đầu nét
        layers = Vol.byLayer(got);
        if (got.capped) cal.why = tr("Trang có quá nhiều nét nên chỉ đọc được một phần. Hãy phóng to và xem dấu bắt điểm có nằm đúng đầu nét không.");
      } catch (err) {
        cal.why = tr("Không đọc được nét vẽ nên không bắt điểm được ({msg}). Hãy phóng to rồi bấm thật sát.", { msg: err.message });
      }
      if ((tg.cal !== cal && tg.area !== cal) || cal.page !== page) return;
      cal.ends = ends;
      cal.lines = lines;
      cal.layers = layers;
      ctx.sync();
    }

    async function calClick(page, x, y) {
      const c = tg.cal;
      if (page !== c.page) {
        if (marks(c)) return toast(tr("Đang đặt tỷ lệ cho trang {p}, hãy bấm trên trang đó.", { p: c.page }), "bad");
        c.page = page; // cú bấm đầu tiên quyết định trang: "trang đang xem" có thể không phải trang người dùng nghĩ
        await loadEnds(c);
        if (tg.cal !== c || c.page !== page) return;
      }
      if (!c.ends || c.pts.length >= 4) return; // chưa đọc xong nét vẽ thì cú bấm này không bắt được điểm
      if (c.box && c.box.length < 2) return corner(c, x, y);
      const hit = Vol.snap(c.ends, x, y, Math.min(8, 12 / state.scale), 1 / state.scale, c.lines); // 2 px thì ở mức phóng tối đa 500% vẫn không tách được hai nét cách 0,57 pt
      if (hit === "many") return toast(tr("Chỗ này có nhiều đầu nét hoặc giao điểm sát nhau. Hãy phóng to rồi bấm lại để không bắt nhầm."), "bad");
      const q = hit ? { x: hit[0], y: hit[1], snap: true } : { x, y, snap: false };
      const [at, others] = [{ bbox: [q.x, q.y, q.x, q.y] }, tg.scales.filter((s) => s.page === page && s.box)];
      if (c.box && !Vol.within(frame(c.box), at.bbox)) return void refuse("Điểm này nằm ngoài vùng vừa khoanh. Đoạn chuẩn và đoạn kiểm phải nằm trong vùng.");
      const inside = !c.box && others.find((s) => Vol.within(s.box, at.bbox));
      if (inside) return toast(tr("Điểm này nằm trong vùng {n} đã có tỷ lệ riêng. Tỷ lệ chung của trang phải lấy từ hình nằm ngoài các vùng.", { n: inside.n }), "bad");
      c.pts.push(q);
      if (c.pts.length === 2 && !$("tg-cal-a").value) $("tg-cal-a").focus();
      if (c.pts.length === 4 && !$("tg-cal-b").value) $("tg-cal-b").focus();
      ctx.drawAll();
      ctx.sync();
    }

    const marks = (c) => c.pts.length + (c.box || []).length;
    const frame = ([p, q]) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];

    /** Một góc của vùng. Vùng không được chồng lên vùng khác, cũng không được ôm đoạn mà tỷ lệ chung của trang lấy từ đó. */
    function corner(c, x, y) {
      if (c.box.length) {
        const box = frame([c.box[0], [x, y]]);
        const mine = tg.scales.filter((s) => s.page === c.page);
        const foe = mine.find((s) => s.box && Vol.touches(box, { bbox: s.box }));
        if (box[2] - box[0] < 20 || box[3] - box[1] < 20) return void refuse("Vùng quá nhỏ. Hãy bấm góc đối diện, để khung ôm trọn hình vẽ và các đường kích thước của nó.");
        if (foe) return void toast(tr("Vùng này chồng lên vùng {n}. Hãy bấm lại góc đối diện, hoặc xoá vùng {n} trước.", { n: foe.n }), "bad");
        const view = state.pageMetas[c.page - 1].page.getViewport({ scale: 1 });
        const seg = (g) => ({ seg: [...view.convertToViewportPoint(g[0], g[1]), ...view.convertToViewportPoint(g[2], g[3])] });
        if (mine.some((s) => !s.box && [s.a, s.b].some((g) => Vol.touches(box, seg(g))))) return void refuse("Vùng này chứa đoạn đã dùng để đặt tỷ lệ chung của trang. Hãy đặt lại tỷ lệ trang bằng đoạn nằm ngoài vùng trước.");
      }
      c.box.push([x, y]);
      ctx.drawAll();
      ctx.sync();
    }

    /** Kết quả của bốn điểm và hai chiều dài đang có: { k, dev, ratio, … }, { why }, hoặc null nếu còn thiếu. */
    function calNow() {
      const c = tg.cal;
      const la = Vol.parseLen($("tg-cal-a").value, 1e7);
      const lb = Vol.parseLen($("tg-cal-b").value, 1e7);
      if (la === undefined || lb === undefined) return { why: "len" };
      if (!c || c.pts.length < 4 || !la || !lb) return null;
      const seg = (i) => [c.pts[i].x, c.pts[i].y, c.pts[i + 1].x, c.pts[i + 1].y];
      const a = seg(0);
      const b = seg(2);
      return { a, b, la: Number(la), lb: Number(lb), ...Vol.scaleOf(a, Number(la), b, Number(lb)) };
    }

    const CAL_BAD = {
      len: "Chiều dài tính bằng mm, số nguyên, ví dụ 7200.",
      short: "Đoạn quá ngắn nên tỷ lệ sẽ không chính xác. Hãy chọn đoạn dài hơn.",
      same: "Đoạn kiểm phải khác đoạn chuẩn.",
      bad: "Chưa đủ số liệu để tính tỷ lệ.",
    };

    async function saveCal() {
      const s = calNow();
      if (!s) return refuse("Bấm đủ bốn điểm và gõ hai chiều dài trước đã.");
      if (s.why) return refuse(CAL_BAD[s.why]);
      const base = tg.bytes;
      const page = tg.cal.page;
      const box = tg.cal.box && frame(tg.cal.box);
      const n = box ? Store.nextZone(tg.scales.filter((x) => x.page === page)) : undefined;
      const snap = tg.cal.pts.every((p) => p.snap);
      const d = Core.pctText(s.dev, sep());
      if (Math.abs(s.dev) > Vol.MAX_DEV) {
        toast(tr("Đoạn kiểm lệch {d}%: hai đoạn không cùng một tỷ lệ. Kiểm lại số đã gõ và bốn điểm đã bấm.", { d }), "bad");
        return;
      }
      if (Math.abs(s.dev) > Vol.WARN_DEV) {
        const go = await uiConfirm(tr("Đoạn kiểm lệch {d}%, diện tích sẽ lệch khoảng gấp đôi số đó. Có thể gõ nhầm số, bấm lệch, hoặc bản vẽ bị kéo méo.", { d }), {
          title: tr("Tỷ lệ chưa chắc đúng"),
          okText: tr("Vẫn dùng"),
          cancelText: tr("Quay lại"),
        });
        if (!go) return;
      }
      const hit = box ? shifted(page, [...tg.scales, { page, box, n, ok: true, k: s.k }]) : [];
      if (hit.length) {
        const say = tr("Vùng này làm đổi số của các hình đã đo: {list}. Hình nằm gọn trong vùng tính theo tỷ lệ mới, hình vắt qua ranh thành chưa tính.", { list: hit.map(label).join(", ") });
        if (!(await uiConfirm(say, { title: tr("Vùng này có hình đã đo"), okText: tr("Vẫn dùng"), cancelText: tr("Quay lại") }))) return;
      }
      const ratio = ratioText(s);
      const ok = await mutate(async (doc, trash, touch) => {
        const art = box && (await nameArt({ name: tr("Vùng {n}", { n }) + " · " + ratio, color: "#c026d3" }));
        const ref = art && (await doc.embedPng(art.png)).ref;
        Store.writeScale(doc, { page, box, a: s.a, la: s.la, b: s.b, lb: s.lb, snap }, box ? tr("Tỷ lệ vùng {n}: khoảng {r}", { n, r: ratio }) : tr("Tỷ lệ trang: khoảng {r}", { r: ratio }), trash, art && { ...art, ref });
        await refit(doc, page, trash, touch);
      }, base);
      if (!ok) return;
      endModes();
      ctx.drawAll();
      ctx.sync();
      done(tr("Đã ghi tỷ lệ trang {p}: khoảng {r}.", { p: place({ page, n }), r: ratio }));
    }

    /** Ghi lại các tag dựa vào tỷ lệ vừa đổi: thân vách, tường tô theo tỷ lệ, và mỗi hình ghi kèm số vùng của nó. `gone` là vùng vừa xoá. */
    async function refit(doc, page, trash, touch, gone) {
      const d = Store.read(doc);
      for (const old of d.tags) {
        if (old.page !== page || old.moved) continue;
        const t = rescale(gone ? unmark(old, gone) : old, d.scales);
        if (Wall.is(t) || t.pts.some((p, i) => (p.z || 0) !== (old.pts[i].was || 0))) await put(doc, t.id, t, trash, touch, d.scales);
      }
      touch(page);
    }

    const ratioText = (s) => "1:" + (Math.round(s.ratio * 10) / 10).toFixed(1).replace(".", sep());

    function stopCal() {
      endModes();
      ctx.drawAll();
      ctx.sync();
    }

    async function removeScale(id) {
      const s = tg.scales.find((x) => x.id === id);
      if (!s) return;
      const base = tg.bytes;
      // Xoá vùng thì hình trong đó đổi sang tỷ lệ chung của trang: vẫn ra số, mà là số khác. Phải hỏi.
      const hit = s.box ? shifted(s.page, tg.scales.filter((x) => x !== s), s.n) : [];
      const rest = tg.scales.find((x) => x.page === s.page && !x.box && x.ok);
      if (hit.length) {
        const list = hit.map(label).join(", ");
        const say = rest ? tr("Các hình này sẽ tính theo tỷ lệ chung của trang ({r}): {list}", { r: ratioText(rest), list }) : tr("Các hình này sẽ thành chưa tính: {list}", { list });
        if (!(await uiConfirm(say, { title: tr("Xoá tỷ lệ vùng {n}", { n: s.n }), okText: tr("Xoá"), cancelText: tr("Hủy") }))) return;
      }
      await mutate(async (doc, trash, touch) => {
        if (!Store.remove(doc, id, trash)) return false;
        if (s.box) await refit(doc, s.page, trash, touch, s.n);
        touch(s.page);
      }, base);
    }

    async function saveSettings() {
      const base = tg.bytes;
      const got = Vol.parseLevels($("tg-levels").value);
      if (got.bad) {
        toast(got.why
          ? tr("Chiều dày sàn hoặc chiều cao dầm chưa đúng: {line}. Gõ bằng mm, sàn từ 50, dầm từ 100, nhỏ hơn chiều cao tầng; không có thì gõ 0.", { line: got.bad })
          : tr("Dòng này chưa đúng hoặc bị trùng: {line}. Mỗi dòng một tầng, ví dụ: Tầng 2 = 3,600; sàn 120; dầm 450", { line: got.bad }), "bad");
        return;
      }
      const set = { ...tg.set, levels: got.levels, rule: $("tg-rule").value };
      // Cột, vách của file khác: ghi cao độ cho file này không có nghĩa là chúng cũng theo. Tag nào khớp với cao độ mới thì khỏi hỏi.
      const now = (t) => ({ ...t, rule: set.rule, levels: set.rule === "slab" ? undefined : set.levels });
      const apart = tg.tags.filter((t) => Vol.alien(t) && Vol.alien(now(t)));
      const odd = apart.filter((t) => Vol.waits(now(t)));
      const all = odd.length > 0 && (await uiConfirm(
        tr("{list} đã đếm theo sàn, dầm khác với cao độ này, có thể vì trang lấy từ file khác. Tính chúng theo cao độ vừa gõ? Nếu để riêng, chúng vẫn là “chưa tính”.", { list: odd.map(label).join(", ") }),
        { title: tr("Cấu kiện từ file khác"), okText: tr("Tính theo cao độ này"), thirdText: tr("Để riêng"), cancelText: tr("Quay lại") }
      ));
      if (odd.length && !all) return;
      if (await mutate(async (doc) => Store.saveLevels(doc, set, new Set(apart.filter((t) => all !== true || !odd.includes(t)).map((t) => t.id))), base)) done(tr("Đã ghi cao độ tầng."));
    }

    /** Bê tông lanh tô, bổ trụ, giằng: tách riêng hay cộng vào tổng, tùy dự án (chủ dự án chốt 2026-12-28). Ghi ngay khi chọn. */
    async function saveRc() {
      const { rc, ...rest } = tg.set;
      const want = $("tg-rc").value;
      if (tg.busy || want === (rc || "")) return;
      if (await mutate(async (doc) => Store.writeSettings(doc, want ? { ...rest, rc: want } : rest))) done(want ? tr("Bê tông lanh tô, bổ trụ, giằng nay nằm trong tổng bê tông.") : tr("Bê tông lanh tô, bổ trụ, giằng nay tách riêng khỏi tổng bê tông."));
      else ctx.sync();
    }

    // ---- danh mục cửa ------------------------------------------------------------------

    /** Ghi danh mục. Đổi kích thước một loại thì sửa luôn mọi vách có nó, trong cùng một lần ghi (một bước Ctrl+Z). */
    async function saveDoors() {
      const base = tg.bytes;
      const got = Wall.parseCatalogue($("tg-door-list").value);
      if (got.bad != null) return void toast(tr("Dòng này chưa đúng hoặc bị trùng: {line}. Mỗi dòng một loại cửa tính bằng mm, ví dụ: D1 = 900x2200", { line: got.bad }), "bad");
      const size = new Map(got.list.map((d) => [d.name, d]));
      const gone = Wall.catalogue(tg.tags, []).filter((c) => !size.has(c.name));
      if (gone.length) return void toast(tr("Cửa đang được trừ thì chưa bỏ khỏi danh mục được: {list}. Hãy bỏ ở diện vách, tường đó trước.", { list: gone.map((c) => `${c.name} (${c.at.map((a) => label(a.tag)).join(", ")})`).join("; ") }), "bad");
      const off = (d) => d.w !== size.get(d.name).w || d.h !== size.get(d.name).h;
      const fix = tg.tags.filter((t) => Wall.doorsOf(t).some(off));
      if (fix.length && !(await uiConfirm(tr("Kích thước cửa đổi ở {n} diện vách, tường, m² và m³ sẽ tính lại: {list}", { n: fix.length, list: fix.map(label).join(", ") }), { title: tr("Sửa kích thước cửa"), okText: tr("Sửa"), cancelText: tr("Hủy") }))) return;
      const ok = await mutate(async (doc, trash, touch) => {
        Store.writeSettings(doc, { ...tg.set, doors: got.list });
        for (const t of fix) await put(doc, t.id, { ...t, doors: Wall.addDoors(Wall.doorText(Wall.doorsOf(t).map((d) => ({ ...size.get(d.name), n: d.n }))), "") }, trash, touch);
      }, base);
      if (ok) done(tr("Đã ghi danh mục cửa."));
    }

    function renderDoors(lock) {
      const cat = Wall.catalogue(tg.tags, tg.set.doors);
      $("tg-doors").hidden = !!tg.draft || !!tg.area;
      $("tg-doors-title").textContent = tr("Danh mục cửa ({n})", { n: cat.length });
      const shown = JSON.stringify(cat.map((c) => [c.name, c.w, c.h]));
      if (tg.doorsShown !== shown) {
        tg.doorsShown = shown;
        $("tg-door-list").value = cat.map((c) => `${c.name} = ${c.w}x${c.h}`).join("\n");
      }
      $("tg-door-list").disabled = $("tg-doors-save").disabled = lock || tg.set.locked;
      const box = $("tg-door-use");
      box.textContent = "";
      for (const c of cat) {
        const d = el("div", "tk-row tg-row");
        d.append(el("span", "tk-name", c.name), el("span", "tk-size", c.at.length ? c.at.map((a) => `${[a.tag.name, a.tag.zone, a.tag.floor].filter(Boolean).join(" · ")}: ${a.n}`).join("; ") : tr("chưa trừ ở đâu")), el("span", "tk-count", String(c.n)));
        box.appendChild(d);
      }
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
        await drawTable(doc, null, tb, now, trash, touch);
      });
    }

    async function removeTable(id) {
      await mutate(async (doc, trash, touch) => {
        const tb = tg.tables.find((t) => t.id === id);
        if (!tb || !Store.remove(doc, id, trash)) return false;
        touch(tb.page);
      });
    }

    const staleTables = () => tg.tables.filter((tb) => tb.sig !== Core.tableSig(tg.tags, tb.page, tb.scope, noteOf(tg)));

    // ---- vẽ bảng điều khiển ---------------------------------------------------------------

    function warnings() {
      const out = [];
      if (tg.error) out.push(tr("Không đọc được tag trong file này: {msg}", { msg: tg.error }));
      if (tg.unread.length) out.push(tr("Trang {p}: có {n} tag không đọc được (hỏng, hoặc do bản Nabu mới hơn ghi). Chúng không được cộng và được giữ nguyên trong file.", { p: Core.pageText([...new Set(tg.unread)]), n: tg.unread.length }));
      const stale = staleTables();
      if (stale.length) out.push(tr("Bảng ở trang {p} không còn khớp với tag (trang bị xoá, thêm, sắp lại, hoặc bảng quá lớn). Bấm “Dựng lại bảng”.", { p: Core.pageText([...new Set(stale.map((t) => t.page))]) }));
      if (Vol.asked(tg.tags)) {
        const by = new Map();
        for (const t of tg.tags.filter(Vol.needs(tg.tags))) {
          const q = Vol.quantity(t);
          if (q.state === "no") by.set(q.why, [...(by.get(q.why) || []), t]);
        }
        for (const [why, all] of by) for (const [say, list] of [["Chưa tính bê tông, {why}: {list}", all.filter((t) => t.kind !== "brick")], ["Chưa tính tường xây, {why}: {list}", all.filter((t) => t.kind === "brick")]]) if (list.length) out.push(tr(say, { why: Core.whyText(why, tr), list: list.map((t) => `${label(t)} (${t.pts.length})`).join(", ") }));
      }
      // Tường chưa ra khối xây thì đã có lý do ở trên; ở đây chỉ nói cái của riêng phần trát.
      const pls = Core.plasterRows(tg.tags).filter((r) => r.p.state === "no" && Vol.quantity(r.tag).state !== "no");
      for (const why of new Set(pls.map((r) => r.p.why))) out.push(tr("Chưa tính trát, {why}: {list}", { why: Core.whyText(why, tr), list: pls.filter((r) => r.p.why === why).map((r) => label(r.tag)).join(", ") }));
      const alien = tg.tags.filter(Vol.waits);
      if (alien.length) out.push(tr("Muốn tính {list} theo cao độ của file này thì xem lại phần cao độ tầng rồi bấm “Ghi cao độ tầng”. Cấu kiện thuộc công trình khác thì nhập thẳng chiều cao.", { list: alien.map(label).join(", ") }));
      for (const s of tg.scales) {
        if (!s.ok) out.push(tr("Tỷ lệ trang {p} không còn dùng được (hình đã bị dời hoặc số liệu hỏng). Hãy đặt lại.", { p: place(s) }));
        else if (Math.abs(s.dev) > Vol.WARN_DEV) out.push(tr("Tỷ lệ trang {p}: đoạn kiểm lệch {d}%.", { p: place(s), d: Core.pctText(s.dev, sep()) }));
      }
      if (Core.doubleSlab(tg.tags, tg.set.rule) && slabOk()) out.push(tg.tags.some((t) => t.kind === "wall") ? tr("Cột, vách tính đến mặt sàn mà sàn tính đủ diện tích: phần cột, vách trong chiều dày sàn bị tính hai lần.") : tr("Cột tính đến mặt sàn mà sàn tính đủ diện tích: phần cột trong chiều dày sàn bị tính hai lần."));
      if (Core.lostJoint(tg.tags, tg.set.rule)) out.push(tr("Cột tính đến đáy dầm thì dầm phải đo suốt qua cột. Dầm đo thông thủy là sót bê tông ở nút cột–dầm."));
      const edge = tg.tags.filter((t) => t.k > 0 && t.pts.some((p) => p.edge));
      if (edge.length) out.push(tr("Dầm nằm sát ranh vùng tỷ lệ, có thể đang tính nhầm tỷ lệ. Hãy xem lại vùng: {list}", { list: edge.map(label).join(", ") }));
      for (const [what, say] of Object.entries(BEAM_HINTS)) {
        // A nhắc B thì B cũng nhắc A: mỗi cặp chỉ nói một lần.
        const pairs = new Map(tg.tags.filter((t) => t.kind === "beam").flatMap((t) => t.hints.filter((h) => h.what === what).map((h) => [[t.page, ...[t.name, h.name].sort()].join("\u0001"), `${t.name} – ${h.name} ${tr("tr. {p}", { p: t.page })}`])));
        if (pairs.size) out.push(tr(say, { list: [...pairs.values()].join(", ") }));
      }
      for (const [kind, what, say] of WALL_HINTS) {
        const list = tg.tags.filter((t) => t.kind === kind).flatMap((t) => t.hints.filter((h) => h.what === what).map((h) => `${t.name} – ${h.name} ${tr("tr. {p}", { p: t.page })}`));
        if (list.length) out.push(tr(say, { list: [...new Set(list)].join(", ") }));
      }
      const odd = Wall.catalogue(tg.tags, tg.set.doors).filter((c) => c.sizes.length > 1);
      if (odd.length) out.push(tr("Cùng một mã cửa mà có nhiều kích thước, hãy ghi lại Danh mục cửa: {list}", { list: odd.map((c) => `${c.name} (${c.sizes.join(", ")})`).join("; ") }));
      const thin = Core.thinBeams(tg.tags, tg.set.levels);
      if (thin.length) out.push(tr("Chiều dày sàn khai ở dầm khác với sàn đã vẽ hoặc đã khai cho tầng đó: {list}", { list: thin.map((t) => `${label(t)} (${t.s})`).join(", ") }));
      const gap = Core.slabGap(tg.tags, tg.set);
      if (gap.length) out.push(tr("Chiều dày sàn khai ở cao độ tầng khác với sàn đã vẽ, mà cột, vách đang trừ theo số đã khai: {list}", { list: gap.map((g) => tr("{name} (khai {s}, vẽ {h})", g)).join(", ") }));
      const odds = Core.oddOver(tg.tags, tg.set.levels);
      if (odds.length) out.push(tr("Dầm hoặc sàn phía trên tường khác với số khai ở cao độ tầng, hãy xem lại: {list}", { list: odds.map((t) => `${label(t)} (${t.s})`).join(", ") }));
      if (tg.set.locked) out.push(tr("Cao độ tầng trong file không đọc được (hỏng, hoặc do bản Nabu mới hơn ghi) nên được giữ nguyên."));
      const moved = tg.tags.filter((t) => t.moved);
      if (moved.length) out.push(tr("{list}: hình của tag đã bị phần mềm khác dời đi, không còn nằm đúng điểm đếm.", { list: moved.map(label).join(", ") }));
      const lost = tg.tags.filter((t) => t.outside);
      if (lost.length) out.push(tr("{list}: có điểm nằm ngoài phần trang nhìn thấy (trang đã bị cắt) nhưng vẫn đang được cộng.", { list: lost.map(label).join(", ") }));
      const diff = tg.tags.filter((t) => t.sched != null && t.sched !== t.pts.length);
      if (diff.length) out.push(tr("Lệch với bảng thống kê: {list}", { list: diff.map((t) => `${label(t)} ${t.pts.length}/${t.sched}`).join(", ") }));
      return out;
    }

    const BEAM_HINTS = {
      column: "Dầm chạy qua cột đã đếm, phần trong cột bị tính hai lần: {list}",
      through: "Hai dầm lấn vào nhau, phần giao bị tính hai lần: {list}",
      beside: "Hai đoạn dầm sát song song, có thể là hai mép của cùng một dầm: {list}",
    };
    const WALL_HINTS = [
      ["wall", "column", "Vách lấn vào cột đã đếm, phần chung bị tính hai lần: {list}"],
      ["wall", "beam", "Dầm chạy vào trong thân vách, phần chung bị tính hai lần: {list}"],
      ["brick", "column", "Tường xây lấn vào cột đã đếm, phần chung bị tính hai lần: {list}"],
      ["brick", "rc", "Tường xây lấn vào vách bê tông, phần chung bị tính hai lần: {list}"],
      ["brick", "floor", "Tường xây chạy qua cao độ của một tầng, dầm và sàn ở tầng đó chưa được trừ: {list}"],
    ];
    const slabOk = () => tg.tags.some((t) => t.kind === "slab" && Vol.quantity(t).state === "ok");
    const label = (t) => `${t.name}${Wall.is(t) && t.zone ? " · " + t.zone : ""} ${tr("tr. {p}", { p: t.page })}`;

    function status() {
      if (tg.busy) return tr("Đang ghi vào PDF…");
      if (tg.draft) return tr("Bấm lên bản vẽ để thêm điểm {name}, bấm vào điểm đã có để bỏ. Ctrl+Z: lùi một điểm.", { name: tg.draft.base.name });
      if (tg.area) return slab.status();
      if (tg.placing) return tr("Bấm lên bản vẽ vào chỗ đặt góc trên bên trái của bảng. Esc để thôi.");
      if (tg.cal) {
        if (!tg.cal.ends) return tr("Đang đọc nét vẽ của trang {p}…", { p: tg.cal.page });
        const c = tg.cal;
        if (c.box && c.box.length < 2) return [c.why, c.box.length ? tr("Bấm góc đối diện của vùng.") : tr("Trang {p}: bấm một góc của VÙNG. Khung phải ôm trọn hình vẽ cần tỷ lệ riêng, cùng các đường kích thước sẽ dùng.", { p: c.page })].filter(Boolean).join(" ");
        const say = [
          tr("Trang {p}: bấm một đầu của ĐOẠN CHUẨN, một đoạn đã biết chiều dài, càng dài càng tốt.", { p: tg.cal.page }),
          tr("Bấm đầu còn lại của đoạn chuẩn."),
          tr("Bấm một đầu của ĐOẠN KIỂM, một đoạn khác đã biết chiều dài, nên vuông góc với đoạn chuẩn."),
          tr("Bấm đầu còn lại của đoạn kiểm."),
          tr("Đủ bốn điểm. Gõ hai chiều dài rồi bấm Ghi tỷ lệ."),
        ][tg.cal.pts.length];
        return [tg.cal.why, say].filter(Boolean).join(" ");
      }
      if (tg.bytes !== state.bytes) return tr("Đang đọc tag trong file…");
      if (!tg.tags.length) return tr("File này chưa có tag. Đếm Theo nhãn hoặc Theo hình rồi bấm “Lưu thành tag”, hoặc đếm tay bên dưới.");
      return "";
    }

    function render() {
      const lock = tg.busy || !!tg.draft || !!tg.placing || !!tg.cal || !!tg.area || !!tg.error || tg.bytes !== state.bytes;
      $("tg-status").textContent = status();
      const warn = $("tg-warn");
      warn.textContent = "";
      if (tg.bytes === state.bytes) for (const w of warnings()) warn.appendChild(el("li", "", w));

      const box = $("tg-rows");
      box.textContent = "";
      const need = Vol.needs(tg.tags);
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
        go.append(el("span", "tk-name", t.name), el("span", "tk-size", [t.size, t.cat, Wall.is(t) && t.zone, t.floor].filter(Boolean).join(" · ")), el("span", "tk-pp", tr("tr. {p}", { p: t.page })));
        const bad = t.sched != null && t.sched !== t.pts.length;
        if (need(t)) {
          const q = Vol.quantity(t);
          const v = el("span", "tg-m3" + (q.state === "no" ? " tg-bad" : ""), q.state === "ok" ? Vol.m3Text(Vol.litres(q.mm3), sep()) + " m³" : q.state === "no" ? tr("chưa tính") : "");
          if (q.state === "no") v.title = Core.whyText(q.why, tr);
          go.appendChild(v);
        }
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
      const conc = Core.concrete(tg.tags);
      const rc = Core.embedded(tg.tags);
      const vol = $("tg-concrete");
      vol.hidden = !conc;
      // Chưa tính được cấu kiện nào thì không hiện "0,000 m³": số 0 đọc ra là "không có bê tông".
      if (conc) vol.textContent = [(conc.done || conc.rc) && tr("Bê tông: {v} m³", { v: Vol.m3Text(conc.l, sep()) }), conc.rc && tr("gồm {v} m³ lanh tô, bổ trụ, giằng", { v: Vol.m3Text(conc.rc, sep()) }), conc.left && tr("chưa tính {n} cấu kiện", { n: conc.left })].filter(Boolean).join(" · ");
      const lt = $("tg-lintel");
      lt.hidden = !rc || (rc.sum && !rc.left);
      if (rc) lt.textContent = [!rc.sum && rc.l && tr("Bê tông lanh tô, bổ trụ, giằng: {v} m³, tách riêng", { v: Vol.m3Text(rc.l, sep()) }), rc.left && tr("chưa có bê tông trong {n} diện tường chưa tính được", { n: rc.left })].filter(Boolean).join(" · ");
      $("tg-l-rc").hidden = !rc;
      $("tg-rc").value = tg.set.rc || "";
      $("tg-rc").disabled = lock || tg.set.locked;
      const mas = Core.masonry(tg.tags);
      const xay = $("tg-masonry");
      xay.hidden = !mas;
      if (mas) xay.textContent = [mas.done && tr("Tường xây: {v} m³, một mặt {a} m²", { v: Vol.m3Text(mas.l, sep()), a: Vol.m3Text(Math.round(mas.face / 1000), sep()) }), mas.left && tr("chưa tính {n} đoạn tường", { n: mas.left })].filter(Boolean).join(" · ");
      const pl = Core.plastered(tg.tags);
      const trat = $("tg-plaster");
      trat.hidden = !pl;
      if (pl) trat.textContent = [pl.done && tr("Trát: trong {a} m², ngoài {b} m²", { a: Vol.m3Text(pl.inn, sep()), b: Vol.m3Text(pl.out, sep()) }), pl.jamb && tr("má cửa {c} m", { c: Vol.m3Text(pl.jamb, sep()) }), pl.left && tr("chưa tính {n} diện", { n: pl.left }), pl.blank && tr("chưa khai {n} diện", { n: pl.blank })].filter(Boolean).join(" · ");
      // Danh sách làm tròn từng tag, tổng thì gộp các tag cùng thuộc tính trước rồi mới làm tròn: lệch thì phải nói.
      const each = (brick) => tg.tags.filter((t) => (t.kind === "brick") === brick).map((t) => Vol.quantity(t)).reduce((s, q) => s + (q.state === "ok" ? Vol.litres(q.mm3) : 0), 0);
      for (const [all, brick, box] of [[conc, false, vol], [mas, true, xay]]) if (all && each(brick) + (all.rc || 0) !== all.l) box.appendChild(el("span", "fr-note tg-wide", tr("Các tag cùng thuộc tính được cộng trước rồi mới làm tròn, nên tổng có thể lệch 0,001 so với cộng từng dòng.")));
      renderFloors(conc);
      $("tg-all").disabled = lock || !tg.tags.length;
      $("tg-all").textContent = sel.length && sel.length === tg.tags.length ? tr("Bỏ chọn tất cả") : tr("Chọn tất cả");

      const cur = tg.cur && byId(tg.cur.id);
      const region = cur && cur.pts[tg.cur.k];
      $("tg-cur").hidden = !cur || !!tg.draft || !!tg.area;
      if (cur) $("tg-pos").textContent = `${cur.name} · ${tg.cur.k + 1}/${cur.pts.length}`;
      $("tg-drop").disabled = $("tg-drop-area").disabled = $("tg-drop-seg").disabled = $("tg-drop-wall").disabled = $("tg-unhole").disabled = lock;
      $("tg-drop").hidden = !!(region && region.ring);
      $("tg-drop-area").hidden = !(region && region.ring);
      $("tg-drop-seg").hidden = !(region && region.seg);
      $("tg-drop-wall").hidden = !(region && region.path);
      if (region && (region.seg || region.path)) $("tg-drop").hidden = true;
      $("tg-unhole").hidden = !(region && region.holes && region.holes.length);

      $("tg-draft").hidden = !tg.draft;
      $("tg-done").textContent = tr("Xong ({n})", { n: draftCount() });
      $("tg-done").disabled = $("tg-cancel").disabled = tg.busy;
      $("tg-newbar").hidden = !!tg.draft || !!tg.area;
      slab.render(lock);
      $("tg-new").disabled = $("tg-new-name").disabled = lock;

      renderForm(sel, lock);

      renderScale(lock);
      renderDoors(lock);

      $("tg-table").disabled = tg.busy || !!tg.draft || !!tg.cal || !!tg.area || !tg.tags.length || tg.bytes !== state.bytes;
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

    /** Bê tông từng tầng, tổng của các dòng trong sheet "Bê tông theo tầng". */
    function renderFloors(conc) {
      const f = conc && (conc.done || conc.rc) ? Vol.byFloor(tg.tags, tg.set.levels, conc.l, (t) => Core.tagKey(t.name)) : { rows: [] };
      const sums = new Map();
      for (const r of f.rows) sums.set(Core.floorText(r, tr), (sums.get(Core.floorText(r, tr)) || 0) + r.l);
      const box = $("tg-floors");
      box.hidden = !sums.size || (sums.size === 1 && f.rows[0].floor === "");
      $("tg-floors-title").textContent = tr("Bê tông theo tầng ({n})", { n: sums.size });
      const list = $("tg-floors-list");
      list.textContent = "";
      const row = (name, l) => {
        const d = el("div", "tk-row tg-row");
        d.append(el("span", "tk-name", name), el("span", "tk-count", Vol.m3Text(l, sep()) + " m³"));
        list.appendChild(d);
      };
      for (const [name, l] of sums) row(name, l);
      if (f.diff) row(tr("Chênh do làm tròn"), f.diff);
      if (conc && conc.left && sums.size) list.appendChild(el("p", "fr-note", tr("Chưa tính {n} cấu kiện, không có trong các số trên.", { n: conc.left })));
    }

    function renderScale(lock) {
      const c = tg.cal;
      $("tg-scale-title").textContent = tr("Tỷ lệ trang và cao độ tầng ({n})", { n: tg.scales.length });
      const list = $("tg-scale-list");
      list.textContent = "";
      for (const s of tg.scales) {
        const row = el("div", "tk-row tg-row");
        const go = el("button", "tg-go", !s.a ? tr("Trang {p}: không đọc được", { p: place(s) }) : tr("Trang {p}: khoảng {r}, đoạn kiểm lệch {d}%", { p: place(s), r: ratioText(s), d: Core.pctText(s.dev, sep()) }) + (s.snap || !s.a ? "" : " · " + tr("có điểm bấm tay")));
        go.type = "button";
        go.dataset.go = s.id;
        const rm = el("button", "", tr("Xoá"));
        rm.type = "button";
        rm.dataset.del = s.id;
        rm.disabled = lock;
        row.append(go, rm);
        list.appendChild(row);
      }
      for (const id of ["tg-cal-start", "tg-zone-start"]) [$(id).hidden, $(id).disabled] = [!!c, lock];
      $("tg-cal").hidden = !c;
      if (c) {
        const s = calNow();
        const out = $("tg-cal-out");
        $("tg-cal-say").textContent = status(); // bảng dài: người dùng đang nhìn ở đây chứ không nhìn dòng trạng thái trên đầu
        const loose = c.pts.filter((p) => !p.snap).length;
        out.textContent = [
          s && (s.why ? tr(CAL_BAD[s.why]) : tr("Tỷ lệ khoảng {r}, đoạn kiểm lệch {d}%.", { r: ratioText(s), d: Core.pctText(s.dev, sep()) })),
          loose ? tr("{n} điểm không bắt được vào nét vẽ (màu cam).", { n: loose }) : "",
        ].filter(Boolean).join(" ");
        out.className = "fr-note tg-wide" + (s && (s.why || Math.abs(s.dev) > Vol.WARN_DEV) ? " tg-bad" : "");
        $("tg-cal-save").disabled = tg.busy || !s || !!s.why;
        $("tg-cal-redo").disabled = tg.busy || !marks(c);
        $("tg-cal-stop").disabled = tg.busy;
      }
      const shown = JSON.stringify(tg.set);
      if (tg.setShown !== shown) {
        tg.setShown = shown;
        $("tg-levels").value = tg.set.levels.map((l) => Vol.levelLine(l, tr("dầm"), sep(), tr("sàn"))).join("\n");
        $("tg-rule").value = tg.set.rule;
      }
      for (const id of ["tg-levels", "tg-rule", "tg-levels-save"]) $(id).disabled = lock || tg.set.locked;
    }

    /** Chỉ hiện những ô mà cách tính đang chọn cần tới. */
    function showCalc() {
      const v = $("tg-calc").value;
      const sel = selected();
      const flat = sel.length > 0 && sel.every((t) => t.kind === "slab"); // sàn chỉ có diện tích đã vẽ × chiều dày
      const beam = sel.length > 0 && sel.every((t) => t.kind === "beam"); // dầm chỉ có chiều dài đã vẽ × tiết diện
      const wall = sel.length > 0 && sel.every(Wall.is);
      const brick = wall && sel.every((t) => t.kind === "brick");
      const drawn = beam || wall;
      for (const [id, on] of [["tg-of-conc", !brick], ["tg-of-brick", brick], ["tg-s-beam", !brick], ["tg-s-brick", brick], ["tg-dr-wall", !brick], ["tg-dr-brick", brick]]) $(id).hidden = !on;
      for (const o of $("tg-calc").options) if (["sec", "unit", "shape", "len"].includes(o.value)) o.hidden = o.value === "len" ? !drawn : drawn || (flat && o.value !== "shape");
      $("tg-l-sched").hidden = drawn; // bảng thống kê đếm cây dầm, tag đếm số nhịp
      // Chọn lẫn thì chỉ hiện ô mà planPatch() sẽ ghi: tiết diện là của riêng dầm, còn ô `s` của dầm và của tường là hai thứ khác nhau.
      const two = ["beam", "brick"].every((k) => sel.some((t) => t.kind === k));
      $("tg-l-sec").hidden = v !== "sec" && !(beam && v === "len");
      $("tg-l-th").hidden = $("tg-l-dr").hidden = !wall || v !== "len";
      $("tg-from-label").hidden = v !== "sec";
      $("tg-l-cn").hidden = $("tg-l-tf").hidden = !brick || v !== "len";
      $("tg-l-tp").hidden = $("tg-l-tf").hidden || !["in", "in2", "mix", "*"].includes($("tg-tf").value);
      $("tg-l-s").hidden = (wall && !brick) || two || v !== "len";
      $("tg-l-unit").hidden = v !== "unit";
      for (const k of ["h", "z0", "z1"]) $("tg-l-" + k).hidden = (v !== "sec" && v !== "shape" && !(wall && v === "len")) || (flat && k !== "h");
    }

    /** Cách ra con số của tag đang chọn, viết đủ để bấm máy tính lại được. */
    function volText(sel) {
      if (!Vol.asked(sel)) return "";
      const rows = Core.summary(sel);
      const done1 = rows.filter((r) => r.state === "ok");
      const why = [...new Set(rows.filter((r) => r.state === "no").map((r) => Core.whyText(r.why, tr)))].map((w) => tr("Chưa tính: {why}.", { why: w }));
      const flat = sel.length === 1 && sel[0].kind === "slab" && sel[0].k > 0 && !sel[0].moved ? slab.regionText(sel[0]) : sel.length === 1 && sel[0].kind === "beam" && !sel[0].moved ? slab.beamText(sel[0]) : sel.length === 1 && Wall.is(sel[0]) && !sel[0].moved ? slab.wallText(sel[0]) : [];
      return [...flat, ...done1.map((r) => (rows.length > 1 ? r.name + ": " : "") + Core.explain(r, tr, sep(), true) + " = " + Vol.m3Text(r.l, sep()) + " m³"), ...why].join("\n");
    }

    /** Ô thuộc tính. Đang gõ dở thì không ghi đè; đổi lựa chọn thì nạp lại hết (nếu không, chữ của tag trước sẽ ghi sang tag này). */
    function renderForm(sel, lock) {
      $("tg-form").hidden = !sel.length || !!tg.draft || !!tg.area;
      const ids = sel.map((t) => t.id).join("|");
      if (ids !== tg.form || (tg.formSep !== sep() && !tg.touched.size)) {
        tg.form = ids;
        tg.formSep = sep(); // đổi ngôn ngữ là đổi dấu thập phân
        tg.touched.clear();
        const c = Core.commonFields(sel);
        for (const f of Core.FIELDS) {
          const inp = $(INPUTS[f]);
          inp.value = c[f] == null ? (PICKS.includes(f) ? "*" : "") : f === "unit" || f === "z0" || f === "z1" || /m2$/.test(c[f]) ? c[f].replace(".", sep()) : c[f];
          if (!PICKS.includes(f)) inp.placeholder = c[f] == null ? tr("(nhiều giá trị)") : HINTS[f] || "";
        }
        if (Vol.asked(sel)) $("tg-vol-box").open = true;
        for (const f of ["cat", "floor", "zone", "mat"]) {
          const dl = $("tg-list-" + f);
          dl.textContent = "";
          const seen = new Set(tg.tags.map((t) => t[f]).filter(Boolean));
          if (f === "cat") for (const v of ["Cột", "Cọc", "Đài móng", "Móng", "Dầm", "Giằng", "Sàn", "Vách", "Tường xây"]) seen.add(tr(v));
          for (const v of seen) {
            const o = el("option");
            o.value = v;
            dl.appendChild(o);
          }
        }
      }
      $("tg-form-title").textContent = sel.length === 1 ? label(sel[0]) : tr("Sửa {n} tag đang chọn — chỉ ô nào bạn sửa mới được ghi", { n: sel.length });
      for (const f of Core.FIELDS) $(INPUTS[f]).disabled = lock;
      showCalc();
      $("tg-vol").textContent = volText(sel);
      $("tg-from-label").disabled = lock;
      $("tg-apply").disabled = lock || !tg.touched.size;
      $("tg-delete").disabled = lock;
      const only = sel.length === 1 ? sel[0].kind : null;
      $("tg-points").hidden = only !== "";
      $("tg-more").hidden = $("tg-fix").hidden = only !== "slab";
      $("tg-more-seg").hidden = only !== "beam";
      $("tg-more-wall").hidden = only !== "wall" && only !== "brick";
      $("tg-more-wall").disabled = $("tg-points").disabled = $("tg-more").disabled = $("tg-fix").disabled = $("tg-more-seg").disabled = lock;
    }

    /** Vẽ vào lớp sáng của trang `p` (từ 1). `box(cls, bbox, scale, pad)` là của panel. */
    function layer(p, root, box, s) {
      const d = tg.draft;
      if (tg.bytes !== state.bytes) return;
      slab.layer(p, root, s); // trước tiên: ô sáng của cột nằm trên sàn
      for (const t of tg.tags) {
        if (t.page !== p || t.kind) continue;
        const mine = d && inDraft(t);
        t.pts.forEach((pt, k) => {
          const gone = d && d.order.some((o) => o.id === t.id && o.k === k);
          const cur = !d && tg.cur && tg.cur.id === t.id && tg.cur.k === k;
          const n = box("tk-hl tag" + (gone ? " off" : "") + (cur ? " current" : "") + (tg.area ? " dim" : d ? (mine ? "" : " dim") : tg.sel.has(t.id) ? " sel" : ""), pt.bbox, s, 2);
          n.dataset.tag = t.id;
          n.dataset.k = k;
          n.style.setProperty("--tag", t.color);
          n.title = `${t.name} (${k + 1}/${t.pts.length})`;
          root.appendChild(n);
        });
      }
      if (tg.cal && tg.cal.page === p) {
        const c = tg.cal.pts;
        if (tg.cal.box && tg.cal.box.length) {
          const n = root.appendChild(el("div", "tk-zone"));
          stretch(n, frame([tg.cal.box[0], tg.cal.box[1] || tg.cal.box[0]]), s);
        }
        for (const [i, cls] of [[0, "a"], [2, "b"]]) {
          if (!c[i + 1]) continue;
          const line = el("div", "tk-seg " + cls);
          const dx = c[i + 1].x - c[i].x;
          const dy = c[i + 1].y - c[i].y;
          line.style.cssText = `left:${c[i].x * s}px;top:${c[i].y * s}px;width:${Math.hypot(dx, dy) * s}px;transform:rotate(${Math.atan2(dy, dx)}rad)`;
          root.appendChild(line);
        }
        for (const q of c) {
          const n = el("div", "tk-pt" + (q.snap ? "" : " loose"));
          n.style.cssText = `left:${q.x * s}px;top:${q.y * s}px`;
          root.appendChild(n);
        }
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

    const stretch = (n, b, s) => (n.style.cssText = `left:${b[0] * s}px;top:${b[1] * s}px;width:${(b[2] - b[0]) * s}px;height:${(b[3] - b[1]) * s}px`);

    /** Rê chuột sau khi bấm góc đầu của vùng: hiện trước khung sắp có. */
    window.addEventListener("mousemove", (e) => {
      const c = tg.cal;
      const m = c && c.box && c.box.length === 1 && state.pageMetas[c.page - 1];
      const n = m && m.wrap && m.wrap.querySelector(".tk-zone");
      if (!n) return;
      const r = m.canvas.getBoundingClientRect();
      const at = [e.clientX - r.left, e.clientY - r.top].map((v, i) => Math.max(0, Math.min(v, i ? r.height : r.width)) / state.scale);
      stretch(n, frame([c.box[0], at]), Number(n.parentElement.dataset.pscale) || state.scale);
    });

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

    function onPageClick(page, x, y, shift) {
      if (tg.busy) return;
      if (tg.area) slab.click(page, x, y, shift);
      else if (tg.cal) calClick(page, x, y);
      else if (tg.placing) placeTable(page, x, y);
      else if (tg.draft) draftClick(page, x, y);
    }

    // ---- xuất ------------------------------------------------------------------------------------

    async function exportTables() {
      const app = await window.desktop.appInfo().catch(() => null);
      const info = [
        [tr("Phần mềm"), "Nabu PDF" + (app ? " " + app.version : "")],
        [tr("Ngày xuất"), new Date().toLocaleString(window.I18N && window.I18N.getLang() === "en" ? "en-GB" : "vi-VN")],
        [tr("File"), state.name || "document.pdf"],
        [tr("Nguồn số liệu"), tr("Tag đã lưu trong file PDF")],
        [tr("Trang có tag"), Core.pageText([...new Set(tg.tags.map((t) => t.page))].sort((a, b) => a - b))],
        ...concreteInfo(),
        ...scaleInfo(),
        ...warnings().map((w) => [tr("Lưu ý"), w]),
        [tr("Lưu ý"), tr("Mã đếm theo nhãn là số NHÃN trên bản vẽ. Dầm, giằng liên tục có thể có nhiều nhãn cho một cấu kiện.")],
      ];
      return Core.tagExportTables(tg.tags, { t: tr, info, sep: sep(), levels: tg.set.levels, doors: tg.set.doors });
    }

    /** Mọi thứ người nhận cần để truy lại con số m³. */
    function concreteInfo() {
      const c = Core.concrete(tg.tags);
      if (!c || !(c.done + c.left + c.off)) return [];
      const rule = {
        under: [tr("đến đáy sàn; chiều dày sàn khai theo từng tầng"), tr("phần đầu cọc ngàm vào đài; sàn và dầm, với cấu kiện nhập thẳng chiều cao")],
        beam: [tr("đến đáy dầm; chiều cao dầm khai theo từng tầng"), tr("phần đầu cọc ngàm vào đài; sàn và dầm, với cấu kiện nhập thẳng chiều cao")],
        slab: [tr("đến mặt sàn, gồm cả phần nằm trong dầm"), tr("phần đầu cọc ngàm vào đài")],
      }[tg.set.rule];
      return [
        [tr("Bê tông"), tr("đã tính {a} cấu kiện, chưa tính {b}, không tính {c}", { a: c.done, b: c.left, c: c.off })],
        [tr("Làm tròn"), tr("Bê tông làm tròn từng dòng đến 0,001 m³ rồi cộng.") + " " + tr("Các tag cùng thuộc tính được cộng trước rồi mới làm tròn, nên tổng có thể lệch 0,001 so với cộng từng dòng.")],
        [tr("Bê tông cột"), rule[0]],
        [tr("Không trừ"), rule[1]],
        ...(slabOk() ? [[tr("Sàn"), tr("Sàn: diện tích trong đường bao trừ các lỗ đã vẽ, không trừ cột và dầm.")]] : []),
        ...(tg.tags.some((t) => t.kind === "beam") ? [[tr("Dầm"), tr("Dầm: tổng dài các đoạn thông thủy × rộng × (cao − chiều dày sàn); số lượng là số đoạn.")]] : []),
        ...(tg.tags.some((t) => t.kind === "wall") ? [
          [tr("Vách"), tr("Vách: (tổng dài theo tim × cao − diện tích cửa) × dày; số lượng là số đoạn vách.")],
          [tr("Bê tông vách"), tg.set.rule === "slab" ? tr("Bê tông vách tính đến mặt sàn.") : tr("Bê tông vách tính đến đáy sàn: đã trừ chiều dày sàn ở từng tầng.")],
          [tr("Ván khuôn vách"), tr("Hai mặt đã trừ cửa; hai má và đáy lanh tô của cửa ở cột riêng; chưa kể hai đầu vách và mép sàn trong lòng giếng thang.")],
        ] : []),
      ];
    }

    /** Tường xây, rồi tỷ lệ và cao độ mà cả bê tông lẫn tường đều dựa vào. */
    function scaleInfo() {
      const mas = Core.masonry(tg.tags);
      const rc = Core.embedded(tg.tags);
      if (!mas && !Core.concrete(tg.tags)) return [];
      return [
        ...(mas ? [
          [tr("Tường xây"), tr("đã tính {a} đoạn, chưa tính {b}, không tính {c}", { a: mas.done, b: mas.left, c: mas.off })],
          [tr("Tường xây"), tr("Tường xây: (tổng dài theo tim × cao đến đáy dầm hoặc sàn phía trên − cửa − lanh tô, bổ trụ, giằng) × dày; không cộng vào bê tông. Số lượng là số đoạn tường.")],
          [tr("Làm tròn"), tr("Khối lượng làm tròn từng dòng đến 0,001 m³ rồi cộng.") + " " + tr("Các tag cùng thuộc tính được cộng trước rồi mới làm tròn, nên tổng có thể lệch 0,001 so với cộng từng dòng.")],
          ...(rc && rc.l ? [[tr("Bê tông trong tường"), rc.sum ? tr("Lanh tô, bổ trụ, giằng đã trừ khỏi khối xây và cộng vào tổng bê tông: {v} m³.", { v: Vol.m3Text(rc.l, sep()) }) : tr("Lanh tô, bổ trụ, giằng đã trừ khỏi khối xây và tách riêng, không nằm trong tổng bê tông: {v} m³.", { v: Vol.m3Text(rc.l, sep()) })]] : []),
        ] : []),
        ...(Core.plastered(tg.tags) ? [
          [tr("Trát"), tr("Mỗi mặt: tổng dài theo tim × cao − cửa, không trừ lanh tô, bổ trụ, giằng. Mặt trong cao theo ô Cao trát mặt trong, mặt ngoài hết chiều cao tường.")],
          [tr("Trát"), tr("Chưa kể trát cột, dầm, trần và mặt vách bê tông. Má cửa rộng bằng bề dày tường, chưa cộng lớp vữa; cạnh dưới để cột riêng, chỉ tính khi có trát.")],
        ] : []),
        ...tg.scales.filter((s) => s.ok).map((s) => [tr("Tỷ lệ trang {p}", { p: place(s) }), tr("khoảng {r}; đoạn chuẩn {a} mm, đoạn kiểm {b} mm, lệch {d}%", { r: ratioText(s), a: s.la, b: s.lb, d: Core.pctText(s.dev, sep()) })]),
        ...tg.set.levels.map((l) => [tr("Cao độ {name}", { name: l.name }), Vol.levelText(l.z).replace(".", sep()) + (l.s == null ? "" : `; ${tr("sàn")} ${l.s} mm`) + (l.d == null ? "" : `; ${tr("dầm")} ${l.d} mm`)]),
      ];
    }

    const slab = window.TakeoffSlab.create({ ctx, tg, load, mutate, put, refuse, done, sep, endModes, loadEnds, finish });

    // ---- gắn nút -----------------------------------------------------------------------------------

    for (const f of Core.FIELDS) {
      $(INPUTS[f]).addEventListener("input", () => {
        tg.touched.add(f);
        if (PICKS.includes(f)) showCalc();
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
    $("tg-from-label").onclick = secFromLabels;
    $("tg-cal-start").onclick = () => startCal(false);
    $("tg-zone-start").onclick = () => startCal(true);
    $("tg-cal-save").onclick = saveCal;
    $("tg-cal-stop").onclick = stopCal;
    $("tg-cal-redo").onclick = () => tg.cal && ((tg.cal[tg.cal.pts.length ? "pts" : "box"] = []), ctx.drawAll(), ctx.sync());
    for (const id of ["tg-cal-a", "tg-cal-b"]) {
      $(id).addEventListener("input", () => tg.cal && ctx.sync());
      $(id).addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        saveCal();
      });
    }
    $("tg-levels-save").onclick = saveSettings;
    $("tg-doors-save").onclick = saveDoors;
    $("tg-rc").onchange = saveRc;
    $("tg-scale-list").onclick = (e) => {
      const b = e.target.closest("button");
      const s = b && tg.scales.find((x) => x.id === (b.dataset.go || b.dataset.del));
      if (!s) return;
      if (b.dataset.del) return removeScale(s.id);
      const m = state.pageMetas[s.page - 1];
      if (!m) return;
      const at = m.page.getViewport({ scale: 1 }).convertToViewportPoint(s.a[0], s.a[1]);
      ctx.goToPage(s.page, s.box || [...at, ...at]);
    };
    $("tg-points").onclick = () => selected().length === 1 && startDraft({ ...selected()[0], sched: null });
    $("tg-fix").onclick = () => selected().length === 1 && slab.start(selected()[0], selected()[0].page, true);
    $("tg-more").onclick = $("tg-more-seg").onclick = $("tg-more-wall").onclick = () => selected().length === 1 && slab.start(selected()[0], selected()[0].page);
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
      if (!row || tg.busy || tg.draft || tg.area) return;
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
    $("tg-drop").onclick = $("tg-drop-area").onclick = $("tg-drop-seg").onclick = $("tg-drop-wall").onclick = dropPoint;
    $("tg-unhole").onclick = dropHole;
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
        return !!(tg.draft || tg.placing || tg.cal || tg.area);
      },
      get pending() {
        return draftCount() + slab.count();
      },
      get adding() {
        return !!(tg.draft || tg.area);
      },
      enter: () => (tg.area ? slab.enter() : finish()),
      escape: () => (tg.area ? slab.escape() : finish()),
      cut: () => tg.area && slab.cut(),
      /** Đang đặt tỷ lệ và đã bấm điểm: Ctrl+Z lùi một điểm. */
      get measuring() {
        return !!(tg.cal && marks(tg.cal));
      },
      get busy() {
        return tg.busy;
      },
      load, forget, save, finish, undoPoint, render, layer, onLayerClick, onPageClick, exportTables, warnings,
      stopPlacing: () => (tg.placing || tg.cal) && (endModes(), ctx.drawAll(), ctx.sync()),
      count: () => tg.tags.length,
    };
  }

  window.TakeoffTags = { create };
})();
