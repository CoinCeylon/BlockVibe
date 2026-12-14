
"""Mocked blockchain outcome persistence tests."""

import unittest

from datetime import (
    datetime,
    timedelta,
    timezone,
)

from unittest.mock import Mock

from fastapi import HTTPException
from pydantic import ValidationError

from sqlalchemy.orm import Session

import check_publication_execution as execution_tests

from app.services.publication_execution import (
    ClaimedRuleAnchor,
)

from app.services.publication_outcome import (
    VerifiedAnchorReceipt,
    record_reported_rule_transaction,
    record_verified_rule_anchor,
)

from app.services.publication_service import (
    derive_publication_state,
)


class PublicationOutcomeTests(unittest.TestCase):

    def setUp(self):

        # Reuse the synthetic records from the
        # execution protection test fixture.

        fixture = execution_tests.PublicationExecutionTests()
        fixture.setUp()

        self.context = fixture.context
        self.tender = fixture.tender
        self.anchor = fixture.anchor
        self.operation = fixture.operation

        self.operation.state = "RECONCILIATION_REQUIRED"
        self.operation.attempt_count = 1

        self.operation.last_attempt_at = (
            datetime.now(timezone.utc)
        )

        self.tx_id = "d" * 64

        self.claim = ClaimedRuleAnchor(
            tender_id=self.tender.id,
            anchor_id=self.anchor.id,
            operation_id=self.operation.id,
            kind="rule",
            digest=fixture.digest,
            attempt_count=1,
        )

        self.receipt_data = {
            "status": "CONFIRMED",
            "network": "preprod",
            "cardano_tx_id": self.tx_id,
            "kind": "rule",
            "commitment": fixture.digest,
            "confirmations": 2,
            "block_height": 123456,
            "explorer": (
                "https://preprod.cardanoscan.io/transaction/"
                + self.tx_id
            ),
        }

        self.reset_db()


    def reset_db(self):

        self.db = Mock(spec=Session)

        tender_query = Mock()
        tender_query.scalar_one_or_none.return_value = (
            self.tender
        )

        anchor_query = Mock()
        anchor_query.scalars.return_value.all.return_value = [
            self.anchor
        ]

        operation_query = Mock()
        operation_query.scalars.return_value.all.return_value = [
            self.operation
        ]

        self.db.execute.side_effect = [
            tender_query,
            anchor_query,
            operation_query,
        ]


    def report(self, tx_id=None):

        record_reported_rule_transaction(
            self.db,
            self.context,
            self.claim,
            tx_id if tx_id is not None else self.tx_id,
        )


    def verify(self, **changes):

        receipt = VerifiedAnchorReceipt.model_validate({
            **self.receipt_data,
            **changes,
        })

        record_verified_rule_anchor(
            self.db,
            self.context,
            self.claim,
            receipt,
        )


    # TEST 1: Report transaction without confirming it.

    def test_reported_transaction(self):

        self.report()

        self.assertEqual(
            self.operation.reported_tx_id,
            self.tx_id,
        )

        self.assertEqual(
            self.operation.state,
            "RECONCILIATION_REQUIRED",
        )

        self.assertIsNone(
            self.anchor.cardano_tx_id
        )

        self.assertEqual(
            self.anchor.status,
            "pending",
        )

        self.db.commit.assert_called_once()


    # TEST 2: Repeated reporting is idempotent.

    def test_same_reported_transaction(self):

        self.operation.reported_tx_id = self.tx_id

        self.report()

        self.db.add.assert_not_called()
        self.db.commit.assert_called_once()


    # TEST 3: Reject a conflicting transaction ID.

    def test_conflicting_reported_transaction(self):

        self.operation.reported_tx_id = "e" * 64

        with self.assertRaises(HTTPException):

            self.report()

        self.db.commit.assert_not_called()
        self.db.rollback.assert_called_once()


    # TEST 4: Reject malformed transaction IDs.

    def test_invalid_transaction_id(self):

        with self.assertRaises(HTTPException):

            self.report("invalid")

        self.db.execute.assert_not_called()
        self.db.commit.assert_not_called()


    # TEST 5: Persist verified confirmation.

    def test_verified_anchor_recorded(self):

        self.operation.reported_tx_id = self.tx_id

        self.verify()

        self.assertEqual(
            self.anchor.status,
            "confirmed",
        )

        self.assertEqual(
            self.anchor.cardano_tx_id,
            self.tx_id,
        )

        self.assertEqual(
            self.anchor.confirmations,
            2,
        )

        self.assertEqual(
            self.operation.state,
            "COMPLETED",
        )

        self.assertEqual(
            self.operation.cardano_tx_id,
            self.tx_id,
        )

        self.assertIsNotNone(
            self.operation.completed_at
        )

        self.assertEqual(
            self.tender.status,
            "draft",
        )

        self.assertIsNone(
            self.tender.published_at
        )

        self.db.commit.assert_called_once()

        state = derive_publication_state(
            tender_status=self.tender.status,
            rule_commitment=self.tender.rule_commitment,
            published_at=self.tender.published_at,
            submission_deadline=self.tender.submission_deadline,
            anchor_commitment=self.anchor.commitment,
            anchor_status=self.anchor.status,
            anchor_network=self.anchor.network,
            anchor_tx_id=self.anchor.cardano_tx_id,
            anchor_confirmed_at=self.anchor.confirmed_at,
            confirmations=self.anchor.confirmations,
            operation_state=self.operation.state,
            operation_tx_id=self.operation.cardano_tx_id,
        )

        self.assertEqual(
            state,
            "CONFIRMED_AWAITING_PUBLICATION",
        )


    # TEST 6: Reject unreported transactions.

    def test_unreported_transaction_rejected(self):

        with self.assertRaises(HTTPException):

            self.verify()

        self.db.commit.assert_not_called()


    # TEST 7: Reject transaction mismatches.

    def test_verified_transaction_mismatch(self):

        self.operation.reported_tx_id = "e" * 64

        with self.assertRaises(HTTPException):

            self.verify()

        self.db.commit.assert_not_called()


    # TEST 8: Reject commitment mismatches.

    def test_commitment_mismatch(self):

        self.operation.reported_tx_id = self.tx_id

        with self.assertRaises(HTTPException):

            self.verify(commitment="f" * 64)

        self.db.commit.assert_not_called()


    # TEST 9: Reject insufficient confirmations.

    def test_insufficient_confirmations(self):

        with self.assertRaises(ValidationError):

            self.verify(confirmations=1)

        self.db.commit.assert_not_called()


    # TEST 10: Reject incorrect network.

    def test_wrong_network(self):

        with self.assertRaises(ValidationError):

            self.verify(network="mainnet")

        self.db.commit.assert_not_called()


    # TEST 11: Reject nonconfirmed receipt.

    def test_nonconfirmed_receipt(self):

        with self.assertRaises(ValidationError):

            self.verify(status="PENDING")

        self.db.commit.assert_not_called()


    # TEST 12: Retain evidence after deadline.

    def test_expired_tender_evidence_recorded(self):

        self.tender.submission_deadline = (
            datetime.now(timezone.utc)
            - timedelta(seconds=1)
        )

        self.operation.reported_tx_id = self.tx_id

        self.verify()

        self.assertEqual(
            self.anchor.status,
            "confirmed",
        )

        self.assertEqual(
            self.tender.status,
            "draft",
        )

        self.assertIsNone(
            self.tender.published_at
        )


    # TEST 13: Reject tampered private payload.

    def test_tampered_payload(self):

        self.operation.reported_tx_id = self.tx_id

        self.anchor.payload["budget_minor"] = 1

        with self.assertRaises(HTTPException):

            self.verify()

        self.db.commit.assert_not_called()


    # TEST 14: Rollback on commit failure.

    def test_commit_failure_rollback(self):

        self.operation.reported_tx_id = self.tx_id

        self.db.commit.side_effect = RuntimeError(
            "Synthetic commit failure"
        )

        with self.assertRaises(RuntimeError):

            self.verify()

        self.db.rollback.assert_called_once()


if __name__ == "__main__":

    unittest.main(verbosity=2)
