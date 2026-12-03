
import unittest

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

from fastapi import HTTPException

from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext

from app.models import Quotation, AuditLog

from app.schemas.quotation import QuotationCreateRequest

from app.services.quotation_service import (
    accessible_quotations,
    lock_open_tender,
    create_draft_quotation,
    get_quotation,
)


def scalar_result(value):

    result = MagicMock()

    result.scalar_one_or_none.return_value = value

    return result


def list_result(values):

    result = MagicMock()

    result.scalars.return_value.all.return_value = values

    return result


class QuotationServiceTests(unittest.TestCase):

    def setUp(self):

        self.now = datetime.now(timezone.utc)

        self.tender_id = uuid4()

        self.supplier_id = uuid4()

        self.user_id = uuid4()

        self.context = OrganizationContext(
            user_id=self.user_id,
            organization_id=self.supplier_id,
            organization_name="Synthetic Supplier",
            organization_type="supplier",
            role="supplier",
        )

        self.request = QuotationCreateRequest(
            tender_id=self.tender_id,
        )

        # In-memory synthetic tender.
        # Never inserted into Supabase.

        self.tender = SimpleNamespace(
            id=self.tender_id,
            status="published",
            published_at=self.now - timedelta(hours=1),
            submission_deadline=(
                self.now + timedelta(days=7)
            ),
            closed_at=None,
            frozen_bid_set=None,
            rule_commitment="a" * 64,
        )

        self.db = MagicMock(spec=Session)

    def expect_http_error(self, status, operation):

        with self.assertRaises(HTTPException) as result:

            operation()

        self.assertEqual(
            result.exception.status_code,
            status,
        )

    # ==================================================
    # TEST 1: TENDER AND ANCHOR QUERY CONDITIONS
    # ==================================================

    def test_01_open_tender_with_anchor(self):

        self.db.execute.side_effect = [
            scalar_result(self.tender),
            scalar_result(uuid4()),
        ]

        result = lock_open_tender(
            self.db,
            self.tender_id,
        )

        self.assertIs(result, self.tender)

        tender_query = (
            self.db.execute.call_args_list[0].args[0]
        )

        anchor_query = (
            self.db.execute.call_args_list[1].args[0]
        )

        tender_sql = str(
            tender_query.compile(
                dialect=postgresql.dialect(),
                compile_kwargs={
                    "literal_binds": True,
                },
            )
        )

        anchor_sql = str(
            anchor_query.compile(
                dialect=postgresql.dialect(),
                compile_kwargs={
                    "literal_binds": True,
                },
            )
        )

        self.assertIn("FOR UPDATE", tender_sql)

        self.assertIn(
            "tenders.status = 'published'",
            tender_sql,
        )

        self.assertIn(
            "tenders.published_at IS NOT NULL",
            tender_sql,
        )

        self.assertIn(
            "blockchain_anchors.kind = 'rule'",
            anchor_sql,
        )

        self.assertIn(
            "blockchain_anchors.status = 'confirmed'",
            anchor_sql,
        )

        self.assertIn(
            "blockchain_anchors.confirmations >= 2",
            anchor_sql,
        )

        self.assertIn(
            "blockchain_anchors.network = 'preprod'",
            anchor_sql,
        )

        self.assertIn(
            self.tender.rule_commitment,
            anchor_sql,
        )

    # ==================================================
    # TEST 2: MISSING OR UNAVAILABLE TENDER
    # ==================================================

    def test_02_missing_tender(self):

        self.db.execute.return_value = (
            scalar_result(None)
        )

        self.expect_http_error(
            404,
            lambda: lock_open_tender(
                self.db,
                self.tender_id,
            ),
        )

    # ==================================================
    # TEST 3: EXPIRED SUBMISSION DEADLINE
    # ==================================================

    def test_03_expired_tender(self):

        self.tender.submission_deadline = (
            self.now - timedelta(seconds=1)
        )

        self.db.execute.return_value = (
            scalar_result(self.tender)
        )

        self.expect_http_error(
            404,
            lambda: lock_open_tender(
                self.db,
                self.tender_id,
            ),
        )

    # ==================================================
    # TEST 4: CLOSED TENDER
    # ==================================================

    def test_04_closed_tender(self):

        self.tender.closed_at = self.now

        self.db.execute.return_value = (
            scalar_result(self.tender)
        )

        self.expect_http_error(
            404,
            lambda: lock_open_tender(
                self.db,
                self.tender_id,
            ),
        )

    # ==================================================
    # TEST 5: FROZEN BID SET
    # ==================================================

    def test_05_frozen_tender(self):

        self.tender.frozen_bid_set = "b" * 64

        self.db.execute.return_value = (
            scalar_result(self.tender)
        )

        self.expect_http_error(
            404,
            lambda: lock_open_tender(
                self.db,
                self.tender_id,
            ),
        )

    # ==================================================
    # TEST 6: INVALID RULE COMMITMENT
    # ==================================================

    def test_06_invalid_commitment(self):

        self.tender.rule_commitment = "invalid"

        self.db.execute.return_value = (
            scalar_result(self.tender)
        )

        self.expect_http_error(
            409,
            lambda: lock_open_tender(
                self.db,
                self.tender_id,
            ),
        )

    # ==================================================
    # TEST 7: NO CONFIRMED RULE ANCHOR
    # ==================================================

    def test_07_missing_confirmed_anchor(self):

        self.db.execute.side_effect = [
            scalar_result(self.tender),
            scalar_result(None),
        ]

        self.expect_http_error(
            409,
            lambda: lock_open_tender(
                self.db,
                self.tender_id,
            ),
        )

    # ==================================================
    # TEST 8: SUCCESSFUL CREATION AND AUDIT RECORD
    # ==================================================

    def test_08_create_draft_successfully(self):

        self.db.execute.side_effect = [
            scalar_result(self.tender),
            scalar_result(uuid4()),
            scalar_result(None),
            list_result([]),
        ]

        # Simulate database-generated timestamps.

        def simulate_flush():

            if self.db.add.call_args_list:

                quotation = (
                    self.db.add.call_args_list[0]
                    .args[0]
                )

                quotation.created_at = self.now

                quotation.updated_at = self.now

        self.db.flush.side_effect = simulate_flush

        result = create_draft_quotation(
            db=self.db,
            context=self.context,
            request=self.request,
        )

        quotation = (
            self.db.add.call_args_list[0].args[0]
        )

        audit = (
            self.db.add.call_args_list[1].args[0]
        )

        self.assertIsInstance(
            quotation,
            Quotation,
        )

        self.assertIsInstance(
            audit,
            AuditLog,
        )

        self.assertEqual(
            quotation.supplier_organization_id,
            self.supplier_id,
        )

        self.assertEqual(
            quotation.created_by,
            self.user_id,
        )

        self.assertEqual(
            result.tender_id,
            self.tender_id,
        )

        self.assertEqual(
            result.id,
            quotation.id,
        )

        self.assertEqual(result.status, "draft")

        self.assertEqual(result.currency, "LKR")

        self.assertEqual(result.schema_version, "1.0")

        self.assertIsNone(result.submitted_at)

        self.assertIsNone(result.submission_sequence)

        self.assertIsNone(result.total_price_minor)

        self.assertEqual(result.items, [])

        self.assertEqual(
            audit.event_type,
            "QUOTATION_DRAFT_CREATED",
        )

        self.assertEqual(
            audit.resource_id,
            quotation.id,
        )

        self.assertEqual(
            audit.quotation_id,
            quotation.id,
        )

        self.assertEqual(
            audit.actor_organization_id,
            self.supplier_id,
        )

        self.assertEqual(
            audit.tender_id,
            self.tender_id,
        )

        self.db.commit.assert_called_once()

        self.db.rollback.assert_not_called()

    # ==================================================
    # TEST 9: DUPLICATE QUOTATION PREVENTION
    # ==================================================

    def test_09_duplicate_quotation_rejected(self):

        self.db.execute.side_effect = [
            scalar_result(self.tender),
            scalar_result(uuid4()),
            scalar_result(uuid4()),
        ]

        self.expect_http_error(
            409,
            lambda: create_draft_quotation(
                self.db,
                self.context,
                self.request,
            ),
        )

        self.db.add.assert_not_called()

        self.db.commit.assert_not_called()

        self.db.rollback.assert_called_once()

    # ==================================================
    # TEST 10: FAILURE AND ROLLBACK
    # ==================================================

    def test_10_creation_failure_rolls_back(self):

        self.db.execute.side_effect = [
            scalar_result(self.tender),
            scalar_result(uuid4()),
            scalar_result(None),
        ]

        self.db.flush.side_effect = RuntimeError(
            "Synthetic database failure"
        )

        with self.assertRaises(RuntimeError):

            create_draft_quotation(
                self.db,
                self.context,
                self.request,
            )

        self.db.rollback.assert_called_once()

        self.db.commit.assert_not_called()

    # ==================================================
    # TEST 11: SUPPLIER OWNERSHIP QUERY
    # ==================================================

    def test_11_supplier_ownership_filter(self):

        statement = accessible_quotations(
            self.context
        )

        sql = str(
            statement.compile(
                dialect=postgresql.dialect(),
                compile_kwargs={
                    "literal_binds": True,
                },
            )
        )

        self.assertIn(
            "quotations.supplier_organization_id",
            sql,
        )

        self.assertIn(
            str(self.supplier_id),
            sql,
        )

        self.assertIn("WHERE", sql)

    # ==================================================
    # TEST 12: INACCESSIBLE QUOTATION
    # ==================================================

    def test_12_inaccessible_quotation(self):

        self.db.execute.return_value = (
            scalar_result(None)
        )

        self.expect_http_error(
            404,
            lambda: get_quotation(
                self.db,
                self.context,
                uuid4(),
            ),
        )

    # ==================================================
    # TEST 13: DIRECT SERVICE AUTHORIZATION
    # ==================================================

    def test_13_non_supplier_rejected(self):

        buyer_context = OrganizationContext(
            user_id=uuid4(),
            organization_id=uuid4(),
            organization_name="Synthetic Buyer",
            organization_type="buyer",
            role="buyer",
        )

        self.expect_http_error(
            403,
            lambda: create_draft_quotation(
                self.db,
                buyer_context,
                self.request,
            ),
        )

        self.db.execute.assert_not_called()

        self.db.commit.assert_not_called()


if __name__ == "__main__":

    unittest.main(verbosity=2)
