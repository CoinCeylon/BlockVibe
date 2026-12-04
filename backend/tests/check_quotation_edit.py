
"""Quotation editing schema and mocked service tests."""

import unittest

from datetime import datetime, timedelta, timezone
from dataclasses import replace
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.core.authorization import OrganizationContext

from app.models import (
    Quotation,
    QuotationItem,
    Tender,
    AuditLog,
)

from app.schemas.quotation_edit import (
    QuotationEditRequest,
)

from app.services.quotation_edit import (
    update_draft_quotation,
)


def sample_request(item_id=None):

    return {
        "expected_updated_at": datetime.now(timezone.utc),
        "supplier_name": "Synthetic Supplier",
        "quotation_reference": "QT-TEST-001",
        "quotation_date": "2026-12-04",
        "subtotal_minor": 500000,
        "tax_minor": 90000,
        "discount_minor": 10000,
        "total_price_minor": 580000,
        "delivery_days": 7,
        "valid_until": "2026-12-31",
        "payment_terms": "Test payment terms",
        "items": [
            {
                "tender_item_id": item_id,
                "description": "Test equipment",
                "quantity": 2,
                "unit_price_minor": 250000,
                "line_total_minor": 500000,
                "specifications": {
                    "warranty": True,
                },
                "brand": "Test Brand",
                "model": "Model A",
                "warranty_months": 12,
            }
        ],
    }


class QuotationEditSchemaTests(unittest.TestCase):

    def setUp(self):

        self.data = sample_request()

    def validate(self):

        return QuotationEditRequest.model_validate(
            self.data
        )

    def test_valid_quotation(self):

        result = self.validate()

        self.assertEqual(
            result.total_price_minor,
            580000,
        )

    def test_incomplete_draft_allowed(self):

        for field in (
            "subtotal_minor",
            "tax_minor",
            "discount_minor",
            "total_price_minor",
            "quotation_date",
            "valid_until",
        ):
            self.data[field] = None

        self.data["items"] = []

        self.assertIsNone(
            self.validate().total_price_minor
        )

    def test_strict_integer_money(self):

        for value in (
            -1,
            True,
            "580000",
            580000.5,
            9007199254740992,
        ):

            with self.subTest(value=value):

                self.data["total_price_minor"] = value

                with self.assertRaises(ValidationError):
                    self.validate()

    def test_invalid_line_total(self):

        self.data["items"][0]["line_total_minor"] = 1

        with self.assertRaises(ValidationError):
            self.validate()

    def test_invalid_subtotal(self):

        self.data["subtotal_minor"] = 1

        with self.assertRaises(ValidationError):
            self.validate()

    def test_invalid_final_total(self):

        self.data["total_price_minor"] = 1

        with self.assertRaises(ValidationError):
            self.validate()

    def test_invalid_validity_dates(self):

        self.data["valid_until"] = "2026-12-01"

        with self.assertRaises(ValidationError):
            self.validate()

    def test_unauthorized_field_injection(self):

        for field, value in (
            ("status", "accepted"),
            ("currency", "USD"),
            ("supplier_organization_id", str(uuid4())),
            ("confirmed_by", str(uuid4())),
            ("submission_sequence", 1),
        ):

            with self.subTest(field=field):

                with self.assertRaises(ValidationError):

                    QuotationEditRequest.model_validate({
                        **self.data,
                        field: value,
                    })


class QuotationEditServiceTests(unittest.TestCase):

    def setUp(self):

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Supplier",
            "supplier",
            "supplier",
        )

        self.tender = Tender(
            id=uuid4(),
            status="published",
            submission_deadline=(
                datetime.now(timezone.utc)
                + timedelta(days=1)
            ),
        )

        self.item_id = uuid4()

        self.data = sample_request(self.item_id)

        self.quotation = Quotation(
            id=uuid4(),
            tender_id=self.tender.id,
            supplier_organization_id=(
                self.context.organization_id
            ),
            status="draft",
            confirmed_by=None,
            submitted_at=None,
            submission_sequence=None,
            updated_at=self.data["expected_updated_at"],
            currency="LKR",
        )

        self.db = Mock(spec=Session)

        self.tender_id_query = Mock()

        self.tender_id_query.scalar_one_or_none.return_value = (
            self.tender.id
        )

        self.quotation_query = Mock()

        self.quotation_query.scalar_one_or_none.return_value = (
            self.quotation
        )

        self.commitment_query = Mock()

        self.commitment_query.scalar_one_or_none.return_value = None

        self.allowed_items_query = Mock()

        self.allowed_items_query.scalars.return_value.all.return_value = [
            self.item_id
        ]

        self.existing_items_query = Mock()

        self.existing_items_query.scalars.return_value.all.return_value = []

        self.db.execute.side_effect = [
            self.tender_id_query,
            self.quotation_query,
            self.commitment_query,
            self.allowed_items_query,
            self.existing_items_query,
        ]

        self.lock_patcher = patch(
            "app.services.quotation_edit.lock_open_tender",
            return_value=self.tender,
        )

        self.lock_patcher.start()

        self.addCleanup(self.lock_patcher.stop)

        self.detail_patcher = patch(
            "app.services.quotation_edit.build_quotation_detail"
        )

        self.detail = self.detail_patcher.start()

        self.addCleanup(self.detail_patcher.stop)

    def invoke(self, context=None):

        request = QuotationEditRequest.model_validate(
            self.data
        )

        return update_draft_quotation(
            self.db,
            context or self.context,
            self.quotation.id,
            request,
        )

    def rejected(self, status, **kwargs):

        with self.assertRaises(HTTPException) as caught:

            self.invoke(**kwargs)

        self.assertEqual(
            caught.exception.status_code,
            status,
        )

        self.db.commit.assert_not_called()

        self.db.rollback.assert_called_once()

    def test_successful_update(self):

        previous = self.quotation.updated_at

        result = self.invoke()

        self.assertEqual(
            self.quotation.total_price_minor,
            580000,
        )

        self.assertGreater(
            self.quotation.updated_at,
            previous,
        )

        self.assertEqual(
            self.quotation.status,
            "draft",
        )

        self.assertEqual(
            result,
            self.detail.return_value,
        )

        added = [
            call.args[0]
            for call in self.db.add.call_args_list
        ]

        item, = [
            value for value in added
            if isinstance(value, QuotationItem)
        ]

        audit, = [
            value for value in added
            if isinstance(value, AuditLog)
        ]

        self.assertEqual(item.position, 1)

        self.assertEqual(
            item.quotation_id,
            self.quotation.id,
        )

        self.assertEqual(
            item.line_total_minor,
            500000,
        )

        self.assertEqual(
            audit.event_type,
            "QUOTATION_DRAFT_UPDATED",
        )

        self.db.commit.assert_called_once()

    def test_buyer_rejected(self):

        self.rejected(
            403,
            context=replace(
                self.context,
                role="buyer",
                organization_type="buyer",
            ),
        )

        self.db.execute.assert_not_called()

    def test_inaccessible_quotation(self):

        self.tender_id_query.scalar_one_or_none.return_value = None

        self.rejected(404)

    def test_stale_revision(self):

        self.data["expected_updated_at"] -= (
            timedelta(seconds=1)
        )

        self.rejected(409)

    def test_submitted_quotation(self):

        self.quotation.status = "accepted"

        self.rejected(409)

    def test_committed_quotation(self):

        self.commitment_query.scalar_one_or_none.return_value = (
            uuid4()
        )

        self.rejected(409)

    def test_foreign_tender_item(self):

        self.allowed_items_query.scalars.return_value.all.return_value = []

        self.rejected(422)

    def test_item_removal_rejected(self):

        self.existing_items_query.scalars.return_value.all.return_value = [
            QuotationItem(position=1),
            QuotationItem(position=2),
        ]

        self.rejected(409)

    def test_existing_item_updated(self):

        item = QuotationItem(
            id=uuid4(),
            quotation_id=self.quotation.id,
            position=1,
            quantity=1,
        )

        self.existing_items_query.scalars.return_value.all.return_value = [
            item
        ]

        self.invoke()

        self.assertEqual(item.quantity, 2)

        self.assertEqual(
            item.line_total_minor,
            500000,
        )

        added_items = [
            call.args[0]
            for call in self.db.add.call_args_list
            if isinstance(
                call.args[0],
                QuotationItem,
            )
        ]

        self.assertEqual(added_items, [])

        self.db.commit.assert_called_once()

    def test_commit_failure_rollback(self):

        self.db.commit.side_effect = RuntimeError(
            "Synthetic database failure"
        )

        with self.assertRaises(RuntimeError):

            self.invoke()

        self.db.rollback.assert_called_once()


if __name__ == "__main__":

    unittest.main(verbosity=2)
