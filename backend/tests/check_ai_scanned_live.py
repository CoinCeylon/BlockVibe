"""Live synthetic scanned PDF check. Start the local AI service with OCR first."""
import os
from pathlib import Path
from time import perf_counter
from uuid import uuid4

from app.services.ai_client import AIClient


def run_tests():
    fixture = Path(__file__).resolve().parent / "fixtures" / "ai_handoff" / "qt_012_scanned.pdf"
    client = AIClient("http://127.0.0.1:8001", os.environ["FAIRTENDER_AI_TOKEN"], max_attempts=1)
    quotation_id, tender_id = uuid4(), uuid4()
    pdf = fixture.read_bytes()
    started = perf_counter()
    result = client.extract(pdf_bytes=pdf, quotation_id=quotation_id, tender_id=tender_id)
    print("Extraction status:", result.extraction_status)
    print("Supplier:", result.supplier_name)
    print("Total minor units:", result.total_price_minor)
    print("Extracted items:", len(result.items or []))
    print("Validation codes:", [e.code for e in result.validation_errors])
    print(f"Elapsed: {perf_counter() - started:.3f} seconds")
    assert result.quotation_id == quotation_id
    assert result.tender_id == tender_id
    assert result.schema_version == "1.0"
    assert result.extraction_status == "extracted"
    assert not result.validation_errors
    assert result.supplier_name == "Demo Supplier 012"
    assert result.total_price_minor == 890400000
    assert len(result.items or []) == 1
    print("[PASS] Scanned PDF integration successful")


if __name__ == "__main__":
    run_tests()
