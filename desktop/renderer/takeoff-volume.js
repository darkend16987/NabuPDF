"use strict";

/**
 * Nabu PDF — KHỐI LƯỢNG BÊ TÔNG của cấu kiện đã đếm (thuần, không DOM). BI-153.
 *
 * Chỗ DUY NHẤT trong app tạo ra một con số m³, kể cả khối xây của tường (BI-157), là số KHÔNG BAO GIỜ được cộng vào bê tông. Bảng trên màn hình, bảng vẽ lên PDF và file Excel đều lấy từ đây.
 *
 * SỐ NGUYÊN, KHÔNG SỐ THỰC. Mọi độ dài là số nguyên mm, diện tích là mm², thể tích là mm³ (BigInt). Diện tích đo từ
 * hình trên bản vẽ được làm tròn tới mm² MỘT lần, ngay lúc đổi từ point; từ đó trở đi phép nhân là chính xác, nên
 * người dùng bấm máy tính theo các số đang hiện sẽ ra đúng số của app.
 *
 * LÀM TRÒN. Mỗi DÒNG của bảng làm tròn đến 0,001 m³, 5 lên như Excel, rồi mới cộng: bảng in ra cộng tay vẫn khớp.
 *
 * THIẾU THÌ LIỆT KÊ, KHÔNG COI LÀ 0. quantity() trả lý do cho mọi tag không tính được. Không suy diện tích hay chiều cao
 * từ nhãn: trên hồ sơ thật "1200x1800x370" có số thứ ba KHÔNG phải chiều cao, và tờ ghi TL 1/25 đo ra lệch 2,1%.
 *
 * Nạp sau takeoff-area.js, takeoff-line.js và takeoff-wall.js, trước takeoff-core.js; chỉ công bố window.TakeoffVolume (BI-14).
 */
(function () {
  const Area = (typeof window !== "undefined" && window.TakeoffArea) || (typeof require === "function" ? require("./takeoff-area.js") : null);
  const Line = (typeof window !== "undefined" && window.TakeoffLine) || (typeof require === "function" ? require("./takeoff-line.js") : null);
  const Wall = (typeof window !== "undefined" && window.TakeoffWall) || (typeof require === "function" ? require("./takeoff-wall.js") : null);
  const PT_MM = 25.4 / 72;
  const FIELDS = ["calc", "sec", "unit", "h", "z0", "z1", "s", "th", "doors", "conc", "tf", "tp"]; // tf, tp: các mặt trát và chiều cao trát trong (BI-164), không dự vào m³; s: chiều dày sàn phải trừ khỏi chiều cao dầm, "0" là không có sàn; th, doors: bề dày và cửa của vách, tường. Tường xây: s là chiều cao dầm hoặc chiều dày sàn ngay trên tường, conc là lanh tô, bổ trụ, giằng trong tường
  const CALCS = ["", "none", "sec", "shape", "unit", "len"];
  const WARN_DEV = 0.01; // đoạn kiểm lệch quá mức này thì cảnh báo và ghi vào bảng xuất
  const MAX_DEV = 0.05; // quá mức này thì hai đoạn không cùng một tỷ lệ: không nhận

  const tidy = (s) => String(s == null ? "" : s).normalize("NFC").replace(/[‐-―−]/g, "-").replace(/\s+/g, " ").trim();

  /** "13,450" → 13450 (với dec = 3). Trả null nếu không phải một số có tối đa `dec` số lẻ. Không đi qua số thực. */
  function scaled(text, dec) {
    const m = new RegExp(`^(\\d{1,9})(?:[.,](\\d{1,${dec}}))?$`).exec(text);
    return m ? Number(m[1] + (m[2] || "").padEnd(dec, "0")) : null;
  }

  /** 13450 → "13.450"; `min` là số chữ số lẻ tối thiểu, phần 0 thừa phía sau thì bỏ. */
  function unscale(n, dec, min) {
    const s = String(Math.abs(n)).padStart(dec + 1, "0");
    const frac = s.slice(s.length - dec).replace(/0+$/, "").padEnd(min, "0");
    return (n < 0 ? "-" : "") + s.slice(0, s.length - dec) + (frac ? "." + frac : "");
  }

  // ---- đọc ô người dùng gõ --------------------------------------------------------
  // Mỗi hàm trả chuỗi chuẩn để ghi vào tag, "" nếu ô trống, undefined nếu gõ sai (giao diện phải nói ra, không đoán hộ).

  /** Chiều dài mm: số nguyên. "1.200" không nhận: không biết là 1200 hay 1,2. */
  function parseLen(text, max) {
    const s = tidy(text).replace(/ ?mm$/i, "");
    if (!s) return "";
    return /^\d{1,8}$/.test(s) && Number(s) >= 1 && Number(s) <= (max || 100000) ? String(Number(s)) : undefined;
  }

  /** Chiều dày sàn mm; 0 là dầm không nằm dưới sàn. Dưới 50 gần như chắc là gõ cm. */
  function parseSlab(text) {
    const s = tidy(text).replace(/ ?mm$/i, "");
    if (!s) return "";
    return /^\d{1,5}$/.test(s) && okDepth("s", Number(s)) ? String(Number(s)) : undefined;
  }

  /** Bề dày vách mm. */
  function parseThick(text) {
    const s = parseLen(text);
    return s && !okDepth("s", Number(s)) ? undefined : s;
  }

  /** Danh sách cửa của một diện vách, dạng chuẩn "D1 900x2200 x2; S1 1200x1400 x1". */
  function parseDoors(text, min) {
    const got = Wall.parseDoors(text, null, min);
    return got.bad ? undefined : Wall.doorText(got.list);
  }

  /** Cao độ mét, tối đa 3 số lẻ: "+3,600" → "3.600", "±0.000" → "0.000". Số nguyên từ 100 trở lên ("-700") gần như chắc là gõ nhầm mm. */
  function parseLevel(text) {
    const s = tidy(text).replace(/ ?m$/i, "");
    if (!s) return "";
    const m = /^([+\-±]?) ?(.+)$/.exec(s);
    const v = scaled(m[2], 3);
    if (v == null || v > 999000 || (v >= 100000 && !/[.,]/.test(m[2])) || (m[1] === "±" && v)) return undefined;
    return unscale(m[1] === "-" ? -v : v, 3, 3).replace(/^-(0\.000)$/, "$1");
  }

  /** Tiết diện: "220x400" (mm), "D400" (mm), hoặc diện tích "1,65 m2". Cạnh dưới 50 mm là đã gõ nhầm cm. */
  function parseSec(text) {
    const s = tidy(text).toUpperCase().replace(/ ?MM$/, "");
    if (!s) return "";
    const ok = (v) => v >= 50 && v <= 20000;
    let m = /^(\d{1,5}) ?[X×*] ?(\d{1,5})$/.exec(s);
    if (m) return ok(+m[1]) && ok(+m[2]) ? +m[1] + "x" + +m[2] : undefined;
    m = /^[DØΦ] ?=? ?(\d{1,5})$/.exec(s);
    if (m) return ok(+m[1]) ? "D" + +m[1] : undefined;
    m = /^(.+?) ?M[2²]$/.exec(s);
    const a = m && scaled(m[1], 6);
    return a && a >= 2500 && a <= 1e9 ? unscale(a, 6, 0) + "m2" : undefined;
  }

  /** Thể tích một cái (m³), tối đa 6 số lẻ. */
  function parseUnit(text) {
    const s = tidy(text).replace(/ ?m[3³]$/i, "");
    if (!s) return "";
    const v = scaled(s, 6);
    return v && v <= 1e10 ? unscale(v, 6, 0) : undefined;
  }

  /** Số mặt trát [trong, ngoài] của một diện tường xây. "0" là người dùng nói không trát; trống là chưa khai. */
  const FACES = { 0: [0, 0], in: [1, 0], in2: [2, 0], mix: [1, 1], out: [0, 1], out2: [0, 2] };

  const PARSE = { h: parseLen, z0: parseLevel, z1: parseLevel, sec: parseSec, unit: parseUnit, s: parseSlab, th: parseThick, doors: (v) => parseDoors(v), conc: (v) => parseDoors(v, Wall.THIN), calc: (v) => (CALCS.includes(v) ? v : undefined), tf: (v) => (!v || Object.hasOwn(FACES, v) ? v : undefined), tp: parseLen };

  /**
   * Tiết diện mm gợi ý từ kích thước ghi trên nhãn: "22x40" là cm, "300x500" là mm. Một số nhỏ một số lớn ("22x400"),
   * hay ba số ("1200x1800x370") thì không đoán: trả "".
   */
  function secFromLabel(size) {
    const m = /^(\d{1,5}) ?[xX×*] ?(\d{1,5})$/.exec(tidy(size)) || /^[DØΦ] ?(\d{1,5})$/i.exec(tidy(size));
    if (!m) return "";
    const v = m.slice(1).map(Number);
    const cm = v.every((x) => x < 100);
    if (!cm && v.some((x) => x < 100)) return "";
    const mm = v.map((x) => (cm ? x * 10 : x));
    return parseSec(mm.length === 2 ? mm.join("x") : "D" + mm[0]) || "";
  }

  // ---- tính -----------------------------------------------------------------------------

  const levelMm = (s) => (s === "" || s == null ? null : (s[0] === "-" ? -1 : 1) * scaled(s.replace(/^-/, ""), 3));

  /** Diện tích một tiết diện đã chuẩn, mm². */
  function secArea(sec) {
    let m = /^(\d+)x(\d+)$/.exec(sec);
    if (m) return +m[1] * +m[2];
    m = /^D(\d+)$/.exec(sec);
    if (m) return Math.round((Math.PI * +m[1] * +m[1]) / 4);
    return scaled(sec.replace(/m2$/, ""), 6);
  }

  /** Diện tích thật (mm²) của một hình có diện tích `pt2` trên giấy; `k` là số mm thật ứng với một point. */
  const shapeArea = (pt2, k) => Math.round(pt2 * k * k);

  /** Diện tích thật (mm²) của một điểm: hình đếm được, hoặc vùng sàn vẽ tay (đã trừ lỗ và sàn khác nằm trong). */
  const pointArea = (p, k) => (p.ring ? Area.parts(p, k).net : shapeArea(p.a, k));

  /** Chiều cao và cao độ: { h, z0, z1 } theo mm, hoặc { why }. Có đủ hai cao độ thì chiều cao suy từ chúng. */
  function height(tag) {
    const h = tag.h ? Number(tag.h) : null;
    let z0 = levelMm(tag.z0);
    let z1 = levelMm(tag.z1);
    if (z0 != null && z1 != null) {
      if (z1 <= z0) return { why: "zorder" };
      if (h != null && h !== z1 - z0) return { why: "clash" };
      return z1 - z0 > 100000 ? { why: "tall" } : { h: z1 - z0, z0, z1 };
    }
    if (h == null) return { why: z0 != null || z1 != null ? "z" : "h" };
    if (z0 != null) z1 = z0 + h;
    else if (z1 != null) z0 = z1 - h;
    return { h, z0, z1 };
  }

  /**
   * Các đoạn cao độ mà bê tông cột KHÔNG tính: { zones: [[từ, đến]] } theo mm, hoặc { why }. rule = "under" (mặc định): trừ
   * chiều dày sàn ở mỗi tầng, vì sàn tính đủ diện tích và dầm đo thông thủy giữa mặt cột. rule = "beam": trừ cả chiều cao dầm
   * (khoản 5.4 Phụ lục VI Thông tư 13/2021), khi đó dầm phải đo suốt qua cột. Sàn và dầm của một tầng nằm ngay DƯỚI cao độ
   * tầng đó. Tầng cột đi qua mà chưa khai, hay đỉnh cột không trùng tầng nào, thì không biết phải trừ bao nhiêu: báo ra,
   * không coi là 0 (không có thì gõ "sàn 0", "dầm 0").
   */
  function cutZones(z0, z1, levels, rule) {
    const f = rule === "beam" ? "d" : "s";
    const hit = levels.filter((l) => l.z > z0 && l.z <= z1);
    if (!hit.some((l) => l.z === z1)) return { why: "top" };
    const bare = hit.filter((l) => l[f] == null);
    if (bare.length) return { why: (f === "d" ? "beam:" : "slab:") + bare.map((l) => l.name).join(", ") };
    return { zones: hit.map((l) => [Math.max(z0, l.z - l[f]), l.z]) };
  }

  /** Các đoạn sàn, dầm phải trừ của một cột hoặc vách khai bằng hai cao độ; cấu kiện khác thì không trừ gì. Vách luôn trừ sàn, không trừ dầm. */
  const onLevels = (tag) => (!tag.kind || tag.kind === "wall") && !!tag.z0 && !!tag.z1;
  const cutsOf = (tag, H) => (tag.levels && onLevels(tag) ? cutZones(H.z0, H.z1, tag.levels, tag.kind === "wall" ? "under" : tag.rule) : { zones: [] });

  /**
   * Dấu để ĐỐI CHIẾU, không phải số liệu (BI-162): "từ~đến:" rồi các đoạn đang bị trừ, "?" nếu chưa biết phải trừ gì, "" nếu cấu kiện không
   * dựa vào cao độ tầng. Cột sang file khác thì sàn, dầm ở cùng cao độ có thể dày khác, mà không có gì khác cho thấy điều đó.
   */
  function basis(tag) {
    const H = onLevels(tag) ? height(tag) : { why: "h" };
    if (H.why) return "";
    const B = cutsOf(tag, H);
    return `${H.z0}~${H.z1}:` + (B.why ? "?" : B.zones.map(([a, b]) => a + "-" + b).join());
  }

  /** Dấu ghi trong file (tag.lv) còn nói về đúng hai cao độ này không: người dùng sửa cao độ thì dấu cũ hết hiệu lực. */
  const sealed = (tag) => { const now = basis(tag); return !!tag.lv && !!now && tag.lv.split(":")[0] === now.split(":")[0]; };

  /** Tag đang bị trừ theo sàn, dầm KHÁC với lúc nó được ghi. */
  const alien = (tag) => sealed(tag) && tag.lv !== basis(tag);

  /** Tag chưa ra số CHỈ vì vậy. Tag chỉ đếm, hay tính theo khối lượng gõ sẵn, thì không có gì để hỏi người dùng. */
  const waits = (tag) => alien(tag) && quantity(tag).why === "levels";

  /**
   * Dầm (BI-155): tổng chiều dài các đoạn thông thủy × rộng × (cao − chiều dày sàn), vì sàn đã tính đủ diện tích. Trả thêm
   * { len, sides, soffit }: tổng dài mm, ván khuôn hai thành và ván khuôn đáy (mm²).
   */
  function beam(tag, no) {
    if (tag.calc !== "len") return no("calc");
    if (!tag.sec) return no("sec");
    const w = Line.size(tag.sec);
    if (!w) return no("bsec");
    if (!tag.s) return no("s");
    const cut = Number(tag.s);
    const h = w.h - cut;
    if (h <= 0) return no("thin");
    if (tag.moved) return no("moved");
    if (!(tag.k > 0)) return no(tag.kwhy || "scale");
    if (tag.cross) return no(tag.cross);
    const len = tag.pts.reduce((s, p) => s + Line.mm(p.seg, p.k || tag.k), 0);
    return { state: "ok", n: tag.pts.length, area: null, len, h, cut, z0: null, z1: null, sides: 2 * len * h, soffit: len * w.b, mm3: BigInt(len) * BigInt(w.b) * BigInt(h) };
  }

  /** Chiều dài theo tim từng đoạn của một tag vách, tường (mm). */
  const lengths = (tag) => tag.pts.map((p) => Wall.mm(p, tag.th / (p.k || tag.k), p.k || tag.k));

  /**
   * Vách (BI-156): (tổng dài theo tim × cao − cửa) × dày. Vách tính LIỀN qua ô cửa rồi trừ từng cửa, nên phần trên cửa thuộc về vách. Cao
   * luôn trừ sàn chứ không trừ dầm, kể cả khi cột tính đến đáy dầm: dầm dừng ở mặt vách, phần nằm trong vách là của vách. Trả thêm mm²:
   *   gross, holes   một mặt vách chưa trừ cửa, và tổng diện tích cửa
   *   form, reveal   ván khuôn hai mặt (đã trừ cửa), và ván khuôn hai má cộng đáy lanh tô của các cửa; chưa kể hai đầu vách
   */
  function wall(tag, no) {
    if (tag.calc !== "len") return no("calc");
    if (!tag.th) return no("th");
    const H = height(tag);
    if (H.why) return no(H.why);
    const B = cutsOf(tag, H);
    if (B.why) return no(B.why);
    if (alien(tag)) return no("levels");
    const cut = B.zones.reduce((s, [a, b]) => s + b - a, 0);
    const h = H.h - cut;
    if (h <= 0) return no("inbeam");
    if (tag.moved) return no("moved");
    if (!(tag.k > 0)) return no(tag.kwhy || "scale");
    if (tag.cross) return no(tag.cross);
    const th = Number(tag.th);
    const each = lengths(tag);
    const len = each.reduce((s, v) => s + v, 0);
    const doors = Wall.doorsOf(tag);
    const holes = doors.reduce((s, d) => s + d.w * d.h * d.n, 0);
    const gross = len * h;
    // Ba điều chắc chắn sai: cửa cao hơn vách; rộng hơn đoạn vách dài nhất; các cửa cao quá nửa vách (không thể xếp chồng) cộng lại dài hơn vách.
    const longest = Math.max(...each);
    const row = doors.reduce((s, d) => s + (d.h * 2 > h ? d.w * d.n : 0), 0);
    if (doors.some((d) => d.h > h || d.w > longest) || row > len || holes >= gross) return no("dbig");
    const reveal = doors.reduce((s, d) => s + d.n * th * (2 * d.h + d.w), 0);
    const part = (v) => BigInt(len) * BigInt(v) * BigInt(th);
    return { state: "ok", n: tag.pts.length, area: null, len, ...H, h, cut, zones: B.zones, gross, holes, form: 2 * (gross - holes), reveal, part, mm3: BigInt(gross - holes) * BigInt(th) };
  }

  /**
   * Tường xây (BI-157): (tổng dài theo tim × cao − cửa − bê tông trong tường) × dày. Cao trừ dầm HOẶC sàn ngay trên diện tường đó, người dùng nhập
   * theo từng diện: cùng một tầng mà tường dưới dầm 450 và tường dưới sàn 120 là hai số. Khai bằng hai cao độ thì bắt buộc nhập; gõ thẳng chiều
   * cao thì ô này trống nghĩa là số đã gõ là chiều cao xây. Trả thêm mm²: gross (một mặt chưa trừ), holes (cửa), conc (bê tông trong tường), face
   * (một mặt còn lại).
   */
  function brick(tag, no) {
    if (tag.calc !== "len") return no("calc");
    if (!tag.th) return no("th");
    const H = height(tag);
    if (H.why) return no(H.why);
    if (!tag.s && tag.z0 && tag.z1) return no("over");
    const cut = Number(tag.s || 0);
    const h = H.h - cut;
    if (h <= 0) return no("under");
    if (tag.moved) return no("moved");
    if (!(tag.k > 0)) return no(tag.kwhy || "scale");
    if (tag.cross) return no(tag.cross);
    const th = Number(tag.th);
    const each = lengths(tag);
    const len = each.reduce((s, v) => s + v, 0);
    const [doors, rc] = [Wall.doorsOf(tag), Wall.concOf(tag)];
    const sum = (list) => list.reduce((s, d) => s + d.w * d.h * d.n, 0);
    const [gross, holes, conc] = [len * h, sum(doors), sum(rc)];
    const face = gross - holes - conc;
    // Như vách, nhưng cho dư 20 mm: cửa kính, giằng thường dài đúng bằng khoảng giữa hai cột, mà khoảng đó đo bằng chuột nên hụt vài mm.
    const all = [...doors, ...rc];
    const row = all.reduce((s, d) => s + (d.h * 2 > h ? d.w * d.n : 0), 0);
    if (all.some((d) => d.h > h || d.w > Math.max(...each) + 20) || row > len + 20 || face <= 0) return no("xbig");
    return { state: "ok", n: tag.pts.length, area: null, len, ...H, h, cut, zones: [], gross, holes, conc, face, mm3: BigInt(face) * BigInt(th) };
  }

  /**
   * Trát của một diện tường xây (BI-164), như bảng bóc tay: mỗi mặt = tổng dài theo tim × cao − cửa. KHÔNG trừ lanh tô, bổ trụ, giằng: vữa phủ
   * qua chúng. Mặt trong có thể chỉ trát tới trên trần (`tp`), mặt ngoài luôn hết chiều cao tường.
   * `tp` cao hơn tường (trần nằm trên đáy dầm) thì lấy chiều cao tường và trả `over` = số đã khai để nói ra, chủ dự án chốt 2026-12-28. Má cửa rộng bằng bề dày tường: `jamb` là hai
   * bên và cạnh trên, `sill` là cạnh dưới để riêng, vì app không biết ô nào là cửa sổ. Trả null khi chưa khai; { state: "off" } khi không trát;
   * { state: "no", why }; hoặc { state: "ok", nIn, nOut, hIn, over, h, len, holes, inn, out } theo mm, mm².
   */
  function plaster(tag) {
    if (tag.kind !== "brick" || !tag.tf) return null;
    if (tag.tf === "0") return { state: "off" };
    const no = (why) => ({ state: "no", why });
    const q = quantity(tag);
    if (q.state !== "ok") return no(q.why || "tnone");
    const [nIn, nOut] = FACES[tag.tf];
    const tp = nIn && tag.tp ? Number(tag.tp) : q.h;
    const hIn = Math.min(tp, q.h);
    const doors = Wall.doorsOf(tag);
    if (nIn && (doors.some((d) => d.h > hIn) || q.len * hIn <= q.holes)) return no("tdoor");
    const edge = (f) => doors.reduce((s, d) => s + f(d) * d.n, 0);
    return { state: "ok", nIn, nOut, hIn, over: tp > q.h ? tp : 0, h: q.h, len: q.len, holes: q.holes, inn: nIn * (q.len * hIn - q.holes), out: nOut * (q.len * q.h - q.holes), jamb: edge((d) => 2 * d.h + d.w), sill: edge((d) => d.w) };
  }

  /**
   * Bê tông của một tag (của tường xây là khối xây). Trả { state, why, mm3, area, h, z0, z1, n, cut, zones }:
   *   state  "ok" | "no" (đáng lẽ phải có số mà chưa tính được, xem `why`) | "off" (người dùng nói không tính)
   *   area   tổng diện tích của cả tag, mm² (null khi nhập thẳng thể tích)
   *   h      chiều cao đem nhân, ĐÃ trừ sàn hoặc dầm; cut là tổng phần đã trừ (0 nếu không trừ), zones là các đoạn đã trừ
   * tag.levels và tag.rule do takeoff-store.js gắn, trừ khi quy tắc của file là "đến mặt sàn". Chỉ trừ cho cấu kiện nhập bằng
   * HAI cao độ; ai gõ thẳng chiều cao (chiều dày đài, chiều dài cọc) thì tính đúng số đã gõ.
   * tag.k là tỷ lệ (mm/point) do setScale() gắn, tag.kwhy là lý do không có. Trang có vùng tỷ lệ riêng thì từng điểm mang p.k của nó, và p.k
   * thắng tag.k; một điểm không rõ tỷ lệ thì cả tag không có tag.k.
   */
  function quantity(tag) {
    const n = tag.pts.length;
    const no = (why) => ({ state: "no", why, n });
    const calc = tag.calc || "";
    if (calc === "none") return { state: "off", n };
    if (!n || !calc || (tag.kind === "slab" && calc !== "shape")) return no(n ? "calc" : "empty");
    if (FIELDS.some((f) => tag[f] && PARSE[f](tag[f]) !== tag[f])) return no("bad");
    if (tag.kind === "beam") return beam(tag, no);
    if (tag.kind === "wall") return wall(tag, no);
    if (tag.kind === "brick") return brick(tag, no);
    if (calc === "len") return no("calc");
    if (calc === "unit") return tag.unit ? { state: "ok", n, area: null, h: null, z0: null, z1: null, mm3: BigInt(scaled(tag.unit, 6)) * 1000n * BigInt(n) } : no("unit");
    let area;
    let part = (h) => area * BigInt(h); // mm³ của phần cao h mm
    if (calc === "sec") {
      if (!tag.sec) return no("sec");
      area = BigInt(secArea(tag.sec)) * BigInt(n);
      // Tiết diện tròn: giữ π tới bước cuối. Làm tròn diện tích về mm² trước thì lệch 0,001 m³ so với bấm máy tính.
      const d = /^D(\d+)$/.exec(tag.sec);
      if (d) part = (h) => BigInt(Math.round((Math.PI * d[1] * d[1] * h * n) / 4));
    } else {
      if (tag.moved) return no("moved");
      if (tag.pts.some((p) => !(p.a > 0))) return no("area");
      if (!(tag.k > 0)) return no(tag.kwhy || "scale");
      area = tag.pts.reduce((s, p) => s + BigInt(pointArea(p, p.k || tag.k)), 0n);
      if (tag.cross || area <= 0n) return no(tag.cross || "cross");
    }
    const H = height(tag);
    if (H.why) return no(H.why);
    const B = cutsOf(tag, H);
    if (B.why) return no(B.why);
    if (alien(tag)) return no("levels");
    const cut = B.zones.reduce((s, [a, b]) => s + b - a, 0);
    const h = H.h - cut;
    return h > 0 ? { state: "ok", n, area, ...H, h, cut, zones: B.zones, part, mm3: part(h) } : no("inbeam");
  }

  const asked = (tags) => tags.some((t) => t.calc && t.calc !== "none");
  /** Hỏi riêng cho bê tông và khối xây: vẽ một tường xây không có nghĩa là các cột đang chỉ đếm cũng phải có m³. */
  function needs(tags) {
    const isBrick = (t) => t.kind === "brick";
    const [brick, rest] = [asked(tags.filter(isBrick)), asked(tags.filter((t) => !isBrick(t)))];
    return (t) => (isBrick(t) ? brick : rest);
  }

  /** mm³ → phần nghìn m³, 5 lên. Đây là lần làm tròn duy nhất của khối lượng. */
  const litres = (mm3) => Number((mm3 + 500000n) / 1000000n);

  /**
   * Chia theo tầng. levels = [{ name, z }] (z là mm, tăng dần): tầng i đi từ z của nó tới z của tầng kế. Cột chạy qua nhiều
   * tầng được cắt ở từng cao độ. Tag không có cao độ, hoặc file chưa khai cao độ tầng, thì vào tầng ghi ở ô Tầng.
   * Trả { rows: [{ floor, below, name, size, sec, n, l }], diff }: `n` là số cấu kiện CÒN MẶT ở tầng đó, `l` là phần nghìn
   * m³. Tường xây có `rc` = "sum" thì lanh tô, bổ trụ, giằng của nó vào tầng mà chân tường đứng. Vách có cửa mà chạy qua nhiều tầng thì không biết cửa nào ở tầng nào: để nguyên một dòng "tầng đầu – tầng cuối". `diff` là phần chênh với `total` do làm tròn (phải in ra, không giấu).
   */
  function byFloor(tags, levels, total, keyOf) {
    const rows = new Map();
    const secOf = (t) => (t.kind === "wall" ? t.th : t.calc === "sec" || t.calc === "len" ? t.sec : "");
    const same = (s) => tidy(s).toUpperCase(); // "tang 1" gõ ở ô Tầng và "Tang 1" ở cao độ là một tầng
    const put = (rank, floor, below, t, n, mm3) => {
      const k = [rank, same(floor), below, keyOf(t), t.kind || "", t.size || "", secOf(t)].join("\u0001");
      if (!rows.has(k)) rows.set(k, { rank, floor, below, name: t.name, size: t.size || "", sec: secOf(t), n: 0, mm3: 0n });
      const r = rows.get(k);
      r.n += n;
      r.mm3 += mm3;
    };
    for (const t of tags) {
      const q = quantity(t);
      const brick = t.kind === "brick"; // khối xây không phải bê tông, chỉ lanh tô, bổ trụ, giằng trong nó
      if (q.state !== "ok" || (brick && t.rc !== "sum")) continue;
      const each = brick ? Wall.concOf(t).map((c) => [{ kind: "rc", name: c.name, size: `${c.w}x${c.h}x${t.th}` }, c.n, BigInt(c.w * c.h * c.n) * BigInt(t.th)]) : [[t, q.n, q.mm3]];
      if (q.z0 == null || !levels.length) {
        const at = levels.findIndex((l) => same(l.name) === same(t.floor || ""));
        for (const e of each) put(at >= 0 ? at : t.floor ? levels.length : levels.length + 1, at >= 0 ? levels[at].name : t.floor || "", false, ...e);
        continue;
      }
      if (brick) {
        const at = levels.filter((l) => l.z <= q.z0).length - 1;
        for (const e of each) put(at, levels[Math.max(0, at)].name, at < 0, ...e);
        continue;
      }
      const cuts = [{ from: -Infinity, to: levels[0].z, rank: -1, name: levels[0].name, below: true }];
      levels.forEach((l, i) => cuts.push({ from: l.z, to: i + 1 < levels.length ? levels[i + 1].z : Infinity, rank: i, name: l.name, below: false }));
      const hit = [];
      for (const c of cuts) {
        const within = (a, b) => Math.max(0, Math.min(b, c.to) - Math.max(a, c.from));
        const h = within(q.z0, q.z1) - q.zones.reduce((s, [a, b]) => s + within(a, b), 0);
        if (h > 0) hit.push({ c, h });
      }
      const [first, last] = [hit[0].c, hit[hit.length - 1].c];
      if (!q.holes) for (const { c, h } of hit) put(c.rank, c.name, c.below, t, q.n, q.part(h));
      else put(first.rank, first === last ? first.name : `${first.name} – ${last.name}`, first.below, t, q.n, q.mm3);
    }
    const out = [...rows.values()]
      .sort((a, b) => a.rank - b.rank || a.floor.localeCompare(b.floor, "vi", { numeric: true }) || a.name.localeCompare(b.name, "vi", { numeric: true }))
      .map(({ mm3, rank, ...r }) => ({ ...r, l: litres(mm3) }));
    return { rows: out, diff: total - out.reduce((s, r) => s + r.l, 0) };
  }

  /**
   * "Tầng 2 = 3.600; sàn 120; dầm 450" mỗi dòng một tầng, phần sàn và dầm có thể chưa có. Trả { levels: [{ name, z, s?, d? }] }
   * đã xếp từ thấp lên cao, hoặc { bad: dòng sai, why }. Trùng tên hay trùng cao độ là sai: không biết phần bê tông đó thuộc tầng nào.
   */
  function parseLevels(text) {
    const levels = [];
    for (const raw of String(text || "").split(/\r?\n/)) {
      const line = tidy(raw);
      if (!line) continue;
      const got = {};
      let rest = line;
      for (let m; (m = /[\d.m] ?[;,]? ?(?:(dầm|dam|beam)|sàn|san|slab) ?(\d{1,5})(?: ?mm)?$/i.exec(rest)) && /[=:;]/.test(rest.slice(0, m.index + 1)); rest = rest.slice(0, m.index + 1)) {
        const f = m[1] ? "d" : "s";
        if (f in got || !okDepth(f, Number(m[2]))) return { bad: line, why: m[1] ? "beam" : "slab" };
        got[f] = Number(m[2]);
      }
      const m = /^(.+?) ?[=:;] ?([^=:;]+)$/.exec(rest);
      const z = m && parseLevel(m[2]);
      const name = m && m[1].slice(0, 60);
      if (!z || levels.some((l) => l.name.toUpperCase() === name.toUpperCase() || l.z === levelMm(z))) return { bad: line };
      levels.push({ name, z: levelMm(z), ...("s" in got && { s: got.s }), ...("d" in got && { d: got.d }) });
    }
    levels.sort((a, b) => a.z - b.z);
    const deep = levels.find((l, i) => !fits(levels, i));
    return deep ? { bad: levelLine(deep, "dầm", ".", "sàn"), why: "beam" } : { levels };
  }

  /** Chiều cao dầm (d) hoặc chiều dày sàn (s) theo mm: 0 nghĩa là không có. Dầm dưới 100, sàn dưới 50 gần như chắc là gõ cm. */
  const okDepth = (f, v) => v === 0 || (Number.isInteger(v) && v >= (f === "d" ? 100 : 50) && v <= (f === "d" ? 5000 : 3000));
  /** Dầm và sàn phải thấp hơn chiều cao tầng bên dưới, nhờ vậy các đoạn phải trừ không bao giờ chồng nhau. */
  const fits = (levels, i) => ["d", "s"].every((f) => levels[i][f] == null || (okDepth(f, levels[i][f]) && (i === 0 || levels[i][f] < levels[i].z - levels[i - 1].z)));

  /** Một tầng → dòng người dùng gõ; `beam`, `slab` là chữ "dầm", "sàn" theo ngôn ngữ đang dùng. */
  const levelLine = (l, beam, sep, slab) => `${l.name} = ${levelText(l.z).replace(".", sep)}${l.s == null ? "" : `; ${slab} ${l.s}`}${l.d == null ? "" : `; ${beam} ${l.d}`}`;

  const levelText = (z) => unscale(z, 3, 3);

  // ---- tỷ lệ trang ---------------------------------------------------------------------------

  const dist = (s) => Math.hypot(s[2] - s[0], s[3] - s[1]);

  /**
   * Tỷ lệ từ đoạn chuẩn `a` dài `la` mm, kiểm bằng đoạn `b` dài `lb` mm (đoạn = [x0, y0, x1, y1] theo point).
   * Trả { k, dev, ratio } hoặc { why }: k là mm thật trên một point, dev là độ lệch của đoạn kiểm (0.01 = 1%), ratio là
   * mẫu số tỷ lệ để người dùng đối chiếu. Đoạn quá ngắn thì sai số bấm chuột lớn hơn chính nó.
   */
  function scaleOf(a, la, b, lb) {
    if (![...a, ...b, la, lb].every((v) => typeof v === "number" && isFinite(v)) || !(la > 0) || !(lb > 0)) return { why: "bad" };
    if (dist(a) < 10 || dist(b) < 10) return { why: "short" };
    const near = (p, q, r, s) => Math.hypot(p - r, q - s) < 1;
    if ((near(a[0], a[1], b[0], b[1]) && near(a[2], a[3], b[2], b[3])) || (near(a[0], a[1], b[2], b[3]) && near(a[2], a[3], b[0], b[1]))) return { why: "same" };
    const k = la / dist(a);
    return { k, dev: (dist(b) * k) / lb - 1, ratio: k / PT_MM };
  }

  // ---- vùng tỷ lệ (BI-159) ------------------------------------------------------------

  const SLACK = 0.05; // tọa độ trong file làm tròn 0,01 pt: hình bắt đúng vào mép vùng không được thành "vắt qua ranh"
  const within = (b, q) => q[0] >= b[0] - SLACK && q[1] >= b[1] - SLACK && q[2] <= b[2] + SLACK && q[3] <= b[3] + SLACK;

  /** Đoạn a–b có đi qua khung không (cắt dần theo bốn cạnh). */
  function through(a, b, box) {
    let [t0, t1] = [0, 1];
    for (const i of [0, 1]) {
      const d = b[i] - a[i];
      if (!d && (a[i] <= box[i] || a[i] >= box[i + 2])) return false;
      if (!d) continue;
      const [u, v] = [(box[i] - a[i]) / d, (box[i + 2] - a[i]) / d];
      t0 = Math.max(t0, Math.min(u, v));
      t1 = Math.min(t1, Math.max(u, v));
    }
    return t0 < t1;
  }

  /** Hình `p` (điểm của một tag, hoặc { bbox }) có phần nào nằm trong khung không. Sàn bao quanh khung mà không khoét lỗ là có. */
  function touches(box, p) {
    const b = [box[0] + SLACK, box[1] + SLACK, box[2] - SLACK, box[3] - SLACK];
    const line = (r, shut) => r.some((q, i) => (i || shut) && through(r[(i || r.length) - 1], q, b));
    if (p.seg) return line([p.seg.slice(0, 2), p.seg.slice(2)]);
    if (p.path) return line(p.path, p.closed);
    if (!p.ring) return p.bbox[0] < b[2] && p.bbox[2] > b[0] && p.bbox[1] < b[3] && p.bbox[3] > b[1];
    const rings = [p.ring, ...(p.holes || [])];
    if (rings.some((r) => line(r, true))) return true;
    const [x, y] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    return rings.flatMap((r) => r.map((q, i) => [r[(i || r.length) - 1], q])).filter(([u, v]) => u[1] > y !== v[1] > y && x < u[0] + ((y - u[1]) * (v[0] - u[0])) / (v[1] - u[1])).length % 2 === 1;
  }

  /**
   * Tỷ lệ dùng cho một hình, từ các tỷ lệ của trang nó: { k, z } hoặc { why, z }, z là số của vùng (0 = tỷ lệ chung của trang, -1 = không
   * rõ vùng nào). Vùng thắng tỷ lệ chung; vùng hỏng thì hình trong đó KHÔNG rơi về tỷ lệ chung. Vắt qua ranh thì không đoán.
   * Có `tag` thì xét cả bề dày: đường bấm nằm sát ngoài ranh mà thân vách nằm trong vùng là đo nhầm tỷ lệ. Dầm không biết thân nằm bên
   * nào của đường bấm, nên chỉ đánh dấu `edge` để nhắc.
   */
  function scaleFor(scales, p, tag) {
    const got = pick(scales, p);
    if (!(got.k > 0) || !tag) return got;
    const same = (ring, holes) => pick(scales, { ring, holes, bbox: Area.bbox(ring) }).z === got.z;
    if (p.path) {
      const g = Wall.body(p, tag.th / got.k);
      return !g || same(g.ring, g.holes) ? got : { why: "zone", z: -1 };
    }
    const size = p.seg && Line.size(tag.sec);
    const n = size && Line.len(p.seg);
    if (!n) return got;
    const [x0, y0, x1, y1] = p.seg;
    const [ox, oy] = [(-(y1 - y0) / n) * (size.b / got.k), ((x1 - x0) / n) * (size.b / got.k)];
    return same([[x0 - ox, y0 - oy], [x1 - ox, y1 - oy], [x1 + ox, y1 + oy], [x0 + ox, y0 + oy]], []) ? got : { ...got, edge: true };
  }

  function pick(scales, p) {
    const hit = scales.filter((s) => s.box && !s.lost && (within(s.box, p.bbox) || touches(s.box, p)));
    if (hit.length > 1 || (hit.length && !within(hit[0].box, p.bbox))) return { why: "zone", z: -1 };
    if (!hit.length && scales.some((s) => s.lost)) return { why: "badzone", z: -1 }; // có một vùng mà không đọc được nó nằm ở đâu
    const mine = hit.length ? hit : scales.filter((s) => !s.box);
    if (mine.length !== 1) return { why: mine.length ? "scales" : scales.length ? "outzone" : "scale", z: 0 };
    return { ...(mine[0].ok ? { k: mine[0].k } : { why: hit.length ? "badzone" : "skew" }), z: mine[0].n || 0 };
  }

  /**
   * Gắn tỷ lệ vào tag. `scales` là các tỷ lệ của trang nó. Trang không có vùng nào thì chỉ gắn ở tag, như trước khi có vùng.
   * `p.was` là số vùng đã ghi trong file cùng hình đó: vùng ấy biến mất (phần mềm khác xoá) thì hình thành chưa tính, không về tỷ lệ chung.
   */
  function setScale(tag, scales) {
    for (const p of tag.pts) for (const x of ["k", "z", "edge"]) delete p[x];
    const one = (p) => { const g = scaleFor(scales, p, tag); return p.was && !g.z ? { why: "lost", z: p.was } : g; };
    let got = scales.some((s) => s.box) || tag.pts.some((p) => p.was) ? tag.pts.map(one) : [];
    got.forEach((g, i) => Object.assign(tag.pts[i], { k: g.k, z: g.z }, g.edge ? { edge: true } : null));
    if (!got.length) got = [scaleFor(scales.filter((s) => !s.box), { bbox: [0, 0, 0, 0] })];
    const bad = got.find((g) => g.why);
    tag.k = bad ? undefined : got[0].k;
    tag.kwhy = bad && bad.why;
    return tag;
  }

  /** Bản vẽ tham chiếu ngoài đặt tên của nó trước tên lớp: "XREF A|B1$0$KT-Tuong". Phần cuối mới là tên người vẽ biết. */
  const layerName = (s) => s.split(/[|$]/).filter(Boolean).pop() || s;

  /**
   * { ends, layers: { tên lớp CAD: [thứ tự điểm] }, segs, seg_layers: { tên lớp: [thứ tự đoạn] } } của sidecar → [{ name, ends, lines }], gộp
   * theo tên ngắn (AutoCAD không phân biệt hoa thường). Hai đầu cùng thuộc một lớp chưa chắc đoạn nối chúng thuộc lớp ấy, nên đoạn có
   * danh sách riêng. Sidecar cũ không gửi đoạn thì `lines` rỗng: chỉ bắt đầu nét.
   */
  function byLayer({ ends, layers, segs, seg_layers }) {
    const by = new Map();
    for (const [full, at] of Object.entries(layers || {})) {
      const name = layerName(full);
      const k = name.toUpperCase();
      if (!by.has(k)) by.set(k, { name, at: new Set(), on: new Set() });
      for (const i of at) by.get(k).at.add(i);
      for (const i of (seg_layers || {})[full] || []) by.get(k).on.add(i);
    }
    return [...by.values()]
      .map(({ name, at, on }) => ({ name, ends: [...at].flatMap((i) => [ends[2 * i], ends[2 * i + 1]]), lines: [...on].flatMap((i) => segs.slice(4 * i, 4 * i + 4)) }))
      .sort((a, b) => a.name.localeCompare(b.name, "vi", { numeric: true }));
  }

  const SAME_PT = 0.5; // pt: hai điểm gần hơn mức này là một
  const MIN_SIN = 0.17; // hai nét lệch hướng dưới 10° thì giao điểm trượt dọc theo nét, không ai đo từ đó
  const near = (ends, x, y, r) => {
    const out = [];
    for (let i = 0; i + 1 < ends.length; i += 2) if (Math.hypot(ends[i] - x, ends[i + 1] - y) <= r) out.push([ends[i], ends[i + 1]]);
    return out;
  };

  /** Giao điểm của các đoạn đi qua trong bán kính r quanh (x, y): [x, y, …]. */
  function crossings(segs, x, y, r) {
    const hits = [];
    for (let i = 0; i + 3 < segs.length; i += 4) {
      const [x0, y0, x1, y1] = [segs[i], segs[i + 1], segs[i + 2], segs[i + 3]];
      if ((x0 < x - r && x1 < x - r) || (x0 > x + r && x1 > x + r) || (y0 < y - r && y1 < y - r) || (y0 > y + r && y1 > y + r)) continue;
      const [dx, dy] = [x1 - x0, y1 - y0];
      const n = Math.hypot(dx, dy);
      if (n && Math.abs((x - x0) * dy - (y - y0) * dx) <= r * n) hits.push({ x0, y0, dx, dy, n });
    }
    const out = [];
    for (let i = 0; i < hits.length; i++) {
      const p = hits[i];
      for (let j = i + 1; j < hits.length; j++) {
        const q = hits[j];
        const c = p.dx * q.dy - p.dy * q.dx;
        if (Math.abs(c) < MIN_SIN * p.n * q.n) continue;
        const [wx, wy] = [q.x0 - p.x0, q.y0 - p.y0];
        const s = (wx * q.dy - wy * q.dx) / c;
        const t = (wx * p.dy - wy * p.dx) / c;
        if (s < 0 || s > 1 || t < 0 || t > 1) continue;
        const at = [p.x0 + s * p.dx, p.y0 + s * p.dy];
        if (Math.hypot(at[0] - x, at[1] - y) <= r) out.push(...at);
      }
    }
    return out;
  }

  /**
   * Điểm bắt gần (x, y) nhất trong bán kính r, hoặc null. ends = [x0, y0, x1, y1, …].
   * `gap`: còn một điểm KHÁC chỉ xa hơn chừng đó thì trả "many", không chọn hộ. Đo trên hồ sơ thật: góc đài có hai đầu nét
   * cách nhau 3 pixel ở mức phóng 100%, lệch tay 1 pixel là bắt nhầm và đoạn 2400 mm sai 3,6%.
   *
   * `segs` = [x0, y0, x1, y1, …] từng đoạn: có thì bắt cả giao điểm, ngang hàng với đầu nét (điểm nào gần hơn thì thắng). Để đầu nét
   * luôn thắng thì cú bấm đúng vào giao điểm vẫn bị kéo sang đầu nét bên cạnh quá nửa số lần (BI-161). Giao điểm trùng đầu nét thì bỏ, trả đúng
   * tọa độ của đầu nét như khi chưa có giao điểm.
   */
  function snap(ends, x, y, r, gap, segs) {
    if (segs && segs.length) {
      const hit = snap(ends, x, y, r);
      const reach = (hit ? Math.hypot(hit[0] - x, hit[1] - y) : r) + (gap || 0); // xa hơn thì không thắng, cũng không gây mơ hồ; quá r một chút vẫn gây được
      const more = crossings(segs, x, y, reach);
      const own = more.length ? near(ends, x, y, reach + SAME_PT) : [];
      const free = [];
      for (let i = 0; i < more.length; i += 2) if (!own.some((p) => Math.hypot(p[0] - more[i], p[1] - more[i + 1]) <= SAME_PT)) free.push(more[i], more[i + 1]);
      return snap(free.length ? [...ends, ...free] : ends, x, y, r, gap);
    }
    let best = null;
    let d = r;
    for (let i = 0; i + 1 < ends.length; i += 2) {
      const e = Math.hypot(ends[i] - x, ends[i + 1] - y);
      if (e <= d) {
        d = e;
        best = [ends[i], ends[i + 1]];
      }
    }
    if (best && gap) {
      for (let i = 0; i + 1 < ends.length; i += 2) {
        const other = Math.hypot(ends[i] - best[0], ends[i + 1] - best[1]) > SAME_PT;
        if (other && Math.hypot(ends[i] - x, ends[i + 1] - y) < d + gap) return "many";
      }
    }
    return best;
  }

  // ---- chữ -------------------------------------------------------------------------------------

  /** Phần nghìn m³ → "9,962". Luôn đủ 3 số lẻ. `sep` là dấu thập phân của ngôn ngữ đang dùng. */
  const m3Text = (l, sep) => unscale(l, 3, 3).replace(".", sep || ".");
  const m2Text = (mm2, sep) => unscale(Number(mm2), 6, 3).replace(".", sep || ".");
  const mText = (mm, sep) => unscale(mm, 3, 0).replace(".", sep || ".");

  const api = {
    FIELDS, CALCS, PARSE, FACES, plaster, WARN_DEV, MAX_DEV, parseLen, parseSlab, parseLevel, parseSec, parseUnit, parseThick, height, secFromLabel, secArea, shapeArea, pointArea,
    quantity, basis, sealed, alien, waits, asked, needs, litres, byFloor, parseLevels, okDepth, fits, levelLine, levelText, lengths, scaleOf, within, touches, scaleFor, setScale, byLayer, snap, m3Text, m2Text, mText,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.TakeoffVolume = api;
})();
