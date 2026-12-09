"""Bản phát hành của sidecar: "full" (có OCR) hay "lite" (không OCR) — BI-147.

Bản Lite đóng gói KHÔNG có torch / vietocr / rapidocr / onnxruntime / model VietOCR (~750 MB). Module này là
chỗ DUY NHẤT trả lời "bản này có OCR không" — api.py hỏi ở đây, không tự suy ra.

Vì sao cờ tường minh chứ không dò xem thư viện có import được không (``find_spec("rapidocr")``):
dò thì một lần PyInstaller đổi cách tìm module, hoặc một bản Full lỡ thiếu thư viện, sẽ âm thầm TẮT OCR
của bản Full — đúng cái hỏng đắt nhất, và không test nào thấy. Cờ tường minh thì sai hướng an toàn:
quên đặt cờ ⇒ vẫn là Full, và đường cũ (``_get_ocr`` → 503 nếu engine không dựng được) vẫn nguyên.

Hai nơi đặt cờ:
  * ``sidecar.spec`` khi build với ``NABU_EDITION=lite`` ghi file ``edition-lite`` vào gốc bundle;
  * biến môi trường ``NABU_EDITION=lite`` (probe / dev — main.js chuyển nguyên process.env cho sidecar).
"""

from __future__ import annotations

import os
import sys

# Tên file cờ do sidecar.spec thả vào gốc bundle (sys._MEIPASS). Đổi tên ở đây PHẢI đổi cả trong sidecar.spec.
LITE_FLAG_FILE = "edition-lite"


def is_lite() -> bool:
    """True nếu đây là bản Lite (không có OCR). Đọc mỗi lần gọi — rẻ, và test đổi env được."""
    if os.environ.get("NABU_EDITION", "").strip().lower() == "lite":
        return True
    base = getattr(sys, "_MEIPASS", None)  # chỉ có khi chạy từ bản PyInstaller
    return bool(base) and os.path.isfile(os.path.join(base, LITE_FLAG_FILE))
