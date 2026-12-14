"""Phase 6 orchestration: PDF -> structured extraction -> validation."""
from __future__ import annotations
import argparse
from datetime import date
from pathlib import Path
from uuid import UUID
from .ai_extractor import extract_quotation
from .ocr_engine import OCRConfig, OCRError
from .pdf_extractor import PDFExtractionError
from .schemas import QuotationExtractionResponse, ValidationErrorDetail
from .validator import validate_quotation


def process_quotation(source: str | Path | bytes, quotation_id: UUID, tender_id: UUID,
                      config: OCRConfig = OCRConfig(), *, as_of: date | None = None) -> QuotationExtractionResponse:
    try:
        result = extract_quotation(source, quotation_id, tender_id, config=config)
    except (PDFExtractionError, OCRError) as exc:
        # Do not expose local paths, document text, or underlying error details.
        code = 'PDF_EXTRACTION_FAILED' if isinstance(exc, PDFExtractionError) else 'OCR_FAILED'
        return QuotationExtractionResponse(quotation_id=quotation_id, tender_id=tender_id,
            extraction_status='failed', validation_errors=[ValidationErrorDetail(field='document', code=code,
            message='Document could not be processed.')])
    if not any((result.supplier_name, result.quotation_reference, result.quotation_date, result.items,
                result.subtotal_minor is not None, result.total_price_minor is not None)):
        result.extraction_status='failed'
        result.validation_errors.append(ValidationErrorDetail(field='document', code='NO_QUOTATION_FIELDS', message='No usable core quotation fields recognized.'))
        return result
    return validate_quotation(result, as_of=as_of)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('pdf');p.add_argument('--quotation-id',type=UUID,required=True);p.add_argument('--tender-id',type=UUID,required=True)
    p.add_argument('--as-of',type=date.fromisoformat,help='Optional reference date YYYY-MM-DD')
    args=p.parse_args()
    result=process_quotation(args.pdf,args.quotation_id,args.tender_id,as_of=args.as_of)
    print(result.model_dump_json(indent=2))
    return 1 if result.extraction_status=='failed' else 0

if __name__=='__main__':
    raise SystemExit(main())
