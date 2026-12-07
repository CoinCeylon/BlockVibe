"""Known-transaction publication recovery tests."""

import unittest

from dataclasses import replace
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch
from uuid import uuid4

from fastapi import HTTPException

from app.core.authorization import OrganizationContext

from app.services.publication_execution import ClaimedRuleAnchor

from app.services.publication_outcome import VerifiedAnchorReceipt

from app.services.publication_recovery import (
    ReportedRuleTransaction,
    load_reported_rule_transaction,
    recover_reported_rule_anchor,
)


MODULE = "app.services.publication_recovery"


class PublicationRecoveryTests(unittest.IsolatedAsyncioTestCase):

    def setUp(self):

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Buyer",
            "buyer",
            "buyer",
        )

        self.tender_id = uuid4()

        self.claim = ClaimedRuleAnchor(
            tender_id=self.tender_id,
            anchor_id=uuid4(),
            operation_id=uuid4(),
            kind="rule",
            digest="a" * 64,
            attempt_count=1,
        )

        self.transaction_id = "b" * 64

        self.recovery = ReportedRuleTransaction(
            claim=self.claim,
            transaction_id=self.transaction_id,
        )

        self.receipt = VerifiedAnchorReceipt(
            status="CONFIRMED",
            network="preprod",
            cardano_tx_id=self.transaction_id,
            kind="rule",
            commitment=self.claim.digest,
            confirmations=2,
            block_height=100,
            explorer=(
                "https://preprod.cardanoscan.io/transaction/"
                + self.transaction_id
            ),
        )

        self.cardano = Mock()

        self.cardano.verify_anchor = AsyncMock(
            return_value=self.receipt
        )

        self.cardano.create_anchor = AsyncMock()

        self.db = Mock()

        self.tender = SimpleNamespace(id=self.tender_id)

        self.anchor = SimpleNamespace(
            id=self.claim.anchor_id,
            commitment=self.claim.digest,
        )

        self.operation = SimpleNamespace(
            id=self.claim.operation_id,
            attempt_count=1,
            reported_tx_id=self.transaction_id,
        )

        self.tender_query = Mock()

        self.tender_query.scalar_one_or_none.return_value = (
            self.tender
        )

        self.operation_query = Mock()

        self.operation_query.all.return_value = [
            (self.anchor, self.operation)
        ]

        self.db.execute.side_effect = [
            self.tender_query,
            self.operation_query,
        ]

        patcher = patch(
            f"{MODULE}.lock_claimed_records",
            return_value=(
                self.tender,
                self.anchor,
                self.operation,
            ),
        )

        self.lock = patcher.start()

        self.addCleanup(patcher.stop)

    def load(self):

        return load_reported_rule_transaction(
            self.db,
            self.context,
            self.tender_id,
        )

    def test_load_reported_transaction(self):

        result = self.load()

        self.assertEqual(result, self.recovery)

        self.lock.assert_called_once()

        self.db.rollback.assert_called_once()

        self.db.commit.assert_not_called()

    def test_missing_transaction_rejected(self):

        self.operation.reported_tx_id = None

        with self.assertRaises(HTTPException) as caught:

            self.load()

        self.assertEqual(caught.exception.status_code, 409)

        self.db.rollback.assert_called_once()

    def test_foreign_tender_rejected(self):

        self.tender_query.scalar_one_or_none.return_value = None

        with self.assertRaises(HTTPException) as caught:

            self.load()

        self.assertEqual(caught.exception.status_code, 404)

        self.lock.assert_not_called()

    def test_inconsistent_operation_count(self):

        self.operation_query.all.return_value = []

        with self.assertRaises(HTTPException) as caught:

            self.load()

        self.assertEqual(caught.exception.status_code, 409)

        self.lock.assert_not_called()

    async def invoke(self):

        return await recover_reported_rule_anchor(
            self.context,
            self.tender_id,
            cardano=self.cardano,
        )

    async def test_successful_recovery(self):

        with patch(
            f"{MODULE}.run_database_phase",
            side_effect=[self.recovery, None],
        ) as phase:

            result = await self.invoke()

        self.assertEqual(result, self.receipt)

        self.cardano.verify_anchor.assert_awaited_once_with(
            tx_hash=self.transaction_id,
            kind="rule",
            digest=self.claim.digest,
        )

        self.cardano.create_anchor.assert_not_awaited()

        self.assertEqual(phase.call_count, 2)

        persist_call = phase.call_args_list[1]

        self.assertEqual(
            persist_call.args[2],
            self.claim,
        )

        self.assertEqual(
            persist_call.args[3],
            self.receipt,
        )

    async def test_verification_failure(self):

        self.cardano.verify_anchor.side_effect = RuntimeError(
            "Synthetic verification failure"
        )

        with patch(
            f"{MODULE}.run_database_phase",
            return_value=self.recovery,
        ) as phase:

            with self.assertRaises(RuntimeError):

                await self.invoke()

        self.assertEqual(phase.call_count, 1)

        self.cardano.create_anchor.assert_not_awaited()

    async def test_receipt_mismatch(self):

        self.cardano.verify_anchor.return_value = (
            self.receipt.model_copy(
                update={"commitment": "c" * 64}
            )
        )

        with patch(
            f"{MODULE}.run_database_phase",
            return_value=self.recovery,
        ) as phase:

            with self.assertRaises(RuntimeError):

                await self.invoke()

        self.assertEqual(phase.call_count, 1)

        self.cardano.create_anchor.assert_not_awaited()

    async def test_supplier_rejected(self):

        self.context = replace(
            self.context,
            role="supplier",
            organization_type="supplier",
        )

        with patch(
            f"{MODULE}.run_database_phase",
        ) as phase:

            with self.assertRaises(HTTPException) as caught:

                await self.invoke()

        self.assertEqual(caught.exception.status_code, 403)

        phase.assert_not_called()

        self.cardano.verify_anchor.assert_not_awaited()

        self.cardano.create_anchor.assert_not_awaited()

    async def test_unknown_transaction_never_submitted(self):

        with patch(
            f"{MODULE}.run_database_phase",
            side_effect=HTTPException(
                409,
                "Transaction lookup required.",
            ),
        ):

            with self.assertRaises(HTTPException):

                await self.invoke()

        self.cardano.verify_anchor.assert_not_awaited()

        self.cardano.create_anchor.assert_not_awaited()


if __name__ == "__main__":
    unittest.main(verbosity=2)
