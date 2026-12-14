
"""Mocked asynchronous publication orchestration tests."""

import asyncio
import unittest

from contextlib import contextmanager
from dataclasses import replace
from datetime import datetime, timezone
from unittest.mock import AsyncMock, Mock, patch
from uuid import uuid4

from fastapi import HTTPException

from app.core.authorization import OrganizationContext

from app.integrations.cardano import (
    AnchorReceipt,
    CardanoClient,
    CardanoHealth,
    CardanoUncertainOutcomeError,
    CardanoTransportError,
)

from app.services.publication_prepare import (
    PreparedRuleAnchor,
)

from app.services.publication_execution import (
    ClaimedRuleAnchor,
)

from app.services.publication_finalize import (
    PublishedTender,
)

from app.services.publication_outcome import (
    VerifiedAnchorReceipt,
)

from app.services.publication_orchestrator import (
    publish_new_tender,
)


MODULE = "app.services.publication_orchestrator"


class PublicationOrchestratorTests(
    unittest.IsolatedAsyncioTestCase
):

    def setUp(self):

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Buyer",
            "buyer",
            "buyer",
        )

        self.tender_id = uuid4()
        self.anchor_id = uuid4()
        self.operation_id = uuid4()

        self.digest = "a" * 64
        self.tx_id = "b" * 64

        self.events = []
        self.active_sessions = 0

        self.builder = Mock()

        self.prepared = PreparedRuleAnchor(
            tender_id=self.tender_id,
            rule_version=2,
            anchor_id=self.anchor_id,
            operation_id=self.operation_id,
            commitment=self.digest,
        )

        self.claim = ClaimedRuleAnchor(
            tender_id=self.tender_id,
            anchor_id=self.anchor_id,
            operation_id=self.operation_id,
            kind="rule",
            digest=self.digest,
            attempt_count=1,
        )

        self.published = PublishedTender(
            tender_id=self.tender_id,
            rule_version=2,
            rule_commitment=self.digest,
            cardano_tx_id=self.tx_id,
            published_at=datetime.now(timezone.utc),
        )

        self.health = CardanoHealth(
            service="FairTender Cardano API",
            status="running",
            network="preprod",
            authorization_mode="DEMO",
            busy=False,
        )

        self.receipt = AnchorReceipt(
            status="CONFIRMED",
            network="preprod",
            cardano_tx_id=self.tx_id,
            kind="rule",
            commitment=self.digest,
            confirmations=3,
            block_height=123456,
            explorer=(
                "https://preprod.cardanoscan.io/transaction/"
                + self.tx_id
            ),
        )

        # Simulate separate database sessions.

        @contextmanager
        def fake_session():

            self.active_sessions += 1
            self.events.append("session_open")

            try:

                yield Mock()

            finally:

                self.active_sessions -= 1
                self.events.append("session_close")

        self.start_patch(
            "SessionLocal",
            side_effect=fake_session,
        )

        self.prepare = self.mock_db_phase(
            "prepare_rule_anchor",
            "prepare",
            self.prepared,
        )

        self.claim_operation = self.mock_db_phase(
            "claim_rule_anchor",
            "claim",
            self.claim,
        )

        self.report = self.mock_db_phase(
            "record_reported_rule_transaction",
            "report",
            None,
        )

        self.record = self.mock_db_phase(
            "record_verified_rule_anchor",
            "record_verified",
            None,
        )

        self.finalize = self.mock_db_phase(
            "finalize_tender_publication",
            "finalize",
            self.published,
        )

        # Simulate the actual asynchronous Cardano API.

        self.cardano = Mock(spec=CardanoClient)

        self.cardano.health = self.mock_network_phase(
            "health",
            self.health,
        )

        self.cardano.create_anchor = (
            self.mock_network_phase(
                "create_anchor",
                self.receipt,
            )
        )

        self.cardano.verify_anchor = (
            self.mock_network_phase(
                "verify_anchor",
                self.receipt,
            )
        )


    def start_patch(self, name, **kwargs):

        patcher = patch(
            f"{MODULE}.{name}",
            **kwargs,
        )

        result = patcher.start()

        self.addCleanup(patcher.stop)

        return result


    def mock_db_phase(
        self,
        function_name,
        event_name,
        result,
    ):

        def execute(*args, **kwargs):

            self.assertEqual(
                self.active_sessions,
                1,
            )

            self.events.append(event_name)

            return result

        return self.start_patch(
            function_name,
            side_effect=execute,
        )


    def mock_network_phase(
        self,
        event_name,
        result,
    ):

        async def execute(*args, **kwargs):

            self.assertEqual(
                self.active_sessions,
                0,
                "Database session held during network request.",
            )

            self.events.append(event_name)

            return result

        return AsyncMock(
            side_effect=execute
        )


    async def invoke(
        self,
        context=None,
        revision=2,
    ):

        return await publish_new_tender(
            context=context or self.context,

            tender_id=self.tender_id,

            expected_rule_version=revision,

            cardano=self.cardano,

            build_rule_payload=self.builder,
        )


    # TEST 1: Full publication sequence.

    async def test_successful_publication(self):

        result = await self.invoke()

        self.assertEqual(
            result,
            self.published,
        )

        self.assertEqual(
            self.events,
            [
                "health",

                "session_open",
                "prepare",
                "session_close",

                "session_open",
                "claim",
                "session_close",

                "create_anchor",

                "session_open",
                "report",
                "session_close",

                "verify_anchor",

                "session_open",
                "record_verified",
                "session_close",

                "session_open",
                "finalize",
                "session_close",
            ],
        )

        self.cardano.create_anchor.assert_awaited_once_with(
            kind="rule",
            digest=self.digest,
        )

        self.cardano.verify_anchor.assert_awaited_once_with(
            tx_hash=self.tx_id,
            kind="rule",
            digest=self.digest,
        )

        self.assertEqual(
            self.report.call_args.args[-1],
            self.tx_id,
        )

        receipt = self.record.call_args.args[-1]

        self.assertIsInstance(
            receipt,
            VerifiedAnchorReceipt,
        )

        self.assertEqual(
            receipt.cardano_tx_id,
            self.tx_id,
        )

        self.assertEqual(
            self.active_sessions,
            0,
        )


    # TEST 2: Unauthorized supplier.

    async def test_supplier_rejected(self):

        supplier = replace(
            self.context,
            role="supplier",
            organization_type="supplier",
        )

        with self.assertRaises(HTTPException) as caught:

            await self.invoke(context=supplier)

        self.assertEqual(
            caught.exception.status_code,
            403,
        )

        self.cardano.health.assert_not_awaited()
        self.prepare.assert_not_called()


    # TEST 3: Invalid revision.

    async def test_invalid_revision(self):

        with self.assertRaises(HTTPException) as caught:

            await self.invoke(revision=True)

        self.assertEqual(
            caught.exception.status_code,
            422,
        )

        self.cardano.health.assert_not_awaited()


    # TEST 4: Busy blockchain service.

    async def test_busy_service(self):

        self.cardano.health.side_effect = None

        self.cardano.health.return_value = (
            self.health.model_copy(
                update={"busy": True}
            )
        )

        with self.assertRaises(HTTPException) as caught:

            await self.invoke()

        self.assertEqual(
            caught.exception.status_code,
            503,
        )

        self.prepare.assert_not_called()
        self.cardano.create_anchor.assert_not_awaited()


    # TEST 5: Preparation failure.

    async def test_preparation_failure(self):

        self.prepare.side_effect = HTTPException(
            409,
            "Synthetic revision conflict.",
        )

        with self.assertRaises(HTTPException):

            await self.invoke()

        self.claim_operation.assert_not_called()
        self.cardano.create_anchor.assert_not_awaited()

        self.assertEqual(self.active_sessions, 0)


    # TEST 6: Operation already claimed.

    async def test_claim_failure(self):

        self.claim_operation.side_effect = HTTPException(
            409,
            "Operation already attempted.",
        )

        with self.assertRaises(HTTPException):

            await self.invoke()

        self.cardano.create_anchor.assert_not_awaited()

        self.assertEqual(self.active_sessions, 0)


    # TEST 7: Claim does not match preparation.

    async def test_claim_mismatch(self):

        self.claim_operation.side_effect = None

        self.claim_operation.return_value = replace(
            self.claim,
            digest="c" * 64,
        )

        with self.assertRaises(RuntimeError):

            await self.invoke()

        self.cardano.create_anchor.assert_not_awaited()


    # TEST 8: Uncertain submission.
    # No automatic retry or finalization.

    async def test_uncertain_submission(self):

        self.cardano.create_anchor.side_effect = (
            CardanoUncertainOutcomeError(
                "Synthetic submission timeout",
                code="TIMEOUT",
                operation="create_anchor",
                outcome="UNCERTAIN",
            )
        )

        with self.assertRaises(
            CardanoUncertainOutcomeError
        ):

            await self.invoke()

        self.cardano.create_anchor.assert_awaited_once()

        self.report.assert_not_called()

        self.cardano.verify_anchor.assert_not_awaited()

        self.record.assert_not_called()
        self.finalize.assert_not_called()


    # TEST 9: Database failure while reporting tx.

    async def test_report_failure(self):

        self.report.side_effect = RuntimeError(
            "Synthetic reporting database failure"
        )

        with self.assertRaises(RuntimeError):

            await self.invoke()

        self.cardano.create_anchor.assert_awaited_once()

        self.cardano.verify_anchor.assert_not_awaited()

        self.record.assert_not_called()
        self.finalize.assert_not_called()

        self.assertEqual(self.active_sessions, 0)


    # TEST 10: Verification transport failure.

    async def test_verification_failure(self):

        self.cardano.verify_anchor.side_effect = (
            CardanoTransportError(
                "Synthetic verification timeout",
                code="TIMEOUT",
                operation="verify_anchor",
                outcome="READ_FAILED",
            )
        )

        with self.assertRaises(CardanoTransportError):

            await self.invoke()

        self.report.assert_called_once()

        self.cardano.create_anchor.assert_awaited_once()

        self.record.assert_not_called()
        self.finalize.assert_not_called()


    # TEST 11: Mismatched verification receipt.

    async def test_verification_mismatch(self):

        self.cardano.verify_anchor.side_effect = None

        self.cardano.verify_anchor.return_value = (
            self.receipt.model_copy(
                update={"commitment": "c" * 64}
            )
        )

        with self.assertRaises(RuntimeError):

            await self.invoke()

        self.record.assert_not_called()
        self.finalize.assert_not_called()


    # TEST 12: Verified outcome persistence fails.

    async def test_record_failure(self):

        self.record.side_effect = RuntimeError(
            "Synthetic outcome persistence failure"
        )

        with self.assertRaises(RuntimeError):

            await self.invoke()

        self.cardano.verify_anchor.assert_awaited_once()

        self.finalize.assert_not_called()

        self.assertEqual(self.active_sessions, 0)


    # TEST 13: Publication finalization fails.

    async def test_finalization_failure(self):

        self.finalize.side_effect = HTTPException(
            409,
            "Synthetic expired tender.",
        )

        with self.assertRaises(HTTPException):

            await self.invoke()

        self.record.assert_called_once()

        self.cardano.create_anchor.assert_awaited_once()

        self.assertEqual(self.active_sessions, 0)


    # TEST 14: Submission cancellation propagates.

    async def test_submission_cancelled(self):

        self.cardano.create_anchor.side_effect = (
            asyncio.CancelledError()
        )

        with self.assertRaises(asyncio.CancelledError):

            await self.invoke()

        self.cardano.create_anchor.assert_awaited_once()

        self.report.assert_not_called()
        self.record.assert_not_called()
        self.finalize.assert_not_called()

        self.assertEqual(self.active_sessions, 0)


if __name__ == "__main__":

    unittest.main(verbosity=2)
