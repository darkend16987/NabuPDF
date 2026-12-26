"""Xuất kết quả so sánh bản vẽ ra Excel: mỗi điểm khác nhau một dòng, ảnh bản A cạnh ảnh bản B và cột diễn giải.

Module này KHÔNG so sánh lại. Vùng nào khác, loại gì là do :func:`drawing.compare_drawings` quyết định; ở đây chỉ cắt
ảnh quanh vùng đó và đọc chữ nằm trong vùng.

Cột diễn giải chỉ nói điều đo được. So sánh là so HÌNH ẢNH, nên câu mở đầu luôn là "Thêm / Xoá / Sửa nét vẽ"; phần chữ chỉ
có khi PDF có chữ thật VÀ dòng chữ đó khác nhau giữa hai bản. Chữ CAD đã xuất thành nét thì không đọc được, và không đoán.

Hệ toạ độ: hộp trong báo cáo là không gian HIỂN THỊ (``page.rect``, đã tính /Rotate). ``get_text`` trả không gian CHƯA
xoay, nên phải nhân ``rotation_matrix`` (cùng luật với /text-find).
"""

from __future__ import annotations

import io
from typing import Any

from src.pdf.legacy_text import _is_legacy_font, _looks_vietnamese, _span_is_suspect, _transcode_tcvn3
from src.takeoff.export import _text

# Cỡ ảnh trong ô (px màn hình) và độ nét: ảnh nhúng gấp đôi để phóng to trong Excel vẫn đọc được.
_IMG_W, _IMG_H = 300, 200
_SHARP = 2
_PAD = 5  # px giữa ảnh và viền ô
# Khung nhìn tối thiểu = 12% cạnh dài trang. Tính theo TRANG chứ không theo điểm: bản A khổ A1, bản B in A3 thì hai ảnh vẫn
# chụp cùng một phần bản vẽ.
_MIN_WINDOW = 0.12
_CONTEXT = 1.5  # khung nhìn so với vùng khác biệt
_MAX_TEXT = 80  # dòng dài hơn thì chỉ giữ quanh chỗ khác nhau
_MAX_ITEMS = 6  # số dòng chữ nêu ra cho một vùng
# Đo trên bản vẽ A1: 50–65 ms và 30–40 KB một dòng, nên 1000 dòng ≈ 1 phút, ≈ 40 MB. Quá mức thì từ chối có lý do, không
# lặng lẽ cắt bớt.
MAX_ROWS = 1000

# Ký hiệu Hy Lạp có thật trên bản vẽ (thép Φ10, chênh Δ, góc α). Bộ dò lỗi font coi mọi chữ Hy Lạp là rác, nên bỏ chúng ra
# trước khi hỏi; không thì mọi ghi chú thép đều thành "chữ lỗi font".
_GREEK_OK = str.maketrans("", "", "ΦφϕΔα")

_KINDS = {
    "delete": ("Xoá", "Xoá nét vẽ", (211, 47, 47)),
    "insert": ("Thêm", "Thêm nét vẽ", (46, 125, 50)),
    "replace": ("Sửa", "Sửa nét vẽ", (230, 130, 0)),
}


class _Side:
    """Một file. Chỉ giữ TRANG gần nhất: các dòng đã xếp theo trang, còn display list của bản vẽ lớn thì nặng."""

    def __init__(self, pdf: bytes):
        import fitz  # PyMuPDF

        self.doc = fitz.open(stream=pdf, filetype="pdf")
        self._pno = None

    def load(self, pno: int) -> None:
        if pno == self._pno:
            return
        if not 0 <= pno < self.doc.page_count:
            raise ValueError(f"Trang {pno + 1} không có trong file")
        self._pno = pno
        self.page = self.doc[pno]
        self.rect = self.page.rect
        self._dl = None
        self._lines = None

    @property
    def dl(self):
        # Dựng một lần cho cả trang rồi cắt nhiều vùng: page.get_pixmap(clip) đọc lại toàn bộ nội dung trang mỗi lần.
        if self._dl is None:
            self._dl = self.page.get_displaylist()
        return self._dl

    @property
    def lines(self) -> list[dict[str, Any]]:
        if self._lines is None:
            self._lines = _page_lines(self.page)
        return self._lines


def _page_lines(page) -> list[dict[str, Any]]:
    """Các dòng chữ của trang: ``{t, box, size, bad}``, hộp trong không gian hiển thị. ``bad`` = lỗi font, không đọc được."""
    import fitz  # PyMuPDF

    out = []
    for block in page.get_text("dict", flags=fitz.TEXT_PRESERVE_WHITESPACE).get("blocks", []):
        for line in block.get("lines", []):
            text, size, bad = "", 0.0, False
            for sp in line.get("spans", []):
                t, font = sp.get("text", ""), str(sp.get("font", ""))
                if _span_is_suspect(t.translate(_GREEK_OK), font):
                    conv = _transcode_tcvn3(t) if _is_legacy_font(font) else t
                    if conv != t and _looks_vietnamese(conv):
                        t = conv
                    else:
                        bad = True
                text += t
                size = max(size, float(sp.get("size", 0)))
            text = " ".join(_text(text).split())
            if not text:
                continue
            r = fitz.Rect(line["bbox"]) * page.rotation_matrix
            r.normalize()
            out.append({"t": text, "box": (r.x0, r.y0, r.x1, r.y1), "size": size or 8.0, "bad": bad})
    return out


def _hits(lines: list[dict], box) -> list[dict]:
    x0, y0, x1, y1 = box[:4]
    return [ln for ln in lines if ln["box"][0] < x1 and ln["box"][2] > x0 and ln["box"][1] < y1 and ln["box"][3] > y0]


def _mapper(rect_a, rect_b, box_a, box_b):
    """Hàm đưa một điểm của trang A sang trang B: tỷ lệ theo khổ giấy, độ dời suy từ chính cặp hộp của vùng.

    Hộp bị kẹp ở mép giấy thì cạnh đó không còn mang độ dời, nên lấy cạnh kia.
    """
    axes = []
    for lo, hi, size_a, size_b in ((0, 2, rect_a.width, rect_b.width), (1, 3, rect_a.height, rect_b.height)):
        k = size_b / max(size_a, 1.0)
        i = lo if box_a[lo] > 0.5 and box_b[lo] > 0.5 else hi
        axes.append((k, box_b[i] - box_a[i] * k))
    (kx, dx), (ky, dy) = axes
    return lambda p: (p[0] * kx + dx, p[1] * ky + dy)


def _mid(ln: dict) -> tuple[float, float]:
    b = ln["box"]
    return ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)


def _near(p, q, tol: float) -> bool:
    return abs(p[0] - q[0]) <= tol and abs(p[1] - q[1]) <= tol


def _focus(a: str, b: str) -> tuple[str, str]:
    """Dòng dài: bỏ phần đầu và cuối giống nhau (chừa 3 từ), để chỗ khác nhau không bị cắt mất."""
    if max(len(a), len(b)) <= _MAX_TEXT:
        return a, b
    wa, wb = a.split(), b.split()
    n = min(len(wa), len(wb))
    head = 0
    while head < n and wa[head] == wb[head]:
        head += 1
    tail = 0
    while tail < n - head and wa[-1 - tail] == wb[-1 - tail]:
        tail += 1
    head, tail = max(0, head - 3), max(0, tail - 3)

    def cut(w):
        return ("… " if head else "") + " ".join(w[head : len(w) - tail]) + (" …" if tail else "")

    return cut(wa), cut(wb)


def _short(s: str) -> str:
    return s if len(s) <= 2 * _MAX_TEXT else s[: 2 * _MAX_TEXT].rstrip() + "…"


def text_changes(lines_a: list[dict], lines_b: list[dict], box_a, box_b, to_b) -> list[str]:
    """Chữ trong vùng khác nhau thế nào, thành các mẩu câu.

    Một dòng chỉ được kể khi bên kia KHÔNG có đúng dòng đó ở đúng chỗ đó. Thiếu bước này thì một nét vẽ thêm vào cạnh một
    dòng chữ sẽ bị kể thành "xoá chữ", vì hộp vùng chạm dòng chữ ở bản này mà trượt ở bản kia.
    """
    hit_a, hit_b = _hits(lines_a, box_a), _hits(lines_b, box_b)

    def tol(ln):
        return max(1.5, 0.35 * ln["size"])

    gone = [a for a in hit_a if not any(b["t"] == a["t"] and _near(to_b(_mid(a)), _mid(b), tol(b)) for b in lines_b)]
    new = [b for b in hit_b if not any(a["t"] == b["t"] and _near(to_b(_mid(a)), _mid(b), tol(b)) for a in lines_a)]
    bad = any(ln["bad"] for ln in gone + new)
    gone, new = [ln for ln in gone if not ln["bad"]], [ln for ln in new if not ln["bad"]]

    changed, moved, removed = [], [], []
    for a in gone:
        same = next((b for b in new if b["t"] == a["t"]), None)
        if same:
            new.remove(same)
            moved.append(f"chữ “{_short(a['t'])}” dời chỗ")
            continue
        # Cùng chỗ mà khác chữ = chữ được sửa. So điểm ĐẦU dòng hoặc TÂM: sửa "900" thành "1200" làm tâm lệch, còn chữ căn
        # giữa thì đầu dòng lệch.
        ax, ay = to_b(a["box"][:2])
        b = next((b for b in new if _near((ax, ay), b["box"][:2], b["size"]) or _near(to_b(_mid(a)), _mid(b), b["size"])), None)
        if b:
            new.remove(b)
            old, cur = _focus(a["t"], b["t"])
            changed.append(f"chữ “{_short(old)}” → “{_short(cur)}”")
        else:
            removed.append(f"xoá chữ “{_short(a['t'])}”")
    out = changed + moved + removed + [f"thêm chữ “{_short(b['t'])}”" for b in new]
    if len(out) > _MAX_ITEMS:
        out = out[:_MAX_ITEMS] + [f"và {len(out) - _MAX_ITEMS} dòng chữ khác"]
    if bad:
        out.append("có chữ lỗi font không đọc được")
    return out


def _place(rect, box) -> str:
    """Vùng nằm đâu trên tờ giấy, theo lưới 3 × 3."""
    cx, cy = (box[0] + box[2]) / 2 / max(rect.width, 1), (box[1] + box[3]) / 2 / max(rect.height, 1)
    v = "phía trên" if cy < 1 / 3 else "phía dưới" if cy > 2 / 3 else ""
    h = "bên trái" if cx < 1 / 3 else "bên phải" if cx > 2 / 3 else ""
    return " ".join(p for p in (v, h) if p) or "giữa trang"


def _window(rect, box) -> tuple[float, float, float, float]:
    """Khung nhìn quanh vùng, đúng tỷ lệ ô ảnh, đẩy vào trong trang khi có thể."""
    ar = _IMG_W / _IMG_H
    w = max((box[2] - box[0]) * _CONTEXT, (box[3] - box[1]) * _CONTEXT * ar, max(rect.width, rect.height) * _MIN_WINDOW)
    # Không cần rộng hơn khung vừa trọn trang.
    w = min(w, max(rect.width, rect.height * ar))
    h = w / ar

    def slide(mid, size, full):
        return (full - size) / 2 if size >= full else min(max(mid - size / 2, 0), full - size)

    x = slide((box[0] + box[2]) / 2, w, rect.width)
    y = slide((box[1] + box[3]) / 2, h, rect.height)
    return x, y, x + w, y + h


def crop_png(side: _Side, box, color, frame: bool = True) -> bytes:
    """Ảnh PNG quanh vùng, có khung màu. ``side`` đã ``load`` đúng trang."""
    import fitz  # PyMuPDF
    from PIL import Image, ImageDraw

    wx0, wy0, wx1, wy1 = _window(side.rect, box)
    W, H = _IMG_W * _SHARP, _IMG_H * _SHARP
    z = W / (wx1 - wx0)
    clip = fitz.Rect(wx0, wy0, wx1, wy1) & side.rect
    pix = side.dl.get_pixmap(matrix=fitz.Matrix(z, z), colorspace=fitz.csRGB, alpha=0, clip=clip)
    img = Image.new("RGB", (W, H), (235, 235, 235))
    img.paste(Image.frombytes("RGB", (pix.width, pix.height), pix.samples), (round(pix.x - wx0 * z), round(pix.y - wy0 * z)))
    if frame:
        xy = [(box[0] - wx0) * z - 4, (box[1] - wy0) * z - 4, (box[2] - wx0) * z + 4, (box[3] - wy0) * z + 4]
        xy = [max(1, xy[0]), max(1, xy[1]), min(W - 2, xy[2]), min(H - 2, xy[3])]
        ImageDraw.Draw(img).rectangle(xy, outline=color, width=3)
    buf = io.BytesIO()
    # Không optimize=True: đo trên bản vẽ A1, nó tốn 35 ms một ảnh (cả phần còn lại 25 ms) để bớt 2 KB trên 31 KB.
    img.quantize(128, dither=Image.Dither.NONE).save(buf, "PNG")
    return buf.getvalue()


def _describe(row: dict, a: _Side, b: _Side) -> str:
    ia, ib = row.get("a_page"), row.get("b_page")
    if ib is None:
        return f"Trang {ia + 1} của bản A không còn trong bản B."
    if ia is None:
        return f"Trang {ib + 1} của bản B là trang mới, bản A không có."
    parts = [_KINDS[row["type"]][1]]
    parts += text_changes(a.lines, b.lines, row["a_box"], row["b_box"],
                          _mapper(a.rect, b.rect, row["a_box"], row["b_box"]))
    return "; ".join(parts) + f". Vị trí: {_place(b.rect, row['b_box'])}."


def to_xlsx(pdf_a: bytes, pdf_b: bytes, rows: list[dict], name_a: str = "", name_b: str = "") -> bytes:
    """``rows = [{type, a_page, b_page, a_box, b_box}]``: trang đếm từ 0, ``None`` = trang chỉ có ở bản kia."""
    from openpyxl import Workbook
    from openpyxl.drawing.image import Image as XlImage
    from openpyxl.drawing.spreadsheet_drawing import AnchorMarker, TwoCellAnchor
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils.units import pixels_to_EMU as emu

    wb = Workbook()
    ws = wb.active
    ws.title = "So sánh bản vẽ"

    def face(**kw):  # openpyxl bỏ trống tên phông nếu không ghi, và mỗi chương trình tự chọn một phông khác
        return Font(name="Calibri", size=11, **kw)

    thin = Side(style="thin", color="BFBFBF")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    mid = Alignment(horizontal="center", vertical="center", wrap_text=True)
    left = Alignment(horizontal="left", vertical="center", wrap_text=True)

    def put(r, c, v, align=mid, font=None):
        # Chuỗi nào ghi ra đây cũng mở đầu bằng chữ của mình. Chuỗi từ ngoài (tên file, chữ trên bản vẽ) mà đứng ĐẦU ô thì
        # phải ép kiểu chữ như takeoff/export.py, không thì "=..." thành công thức.
        cell = ws.cell(row=r, column=c, value=v)
        cell.alignment, cell.border, cell.font = align, border, font or face()
        return cell

    def picture(r, c, png):
        # Neo HAI ô (dời và co theo ô): lọc hay ẩn dòng thì ảnh ẩn theo, không dồn đống lên nhau.
        im = XlImage(io.BytesIO(png))
        im.anchor = TwoCellAnchor(
            editAs="twoCell",
            _from=AnchorMarker(col=c - 1, row=r - 1, colOff=emu(_PAD), rowOff=emu(_PAD)),
            to=AnchorMarker(col=c - 1, row=r - 1, colOff=emu(_PAD + _IMG_W), rowOff=emu(_PAD + _IMG_H)),
        )
        ws.add_image(im)

    heads = ["STT", "Trang A", "Trang B", "Loại", f"Ảnh bản A\n{_text(name_a)}", f"Ảnh bản B\n{_text(name_b)}", "Diễn giải"]
    for c, h in enumerate(heads, 1):
        put(1, c, h.strip(), font=face(bold=True)).fill = PatternFill("solid", fgColor="E7EEF7")
    img_col = (_IMG_W + 2 * _PAD) / 7  # ~7 px một ký tự ở phông mặc định
    for col, w in zip("ABCDEFG", (6, 8, 8, 8, img_col, img_col, 48)):
        ws.column_dimensions[col].width = w
    ws.row_dimensions[1].height = 48

    a = _Side(pdf_a)
    try:
        b = _Side(pdf_b)
        try:
            for i, row in enumerate(rows, 1):
                r = i + 1
                name, _, color = _KINDS[row["type"]]
                sides = ((5, a, row.get("a_page"), row.get("a_box")), (6, b, row.get("b_page"), row.get("b_box")))
                whole = row.get("a_page") is None or row.get("b_page") is None
                for c, side, pno, box in sides:
                    if pno is None:
                        put(r, c, "Không có trang này", font=face(italic=True, color="808080"))
                        continue
                    put(r, c, None)
                    side.load(pno)
                    if whole:
                        box = (0, 0, side.rect.width, side.rect.height)
                    picture(r, c, crop_png(side, box, color, frame=not whole))
                put(r, 1, i)
                put(r, 2, "—" if row.get("a_page") is None else row["a_page"] + 1)
                put(r, 3, "—" if row.get("b_page") is None else row["b_page"] + 1)
                put(r, 4, name, font=face(bold=True, color="%02X%02X%02X" % color))
                put(r, 7, _describe(row, a, b), align=left)
                ws.row_dimensions[r].height = (_IMG_H + 2 * _PAD) * 0.75
        finally:
            b.doc.close()
    finally:
        a.doc.close()

    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:G{len(rows) + 1}"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToHeight = 0
    ws.print_title_rows = "1:1"
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
