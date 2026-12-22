"""Sidecar Lite chạy được khi TOÀN BỘ thư viện OCR vắng mặt (BI-147).

Đây là bằng chứng thay cho việc build 30 phút: bundle Lite bỏ torch / vietocr / rapidocr / onnxruntime /
skimage / scipy / sklearn ... — nếu có đường nào của sidecar (ngoài OCR) vẫn `import` một trong số đó, bản
Lite đóng gói sẽ hỏng ở runtime mà không test nào thấy. Ở đây ta CHẶN chúng ở sys.meta_path (nên import ra
ImportError y như khi chúng không có trong bundle), rồi chạy những đường mà Lite hứa:
import api, /health, /compare (text và scan), compare bản vẽ (cv2), xuất Office (docx / openpyxl), Gemini SDK.

Cách chạy: file này tự chạy lại mình trong một tiến trình con có bộ chặn (đối số --child), vì chặn phải có
hiệu lực TRƯỚC mọi import — tiến trình cha (run_tests.py) không bị ảnh hưởng.

Đối chứng dương: ngay trong tiến trình con, `import torch` PHẢI ra ImportError — nếu không thì bộ chặn hỏng
và "xanh" ở đây không có nghĩa gì.
"""

import os
import subprocess
import sys

# Mọi thứ chỉ engine OCR (src/ocr/engine.py) cần — khớp OCR_ONLY_PACKAGES + LITE_EXTRA_EXCLUDES trong sidecar.spec.
BLOCKED = (
    "torch", "torchvision", "vietocr", "rapidocr", "onnxruntime",
    "shapely", "pyclipper", "skimage", "scipy",
    "sklearn", "albumentations", "imgaug", "pandas",
    "paddle", "paddleocr", "paddlex",
)


def child() -> None:
    class _Block:
        """Finder đặt đầu sys.meta_path: từ chối mọi module thuộc BLOCKED, kể cả submodule."""

        def find_spec(self, name, path=None, target=None):
            if name.split(".")[0] in BLOCKED:
                raise ImportError(f"blocked for the Lite test: {name}")
            return None

    sys.meta_path.insert(0, _Block())

    # Đối chứng dương trước hết.
    try:
        import torch  # noqa: F401
        raise SystemExit("blocker is not working: torch imported")
    except ImportError:
        pass

    import asyncio
    import base64

    import fitz

    import api  # nạp toàn bộ sidecar — phải qua được khi thiếu thư viện OCR

    def run(coro):
        return asyncio.run(coro)

    assert run(api.health())["ocr"] is False

    # /compare: một trang có chữ + một trang rỗng (kiểu scan), cả ba chế độ không được nổ.
    def pdf(text):
        d = fitz.open()
        p = d.new_page(width=300, height=300)
        if text:
            p.insert_text((40, 60), text)
        b = base64.b64encode(d.tobytes()).decode("ascii")
        d.close()
        return b

    for mode in ("text", "auto", "ocr"):
        r = run(api.compare(api.CompareRequest(pdf_a_b64=pdf("hello world"), pdf_b_b64=pdf("hello there"), mode=mode)))
        assert r.success, (mode, getattr(r, "error", None))
        r = run(api.compare(api.CompareRequest(pdf_a_b64=pdf(None), pdf_b_b64=pdf(None), mode=mode)))
        assert r.success, (mode, "scan", getattr(r, "error", None))

    # Đếm cấu kiện (BI-151): cả hai cách quét và xuất Excel phải chạy khi không có thư viện OCR.
    class _Req:
        def __init__(self, data):
            self.data = data

        async def body(self):
            return self.data

        async def is_disconnected(self):
            return False

    d = fitz.open()
    p = d.new_page(width=300, height=300)
    p.insert_text((40, 60), "C-1 (22x40)")
    p.draw_rect(fitz.Rect(40, 80, 48, 95))
    raw = d.tobytes()
    r = run(api.takeoff_scan_bin(_Req(raw), page=1, what="labels"))
    assert [f["text"] for f in r["labels"]] == ["C-1 (22x40)"], r
    assert len(run(api.takeoff_scan_bin(_Req(raw), page=1, what="shapes"))["shapes"]) == 1
    table = {"name": "A", "header": ["x"], "rows": [[1]], "sum_col": 0}
    assert run(api.takeoff_export(api.TakeoffExportRequest(fmt="xlsx", tables=[table]))).body[:2] == b"PK"

    # Các thư viện Lite GIỮ phải nạp được: cv2 (so sánh bản vẽ), docx + openpyxl (xuất Office), Gemini SDK, font.
    import cv2  # noqa: F401
    import numpy  # noqa: F401
    import src.compare.drawing  # noqa: F401
    import src.output.pdf_office  # noqa: F401
    import google.genai  # noqa: F401
    import matplotlib  # noqa: F401
    from src.pdf import fonts  # noqa: F401

    # Không module bị chặn nào lọt vào sys.modules (kể cả bằng đường gián tiếp đã bị nuốt ImportError).
    leaked = sorted(m for m in sys.modules if m.split(".")[0] in BLOCKED)
    assert not leaked, f"blocked modules were imported: {leaked[:10]}"

    print("child ok")


def main() -> int:
    env = dict(os.environ, NABU_EDITION="lite")
    proc = subprocess.run([sys.executable, __file__, "--child"], env=env, capture_output=True, text=True)
    out = (proc.stdout + proc.stderr).strip()
    if proc.returncode != 0 or "child ok" not in proc.stdout:
        print(out[-3000:])
        print("FAIL: Lite sidecar needs a library the Lite bundle does not ship")
        return 1
    print("PASS Lite sidecar runs with every OCR library blocked")
    return 0


if __name__ == "__main__":
    if "--child" in sys.argv:
        child()
    else:
        raise SystemExit(main())
