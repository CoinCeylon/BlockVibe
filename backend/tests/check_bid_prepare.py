"""Bid payload and submission safety-gate tests."""

import os
import unittest

from datetime import timedelta
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import HTTPException

import check_evaluation_engine as fixtures

from app.core.authorization import OrganizationContext

from app.core.commitments import (
    canonical,
    commitment,
)

from app.services.bid_prepare import (
    build_bid_payload,
    prepare_bid,
)


class BidPreparationTests(unittest.TestCase):

    def setUp(self):

        fixture = fixtures.EvaluationEngineTests()
        fixture.setUp()

        candidate = fixture.candidate()

        self.tender = fixture.tender
        self.quote = candidate.quotation
        self.items = candidate.items
        self.now = fixture.now

        self.tender.rule_version = 1
        self.tender.rule_commitment = "a" * 64

        self.tender.submission_deadline = (
            self.now + timedelta(days=1)
        )

        self.quote.status = "draft"
        self.quote.submitted_at = None
        self.quote.submission_sequence = None
        self.quote.payment_terms = "After delivery"
        self.quote.updated_at = self.now

        self.items[0].id = uuid4()
        self.items[0].brand = "Synthetic"
        self.items[0].model = "Test Laptop"

        self.tender_item_ids = {
            item.id for item in fixture.tender_items
        }

        self.evidence = {
            "document_id": str(uuid4()),
            "document_hash": "b" * 64,
            "extraction_id": str(uuid4()),
            "confirmed_by": str(self.quote.confirmed_by),
        }

    def payload(self, sequence=1):

        return build_bid_payload(
            self.tender,
            self.quote,
            self.items,
            self.tender_item_ids,
            evidence=self.evidence,
            submission_sequence=sequence,
            requested_at=self.now,
        )

    def digest(self, sequence=1):

        return commitment(
            "bid",
            self.payload(sequence),
            "c" * 64,
        )

    def test_deterministic_commitment(self):

        self.assertEqual(
            canonical(self.payload()),
            canonical(self.payload()),
        )

        self.assertEqual(self.digest(), self.digest())

    def test_price_change_changes_commitment(self):

        before = self.digest()

        self.items[0].unit_price_minor += 1
        self.items[0].line_total_minor += 10
        self.quote.subtotal_minor += 10
        self.quote.total_price_minor += 10

        self.assertNotEqual(before, self.digest())

    def test_specification_change_changes_commitment(self):

        before = self.digest()

        self.items[0].specifications["ram_gb"] = 32

        self.assertNotEqual(before, self.digest())

    def test_document_change_changes_commitment(self):

        before = self.digest()

        self.evidence["document_hash"] = "d" * 64

        self.assertNotEqual(before, self.digest())

    def test_sequence_changes_commitment(self):

        self.assertNotEqual(
            self.digest(1),
            self.digest(2),
        )

    def test_unconfirmed_quotation_rejected(self):

        self.quote.confirmed_by = None

        with self.assertRaises(HTTPException):
            self.payload()

    def test_inconsistent_total_rejected(self):

        self.quote.total_price_minor += 1

        with self.assertRaises(HTTPException) as error:
            self.payload()

        self.assertEqual(
            error.exception.status_code,
            422,
        )

    def test_bid_submission_disabled_by_default(self):

        db = Mock()

        context = OrganizationContext(
            uuid4(),
            self.quote.supplier_organization_id,
            "Synthetic Supplier",
            "supplier",
            "supplier",
        )

        with patch.dict(
            os.environ,
            {
                "FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION": "",
                "FAIRTENDER_APPROVED_BID_PAYLOAD_VERSION": "",
            },
        ):

            with self.assertRaises(HTTPException) as error:

                prepare_bid(
                    db,
                    context,
                    self.quote.id,
                    self.now,
                    storage=Mock(),
                )

        self.assertEqual(
            error.exception.status_code,
            503,
        )

        db.add.assert_not_called()
        db.commit.assert_not_called()
        db.rollback.assert_called_once()


if __name__ == "__main__":
    unittest.main(verbosity=2)
