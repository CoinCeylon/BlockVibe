import json
import unittest
from pathlib import Path
from uuid import UUID, uuid4

import httpx

from app.services.ai_client import AIClient, AIServiceError, MAX_PDF_BYTES

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "ai_handoff"
TOKEN = "synthetic_test_token_only_1234567890"


class AIClientTests(unittest.TestCase):
    def setUp(self):
        self.example = json.loads((FIXTURES / "extracted.json").read_text(encoding="utf-8"))
        self.pdf = (FIXTURES / "supplier_a.pdf").read_bytes()
        self.calls = []

    def invoke(self, example=None, handler=None, **overrides):
        if example is None:
            example = self.example
        if handler is None:
            def handler(request):
                return httpx.Response(200, json=example)

        def capture(request):
            self.calls.append(request)
            return handler(request)

        client = AIClient("http://127.0.0.1:8001", TOKEN,
                          transport=httpx.MockTransport(capture))
        args = dict(pdf_bytes=self.pdf,
                    quotation_id=UUID(example["quotation_id"]),
                    tender_id=UUID(example["tender_id"]))
        args.update(overrides)
        return client.extract(**args)

    def assert_service_error(self, code, **kwargs):
        with self.assertRaises(AIServiceError) as caught:
            self.invoke(**kwargs)
        self.assertEqual(caught.exception.code, code)
        self.assertNotIn(TOKEN, str(caught.exception))
        return caught.exception

    def test_extracted(self):
        result = self.invoke()
        self.assertEqual(result.extraction_status, "extracted")
        self.assertEqual(result.total_price_minor, 750000000)
        self.assertIsNone(result.extraction_confidence)

    def test_multipart_and_auth(self):
        self.invoke()
        request = self.calls[0]
        self.assertEqual(request.method, "POST")
        self.assertEqual(str(request.url), "http://127.0.0.1:8001/api/v1/extract")
        self.assertEqual(request.headers["Authorization"], "Bearer " + TOKEN)
        self.assertIn("multipart/form-data; boundary=", request.headers["Content-Type"])
        self.assertIn(b'name="file"; filename="quotation.pdf"', request.content)
        self.assertIn(b"Content-Type: application/pdf", request.content)
        for field in ("quotation_id", "tender_id"):
            self.assertIn(f'name="{field}"'.encode(), request.content)
            self.assertIn(self.example[field].encode(), request.content)
        self.assertIn(self.pdf, request.content)

    def test_needs_review_keeps_mismatch(self):
        example = json.loads((FIXTURES / "needs_review.json").read_text(encoding="utf-8"))
        result = self.invoke(example)
        self.assertEqual(result.extraction_status, "needs_review")
        self.assertEqual(result.total_price_minor, 767600000)
        self.assertEqual(result.validation_errors[0].code, "TOTAL_MISMATCH")

    def test_missing_quantity_preserved(self):
        example = json.loads((FIXTURES / "missing_field.json").read_text(encoding="utf-8"))
        result = self.invoke(example)
        self.assertIsNone(result.items[0].quantity)

    def test_failed_domain_result(self):
        example = json.loads((FIXTURES / "failed.json").read_text(encoding="utf-8"))
        result = self.invoke(example)
        self.assertEqual(result.extraction_status, "failed")
        self.assertIsNone(result.items)

    def test_wrong_schema_version(self):
        self.assert_service_error("AI_INVALID_RESPONSE", example={**self.example, "schema_version": "2.0"})

    def test_missing_field(self):
        example = dict(self.example)
        del example["total_price_minor"]
        self.assert_service_error("AI_INVALID_RESPONSE", example=example)

    def test_float_money_rejected(self):
        self.assert_service_error("AI_INVALID_RESPONSE", example={**self.example, "total_price_minor": 750000000.0})

    def test_unknown_status_rejected(self):
        self.assert_service_error("AI_INVALID_RESPONSE", example={**self.example, "extraction_status": "accepted"})

    def test_quotation_id_mismatch(self):
        self.assert_service_error("AI_IDENTIFIER_MISMATCH", quotation_id=uuid4())

    def test_tender_id_mismatch(self):
        self.assert_service_error("AI_IDENTIFIER_MISMATCH", tender_id=uuid4())

    def test_unauthorized_http(self):
        error = self.assert_service_error("AI_HTTP_ERROR", handler=lambda _: httpx.Response(401, json={"detail": {"code": "UNAUTHORIZED"}}))
        self.assertEqual(error.http_status, 401)

    def test_busy_http_no_retry(self):
        error = self.assert_service_error("AI_HTTP_ERROR", handler=lambda _: httpx.Response(503, headers={"Retry-After": "2"}))
        self.assertEqual(error.http_status, 503)
        self.assertEqual(len(self.calls), 1)

    def test_redirect_not_followed(self):
        error = self.assert_service_error("AI_HTTP_ERROR", handler=lambda _: httpx.Response(307, headers={"Location": "https://example.invalid/"}))
        self.assertEqual(error.http_status, 307)
        self.assertEqual(len(self.calls), 1)

    def test_non_json_response(self):
        self.assert_service_error("AI_INVALID_RESPONSE", handler=lambda _: httpx.Response(200, text="proxy response"))

    def test_timeout(self):
        def handler(request):
            raise httpx.ReadTimeout("synthetic", request=request)
        self.assert_service_error("AI_TIMEOUT", handler=handler)

    def test_network_failure(self):
        def handler(request):
            raise httpx.ConnectError("synthetic", request=request)
        self.assert_service_error("AI_NETWORK_ERROR", handler=handler)

    def test_invalid_pdf_signature(self):
        with self.assertRaises(ValueError):
            self.invoke(pdf_bytes=b"not PDF")
        self.assertFalse(self.calls)

    def test_pdf_size_limit(self):
        with self.assertRaises(ValueError):
            self.invoke(pdf_bytes=b"%PDF-" + b"x" * MAX_PDF_BYTES)
        self.assertFalse(self.calls)

    def test_invalid_service_token(self):
        with self.assertRaises(ValueError):
            AIClient("http://127.0.0.1:8001", "short")

    def test_nonlocal_plaintext_rejected(self):
        with self.assertRaises(ValueError):
            AIClient("http://example.invalid", TOKEN)


if __name__ == "__main__":
    unittest.main(verbosity=2)
