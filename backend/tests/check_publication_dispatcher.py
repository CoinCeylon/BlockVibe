"""State-aware publication dispatcher tests."""

import unittest

from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch
from uuid import uuid4

from fastapi import HTTPException

from app.core.authorization import OrganizationContext

from app.services import publication_dispatcher as service


class PublicationDispatcherTests(
    unittest.IsolatedAsyncioTestCase
):

    def setUp(self):

        self.tender_id = uuid4()

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Buyer",
            "buyer",
            "buyer",
        )

        self.cardano = Mock()
        self.builder = Mock()

        self.final_status = SimpleNamespace(
            publication_state="PUBLISHED",
            rule_version=1,
            deadline_passed=False,
        )

        self.database = Mock()
        self.publish = AsyncMock()
        self.resume = AsyncMock()
        self.recover = AsyncMock()

        replacements = {
            "run_database_phase": self.database,
            "publish_new_tender": self.publish,
            "resume_pending_publication": self.resume,
            "recover_reported_rule_anchor": self.recover,
        }

        for name, replacement in replacements.items():

            patcher = patch.object(
                service,
                name,
                replacement,
            )

            patcher.start()
            self.addCleanup(patcher.stop)

    def initial_status(
        self,
        state,
        *,
        revision=1,
        expired=False,
    ):

        return SimpleNamespace(
            publication_state=state,
            rule_version=revision,
            deadline_passed=expired,
        )

    def configure(
        self,
        state,
        *,
        revision=1,
        expired=False,
    ):

        initial = self.initial_status(
            state,
            revision=revision,
            expired=expired,
        )

        def database_phase(function, *args, **kwargs):

            if function is service.get_publication_status:

                if not getattr(
                    database_phase,
                    "initial_read",
                    False,
                ):

                    database_phase.initial_read = True

                    return initial

                return self.final_status

            if function is service.finalize_tender_publication:

                return None

            raise AssertionError("Unexpected database phase.")

        self.database.side_effect = database_phase

    async def invoke(self):

        return await service.dispatch_publication(
            self.context,
            self.tender_id,
            1,
            cardano=self.cardano,
            build_rule_payload=self.builder,
        )

    def assert_no_submission(self):

        self.publish.assert_not_awaited()
        self.resume.assert_not_awaited()

    async def test_new_publication(self):

        self.configure("NOT_STARTED")

        self.assertIs(
            await self.invoke(),
            self.final_status,
        )

        self.publish.assert_awaited_once()
        self.resume.assert_not_awaited()
        self.recover.assert_not_awaited()

    async def test_pending_operation_resumed(self):

        self.configure("PENDING")

        await self.invoke()

        self.resume.assert_awaited_once()
        self.publish.assert_not_awaited()

    async def test_reported_transaction_recovered(self):

        self.configure("RECONCILIATION_REQUIRED")

        await self.invoke()

        self.recover.assert_awaited_once()
        self.assert_no_submission()

        self.database.assert_any_call(
            service.finalize_tender_publication,
            self.context,
            self.tender_id,
            1,
            build_rule_payload=self.builder,
        )

    async def test_unknown_transaction_not_resubmitted(self):

        self.configure("RECONCILIATION_REQUIRED")

        self.recover.side_effect = HTTPException(
            409,
            "Transaction lookup required.",
        )

        with self.assertRaises(HTTPException):

            await self.invoke()

        self.assert_no_submission()

        # Only the initial status lookup occurred.

        self.assertEqual(
            self.database.call_count,
            1,
        )

    async def test_confirmed_anchor_finalized(self):

        self.configure(
            "CONFIRMED_AWAITING_PUBLICATION"
        )

        await self.invoke()

        self.assert_no_submission()
        self.recover.assert_not_awaited()

        self.database.assert_any_call(
            service.finalize_tender_publication,
            self.context,
            self.tender_id,
            1,
            build_rule_payload=self.builder,
        )

    async def test_published_tender_returns_status(self):

        self.configure(
            "PUBLISHED",
            expired=True,
        )

        result = await self.invoke()

        self.assertEqual(
            result.publication_state,
            "PUBLISHED",
        )

        self.assert_no_submission()
        self.recover.assert_not_awaited()

        self.assertEqual(
            self.database.call_count,
            1,
        )

    async def test_expired_tender_rejected(self):

        self.configure(
            "NOT_STARTED",
            expired=True,
        )

        with self.assertRaises(HTTPException) as error:

            await self.invoke()

        self.assertEqual(
            error.exception.status_code,
            409,
        )

        self.assert_no_submission()

    async def test_stale_revision_rejected(self):

        self.configure(
            "NOT_STARTED",
            revision=2,
        )

        with self.assertRaises(HTTPException) as error:

            await self.invoke()

        self.assertEqual(
            error.exception.status_code,
            409,
        )

        self.assert_no_submission()

    async def test_inconsistent_state_rejected(self):

        self.configure("INCONSISTENT")

        with self.assertRaises(HTTPException):

            await self.invoke()

        self.assert_no_submission()
        self.recover.assert_not_awaited()

    async def test_failed_publication_not_retried(self):

        self.configure("FAILED")

        with self.assertRaises(HTTPException):

            await self.invoke()

        self.assert_no_submission()
        self.recover.assert_not_awaited()


if __name__ == "__main__":
    unittest.main(verbosity=2)
