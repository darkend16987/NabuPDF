"""Đọc nét vẽ của một trang thành các đường con (subpath). Chỉ dùng PyMuPDF.

Hai bẫy đã đo trên PyMuPDF 1.27:
  * ``get_cdrawings()`` trả tọa độ CHƯA xoay dù trang có /Rotate — người gọi phải tự nhân ``rotation_matrix``;
  * nó trả cả hình của CHÚ THÍCH (khung người dùng vẽ thêm, khung ẩn "AutoCAD SHX Text"). Đếm cả chúng là đếm
    sai, nên phải ``strip_annots()`` trước khi đọc.
"""

from __future__ import annotations

import math
from typing import Any

JOIN_EPS = 0.05      # hai đoạn liên tiếp cách nhau hơn mức này (pt) là hai đường con khác nhau
CLOSE_EPS = 0.3      # đầu và cuối cách nhau dưới mức này (pt) coi là khép kín
CURVE_STEPS = 8      # một đoạn Bézier chia bấy nhiêu khúc


def strip_annots(page: Any) -> Any:
    """Bỏ mọi chú thích khỏi trang (bản trong bộ nhớ) rồi trả trang đã nạp lại."""
    doc = page.parent
    if page.first_annot is None and page.first_widget is None:
        return page
    doc.xref_set_key(page.xref, "Annots", "null")
    return doc.reload_page(page)


def _bezier(p0, p1, p2, p3):
    for i in range(1, CURVE_STEPS + 1):
        t = i / CURVE_STEPS
        u = 1 - t
        a, b, c, d = u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t
        yield (a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1])


def subpaths(drawing: dict) -> list[tuple[list[tuple[float, float]], bool]]:
    """Tách một ``drawing`` thành ``[(điểm, khép_kín)]``. Đường tô kín luôn được coi là khép kín."""
    filled = "f" in drawing.get("type", "")
    out: list = []
    cur: list = []

    def flush(force_closed: bool = False) -> None:
        nonlocal cur
        if len(cur) >= 3:
            closed = force_closed or filled or math.dist(cur[0], cur[-1]) < CLOSE_EPS
            if math.dist(cur[0], cur[-1]) < CLOSE_EPS:
                cur = cur[:-1]
            if len(cur) >= 3:
                out.append((cur, closed))
        cur = []

    items = drawing.get("items", ())
    for it in items:
        op = it[0]
        if op == "re":
            flush()
            x0, y0, x1, y1 = it[1]
            out.append(([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], True))
        elif op == "qu":
            flush()
            q = it[1]  # thứ tự ul, ur, ll, lr — đi vòng quanh phải là 0, 1, 3, 2
            out.append(([tuple(q[0]), tuple(q[1]), tuple(q[3]), tuple(q[2])], True))
        elif op in ("l", "c"):
            a = tuple(it[1])
            if not cur or math.dist(cur[-1], a) > JOIN_EPS:
                flush()
                cur = [a]
            if op == "l":
                cur.append(tuple(it[2]))
            else:
                cur.extend(_bezier(a, it[2], it[3], it[4]))
    flush(bool(drawing.get("closePath")))
    return out


def to_view(points, m) -> list[tuple[float, float]]:
    """Áp ma trận xoay của trang (6 số) lên danh sách điểm."""
    a, b, c, d, e, f = m
    return [(a * x + c * y + e, b * x + d * y + f) for x, y in points]


def bbox(points) -> tuple[float, float, float, float]:
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return min(xs), min(ys), max(xs), max(ys)
