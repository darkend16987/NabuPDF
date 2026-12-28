"use strict";

/**
 * Nabu PDF — bảng "Đếm cấu kiện" (nửa DOM). BI-151.
 *
 * Hai cách đếm: theo NHÃN (chữ thật, chữ SHX của AutoCAD, chữ đã hóa thành nét — bản Full đọc bằng OCR) và
 * theo HÌNH khép kín cùng kích thước với hình mẫu người dùng bấm vào.
 *
 * File này không tự tính con số nào: mọi số lấy từ window.TakeoffCore (takeoff-core.js). Đếm thì không sửa tài
 * liệu, và kết quả gắn với đúng một phiên bản của tài liệu: bytes đổi là bỏ hết. Ghi tag vào PDF là việc của thẻ
 * "Đã lưu" (takeoff-tags.js, BI-152) — file này chỉ đưa kết quả sang và chuyển chuột/phím cho nó.
 *
 * Nạp SAU app.js, takeoff-core.js, takeoff-tags.js; chỉ công bố window.Takeoff (BI-14).
 */
(function () {
  const Core = window.TakeoffCore;
  const $ = (id) => document.getElementById(id);
  const tr = (vi, params) => (window.t ? window.t(vi, params) : vi);
  const MAX_BIN = 1000000000; // = _MAX_PDF_BIN của sidecar
  const DRAG_THRESHOLD = 5;

  const tk = {
    open: false,
    mode: "label", // "label" | "shape" | "tags"
    bytes: null, // phiên bản tài liệu mà mọi thứ bên dưới nói về
    labels: new Map(), // trang (từ 1) → câu trả lời của sidecar
    shapes: new Map(),
    pages: { label: [], shape: [] }, // các trang của lần quét gần nhất, theo từng cách đếm
    edits: new Map(), // id mục → { off?, text? }
    regions: [], // { page, bbox, mode, all }
    samples: [], // { id, name, shape }
    sampleSeq: 0,
    items: [],
    review: [],
    rows: [],
    seq: [], // id các mục đang lần lượt xem
    cur: null, // id mục đang xem
    pick: null, // null | "in" | "out" | "sample"
    drag: null,
    busy: false,
    runSeq: 0,
    abort: null,
    shown: null, // id mục mà ô gõ mã đang hiện
    sticky: null, // thông báo phải sống qua lần refresh kế tiếp
    cmp: null, // so nhãn với hình trên các trang đã quét bằng cả hai cách
    alike: new Set(), // dấu vết các bản tài liệu chỉ khác nhau ở tag
    swallow: false, // cú "click" theo sau một lần bấm chọn trên bản vẽ không được bỏ nhầm ô sáng bên dưới
  };

  const tags = window.TakeoffTags.create({
    canRun: () => canRun(false),
    shown: () => tk.open && tk.mode === "tags",
    keep: (was, now) => {
      if (tk.bytes !== was) return;
      tk.bytes = now;
      for (const b of [was, now]) tk.alike.add(mark(b)); // Ctrl+Z / Ctrl+Y giữa hai bản này không làm kết quả đếm sai đi
    },
    ends: (page) => ask(page, "ends", state.bytes), // { ends, segs, capped, layers, seg_layers }
    drawAll: () => drawAll(),
    sync: () => render(),
    goToPage: (p, bbox) => showSpot(p, bbox),
  });

  // ---- dữ liệu ---------------------------------------------------------------

  function drop() {
    stopScan();
    tk.bytes = null;
    tk.labels.clear();
    tk.shapes.clear();
    tk.pages = { label: [], shape: [] };
    tk.edits.clear();
    tk.regions = [];
    tk.samples = [];
    tk.items = [];
    tk.review = [];
    tk.rows = [];
    tk.seq = [];
    tk.cur = null;
    tk.sticky = null;
    tk.cmp = null;
    tk.alike.clear();
  }

  /** Dấu vết một bản tài liệu: độ dài + FNV-1a. Lịch sử hoàn tác giữ bản SAO nên không so bằng === được. */
  function mark(bytes) {
    let h = 0x811c9dc5;
    for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193);
    return bytes.length + ":" + (h >>> 0);
  }

  function hasWork() {
    return tk.labels.size > 0 || tk.shapes.size > 0 || tk.regions.length > 0;
  }

  /** Tính lại mọi thứ hiện trên màn hình từ dữ liệu đã quét. Rẻ, không gọi sidecar. */
  function recompute() {
    const label = labelResult();
    const shape = shapeResult();
    tk.items = tk.mode === "label" ? label.items : tk.mode === "shape" ? shape : [];
    tk.review = tk.mode === "label" ? label.review : [];
    const both = tk.pages.label.filter((p) => tk.labels.has(p) && tk.pages.shape.includes(p) && tk.shapes.has(p));
    tk.cmp = both.length && label.items.length && tk.samples.length ? { pages: both, ...Core.compare(label.items, shape, tk.regions, both) } : null;
    tk.rows = Core.buildRows(tk.items, tk.regions);
    if (tk.cur && !itemById(tk.cur)) tk.cur = null;
    tk.seq = tk.seq.filter((id) => itemById(id));
    render();
    drawAll();
  }

  function labelResult() {
    const keep = Core.prefixFilter($("tk-prefix").value);
    const items = [];
    const review = [];
    for (const p of tk.pages.label) {
      const res = tk.labels.get(p);
      if (!res) continue;
      const r = Core.readLabels(p, res.labels, tk.edits);
      items.push(...r.items.filter((it) => it.typed || keep(it)));
      // Nhãn đọc ra mã mà người dùng không đếm thì khỏi xem lại; nhãn không đọc được thì phải xem.
      review.push(...r.review.filter((it) => !it.off && (!it.key || keep(it)) && Core.inRegions(it.page, it.bbox, tk.regions)));
    }
    return { items, review };
  }

  function shapeResult() {
    return Core.countShapes(
      tk.pages.shape.filter((p) => tk.shapes.has(p)).map((p) => ({ page: p, shapes: tk.shapes.get(p).shapes })),
      tk.samples,
      Number($("tk-tol").value) / 100,
      tk.edits
    );
  }

  const itemById = (id) => tk.items.find((it) => it.id === id) || tk.review.find((it) => it.id === id) || null;

  // ---- vẽ bảng ----------------------------------------------------------------

  function setStatus(msg, kind) {
    const el = $("tk-status");
    el.textContent = msg || "";
    el.className = "fr-status" + (kind ? " " + kind : "");
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /** Những điều người dùng PHẢI biết để không hiểu nhầm con số. */
  function warnings() {
    const out = [];
    const pages = tk.pages[tk.mode];
    const store = tk.mode === "label" ? tk.labels : tk.shapes;
    const list = Core.pageText;
    const at = (f) => pages.filter((p) => store.has(p) && f(store.get(p)));
    const missing = pages.filter((p) => !store.has(p));
    if (missing.length) out.push(tr("Chưa quét trang {p} — số đếm chưa gồm các trang này.", { p: list(missing) }));
    if (tk.mode === "label") {
      const lite = at((r) => r.outline === "lite");
      if (lite.length) {
        out.push(tr("Trang {p}: chữ trên bản vẽ là nét, không phải chữ. Bản Lite không đọc được loại này — dùng cách đếm Theo hình, hoặc bản đầy đủ.", { p: list(lite) }));
      }
      const failed = at((r) => r.outline === "failed");
      if (failed.length) {
        const why = store.get(failed[0]).outline_error || "";
        out.push(tr("Trang {p}: có chữ dạng nét nhưng không đọc được ({msg}).", { p: list(failed), msg: why }));
      }
      const capped = at((r) => r.outline === "capped");
      if (capped.length) out.push(tr("Trang {p}: quá nhiều chữ dạng nét, chỉ đọc một phần — hãy coi số đếm là thiếu.", { p: list(capped) }));
      const image = at((r) => r.image_page);
      if (image.length) out.push(tr("Trang {p} có ảnh quét phủ gần hết trang: chữ và hình nằm trong ảnh không được đếm.", { p: list(image) }));
      const none = at((r) => !r.image_page && !r.labels.length && r.outline === "none");
      if (none.length) out.push(tr("Trang {p} không có chữ nào để đếm.", { p: list(none) }));
      const mixed = tk.rows.filter((r) => r.mixed).map((r) => r.show);
      if (mixed.length) out.push(tr("{list}: OCR đọc nhãn lúc có Đ, lúc là D, đang gộp chung. Nếu bản vẽ có cả hai loại, hãy bấm từng vị trí để sửa.", { list: mixed.join(", ") }));
    } else {
      const image = at((r) => r.image_page);
      if (image.length) out.push(tr("Trang {p} có ảnh quét phủ gần hết trang: chữ và hình nằm trong ảnh không được đếm.", { p: list(image) }));
      const capped = at((r) => r.capped);
      if (capped.length) out.push(tr("Trang {p}: quá nhiều hình, chỉ xét một phần — hãy coi số đếm là thiếu.", { p: list(capped) }));
    }
    return out;
  }

  function render() {
    if (!tk.open) return;
    const label = tk.mode === "label";
    $("tk-mode-label").setAttribute("aria-pressed", String(label));
    $("tk-mode-shape").setAttribute("aria-pressed", String(tk.mode === "shape"));
    $("tk-mode-tags").setAttribute("aria-pressed", String(tk.mode === "tags"));
    $("tk-mode-tags").textContent = tags.count() ? tr("Đã lưu ({n})", { n: tags.count() }) : tr("Đã lưu");
    const locked = tk.busy || tags.busy || tags.picking;
    for (const id of ["tk-mode-label", "tk-mode-shape", "tk-mode-tags"]) $(id).disabled = locked;
    $("tk-live").hidden = tk.mode === "tags";
    $("tk-saved").hidden = tk.mode !== "tags";
    if (tk.mode === "tags") return tags.render();
    $("tk-label-opts").hidden = !label;
    $("tk-shape-opts").hidden = label;
    $("tk-scan").disabled = $("tk-sample").disabled = tags.busy; // tài liệu sắp đổi: quét lúc này là quét bản cũ
    $("tk-scan").hidden = !label || tk.busy;
    $("tk-sample").hidden = label || tk.busy;
    $("tk-stop").hidden = !tk.busy;
    for (const id of ["tk-in", "tk-out", "tk-pages"]) $(id).disabled = tk.busy;
    $("tk-in").classList.toggle("active", tk.pick === "in");
    $("tk-out").classList.toggle("active", tk.pick === "out");
    $("tk-sample").classList.toggle("active", tk.pick === "sample");
    const rc = $("tk-region-clear");
    rc.hidden = !tk.regions.length;
    rc.textContent = tr("Xoá vùng ({n})", { n: tk.regions.length });
    const sc = $("tk-sample-clear");
    sc.hidden = !tk.samples.length || tk.busy;
    sc.textContent = tr("Xoá hình mẫu ({n})", { n: tk.samples.length });

    const total = Core.total(tk.rows);
    const scanned = tk.pages[tk.mode].length > 0;
    if (!tk.busy) {
      if (tk.pick === "sample") setStatus(tr("Bấm vào một cột (cọc, đài…) trên bản vẽ làm mẫu. Esc để thôi."));
      else if (tk.pick) setStatus(tr("Kéo chuột trên bản vẽ để khoanh vùng. Esc để thôi."));
      else if (tk.sticky) setStatus(tk.sticky.msg, tk.sticky.kind);
      else if (!scanned) setStatus("");
      else {
        // Luôn nói số này là của trang nào: người dùng có thể đã cuộn sang trang khác.
        const p = Core.pageText(tk.pages[tk.mode]);
        if (label) setStatus(tr("Trang {p}: {n} nhãn, {k} mã", { p, n: total, k: new Set(tk.rows.map((r) => r.key)).size }));
        else setStatus(tr("Trang {p}: {n} hình", { p, n: total }));
      }
    }

    const warn = $("tk-warn");
    warn.textContent = "";
    if (!tk.busy) for (const w of warnings()) warn.appendChild(el("li", "", w));

    const box = $("tk-rows");
    box.textContent = "";
    const multi = tk.pages[tk.mode].length > 1;
    for (const r of tk.rows) {
      const b = el("button", "tk-row" + (r.ids.includes(tk.cur) ? " current" : ""));
      b.type = "button";
      b.dataset.row = r.id;
      b.appendChild(el("span", "tk-name", r.show));
      b.appendChild(el("span", "tk-size", r.size));
      if (multi) b.appendChild(el("span", "tk-pp", r.pages.map((p) => tr("tr. {p}: {n}", { p: p.page, n: p.count })).join(" · ")));
      b.appendChild(el("span", "tk-count", String(r.count)));
      box.appendChild(b);
    }
    const sum = $("tk-total");
    sum.hidden = !tk.rows.length;
    sum.textContent = tr("Tổng: {n}", { n: total });

    const rv = $("tk-review");
    rv.hidden = !tk.review.length;
    $("tk-review-title").textContent = tr("Cần xem lại ({n})", { n: tk.review.length });
    const rl = $("tk-review-list");
    rl.textContent = "";
    const WHY = {
      read: tr("không đọc chắc — chưa đếm"),
      font: tr("chữ hỏng mã — chưa đếm"),
      guess: tr("đoán — đang đếm"),
      low: tr("đọc không rõ — đang đếm"),
    };
    for (const it of tk.review) {
      const b = el("button", "tk-row" + (it.id === tk.cur ? " current" : ""));
      b.type = "button";
      b.dataset.review = it.id;
      b.appendChild(el("span", "tk-name", it.show || it.raw || "?"));
      b.appendChild(el("span", "tk-size", tr("tr. {p}", { p: it.page }) + " · " + WHY[it.reason]));
      rl.appendChild(b);
    }

    renderCurrent();
    const can = tk.rows.length > 0 && !tk.busy;
    $("tk-save-tags").disabled = !can || tags.busy;
    renderCompare();
    $("tk-xlsx").disabled = !can;
    $("tk-csv").disabled = !can;
  }

  /** Chỗ nhãn và hình không khớp nhau là chỗ phải mở bản vẽ ra xem, nên mỗi loại lệch bấm được để đi tới. */
  function renderCompare() {
    const c = tk.busy ? null : tk.cmp;
    $("tk-compare").hidden = !c;
    if (!c) return;
    const near = c.rows.filter((r) => r.shapes);
    const none = c.rows.filter((r) => !r.shapes);
    const off = c.loneShapes.length + near.reduce((n, r) => n + r.labels - r.shapes, 0);
    const p = Core.pageText(c.pages);
    $("tk-compare-title").textContent = off || none.length ? tr("So nhãn với hình, trang {p}: có chỗ lệch", { p }) : tr("So nhãn với hình, trang {p}: khớp", { p });
    const list = $("tk-compare-list");
    list.textContent = "";
    for (const r of near) {
      const row = el("div", "tk-row tg-row");
      row.append(el("span", "tk-name", r.show), el("span", "tk-count" + (r.labels === r.shapes ? "" : " tg-bad"), tr("{a} nhãn · {b} hình", { a: r.labels, b: r.shapes })));
      list.appendChild(row);
    }
    const jump = (kind, ids, text) => {
      if (!ids.length) return;
      const b = el("button", "tk-row tg-bad", text);
      b.type = "button";
      b.onclick = () => {
        const i = ids.indexOf(tk.cur);
        if (tk.mode !== kind) setMode(kind);
        tk.seq = ids.slice();
        goTo(ids[(i + 1) % ids.length]);
      };
      list.appendChild(b);
    };
    const skip = new Set(none.map((r) => r.key));
    const byId = new Map(labelResult().items.map((it) => [it.id, it]));
    jump("shape", c.loneShapes, tr("{n} hình không có nhãn ở gần", { n: c.loneShapes.length }));
    const lone = c.loneLabels.filter((id) => byId.has(id) && !skip.has(byId.get(id).key));
    jump("label", lone, tr("{n} nhãn không có hình ở gần", { n: lone.length }));
    if (none.length) list.appendChild(el("p", "fr-note", tr("Mã không có hình mẫu nào ở gần: {list}. Muốn chỉ so một loại cấu kiện thì lọc mã, ví dụ: C.", { list: none.map((r) => r.show).join(", ") })));
  }

  function renderCurrent() {
    const it = tk.cur && itemById(tk.cur);
    $("tk-cur").hidden = !it;
    if (!it) {
      tk.shown = null;
      return;
    }
    const i = tk.seq.indexOf(it.id);
    $("tk-pos").textContent = i >= 0 ? i + 1 + "/" + tk.seq.length : "";
    $("tk-prev").disabled = $("tk-next").disabled = tk.seq.length < 2;
    const inp = $("tk-edit");
    // Sửa tên một HÌNH là đổi tên hình mẫu (cả dòng), sửa một NHÃN chỉ đổi đúng nhãn đó.
    // Đang gõ thì không đè; nhưng đã sang mục khác thì PHẢI ghi lại, nếu không Enter lần nữa sẽ gán mã của
    // nhãn trước cho nhãn này.
    if (document.activeElement !== inp || tk.shown !== it.id) inp.value = it.show || it.raw || "";
    tk.shown = it.id;
    $("tk-off").textContent = it.off ? tr("Lấy lại") : tr("Bỏ mục này");
  }

  // ---- ô sáng trên trang --------------------------------------------------------

  const editing = () => !!((window.Editor && window.Editor.active) || (window.TextEdit && window.TextEdit.active));

  function clearLayers() {
    document.querySelectorAll("#viewer .tk-layer").forEach((l) => l.remove());
  }

  function box(cls, b, s, pad) {
    const d = el("div", cls);
    d.style.left = (b[0] - pad) * s + "px";
    d.style.top = (b[1] - pad) * s + "px";
    d.style.width = (b[2] - b[0] + 2 * pad) * s + "px";
    d.style.height = (b[3] - b[1] + 2 * pad) * s + "px";
    return d;
  }

  /** Vẽ lại lớp sáng của trang `i` (từ 0). Gọi sau mỗi lần trang được vẽ lại, nên phải rẻ và lặp được. */
  function drawLayer(i) {
    const m = state.pageMetas && state.pageMetas[i];
    if (!m || !m.wrap) return;
    const old = m.wrap.querySelector(".tk-layer");
    if (old) old.remove();
    if (!tk.open || editing()) return;
    const p = i + 1;
    const tagging = tk.mode === "tags";
    if (tagging && !tags.count() && !tags.picking) return;
    const regions = tagging ? [] : tk.regions.filter((r) => r.all || r.page === p);
    const items = tk.items.filter((it) => it.page === p);
    const loose = tk.review.filter((it) => it.page === p && !it.key);
    if (!tagging && !regions.length && !items.length && !loose.length) return;
    const canvas = m.wrap.querySelector("canvas");
    const layer = el("div", "tk-layer");
    layer.style.width = (canvas && canvas.style.width) || m.cw + "px";
    layer.style.height = (canvas && canvas.style.height) || m.ch + "px";
    layer.dataset.pscale = String(state.scale); // applyScaleToDom kéo giãn theo số này khi đang zoom (BI-36)
    const s = state.scale;
    if (tagging) tags.layer(p, layer, box, s);
    for (const r of regions) layer.appendChild(box("tk-region " + r.mode, r.bbox, s, 0));
    for (const it of items) {
      if (!Core.inRegions(p, it.bbox, tk.regions)) continue;
      const d = box("tk-hl" + (it.off ? " off" : "") + (it.id === tk.cur ? " current" : ""), it.bbox, s, 1);
      d.dataset.id = it.id;
      d.title = it.off ? tr("Đã bỏ — bấm để lấy lại") : it.show + " — " + tr("bấm để bỏ");
      layer.appendChild(d);
    }
    for (const it of loose) {
      const d = box("tk-hl loose" + (it.id === tk.cur ? " current" : ""), it.bbox, s, 1);
      d.dataset.id = it.id;
      d.title = tr("Không đọc chắc — bấm để gõ mã");
      layer.appendChild(d);
    }
    m.wrap.appendChild(layer);
  }

  function drawAll() {
    if (!state.pageMetas) return;
    for (let i = 0; i < state.numPages; i++) {
      const m = state.pageMetas[i];
      if (m && m.wrap && (m.wrap.dataset.rendered === "1" || m.wrap.querySelector(".tk-layer"))) drawLayer(i);
    }
  }

  // ---- quét ---------------------------------------------------------------------

  /** `engine` = false: việc này không cần sidecar (đọc và ghi tag). */
  function canRun(engine) {
    if (!state.bytes) return refuse("Mở PDF trước.");
    if (engine !== false && (sidecar.state !== "ready" || !sidecar.base)) return refuse("Engine chưa sẵn sàng.");
    if (editing()) return refuse("Bấm Xong ở chế độ chỉnh sửa trước đã.");
    if (state.bytes.length > MAX_BIN) return refuse("PDF quá lớn để đếm (giới hạn ~1GB).");
    return true;
  }

  function refuse(vi) {
    toast(tr(vi), "bad");
    return false;
  }

  /**
   * Các trang người dùng muốn đếm (từ 1), null nếu gõ sai. Ô trống = `blank`. Không dùng PageRange.parseSpec:
   * nó bỏ qua mẩu sai và kéo "15" về trang cuối, tức là lặng lẽ đếm một trang khác trang người dùng gõ.
   */
  function wantedPages(blank) {
    const spec = $("tk-pages").value.trim();
    if (!spec) return blank;
    const pages = Core.parsePages(spec, state.numPages);
    if (!pages) toast(tr("Số trang không hợp lệ (tài liệu có {n} trang). Ví dụ: 5, 7-9", { n: state.numPages }), "bad");
    return pages;
  }

  function stopScan() {
    tk.runSeq++;
    if (tk.abort) tk.abort.abort();
    tk.abort = null;
    tk.busy = false;
  }

  /** Hỏi sidecar về một trang. Ném lỗi có lời giải thích; lỗi HTTP không bao giờ thành một câu trả lời rỗng. */
  async function ask(page, what, bytes, signal) {
    if (sidecar.state !== "ready" || !sidecar.base) throw new Error(tr("Engine chưa sẵn sàng."));
    const res = await sidecarFetch("/takeoff-scan-bin?page=" + page + "&what=" + what, {
      method: "POST",
      headers: { "Content-Type": "application/pdf" },
      signal,
      body: new Blob([bytes], { type: "application/pdf" }), // BI-24/BI-49: không qua chuỗi JS
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {}
    if (data && data.success) return data;
    const msg = (data && (data.error || data.detail)) || "HTTP " + res.status;
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }

  /**
   * Quét lần lượt từng trang còn thiếu. Dừng giữa chừng thì giữ các trang đã xong, và warnings() nói rõ
   * trang nào chưa có. Trả false nếu bị dừng, lỗi, hoặc tài liệu đã đổi trong lúc quét.
   */
  async function scan(what, pages) {
    const store = what === "labels" ? tk.labels : tk.shapes;
    const todo = pages.filter((p) => !store.has(p));
    stopScan();
    const seq = tk.runSeq;
    const bytes = state.bytes;
    tk.bytes = bytes;
    tk.busy = true;
    tk.sticky = null;
    render();
    try {
      for (let k = 0; k < todo.length; k++) {
        setStatus(tr("Đang quét trang {p} ({i}/{n})…", { p: todo[k], i: k + 1, n: todo.length }));
        tk.abort = new AbortController();
        const data = await ask(todo[k], what, bytes, tk.abort.signal);
        if (seq !== tk.runSeq || state.bytes !== bytes) return false;
        store.set(todo[k], data);
      }
      return true;
    } catch (err) {
      if (seq !== tk.runSeq || err.name === "AbortError") return false;
      tk.sticky = { msg: tr("Lỗi quét: {msg}", { msg: err.message }), kind: "bad" };
      return false;
    } finally {
      if (seq === tk.runSeq) {
        tk.abort = null;
        tk.busy = false;
        recompute();
      }
    }
  }

  async function scanLabels() {
    if (tk.busy || !canRun()) return;
    const pages = wantedPages([currentPageIndex() + 1]);
    if (!pages) return;
    tk.pages.label = pages;
    tk.cur = null;
    tk.seq = [];
    await scan("labels", pages);
  }

  async function pickSample(page, x, y) {
    if (tk.busy || !canRun()) return;
    // Ô trống: thêm trang vừa bấm vào các trang đang đếm, để số của mẫu trước không biến mất.
    const pages = wantedPages([...new Set([...tk.pages.shape, page])].sort((a, b) => a - b));
    if (!pages) return;
    if (!(await scan("shapes", [page]))) return;
    const hit = Core.shapeAt(tk.shapes.get(page).shapes, x, y);
    if (!hit) {
      tk.sticky = { msg: tr("Không có hình khép kín ở chỗ vừa bấm. Thử bấm vào giữa cột, hoặc phóng to rồi bấm lại."), kind: "warn" };
      return render();
    }
    const tol = Number($("tk-tol").value) / 100;
    const dup = tk.samples.find((s) => Core.sameShape(s.shape, hit, tol));
    if (dup) {
      tk.sticky = { msg: tr("Hình này cùng cỡ với “{name}” đã có trong bảng.", { name: dup.name }), kind: "warn" };
    } else {
      const n = ++tk.sampleSeq;
      tk.samples.push({ id: "s" + n, name: tr("Hình {n}", { n }), shape: hit });
    }
    tk.pages.shape = pages;
    tk.cur = Core.shapeId(page, hit);
    await scan("shapes", pages);
  }

  // ---- xem từng mục, sửa, bỏ -----------------------------------------------------

  async function goTo(id, focusEdit) {
    const it = itemById(id);
    if (!it) return;
    tk.cur = id;
    render();
    await renderPageCanvas(it.page - 1);
    drawAll();
    const hl = document.querySelector('.tk-hl[data-id="' + id + '"]');
    if (hl) hl.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
    else scrollToPage(it.page - 1);
    if (focusEdit) {
      $("tk-edit").focus();
      $("tk-edit").select();
    }
  }

  async function showSpot(page, b) {
    await renderPageCanvas(page - 1);
    drawAll();
    const m = state.pageMetas[page - 1];
    const v = $("viewer");
    if (!m || !m.canvas) return;
    const r = m.canvas.getBoundingClientRect();
    const o = v.getBoundingClientRect();
    const s = r.width / m.page.getViewport({ scale: 1 }).width;
    v.scrollTo({
      left: v.scrollLeft + r.left - o.left + ((b[0] + b[2]) / 2) * s - o.width / 2,
      top: v.scrollTop + r.top - o.top + ((b[1] + b[3]) / 2) * s - o.height / 2,
      behavior: "smooth",
    });
  }

  function step(dir) {
    if (!tk.seq.length) return;
    const i = tk.seq.indexOf(tk.cur);
    goTo(tk.seq[(i + dir + tk.seq.length) % tk.seq.length]);
  }

  function setEdit(id, patch) {
    tk.edits.set(id, { ...(tk.edits.get(id) || {}), ...patch });
    recompute();
  }

  function saveCurrent() {
    const it = tk.cur && itemById(tk.cur);
    const text = $("tk-edit").value.trim();
    if (!it || !text) return;
    if (it.src === "shape") {
      const s = tk.samples.find((x) => x.id === it.key);
      if (s) s.name = text;
      recompute();
      return;
    }
    const nextReview = tk.review.findIndex((r) => r.id === it.id);
    setEdit(it.id, { text, off: false });
    // Đang sửa danh sách "cần xem lại" thì nhảy luôn sang cái kế tiếp.
    if (nextReview >= 0 && tk.review.length) goTo(tk.review[Math.min(nextReview, tk.review.length - 1)].id, true);
  }

  function toggleOff(id) {
    const it = itemById(id);
    if (it) setEdit(id, { off: !it.off });
  }

  // ---- chuột trên bản vẽ: khoanh vùng, chọn hình mẫu, bấm ô sáng -------------------

  function setPick(what) {
    if (tk.pick === what) what = null;
    if (what && !canRun()) return;
    if (what && window.Capture && window.Capture.active) window.Capture.exit();
    tk.pick = what;
    tk.sticky = null;
    if (tk.drag) {
      tk.drag.el.remove();
      tk.drag = null;
    }
    $("viewer").classList.toggle("capture-mode", !!what); // con trỏ chữ thập, dùng chung với Copy ảnh
    render();
  }

  function local(d, e) {
    const r = d.canvas.getBoundingClientRect();
    return { x: Math.max(0, Math.min(e.clientX - r.left, r.width)), y: Math.max(0, Math.min(e.clientY - r.top, r.height)) };
  }

  $("viewer").addEventListener(
    "mousedown",
    (e) => {
      tk.swallow = false;
      if (!tk.open || !(tk.pick || tags.picking) || e.button !== 0) return;
      const wrap = e.target.closest && e.target.closest(".page-wrap");
      const i = wrap ? +wrap.dataset.index : -1;
      const m = state.pageMetas && state.pageMetas[i];
      if (!m || !m.canvas) return;
      e.preventDefault();
      e.stopPropagation();
      const d = { i, canvas: m.canvas, el: el("div", "cap-marquee"), tag: tags.picking };
      Object.assign(d, { from: local(d, e) });
      wrap.appendChild(d.el);
      tk.drag = d;
    },
    true
  );

  window.addEventListener(
    "mousemove",
    (e) => {
      const d = tk.drag;
      if (!d || d.tag || tk.pick === "sample") return;
      const c = local(d, e);
      d.el.style.left = Math.min(c.x, d.from.x) + "px";
      d.el.style.top = Math.min(c.y, d.from.y) + "px";
      d.el.style.width = Math.abs(c.x - d.from.x) + "px";
      d.el.style.height = Math.abs(c.y - d.from.y) + "px";
    },
    true
  );

  window.addEventListener(
    "mouseup",
    (e) => {
      const d = tk.drag;
      if (!d) return;
      tk.drag = null;
      d.el.remove();
      const c = local(d, e);
      const s = state.scale;
      tk.swallow = true;
      if (d.tag) {
        if (Math.hypot(c.x - d.from.x, c.y - d.from.y) < DRAG_THRESHOLD) tags.onPageClick(d.i + 1, d.from.x / s, d.from.y / s, e.shiftKey);
        return;
      }
      const what = tk.pick;
      if (what === "sample") {
        setPick(null);
        pickSample(d.i + 1, d.from.x / s, d.from.y / s);
        return;
      }
      if (Math.abs(c.x - d.from.x) < DRAG_THRESHOLD || Math.abs(c.y - d.from.y) < DRAG_THRESHOLD) return;
      tk.bytes = state.bytes;
      tk.regions.push({
        page: d.i + 1,
        bbox: [Math.min(c.x, d.from.x) / s, Math.min(c.y, d.from.y) / s, Math.max(c.x, d.from.x) / s, Math.max(c.y, d.from.y) / s],
        mode: what,
        all: $("tk-region-all").checked,
      });
      setPick(null);
      recompute();
    },
    true
  );

  document.addEventListener("click", (e) => {
    if (!tk.open || tk.pick || tk.busy || tags.picking) return;
    if (tk.swallow) {
      tk.swallow = false;
      return;
    }
    const hl = e.target.closest && e.target.closest(".tk-hl, .tk-area");
    if (!hl) return;
    if (hl.dataset.tag) return tags.onLayerClick(hl);
    const id = hl.dataset.id;
    if (hl.classList.contains("loose")) {
      tk.seq = tk.review.map((r) => r.id);
      goTo(id, true);
    } else {
      tk.cur = id;
      toggleOff(id);
    }
  });

  // ---- xuất ----------------------------------------------------------------------

  /** Còn nhãn chưa đếm hoặc trang chưa quét thì phải nói trước khi con số rời khỏi bảng này. */
  function pendingNotes() {
    const open = tk.review.filter((r) => !r.key).length;
    const notes = warnings();
    if (open) notes.push(tr("{n} nhãn chưa đọc được nên chưa đếm.", { n: open }));
    const doubt = tk.review.length - open;
    if (doubt) notes.push(tr("{n} nhãn đọc chưa chắc nhưng đang được đếm.", { n: doubt }));
    return notes;
  }

  async function saveAsTags() {
    if (tk.busy || tags.busy || !tk.rows.length || !canRun(false)) return;
    const notes = pendingNotes();
    if (notes.length && !(await uiConfirm(notes.join("\n\n"), { title: tr("Lưu thành tag"), okText: tr("Vẫn lưu"), cancelText: tr("Hủy") }))) return;
    if (await tags.save(Core.rowsToTags(tk.rows, tk.items, tk.mode === "shape"))) setMode("tags");
  }

  async function doExport(fmt) {
    if (tk.mode === "tags") {
      if (tags.busy || !tags.count() || !canRun()) return;
      const notes = tags.warnings();
      if (notes.length && !(await uiConfirm(notes.join("\n\n"), { title: tr("Xuất bảng đếm"), okText: tr("Vẫn xuất"), cancelText: tr("Hủy") }))) return;
      return writeFile(fmt, await tags.exportTables());
    }
    if (tk.busy || !tk.rows.length || !canRun()) return;
    const notes = pendingNotes();
    if (notes.length && !(await uiConfirm(notes.join("\n\n"), { title: tr("Xuất bảng đếm"), okText: tr("Vẫn xuất"), cancelText: tr("Hủy") }))) return;
    const label = tk.mode === "label";
    const prefix = $("tk-prefix").value.trim();
    const info = [
      [tr("File"), state.name || "document.pdf"],
      [tr("Trang đã đếm"), Core.pageText(tk.pages[tk.mode])],
      [tr("Cách đếm"), label ? tr("Theo nhãn") : tr("Theo hình")],
      label ? [tr("Chỉ đếm các mã"), prefix || tr("mọi mã")] : [tr("Cho phép lệch kích thước"), $("tk-tol").value + "%"],
      [tr("Số vùng khoanh"), tk.regions.length],
      [tr("Đã bỏ bằng tay"), tk.items.filter((it) => it.off).length],
      ...notes.map((n) => [tr("Lưu ý"), n]),
    ];
    if (label) info.push([tr("Lưu ý"), tr("Đây là số NHÃN trên bản vẽ. Dầm, giằng liên tục có thể có nhiều nhãn cho một cấu kiện.")]);
    const tables = Core.exportTables(tk.rows, tk.items, { t: tr, info, mode: tk.mode });
    if (tk.cmp) {
      const rows = tk.cmp.rows.map((r) => [r.show, r.labels, r.shapes, r.labels - r.shapes]);
      rows.push([tr("Hình không có nhãn ở gần"), 0, tk.cmp.loneShapes.length, -tk.cmp.loneShapes.length]);
      tables.push({ name: tr("So nhãn - hình"), header: [tr("Mã"), tr("Số nhãn"), tr("Số hình"), tr("Lệch")], rows });
    }
    return writeFile(fmt, tables);
  }

  /**
   * Excel đọc CSV theo định dạng vùng của WINDOWS, không theo ngôn ngữ của Nabu. Ở vùng dùng dấu phẩy, "9.962" bị đọc thành
   * 9962. Không hỏi được Windows thì dùng dấu chấm như trước.
   */
  async function csvDecimal() {
    try {
      const { locale } = await window.desktop.appInfo();
      return new Intl.NumberFormat(locale).format(1.5).includes(",") ? "," : ".";
    } catch (_) {
      return ".";
    }
  }

  async function writeFile(fmt, tables) {
    try {
      const res = await sidecarFetch("/takeoff-export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fmt, tables, decimal: await csvDecimal() }),
      });
      if (!res.ok) {
        let msg = "HTTP " + res.status;
        try {
          msg = (await res.json()).detail || msg;
        } catch (_) {}
        throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      const name = (state.name || "document").replace(/\.pdf$/i, "") + "-dem-cau-kien." + fmt;
      const r = await window.desktop.saveFile(bytes, name, [{ name: fmt.toUpperCase(), extensions: [fmt] }]);
      if (r && r.saved) toast(tr("Đã xuất bảng đếm."), "good"); // hủy hộp thoại thì im lặng; ghi lỗi thì ném
    } catch (err) {
      toast(tr("Không xuất được: {msg}", { msg: err.message }), "bad");
    }
  }

  // ---- mở / đóng -------------------------------------------------------------------

  function place() {
    const main = document.querySelector("main");
    if (main) $("tk-panel").style.top = Math.max(8, Math.round(main.getBoundingClientRect().top) + 12) + "px";
  }

  function open() {
    if (!canRun(false)) return;
    if (window.FindReplace && window.FindReplace.active) window.FindReplace.close(); // cùng một chỗ trên màn hình
    if (tk.bytes && tk.bytes !== state.bytes) drop();
    tags.load();
    tk.open = true;
    $("tk-panel").hidden = false;
    place();
    recompute();
    if (tk.mode !== "tags") $("tk-pages").focus();
  }

  /** Đóng bảng chỉ là cất đi: kết quả và phần sửa tay còn nguyên cho tới khi tài liệu đổi. */
  function close() {
    if (!tk.open) return;
    if (tk.busy) stopScan();
    if (tk.pick) setPick(null);
    // Còn điểm vừa đánh dấu thì ghi xong mới cất bảng: bấm ✕ không được làm mất công bấm tay.
    if (tags.pending && state.bytes) {
      tags.finish().then((ok) => ok && close());
      return;
    }
    if (tags.picking) tags.finish();
    tags.stopPlacing();
    tk.open = false;
    $("tk-panel").hidden = true;
    clearLayers();
  }

  /** renderAll / rerenderChanged gọi. Chỉ bỏ kết quả khi bytes THẬT SỰ khác — vẽ lại trang thì không mất gì. */
  function invalidate() {
    if (tk.open) tags.load();
    if (tk.bytes && state.bytes && tk.bytes !== state.bytes && tk.alike.size && tk.alike.has(mark(state.bytes))) tk.bytes = state.bytes;
    if (!tk.bytes || tk.bytes === state.bytes) {
      if (tk.open) drawAll();
      return;
    }
    const had = hasWork();
    drop();
    clearLayers();
    if (!tk.open) return;
    if (had) tk.sticky = { msg: tr("Tài liệu vừa thay đổi — hãy đếm lại."), kind: "warn" };
    render();
  }

  function reset() {
    tags.forget();
    close();
    drop();
    $("tk-pages").value = "";
    $("tk-prefix").value = "";
  }

  // ---- gắn nút ----------------------------------------------------------------------

  $("btn-takeoff").onclick = open;
  $("tk-close").onclick = close;
  $("tk-mode-label").onclick = () => setMode("label");
  $("tk-mode-shape").onclick = () => setMode("shape");
  $("tk-mode-tags").onclick = () => setMode("tags");
  $("tk-save-tags").onclick = saveAsTags;
  $("tg-xlsx").onclick = () => doExport("xlsx");
  $("tg-csv").onclick = () => doExport("csv");
  $("tk-scan").onclick = scanLabels;
  $("tk-stop").onclick = () => {
    stopScan();
    recompute();
  };
  $("tk-sample").onclick = () => setPick("sample");
  $("tk-in").onclick = () => setPick("in");
  $("tk-out").onclick = () => setPick("out");
  $("tk-region-clear").onclick = () => {
    tk.regions = [];
    recompute();
  };
  $("tk-sample-clear").onclick = () => {
    tk.samples = [];
    tk.pages.shape = [];
    recompute();
  };
  $("tk-prefix").addEventListener("input", recompute);
  $("tk-tol").onchange = recompute;
  $("tk-prev").onclick = () => step(-1);
  $("tk-next").onclick = () => step(1);
  $("tk-save").onclick = saveCurrent;
  $("tk-off").onclick = () => tk.cur && toggleOff(tk.cur);
  $("tk-xlsx").onclick = () => doExport("xlsx");
  $("tk-csv").onclick = () => doExport("csv");
  $("tk-rows").onclick = (e) => {
    const b = e.target.closest("[data-row]");
    const r = b && tk.rows.find((x) => x.id === b.dataset.row);
    if (!r) return;
    const i = r.ids.indexOf(tk.cur);
    tk.seq = r.ids.slice();
    goTo(r.ids[(i + 1) % r.ids.length]); // bấm lại cùng dòng = sang vị trí kế
  };
  $("tk-review-list").onclick = (e) => {
    const b = e.target.closest("[data-review]");
    if (!b) return;
    tk.seq = tk.review.map((r) => r.id);
    goTo(b.dataset.review, true);
  };

  function setMode(mode) {
    if (tk.busy || tags.busy || tags.picking) return;
    if (tk.pick) setPick(null);
    tk.mode = mode;
    tk.cur = null;
    tk.seq = [];
    tk.sticky = null;
    recompute();
  }

  $("tk-panel").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.id === "tk-edit") {
      e.preventDefault();
      saveCurrent();
    } else if (e.key === "Enter" && e.target.id === "tk-pages" && tk.mode === "label") {
      e.preventDefault();
      scanLabels();
    }
  });
  window.addEventListener(
    "keydown",
    (e) => {
      if (!tk.open || $("confirm-modal").hidden === false) return;
      if (tags.adding && draftKey(e)) return;
      if (tags.measuring && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || "")) {
        tags.undoPoint();
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (e.key !== "Escape") return;
      if (tags.adding) tags.escape();
      else if (tags.picking) tags.stopPlacing();
      else if (tk.pick) setPick(null);
      else if ($("tk-panel").contains(document.activeElement)) close();
      else return;
      e.preventDefault();
      e.stopPropagation();
    },
    true
  );
  /** Phím khi đang đánh dấu điểm. Trả true nếu đã xử lý: Ctrl+Z lùi một điểm; lệnh khác của tài liệu phải chờ Xong. */
  function draftKey(e) {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
    const k = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && k === "z" && !typing) tags.undoPoint();
    else if (e.key === "Enter" && !typing && !(document.activeElement && document.activeElement.tagName === "BUTTON")) tags.enter();
    else if (e.key === "Delete" && !typing) tags.cut();
    // Zoom chạy bình thường; Lưu và Mở là phím tắt của menu gốc, tự gọi finish() hoặc hỏi.
    else if (ctrl && !typing && !["=", "+", "-", "_", "0", "s", "o", "control", "c"].includes(k)) toast(tr(MARKING), "bad");
    else return false;
    e.preventDefault();
    e.stopImmediatePropagation();
    return true;
  }
  const MARKING = "Bấm Xong để ghi phần vừa đánh dấu trước đã.";

  // Còn điểm chưa ghi thì nút của phần khác (xoay, xoá trang, hoàn tác, ký…) chưa bấm được: chúng đổi tài liệu ngay
  // dưới bản nháp. Bản vẽ, bảng này, hộp thoại và các nút zoom vẫn dùng bình thường.
  for (const type of ["mousedown", "click"]) {
    window.addEventListener(
      type,
      (e) => {
        if (!tags.pending || !e.target.closest) return;
        if (e.target.closest("#viewer, #tk-panel, .modal, #btn-zoom-in, #btn-zoom-out, #zoom-input, #btn-fit-width, #btn-fit-height, #btn-fit-page")) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (type === "mousedown") toast(tr(MARKING), "bad");
      },
      true
    );
  }

  window.addEventListener("resize", () => tk.open && place());
  window.addEventListener("i18n:changed", () => tk.open && render());

  window.Takeoff = {
    get active() {
      return tk.open;
    },
    get picking() {
      return !!tk.pick || tags.picking;
    },
    /** Số điểm đã đánh dấu mà chưa ghi vào PDF. */
    get pending() {
      return tags.pending;
    },
    /** Ctrl+Z lúc này là lùi một điểm vừa bấm, không phải hoàn tác tài liệu. */
    get stepping() {
      return !!tags.pending || tags.measuring;
    },
    /** Gọi trước khi lưu file. false = còn điểm chưa ghi được, nơi gọi phải dừng. */
    finish: () => tags.finish(),
    undoPoint: () => tags.undoPoint(),
    open,
    /** Mở thẳng thẻ "Đã lưu", nơi có danh sách tag và các lời nhắc. */
    openTags: () => {
      open();
      if (tk.open) setMode("tags");
    },
    close,
    reset,
    invalidate,
    drawLayer,
    hasHits: () => tk.open && ((tk.mode === "tags" && (tags.count() > 0 || tags.picking)) || tk.items.length > 0 || tk.review.length > 0 || tk.regions.length > 0),
  };
})();
