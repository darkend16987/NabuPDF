"""Tìm hình khép kín trên trang: cột, cọc, đài thường là một đường khép kín cùng kích thước lặp lại."""

from __future__ import annotations

import math

from .paths import bbox, subpaths, to_view

MIN_SIDE = 2.0        # pt — nhỏ hơn thì là nét chữ, mũi tên
MAX_POINTS = 200      # đường nhiều điểm hơn là đường bao địa hình, hatch… không phải cấu kiện
MAX_SHAPES = 20000    # trần để một bản vẽ quá dày không làm treo giao diện; chạm trần thì báo rõ
SAME_CENTRE = 0.5     # pt — hai hình cùng tâm, cùng cỡ là một hình vẽ hai lần (viền + tô đặc)


def area_perimeter(pts) -> tuple[float, float]:
    a = p = 0.0
    for i, (x0, y0) in enumerate(pts):
        x1, y1 = pts[(i + 1) % len(pts)]
        a += x0 * y1 - x1 * y0
        p += math.hypot(x1 - x0, y1 - y0)
    return abs(a) / 2, p


def sides(pts) -> tuple[float, float]:
    """(cạnh ngắn, cạnh dài) của hình chữ nhật bao nhỏ nhất, xoay theo một cạnh của hình."""
    best = None
    n = len(pts)
    for i in range(n):
        dx, dy = pts[(i + 1) % n][0] - pts[i][0], pts[(i + 1) % n][1] - pts[i][1]
        ln = math.hypot(dx, dy)
        if ln < 1e-6:
            continue
        ux, uy = dx / ln, dy / ln
        us = [x * ux + y * uy for x, y in pts]
        vs = [-x * uy + y * ux for x, y in pts]
        w, h = max(us) - min(us), max(vs) - min(vs)
        if best is None or w * h < best[0] * best[1]:
            best = (w, h)
    w, h = best or (0.0, 0.0)
    return (w, h) if w <= h else (h, w)


def scan_shapes(drawings, matrix, page_w: float, page_h: float) -> tuple[list[dict], bool]:
    """Trả ``([{bbox, w, h, area, perim, n}], chạm_trần)`` ở hệ trang đang hiển thị."""
    found: list[dict] = []
    grid: dict[tuple[int, int], list[int]] = {}
    for d in drawings:
        for pts, closed in subpaths(d):
            if not closed or len(pts) > MAX_POINTS:
                continue
            x0, y0, x1, y1 = bbox(pts)
            if max(x1 - x0, y1 - y0) < MIN_SIDE * 1.5 or min(x1 - x0, y1 - y0) < MIN_SIDE:
                continue
            v = to_view(pts, matrix)
            box = bbox(v)
            cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
            if not (0 <= cx <= page_w and 0 <= cy <= page_h):
                continue
            area, perim = area_perimeter(v)
            w, h = sides(v)
            if w < MIN_SIDE or area < 0.05 * w * h:
                continue
            gx, gy = int(cx // 4), int(cy // 4)
            if any(
                abs(found[k]["cx"] - cx) <= SAME_CENTRE and abs(found[k]["cy"] - cy) <= SAME_CENTRE
                and abs(found[k]["area"] - area) <= 0.02 * max(area, found[k]["area"])
                and abs(found[k]["w"] - w) <= 0.02 * max(w, found[k]["w"]) + 0.05
                for i in (gx - 1, gx, gx + 1) for j in (gy - 1, gy, gy + 1) for k in grid.get((i, j), ())
            ):
                continue
            if len(found) >= MAX_SHAPES:
                return _clean(found), True
            grid.setdefault((gx, gy), []).append(len(found))
            found.append({"bbox": [round(v_, 2) for v_ in box], "w": round(w, 3), "h": round(h, 3),
                          "area": round(area, 3), "perim": round(perim, 3), "n": len(v), "cx": cx, "cy": cy})
    return _clean(found), False


def _clean(found: list[dict]) -> list[dict]:
    for f in found:
        f.pop("cx"), f.pop("cy")
    return found
