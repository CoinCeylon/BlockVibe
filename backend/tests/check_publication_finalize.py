
"""Mocked tender publication finalization tests."""

import unittest

from copy import deepcopy
from dataclasses import asdict, replace

from datetime import (
    datetime,
    timedelta,
    timezone,
)

from unittest.mock import Mock
from uuid import uuid4

from fastapi import HTTPException

import check_publication_outcome as outcome_tests

from app.models import AuditLog

from app.services.publication_finalize import (
    finalize_tender_publication,
)


class PublicationFinalizeTests(unittest.TestCase):

    def setUp(self):

        # Build synthetic confirmed records using
        # the existing outcome test fixture.

        fixture = outcome_tests.PublicationOutcomeTests()

        fixture.setUp()

        fixture.operation.reported_tx_id = (
            fixture.tx_id
        )

        fixture.verify()

        fixture.reset_db()

        self.context = fixture.context
        self.tender = fixture.tender
        self.anchor = fixture.anchor
        self.operation = fixture.operation
        self.db = fixture.db

        self.builder = Mock(
            return_value=deepcopy(
                self.anchor.payload
            )
        )


    def invoke(
        self,
        context=None,
        revision=2,
    ):

        return finalize_tender_publication(
            db=self.db,

            context=context or self.context,

            tender_id=self.tender.id,

            expected_rule_version=revision,

            build_rule_payload=self.builder,
        )


    def rejected(
        self,
        status=409,
        **kwargs,
    ):

        with self.assertRaises(HTTPException) as caught:

            self.invoke(**kwargs)

        self.assertEqual(
            caught.exception.status_code,
            status,
        )

        self.db.commit.assert_not_called()

        self.db.rollback.assert_called_once()


    # TEST 1: Successful publication.

    def test_successful_publication(self):

        result = self.invoke()

        self.assertEqual(
            self.tender.status,
            "published",
        )

        self.assertEqual(
            result.tender_id,
            self.tender.id,
        )

        self.assertEqual(
            result.rule_commitment,
            self.anchor.commitment,
        )

        self.assertEqual(
            result.cardano_tx_id,
            self.anchor.cardano_tx_id,
        )

        self.assertEqual(
            self.tender.rule_version,
            2,
        )

        self.assertEqual(
            self.tender.published_at,
            result.published_at,
        )

        self.assertLess(
            result.published_at,
            self.tender.submission_deadline,
        )

        self.assertEqual(
            self.operation.state,
            "COMPLETED",
        )

        audit = self.db.add.call_args.args[0]

        self.assertIsInstance(
            audit,
            AuditLog,
        )

        self.assertEqual(
            audit.event_type,
            "TENDER_PUBLISHED",
        )

        self.assertNotIn(
            "private_salt",
            asdict(result),
        )

        self.assertNotIn(
            "payload",
            asdict(result),
        )

        self.db.commit.assert_called_once()

        self.db.rollback.assert_not_called()


    # TEST 2: Supplier authorization rejection.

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


    # TEST 3: Missing or inaccessible tender.

    def test_missing_tender(self):

        missing = Mock()

        missing.scalar_one_or_none.return_value = None

        self.db.execute.side_effect = [
            missing
        ]

        self.rejected(404)


    # TEST 4: Stale revision.

    def test_stale_revision(self):

        self.rejected(
            revision=1
        )


    # TEST 5: Expired tender.

    def test_expired_tender(self):

        self.tender.submission_deadline = (
            datetime.now(timezone.utc)
            - timedelta(seconds=1)
        )

        self.rejected()


    # TEST 6: Unconfirmed rule anchor.

    def test_pending_anchor(self):

        self.anchor.status = "pending"

        self.rejected()


    # TEST 7: Insufficient confirmations.

    def test_insufficient_confirmations(self):

        self.anchor.confirmations = 1

        self.rejected()


    # TEST 8: Incorrect blockchain network.

    def test_wrong_network(self):

        self.anchor.network = "mainnet"

        self.rejected()


    # TEST 9: Transaction mismatch.

    def test_transaction_mismatch(self):

        self.operation.cardano_tx_id = (
            "f" * 64
        )

        self.rejected()


    # TEST 10: Tampered stored payload.

    def test_tampered_stored_payload(self):

        self.anchor.payload["budget_minor"] = 1

        self.rejected()


    # TEST 11: Current rules changed after commitment.

    def test_current_rules_changed(self):

        self.builder.return_value["budget_minor"] = 1

        self.rejected()


    # TEST 12: Incorrect operation tender.

    def test_wrong_operation_tender(self):

        self.operation.tender_id = uuid4()

        self.rejected()


    # TEST 13: Duplicate publication.

    def test_already_published(self):

        self.tender.status = "published"

        self.tender.published_at = (
            datetime.now(timezone.utc)
        )

        self.rejected()


    # TEST 14: Request fingerprint mismatch.

    def test_request_digest_mismatch(self):

        self.operation.request_digest = (
            "0" * 64
        )

        self.rejected()


    # TEST 15: Incomplete blockchain operation.

    def test_incomplete_operation(self):

        self.operation.state = (
            "RECONCILIATION_REQUIRED"
        )

        self.rejected()


    # TEST 16: Commit failure handling.

    def test_commit_failure_rollback(self):

        self.db.commit.side_effect = RuntimeError(
            "Synthetic commit failure"
        )

        with self.assertRaises(RuntimeError):

            self.invoke()

        self.db.rollback.assert_called_once()


if __name__ == "__main__":

    unittest.main(verbosity=2)
