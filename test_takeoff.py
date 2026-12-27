"""Đếm cấu kiện, phần sidecar (BI-151): /takeoff-scan-bin và /takeoff-export.

Mọi cách sai ở đây đều im lặng — không có lỗi nào hiện ra, chỉ có một con số sai. Mỗi nhóm dưới đây khóa một
cách sai đã gặp khi thử trên hồ sơ thật:
  * trang xoay: get_cdrawings() trả tọa độ CHƯA xoay, ô sáng rơi sang chỗ khác;
  * hình người dùng vẽ thêm (chú thích) bị đếm như cột;
  * cột vẽ hai lần (viền + tô đặc) thành hai cột;
  * chữ cái bị trình in PDF cắt thành nhiều mảnh: lọc theo mảnh thì chữ khuyết nét, chữ dọc bị gom sai;
  * trang không đọc được mà trả về danh sách rỗng, trông y như "không có cấu kiện";
  * ô số trong Excel là chữ, SUM ra 0.

Không cần OCR thật: engine được thay bằng đồ giả. Chạy: .venv\\Scripts\\python test_takeoff.py
"""

import asyncio
import csv
import io
import os

import fitz
from fastapi import HTTPException
from openpyxl import load_workbook

import api
from src.takeoff import export, outline_labels, paths, shapes

PASS = FAIL = 0


def check(name, actual, expected):
    global PASS, FAIL
    if actual == expected:
        PASS += 1
    else:
        FAIL += 1
        print(f"FAIL {name}\n  expected {expected!r}\n  actual   {actual!r}")


class Req:
    def __init__(self, data, gone_after=10**9):
        self.data, self.left = data, gone_after

    async def body(self):
        return self.data

    async def is_disconnected(self):
        self.left -= 1
        return self.left < 0


def scan(pdf, page=1, what="labels", req=None):
    return asyncio.run(api.takeoff_scan_bin(req or Req(pdf), page=page, what=what))


def make(draw, *, rotate=0, w=400, h=300):
    d = fitz.open()
    p = d.new_page(width=w, height=h)
    draw(p)
    if rotate:
        p.set_rotation(rotate)
    out = d.tobytes()
    d.close()
    return out


def near(a, b, tol=1.0):
    return len(a) == len(b) and all(abs(x - y) <= tol for x, y in zip(a, b))


def raises(fn):
    try:
        fn()
    except HTTPException as e:
        return e.status_code
    return None


# ---- hình khép kín ---------------------------------------------------------------


def columns(p):
    for x in (50, 150, 250):
        p.draw_rect(fitz.Rect(x, 40, x + 8, 55))
    p.draw_rect(fitz.Rect(50, 200, 65, 208))  # cột xoay 90°


def col_count(res, w=8, h=15):
    return sum(1 for s in res["shapes"] if abs(s["w"] - w) < 0.2 and abs(s["h"] - h) < 0.2)


r = scan(make(columns), what="shapes")
check("S1 bốn cột, cạnh ngắn/dài đã sắp nên cột xoay vẫn cùng cỡ", col_count(r), 4)
check("S2 diện tích và chu vi", (r["shapes"][0]["area"], r["shapes"][0]["perim"]), (120.0, 46.0))

d = fitz.open(stream=make(columns))
expect = {rot: None for rot in (0, 90, 180, 270)}
for rot in expect:
    r = scan(make(columns, rotate=rot), what="shapes")
    box = fitz.Rect(50, 40, 58, 55)
    dd = fitz.open(stream=make(columns, rotate=rot))
    want = box * dd[0].rotation_matrix
    want.normalize()
    check(f"S3 trang xoay {rot}: khung nằm đúng chỗ trên trang đang hiển thị",
          near(r["shapes"][0]["bbox"], tuple(want)) and col_count(r) == 4, True)
    check(f"S3b khổ trang báo về theo trang đang hiển thị ({rot})",
          (r["width"], r["height"]), (300.0, 400.0) if rot in (90, 270) else (400.0, 300.0))


def doubled(p):
    p.draw_rect(fitz.Rect(50, 40, 58, 55), color=(0, 0, 0))
    p.draw_rect(fitz.Rect(50, 40, 58, 55), color=None, fill=(0, 0, 0))
    p.draw_rect(fitz.Rect(46, 36, 62, 59))  # lớp trát đồng tâm: hình KHÁC, phải còn


r = scan(make(doubled), what="shapes")
check("S4 viền + tô đặc chồng nhau là MỘT cột", col_count(r), 1)
check("S4b hình đồng tâm khác cỡ vẫn được giữ", len(r["shapes"]), 2)


def with_annot(p):
    p.draw_rect(fitz.Rect(50, 40, 58, 55))
    p.add_rect_annot(fitz.Rect(150, 40, 158, 55)).update()


check("S5 khung chú thích người dùng vẽ thêm không bị đếm", col_count(scan(make(with_annot), what="shapes")), 1)


def poly_and_open(p):
    p.draw_polyline([(20, 20), (40, 20), (40, 50), (20, 50), (20, 20)])  # khép kín bằng cách về điểm đầu
    p.draw_polyline([(100, 20), (120, 20), (120, 50), (100, 50)])        # hở một cạnh
    p.draw_circle((200, 60), 10)
    p.draw_quad(fitz.Quad((300, 20), (308, 28), (292, 28), (300, 36)))   # hình vuông xoay 45°


r = scan(make(poly_and_open), what="shapes")
check("S6 đường hở không phải là hình khép kín", len(r["shapes"]), 3)
q = [s for s in r["shapes"] if s["n"] == 4 and abs(s["area"] - 128) < 1]
check("S7 hình xoay 45°: đo cạnh thật, không phải khung bao", [(round(s["w"], 1), round(s["h"], 1)) for s in q], [(11.3, 11.3)])
c = [s for s in r["shapes"] if s["n"] > 20][0]
check("S8 hình tròn: diện tích lệch dưới 1%", abs(c["area"] - 314.16) / 314.16 < 0.01, True)

check("S8b …và đúng tới 0,03% (4 đoạn Bézier), không phải diện tích đa giác nội tiếp", abs(c["area"] - 314.159) / 314.159 < 0.0003, True)


def rounded(p):
    s = p.new_shape()  # hình 60×40 bo góc bán kính 10: 2400 − (4 − π)·100 = 2314,16
    s.draw_line((30, 20), (70, 20)); s.draw_curve((70, 20), (80, 20), (80, 30))
    s.draw_line((80, 30), (80, 50)); s.draw_curve((80, 50), (80, 60), (70, 60))
    s.draw_line((70, 60), (30, 60)); s.draw_curve((30, 60), (20, 60), (20, 50))
    s.draw_line((20, 50), (20, 30)); s.draw_curve((20, 30), (20, 20), (30, 20))
    s.finish(closePath=True); s.commit()


for rot in (0, 90, 180, 270):
    got = [x["area"] for x in scan(make(rounded, rotate=rot), what="shapes")["shapes"]]
    check(f"S8c hình bo góc, xoay {rot}", (len(got), abs(got[0] - 2314.16) / 2314.16 < 0.0005), (1, True))



def two_circles(p):
    s = p.new_shape()  # hai hình tròn trong CÙNG một nét vẽ: phần cong của hình trước không được cộng sang hình sau
    s.draw_circle((60, 60), 10); s.draw_circle((160, 60), 20)
    s.finish(); s.commit()


got = sorted(x["area"] for x in scan(make(two_circles), what="shapes")["shapes"])
check("S8d hai hình tròn trong một nét vẽ", [round(v / 314.159, 2) for v in got], [1.0, 4.0])

two = {"type": "s", "items": [("l", (0, 0), (10, 0)), ("l", (10, 0), (10, 10)), ("l", (10, 10), (0, 0)),
                              ("l", (50, 0), (60, 0)), ("l", (60, 0), (60, 10)), ("l", (60, 10), (50, 0))]}
check("S9 một path chứa hai hình rời thì tách làm hai", [c for _, c in paths.subpaths(two)], [True, True])



def dims(p):
    p.draw_line((50, 60), (250, 60))  # đường kích thước: một đoạn hai điểm, subpaths() bỏ qua loại này
    p.draw_line((50, 50), (51, 51))  # nét chữ
    p.draw_rect(fitz.Rect(300, 100, 308, 115))
    a = p.add_line_annot((10, 10), (90, 90))
    a.update()


def ends(rot=0):
    r = scan(make(dims, rotate=rot), what="ends")
    return sorted({(round(r["ends"][i]), round(r["ends"][i + 1])) for i in range(0, len(r["ends"]), 2)}), r["capped"]


check("S11 điểm bắt: đầu đường kích thước + góc hình, không nét chữ, không chú thích", ends(),
      ([(50, 60), (250, 60), (300, 100), (300, 115), (308, 100), (308, 115)], False))
h = fitz.open(stream=make(dims), filetype="pdf")[0].rect.height
check("S12 …đúng hệ tọa độ ở trang xoay 90", ends(90)[0], sorted((round(h - y), x) for x, y in ends()[0]))


def layered(p):
    wall, hatch = (p.parent.add_ocg(n) for n in ("X|KT-Tuong", "X|KT-Hatch"))
    p.draw_rect(fitz.Rect(100, 100, 200, 110), oc=wall)
    p.draw_line((100, 100), (110, 110), oc=hatch)  # gạch chéo: một đầu trùng góc tường, đầu kia nằm giữa mép
    p.draw_line((10, 10), (50, 10))


def by_layer(rot=0):
    r = scan(make(layered, rotate=rot), what="ends")
    at = [(round(r["ends"][i]), round(r["ends"][i + 1])) for i in range(0, len(r["ends"]), 2)]
    return {k: sorted(at[i] for i in v) for k, v in r["layers"].items()}, len(at)


check("S13 điểm bắt theo lớp: góc chung thuộc cả hai lớp, nét không lớp thì không vào lớp nào", by_layer(),
      ({"X|KT-Tuong": [(100, 100), (100, 110), (200, 100), (200, 110)], "X|KT-Hatch": [(100, 100), (110, 110)]}, 7))
check("S13b …xoay 90 vẫn đúng điểm", by_layer(90)[0]["X|KT-Hatch"], sorted((round(h - y), x) for x, y in [(100, 100), (110, 110)]))
check("S13c bản vẽ không có lớp thì rỗng", scan(make(dims), what="ends")["layers"], {})
old = shapes.MAX_ENDS
shapes.MAX_ENDS = 4
r = scan(make(layered), what="ends")
shapes.MAX_ENDS = old
check("S13d chạm trần: lớp vẫn chỉ trỏ vào điểm có thật", (r["capped"], max(i for v in r["layers"].values() for i in v) < len(r["ends"]) // 2), (True, True))


def crossed(p):
    wall, axis = (p.parent.add_ocg(n) for n in ("X|KT-Tuong", "X|KT-Truc"))
    p.draw_rect(fitz.Rect(100, 100, 200, 140), oc=wall)
    p.draw_line((100, 100), (100, 140), oc=axis)  # trùng một cạnh của khung, vẽ ngược chiều
    p.draw_line((150, 60), (150, 180), oc=axis)
    p.draw_line((150, 60), (150, 180), oc=axis)
    p.draw_line((300, 100), (300, -50))  # chạy ra ngoài trang
    p.draw_line((380, 280), (381, 281))  # nét chữ
    p.draw_quad(fitz.Quad((250, 200), (290, 210), (240, 240), (280, 250)))
    p.draw_quad(fitz.Quad((10, 250), (60, 260), (-20, 280), (50, 290)))  # một góc ngoài trang


def segments(rot=0):
    r = scan(make(crossed, rotate=rot), what="ends")
    s = [round(v) for v in r["segs"]]
    at = [tuple(sorted(((s[i], s[i + 1]), (s[i + 2], s[i + 3])))) for i in range(0, len(s), 4)]
    inside = all(0 <= v <= (r["width"], r["height"])[i % 2] for i, v in enumerate(r["ends"]))
    return sorted(at), {k: sorted(at[i] for i in v) for k, v in r["seg_layers"].items()}, inside


box = [((100, 100), (100, 140)), ((100, 100), (200, 100)), ((100, 140), (200, 140)), ((200, 100), (200, 140))]
tilted = [((-20, 280), (10, 250)), ((-20, 280), (50, 290)), ((10, 250), (60, 260)), ((50, 290), (60, 260)), ((300, -50), (300, 100)), ((240, 240), (250, 200)), ((240, 240), (280, 250)), ((250, 200), (290, 210)), ((280, 250), (290, 210))]
check("S14 đoạn thẳng để bắt giao điểm: đủ bốn cạnh khung và hình bốn điểm, không đường chéo; vẽ hai lần là một; không nét chữ; nét ra ngoài mép trang vẫn có, mà đầu ngoài trang không thành điểm bắt",
      segments(), (sorted([*box, ((150, 60), (150, 180)), *tilted]), {"X|KT-Tuong": box, "X|KT-Truc": [box[0], ((150, 60), (150, 180))]}, True))
turn = lambda s: sorted(tuple(sorted((round(h - y), x) for x, y in p)) for p in s)
check("S14b …xoay 90 vẫn nối đúng hai điểm", segments(90)[0], turn(segments()[0]))
old = shapes.MAX_SEGS
shapes.MAX_SEGS = 2
r, r0 = scan(make(crossed), what="ends"), None
shapes.MAX_SEGS = old
r0 = scan(make(crossed), what="ends")
check("S14c chạm trần đoạn thì báo, mà đầu nét vẫn đủ", (len(r["segs"]), r["capped"], r["ends"] == r0["ends"], r0["capped"]), (8, True, True, False))
old = shapes.MAX_SHAPES
shapes.MAX_SHAPES = 2
r = scan(make(columns), what="shapes")
shapes.MAX_SHAPES = old
check("S10 chạm trần thì PHẢI báo capped", (len(r["shapes"]), r["capped"]), (2, True))

# ---- chữ thật và SHX --------------------------------------------------------------


def texts(res):
    return sorted(f["text"] for f in res["labels"])


def real_text(p):
    p.insert_text((50, 100), "C-1 (22x40)", fontsize=8)
    p.insert_text((50, 150), "C-2", fontsize=8)
    p.insert_text((50.1, 150), "C-2", fontsize=8)  # in đậm giả: vẽ hai lần
    p.insert_text((90, 150), "C-2", fontsize=8)    # nhãn khác, cùng dòng
    p.insert_text((200, 150), "GM-3", fontsize=8, rotate=90)


r = scan(make(real_text))
check("T1 nhãn cùng dòng tách rời, chữ vẽ hai lần tính một", texts(r), ["C-1 (22x40)", "C-2", "C-2", "GM-3"])
check("T2 trang có chữ thật thì không cần OCR", (r["outline"], r["outline_total"]), ("none", 0))


def tight(p):  # hai nhãn sát nhau, hở 0,75 cỡ chữ: MuPDF gộp chung một dòng
    w = fitz.get_text_length("C-2", fontsize=8)
    p.insert_text((50, 100), "C-2", fontsize=8)
    p.insert_text((50 + w + 6, 100), "C-3", fontsize=8)


check("T1b hai nhãn sát nhau trên một dòng vẫn là hai", texts(scan(make(tight))), ["C-2", "C-3"])
got = [f["bbox"] for f in scan(make(tight))["labels"]]
check("T1c khung của nhãn đầu ôm trọn chữ, không bị dấu cách cuối cắt bớt",
      [round(b[2] - b[0]) for b in got], [round(fitz.get_text_length("C-2", fontsize=8))] * 2)
for rot in (90, 180, 270):
    r2 = scan(make(real_text, rotate=rot))
    dd = fitz.open(stream=make(real_text, rotate=rot))
    w0 = [w for w in dd[0].get_text("words") if w[4] == "GM-3"][0]
    want = fitz.Rect(w0[:4]) * dd[0].rotation_matrix
    want.normalize()
    got = [f["bbox"] for f in r2["labels"] if f["text"] == "GM-3"][0]
    check(f"T3 trang xoay {rot}: nhãn đúng chỗ", near(got, tuple(want), 2), True)
r = scan(make(lambda p: p.insert_text((200, 200), "C-1      GM-3", fontsize=8, rotate=90)))
ys = {f["text"]: f["bbox"][1] for f in r["labels"]}
check("T3c chữ dọc đọc từ dưới lên, hai nhãn trong một dòng: nhãn đầu nằm DƯỚI", ys["C-1"] > ys["GM-3"], True)


def shx(p):
    for x, s in ((50, "C7"), (150, "C8")):
        a = p.add_rect_annot(fitz.Rect(x, 40, x + 20, 50))
        a.set_info(title="AutoCAD SHX Text", content=s)
        a.update()
    a = p.add_rect_annot(fitz.Rect(250, 40, 270, 50))
    a.set_info(title="Người dùng", content="C9")
    a.update()


check("T4 đọc chữ SHX từ chú thích AutoCAD, bỏ qua chú thích thường", texts(scan(make(shx))), ["C7", "C8"])



def shx_and_text(p):
    p.insert_text((50, 100), "C7", fontsize=8)
    a = p.add_rect_annot(fitz.Rect(48, 92, 62, 102))
    a.set_info(title="AutoCAD SHX Text", content="C7")
    a.update()


check("T4b nhãn có cả chữ thật lẫn chú thích SHX: đếm một", [f["src"] for f in scan(make(shx_and_text))["labels"]], ["text"])
r = scan(make(lambda p: None))
check("T5 trang trống: không nhãn, không phải ảnh quét", (r["labels"], r["outline"], r["image_page"]), ([], "none", False))


def scanned(p):
    pm = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, 40, 30))
    pm.clear_with(200)
    p.insert_image(p.rect, pixmap=pm)


check("T6 trang ảnh quét được báo là ảnh quét", scan(make(scanned))["image_page"], True)

# ---- chữ đã hóa thành nét -----------------------------------------------------------
# Vẽ chữ bằng đường tô của chính font, rồi CẮT mỗi chữ thành hai mảnh như trình in PDF hay làm.

FONT = os.path.join(os.path.dirname(__import__("matplotlib").__file__), "mpl-data", "fonts", "ttf", "DejaVuSans.ttf")


def outlines(text, size=100):
    from matplotlib.font_manager import FontProperties
    from matplotlib.textpath import TextPath

    out, x = [], 0.0
    for ch in text:
        tp = TextPath((x, 0), ch, size=size, prop=FontProperties(fname=FONT))
        polys = [[tuple(p) for p in poly] for poly in tp.to_polygons()]
        if polys:
            out.append(polys)
            x = max(p[0] for poly in polys for p in poly) + 0.12 * size
        else:
            x += 0.35 * size
    return out


def draw_outlined(p, text, x, y, h=6.0, vertical=False, split=False, colour=(0, 0, 0)):
    k = h / 73.0
    for polys in outlines(text):
        def at(q):
            return (x + q[0] * k, y - q[1] * k) if not vertical else (x - q[1] * k, y - q[0] * k)

        if split:  # tam giác hóa từ tâm: nhiều mảnh ba điểm chạm nhau
            for poly in polys[:1]:
                for i in range(1, len(poly) - 1):
                    s = p.new_shape()
                    s.draw_polyline([at(poly[0]), at(poly[i]), at(poly[i + 1])])
                    s.finish(color=None, fill=(0, 0, 0), closePath=True)
                    s.commit()
            continue
        s = p.new_shape()
        for poly in polys:
            s.draw_polyline([at(q) for q in poly])
        s.finish(color=None, fill=colour, even_odd=True, closePath=True)
        s.commit()


def groups_of(pdf):
    d = fitz.open(stream=pdf)
    p = paths.strip_annots(d[0])
    m = tuple(p.rotation_matrix)
    return outline_labels.group_labels(outline_labels.glyphs(p.get_cdrawings(), m))


g = groups_of(make(lambda p: draw_outlined(p, "GM-2", 50, 100)))
check("O1 bốn ký tự thành một nhãn ngang", [(x["rot"], len(x["glyphs"])) for x in g], [(0, 4)])
g = groups_of(make(lambda p: draw_outlined(p, "GM-2", 100, 200, vertical=True)))
check("O2 chữ dọc thành một nhãn dọc", [(x["rot"], len(x["glyphs"])) for x in g], [(1, 4)])
g = groups_of(make(lambda p: draw_outlined(p, "P1", 50, 100)))
check("O3 nhãn hai ký tự không bị bỏ", [len(x["glyphs"]) for x in g], [2])
g = groups_of(make(lambda p: draw_outlined(p, "7", 50, 100)))
check("O4 một ký tự đứng riêng không phải nhãn", g, [])
g = groups_of(make(lambda p: draw_outlined(p, "TL7", 50, 100, split=True)))
check("O5 chữ bị cắt thành nhiều tam giác vẫn ghép lại đủ ba chữ", [len(x["glyphs"]) for x in g], [3])
g = groups_of(make(lambda p: draw_outlined(p, "TL7", 100, 200, vertical=True, split=True)))
check("O6 chữ DỌC bị cắt mảnh không bị gom thành nhãn ngang", [(x["rot"], len(x["glyphs"])) for x in g], [(1, 3)])
g = groups_of(make(lambda p: (draw_outlined(p, "C-1", 50, 100), draw_outlined(p, "C-2", 120, 100))))
check("O7 hai nhãn cách xa nhau trên một dòng", len(g), 2)


def arrows(p):
    for x in (50, 57, 64):
        s = p.new_shape()
        s.draw_polyline([(x, 100), (x + 5, 98), (x + 5, 102)])
        s.finish(color=None, fill=(0, 0, 0), closePath=True)
        s.commit()


check("O8 đầu mũi tên không phải chữ", groups_of(make(arrows)), [])


for name, colour in (("đỏ", (1, 0, 0)), ("xanh dương", (0, 0, 1)), ("xám", (0.63, 0.63, 0.63)), ("vàng", (1, 1, 0))):
    g = groups_of(make(lambda p: draw_outlined(p, "GM-2", 50, 100, colour=colour)))
    check(f"O12 nhãn màu {name} vẫn là nhãn", [len(x["glyphs"]) for x in g], [4])
check("O13 nền trắng che dưới chữ thì không", groups_of(make(lambda p: draw_outlined(p, "GM-2", 50, 100, colour=(1, 1, 1)))), [])


def on_grey(p):  # mảnh nền xám nằm dưới chữ đen: khác màu nên không dính vào chữ
    p.draw_rect(fitz.Rect(48, 92, 62, 101), color=None, fill=(0.8, 0.8, 0.8))
    draw_outlined(p, "GM-2", 50, 100)


check("O14 nền xám dưới chữ không nuốt chữ", [len(x["glyphs"]) for x in groups_of(make(on_grey))], [4])


def ink(label):
    im = outline_labels.render_label(label).convert("L")
    return im, sum(im.histogram()[:128]) / (im.width * im.height)


ho, ho_ink = ink(groups_of(make(lambda p: draw_outlined(p, "D0", 50, 100)))[0])
ve, ve_ink = ink(groups_of(make(lambda p: draw_outlined(p, "D0", 100, 200, vertical=True)))[0])
check("O9 chữ dọc được dựng lại nằm ngang, cùng khổ ảnh", abs(ho.width - ve.width) <= 2 and ho.height == ve.height, True)
diff = sum(1 for a, b in zip(ho.tobytes(), ve.resize(ho.size).tobytes()) if abs(a - b) > 128) / (ho.width * ho.height)
check("O10 …và cùng nội dung (không lật gương)", diff < 0.05, True)
sc = [s for s in (ho.getpixel((int(ho.width * f), ho.height // 2)) for f in (0.22, 0.76))]
check("O11 lỗ của D và 0 vẫn trắng (tô chẵn-lẻ)", all(v > 200 for v in sc), True)

# ---- route: OCR giả ------------------------------------------------------------------


class FakeEngine:
    """Trả lần lượt các chữ đã định; đếm số ảnh được đưa vào."""

    class _P:
        def __init__(self, answers):
            self.answers, self.seen = list(answers), 0

        def predict_batch(self, images, return_prob=False):
            got = self.answers[self.seen : self.seen + len(images)]
            self.seen += len(images)
            return got, [0.9] * len(got)

    def __init__(self, answers):
        self.predictor = self._P(answers)


class Wrapped:
    """Như AutoOCREngine thật: `.engine` → engine lai → `._recognizer` → `.predictor`."""

    def __init__(self, fake):
        self.engine = type("Hybrid", (), {"_recognizer": fake})()

    def recognize(self, _im):
        return "SAI ĐƯỜNG"


def with_engine(engine, fn):
    saved = api._get_ocr
    api._get_ocr = engine if callable(engine) else (lambda: engine)
    try:
        return fn()
    finally:
        api._get_ocr = saved


mixed = make(lambda p: (draw_outlined(p, "GM-2", 50, 100), p.insert_text((200, 100), "C-9", fontsize=8)))
r = with_engine(FakeEngine(["GM-2"]), lambda: scan(mixed))
check("R1 chữ thật + chữ nét trong một trang", [(f["text"], f["src"]) for f in r["labels"]], [("C-9", "text"), ("GM-2", "outline")])
check("R2 trạng thái đọc được", (r["outline"], r["outline_total"]), ("read", 1))


r = with_engine(Wrapped(FakeEngine(["GM-2"])), lambda: scan(mixed))
check("R2b engine có lớp bọc như trong app: vẫn đọc theo mẻ, có độ tin", [(f["text"], f["conf"]) for f in r["labels"] if f["src"] == "outline"], [("GM-2", 0.9)])


def boom():
    raise HTTPException(status_code=503, detail="không có engine")


r = with_engine(boom, lambda: scan(mixed))
check("R3 OCR hỏng: chữ thật vẫn trả, phần nét báo failed chứ không im", (texts(r), r["outline"], r["outline_error"]),
      (["C-9"], "failed", "không có engine"))

os.environ["NABU_EDITION"] = "lite"
try:
    r = with_engine(lambda: 1 / 0, lambda: scan(mixed))
finally:
    os.environ.pop("NABU_EDITION")
check("R4 bản Lite: báo lite kèm số nhãn không đọc được, không gọi OCR", (texts(r), r["outline"], r["outline_total"]), (["C-9"], "lite", 1))

many = make(lambda p: [draw_outlined(p, "GM-2", 20 + 60 * (i % 6), 20 + 30 * (i // 6)) for i in range(40)])
eng = FakeEngine(["GM-2"] * 99)
res = with_engine(eng, lambda: scan(many, req=Req(many, gone_after=1)))
check("R5 người dùng bấm Dừng: chỉ chạy nốt mẻ đang đọc", (getattr(res, "status_code", None), eng.predictor.seen), (499, 16))
r = with_engine(FakeEngine(["GM-2"] * 99), lambda: scan(many))
check("R6 đọc đủ 40 nhãn qua nhiều mẻ", len(r["labels"]), 40)
old = outline_labels.MAX_LABELS
outline_labels.MAX_LABELS = 10
r = with_engine(FakeEngine(["GM-2"] * 99), lambda: scan(many))
outline_labels.MAX_LABELS = old
check("R7 chạm trần OCR thì báo capped", (len(r["labels"]), r["outline"], r["outline_total"]), (10, "capped", 40))


def shx_over_outline(p):
    draw_outlined(p, "GM-2", 50, 100)
    a = p.add_rect_annot(fitz.Rect(48, 92, 75, 102))
    a.set_info(title="AutoCAD SHX Text", content="GM-2")
    a.update()


r = with_engine(lambda: 1 / 0, lambda: scan(make(shx_over_outline)))
check("R8 cùng một nhãn có cả nét lẫn SHX: đếm một, không cần OCR", ([f["src"] for f in r["labels"]], r["outline"]), (["shx"], "none"))



def cut_off(p):  # bên phải x=200 bị CropBox cắt: còn trong file nhưng không ai nhìn thấy
    for x in (50, 299):
        a = p.add_rect_annot(fitz.Rect(x, 40, x + 20, 50))
        a.set_info(title="AutoCAD SHX Text", content="C7")
        a.update()
        draw_outlined(p, "GM-2", x, 100)
        p.insert_text((x, 150), "C-9", fontsize=8)
        p.draw_rect(fitz.Rect(x, 200, x + 8, 215))
    p.set_cropbox(fitz.Rect(0, 0, 200, 300))


r = with_engine(FakeEngine(["GM-2"] * 9), lambda: scan(make(cut_off)))
check("R11 phần trang bị cắt đi không được đếm, cả ba nguồn nhãn", texts(r), ["C-9", "C7", "GM-2"])
check("R12 …và cả hình", col_count(scan(make(cut_off), what="shapes")), 1)
check("R9 trang ngoài phạm vi", (raises(lambda: scan(mixed, page=2)), raises(lambda: scan(mixed, page=0))), (400, 400))
check("R10 thân rỗng / what lạ", (raises(lambda: scan(b"")), raises(lambda: scan(mixed, what="x"))), (400, 400))

# ---- xuất -----------------------------------------------------------------------------

notes = {"name": "Ghi chú", "header": ["Mục", "Nội dung"], "rows": [["Lưu ý", "Chưa quét trang 9"]], "notes": True}
table = {"name": "Tổng hợp", "header": ["Mã", "Kích thước", "Trang", "Số lượng"],
         "rows": [["C-1", "22x40", 5, 8], ["=1+1", "", 7, 3]], "sum_col": 3, "sum_label": "Tổng"}
detail = {"name": "Chi tiết: [a/b]", "header": ["Mã", "X"], "rows": [["C-1", 12.5]]}


def do_export(fmt, tables):
    return asyncio.run(api.takeoff_export(api.TakeoffExportRequest(fmt=fmt, tables=tables))).body


ws = load_workbook(io.BytesIO(do_export("xlsx", [table, detail])))
s = ws["Tổng hợp"]
check("E1 ô số lượng là SỐ", (s["D2"].value, s["D2"].data_type), (8, "n"))
check("E2 dòng tổng là công thức SUM đúng khoảng", (s["A4"].value, s["D4"].value), ("Tổng", "=SUM(D2:D3)"))
both = load_workbook(io.BytesIO(export.to_xlsx([{**table, "sum_cols": [2, 3]}])))["Tổng hợp"]
check("E2b nhiều cột cùng có tổng", (both["C4"].value, both["D4"].value), ("=SUM(C2:C3)", "=SUM(D2:D3)"))
check("E3 nhãn bắt đầu bằng '=' là CHỮ, không thành công thức", (s["A3"].value, s["A3"].data_type), ("=1+1", "s"))
check("E4 tên bảng có ký tự cấm vẫn ghi được, số lẻ giữ nguyên", (len(ws.sheetnames), ws.worksheets[1]["B2"].value), (2, 12.5))
raw = do_export("csv", [table, detail, notes])
check("E5 CSV có BOM để Excel đọc đúng tiếng Việt", raw[:3], b"\xef\xbb\xbf")
rows = list(csv.reader(io.StringIO(raw.decode("utf-8-sig"))))
check("E6 CSV: bảng đầu + ghi chú, không dòng tổng, chặn công thức", rows,
      [["Mã", "Kích thước", "Trang", "Số lượng"], ["C-1", "22x40", "5", "8"], ["'=1+1", "", "7", "3"], [], ["Lưu ý", "Chưa quét trang 9"]])
vn = export.to_csv([{**detail, "rows": [["C-1", 9.962, 8, None]]}], ",").decode("utf-8-sig").splitlines()[1]
check("E6b Windows vùng Việt Nam: 9,962 trong ngoặc kép, không phải 9.962 (Excel đọc thành 9962)", vn, 'C-1,"9,962",8,')
api_csv = asyncio.run(api.takeoff_export(api.TakeoffExportRequest(fmt="csv", decimal=",", tables=[{"name": "A", "header": ["x"], "rows": [[9.962]]}]))).body
check("E6c dấu thập phân đi qua API", api_csv.decode("utf-8-sig").splitlines()[1], '"9,962"')
check("E7 thiếu bảng / fmt lạ", (raises(lambda: do_export("xlsx", [])), raises(lambda: do_export("pdf", [table]))), (400, 400))
check("E8 ký tự điều khiển trong nhãn không làm hỏng file Excel",
      load_workbook(io.BytesIO(export.to_xlsx([{"name": "A", "header": ["x"], "rows": [["C\x01-1"]]}])))["A"]["A2"].value, "C-1")

print(f"\ntakeoff: {PASS} pass, {FAIL} fail")
raise SystemExit(1 if FAIL else 0)
