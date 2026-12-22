"""Nhãn là NÉT: phần mềm CAD xuất chữ thành hình tô đặc, PDF không còn chữ nào để đọc.

Hai bước, tách nhau để fitz không rời luồng chính (xem src/offload.py):
  1. ``glyphs`` + ``group_labels``: nhặt các hình tô đặc cỡ chữ cái, gom thành nhãn (ngang trước, dọc sau);
  2. ``render_label``: vẽ lại TỪ CHÍNH CÁC HÌNH ĐÓ (không chụp trang), nên trục, đường kích thước chạy ngang
     qua chữ không lọt vào ảnh đưa cho OCR, và bộ nhớ không phụ thuộc khổ giấy.
"""

from __future__ import annotations

from .paths import bbox, subpaths, to_view

GLYPH_MIN, GLYPH_MAX = 1.0, 16.0   # pt — cạnh dài của một chữ cái
TOUCH = 0.03                       # pt — hai mảnh gần hơn mức này là cùng một chữ cái
LABEL_MAX_LONG = 95.0              # pt — dài hơn là câu ghi chú, không phải nhãn cấu kiện
LABEL_MIN_SHORT = 2.4              # pt — thấp hơn không đọc nổi
MAX_LABELS = 1500                  # trần OCR cho một trang; chạm trần thì báo rõ


def glyphs(drawings, matrix) -> list[tuple[tuple, list]]:
    """``[(khung, [đường con…])]`` — mỗi phần tử là MỘT chữ cái, hệ trang hiển thị, đã bỏ hình vẽ trùng.

    Trình in PDF hay cắt một chữ cái thành nhiều mảnh tô riêng, có mảnh chỉ là tam giác hoặc nhỏ hơn 1 pt.
    Vì vậy phải GHÉP các mảnh chạm nhau thành chữ trước đã: lọc theo từng mảnh làm chữ 3 khuyết nét (OCR đọc
    ra 5), và làm chữ dọc bị gom nhầm từng con số một thành "nhãn ngang".
    """
    pieces, seen = [], set()
    for d in drawings:
        fill = d.get("fill")
        # Nhãn màu (đỏ, xanh, xám) vẫn là nhãn. Chỉ bỏ màu gần trắng: đó là nền che dưới chữ.
        if "f" not in d.get("type", "") or not fill or min(fill) > 0.85 or len(d.get("items", ())) > 400:
            continue
        x0, y0, x1, y1 = d["rect"]
        if max(x1 - x0, y1 - y0) >= GLYPH_MAX:
            continue
        subs = [to_view(p, matrix) for p, _ in subpaths(d)]
        if not subs:
            continue
        b = bbox([q for s in subs for q in s])
        key = tuple(round(v, 1) for v in b) + (sum(len(s) for s in subs),)
        if key in seen:
            continue
        seen.add(key)
        pieces.append((b, subs, tuple(round(v, 2) for v in fill)))

    # Chỉ ghép mảnh CÙNG màu: nền xám dưới chữ đen không phải là một phần của chữ.
    by_colour: dict[tuple, list[int]] = {}
    for i, p in enumerate(pieces):
        by_colour.setdefault(p[2], []).append(i)
    letters = [[ids[k] for k in g] for ids in by_colour.values() for g in _touching([pieces[i][0] for i in ids])]

    out = []
    for group in letters:
        subs = [s for i in group for s in pieces[i][1]]
        b = bbox([p for i in group for p in ((pieces[i][0][0], pieces[i][0][1]), (pieces[i][0][2], pieces[i][0][3]))])
        size = max(b[2] - b[0], b[3] - b[1])
        if not GLYPH_MIN < size < GLYPH_MAX:
            continue
        if len(subs) <= 2 and all(len(s) == 3 for s in subs):  # một hai tam giác trơ trọi = đầu mũi tên
            continue
        out.append((b, subs))
    return out


def _touching(boxes) -> list[list[int]]:
    """Gom chỉ số các khung chạm hoặc chồng nhau (quét theo x, union-find)."""
    root = list(range(len(boxes)))

    def find(i):
        while root[i] != i:
            root[i] = root[root[i]]
            i = root[i]
        return i

    live: list[int] = []
    for i in sorted(range(len(boxes)), key=lambda k: boxes[k][0]):
        b = boxes[i]
        live = [j for j in live if boxes[j][2] >= b[0] - TOUCH]
        for j in live:
            if boxes[j][1] <= b[3] + TOUCH and b[1] <= boxes[j][3] + TOUCH:
                root[find(i)] = find(j)
        live.append(i)
    groups: dict[int, list[int]] = {}
    for i in range(len(boxes)):
        groups.setdefault(find(i), []).append(i)
    return list(groups.values())


def _axis(b, rot):
    """(đầu, cuối, trên, dưới) theo chiều đọc; rot=1 là chữ dọc đọc từ dưới lên."""
    return (b[0], b[2], b[1], b[3]) if not rot else (-b[3], -b[1], b[0], b[2])


def _runs(gs, rot):
    order = sorted(range(len(gs)), key=lambda i: _axis(gs[i][0], rot)[0])
    used, runs = set(), []
    for n, i in enumerate(order):
        if i in used:
            continue
        run, c = [i], list(_axis(gs[i][0], rot))
        first_h = c[3] - c[2]
        for j in order[n + 1:]:
            if j in used:
                continue
            b = _axis(gs[j][0], rot)
            h, hb = c[3] - c[2], b[3] - b[2]
            if b[0] - c[1] > max(3.2, 0.55 * h):
                break
            overlap = min(b[3], c[3]) - max(b[2], c[2])
            if overlap >= 0.5 * min(hb, h) and max(hb, first_h) < 2.4 * h and b[1] > c[1] - 0.2:
                run.append(j)
                c = [c[0], max(c[1], b[1]), min(c[2], b[2]), max(c[3], b[3])]
        long_, short = c[1] - c[0], c[3] - c[2]
        # 2 chữ cái (P1, C7) dễ lẫn với hatch nên phải cao gần bằng nhau; từ 3 trở lên thì chỉ cần thành hàng.
        if len(run) == 2:
            hs = [_axis(gs[k][0], rot) for k in run]
            hs = [a[3] - a[2] for a in hs]
            good = min(hs) > 0.8 * max(hs) and 0.9 * short < long_ < 3 * short
        else:
            good = len(run) >= 3 and long_ > 1.25 * short
        if good and short < GLYPH_MAX:
            runs.append(run)
            used.update(run)
    return runs, used


def group_labels(gs) -> list[dict]:
    """Gom chữ cái thành nhãn: ``[{bbox, rot, glyphs}]``."""
    horiz, used = _runs(gs, 0)
    rest = [g for i, g in enumerate(gs) if i not in used]
    vert, _ = _runs(rest, 1)
    out = []
    for rot, src, runs in ((0, gs, horiz), (1, rest, vert)):
        for run in runs:
            members = [src[i] for i in run]
            b = bbox([p for m in members for p in ((m[0][0], m[0][1]), (m[0][2], m[0][3]))])
            long_, short = max(b[2] - b[0], b[3] - b[1]), min(b[2] - b[0], b[3] - b[1])
            if long_ < LABEL_MAX_LONG and short > LABEL_MIN_SHORT:
                out.append({"bbox": [round(v, 2) for v in b], "rot": rot, "glyphs": members})
    return out


def render_label(label: dict, height: int = 44, pad: int = 9):
    """Ảnh PIL nền trắng chữ đen, luôn nằm ngang. Không chạm fitz — gọi được từ luồng OCR."""
    import cv2
    import numpy as np
    from PIL import Image

    x0, y0, x1, y1 = label["bbox"]
    rot = label["rot"]
    w, h = (x1 - x0, y1 - y0) if not rot else (y1 - y0, x1 - x0)
    k = height / max(h, 0.1)
    img = np.full((height + 2 * pad, int(w * k) + 2 * pad), 255, np.uint8)
    for _b, subs in label["glyphs"]:
        polys = []
        for s in subs:
            pts = [(x - x0, y - y0) if not rot else (y1 - y, x - x0) for x, y in s]
            polys.append(np.round((np.array(pts) * k + pad) * 16).astype(np.int32))
        cv2.fillPoly(img, polys, 0, lineType=cv2.LINE_AA, shift=4)  # chẵn-lẻ: lỗ chữ 0, A, D giữ nguyên
    return Image.fromarray(img).convert("RGB")


def read_labels(engine, images) -> tuple[list[str], list[float]]:
    """Đọc một mẻ ảnh. Trả (chữ, độ tin 0..1); engine không cho độ tin thì trả 0 (= luôn phải xem lại)."""
    # App chạy AutoOCREngine: bộ nhận dạng nằm sau `.engine`. Bỏ sót lớp bọc này thì vẫn ra chữ, nhưng độ tin
    # luôn bằng 0 và MỌI nhãn đều bị đưa vào danh sách phải xem lại.
    for e in (engine, getattr(engine, "engine", None)):
        predictor = getattr(getattr(e, "_recognizer", e), "predictor", None)
        if hasattr(predictor, "predict_batch"):
            texts, probs = predictor.predict_batch(images, return_prob=True)
            return [t.strip() for t in texts], [round(float(p), 3) if p == p else 0.0 for p in probs]
    return [(engine.recognize(im) or "").strip() for im in images], [0.0] * len(images)
