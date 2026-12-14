
from uuid import uuid4

from pydantic import ValidationError

from app.schemas.quotation import (
    QuotationCreateRequest,
)


def run_tests():

    passed = 0

    def verify(label, condition):

        nonlocal passed

        assert condition, label

        passed += 1

        print(f"[PASS {passed:02d}] {label}")

    def must_reject(label, payload):

        try:

            QuotationCreateRequest.model_validate(
                payload
            )

        except ValidationError:

            verify(label, True)

        else:

            raise AssertionError(
                f"Invalid request accepted: {label}"
            )

    print("=" * 60)
    print("FAIRTENDER QUOTATION SCHEMA TESTS")
    print("=" * 60)

    tender_id = str(uuid4())

    payload = {
        "tender_id": tender_id,
    }

    # TEST 1: Valid quotation creation request.

    request = (
        QuotationCreateRequest.model_validate(
            payload
        )
    )

    verify(
        "Valid quotation creation request accepted",
        str(request.tender_id) == tender_id,
    )

    # TEST 2: Missing tender ID.

    must_reject(
        "Missing tender ID rejected",
        {},
    )

    # TEST 3: Invalid tender UUID.

    must_reject(
        "Invalid tender UUID rejected",
        {
            "tender_id": "invalid-uuid",
        },
    )

    # TEST 4: Null tender ID.

    must_reject(
        "Null tender ID rejected",
        {
            "tender_id": None,
        },
    )

    # TEST 5: Supplier organization injection.

    must_reject(
        "Supplier organization injection rejected",
        {
            **payload,
            "supplier_organization_id": str(uuid4()),
        },
    )

    # TEST 6: Created-by injection.

    must_reject(
        "Created-by injection rejected",
        {
            **payload,
            "created_by": str(uuid4()),
        },
    )

    # TEST 7: Quotation status injection.

    must_reject(
        "Quotation status injection rejected",
        {
            **payload,
            "status": "accepted",
        },
    )

    # TEST 8: Submission sequence injection.

    must_reject(
        "Submission sequence injection rejected",
        {
            **payload,
            "submission_sequence": 1,
        },
    )

    # TEST 9: Submission timestamp injection.

    must_reject(
        "Submission timestamp injection rejected",
        {
            **payload,
            "submitted_at": "2026-12-02T12:00:00Z",
        },
    )

    # TEST 10: Price injection at creation.

    must_reject(
        "Initial price injection rejected",
        {
            **payload,
            "total_price_minor": 100000,
        },
    )

    # TEST 11: Currency injection.

    must_reject(
        "Currency injection rejected",
        {
            **payload,
            "currency": "USD",
        },
    )

    # TEST 12: Client-generated quotation ID.

    must_reject(
        "Client-generated quotation ID rejected",
        {
            **payload,
            "id": str(uuid4()),
        },
    )

    assert passed == 12

    print()
    print("=" * 60)
    print("FINAL QUOTATION SCHEMA SUMMARY")
    print("=" * 60)

    print("Tests passed:", passed)
    print("Tests failed: 0")
    print("Ownership injection protection: Verified")
    print("Status injection protection: Verified")
    print("Submission field protection: Verified")
    print("All quotation schema tests passed.")


if __name__ == "__main__":

    run_tests()
