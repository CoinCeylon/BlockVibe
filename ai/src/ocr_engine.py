"""Phase 4: local Tesseract OCR and page-level integration with Phase 3.
PDF bounding boxes use unrotated PyMuPDF points. Image boxes use pixels.
OCR confidence is a recognition score, not a calibrated field probability.
"""
from __future__ import annotations

import argparse
import json
import math
import os
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Literal

import cv2
import numpy as np
from PIL import Image, ImageOps
import pymupdf
import pytesseract
from pytesseract import Output

from .pdf_extractor import BBox, PDFExtractionError, PageExtraction, extract_pdf


class OCRError(Exception):
    """OCR input, rendering or recognition failed."""


@dataclass(frozen=True)
class OCRConfig:
    dpi: int = 300
    language: str = "eng"
    psm: int = 6
    preprocessing: Literal["gray", "otsu", "none"] = "gray"
    timeout: float = 30.0
    max_pixels: int = 25_000_000

    def __post_init__(self):
        if not 72 <= self.dpi <= 600 or self.psm not in (3, 4, 6, 11, 12):
            raise ValueError("Invalid DPI or page segmentation mode")
        if self.preprocessing not in ("gray", "otsu", "none"):
            raise ValueError("Invalid preprocessing mode")
        if not self.language or not math.isfinite(self.timeout) or self.timeout <= 0 or self.max_pixels < 1:
            raise ValueError("Invalid OCR settings")


@dataclass(frozen=True)
class OCRWord:
    text: str
    bbox_px: tuple[int, int, int, int]
    confidence: float  # 0..100, raw Tesseract word score
    block_no: int
    paragraph_no: int
    line_no: int
    word_no: int
    bbox_pt: BBox | None = None


@dataclass(frozen=True)
class OCRResult:
    text: str
    words: list[OCRWord]
    width_px: int
    height_px: int
    mean_confidence: float | None

    def to_dict(self):
        return asdict(self)


@dataclass(frozen=True)
class UnifiedPage:
    page_number: int
    source: Literal["native", "ocr", "native_fallback", "empty"]
    text: str
    native: PageExtraction
    ocr: OCRResult | None
    warnings: list[str]


@dataclass(frozen=True)
class UnifiedDocument:
    route: str  # original Phase 3 route
    pages: list[UnifiedPage]

    @property
    def full_text(self):
        return "\n\f\n".join(p.text for p in self.pages)

    @property
    def ocr_pages(self):
        return [p.page_number for p in self.pages if p.ocr is not None]

    def to_dict(self):
        return {**asdict(self), "full_text": self.full_text,
                "ocr_pages": self.ocr_pages, "page_count": len(self.pages)}


def _configure_tesseract():
    # Explicit override for deployment/Windows; otherwise use PATH.
    if os.environ.get("TESSERACT_CMD"):
        pytesseract.pytesseract.tesseract_cmd = os.environ["TESSERACT_CMD"]


def _check_pixels(width: int, height: int, limit: int):
    if width < 1 or height < 1 or width * height > limit:
        raise OCRError("Image dimensions exceed configured pixel limit")


def preprocess_image(image: Image.Image, config: OCRConfig) -> Image.Image:
    """Keep geometry unchanged; use a conservative grayscale baseline."""
    _check_pixels(image.width, image.height, config.max_pixels)
    # Composite transparency on white rather than turning it black.
    rgba = image.convert("RGBA")
    background = Image.new("RGBA", rgba.size, "white")
    rgb = Image.alpha_composite(background, rgba).convert("RGB")
    if config.preprocessing == "none":
        return rgb
    gray = cv2.cvtColor(np.asarray(rgb), cv2.COLOR_RGB2GRAY)
    if config.preprocessing == "otsu":
        gray = cv2.medianBlur(gray, 3)
        _, gray = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
    return Image.fromarray(gray)


def recognize_image(image: Image.Image, config: OCRConfig = OCRConfig(), *,
                    pixel_to_point: pymupdf.Matrix | None = None,
                    pixel_origin: tuple[int, int] = (0, 0)) -> OCRResult:
    """Recognize once using TSV; group words by Tesseract line identifiers."""
    prepared = preprocess_image(image, config)
    _configure_tesseract()
    try:
        data = pytesseract.image_to_data(
            prepared, lang=config.language,
            config=f"--oem 3 --psm {config.psm}",
            output_type=Output.DICT, timeout=config.timeout,
        )
    except (RuntimeError, OSError) as exc:
        raise OCRError(f"Tesseract failed: {exc}") from exc
    words = []
    lines: dict[tuple[int, int, int], list[str]] = {}
    for i, raw in enumerate(data["text"]):
        text = str(raw).strip()
        confidence = float(data["conf"][i])
        if not text or not math.isfinite(confidence) or not 0 <= confidence <= 100:
            continue
        x, y = int(data["left"][i]), int(data["top"][i])
        w, h = int(data["width"][i]), int(data["height"][i])
        if w <= 0 or h <= 0:
            continue
        box = (x, y, x + w, y + h)
        pt = None
        if pixel_to_point is not None:
            ox, oy = pixel_origin
            rect = pymupdf.Rect(x + ox, y + oy, x + w + ox, y + h + oy) * pixel_to_point
            pt = tuple(rect)
        block, paragraph, line, word = (int(data[k][i]) for k in
                                        ("block_num", "par_num", "line_num", "word_num"))
        words.append(OCRWord(text, box, confidence, block, paragraph, line, word, pt))
        lines.setdefault((block, paragraph, line), []).append(text)
    return OCRResult("\n".join(" ".join(v) for v in lines.values()), words,
                     prepared.width, prepared.height,
                     sum(w.confidence for w in words) / len(words) if words else None)


def ocr_image(source: str | Path | Image.Image, config: OCRConfig = OCRConfig()) -> OCRResult:
    """Standalone invoice image OCR. Boxes are in EXIF-oriented pixels."""
    try:
        if isinstance(source, Image.Image):
            _check_pixels(source.width, source.height, config.max_pixels)
            return recognize_image(ImageOps.exif_transpose(source), config)
        with Image.open(source) as image:
            _check_pixels(image.width, image.height, config.max_pixels)
            return recognize_image(ImageOps.exif_transpose(image), config)
    except OCRError:
        raise
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        raise OCRError(f"Unable to read image: {exc}") from exc


def _ocr_pdf_page(page: pymupdf.Page, config: OCRConfig) -> OCRResult:
    # Render as displayed (rotation included), then map boxes back to Phase 3's
    # unrotated coordinates. No alteration to the PDF is needed.
    scale = config.dpi / 72.0
    matrix = pymupdf.Matrix(scale, scale)
    pixel_rect = (page.rect * matrix).irect
    _check_pixels(pixel_rect.width, pixel_rect.height, config.max_pixels)
    pix = page.get_pixmap(matrix=matrix, colorspace=pymupdf.csRGB, alpha=False)
    _check_pixels(pix.width, pix.height, config.max_pixels)
    image = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    transform = (~matrix) * page.derotation_matrix
    return recognize_image(image, config, pixel_to_point=transform,
                           pixel_origin=(pix.x, pix.y))


def extract_document(source: str | Path | bytes, config: OCRConfig = OCRConfig(), *,
                     max_bytes: int = 20 * 1024 * 1024, max_pages: int = 50) -> UnifiedDocument:
    """Route native pages unchanged; OCR candidate pages once.

    Preserve both representations on hybrid pages; never concatenate duplicates.
    OCR failure raises OCRError rather than silently returning partial success.
    """
    if max_bytes < 1 or max_pages < 1:
        raise ValueError("Invalid PDF limits")
    try:
        if isinstance(source, bytes):
            data = source
        else:
            with Path(source).open("rb") as f:
                data = f.read(max_bytes + 1)
    except OSError as exc:
        raise PDFExtractionError("Unable to read PDF") from exc
    native = extract_pdf(data, max_bytes=max_bytes, max_pages=max_pages)
    pages = []
    try:
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            for p in native.pages:
                if p.route == "native":
                    pages.append(UnifiedPage(p.page_number, "native", p.text, p, None, []))
                    continue
                result = _ocr_pdf_page(doc[p.page_number - 1], config)
                warnings = []
                if p.text.strip():
                    warnings.append("native_and_ocr_available_review_if_disagree")
                if result.text.strip():
                    primary, text = "ocr", result.text
                elif p.text.strip():
                    primary, text = "native_fallback", p.text
                    warnings.append("ocr_returned_no_text")
                else:
                    primary, text = "empty", ""
                    warnings.append("no_text_recognized")
                pages.append(UnifiedPage(p.page_number, primary, text, p, result, warnings))
    except OCRError:
        raise
    except (RuntimeError, OSError, ValueError) as exc:
        raise OCRError(f"PDF OCR processing failed: {exc}") from exc
    return UnifiedDocument(native.route, pages)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--image", action="store_true", help="Process an invoice image instead of a PDF")
    parser.add_argument("--dpi", type=int, default=300)
    parser.add_argument("--psm", type=int, default=OCRConfig().psm)
    parser.add_argument("--preprocessing", choices=("gray", "otsu", "none"), default="gray")
    parser.add_argument("--text", action="store_true")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    try:
        config = OCRConfig(dpi=args.dpi, psm=args.psm, preprocessing=args.preprocessing)
        result = ocr_image(args.source, config) if args.image else extract_document(args.source, config)
    except (OCRError, PDFExtractionError, ValueError) as exc:
        parser.exit(1, f"Extraction failed: {exc}\n")
    if args.json:
        print(json.dumps(result.to_dict(), indent=2, ensure_ascii=True))
    elif args.image:
        print(f"Image: {result.width_px}x{result.height_px} | words={len(result.words)} | mean confidence={result.mean_confidence}")
        if args.text:
            print(result.text)
    else:
        print(f"Pages: {len(result.pages)} | Route: {result.route} | OCR pages: {result.ocr_pages}")
        for p in result.pages:
            conf = p.ocr.mean_confidence if p.ocr else None
            count = len(p.ocr.words) if p.ocr else len(p.native.words)
            print(f"Page {p.page_number}: {p.source} | words={count} | OCR confidence={conf} | warnings={p.warnings}")
        if args.text:
            print(result.full_text)


if __name__ == "__main__":
    main()
