"""Deterministic procurement evaluation tests."""

import unittest

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4
from zoneinfo import ZoneInfo

from app.services.evaluation_engine import (
    Candidate,
    evaluate_bids,
)


class EvaluationEngineTests(unittest.TestCase):

    def setUp(self):

        self.now = datetime.now(timezone.utc)

        self.today = self.now.astimezone(
            ZoneInfo("Asia/Colombo")
        ).date()

        self.tender = SimpleNamespace(
            id=uuid4(),
            currency="LKR",
            evaluation_method="lowest_price_eligible",
            budget_minor=200000000,
            max_delivery_days=21,
            published_at=self.now - timedelta(days=3),
            submission_deadline=self.now - timedelta(hours=1),
        )

        self.item = SimpleNamespace(
            id=uuid4(),
            tender_id=self.tender.id,
            quantity=10,
            min_warranty_months=24,
            required_specifications={
                "min_ram_gb": 16,
                "min_storage_gb": 512,
                "storage_type": "SSD",
            },
        )

        self.criterion = SimpleNamespace(
            id=uuid4(),
            tender_id=self.tender.id,
            criterion_type="supplier_credential",
            parameters={
                "credential_type": "business_registration",
                "require_verified": True,
            },
        )

        self.tender_items = [self.item]
        self.criteria = [self.criterion]

    def candidate(
        self,
        price=150000000,
        sequence=1,
    ):

        supplier = SimpleNamespace(
            id=uuid4(),
            organization_type="supplier",
            is_active=True,
        )

        quotation = SimpleNamespace(
            id=uuid4(),
            tender_id=self.tender.id,
            supplier_organization_id=supplier.id,
            status="accepted",
            confirmed_by=uuid4(),
            submitted_at=self.now - timedelta(hours=2),
            submission_sequence=sequence,
            schema_version="1.0",
            supplier_name="Synthetic Supplier",
            quotation_reference="TEST-QT",
            currency="LKR",
            quotation_date=self.today - timedelta(days=2),
            valid_until=self.today + timedelta(days=30),
            delivery_days=14,
            subtotal_minor=price,
            tax_minor=0,
            discount_minor=0,
            total_price_minor=price,
        )

        item = SimpleNamespace(
            quotation_id=quotation.id,
            tender_item_id=self.item.id,
            position=1,
            description="Synthetic Laptop",
            quantity=10,
            unit_price_minor=price // 10,
            line_total_minor=price,
            warranty_months=36,
            specifications={
                "ram_gb": 16,
                "storage_gb": 512,
                "storage_type": "SSD",
            },
        )

        credential = SimpleNamespace(
            organization_id=supplier.id,
            credential_type="business_registration",
            verification_status="verified",
            reviewed_by=uuid4(),
            reviewed_at=self.now - timedelta(days=5),
            issued_on=self.today - timedelta(days=30),
            expires_on=self.today + timedelta(days=365),
        )

        return Candidate(
            quotation=quotation,
            items=(item,),
            supplier=supplier,
            credentials=(credential,),
        )

    def evaluate(self, *candidates):

        return evaluate_bids(
            self.tender,
            self.tender_items,
            self.criteria,
            candidates,
        )

    def assert_reason(self, candidate, code):

        outcome = self.evaluate(candidate)

        result, = outcome.results

        self.assertFalse(result.is_eligible)
        self.assertIsNone(result.rank)

        self.assertIn(
            code,
            [reason.code for reason in result.reasons],
        )

    def test_valid_supplier(self):

        candidate = self.candidate()

        result = self.evaluate(candidate)

        self.assertEqual(result.status, "completed")
        self.assertEqual(
            result.winner_quotation_id,
            candidate.quotation.id,
        )
        self.assertEqual(result.results[0].rank, 1)

    def test_lowest_eligible_price_wins(self):

        first = self.candidate(180000000, 1)
        second = self.candidate(150000000, 2)

        outcome = self.evaluate(first, second)

        self.assertEqual(
            outcome.winner_quotation_id,
            second.quotation.id,
        )

    def test_cheapest_ineligible_supplier_loses(self):

        cheap = self.candidate(140000000, 1)
        cheap.items[0].warranty_months = 12

        valid = self.candidate(165000000, 2)

        outcome = self.evaluate(cheap, valid)

        self.assertEqual(
            outcome.winner_quotation_id,
            valid.quotation.id,
        )

        self.assertFalse(outcome.results[0].is_eligible)

    def test_equal_price_earliest_submission_wins(self):

        second = self.candidate(150000000, 2)
        first = self.candidate(150000000, 1)

        outcome = self.evaluate(second, first)

        self.assertEqual(
            outcome.winner_quotation_id,
            first.quotation.id,
        )

    def test_budget_exceeded(self):

        self.assert_reason(
            self.candidate(210000000),
            "BUDGET_EXCEEDED",
        )

    def test_delivery_limit(self):

        candidate = self.candidate()

        candidate.quotation.delivery_days = 30

        self.assert_reason(
            candidate,
            "DELIVERY_LIMIT_EXCEEDED",
        )

    def test_insufficient_warranty(self):

        candidate = self.candidate()

        candidate.items[0].warranty_months = 12

        self.assert_reason(
            candidate,
            "WARRANTY_INSUFFICIENT",
        )

    def test_minimum_specification_failed(self):

        candidate = self.candidate()

        candidate.items[0].specifications["ram_gb"] = 8

        self.assert_reason(
            candidate,
            "SPECIFICATION_MISMATCH",
        )

    def test_above_minimum_specification(self):

        candidate = self.candidate()

        candidate.items[0].specifications["ram_gb"] = 32

        self.assertTrue(
            self.evaluate(candidate).results[0].is_eligible
        )

    def test_exact_specification_failed(self):

        candidate = self.candidate()

        candidate.items[0].specifications["storage_type"] = "HDD"

        self.assert_reason(
            candidate,
            "SPECIFICATION_MISMATCH",
        )

    def test_unverified_credential(self):

        candidate = self.candidate()

        candidate.credentials[0].verification_status = "pending"

        self.assert_reason(
            candidate,
            "REQUIRED_CREDENTIAL_MISSING_OR_INVALID",
        )

    def test_expired_credential(self):

        candidate = self.candidate()

        candidate.credentials[0].expires_on = (
            self.today - timedelta(days=2)
        )

        self.assert_reason(
            candidate,
            "REQUIRED_CREDENTIAL_MISSING_OR_INVALID",
        )

    def test_missing_requested_product(self):

        self.tender_items.append(
            SimpleNamespace(
                id=uuid4(),
                tender_id=self.tender.id,
                quantity=1,
                min_warranty_months=0,
                required_specifications={},
            )
        )

        self.assert_reason(
            self.candidate(),
            "MISSING_TENDER_ITEM",
        )

    def test_quantity_mismatch(self):

        self.item.quantity = 12

        self.assert_reason(
            self.candidate(),
            "QUANTITY_MISMATCH",
        )

    def test_no_eligible_supplier(self):

        candidate = self.candidate()

        candidate.items[0].warranty_months = 6

        outcome = self.evaluate(candidate)

        self.assertEqual(outcome.status, "no_eligible")
        self.assertIsNone(outcome.winner_quotation_id)

    def test_empty_candidates(self):

        outcome = self.evaluate()

        self.assertEqual(outcome.status, "no_eligible")
        self.assertIsNone(outcome.winner_quotation_id)
        self.assertEqual(outcome.results, ())

    def test_duplicate_sequence_rejected(self):

        with self.assertRaises(ValueError):

            self.evaluate(
                self.candidate(sequence=1),
                self.candidate(sequence=1),
            )

    def test_corrupted_financial_data_rejected(self):

        candidate = self.candidate()

        candidate.quotation.total_price_minor = 1

        with self.assertRaises(ValueError):

            self.evaluate(candidate)

    def test_unsupported_criterion_rejected(self):

        self.criterion.parameters["unsupported"] = True

        with self.assertRaises(ValueError):

            self.evaluate(self.candidate())

    def test_boolean_not_numeric_specification(self):

        candidate = self.candidate()

        candidate.items[0].specifications["ram_gb"] = True

        self.assert_reason(
            candidate,
            "SPECIFICATION_MISMATCH",
        )

    def test_input_order_does_not_change_result(self):

        first = self.candidate(150000000, 1)
        second = self.candidate(160000000, 2)

        self.assertEqual(
            self.evaluate(first, second),
            self.evaluate(second, first),
        )


if __name__ == "__main__":

    unittest.main(verbosity=2)
