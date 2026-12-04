"""Verify bounded retries using synthetic HTTP responses; no live services."""
import json
import unittest
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from pathlib import Path
from unittest.mock import patch
from uuid import UUID

import httpx

from app.services.ai_client import AIClient, AIServiceError

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "ai_handoff"
TOKEN = "synthetic_test_token_only_1234567890"


class AIRetryTests(unittest.TestCase):
    def setUp(self):
        self.example = json.loads((FIXTURES / "extracted.json").read_text(encoding="utf-8"))
        self.pdf = (FIXTURES / "supplier_a.pdf").read_bytes()
        self.calls = []
        patcher = patch("app.services.ai_client.time.sleep")
        self.sleeper = patcher.start()
        self.addCleanup(patcher.stop)

    def success(self):
        return httpx.Response(200, json=self.example)

    def busy(self, retry_after="2"):
        headers = {} if retry_after is None else {"Retry-After": retry_after}
        return httpx.Response(503, headers=headers, json={"detail": {"code": "SERVICE_BUSY", "message": "Private details"}})

    def invoke(self, outcomes, max_attempts=3):
        outcomes = iter(outcomes)

        def handler(request):
            self.calls.append(request)
            outcome = next(outcomes)
            if isinstance(outcome, type) and issubclass(outcome, httpx.RequestError):
                raise outcome("synthetic", request=request)
            return outcome

        client = AIClient("http://127.0.0.1:8001", TOKEN,
                          transport=httpx.MockTransport(handler), max_attempts=max_attempts)
        return client.extract(pdf_bytes=self.pdf, quotation_id=UUID(self.example["quotation_id"]),
                              tender_id=UUID(self.example["tender_id"]))

    def error(self, outcomes, code, **kwargs):
        with self.assertRaises(AIServiceError) as caught:
            self.invoke(outcomes, **kwargs)
        self.assertEqual(caught.exception.code, code)
        self.assertNotIn(TOKEN, str(caught.exception))
        self.assertNotIn("Private details", str(caught.exception))
        return caught.exception

    def test_busy_then_success(self):
        result = self.invoke([self.busy(), self.success()])
        self.assertEqual(result.extraction_status, "extracted")
        self.assertEqual(len(self.calls), 2)
        self.sleeper.assert_called_once_with(2.0)
        for request in self.calls:
            self.assertIn(self.example["quotation_id"].encode(), request.content)
            self.assertIn(self.pdf, request.content)

    def test_busy_attempt_limit(self):
        error = self.error([self.busy(), self.busy(), self.busy()], "AI_HTTP_ERROR")
        self.assertEqual(error.http_status, 503)
        self.assertEqual(error.upstream_code, "SERVICE_BUSY")
        self.assertEqual(error.retry_after_seconds, 2.0)
        self.assertEqual(len(self.calls), 3)
        self.assertEqual(self.sleeper.call_count, 2)

    def test_long_retry_after_not_shortened(self):
        self.error([self.busy("60")], "AI_HTTP_ERROR")
        self.assertEqual(len(self.calls), 1)
        self.sleeper.assert_not_called()

    def test_malformed_retry_after_not_retried(self):
        self.error([self.busy("invalid")], "AI_HTTP_ERROR")
        self.assertEqual(len(self.calls), 1)
        self.sleeper.assert_not_called()

    def test_retry_after_http_date(self):
        target = format_datetime(datetime.now(timezone.utc) + timedelta(seconds=5), usegmt=True)
        self.invoke([self.busy(target), self.success()])
        self.assertEqual(len(self.calls), 2)
        self.assertTrue(0 <= self.sleeper.call_args.args[0] <= 5)

    def test_missing_retry_after_uses_documented_default(self):
        self.invoke([self.busy(None), self.success()])
        self.sleeper.assert_called_once_with(2.0)

    def test_not_configured_no_retry(self):
        error = self.error([httpx.Response(503, json={"detail": {"code": "SERVICE_NOT_CONFIGURED"}})], "AI_HTTP_ERROR")
        self.assertEqual(error.upstream_code, "SERVICE_NOT_CONFIGURED")
        self.assertEqual(len(self.calls), 1)
        self.sleeper.assert_not_called()

    def test_unknown_503_no_retry(self):
        error = self.error([httpx.Response(503, headers={"Retry-After": "2"}, json={"detail": {"code": "UNKNOWN"}})], "AI_HTTP_ERROR")
        self.assertIsNone(error.upstream_code)
        self.assertEqual(len(self.calls), 1)
        self.sleeper.assert_not_called()

    def test_connect_error_then_success(self):
        self.invoke([httpx.ConnectError, self.success()])
        self.assertEqual(len(self.calls), 2)
        self.sleeper.assert_called_once_with(0.5)

    def test_connect_timeout_attempt_limit(self):
        self.error([httpx.ConnectTimeout] * 3, "AI_TIMEOUT")
        self.assertEqual(len(self.calls), 3)
        self.assertEqual([call.args[0] for call in self.sleeper.call_args_list], [0.5, 1.0])

    def test_read_timeout_not_retried(self):
        self.error([httpx.ReadTimeout], "AI_TIMEOUT")
        self.assertEqual(len(self.calls), 1)
        self.sleeper.assert_not_called()

    def test_write_error_not_retried(self):
        self.error([httpx.WriteError], "AI_NETWORK_ERROR")
        self.assertEqual(len(self.calls), 1)
        self.sleeper.assert_not_called()

    def test_internal_error_not_retried(self):
        self.error([httpx.Response(500, json={"detail": {"code": "INTERNAL_ERROR"}})], "AI_HTTP_ERROR")
        self.assertEqual(len(self.calls), 1)
        self.sleeper.assert_not_called()

    def test_failed_domain_result_not_retried(self):
        example = json.loads((FIXTURES / "failed.json").read_text(encoding="utf-8"))
        example.update(quotation_id=self.example["quotation_id"], tender_id=self.example["tender_id"])
        result = self.invoke([httpx.Response(200, json=example)])
        self.assertEqual(result.extraction_status, "failed")
        self.assertEqual(len(self.calls), 1)
        self.sleeper.assert_not_called()

    def test_retry_disabled(self):
        self.error([self.busy()], "AI_HTTP_ERROR", max_attempts=1)
        self.assertEqual(len(self.calls), 1)
        self.sleeper.assert_not_called()

    def test_invalid_attempt_count(self):
        for attempts in (0, 4, True, 1.5):
            with self.assertRaises(ValueError):
                AIClient("http://127.0.0.1:8001", TOKEN, max_attempts=attempts)


if __name__ == "__main__":
    unittest.main(verbosity=2)
