
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import insert, select, update, text
from sqlalchemy.exc import IntegrityError

from app.core.database import engine
from app.models import (
    Organization,
    Tender,
    TenderItem,
    Quotation,
    QuotationItem,
    BidCommitment,
    Evaluation,
    EvaluationResult,
    VerificationProof,
)


def run_tests():

    buyer_id = uuid.uuid4()
    supplier_id = uuid.uuid4()
    tender_id = uuid.uuid4()
    tender_item_id = uuid.uuid4()
    quotation_id = uuid.uuid4()
    quotation_item_id = uuid.uuid4()
    evaluation_id = uuid.uuid4()

    now = datetime.now(timezone.utc)

    passed = 0

    with engine.connect() as connection:

        transaction = connection.begin()

        try:

            runtime_user = connection.execute(
                text("SELECT current_user")
            ).scalar_one()

            assert runtime_user == "fairtender_backend"

            print("=" * 65)
            print("FAIRTENDER DATABASE CONSTRAINT TESTS")
            print("=" * 65)
            print("Runtime role:", runtime_user)

            def reject(
                label,
                statement,
                expected_code,
                expected_constraint=None,
            ):

                nonlocal passed

                try:

                    with connection.begin_nested():

                        connection.execute(statement)

                except IntegrityError as exc:

                    actual_code = getattr(
                        exc.orig, "sqlstate", None
                    )

                    constraint = (
                        exc.orig.diag.constraint_name
                    )

                    assert actual_code == expected_code, (
                        f"{label}: unexpected SQLSTATE "
                        f"{actual_code}"
                    )

                    if expected_constraint:

                        assert constraint == expected_constraint, (
                            f"{label}: unexpected constraint "
                            f"{constraint}"
                        )

                    passed += 1

                    print(
                        f"[PASS {passed:02d}] {label} "
                        f"({constraint})"
                    )

                else:

                    raise AssertionError(
                        f"Invalid data accepted: {label}"
                    )

            # ==========================================
            # CREATE SYNTHETIC TEST RECORDS
            # ==========================================

            connection.execute(
                insert(Organization).values(
                    id=buyer_id,
                    name="Test Buyer",
                    organization_type="buyer",
                )
            )

            connection.execute(
                insert(Organization).values(
                    id=supplier_id,
                    name="Test Supplier",
                    organization_type="supplier",
                )
            )

            tender_values = {
                "buyer_organization_id": buyer_id,
                "reference": f"TEST-{uuid.uuid4().hex}",
                "title": "Test Laptop Procurement",
                "description": "Synthetic test tender",
                "category": "IT Equipment",
                "budget_minor": 50000,
                "currency": "LKR",
                "submission_deadline": (
                    now + timedelta(days=7)
                ),
                "status": "draft",
            }

            connection.execute(
                insert(Tender).values(
                    id=tender_id,
                    **tender_values,
                )
            )

            item_values = {
                "tender_id": tender_id,
                "position": 1,
                "product_name": "Laptop",
                "quantity": 2,
                "min_warranty_months": 12,
            }

            connection.execute(
                insert(TenderItem).values(
                    id=tender_item_id,
                    **item_values,
                )
            )

            quotation_values = {
                "tender_id": tender_id,
                "supplier_organization_id": supplier_id,
                "supplier_name": "Test Supplier",
                "quotation_reference": "TEST-QT-001",
                "quotation_date": now.date(),
                "currency": "LKR",
                "subtotal_minor": 10000,
                "tax_minor": 1000,
                "discount_minor": 0,
                "total_price_minor": 11000,
                "delivery_days": 5,
                "status": "accepted",
                "submission_sequence": 1,
                "submitted_at": now,
            }

            connection.execute(
                insert(Quotation).values(
                    id=quotation_id,
                    **quotation_values,
                )
            )

            connection.execute(
                insert(QuotationItem).values(
                    id=quotation_item_id,
                    quotation_id=quotation_id,
                    tender_item_id=tender_item_id,
                    position=1,
                    description="Test laptop",
                    quantity=2,
                    unit_price_minor=5000,
                    line_total_minor=10000,
                    warranty_months=12,
                )
            )

            connection.execute(
                insert(Evaluation).values(
                    id=evaluation_id,
                    tender_id=tender_id,
                    rule_commitment="a" * 64,
                    frozen_bid_set="b" * 64,
                    status="pending",
                )
            )

            print("Valid synthetic test records created.")
            print()

            # ==========================================
            # TENDER CONSTRAINT TESTS
            # ==========================================

            reject(
                "Negative tender budget",
                update(Tender)
                .where(Tender.id == tender_id)
                .values(budget_minor=-100),
                "23514",
                "ck_tenders_budget",
            )

            reject(
                "Unsupported tender currency",
                update(Tender)
                .where(Tender.id == tender_id)
                .values(currency="USD"),
                "23514",
                "ck_tenders_currency",
            )

            reject(
                "Invalid tender status",
                update(Tender)
                .where(Tender.id == tender_id)
                .values(status="invalid"),
                "23514",
                "ck_tenders_status",
            )

            reject(
                "Duplicate tender reference",
                insert(Tender).values(
                    id=uuid.uuid4(),
                    **tender_values,
                ),
                "23505",
            )

            reject(
                "Nonexistent buyer organization",
                update(Tender)
                .where(Tender.id == tender_id)
                .values(
                    buyer_organization_id=uuid.uuid4()
                ),
                "23503",
            )

            # ==========================================
            # TENDER ITEM CONSTRAINT TESTS
            # ==========================================

            reject(
                "Zero product quantity",
                update(TenderItem)
                .where(TenderItem.id == tender_item_id)
                .values(quantity=0),
                "23514",
                "ck_tender_items_quantity",
            )

            reject(
                "Duplicate tender item position",
                insert(TenderItem).values(
                    id=uuid.uuid4(),
                    **item_values,
                ),
                "23505",
                "uq_tender_items_position",
            )

            # ==========================================
            # QUOTATION CONSTRAINT TESTS
            # ==========================================

            reject(
                "Incorrect quotation total",
                update(Quotation)
                .where(Quotation.id == quotation_id)
                .values(total_price_minor=99999),
                "23514",
                "ck_quotations_total",
            )

            reject(
                "Incomplete accepted quotation",
                update(Quotation)
                .where(Quotation.id == quotation_id)
                .values(supplier_name=None),
                "23514",
                "ck_quotations_accepted_fields",
            )

            duplicate_quotation = {
                **quotation_values,
                "submission_sequence": 2,
            }

            reject(
                "Duplicate supplier quotation",
                insert(Quotation).values(
                    id=uuid.uuid4(),
                    **duplicate_quotation,
                ),
                "23505",
                "uq_quotations_tender_supplier",
            )

            reject(
                "Incorrect item price calculation",
                update(QuotationItem)
                .where(
                    QuotationItem.id == quotation_item_id
                )
                .values(line_total_minor=99999),
                "23514",
                "ck_quotation_items_calculated_total",
            )

            # ==========================================
            # COMMITMENT CONSTRAINT TEST
            # ==========================================

            reject(
                "Invalid bid commitment hash",
                insert(BidCommitment).values(
                    id=uuid.uuid4(),
                    quotation_id=quotation_id,
                    commitment_hash="invalid-hash",
                    private_salt="c" * 64,
                    payload={},
                    encoding_version="test",
                ),
                "23514",
                "ck_bid_commitments_hash",
            )

            # ==========================================
            # EVALUATION CONSTRAINT TEST
            # ==========================================

            reject(
                "Eligible supplier without rank",
                insert(EvaluationResult).values(
                    id=uuid.uuid4(),
                    evaluation_id=evaluation_id,
                    quotation_id=quotation_id,
                    total_price_minor=11000,
                    is_eligible=True,
                    rank=None,
                ),
                "23514",
                "ck_evaluation_results_eligible_rank",
            )

            # ==========================================
            # MIDNIGHT PROOF CONSTRAINT TEST
            # ==========================================

            reject(
                "Incomplete verified proof",
                insert(VerificationProof).values(
                    id=uuid.uuid4(),
                    evaluation_id=evaluation_id,
                    rule_commitment="a" * 64,
                    frozen_bid_set="b" * 64,
                    status="verified",
                    proof_ref=None,
                    verified_at=None,
                    public_inputs=None,
                ),
                "23514",
                "ck_verification_proofs_verified_fields",
            )

            assert passed == 14

            print()
            print("=" * 65)
            print("FINAL CONSTRAINT TEST SUMMARY")
            print("=" * 65)

            print("Tests passed:", passed)
            print("Tests failed: 0")

        finally:

            transaction.rollback()

            print("Test transaction rolled back.")

    # Verify temporary records were not retained.

    with engine.connect() as connection:

        for model, record_id in (
            (Organization, buyer_id),
            (Organization, supplier_id),
            (Tender, tender_id),
            (TenderItem, tender_item_id),
            (Quotation, quotation_id),
            (QuotationItem, quotation_item_id),
            (Evaluation, evaluation_id),
        ):

            remaining = connection.execute(
                select(model.id).where(
                    model.id == record_id
                )
            ).first()

            assert remaining is None

    print("Remaining test records: 0")
    print("All database constraint tests passed.")


if __name__ == "__main__":

    run_tests()
