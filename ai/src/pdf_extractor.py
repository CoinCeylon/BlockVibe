"""Phase 3: native PDF extraction and page-level OCR routing.
Coordinates are unrotated PyMuPDF points, origin top-left. No OCR is run here.
"""
from __future__ import annotations

import argparse
import json
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Literal

import pymupdf


class PDFExtractionError(Exception):
    """A document could not be accepted or extracted."""


BBox = tuple[float, float, float, float]
PageRoute = Literal["native", "ocr_required"]
DocumentRoute = Literal["digital", "mixed", "ocr_required"]


@dataclass(frozen=True)
class TextBlock:
    bbox: BBox
    text: str
    block_no: int


@dataclass(frozen=True)
class Word:
    bbox: BBox
    text: str
    block_no: int
    line_no: int
    word_no: int


@dataclass(frozen=True)
class PageExtraction:
    page_number: int  # 1-based; use page_number - 1 to load the PDF page
    width_pt: float
    height_pt: float
    rotation: int
    text: str
    blocks: list[TextBlock]
    words: list[Word]
    alphanumeric_count: int
    image_count: int
    largest_image_coverage: float
    route: PageRoute
    reason: str


@dataclass(frozen=True)
class PDFExtraction:
    page_count: int
    pages: list[PageExtraction]
    route: DocumentRoute
    is_repaired: bool

    @property
    def full_text(self) -> str:
        """Native text only, with form-feed separators between pages."""
        return "\n\f\n".join(page.text for page in self.pages)

    @property
    def ocr_pages(self) -> list[int]:
        return [p.page_number for p in self.pages if p.route == "ocr_required"]

    def to_dict(self) -> dict:
        return {**asdict(self), "full_text": self.full_text, "ocr_pages": self.ocr_pages}


def _bbox(values) -> BBox:
    return (float(values[0]), float(values[1]), float(values[2]), float(values[3]))


def _extract_page(page: pymupdf.Page, min_chars: int, image_threshold: float) -> PageExtraction:
    # Reuse one TextPage, without image pixels, across three representations.
    textpage = page.get_textpage(flags=pymupdf.TEXTFLAGS_TEXT)
    text = page.get_text("text", textpage=textpage, sort=True)
    blocks = [
        TextBlock(_bbox(b), b[4], b[5])
        for b in page.get_text("blocks", textpage=textpage, sort=True)
        if b[6] == 0
    ]
    words = [
        Word(_bbox(w), w[4], w[5], w[6], w[7])
        for w in page.get_text("words", textpage=textpage, sort=True)
    ]
    # Text and image boxes are unrotated; page.rect reflects rotation.
    rect = page.rect * page.derotation_matrix
    area = rect.get_area()
    images = page.get_image_info()
    coverage = max(
        ((pymupdf.Rect(i["bbox"]) & rect).get_area() / area for i in images),
        default=0.0,
    ) if area > 0 else 0.0
    coverage = min(1.0, max(0.0, coverage))
    count = sum(ch.isalnum() for ch in text)
    if count == 0:
        route, reason = "ocr_required", "no_alphanumeric_text"
    elif coverage >= image_threshold:
        route, reason = "ocr_required", "large_image_with_native_text"
    elif count < min_chars:
        route, reason = "ocr_required", "sparse_native_text"
    else:
        route, reason = "native", "sufficient_native_text"
    return PageExtraction(
        page_number=page.number + 1,
        width_pt=rect.width, height_pt=rect.height, rotation=page.rotation,
        text=text, blocks=blocks, words=words, alphanumeric_count=count,
        image_count=len(images), largest_image_coverage=coverage,
        route=route, reason=reason,
    )


def extract_pdf(
    source: str | Path | bytes,
    *,
    max_bytes: int = 20 * 1024 * 1024,
    max_pages: int = 50,
    min_chars: int = 40,
    image_threshold: float = 0.5,
) -> PDFExtraction:
    """Accept a PDF path or uploaded bytes; preserve native text and page geometry.

    Routing is conservative and heuristic. An OCR candidate is not proof of a
    scanned page: it may be blank, contain vector outlines, or have sparse text.
    Limits are initial MVP policy, not protection against every malicious PDF.
    """
    if max_bytes < 1 or max_pages < 1 or min_chars < 1 or not 0 < image_threshold <= 1:
        raise ValueError("Invalid extractor settings")
    try:
        if isinstance(source, bytes):
            data = source
        else:
            # Read at most one byte above the limit rather than the entire file.
            with Path(source).open("rb") as file:
                data = file.read(max_bytes + 1)
        if not data:
            raise PDFExtractionError("Empty PDF input")
        if len(data) > max_bytes:
            raise PDFExtractionError("PDF exceeds configured size limit")
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            if not doc.is_pdf:
                raise PDFExtractionError("Input is not a PDF")
            if doc.needs_pass:
                raise PDFExtractionError("Password-protected PDFs are unsupported")
            if not 1 <= doc.page_count <= max_pages:
                raise PDFExtractionError("PDF page count is outside the allowed range")
            pages = [_extract_page(page, min_chars, image_threshold) for page in doc]
            repaired = bool(doc.is_repaired)
    except PDFExtractionError:
        raise
    except (OSError, RuntimeError, ValueError) as exc:
        raise PDFExtractionError("Unable to read or extract PDF") from exc
    candidates = sum(p.route == "ocr_required" for p in pages)
    route: DocumentRoute = (
        "digital" if candidates == 0 else "ocr_required" if candidates == len(pages) else "mixed"
    )
    return PDFExtraction(len(pages), pages, route, repaired)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--text", action="store_true", help="Print native text as well")
    mode.add_argument("--json", action="store_true", help="Print detailed JSON")
    args = parser.parse_args()
    try:
        result = extract_pdf(args.pdf)
    except PDFExtractionError as exc:
        parser.exit(1, f"PDF extraction failed: {exc}\n")
    if args.json:
        print(json.dumps(result.to_dict(), indent=2, ensure_ascii=True))
        return
    print(f"Pages: {result.page_count} | Route: {result.route} | Repaired: {result.is_repaired}")
    for page in result.pages:
        print(f"Page {page.page_number}: {page.route} | {page.reason} | "
              f"chars={page.alphanumeric_count} | words={len(page.words)} | "
              f"images={page.image_count} | coverage={page.largest_image_coverage:.1%}")
    print(f"OCR pages: {result.ocr_pages}")
    if args.text:
        print(result.full_text)


if __name__ == "__main__":
    main()
