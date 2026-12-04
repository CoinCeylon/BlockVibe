
import os

from pathlib import Path
from time import perf_counter
from uuid import uuid4

import httpx

from app.services.ai_client import (
    AIClient,
    AIServiceError,
)


BASE_URL = "http://127.0.0.1:8001"

FIXTURES = (
    Path(__file__).resolve().parent
    / "fixtures"
    / "ai_handoff"
)


def run_tests():

    passed = 0

    token = os.environ.get("FAIRTENDER_AI_TOKEN")

    if not token:
        raise RuntimeError(
            "AI service token is not configured."
        )

    client = AIClient(
        base_url=BASE_URL,
        token=token,
        timeout_seconds=120.0,
    )

    def verify(label, condition):

        nonlocal passed

        assert condition, label

        passed += 1

        print(f"[PASS {passed:02d}] {label}")

    def extract(filename):

        quotation_id = uuid4()
        tender_id = uuid4()

        pdf_bytes = (
            FIXTURES / filename
        ).read_bytes()

        started = perf_counter()

        result = client.extract(
            pdf_bytes=pdf_bytes,
            quotation_id=quotation_id,
            tender_id=tender_id,
        )

        elapsed = perf_counter() - started

        assert result.quotation_id == quotation_id
        assert result.tender_id == tender_id
        assert result.schema_version == "1.0"

        print()
        print("Fixture:", filename)
        print("Status:", result.extraction_status)
        print(f"Elapsed: {elapsed:.3f} seconds")

        print(
            "Validation codes:",
            [
                error.code
                for error in result.validation_errors
            ],
        )

        return result

    print("=" * 60)
    print("FAIRTENDER LIVE AI INTEGRATION TESTS")
    print("=" * 60)

    # TEST 1: Service availability.

    health = httpx.get(
        f"{BASE_URL}/health",
        timeout=10.0,
        trust_env=False,
    )

    verify(
        "AI service health and schema version",
        (
            health.status_code == 200
            and health.json()["status"] == "ok"
            and health.json()["schema_version"] == "1.0"
        ),
    )

    # TEST 2: Successful extraction.

    result = extract("supplier_a.pdf")

    verify(
        "Successful quotation extraction",
        result.extraction_status == "extracted",
    )

    # TEST 3: Correct financial amount.

    verify(
        "Correct extracted total preserved",
        result.total_price_minor == 750000000,
    )

    # TEST 4: Financial discrepancy.

    result = extract(
        "qt_017_incorrect_total.pdf"
    )

    verify(
        "Financial mismatch requires review",
        (
            result.extraction_status == "needs_review"
            and any(
                error.code == "TOTAL_MISMATCH"
                for error in result.validation_errors
            )
        ),
    )

    # TEST 5: Original printed total preserved.

    verify(
        "Original inconsistent total preserved",
        result.total_price_minor == 767600000,
    )

    # TEST 6: Missing quotation information.

    result = extract(
        "qt_024_missing_field.pdf"
    )

    verify(
        "Missing required field flagged",
        (
            result.extraction_status == "needs_review"
            and any(
                error.code == "REQUIRED_FIELD"
                for error in result.validation_errors
            )
        ),
    )

    # TEST 7: Missing quantity remains null.

    verify(
        "Missing quantity preserved without invention",
        (
            result.items is not None
            and any(
                item.quantity is None
                for item in result.items
            )
        ),
    )

    # TEST 8: Corrupted PDF.

    result = extract("corrupt.pdf")

    verify(
        "Corrupted PDF returns failed extraction",
        (
            result.extraction_status == "failed"
            and any(
                error.code == "PDF_EXTRACTION_FAILED"
                for error in result.validation_errors
            )
        ),
    )

    # TEST 9: Invalid internal authentication.

    invalid_client = AIClient(
        base_url=BASE_URL,
        token="invalid_test_token_" + uuid4().hex,
        timeout_seconds=120.0,
    )

    try:

        invalid_client.extract(
            pdf_bytes=(
                FIXTURES / "supplier_a.pdf"
            ).read_bytes(),
            quotation_id=uuid4(),
            tender_id=uuid4(),
        )

    except AIServiceError as error:

        verify(
            "Invalid service authentication rejected",
            error.http_status == 401,
        )

    else:

        raise AssertionError(
            "Invalid service token was accepted."
        )

    assert passed == 9

    print()
    print("=" * 60)
    print("FINAL LIVE AI INTEGRATION SUMMARY")
    print("=" * 60)

    print("Tests passed:", passed)
    print("Tests failed: 0")
    print("Real PDF extraction: Verified")
    print("Response schema: Verified")
    print("Identifier matching: Verified")
    print("Financial discrepancy handling: Verified")
    print("Missing field handling: Verified")
    print("Corrupted document handling: Verified")
    print("Service authentication: Verified")
    print("All live AI integration tests passed.")


if __name__ == "__main__":

    run_tests()
