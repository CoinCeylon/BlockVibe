"""Provisional rule payload interoperability checks."""

import runpy
import unittest

from datetime import timedelta, timezone
from pathlib import Path
from uuid import uuid4

from app.core.commitments import (
    canonical,
    commitment,
)

from app.services.rule_payload import (
    build_rule_payload_from_records,
)


fixtures = runpy.run_path(
    str(
        Path(__file__).resolve().parent
        / "check_evaluation_engine.py"
    )
)


class RulePayloadTests(unittest.TestCase):

    def setUp(self):

        fixture = fixtures["EvaluationEngineTests"]()
        fixture.setUp()

        self.tender = fixture.tender
        self.items = fixture.tender_items
        self.criteria = fixture.criteria

        self.tender.buyer_organization_id = uuid4()
        self.tender.rule_version = 1
        self.tender.reference = "SYNTHETIC-TEST"
        self.tender.title = "Synthetic laptop tender"
        self.tender.description = "Integration fixture"
        self.tender.category = "IT Equipment"

        item = self.items[0]

        item.position = 1
        item.product_name = "Laptop"
        item.description = "Test item"
        item.unit = "unit"

        criterion = self.criteria[0]

        criterion.position = 1
        criterion.name = "Business Registration"
        criterion.description = None

    def payload(self):

        return build_rule_payload_from_records(
            self.tender,
            self.items,
            self.criteria,
        )

    def digest(self):

        # Fixed salt for tests only.

        return commitment(
            "rule",
            self.payload(),
            "a" * 64,
        )

    def test_repeated_build_is_deterministic(self):

        self.assertEqual(
            canonical(self.payload()),
            canonical(self.payload()),
        )

        self.assertEqual(
            self.digest(),
            self.digest(),
        )

    def test_budget_change_changes_commitment(self):

        before = self.digest()

        self.tender.budget_minor += 1

        self.assertNotEqual(before, self.digest())

    def test_specification_change_changes_commitment(self):

        before = self.digest()

        self.items[0].required_specifications[
            "min_ram_gb"
        ] = 32

        self.assertNotEqual(before, self.digest())

    def test_deadline_change_changes_commitment(self):

        before = self.digest()

        self.tender.submission_deadline += timedelta(
            minutes=1
        )

        self.assertNotEqual(before, self.digest())

    def test_equivalent_timezone_same_commitment(self):

        before = self.digest()

        self.tender.submission_deadline = (
            self.tender.submission_deadline.astimezone(
                timezone(
                    timedelta(hours=5, minutes=30)
                )
            )
        )

        self.assertEqual(before, self.digest())

    def test_payload_detached_from_database_objects(self):

        payload = self.payload()

        self.items[0].required_specifications[
            "min_ram_gb"
        ] = 32

        self.assertEqual(
            payload["items"][0][
                "required_specifications"
            ]["min_ram_gb"],
            16,
        )

    def test_unsupported_rule_rejected(self):

        self.items[0].required_specifications[
            "max_ram_gb"
        ] = 32

        with self.assertRaises(ValueError):

            self.payload()

    def test_foreign_tender_item_rejected(self):

        self.items[0].tender_id = uuid4()

        with self.assertRaises(ValueError):

            self.payload()

    def test_revision_change_changes_commitment(self):

        before = self.digest()

        self.tender.rule_version += 1

        self.assertNotEqual(before, self.digest())


if __name__ == "__main__":
    unittest.main(verbosity=2)
