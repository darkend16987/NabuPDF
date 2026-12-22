"""Nhãn là CHỮ THẬT: chữ trong lớp chữ của PDF, và chú thích "AutoCAD SHX Text"."""

from __future__ import annotations

import re

SHX_TITLE = "autocad shx text"
SPLIT_GAP = 0.6     # hở hơn 0,6 × cỡ chữ (hai lần dấu cách) ⇒ hai nhãn; từ 1,0 trở lên MuPDF đã tự ngắt dòng


def _gap(a, b) -> float:
    """Khoảng hở giữa hai khung (0 nếu chồng nhau) — đúng cho cả chữ ngang lẫn chữ dọc."""
    return max(b[0] - a[2], a[0] - b[2], b[1] - a[3], a[1] - b[3], 0.0)


def _union(a, b):
    return min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])


def text_labels(lines) -> list[dict]:
    """``lines`` là một trang trong chỉ mục của /text-find-bin (api._find_build_index)."""
    out: list[dict] = []
    for _joined, _offsets, parts, _base in lines:
        seg = None  # [chữ, khung, cỡ, hướng chữ]
        space = ""  # dấu cách chờ: chỉ nối khi còn chữ theo sau. Khung không gồm nó, nên để lại ở cuối thì _push chia sai khung
        for p in parts:
            txt, box, size, direc = p[0], p[3], p[5], p[9]
            if not p[1]:  # đoạn chỉ có khoảng trắng: giữ dấu cách, khoảng hở do khung quyết định
                space = " "
                continue
            if seg and _gap(seg[1], box) > SPLIT_GAP * max(size, 1.0):
                _push(out, seg)
                seg = None
            if seg is None:
                seg = [txt, tuple(box), size, direc]
            else:
                seg[0] += space + txt
                seg[1] = _union(seg[1], box)
            space = ""
        if seg:
            _push(out, seg)
    return dedupe(out)


def _push(out, seg) -> None:
    """Một đoạn chữ có ≥ 3 dấu cách liền nhau cũng là nhiều nhãn; chia khung theo tỉ lệ ký tự."""
    text, box, _size, (dx, dy) = seg
    vertical = abs(dy) > abs(dx)
    total = len(text)
    for m in re.finditer(r"\S+(?:\s{1,2}\S+)*", text):
        a, b = m.start() / total, m.end() / total
        if (dy if vertical else dx) < 0:  # chữ đọc từ dưới lên / từ phải sang: ký tự đầu nằm ở cuối khung
            a, b = 1 - b, 1 - a
        if vertical:
            bb = (box[0], box[1] + a * (box[3] - box[1]), box[2], box[1] + b * (box[3] - box[1]))
        else:
            bb = (box[0] + a * (box[2] - box[0]), box[1], box[0] + b * (box[2] - box[0]), box[3])
        out.append({"text": re.sub(r"\s+", " ", m.group()), "bbox": [round(v, 2) for v in bb], "src": "text"})


def shx_labels(page, matrix) -> list[dict]:
    """Chữ SHX của AutoCAD: trên giấy là nét, nhưng AutoCAD kèm nội dung trong chú thích ẩn."""
    from .paths import bbox, to_view

    out: list[dict] = []
    for a in page.annots() or ():
        info = a.info
        if (info.get("title") or "").strip().lower() != SHX_TITLE:
            continue
        text = re.sub(r"\s+", " ", info.get("content") or "").strip()
        if not text:
            continue
        x0, y0, x1, y1 = a.rect
        bb = bbox(to_view([(x0, y0), (x1, y1)], matrix))
        out.append({"text": text, "bbox": [round(v, 2) for v in bb], "src": "shx"})
    return dedupe(out)


def dedupe(items: list[dict]) -> list[dict]:
    """Chữ in đậm giả bằng cách vẽ hai lần chồng nhau chỉ được đếm một lần."""
    out: list[dict] = []
    seen: dict[str, list] = {}
    for it in items:
        b = it["bbox"]
        cx, cy, tol = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0.25 * min(b[2] - b[0], b[3] - b[1]) + 0.2
        near = seen.setdefault(it["text"], [])
        if any(abs(cx - x) <= tol and abs(cy - y) <= tol for x, y in near):
            continue
        near.append((cx, cy))
        out.append(it)
    return out
