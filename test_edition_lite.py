"""Bản Lite = sidecar không có OCR (BI-147) — hành vi phía api.py.

Khoá những điều sau, mỗi điều từng là một cách hỏng thầm lặng:
  * is_lite() đọc đúng hai nguồn (biến môi trường, file cờ trong bundle) và mặc định là FULL —
    quên đặt cờ phải ra bản Full, không bao giờ ngược lại;
  * /health báo ocr=false ở Lite, true ở Full (renderer/diagnostic dựa vào);
  * _get_ocr() ở Lite trả 501 NGAY, không dựng engine; ở Full không đổi gì (vẫn dùng engine đã dựng);
  * /compare ở Lite không bao giờ gọi _get_ocr (trang scan rơi về lớp chữ), ở Full thì có gọi;
  * tên file cờ trong sidecar.spec khớp LITE_FLAG_FILE — lệch tên = bản Lite build ra nhưng tự nhận là Full.

Plain runner (không pytest), in ASCII cho console cp1252.
"""

import asyncio
import base64
import contextlib
import os
import re
import sys
import tempfile
from pathlib import Path

import fitz  # PyMuPDF
from fastapi import HTTPException

import api
from src.utils import edition


def _run(coro):
    return asyncio.run(coro)


@contextlib.contextmanager
def _env(value):
    """Đặt/bỏ NABU_EDITION rồi trả lại nguyên trạng."""
    saved = os.environ.get("NABU_EDITION")
    if value is None:
        os.environ.pop("NABU_EDITION", None)
    else:
        os.environ["NABU_EDITION"] = value
    try:
        yield
    finally:
        if saved is None:
            os.environ.pop("NABU_EDITION", None)
        else:
            os.environ["NABU_EDITION"] = saved


@contextlib.contextmanager
def _meipass(path):
    had = hasattr(sys, "_MEIPASS")
    saved = getattr(sys, "_MEIPASS", None)
    sys._MEIPASS = path
    try:
        yield
    finally:
        if had:
            sys._MEIPASS = saved
        else:
            del sys._MEIPASS


# --------------------------------------------------------------------------- #
# is_lite()
# --------------------------------------------------------------------------- #
def test_default_is_full():
    with _env(None):
        assert edition.is_lite() is False


def test_env_lite_and_case_insensitive():
    for v in ("lite", "LITE", " Lite "):
        with _env(v):
            assert edition.is_lite() is True, v
    for v in ("full", "", "lite2", "0"):
        with _env(v):
            assert edition.is_lite() is False, v


def test_flag_file_in_bundle_means_lite():
    with tempfile.TemporaryDirectory() as d, _env(None):
        with _meipass(d):
            assert edition.is_lite() is False  # bundle không có cờ ⇒ Full
            Path(d, edition.LITE_FLAG_FILE).write_text("lite\n")
            assert edition.is_lite() is True


def test_spec_flag_name_matches_module():
    spec = Path(__file__).with_name("sidecar.spec").read_text(encoding="utf-8")
    assert re.search(r'"%s"\)\s+# name must equal LITE_FLAG_FILE' % re.escape(edition.LITE_FLAG_FILE), spec), (
        "sidecar.spec phai ghi file co ten dung bang LITE_FLAG_FILE"
    )


# --------------------------------------------------------------------------- #
# api.py
# --------------------------------------------------------------------------- #
def test_health_reports_ocr_flag():
    with _env("lite"):
        h = _run(api.health())
    assert h["status"] == "ok" and h["ocr"] is False
    with _env(None):
        h = _run(api.health())
    assert h["status"] == "ok" and h["ocr"] is True


def test_get_ocr_501_in_lite_and_never_builds_engine():
    built = []
    real = api.create_engine
    api.create_engine = lambda *a, **k: built.append(a) or object()
    saved = api.ocr_engine
    api.ocr_engine = None
    try:
        with _env("lite"):
            try:
                api._get_ocr()
                assert False, "expected 501"
            except HTTPException as e:
                assert e.status_code == 501 and "Lite" in e.detail
        assert built == [], "Lite must not even try to build an engine"
    finally:
        api.create_engine = real
        api.ocr_engine = saved


def test_get_ocr_unchanged_in_full():
    sentinel = object()
    saved = api.ocr_engine
    api.ocr_engine = sentinel
    try:
        with _env(None):
            assert api._get_ocr() is sentinel
    finally:
        api.ocr_engine = saved


def _scan_like_pdf_b64() -> str:
    """Một trang KHÔNG có lớp chữ — đúng thứ làm mode 'auto' đi gọi OCR."""
    doc = fitz.open()
    doc.new_page(width=200, height=200)
    b = base64.b64encode(doc.tobytes()).decode("ascii")
    doc.close()
    return b


def _compare_calls_to_ocr(edition_env):
    """Chạy /compare trên hai trang rỗng, đếm số lần _get_ocr được gọi."""
    calls = []

    def fake_get_ocr():
        calls.append(1)
        raise RuntimeError("no engine in this test")

    real = api._get_ocr
    api._get_ocr = fake_get_ocr
    try:
        pdf = _scan_like_pdf_b64()
        with _env(edition_env):
            r = _run(api.compare(api.CompareRequest(pdf_a_b64=pdf, pdf_b_b64=pdf, mode="auto")))
        assert r.success, getattr(r, "error", None)
    finally:
        api._get_ocr = real
    return len(calls)


def test_compare_lite_never_asks_for_ocr():
    assert _compare_calls_to_ocr("lite") == 0


def test_compare_full_still_asks_for_ocr_on_scans():
    # Đối chứng dương: nếu cái này = 0 thì test Lite ở trên chẳng chứng minh gì.
    assert _compare_calls_to_ocr(None) > 0


if __name__ == "__main__":
    for fn in (
        test_default_is_full,
        test_env_lite_and_case_insensitive,
        test_flag_file_in_bundle_means_lite,
        test_spec_flag_name_matches_module,
        test_health_reports_ocr_flag,
        test_get_ocr_501_in_lite_and_never_builds_engine,
        test_get_ocr_unchanged_in_full,
        test_compare_lite_never_asks_for_ocr,
        test_compare_full_still_asks_for_ocr_on_scans,
    ):
        fn()
        print(f"PASS {fn.__name__}")
    print("All edition-lite tests passed.")
