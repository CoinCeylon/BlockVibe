"""HTTP-level tests for buyer tender publication."""

import os
import unittest

from datetime import datetime, timedelta, timezone
from dataclasses import replace
from unittest.mock import AsyncMock, Mock, patch
from uuid import uuid4

from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import app

from app.core.authorization import (
    OrganizationContext,
    get_organization_context,
)

from app.core.database import get_db
from app.api import tenders as api
from app.schemas.publication import PublicationStatusResponse
from app.integrations.cardano import CardanoError


class PublicationAPITests(unittest.TestCase):

    def setUp(self):

        self.tender_id = uuid4()

        self.context = OrganizationContext(
            uuid4(),
            uuid4(),
            "Synthetic Buyer",
            "buyer",
            "buyer",
        )

        self.url = (
            f"/api/v1/tenders/{self.tender_id}/publish"
        )

        self.db = Mock()

        now = datetime.now(timezone.utc)

        self.status = PublicationStatusResponse(
            tender_id=self.tender_id,
            tender_status="draft",
            rule_version=1,
            publication_state="NOT_STARTED",
            rule_commitment=None,
            operation_id=None,
            operation_state=None,
            anchor_status=None,
            cardano_tx_id=None,
            confirmations=0,
            network=None,
            explorer_url=None,
            submission_deadline=now + timedelta(days=1),
            published_at=None,
            deadline_passed=False,
        )

        self.published = self.status.model_copy(
            update={
                "tender_status": "published",
                "publication_state": "PUBLISHED",
                "rule_commitment": "a" * 64,
                "operation_id": uuid4(),
                "operation_state": "COMPLETED",
                "anchor_status": "confirmed",
                "cardano_tx_id": "b" * 64,
                "confirmations": 2,
                "network": "preprod",
                "explorer_url": (
                    "https://preprod.cardanoscan.io/transaction/"
                    + "b" * 64
                ),
                "published_at": now,
            }
        )

        old_overrides = app.dependency_overrides.copy()

        def restore_overrides():
            app.dependency_overrides.clear()
            app.dependency_overrides.update(old_overrides)

        self.addCleanup(restore_overrides)

        def context_override():
            return self.context

        def database_override():
            yield self.db

        app.dependency_overrides[
            get_organization_context
        ] = context_override

        app.dependency_overrides[get_db] = database_override

        environment = patch.dict(
            os.environ,
            {
                "FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION": "",
                "CARDANO_API_TOKEN": "a" * 64,
                "CARDANO_API_URL": "http://127.0.0.1:3005",
                "CARDANO_CONNECT_TIMEOUT": "10",
                "CARDANO_READ_TIMEOUT": "60",
                "CARDANO_SUBMISSION_TIMEOUT": "600",
            },
        )

        environment.start()
        self.addCleanup(environment.stop)

        status_patch = patch.object(
            api,
            "get_publication_status",
            return_value=self.status,
        )

        self.read_status = status_patch.start()
        self.addCleanup(status_patch.stop)

        execution_patch = patch.object(
            api,
            "execute_publication_request",
            new_callable=AsyncMock,
        )

        self.execute = execution_patch.start()
        self.execute.return_value = self.published

        self.addCleanup(execution_patch.stop)

        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def enable_publication(self):

        os.environ[
            "FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION"
        ] = api.PAYLOAD_VERSION

    def post(self, body=None):

        return self.client.post(
            self.url,
            json=(
                {"expected_rule_version": 1}
                if body is None else body
            ),
        )

    def assert_blocked(self, response, expected):

        self.assertEqual(
            response.status_code,
            expected,
            response.text,
        )

        self.execute.assert_not_awaited()

    def test_publication_disabled_by_default(self):

        response = self.post()

        self.assert_blocked(response, 503)

        self.assertEqual(
            response.json()["detail"],
            "Tender publication is not enabled.",
        )

        self.assertEqual(
            response.headers["Cache-Control"],
            "no-store",
        )

    def test_incorrect_approved_payload_version(self):

        os.environ[
            "FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION"
        ] = "unsupported-version"

        self.assert_blocked(self.post(), 503)

    def test_supplier_rejected(self):

        self.context = replace(
            self.context,
            role="supplier",
            organization_type="supplier",
        )

        self.assert_blocked(self.post(), 403)
        self.read_status.assert_not_called()

    def test_foreign_tender_rejected(self):

        self.read_status.side_effect = HTTPException(
            404,
            "Tender not found.",
        )

        self.assert_blocked(self.post(), 404)

    def test_stale_rule_version_rejected(self):

        self.assert_blocked(
            self.post({"expected_rule_version": 2}),
            409,
        )

    def test_invalid_request_body_rejected(self):

        cases = (
            {},
            {"expected_rule_version": 0},
            {"expected_rule_version": True},
            {"expected_rule_version": "1"},
            {
                "expected_rule_version": 1,
                "rule_commitment": "a" * 64,
            },
        )

        for body in cases:

            with self.subTest(body=body):

                self.assert_blocked(
                    self.post(body),
                    422,
                )

        self.read_status.assert_not_called()

    def test_expired_tender_rejected(self):

        self.read_status.return_value = (
            self.status.model_copy(
                update={
                    "publication_state": "EXPIRED",
                    "deadline_passed": True,
                }
            )
        )

        self.assert_blocked(self.post(), 409)

    def test_inconsistent_state_rejected(self):

        self.read_status.return_value = (
            self.status.model_copy(
                update={
                    "publication_state": "INCONSISTENT",
                }
            )
        )

        self.assert_blocked(self.post(), 409)

    def test_published_tender_is_idempotent(self):

        self.read_status.return_value = self.published

        response = self.post()

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.json()["publication_state"],
            "PUBLISHED",
        )

        self.assertEqual(
            response.headers["Cache-Control"],
            "no-store",
        )

        self.execute.assert_not_awaited()

    def test_invalid_cardano_configuration(self):

        self.enable_publication()

        os.environ["CARDANO_API_TOKEN"] = ""

        self.assert_blocked(self.post(), 503)

    def test_successful_publication_dispatch(self):

        self.enable_publication()

        async def execute(*args, **kwargs):

            self.db.close.assert_called_once()

            return self.published

        self.execute.side_effect = execute

        response = self.post()

        self.assertEqual(
            response.status_code,
            200,
            response.text,
        )

        body = response.json()

        self.assertEqual(
            body["publication_state"],
            "PUBLISHED",
        )

        self.assertEqual(
            body["rule_commitment"],
            "a" * 64,
        )

        self.assertEqual(
            body["cardano_tx_id"],
            "b" * 64,
        )

        self.assertEqual(
            body["tender_id"],
            str(self.tender_id),
        )

        self.execute.assert_awaited_once()

        args = self.execute.await_args.args

        self.assertEqual(args[1], self.context)
        self.assertEqual(args[2], self.tender_id)
        self.assertEqual(args[3], 1)

        self.assertEqual(
            response.headers["Cache-Control"],
            "no-store",
        )

        self.assertNotIn("private_salt", body)

    def test_uncertain_cardano_outcome(self):

        self.enable_publication()

        self.execute.side_effect = CardanoError(
            "Synthetic uncertain operation",
            code="TEST_UNCERTAIN",
            outcome="UNCERTAIN",
            operation="create_anchor",
        )

        response = self.post()

        self.assertEqual(response.status_code, 409)

        self.assertIn(
            "reconciliation",
            response.json()["detail"],
        )

        self.assertNotIn(
            "Synthetic uncertain operation",
            response.text,
        )

        self.execute.assert_awaited_once()

    def test_cardano_read_failure(self):

        self.enable_publication()

        self.execute.side_effect = CardanoError(
            "Synthetic internal failure",
            code="TEST_READ_FAILURE",
            outcome="READ_FAILED",
            operation="verify_anchor",
        )

        response = self.post()

        self.assertEqual(response.status_code, 503)

        self.assertNotIn(
            "Synthetic internal failure",
            response.text,
        )

        self.execute.assert_awaited_once()


if __name__ == "__main__":
    unittest.main(verbosity=2)
