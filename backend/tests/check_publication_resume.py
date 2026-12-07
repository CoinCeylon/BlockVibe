"""Focused pending publication recovery tests."""

import unittest

from dataclasses import replace
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch
from uuid import uuid4

from fastapi import HTTPException

from app.core.authorization import OrganizationContext
from app.core.commitments import commitment

from app.services.publication_prepare import PreparedRuleAnchor

from app.services.publication_resume import (
    load_pending_publication,
    resume_pending_publication,
)


MODULE = "app.services.publication_resume"


class PublicationResumeTests(unittest.IsolatedAsyncioTestCase):

    def setUp(self):

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Buyer",
            "buyer",
            "buyer",
        )

        self.tender_id = uuid4()

        self.payload = {
            "tender_id": str(self.tender_id),
            "synthetic_only": True,
        }

        salt = "a" * 64

        digest = commitment(
            "rule",
            self.payload,
            salt,
        )

        self.tender = SimpleNamespace(
            id=self.tender_id,
            status="draft",
            published_at=None,
            frozen_bid_set=None,
            rule_commitment=digest,
            rule_version=1,
            submission_deadline=(
                datetime.now(timezone.utc)
                + timedelta(days=1)
            ),
        )

        self.anchor = SimpleNamespace(
            id=uuid4(),
            commitment=digest,
            payload=self.payload,
            private_salt=salt,
            status="pending",
        )

        self.operation = SimpleNamespace(
            id=uuid4(),
            state="PENDING",
            attempt_count=0,
            last_attempt_at=None,
            reported_tx_id=None,
            cardano_tx_id=None,
            completed_at=None,
            error_code=None,
        )

        self.prepared = PreparedRuleAnchor(
            tender_id=self.tender_id,
            rule_version=1,
            anchor_id=self.anchor.id,
            operation_id=self.operation.id,
            commitment=digest,
        )

        self.db = Mock()

        self.tender_query = Mock()
        self.tender_query.scalar_one_or_none.return_value = (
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
            self.tender_query,
            anchor_query,
            operation_query,
        ]

        self.builder = Mock(
            return_value=self.payload.copy()
        )

        self.cardano = Mock()

        self.cardano.health = AsyncMock(
            return_value=SimpleNamespace(busy=False)
        )

    def load(self):

        return load_pending_publication(
            self.db,
            self.context,
            self.tender_id,
            1,
            build_rule_payload=self.builder,
        )

    def reject_load(self, status):

        with self.assertRaises(HTTPException) as caught:
            self.load()

        self.assertEqual(caught.exception.status_code, status)

        self.db.commit.assert_not_called()
        self.db.rollback.assert_called_once()

    def test_load_untouched_operation(self):

        self.assertEqual(self.load(), self.prepared)

        self.db.rollback.assert_called_once()
        self.db.commit.assert_not_called()

    def test_attempted_operation_rejected(self):

        self.operation.attempt_count = 1

        self.reject_load(409)

    def test_uncertain_operation_rejected(self):

        self.operation.state = "RECONCILIATION_REQUIRED"

        self.reject_load(409)

    def test_reported_transaction_rejected(self):

        self.operation.reported_tx_id = "b" * 64

        self.reject_load(409)

    def test_changed_payload_rejected(self):

        self.builder.return_value = {
            **self.payload,
            "changed": True,
        }

        self.reject_load(409)

    def test_stale_revision_rejected(self):

        self.tender.rule_version = 2

        self.reject_load(409)

    def test_foreign_tender_rejected(self):

        self.tender_query.scalar_one_or_none.return_value = None

        self.reject_load(404)

    def test_expired_tender_rejected(self):

        self.tender.submission_deadline = (
            datetime.now(timezone.utc)
            - timedelta(seconds=1)
        )

        self.reject_load(409)

    async def resume(self):

        return await resume_pending_publication(
            self.context,
            self.tender_id,
            1,
            cardano=self.cardano,
            build_rule_payload=self.builder,
        )

    async def test_resume_original_operation(self):

        result = object()

        with (
            patch(
                f"{MODULE}.run_database_phase",
                return_value=self.prepared,
            ),
            patch(
                f"{MODULE}.execute_prepared_rule_anchor",
                new_callable=AsyncMock,
                return_value=result,
            ) as execute,
        ):

            actual = await self.resume()

        self.assertIs(actual, result)

        execute.assert_awaited_once_with(
            self.context,
            self.tender_id,
            1,
            prepared=self.prepared,
            cardano=self.cardano,
            build_rule_payload=self.builder,
        )

    async def test_busy_service_rejected(self):

        self.cardano.health.return_value = (
            SimpleNamespace(busy=True)
        )

        with (
            patch(
                f"{MODULE}.run_database_phase",
                return_value=self.prepared,
            ),
            patch(
                f"{MODULE}.execute_prepared_rule_anchor",
                new_callable=AsyncMock,
            ) as execute,
        ):

            with self.assertRaises(HTTPException) as caught:
                await self.resume()

        self.assertEqual(caught.exception.status_code, 503)

        execute.assert_not_awaited()

    async def test_supplier_rejected(self):

        self.context = replace(
            self.context,
            role="supplier",
            organization_type="supplier",
        )

        with patch(
            f"{MODULE}.run_database_phase"
        ) as phase:

            with self.assertRaises(HTTPException) as caught:
                await self.resume()

        self.assertEqual(caught.exception.status_code, 403)

        phase.assert_not_called()
        self.cardano.health.assert_not_awaited()


if __name__ == "__main__":
    unittest.main(verbosity=2)
