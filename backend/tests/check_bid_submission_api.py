"""Supplier submission HTTP and recovery tests."""

import os
import unittest

from dataclasses import replace
from datetime import datetime, timezone
from unittest.mock import AsyncMock, Mock, patch
from uuid import uuid4

from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app
from app.api import quotations as api

from app.core.authorization import (
    OrganizationContext,
    get_organization_context,
)

from app.core.database import get_db

from app.schemas.bid_submission import BidSubmissionStatus

from app.integrations.cardano import CardanoError
from app.integrations.cardano.schemas import AnchorReceipt

from app.services import bid_submission as service
from app.services.bid_prepare import PreparedBid


class SubmissionAPITests(unittest.TestCase):

    def setUp(self):

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Supplier",
            "supplier",
            "supplier",
        )

        self.quote_id = uuid4()
        self.now = datetime.now(timezone.utc)
        self.db = Mock()

        self.status = BidSubmissionStatus(
            quotation_id=self.quote_id,
            tender_id=uuid4(),
            status="draft",
            submission_state="NOT_STARTED",
            is_confirmed=True,
            deadline_passed=False,
            quotation_updated_at=self.now,
        )

        self.accepted = self.status.model_copy(
            update={
                "status": "accepted",
                "submission_state": "ACCEPTED",
                "bid_commitment": "a" * 64,
                "cardano_tx_id": "b" * 64,
                "confirmations": 2,
                "submission_sequence": 1,
                "submitted_at": self.now,
            }
        )

        old = app.dependency_overrides.copy()

        def restore():
            app.dependency_overrides.clear()
            app.dependency_overrides.update(old)

        self.addCleanup(restore)

        def context_override():
            return self.context

        def database_override():
            yield self.db

        app.dependency_overrides[
            get_organization_context
        ] = context_override

        app.dependency_overrides[get_db] = (
            database_override
        )

        environment = patch.dict(
            os.environ,
            {
                "FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION": "",
                "FAIRTENDER_APPROVED_BID_PAYLOAD_VERSION": "",
            },
        )

        environment.start()
        self.addCleanup(environment.stop)

        self.read = self.start_patch(
            patch.object(
                api,
                "get_submission_status",
                return_value=self.status,
            )
        )

        self.execute = self.start_patch(
            patch.object(
                api,
                "execute_submission_request",
                new_callable=AsyncMock,
            )
        )

        self.execute.return_value = self.accepted

        self.start_patch(
            patch.object(
                api.CardanoConfig,
                "from_env",
                return_value=Mock(),
            )
        )

        self.start_patch(
            patch.object(
                api.PrivatePDFStorage,
                "from_env",
                return_value=Mock(),
            )
        )

        self.client = TestClient(app)
        self.addCleanup(self.client.close)

        self.url = (
            f"/api/v1/quotations/{self.quote_id}"
        )

    def start_patch(self, patcher):

        value = patcher.start()
        self.addCleanup(patcher.stop)
        return value

    def enable(self):

        os.environ[
            "FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION"
        ] = service.RULE_PAYLOAD_VERSION

        os.environ[
            "FAIRTENDER_APPROVED_BID_PAYLOAD_VERSION"
        ] = service.BID_PAYLOAD_VERSION

    def submit(self, body=None):

        return self.client.post(
            self.url + "/submit",
            json=(
                {
                    "expected_updated_at":
                        self.now.isoformat(),
                }
                if body is None else body
            ),
        )

    def assert_blocked(self, response, status):

        self.assertEqual(
            response.status_code,
            status,
            response.text,
        )

        self.execute.assert_not_awaited()

    def test_read_submission_status(self):

        response = self.client.get(
            self.url + "/submission"
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.json()["submission_state"],
            "NOT_STARTED",
        )

        self.assertEqual(
            response.headers["Cache-Control"],
            "no-store",
        )

        self.assertNotIn(
            "private_salt",
            response.json(),
        )

    def test_foreign_quotation_rejected(self):

        self.read.side_effect = HTTPException(
            404, "Quotation not found."
        )

        self.assert_blocked(self.submit(), 404)

    def test_buyer_rejected(self):

        self.context = replace(
            self.context,
            role="buyer",
            organization_type="buyer",
        )

        self.assert_blocked(self.submit(), 403)
        self.read.assert_not_called()

    def test_disabled_submission(self):

        self.assert_blocked(self.submit(), 503)

    def test_stale_revision_rejected(self):

        response = self.submit({
            "expected_updated_at":
                "2020-01-01T00:00:00Z"
        })

        self.assert_blocked(response, 409)

    def test_unconfirmed_quotation_rejected(self):

        self.read.return_value = (
            self.status.model_copy(
                update={"is_confirmed": False}
            )
        )

        self.assert_blocked(self.submit(), 409)

    def test_accepted_submission_is_idempotent(self):

        self.read.return_value = self.accepted

        response = self.submit()

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.json()["submission_state"],
            "ACCEPTED",
        )

        self.execute.assert_not_awaited()

    def test_successful_dispatch(self):

        self.enable()

        async def execute(*args, **kwargs):

            self.db.close.assert_called_once()
            return self.accepted

        self.execute.side_effect = execute

        response = self.submit()

        self.assertEqual(
            response.status_code,
            200,
            response.text,
        )

        self.assertEqual(
            response.json()["submission_state"],
            "ACCEPTED",
        )

        self.execute.assert_awaited_once()

        args = self.execute.await_args.args

        self.assertEqual(args[0], self.context)
        self.assertEqual(args[1], self.quote_id)
        self.assertEqual(args[2], self.now)

    def test_uncertain_transaction(self):

        self.enable()

        self.execute.side_effect = CardanoError(
            "Synthetic internal error",
            code="TEST_UNCERTAIN",
            outcome="UNCERTAIN",
            operation="create_anchor",
        )

        response = self.submit()

        self.assertEqual(response.status_code, 409)

        self.assertNotIn(
            "Synthetic internal error",
            response.text,
        )

        self.execute.assert_awaited_once()

    def test_invalid_request(self):

        for body in (
            {},
            {
                "expected_updated_at":
                    "2026-12-12T10:00:00"
            },
            {
                "expected_updated_at":
                    self.now.isoformat(),
                "bid_commitment": "a" * 64,
            },
        ):

            with self.subTest(body=body):
                self.assert_blocked(
                    self.submit(body), 422
                )


class BidRecoveryTests(
    unittest.IsolatedAsyncioTestCase
):

    def setUp(self):

        self.context = OrganizationContext(
            uuid4(), uuid4(),
            "Synthetic Supplier",
            "supplier", "supplier",
        )

        self.prepared = PreparedBid(
            tender_id=uuid4(),
            quotation_id=uuid4(),
            anchor_id=uuid4(),
            operation_id=uuid4(),
            commitment="a" * 64,
            submission_sequence=1,
        )

        self.tx_id = "b" * 64

        self.receipt = AnchorReceipt(
            status="CONFIRMED",
            network="preprod",
            cardano_tx_id=self.tx_id,
            kind="bid",
            commitment=self.prepared.commitment,
            confirmations=2,
            block_height=100,
            explorer=(
                "https://preprod.cardanoscan.io/transaction/"
                + self.tx_id
            ),
        )

        self.cardano = AsyncMock()
        self.cardano.verify_anchor.return_value = (
            self.receipt
        )

        self.storage = Mock()

    async def recover(self, transaction_id):

        await service.recover_bid(
            self.context,
            self.prepared,
            transaction_id,
            cardano=self.cardano,
            storage=self.storage,
        )

    async def test_known_transaction_recovery(self):

        with patch.object(
            service,
            "run_database_phase",
        ) as database:

            await self.recover(self.tx_id)

        self.cardano.create_anchor.assert_not_awaited()

        self.cardano.get_anchor_operation.assert_not_awaited()

        self.cardano.verify_anchor.assert_awaited_once_with(
            tx_hash=self.tx_id,
            kind="bid",
            digest=self.prepared.commitment,
        )

        self.assertEqual(database.call_count, 2)

        self.assertIs(
            database.call_args_list[0].args[0],
            service.record_bid_transaction,
        )

        self.assertIs(
            database.call_args_list[1].args[0],
            service.finalize_bid,
        )

    async def test_unknown_transaction_recovery(self):

        self.cardano.get_anchor_operation.return_value = (
            Mock(
                network="preprod",
                kind="bid",
                commitment=self.prepared.commitment,
                state="COMPLETED",
                cardano_tx_id=self.tx_id,
                reported_tx_id=self.tx_id,
                in_progress=False,
            )
        )

        with patch.object(
            service,
            "run_database_phase",
        ) as database:

            await self.recover(None)

        self.cardano.get_anchor_operation.assert_awaited_once()

        self.cardano.verify_anchor.assert_awaited_once()

        self.cardano.create_anchor.assert_not_awaited()

        self.assertEqual(database.call_count, 2)

    async def test_mismatched_receipt_rejected(self):

        self.cardano.verify_anchor.return_value = (
            self.receipt.model_copy(
                update={"commitment": "c" * 64}
            )
        )

        with patch.object(
            service,
            "run_database_phase",
        ) as database:

            with self.assertRaises(HTTPException):

                await self.recover(self.tx_id)

        database.assert_not_called()
        self.cardano.create_anchor.assert_not_awaited()


if __name__ == "__main__":
    unittest.main(verbosity=2)
