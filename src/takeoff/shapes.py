"""Tìm hình khép kín trên trang: cột, cọc, đài thường là một đường khép kín cùng kích thước lặp lại."""

from __future__ import annotations

import math

from .paths import bbox, subpaths_bulge, to_view

MIN_SIDE = 2.0        # pt — nhỏ hơn thì là nét chữ, mũi tên
MAX_POINTS = 200      # đường nhiều điểm hơn là đường bao địa hình, hatch… không phải cấu kiện
MAX_SHAPES = 20000    # trần để một bản vẽ quá dày không làm treo giao diện; chạm trần thì báo rõ
MIN_END = 3.0         # pt — đoạn ngắn hơn là nét chữ, không ai đo từ đó
MAX_ENDS = 60000      # trần điểm bắt; thiếu vài điểm thì người dùng vẫn bấm tay được
MAX_SEGS = 120000     # trần đoạn thẳng gửi kèm để bắt giao điểm; chạm trần thì cũng báo, đầu nét vẫn đọc tiếp
SAME_CENTRE = 0.5     # pt — hai hình cùng tâm, cùng cỡ là một hình vẽ hai lần (viền + tô đặc)


def area_perimeter(pts, bulge: float = 0.0) -> tuple[float, float]:
    """``bulge``: phần diện tích có dấu của các đoạn cong, xem ``paths.subpaths_bulge()``."""
    a = p = 0.0
    for i, (x0, y0) in enumerate(pts):
        x1, y1 = pts[(i + 1) % len(pts)]
        a += x0 * y1 - x1 * y0
        p += math.hypot(x1 - x0, y1 - y0)
    return abs(a / 2 + bulge), p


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
        for pts, closed, bulge in subpaths_bulge(d):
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
            area, perim = area_perimeter(v, bulge)  # ma trận xoay trang giữ nguyên chiều đi nên dấu không đổi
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


def scan_ends(drawings, matrix, page_w: float, page_h: float) -> dict:
    """Đầu mút các đoạn thẳng, để bắt điểm khi đo: ``{ends, segs, capped, layers, seg_layers}`` ở hệ đang hiển thị.

    ``ends`` = [x0, y0, …] là các điểm; ``segs`` = [x0, y0, x1, y1, …] là từng đoạn, để giao diện tìm giao điểm quanh chỗ bấm. Đoạn mang
    tọa độ riêng chứ không trỏ vào ``ends``: nét chạy ra ngoài mép trang vẫn cắt nét khác trong trang, mà đầu ngoài trang thì không được bắt.
    Không tính sẵn giao điểm ở đây: vùng gạch chéo dày có số giao điểm tăng theo bình phương số nét.

    ``layers`` là {tên lớp CAD: [thứ tự điểm]}: góc tường trùng đầu nét gạch chéo thì điểm đó thuộc CẢ HAI lớp. ``seg_layers`` là
    {tên lớp: [thứ tự đoạn]}. Bản vẽ in không kèm lớp thì cả hai rỗng.

    Không dùng ``subpaths()``: nó bỏ đường chỉ có hai điểm, mà đường kích thước chính là loại đó.
    """
    seen: dict[tuple[int, int], tuple[int, float, float]] = {}
    layers: dict[str, dict[int, None]] = {}
    segs: dict[tuple, tuple] = {}
    seg_layers: dict[str, dict[int, None]] = {}
    full = False

    def add(pts) -> None:
        nonlocal full
        pts = to_view(pts, matrix)
        for x, y in pts:
            if 0 <= x <= page_w and 0 <= y <= page_h:
                i = seen.setdefault((round(x * 50), round(y * 50)), (len(seen), round(x, 3), round(y, 3)))[0]
                if layer:
                    layers.setdefault(layer, {})[i] = None
        for p, q in zip(pts, pts[1:] + pts[:1]):  # đi hết một vòng; đoạn hai điểm thì lượt về trùng lượt đi
            key = tuple(sorted((round(x * 50), round(y * 50)) for x, y in (p, q)))
            if key[0] == key[1]:
                continue
            if key not in segs:
                if len(segs) >= MAX_SEGS:
                    full = True
                    continue
                segs[key] = (len(segs), *(round(v, 3) for v in (*p, *q)))
            if layer:
                seg_layers.setdefault(layer, {})[segs[key][0]] = None

    def result(capped: bool) -> dict:
        return {
            "ends": [v for p in seen.values() for v in p[1:]],
            "segs": [v for g in segs.values() for v in g[1:]],
            "capped": capped or full,
            "layers": {k: list(v) for k, v in layers.items()},
            "seg_layers": {k: list(v) for k, v in seg_layers.items()},
        }

    for d in drawings:
        layer = d.get("layer") or ""
        for it in d.get("items", ()):
            if it[0] == "l" and math.dist(it[1], it[2]) >= MIN_END:
                add([tuple(it[1]), tuple(it[2])])
            elif it[0] == "re" and max(it[1][2] - it[1][0], it[1][3] - it[1][1]) >= MIN_END:
                x0, y0, x1, y1 = it[1]
                add([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
            elif it[0] == "qu":
                q = [tuple(p) for p in it[1]]
                add([q[0], q[1], q[3], q[2]])  # ul, ur, ll, lr: đi vòng quanh là 0, 1, 3, 2
            if len(seen) >= MAX_ENDS:
                return result(True)
    return result(False)


def _clean(found: list[dict]) -> list[dict]:
    for f in found:
        f.pop("cx"), f.pop("cy")
    return found
