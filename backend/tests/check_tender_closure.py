"""Focused tender closure foundation tests."""

import unittest

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

from fastapi import HTTPException

from app.core.commitments import (
    COMMITMENT_VERSION,
    canonical,
    sha256,
)

from app.services.tender_closure import (
    validate_tender_closure_state,
    validate_anchor_operation,
)


class TenderClosureTests(unittest.TestCase):

    def setUp(self):

        self.now = datetime.now(timezone.utc)

        self.tender = SimpleNamespace(
            id=uuid4(),
            status="published",
            published_at=self.now - timedelta(days=2),
            submission_deadline=(
                self.now - timedelta(hours=1)
            ),
            closed_at=None,
            frozen_bid_set=None,
            rule_commitment="a" * 64,
            rule_version=1,
        )

        self.anchor = SimpleNamespace(
            id=uuid4(),
            tender_id=self.tender.id,
            kind="bid",
            network="preprod",
            encoding_version=COMMITMENT_VERSION,
            status="confirmed",
            confirmations=2,
            commitment="b" * 64,
            cardano_tx_id="c" * 64,
            confirmed_at=self.now,
            block_height=100,
        )

        self.operation = SimpleNamespace(
            tender_id=self.tender.id,
            anchor_id=self.anchor.id,
            contract_id=None,
            operation_type="anchor",
            state="COMPLETED",
            cardano_tx_id="c" * 64,
            reported_tx_id="c" * 64,
            idempotency_key="anchor:bid:" + "b" * 64,
            request_digest=sha256(
                canonical({
                    "kind": "bid",
                    "digest": "b" * 64,
                }).encode("utf-8")
            ),
            attempt_count=1,
            last_attempt_at=(
                self.now - timedelta(minutes=5)
            ),
            completed_at=self.now,
            error_code=None,
        )

    def check_tender(self):

        validate_tender_closure_state(
            self.tender,
            1,
            now=self.now,
        )

    def check_anchor(self):

        validate_anchor_operation(
            self.anchor,
            self.operation,
            self.tender.id,
        )

    def rejected(self, function):

        with self.assertRaises(HTTPException) as caught:

            function()

        self.assertEqual(
            caught.exception.status_code,
            409,
        )

    def test_valid_closure_state(self):

        self.check_tender()

    def test_deadline_not_reached(self):

        self.tender.submission_deadline = (
            self.now + timedelta(hours=1)
        )

        self.rejected(self.check_tender)

    def test_unpublished_tender(self):

        self.tender.status = "draft"

        self.rejected(self.check_tender)

    def test_stale_rule_version(self):

        self.tender.rule_version = 2

        self.rejected(self.check_tender)

    def test_already_frozen(self):

        self.tender.frozen_bid_set = "d" * 64

        self.rejected(self.check_tender)

    def test_valid_anchor_operation(self):

        self.check_anchor()

    def test_unresolved_operation(self):

        self.operation.state = "RECONCILIATION_REQUIRED"

        self.rejected(self.check_anchor)

    def test_insufficient_confirmations(self):

        self.anchor.confirmations = 1

        self.rejected(self.check_anchor)

    def test_transaction_mismatch(self):

        self.operation.cardano_tx_id = "d" * 64

        self.rejected(self.check_anchor)

    def test_request_digest_mismatch(self):

        self.operation.request_digest = "d" * 64

        self.rejected(self.check_anchor)


if __name__ == "__main__":

    unittest.main(verbosity=2)
