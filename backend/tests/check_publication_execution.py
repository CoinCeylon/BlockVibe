
"""Mocked rule anchor execution protection tests."""

import unittest

from dataclasses import asdict, replace

from datetime import (
    datetime,
    timedelta,
    timezone,
)

from unittest.mock import Mock

from uuid import uuid4

from fastapi import HTTPException

from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext

from app.core.commitments import (
    COMMITMENT_VERSION,
    canonical,
    commitment,
    new_salt,
    sha256,
)

from app.models import (
    Tender,
    BlockchainAnchor,
    BlockchainOperation,
    AuditLog,
)

from app.services.publication_execution import (
    claim_rule_anchor,
)


class PublicationExecutionTests(unittest.TestCase):

    def setUp(self):

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Buyer",
            "buyer",
            "buyer",
        )

        self.tender = Tender(
            id=uuid4(),

            buyer_organization_id=(
                self.context.organization_id
            ),

            status="draft",

            rule_version=2,

            published_at=None,

            frozen_bid_set=None,

            submission_deadline=(
                datetime.now(timezone.utc)
                + timedelta(days=1)
            ),
        )

        self.payload = {
            "tender_id": str(self.tender.id),
            "synthetic_only": True,
            "budget_minor": 500000,
        }

        self.salt = new_salt()

        self.digest = commitment(
            "rule",
            self.payload,
            self.salt,
        )

        self.tender.rule_commitment = (
            self.digest
        )

        self.anchor = BlockchainAnchor(
            id=uuid4(),

            tender_id=self.tender.id,

            quotation_id=None,

            kind="rule",

            commitment=self.digest,

            private_salt=self.salt,

            payload=self.payload,

            encoding_version=COMMITMENT_VERSION,

            network="preprod",

            status="pending",

            confirmations=0,

            cardano_tx_id=None,

            confirmed_at=None,
        )

        self.operation = BlockchainOperation(
            id=uuid4(),

            tender_id=self.tender.id,

            anchor_id=self.anchor.id,

            contract_id=None,

            operation_type="anchor",

            idempotency_key=(
                f"anchor:rule:{self.digest}"
            ),

            request_digest=sha256(
                canonical({
                    "kind": "rule",
                    "digest": self.digest,
                }).encode("utf-8")
            ),

            state="PENDING",

            attempt_count=0,
        )

        self.db = Mock(spec=Session)

        self.tender_query = Mock()

        self.tender_query.scalar_one_or_none.return_value = (
            self.tender
        )

        self.anchor_query = Mock()

        self.anchor_query.scalars.return_value.all.return_value = [
            self.anchor
        ]

        self.operation_query = Mock()

        self.operation_query.scalars.return_value.all.return_value = [
            self.operation
        ]

        self.db.execute.side_effect = [
            self.tender_query,
            self.anchor_query,
            self.operation_query,
        ]


    def invoke(self, context=None, operation_id=None):

        return claim_rule_anchor(
            db=self.db,

            context=context or self.context,

            tender_id=self.tender.id,

            operation_id=(
                operation_id or self.operation.id
            ),
        )


    def rejected(self, status, **kwargs):

        with self.assertRaises(HTTPException) as caught:

            self.invoke(**kwargs)

        self.assertEqual(
            caught.exception.status_code,
            status,
        )

        self.db.commit.assert_not_called()

        self.db.rollback.assert_called_once()


    # TEST 1: Successful operation claim.

    def test_successful_claim(self):

        result = self.invoke()

        self.assertEqual(
            result.operation_id,
            self.operation.id,
        )

        self.assertEqual(
            result.anchor_id,
            self.anchor.id,
        )

        self.assertEqual(
            result.digest,
            self.digest,
        )

        self.assertEqual(
            result.kind,
            "rule",
        )

        self.assertEqual(
            result.attempt_count,
            1,
        )

        self.assertEqual(
            self.operation.state,
            "RECONCILIATION_REQUIRED",
        )

        self.assertEqual(
            self.operation.attempt_count,
            1,
        )

        self.assertIsNotNone(
            self.operation.last_attempt_at,
        )

        self.assertEqual(
            self.tender.status,
            "draft",
        )

        self.assertEqual(
            self.anchor.status,
            "pending",
        )

        self.assertIsNone(
            self.anchor.cardano_tx_id,
        )

        self.db.commit.assert_called_once()

        self.db.rollback.assert_not_called()


    # TEST 2: Private information protection.

    def test_private_information_not_exposed(self):

        result = self.invoke()

        self.assertNotIn(
            "private_salt",
            asdict(result),
        )

        self.assertNotIn(
            "payload",
            asdict(result),
        )

        audit = self.db.add.call_args.args[0]

        self.assertIsInstance(
            audit,
            AuditLog,
        )

        self.assertEqual(
            audit.event_type,
            "TENDER_RULE_ANCHOR_EXECUTION_CLAIMED",
        )

        self.assertNotIn(
            self.salt,
            repr(audit.event_details),
        )


    # TEST 3: Supplier access rejected.

    def test_supplier_rejected(self):

        self.rejected(
            403,

            context=replace(
                self.context,
                role="supplier",
                organization_type="supplier",
            ),
        )

        self.db.execute.assert_not_called()


    # TEST 4: Inaccessible tender rejected.

    def test_missing_tender(self):

        self.tender_query.scalar_one_or_none.return_value = None

        self.rejected(404)


    # TEST 5: Expired tender rejected.

    def test_expired_tender(self):

        self.tender.submission_deadline = (
            datetime.now(timezone.utc)
            - timedelta(seconds=1)
        )

        self.rejected(409)


    # TEST 6: Missing anchor rejected.

    def test_missing_anchor(self):

        self.anchor_query.scalars.return_value.all.return_value = []

        self.rejected(409)


    # TEST 7: Incorrect network rejected.

    def test_wrong_network(self):

        self.anchor.network = "mainnet"

        self.rejected(409)


    # TEST 8: Modified payload rejected.

    def test_tampered_payload(self):

        self.anchor.payload["budget_minor"] = 1

        self.rejected(409)


    # TEST 9: Modified salt rejected.

    def test_tampered_salt(self):

        self.anchor.private_salt = (
            "0" * 64
        )

        self.rejected(409)


    # TEST 10: Incorrect request fingerprint.

    def test_request_digest_mismatch(self):

        self.operation.request_digest = (
            "c" * 64
        )

        self.rejected(409)


    # TEST 11: Incorrect operation identifier.

    def test_wrong_operation_id(self):

        self.rejected(
            409,
            operation_id=uuid4(),
        )


    # TEST 12: Previously claimed operation.

    def test_duplicate_claim_rejected(self):

        self.operation.state = (
            "RECONCILIATION_REQUIRED"
        )

        self.operation.attempt_count = 1

        self.rejected(409)


    # TEST 13: Previously attempted operation.

    def test_previous_attempt_rejected(self):

        self.operation.attempt_count = 1

        self.rejected(409)


    # TEST 14: Duplicate operation records.

    def test_multiple_operations_rejected(self):

        self.operation_query.scalars.return_value.all.return_value = [
            self.operation,
            self.operation,
        ]

        self.rejected(409)


    # TEST 15: Confirmed anchor cannot be claimed.

    def test_confirmed_anchor_rejected(self):

        self.anchor.status = "confirmed"

        self.rejected(409)


    # TEST 16: Database commit failure.

    def test_commit_failure_rolls_back(self):

        self.db.commit.side_effect = RuntimeError(
            "Synthetic commit failure"
        )

        with self.assertRaises(RuntimeError):

            self.invoke()

        self.db.rollback.assert_called_once()


if __name__ == "__main__":

    unittest.main(verbosity=2)
