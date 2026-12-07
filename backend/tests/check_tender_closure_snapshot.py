"""Complete accepted-bid snapshot tests."""

import unittest

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import HTTPException

from app.core.authorization import OrganizationContext

from app.core.commitments import (
    COMMITMENT_VERSION,
    canonical,
    commitment,
    sha256,
)

from app.services.tender_closure import (
    lock_closure_snapshot,
)


MODULE = "app.services.tender_closure"


class ClosureSnapshotTests(unittest.TestCase):

    def setUp(self):

        self.now = datetime.now(timezone.utc)

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Buyer",
            "buyer",
            "buyer",
        )

        self.tender = SimpleNamespace(
            id=uuid4(),
            status="published",
            published_at=self.now - timedelta(days=2),
            submission_deadline=self.now - timedelta(hours=1),
            closed_at=None,
            frozen_bid_set=None,
            rule_version=1,
        )

        rule_payload = {
            "tender_id": str(self.tender.id),
            "synthetic_only": True,
        }

        self.rule_anchor = self.make_anchor(
            "rule",
            rule_payload,
        )

        self.tender.rule_commitment = (
            self.rule_anchor.commitment
        )

        self.quotations = []
        self.commitments = []
        self.anchors = [self.rule_anchor]

        self.operations = [
            self.make_operation(self.rule_anchor)
        ]

        self.db = Mock()

        self.publication = patch(
            f"{MODULE}.get_publication_status",
            return_value=SimpleNamespace(
                publication_state="PUBLISHED"
            ),
        )

        self.publication.start()
        self.addCleanup(self.publication.stop)

    def make_anchor(
        self,
        kind,
        payload,
        quotation_id=None,
    ):

        salt = uuid4().hex + uuid4().hex

        digest = commitment(
            kind,
            payload,
            salt,
        )

        tx_id = uuid4().hex + uuid4().hex

        return SimpleNamespace(
            id=uuid4(),
            tender_id=self.tender.id,
            quotation_id=quotation_id,
            kind=kind,
            payload=payload,
            private_salt=salt,
            commitment=digest,
            encoding_version=COMMITMENT_VERSION,
            network="preprod",
            status="confirmed",
            confirmations=2,
            cardano_tx_id=tx_id,
            confirmed_at=self.now - timedelta(hours=3),
            block_height=100,
        )

    def make_operation(self, anchor):

        return SimpleNamespace(
            id=uuid4(),
            tender_id=self.tender.id,
            anchor_id=anchor.id,
            contract_id=None,
            operation_type="anchor",
            state="COMPLETED",
            cardano_tx_id=anchor.cardano_tx_id,
            reported_tx_id=anchor.cardano_tx_id,
            idempotency_key=(
                f"anchor:{anchor.kind}:{anchor.commitment}"
            ),
            request_digest=sha256(
                canonical({
                    "kind": anchor.kind,
                    "digest": anchor.commitment,
                }).encode("utf-8")
            ),
            attempt_count=1,
            last_attempt_at=(
                anchor.confirmed_at - timedelta(minutes=1)
            ),
            completed_at=anchor.confirmed_at,
            error_code=None,
        )

    def add_bid(self, sequence):

        quote = SimpleNamespace(
            id=uuid4(),
            status="accepted",
            confirmed_by=uuid4(),
            submitted_at=self.now - timedelta(hours=2),
            submission_sequence=sequence,
        )

        payload = {
            "tender_id": str(self.tender.id),
            "bid_id": str(quote.id),
            "synthetic_only": True,
        }

        anchor = self.make_anchor(
            "bid",
            payload,
            quote.id,
        )

        record = SimpleNamespace(
            quotation_id=quote.id,
            commitment_hash=anchor.commitment,
            private_salt=anchor.private_salt,
            payload=payload.copy(),
            encoding_version=COMMITMENT_VERSION,
        )

        self.quotations.append(quote)
        self.anchors.append(anchor)
        self.operations.append(
            self.make_operation(anchor)
        )
        self.commitments.append(record)

        return quote

    def invoke(self):

        tender_query = Mock()

        tender_query.scalar_one_or_none.return_value = (
            self.tender
        )

        queries = [tender_query]

        for records in (
            self.quotations,
            self.anchors,
            self.operations,
            self.commitments,
        ):

            query = Mock()

            query.scalars.return_value.all.return_value = (
                records
            )

            queries.append(query)

        self.db.execute.side_effect = queries

        return lock_closure_snapshot(
            self.db,
            self.context,
            self.tender.id,
            1,
        )

    def reject(self):

        with self.assertRaises(HTTPException) as caught:

            self.invoke()

        self.assertEqual(caught.exception.status_code, 409)

        self.db.commit.assert_not_called()

    def test_all_accepted_bids_included(self):

        second = self.add_bid(2)
        first = self.add_bid(1)

        snapshot = self.invoke()

        self.assertEqual(
            [bid.quotation_id for bid in snapshot.bids],
            [first.id, second.id],
        )

        self.assertEqual(
            [bid.submission_sequence for bid in snapshot.bids],
            [1, 2],
        )

        self.assertEqual(
            snapshot.rule_commitment,
            self.tender.rule_commitment,
        )

        self.db.commit.assert_not_called()

    def test_empty_bid_snapshot(self):

        snapshot = self.invoke()

        self.assertEqual(snapshot.bids, ())

    def test_unsubmitted_draft_excluded(self):

        accepted = self.add_bid(1)

        self.quotations.append(
            SimpleNamespace(
                id=uuid4(),
                status="draft",
                submitted_at=None,
                submission_sequence=None,
            )
        )

        snapshot = self.invoke()

        self.assertEqual(len(snapshot.bids), 1)

        self.assertEqual(
            snapshot.bids[0].quotation_id,
            accepted.id,
        )

    def test_missing_bid_anchor(self):

        self.add_bid(1)

        self.anchors.pop()
        self.operations.pop()

        self.reject()

    def test_unresolved_bid_operation(self):

        self.add_bid(1)

        self.operations[-1].state = (
            "RECONCILIATION_REQUIRED"
        )

        self.reject()

    def test_tampered_bid_payload(self):

        self.add_bid(1)

        self.commitments[-1].payload["changed"] = True

        self.reject()

    def test_duplicate_submission_sequence(self):

        self.add_bid(1)
        self.add_bid(1)

        self.reject()

    def test_late_submission_rejected(self):

        quote = self.add_bid(1)

        quote.submitted_at = (
            self.tender.submission_deadline
        )

        self.reject()

    def test_tampered_rule_payload(self):

        self.rule_anchor.payload["changed"] = True

        self.reject()

    def test_cross_tender_anchor(self):

        self.add_bid(1)

        self.anchors[-1].tender_id = uuid4()

        self.reject()

    def test_cross_tender_operation(self):

        self.add_bid(1)

        self.operations[-1].tender_id = uuid4()

        self.reject()

    def test_duplicate_commitment_records(self):

        self.add_bid(1)

        self.commitments.append(self.commitments[0])

        self.reject()


if __name__ == "__main__":

    unittest.main(verbosity=2)
