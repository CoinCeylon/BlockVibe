"""Backend integration of authenticated anchor journal lookup."""

import unittest

from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch
from uuid import uuid4

from fastapi import HTTPException

from app.core.authorization import OrganizationContext

from app.services.publication_execution import ClaimedRuleAnchor

from app.services.publication_outcome import (
    VerifiedAnchorReceipt,
)

from app.services import publication_recovery as service


class AnchorLookupRecoveryTests(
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

        self.claim = ClaimedRuleAnchor(
            tender_id=uuid4(),
            anchor_id=uuid4(),
            operation_id=uuid4(),
            kind="rule",
            digest="a" * 64,
            attempt_count=1,
        )

        self.tx = "b" * 64

        self.unknown = service.ReportedRuleTransaction(
            claim=self.claim,
            transaction_id=None,
        )

        self.receipt = VerifiedAnchorReceipt(
            status="CONFIRMED",
            network="preprod",
            kind="rule",
            commitment=self.claim.digest,
            cardano_tx_id=self.tx,
            confirmations=2,
            block_height=100,
            explorer=(
                "https://preprod.cardanoscan.io/transaction/"
                + self.tx
            ),
        )

        self.cardano = Mock()

        self.cardano.get_anchor_operation = AsyncMock(
            return_value=self.evidence()
        )

        self.cardano.verify_anchor = AsyncMock(
            return_value=self.receipt
        )

        self.cardano.create_anchor = AsyncMock()

    def evidence(self, **changes):

        values = {
            "network": "preprod",
            "kind": "rule",
            "commitment": self.claim.digest,
            "state": "COMPLETED",
            "cardano_tx_id": self.tx,
            "reported_tx_id": None,
            "error_code": None,
            "in_progress": False,
        }

        values.update(changes)

        return SimpleNamespace(**values)

    async def invoke(self):

        return await service.recover_reported_rule_anchor(
            self.context,
            self.claim.tender_id,
            cardano=self.cardano,
        )

    async def test_completed_operation_recovered(self):

        with patch.object(
            service,
            "run_database_phase",
            side_effect=[self.unknown, None, None],
        ) as phase:

            result = await self.invoke()

        self.assertEqual(result, self.receipt)

        self.cardano.get_anchor_operation.assert_awaited_once_with(
            kind="rule",
            digest=self.claim.digest,
        )

        self.cardano.verify_anchor.assert_awaited_once_with(
            tx_hash=self.tx,
            kind="rule",
            digest=self.claim.digest,
        )

        self.assertEqual(phase.call_count, 3)

        phase.assert_any_call(
            service.record_reported_rule_transaction,
            self.context,
            self.claim,
            self.tx,
        )

        phase.assert_any_call(
            service.record_verified_rule_anchor,
            self.context,
            self.claim,
            self.receipt,
        )

        self.cardano.create_anchor.assert_not_awaited()

    async def test_reported_candidate_verified(self):

        self.cardano.get_anchor_operation.return_value = (
            self.evidence(
                state="RECONCILIATION_REQUIRED",
                cardano_tx_id=None,
                reported_tx_id=self.tx,
            )
        )

        with patch.object(
            service,
            "run_database_phase",
            side_effect=[self.unknown, None, None],
        ):

            self.assertEqual(
                await self.invoke(),
                self.receipt,
            )

        self.cardano.verify_anchor.assert_awaited_once()

        self.cardano.create_anchor.assert_not_awaited()

    async def test_known_transaction_skips_lookup(self):

        known = service.ReportedRuleTransaction(
            claim=self.claim,
            transaction_id=self.tx,
        )

        with patch.object(
            service,
            "run_database_phase",
            side_effect=[known, None],
        ) as phase:

            await self.invoke()

        self.assertEqual(phase.call_count, 2)

        self.cardano.get_anchor_operation.assert_not_awaited()

        self.cardano.create_anchor.assert_not_awaited()

    async def test_unsafe_journal_evidence_rejected(self):

        cases = (
            self.evidence(
                state="PENDING",
                in_progress=True,
            ),
            self.evidence(
                state="PENDING",
                in_progress=False,
            ),
            self.evidence(
                state="RECONCILIATION_REQUIRED",
                cardano_tx_id=None,
            ),
            self.evidence(
                reported_tx_id="c" * 64,
            ),
            self.evidence(
                commitment="d" * 64,
            ),
            self.evidence(
                cardano_tx_id=None,
                reported_tx_id=self.tx,
            ),
        )

        for evidence in cases:

            with self.subTest(evidence=evidence):

                self.cardano.get_anchor_operation.return_value = (
                    evidence
                )

                with patch.object(
                    service,
                    "run_database_phase",
                    return_value=self.unknown,
                ) as phase:

                    with self.assertRaises(HTTPException):

                        await self.invoke()

                    self.assertEqual(phase.call_count, 1)

        self.cardano.verify_anchor.assert_not_awaited()

        self.cardano.create_anchor.assert_not_awaited()

    async def test_lookup_failure_preserves_uncertainty(self):

        self.cardano.get_anchor_operation.side_effect = (
            RuntimeError("Synthetic lookup failure")
        )

        with patch.object(
            service,
            "run_database_phase",
            return_value=self.unknown,
        ) as phase:

            with self.assertRaises(RuntimeError):

                await self.invoke()

            self.assertEqual(phase.call_count, 1)

        self.cardano.verify_anchor.assert_not_awaited()

        self.cardano.create_anchor.assert_not_awaited()

    async def test_verification_failure_does_not_persist(self):

        self.cardano.verify_anchor.side_effect = (
            RuntimeError("Synthetic verification failure")
        )

        with patch.object(
            service,
            "run_database_phase",
            return_value=self.unknown,
        ) as phase:

            with self.assertRaises(RuntimeError):

                await self.invoke()

            self.assertEqual(phase.call_count, 1)

        self.cardano.create_anchor.assert_not_awaited()

    async def test_mismatched_receipt_not_persisted(self):

        self.cardano.verify_anchor.return_value = (
            self.receipt.model_copy(
                update={"cardano_tx_id": "c" * 64}
            )
        )

        with patch.object(
            service,
            "run_database_phase",
            return_value=self.unknown,
        ) as phase:

            with self.assertRaises(RuntimeError):

                await self.invoke()

            self.assertEqual(phase.call_count, 1)

        self.cardano.create_anchor.assert_not_awaited()


if __name__ == "__main__":
    unittest.main(verbosity=2)
