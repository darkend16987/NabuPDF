"""Xuất bảng đếm ra Excel / CSV. Ô số là SỐ THẬT (SUM chạy được), không phải chữ trông giống số.

Không dùng lại src/output/writer.py: nó ghi ``str(value)`` cho mọi ô.
Hàm này không tính số nào ngoài công thức tổng của Excel — số đếm do takeoff-core.js đưa sang.
"""

from __future__ import annotations

import csv
import io
import re
from typing import Any

_ILLEGAL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def _text(v: Any) -> str:
    return _ILLEGAL.sub("", str(v))


def _is_num(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def to_xlsx(tables: list[dict]) -> bytes:
    """``tables = [{name, header, rows, sum_col}]``. ``sum_col`` (chỉ số cột) thêm dòng tổng bằng =SUM().

    ``sum_cols`` = nhiều cột cùng có tổng (số lượng và m³); có nó thì ``sum_col`` không cần.
    """
    from openpyxl import Workbook
    from openpyxl.styles import Font
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    wb.remove(wb.active)
    bold = Font(bold=True)
    for t in tables:
        ws = wb.create_sheet(re.sub(r"[\[\]:*?/\\]", " ", _text(t["name"]))[:31] or "Sheet")
        rows = [t["header"], *t["rows"]]
        for r, row in enumerate(rows, 1):
            for c, v in enumerate(row, 1):
                cell = ws.cell(row=r, column=c)
                if _is_num(v):
                    cell.value = v
                elif v is not None and v != "":
                    cell.value = _text(v)
                    cell.data_type = "s"  # nhãn đọc từ bản vẽ bắt đầu bằng "=" phải ra CHỮ, không thành công thức
                if r == 1:
                    cell.font = bold
        cols = t.get("sum_cols") or ([t["sum_col"]] if t.get("sum_col") is not None else [])
        if cols and t["rows"]:
            r = len(rows) + 1
            ws.cell(row=r, column=1, value=_text(t.get("sum_label", "Tổng"))).font = bold
            for sc in cols:
                col = get_column_letter(sc + 1)
                ws.cell(row=r, column=sc + 1, value=f"=SUM({col}2:{col}{r - 1})").font = bold
        ws.freeze_panes = "A2"
        for c in range(1, len(t["header"]) + 1):
            longest = max((len(_text(row[c - 1])) for row in rows if c <= len(row) and row[c - 1] is not None), default=8)
            ws.column_dimensions[get_column_letter(c)].width = min(48, max(9, longest + 2))
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def to_csv(tables: list[dict], decimal: str = ".") -> bytes:
    """Bảng đầu, rồi (cách một dòng trống) các bảng có ``notes``. UTF-8 có BOM để Excel mở đúng tiếng Việt.

    Phần ghi chú nói trang nào chưa đếm, đang lọc mã gì: thiếu nó thì con số trong file bị hiểu sai.
    ``decimal``: Excel đọc CSV theo định dạng vùng của Windows; ở vùng Việt Nam "9.962" bị đọc thành 9962.
    """
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\r\n")
    rows = [tables[0]["header"], *tables[0]["rows"]]
    for t in tables[1:]:
        if t.get("notes") and t["rows"]:
            rows += [[], *t["rows"]]
    for row in rows:
        w.writerow([str(v).replace(".", decimal) if _is_num(v) else ("" if v is None else _csv_text(v)) for v in row])
    return buf.getvalue().encode("utf-8-sig")


def _csv_text(v: Any) -> str:
    s = _text(v)
    return "'" + s if s[:1] in ("=", "+", "-", "@") else s
