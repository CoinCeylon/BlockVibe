
import unittest

from datetime import datetime, timedelta, timezone

from pydantic import ValidationError

from app.schemas.publication import TenderPublishRequest

from app.services.publication_service import (
    derive_publication_state,
)


class PublicationStateTests(unittest.TestCase):

    def setUp(self):

        self.now = datetime.now(timezone.utc)

        self.digest = "a" * 64
        self.tx_id = "b" * 64

        self.draft = {
            "tender_status": "draft",
            "rule_commitment": None,
            "published_at": None,
            "submission_deadline": (
                self.now + timedelta(days=7)
            ),
            "now": self.now,
        }

        self.pending = {
            **self.draft,
            "rule_commitment": self.digest,
            "anchor_commitment": self.digest,
            "anchor_status": "pending",
            "anchor_network": "preprod",
            "operation_state": "PENDING",
        }

        self.confirmed = {
            **self.pending,
            "anchor_status": "confirmed",
            "anchor_tx_id": self.tx_id,
            "anchor_confirmed_at": self.now,
            "confirmations": 2,
            "operation_state": "COMPLETED",
            "operation_tx_id": self.tx_id,
        }

    def test_01_uncommitted_draft(self):

        self.assertEqual(
            derive_publication_state(**self.draft),
            "NOT_STARTED",
        )

    def test_02_expired_draft(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.draft,
                "submission_deadline": self.now,
            }),
            "EXPIRED",
        )

    def test_03_cancelled_draft(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.draft,
                "tender_status": "cancelled",
            }),
            "CANCELLED",
        )

    def test_04_pending_anchor(self):

        self.assertEqual(
            derive_publication_state(**self.pending),
            "PENDING",
        )

    def test_05_reconciliation_required(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.pending,
                "operation_state":
                    "RECONCILIATION_REQUIRED",
            }),
            "RECONCILIATION_REQUIRED",
        )

    def test_06_definitive_failure(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.pending,
                "operation_state": "FAILED",
                "anchor_status": "failed",
            }),
            "FAILED",
        )

    def test_07_confirmed_not_published(self):

        self.assertEqual(
            derive_publication_state(**self.confirmed),
            "CONFIRMED_AWAITING_PUBLICATION",
        )

    def test_08_published(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.confirmed,
                "tender_status": "published",
                "published_at": self.now,
            }),
            "PUBLISHED",
        )

    def test_09_closed_published_tender(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.confirmed,
                "tender_status": "closed",
                "published_at": self.now,
            }),
            "PUBLISHED",
        )

    def test_10_missing_anchor(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.draft,
                "rule_commitment": self.digest,
            }),
            "INCONSISTENT",
        )

    def test_11_commitment_mismatch(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.pending,
                "anchor_commitment": "c" * 64,
            }),
            "INCONSISTENT",
        )

    def test_12_wrong_network(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.confirmed,
                "anchor_network": "mainnet",
            }),
            "INCONSISTENT",
        )

    def test_13_insufficient_confirmations(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.confirmed,
                "confirmations": 1,
            }),
            "INCONSISTENT",
        )

    def test_14_transaction_mismatch(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.confirmed,
                "operation_tx_id": "c" * 64,
            }),
            "INCONSISTENT",
        )

    def test_15_published_without_confirmation(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.pending,
                "tender_status": "published",
                "published_at": self.now,
            }),
            "INCONSISTENT",
        )

    def test_16_expired_pending_operation(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.pending,
                "submission_deadline": self.now,
            }),
            "PENDING",
        )

    def test_17_publication_at_deadline(self):

        self.assertEqual(
            derive_publication_state(**{
                **self.confirmed,
                "tender_status": "published",
                "published_at": self.now,
                "submission_deadline": self.now,
            }),
            "INCONSISTENT",
        )

    def test_18_valid_publication_request(self):

        request = TenderPublishRequest(
            expected_rule_version=2,
        )

        self.assertEqual(
            request.expected_rule_version,
            2,
        )

    def test_19_invalid_revision(self):

        for revision in (0, -1, True, "2", 2.5):

            with self.subTest(revision=revision):

                with self.assertRaises(ValidationError):

                    TenderPublishRequest(
                        expected_rule_version=revision,
                    )

    def test_20_client_commitment_injection(self):

        with self.assertRaises(ValidationError):

            TenderPublishRequest.model_validate({
                "expected_rule_version": 2,
                "rule_commitment": self.digest,
            })

    def test_21_client_transaction_injection(self):

        with self.assertRaises(ValidationError):

            TenderPublishRequest.model_validate({
                "expected_rule_version": 2,
                "cardano_tx_id": self.tx_id,
            })

    def test_22_client_verification_injection(self):

        with self.assertRaises(ValidationError):

            TenderPublishRequest.model_validate({
                "expected_rule_version": 2,
                "verified": True,
            })


if __name__ == "__main__":

    unittest.main(verbosity=2)
