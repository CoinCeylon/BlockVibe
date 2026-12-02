"""Phase 4 tests: deterministic routing/geometry plus real Tesseract fixtures."""
import json
from pathlib import Path

import numpy as np
from PIL import Image
import pymupdf
import pytest
import pytesseract

from src import ocr_engine as o
from src.pdf_extractor import PDFExtractionError
from scripts.evaluate_ocr import error_counts, select_split

ROOT = Path(__file__).resolve().parents[1]
TEXT = "Quotation QT-123: 50 desktop computers, total LKR 7,500,000.00."


def fixture_pdf(*kinds, rotation=0):
    with pymupdf.open() as ref:
        p = ref.new_page(width=500, height=600)
        p.insert_text((30, 70), TEXT, fontsize=13)
        png = p.get_pixmap(dpi=180).tobytes("png")
    with pymupdf.open() as doc:
        for kind in kinds:
            p = doc.new_page(width=500, height=600)
            if kind in ("scan", "hybrid"):
                p.insert_image(p.rect, stream=png)
            if kind in ("native", "hybrid"):
                p.insert_text((30, 120), TEXT, fontsize=13)
            p.set_rotation(rotation)
        return doc.tobytes()


def mock_tsv(monkeypatch, empty=False):
    data = dict(text=["", "QT-123", "50"], conf=[-1, 92, 88], left=[0, 30, 100],
                top=[0, 40, 40], width=[0, 50, 20], height=[0, 20, 20],
                block_num=[0, 1, 1], par_num=[0, 1, 1], line_num=[0, 1, 1], word_num=[0, 1, 2])
    if empty:
        data = {k: v[:1] for k, v in data.items()}
    monkeypatch.setattr(o.pytesseract, "image_to_data", lambda *a, **kw: data)


def test_preprocessing_geometry_and_otsu():
    image = Image.new("RGBA", (100, 80), (0, 0, 0, 0))
    gray = o.preprocess_image(image, o.OCRConfig())
    assert gray.mode == "L" and gray.size == image.size and gray.getpixel((0, 0)) == 255
    result = o.preprocess_image(image, o.OCRConfig(preprocessing="otsu"))
    assert set(np.unique(result)) <= {0, 255}


def test_tsv_words_confidence_and_json(monkeypatch):
    mock_tsv(monkeypatch)
    r = o.recognize_image(Image.new("RGB", (200, 100)))
    assert r.text == "QT-123 50" and r.mean_confidence == 90
    assert r.words[0].bbox_px == (30, 40, 80, 60)
    assert r.words[0].bbox_pt is None
    assert json.loads(json.dumps(r.to_dict()))["text"] == r.text


def test_native_never_calls_tesseract(monkeypatch):
    def fail(*args, **kwargs):
        pytest.fail("Native page must not invoke OCR")
    monkeypatch.setattr(o.pytesseract, "image_to_data", fail)
    result = o.extract_document(fixture_pdf("native"))
    assert result.ocr_pages == [] and result.pages[0].source == "native"
    assert "7,500,000.00" in result.full_text


def test_mixed_pages(monkeypatch):
    mock_tsv(monkeypatch)
    r = o.extract_document(fixture_pdf("native", "scan", "native"), o.OCRConfig(dpi=144))
    assert r.route == "mixed" and r.ocr_pages == [2]
    assert [p.source for p in r.pages] == ["native", "ocr", "native"]
    assert r.full_text.count("\f") == 2
    assert r.pages[1].ocr.words[0].bbox_pt == pytest.approx((15, 20, 40, 30))


def test_rotated_coordinates(monkeypatch):
    mock_tsv(monkeypatch)
    r = o.extract_document(fixture_pdf("scan", rotation=90), o.OCRConfig(dpi=144))
    box = r.pages[0].ocr.words[0].bbox_pt
    # displayed 600 x 500 pt; derotate to original 500 x 600 pt
    assert box == pytest.approx((20, 560, 30, 585))


def test_hybrid_preserves_both_without_concatenating(monkeypatch):
    mock_tsv(monkeypatch)
    p = o.extract_document(fixture_pdf("hybrid")).pages[0]
    assert p.source == "ocr" and p.text == "QT-123 50"
    assert TEXT in p.native.text and p.warnings


def test_empty_ocr_fallback(monkeypatch):
    mock_tsv(monkeypatch, empty=True)
    p = o.extract_document(fixture_pdf("hybrid")).pages[0]
    assert p.source == "native_fallback" and TEXT in p.text
    assert p.ocr.mean_confidence is None


def test_blank_page_explicit_empty(monkeypatch):
    mock_tsv(monkeypatch, empty=True)
    p = o.extract_document(fixture_pdf("blank")).pages[0]
    assert p.source == "empty" and p.warnings == ["no_text_recognized"]


def test_timeout_not_silent(monkeypatch):
    def fail(*args, **kwargs):
        raise RuntimeError("Tesseract process timeout")
    monkeypatch.setattr(o.pytesseract, "image_to_data", fail)
    with pytest.raises(o.OCRError, match="timeout"):
        o.extract_document(fixture_pdf("scan"))


def test_pixel_limit_and_invalid_input():
    with pytest.raises(o.OCRError, match="pixel limit"):
        o.extract_document(fixture_pdf("scan"), o.OCRConfig(max_pixels=100))
    with pytest.raises(PDFExtractionError):
        o.extract_document(b"bad pdf")


def test_metric_and_disjoint_splits():
    assert error_counts("ABC DEF", "ABC DE") == dict(char_errors=1, ref_chars=7, word_errors=1, ref_words=2)
    assert error_counts("ABC\n DEF", "ABC DEF")["char_errors"] == 0
    paths = [Path(f"{i}.jpg") for i in range(100)]
    a, b, c = [set(select_split(paths, s)) for s in ("dev", "validation", "test")]
    assert (len(a), len(b), len(c)) == (60, 20, 20) and not (a & b or a & c or b & c)


def test_real_tesseract_and_five_scans():
    # Intentionally fail, not skip, if the executable or English data are missing.
    o._configure_tesseract()
    assert "eng" in pytesseract.get_languages()
    paths = sorted((ROOT / "datasets/synthetic").glob("*_scanned.pdf"))
    assert len(paths) == 5, "Generate the five Phase 2 scanned quotations first"
    for path in paths:
        result = o.extract_document(path)
        assert result.ocr_pages == [1] and result.pages[0].source == "ocr"
        page = result.pages[0]
        assert len(page.ocr.words) > 25 and "LKR" in page.text
        assert page.ocr.mean_confidence is not None
        assert all(w.bbox_pt is not None for w in page.ocr.words)
