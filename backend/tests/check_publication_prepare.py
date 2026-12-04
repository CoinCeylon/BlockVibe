
"""Mocked persistence checks; never connect to a live database or Cardano."""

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
    sha256,
    verify_commitment,
)

from app.models import (
    AuditLog,
    BlockchainAnchor,
    BlockchainOperation,
    Tender,
)

from app.services.publication_prepare import (
    prepare_rule_anchor,
)


class PublicationPrepareTests(unittest.TestCase):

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

            rule_commitment=None,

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
            "nested": {
                "value": 10,
            },
        }

        self.builder = Mock(
            return_value=self.payload
        )

        self.db = Mock(spec=Session)

        self.tender_query = Mock()

        self.tender_query.scalar_one_or_none.return_value = (
            self.tender
        )

        self.anchor_query = Mock()

        self.anchor_query.first.return_value = None

        self.operation_query = Mock()

        self.operation_query.first.return_value = None

        self.db.execute.side_effect = [
            self.tender_query,
            self.anchor_query,
            self.operation_query,
        ]


    def invoke(
        self,
        context=None,
        revision=2,
    ):

        return prepare_rule_anchor(
            self.db,
            context or self.context,
            self.tender.id,
            revision,
            build_rule_payload=self.builder,
        )


    def added(self, model):

        return [
            call.args[0]

            for call in self.db.add.call_args_list

            if isinstance(call.args[0], model)
        ]


    def rejected(self, status, **kwargs):

        with self.assertRaises(HTTPException) as caught:

            self.invoke(**kwargs)

        self.assertEqual(
            caught.exception.status_code,
            status,
        )

        self.db.commit.assert_not_called()

        self.db.rollback.assert_called_once()


    # TEST 1: Successful preparation.

    def test_prepares_matching_pending_records(self):

        result = self.invoke()

        anchor, = self.added(BlockchainAnchor)

        operation, = self.added(BlockchainOperation)

        self.assertEqual(
            result.anchor_id,
            anchor.id,
        )

        self.assertEqual(
            result.operation_id,
            operation.id,
        )

        self.assertEqual(
            self.tender.rule_commitment,
            anchor.commitment,
        )

        self.assertEqual(
            result.commitment,
            anchor.commitment,
        )

        self.assertEqual(
            anchor.encoding_version,
            COMMITMENT_VERSION,
        )

        self.assertTrue(
            verify_commitment(
                "rule",
                anchor.payload,
                anchor.private_salt,
                anchor.commitment,
            )
        )

        self.assertEqual(
            anchor.status,
            "pending",
        )

        self.assertEqual(
            anchor.confirmations,
            0,
        )

        self.assertIsNone(
            anchor.cardano_tx_id,
        )

        self.assertEqual(
            anchor.network,
            "preprod",
        )

        self.assertEqual(
            operation.anchor_id,
            anchor.id,
        )

        self.assertEqual(
            operation.state,
            "PENDING",
        )

        self.assertEqual(
            operation.attempt_count,
            0,
        )

        self.assertEqual(
            operation.idempotency_key,
            f"anchor:rule:{anchor.commitment}",
        )

        self.assertEqual(
            operation.request_digest,

            sha256(
                canonical({
                    "kind": "rule",
                    "digest": anchor.commitment,
                }).encode()
            ),
        )

        self.assertEqual(
            self.tender.status,
            "draft",
        )

        self.assertEqual(
            self.tender.rule_version,
            2,
        )

        self.assertIsNone(
            self.tender.published_at,
        )

        self.db.commit.assert_called_once()

        self.db.rollback.assert_not_called()


    # TEST 2: Detached payload snapshot.

    def test_payload_snapshot_detached(self):

        self.invoke()

        self.payload["nested"]["value"] = 99

        anchor, = self.added(BlockchainAnchor)

        self.assertEqual(
            anchor.payload["nested"]["value"],
            10,
        )


    # TEST 3: Private fields are not exposed.

    def test_no_private_fields_in_return_or_audit(self):

        result = self.invoke()

        anchor, = self.added(BlockchainAnchor)

        audit, = self.added(AuditLog)

        self.assertEqual(
            audit.event_type,
            "TENDER_RULE_ANCHOR_PREPARED",
        )

        self.assertNotIn(
            "private_salt",
            asdict(result),
        )

        self.assertNotIn(
            "payload",
            asdict(result),
        )

        self.assertNotIn(
            anchor.private_salt,
            repr(audit.event_details),
        )

        self.assertNotIn(
            "synthetic_only",
            audit.event_details,
        )


    # TEST 4: Supplier authorization rejection.

    def test_supplier_rejected(self):

        self.rejected(
            403,

            context=replace(
                self.context,
                role="supplier",
                organization_type="supplier",
            ),
        )

        self.builder.assert_not_called()

        self.db.execute.assert_not_called()


    # TEST 5: Missing or inaccessible tender.

    def test_missing_or_inaccessible_tender(self):

        self.tender_query.scalar_one_or_none.return_value = None

        self.rejected(404)

        self.builder.assert_not_called()


    # TEST 6: Stale revision rejection.

    def test_stale_revision(self):

        self.rejected(
            409,
            revision=1,
        )

        self.builder.assert_not_called()


    # TEST 7: Duplicate preparation prevention.

    def test_duplicate_preparation_rejected(self):

        self.tender.rule_commitment = "a" * 64

        self.rejected(409)

        self.builder.assert_not_called()

        self.db.add.assert_not_called()


    # TEST 8: Cancelled tender rejection.

    def test_cancelled_rejected(self):

        self.tender.status = "cancelled"

        self.rejected(409)

        self.builder.assert_not_called()


    # TEST 9: Expired tender rejection.

    def test_expired_rejected(self):

        self.tender.submission_deadline = (
            datetime.now(timezone.utc)
            - timedelta(seconds=1)
        )

        self.rejected(409)

        self.builder.assert_not_called()


    # TEST 10: Existing anchor rejection.

    def test_existing_anchor_rejected(self):

        self.anchor_query.first.return_value = (
            uuid4(),
        )

        self.rejected(409)

        self.builder.assert_not_called()


    # TEST 11: Orphaned operation rejection.

    def test_orphan_operation_rejected(self):

        self.operation_query.first.return_value = (
            uuid4(),
        )

        self.rejected(409)

        self.builder.assert_not_called()


    # TEST 12: Incorrect payload tender ID.

    def test_wrong_payload_tender_rejected(self):

        self.payload["tender_id"] = str(uuid4())

        self.rejected(422)

        self.db.add.assert_not_called()


    # TEST 13: Floating-point payload rejection.

    def test_float_payload_rejected(self):

        self.payload["nested"]["value"] = 10.5

        self.rejected(422)

        self.db.add.assert_not_called()


    # TEST 14: Unsafe integer rejection.

    def test_unsafe_integer_rejected(self):

        self.payload["nested"]["value"] = (
            9007199254740992
        )

        self.rejected(422)

        self.db.add.assert_not_called()


    # TEST 15: Rollback after flush failure.

    def test_flush_failure_rolls_back(self):

        self.db.flush.side_effect = RuntimeError(
            "synthetic database failure"
        )

        with self.assertRaises(RuntimeError):

            self.invoke()

        self.db.rollback.assert_called_once()

        self.db.commit.assert_not_called()


    # TEST 16: Rollback after commit failure.

    def test_commit_failure_rolls_back(self):

        self.db.commit.side_effect = RuntimeError(
            "synthetic commit failure"
        )

        with self.assertRaises(RuntimeError):

            self.invoke()

        self.db.rollback.assert_called_once()


if __name__ == "__main__":

    unittest.main(verbosity=2)
