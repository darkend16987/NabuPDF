"""Xuất kết quả so sánh bản vẽ ra Excel (BI-160): src/compare/export_xlsx.py và /compare-drawings/export-xlsx.

Những cách sai mà file vẫn mở được bình thường:
  * ảnh cắt lệch chỗ (trang xoay, hai khổ giấy khác nhau): người đọc nhìn một vùng chẳng có gì khác;
  * ảnh A và B tráo nhau, hoặc ảnh rơi sang dòng khác;
  * kể "xoá chữ" cho dòng chữ còn nguyên, chỉ vì có nét vẽ mới chạm vào nó.

Chạy: .venv\\Scripts\\python test_compare_export_xlsx.py
"""

import asyncio
import base64
import io

import fitz
from fastapi import HTTPException
from openpyxl import load_workbook
from PIL import Image

import api
from src.compare import export_xlsx as X
from src.compare.drawing import compare_drawings

W, H = 1190, 842
PASS = FAIL = 0


def check(name, actual, expected=True):
    global PASS, FAIL
    if actual == expected:
        PASS += 1
    else:
        FAIL += 1
        print(f"FAIL {name}\n  expected {expected!r}\n  actual   {actual!r}")


def sheet(draw, rot=0, size=(W, H), doc=None):
    """Một tờ có khung tên. ``draw(line, text, fill)`` nhận toạ độ HIỂN THỊ của khổ W × H, dù trang xoay hay khổ khác."""
    doc = doc or fitz.open()
    w, h = size
    page = doc.new_page(width=h if rot in (90, 270) else w, height=w if rot in (90, 270) else h)
    page.set_rotation(rot)
    k = w / W
    m = page.derotation_matrix

    def pt(x, y):
        return fitz.Point(x * k, y * k) * m

    def line(x0, y0, x1, y1, width=2):
        page.draw_line(pt(x0, y0), pt(x1, y1), width=width * k)

    def text(x, y, s, size=14):
        page.insert_text(pt(x, y), s, fontsize=size * k, rotate=rot)

    def fill(x0, y0, x1, y1, color):
        r = fitz.Rect(pt(x0, y0), pt(x1, y1))
        r.normalize()
        page.draw_rect(r, color=None, fill=color)

    for a in ((20, 20, W - 20, 20), (W - 20, 20, W - 20, H - 20), (W - 20, H - 20, 20, H - 20), (20, H - 20, 20, 20)):
        line(*a)
    text(W - 200, H - 40, "KC-101")
    draw(line, text, fill)
    return doc


def rows_of(rep):
    def box(m, ref):
        return m[str(ref[0])][ref[1]][:4] if ref else None

    return [{"type": c["type"], "a_page": c["a_page"], "b_page": c["b_page"],
             "a_box": box(rep["a_boxes"], c["a_box"]), "b_box": box(rep["b_boxes"], c["b_box"])} for c in rep["changes"]]


def export(a, b, name_a="A.pdf", name_b="B.pdf"):
    pa, pb = a.tobytes(), b.tobytes()
    rows = rows_of(compare_drawings(pa, pb))
    ws = load_workbook(io.BytesIO(X.to_xlsx(pa, pb, rows, name_a, name_b))).active
    pics = {}
    for im in ws._images:
        f = im.anchor._from
        pics[(f.row + 1, "AB"[f.col - 4])] = (Image.open(io.BytesIO(im._data())).convert("RGB"), im.anchor)
    return ws, pics, rows


def notes(ws):
    return [ws.cell(row=r, column=7).value for r in range(2, ws.max_row + 1)]


def share(img, color, tol=40):
    """Tỷ lệ điểm ảnh gần màu ``color``."""
    px = list(img.getdata())
    return sum(all(abs(p[i] - color[i]) <= tol for i in range(3)) for p in px) / len(px)


RED, BLUE = (1, 0, 0), (0, 0, 1)


def test_pictures_show_the_change():
    """Ô màu đặt đúng chỗ khác nhau: đỏ ở A, xanh ở B. Nguồn đối chiếu là MÀU trong ảnh, độc lập với toạ độ."""
    for name, rot, size_b in (("0°", 0, (W, H)), ("90°", 90, (W, H)), ("180°", 180, (W, H)), ("270°", 270, (W, H)),
                              ("B in nhỏ một nửa", 0, (W / 2, H / 2))):
        a = sheet(lambda line, text, fill: fill(900, 150, 940, 180, RED), rot)
        b = sheet(lambda line, text, fill: (fill(900, 150, 940, 180, BLUE), fill(100, 600, 140, 630, BLUE)), rot, size_b)
        # Đỏ và xanh khác màu nhưng cùng là mực nên bản so sánh không thấy; tự khai vùng để chỉ thử phần cắt ảnh.
        k = size_b[0] / W
        rows = [{"type": "replace", "a_page": 0, "b_page": 0, "a_box": [900, 150, 940, 180],
                 "b_box": [900 * k, 150 * k, 940 * k, 180 * k]}]
        ws = load_workbook(io.BytesIO(X.to_xlsx(a.tobytes(), b.tobytes(), rows))).active
        pa, pb = (Image.open(io.BytesIO(im._data())).convert("RGB") for im in ws._images)
        mid = (pa.width // 2, pa.height // 2)
        check(f"{name}: tâm ảnh A đỏ", share(pa.crop((mid[0] - 9, mid[1] - 9, mid[0] + 9, mid[1] + 9)), (255, 0, 0)), 1.0)
        check(f"{name}: tâm ảnh B xanh", share(pb.crop((mid[0] - 9, mid[1] - 9, mid[0] + 9, mid[1] + 9)), (0, 0, 255)), 1.0)
        check(f"{name}: hai ảnh cùng độ phóng", abs(share(pa, (255, 0, 0)) - share(pb, (0, 0, 255))) < 0.01)


def bbox(img, color, tol=40):
    """Hộp bao các điểm ảnh màu ``color``."""
    w = img.width
    hit = [(i % w, i // w) for i, p in enumerate(img.getdata()) if all(abs(p[c] - color[c]) <= tol for c in range(3))]
    return (min(x for x, _ in hit), min(y for _, y in hit), max(x for x, _ in hit), max(y for _, y in hit))


def test_frame_sits_on_the_change_at_the_page_edge():
    """Vùng ở góc giấy (khung nhìn phải đẩy vào trong) và vùng cao gần hết trang đứng (khung nhìn rộng hơn trang)."""
    for name, box, grey in (("góc trên trái", (5, 5, 45, 25), False), ("góc dưới phải", (550, 815, 590, 837), False),
                            ("cao gần hết trang", (100, 60, 200, 780), True)):
        doc = fitz.open()
        doc.new_page(width=595, height=842).draw_rect(fitz.Rect(box), color=None, fill=RED)
        side = X._Side(doc.tobytes())
        side.load(0)
        img = Image.open(io.BytesIO(X.crop_png(side, box, (46, 125, 50)))).convert("RGB")
        red, frame = bbox(img, (255, 0, 0)), bbox(img, (46, 125, 50), 10)
        check(f"{name}: khung ôm sát vùng màu", all(abs(r - f) <= 6 for r, f in zip(red, frame)))
        check(f"{name}: phần xám ngoài giấy", share(img, (235, 235, 235), 3) > 0.01, grey)


def test_table():
    a = sheet(lambda line, text, fill: (line(100, 250, 300, 250), text(600, 400, "D1 (220x400)")))
    b = sheet(lambda line, text, fill: (text(600, 400, "D1 (220x500)"), line(900, 700, 1000, 760)))
    a_only = sheet(lambda line, text, fill: [line(60, y, 1100, y) for y in range(60, 700, 25)], doc=a)
    ws, pics, rows = export(a_only, b, name_a="=1+1.pdf")
    check("tiêu đề", [c.value for c in ws[1]],
          ["STT", "Trang A", "Trang B", "Loại", "Ảnh bản A\n=1+1.pdf", "Ảnh bản B\nB.pdf", "Diễn giải"])
    got = {tuple(c.value for c in r[:4]) for r in ws.iter_rows(min_row=2)}
    check("đủ dòng, đúng loại và trang", {g[1:] for g in got}, {(1, 1, "Xoá"), (1, 1, "Sửa"), (1, 1, "Thêm"), (2, "—", "Xoá")})
    check("STT liền nhau", sorted(g[0] for g in got), list(range(1, len(rows) + 1)))
    by = {(ws.cell(row=r, column=4).value, ws.cell(row=r, column=3).value): r for r in range(2, ws.max_row + 1)}
    check("diễn giải sửa chữ", ws.cell(row=by["Sửa", 1], column=7).value,
          "Sửa nét vẽ; chữ “D1 (220x400)” → “D1 (220x500)”. Vị trí: giữa trang.")
    check("diễn giải xoá nét", ws.cell(row=by["Xoá", 1], column=7).value, "Xoá nét vẽ. Vị trí: phía trên bên trái.")
    check("diễn giải thêm nét", ws.cell(row=by["Thêm", 1], column=7).value, "Thêm nét vẽ. Vị trí: phía dưới bên phải.")
    gone = by["Xoá", "—"]
    check("trang bị bỏ", (ws.cell(row=gone, column=7).value, ws.cell(row=gone, column=6).value),
          ("Trang 2 của bản A không còn trong bản B.", "Không có trang này"))
    check("mỗi dòng đủ ảnh, riêng trang bị bỏ chỉ có ảnh A", set(pics),
          {(r, s) for r in range(2, ws.max_row + 1) for s in "AB"} - {(gone, "B")})
    dark = lambda r, s: share(pics[r, s][0], (0, 0, 0), 90)  # noqa: E731
    check("nét bị xoá: có ở ảnh A, không có ở ảnh B", (dark(by["Xoá", 1], "A") > 0.001, dark(by["Xoá", 1], "B")), (True, 0.0))
    check("nét thêm: có ở ảnh B, không có ở ảnh A", (dark(by["Thêm", 1], "B") > 0.001, dark(by["Thêm", 1], "A")), (True, 0.0))
    check("khung màu theo loại", [share(pics[by[k], "B"][0], c, 25) > 0.001 for k, c in
                                 ((("Xoá", 1), (211, 47, 47)), (("Thêm", 1), (46, 125, 50)), (("Sửa", 1), (230, 130, 0)))],
          [True] * 3)
    check("ảnh ẩn theo dòng khi lọc", {p[1].editAs for p in pics.values()}, {"twoCell"})


def test_text_is_only_blamed_when_it_changed():
    note = "GHI CHU: THEP SAN D10a200"
    base = lambda line, text, fill: text(400, 300, note)  # noqa: E731
    ws, _, _ = export(sheet(base), sheet(lambda l, t, f: (base(l, t, f), l(420, 280, 500, 320))))
    check("nét vẽ đè lên chữ còn nguyên: không kể chữ", all("chữ" not in n for n in notes(ws)) and len(notes(ws)) > 0)

    ws, _, _ = export(sheet(base), sheet(lambda l, t, f: t(400, 312, note)))
    check("chữ dời 12 pt", any(f"chữ “{note}” dời chỗ" in n for n in notes(ws)))
    check("…không kể thành xoá rồi thêm", not any("xoá chữ" in n or "thêm chữ" in n for n in notes(ws)))

    # Khổ giấy khác nhau: cùng nội dung, bản B in nhỏ một nửa.
    both = lambda line, text, fill: (text(400, 300, note), text(700, 500, "C1 (400x400)"))  # noqa: E731
    ws, _, _ = export(sheet(both), sheet(lambda l, t, f: (t(400, 300, note), t(700, 500, "C1 (600x400)")), size=(W / 2, H / 2)))
    joined = " ".join(notes(ws))
    check("khổ khác nhau: vẫn thấy chữ đổi, không kể dòng giữ nguyên",
          ("“C1 (400x400)” → “C1 (600x400)”" in joined, note in joined), (True, False))

    for rot in (90, 270):
        ws, _, _ = export(sheet(both, rot), sheet(lambda l, t, f: (t(400, 300, note), t(700, 500, "C1 (600x400)")), rot))
        check(f"trang xoay {rot}°: vẫn đọc đúng chữ trong vùng", "“C1 (400x400)” → “C1 (600x400)”" in " ".join(notes(ws)))


def ln(t, x=100, y=100, w=60, bad=False):
    return {"t": t, "box": (x, y, x + w, y + 10), "size": 10.0, "bad": bad}


def test_text_changes_rules():
    box = (0, 0, 500, 500)
    same = lambda p: p  # noqa: E731
    f = lambda a, b: X.text_changes(a, b, box, box, same)  # noqa: E731
    check("chữ lỗi font không bị đem ra kể", f([ln("ÐÎÏ", bad=True)], []), ["có chữ lỗi font không đọc được"])
    check("thêm / xoá", f([ln("cũ", y=10)], [ln("mới", y=400)]), ["xoá chữ “cũ”", "thêm chữ “mới”"])
    many = f([], [ln(f"m{i}", y=20 * i) for i in range(9)])
    check("nhiều quá thì nói còn bao nhiêu", (len(many), many[-1]), (7, "và 3 dòng chữ khác"))
    long_a = " ".join(f"t{i}" for i in range(60))
    got = f([ln(long_a)], [ln(long_a.replace("t50", "KHÁC"))])[0]
    check("dòng dài: chỗ khác nhau còn nguyên", got, "chữ “… t47 t48 t49 t50 t51 t52 t53 …” → “… t47 t48 t49 KHÁC t51 t52 t53 …”")


def test_greek_symbols_are_not_garbage():
    font = "C:/Windows/Fonts/arial.ttf"
    doc = fitz.open()
    p = doc.new_page()
    p.insert_font(fontname="ar", fontfile=font)
    p.insert_text((72, 100), "Φ10a200", fontname="ar")
    p.insert_text((72, 200), "жпф", fontname="ar")
    check("Φ đọc được, chữ rác thì không", [(l["t"], l["bad"]) for l in X._page_lines(doc[0])], [("Φ10a200", False), ("жпф", True)])


def call(**kw):
    try:
        return asyncio.run(api.compare_drawings_export_xlsx(api.CompareExcelRequest(**kw)))
    except HTTPException as e:
        return e.status_code, e.detail


def test_route():
    a, b = sheet(lambda l, t, f: l(100, 100, 300, 100)).tobytes(), sheet(lambda l, t, f: None).tobytes()
    body = {"pdf_a_b64": base64.b64encode(a).decode(), "pdf_b_b64": base64.b64encode(b).decode()}
    rows = rows_of(compare_drawings(a, b))
    r = call(**body, rows=rows)
    check("trả file xlsx nguyên khối", (r.status_code, r.body[:2], "spreadsheetml" in r.media_type), (200, b"PK", True))
    check("không có dòng nào: từ chối", call(**body, rows=[])[0], 400)
    r = call(**body, rows=rows * (X.MAX_ROWS + 1))
    check("quá nhiều vùng: từ chối và nói số", (r[0], str(X.MAX_ROWS) in r[1]), (400, True))
    check("thiếu vị trí: từ chối", call(**body, rows=[{"type": "insert", "a_page": 0, "b_page": 0}])[0], 400)
    r = call(**body, rows=[{**rows[0], "b_page": 9}])
    check("trang không tồn tại: lỗi đọc được", r, (500, "Trang 10 không có trong file"))


if __name__ == "__main__":
    for fn in [v for k, v in list(globals().items()) if k.startswith("test_")]:
        fn()
    print(f"\ncompare-export-xlsx: {PASS} pass, {FAIL} fail")
    raise SystemExit(1 if FAIL else 0)
