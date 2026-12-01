"""Phase 3 tests. Run from ai/ with python -m pytest."""
import json
from pathlib import Path

import pymupdf
import pytest

from src.pdf_extractor import PDFExtractionError, extract_pdf


TEXT = "Quotation QT-123: 50 desktop computers, total LKR 7,500,000.00."


def make_pdf(*kinds, rotation=0):
    """Build self-contained PDF fixtures in memory, without OCR or network."""
    with pymupdf.open() as reference:
        p = reference.new_page(width=400, height=500)
        p.insert_text((30, 70), TEXT, fontsize=10)
        png = p.get_pixmap().tobytes("png")
    with pymupdf.open() as doc:
        for kind in kinds:
            page = doc.new_page(width=400, height=500)
            if kind in ("native", "logo"):
                page.insert_text((30, 70), TEXT, fontsize=10)
            if kind in ("scan", "hybrid"):
                page.insert_image(page.rect, stream=png)
            if kind == "hybrid":
                page.insert_text((30, 110), TEXT, fontsize=10)
            if kind == "logo":
                page.insert_image(pymupdf.Rect(10, 10, 40, 40), stream=png)
            if kind == "sparse":
                page.insert_text((30, 70), "Page 1")
            page.set_rotation(rotation)
        return doc.tobytes()


def test_native_path_and_geometry(tmp_path):
    path = tmp_path / "quote.pdf"
    path.write_bytes(make_pdf("native"))
    result = extract_pdf(path)
    assert result.route == "digital"
    assert result.page_count == 1 and result.ocr_pages == []
    assert "7,500,000.00" in result.full_text
    p = result.pages[0]
    assert p.page_number == 1 and p.blocks and p.words
    assert all(w.bbox[0] < w.bbox[2] and w.bbox[1] < w.bbox[3] for w in p.words)
    assert p.image_count == 0
    assert json.loads(json.dumps(result.to_dict()))["route"] == "digital"


def test_image_only_bytes():
    result = extract_pdf(make_pdf("scan"))
    p = result.pages[0]
    assert result.route == "ocr_required" and result.ocr_pages == [1]
    assert not p.text.strip() and p.image_count >= 1
    assert p.largest_image_coverage > 0.95


def test_mixed_pages_preserve_native_text():
    result = extract_pdf(make_pdf("native", "scan", "native"))
    assert result.route == "mixed" and result.ocr_pages == [2]
    assert [p.page_number for p in result.pages] == [1, 2, 3]
    assert result.full_text.count("QT-123") == 2
    assert result.full_text.count("\f") == 2


def test_hybrid_page_not_mistaken_for_digital():
    result = extract_pdf(make_pdf("hybrid"))
    assert result.ocr_pages == [1]
    assert result.pages[0].reason == "large_image_with_native_text"
    assert "QT-123" in result.full_text


def test_small_logo_does_not_trigger_ocr():
    result = extract_pdf(make_pdf("logo"))
    assert result.route == "digital" and result.pages[0].image_count == 1


@pytest.mark.parametrize("kind", ["blank", "sparse"])
def test_blank_or_sparse_is_candidate(kind):
    assert extract_pdf(make_pdf(kind)).ocr_pages == [1]


def test_rotation_uses_unrotated_coordinates():
    p = extract_pdf(make_pdf("scan", rotation=90)).pages[0]
    assert p.rotation == 90
    assert (p.width_pt, p.height_pt) == (400, 500)
    assert p.largest_image_coverage > 0.95


@pytest.mark.parametrize("data", [b"", b"not a PDF"])
def test_invalid_bytes(data):
    with pytest.raises(PDFExtractionError):
        extract_pdf(data)


def test_non_pdf_image_rejected():
    with pymupdf.open(stream=make_pdf("native"), filetype="pdf") as doc:
        png = doc[0].get_pixmap().tobytes("png")
    with pytest.raises(PDFExtractionError):
        extract_pdf(png)


def test_missing_path(tmp_path):
    with pytest.raises(PDFExtractionError):
        extract_pdf(tmp_path / "missing.pdf")


def test_size_and_page_limits():
    with pytest.raises(PDFExtractionError, match="size limit"):
        extract_pdf(make_pdf("native"), max_bytes=100)
    with pytest.raises(PDFExtractionError, match="page count"):
        extract_pdf(make_pdf("native", "scan"), max_pages=1)


def test_password_protected_pdf():
    with pymupdf.open(stream=make_pdf("native"), filetype="pdf") as doc:
        data = doc.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256,
                          owner_pw="owner-secret", user_pw="user-secret")
    with pytest.raises(PDFExtractionError, match="Password-protected"):
        extract_pdf(data)


BASE = Path(__file__).resolve().parents[1] / "datasets"


def test_local_demo_documents():
    paths = [BASE / "demo" / f"supplier_{letter}.pdf" for letter in "abc"]
    if not all(p.is_file() for p in paths):
        pytest.skip("Local demo PDFs not installed")
    for path, price, ram in zip(paths, ["7,500,000.00", "7,200,000.00", "7,350,000.00"], [16, 8, 16]):
        result = extract_pdf(path)
        assert result.route == "digital"
        assert price in result.full_text and f"{ram} GB" in result.full_text


def test_local_scanned_documents():
    paths = [BASE / "synthetic" / f"qt_{n:03d}_scanned.pdf" for n in range(12, 17)]
    if not all(p.is_file() for p in paths):
        pytest.skip("Local scanned PDFs not installed")
    for path in paths:
        result = extract_pdf(path)
        assert result.route == "ocr_required" and result.ocr_pages == [1]
        assert not result.full_text.strip() and result.pages[0].image_count > 0
