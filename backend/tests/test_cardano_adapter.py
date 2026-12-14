import asyncio
import json
import os
import unittest

from unittest.mock import patch

import httpx

from app.integrations.cardano import (
    CardanoClient,
    CardanoConfig,
    CardanoAuthenticationError,
    CardanoBusyError,
    CardanoConflictError,
    CardanoReconciliationRequiredError,
    CardanoResponseValidationError,
    CardanoTransportError,
    CardanoUncertainOutcomeError,
    CardanoValidationError,
)


TOKEN = "a" * 64
DIGEST = "b" * 64
TX_HASH = "c" * 64
OTHER_HASH = "d" * 64

KINDS = ("rule", "bid", "frozen")


def anchor_receipt(**overrides):

    result = {
        "status": "CONFIRMED",
        "network": "preprod",
        "cardano_tx_id": TX_HASH,
        "kind": "rule",
        "commitment": DIGEST,
        "confirmations": 2,
        "block_height": 5485920,
        "explorer": (
            "https://preprod.cardanoscan.io/transaction/"
            + TX_HASH
        ),
    }

    result.update(overrides)

    return result


def health_response(**overrides):

    result = {
        "service": "FairTender Cardano API",
        "status": "running",
        "network": "preprod",
        "authorization_mode": "DEMO",
        "busy": False,
    }

    result.update(overrides)

    return result


class CardanoConfigTests(unittest.TestCase):

    def test_configuration_defaults(self):

        config = CardanoConfig(api_token=TOKEN)

        self.assertEqual(
            config.base_url,
            "http://127.0.0.1:3005",
        )

        self.assertEqual(config.connect_timeout, 10)
        self.assertEqual(config.read_timeout, 60)
        self.assertEqual(config.submission_timeout, 600)

        self.assertNotIn(TOKEN, repr(config))

    def test_invalid_configuration(self):

        cases = [
            {"api_token": ""},
            {"api_token": "invalid"},
            {"api_token": "A" * 64},
            {"base_url": "https://example.com:3005"},
            {"base_url": "http://example.com:3005"},
            {"base_url": "http://127.0.0.1"},
            {"base_url": "http://127.0.0.1:3005/other"},
            {"base_url": "http://127.0.0.1:3005?x=1"},
            {"base_url": "http://user@127.0.0.1:3005"},
            {"connect_timeout": 0},
            {"read_timeout": -1},
            {"submission_timeout": float("inf")},
            {"read_timeout": float("nan")},
            {"connect_timeout": True},
        ]

        for override in cases:

            with self.subTest(override=override):

                values = {"api_token": TOKEN}

                values.update(override)

                with self.assertRaises(ValueError):
                    CardanoConfig(**values)

    def test_environment_configuration(self):

        with patch.dict(
            os.environ,
            {
                "CARDANO_API_TOKEN": TOKEN,
                "CARDANO_API_URL":
                    "http://127.0.0.1:3005/",
                "CARDANO_CONNECT_TIMEOUT": "5",
                "CARDANO_READ_TIMEOUT": "30",
                "CARDANO_SUBMISSION_TIMEOUT": "300",
            },
            clear=True,
        ):

            config = CardanoConfig.from_env()

            self.assertEqual(
                config.base_url,
                "http://127.0.0.1:3005",
            )

            self.assertEqual(config.connect_timeout, 5)
            self.assertEqual(config.read_timeout, 30)
            self.assertEqual(config.submission_timeout, 300)


class CardanoAdapterTests(
    unittest.IsolatedAsyncioTestCase
):

    def make_client(self, handler):

        requests = []

        def tracked_handler(request):

            requests.append(request)

            return handler(request)

        client = CardanoClient(
            CardanoConfig(api_token=TOKEN),
            transport=httpx.MockTransport(
                tracked_handler
            ),
        )

        self.addAsyncCleanup(client.aclose)

        return client, requests

    async def test_health(self):

        client, requests = self.make_client(
            lambda request: httpx.Response(
                200,
                json=health_response(),
            )
        )

        result = await client.health()

        self.assertEqual(result.network, "preprod")
        self.assertEqual(result.status, "running")
        self.assertFalse(result.busy)

        self.assertEqual(len(requests), 1)

        self.assertEqual(requests[0].method, "GET")

        self.assertEqual(
            requests[0].url.path,
            "/health",
        )

        self.assertNotIn(
            "Authorization",
            requests[0].headers,
        )

    async def test_invalid_health_response(self):

        client, requests = self.make_client(
            lambda request: httpx.Response(
                200,
                json=health_response(
                    network="mainnet"
                ),
            )
        )

        with self.assertRaises(
            CardanoResponseValidationError
        ) as raised:

            await client.health()

        self.assertEqual(
            raised.exception.outcome,
            "READ_FAILED",
        )

        self.assertEqual(len(requests), 1)

    async def test_create_all_anchor_kinds(self):

        def handler(request):

            body = json.loads(request.content)

            return httpx.Response(
                200,
                json=anchor_receipt(
                    kind=body["kind"],
                    commitment=body["digest"],
                ),
            )

        client, requests = self.make_client(handler)

        for kind in KINDS:

            with self.subTest(kind=kind):

                result = await client.create_anchor(
                    kind,
                    DIGEST,
                )

                self.assertEqual(result.kind, kind)

                self.assertEqual(
                    result.cardano_tx_id,
                    TX_HASH,
                )

                self.assertEqual(
                    result.commitment,
                    DIGEST,
                )

                request = requests[-1]

                self.assertEqual(
                    request.method,
                    "POST",
                )

                self.assertEqual(
                    request.url.path,
                    "/v1/anchors",
                )

                self.assertEqual(
                    request.headers["Authorization"],
                    "Bearer " + TOKEN,
                )

                self.assertEqual(
                    json.loads(request.content),
                    {
                        "kind": kind,
                        "digest": DIGEST,
                    },
                )

        self.assertEqual(len(requests), 3)

    async def test_verify_all_anchor_kinds(self):

        def handler(request):

            body = json.loads(request.content)

            return httpx.Response(
                200,
                json=anchor_receipt(
                    kind=body["kind"],
                    commitment=body["digest"],
                ),
            )

        client, requests = self.make_client(handler)

        for kind in KINDS:

            with self.subTest(kind=kind):

                result = await client.verify_anchor(
                    TX_HASH,
                    kind,
                    DIGEST,
                )

                self.assertEqual(result.kind, kind)

                self.assertEqual(
                    result.cardano_tx_id,
                    TX_HASH,
                )

                request = requests[-1]

                self.assertEqual(
                    request.url.path,
                    "/v1/anchors/verify",
                )

                self.assertEqual(
                    request.headers["Authorization"],
                    "Bearer " + TOKEN,
                )

                self.assertEqual(
                    json.loads(request.content),
                    {
                        "tx_hash": TX_HASH,
                        "kind": kind,
                        "digest": DIGEST,
                    },
                )

        self.assertEqual(len(requests), 3)

    async def test_invalid_submission_input(self):

        def forbidden(request):

            raise AssertionError(
                "Invalid input reached HTTP transport"
            )

        client, requests = self.make_client(forbidden)

        cases = [
            ("invalid", DIGEST),
            ("rule", ""),
            ("rule", "a" * 63),
            ("rule", "a" * 65),
            ("rule", "A" * 64),
            ("rule", "z" * 64),
            ("rule", None),
        ]

        for kind, digest in cases:

            with self.subTest(
                kind=kind,
                digest=digest,
            ):

                with self.assertRaises(
                    CardanoValidationError
                ) as raised:

                    await client.create_anchor(
                        kind,
                        digest,
                    )

                self.assertEqual(
                    raised.exception.outcome,
                    "NOT_SUBMITTED",
                )

                self.assertFalse(
                    raised.exception.requires_reconciliation
                )

        self.assertEqual(len(requests), 0)

    async def test_invalid_verification_input(self):

        def forbidden(request):

            raise AssertionError(
                "Invalid verification reached transport"
            )

        client, requests = self.make_client(forbidden)

        with self.assertRaises(
            CardanoValidationError
        ) as raised:

            await client.verify_anchor(
                "invalid-hash",
                "rule",
                DIGEST,
            )

        self.assertEqual(
            raised.exception.outcome,
            "READ_FAILED",
        )

        self.assertEqual(len(requests), 0)

    async def test_malformed_submission_response(self):

        client, requests = self.make_client(
            lambda request: httpx.Response(
                200,
                text="not JSON",
            )
        )

        with self.assertRaises(
            CardanoUncertainOutcomeError
        ) as raised:

            await client.create_anchor(
                "rule",
                DIGEST,
            )

        self.assertEqual(
            raised.exception.code,
            "INVALID_RESPONSE",
        )

        self.assertTrue(
            raised.exception.requires_reconciliation
        )

        self.assertEqual(len(requests), 1)

    async def test_malformed_verification_response(self):

        client, requests = self.make_client(
            lambda request: httpx.Response(
                200,
                text="not JSON",
            )
        )

        with self.assertRaises(
            CardanoResponseValidationError
        ) as raised:

            await client.verify_anchor(
                TX_HASH,
                "rule",
                DIGEST,
            )

        self.assertEqual(
            raised.exception.outcome,
            "READ_FAILED",
        )

        self.assertFalse(
            raised.exception.requires_reconciliation
        )

        self.assertEqual(len(requests), 1)

    async def test_invalid_submission_receipts(self):

        cases = [
            {"network": "mainnet"},
            {"status": "PENDING"},
            {"kind": "bid"},
            {"commitment": OTHER_HASH},
            {"cardano_tx_id": "invalid"},
            {"confirmations": 1},
            {"confirmations": "2"},
            {"confirmations": True},
            {"block_height": 0},
            {"explorer": "https://example.com"},
            {"unexpected_field": "invalid"},
        ]

        for override in cases:

            with self.subTest(override=override):

                client, requests = self.make_client(
                    lambda request: httpx.Response(
                        200,
                        json=anchor_receipt(**override),
                    )
                )

                with self.assertRaises(
                    CardanoUncertainOutcomeError
                ) as raised:

                    await client.create_anchor(
                        "rule",
                        DIGEST,
                    )

                self.assertTrue(
                    raised.exception.requires_reconciliation
                )

                self.assertEqual(len(requests), 1)

    async def test_mismatched_verification_receipts(self):

        cases = [
            {
                "cardano_tx_id": OTHER_HASH,
                "explorer": (
                    "https://preprod.cardanoscan.io/transaction/"
                    + OTHER_HASH
                ),
            },
            {"commitment": OTHER_HASH},
            {"kind": "frozen"},
        ]

        for override in cases:

            with self.subTest(override=override):

                client, requests = self.make_client(
                    lambda request: httpx.Response(
                        200,
                        json=anchor_receipt(**override),
                    )
                )

                with self.assertRaises(
                    CardanoResponseValidationError
                ):

                    await client.verify_anchor(
                        TX_HASH,
                        "rule",
                        DIGEST,
                    )

                self.assertEqual(len(requests), 1)

    async def test_definitive_http_rejections(self):

        cases = [
            (
                401,
                "UNAUTHORIZED",
                CardanoAuthenticationError,
            ),
            (
                409,
                "SERVICE_BUSY",
                CardanoBusyError,
            ),
            (
                400,
                "INVALID_COMMITMENT",
                CardanoValidationError,
            ),
            (
                400,
                "INVALID_JSON",
                CardanoValidationError,
            ),
            (
                400,
                "INVALID_BODY",
                CardanoValidationError,
            ),
            (
                413,
                "BODY_TOO_LARGE",
                CardanoValidationError,
            ),
        ]

        for status, code, error_type in cases:

            with self.subTest(code=code):

                client, requests = self.make_client(
                    lambda request: httpx.Response(
                        status,
                        json={"error": code},
                    )
                )

                with self.assertRaises(
                    error_type
                ) as raised:

                    await client.create_anchor(
                        "rule",
                        DIGEST,
                    )

                error = raised.exception

                self.assertEqual(error.code, code)

                self.assertEqual(
                    error.http_status,
                    status,
                )

                self.assertEqual(
                    error.outcome,
                    "NOT_SUBMITTED",
                )

                self.assertFalse(
                    error.requires_reconciliation
                )

                self.assertEqual(len(requests), 1)

    async def test_ambiguous_http_errors(self):

        cases = [
            (502, "BLOCKFROST_HTTP_ERROR"),
            (409, "REQUEST_FAILED"),
            (409, "SUBMISSION_UNKNOWN"),
            (500, "UNKNOWN_ERROR"),
            (503, "SERVICE_UNAVAILABLE"),
            (401, "UNEXPECTED_AUTH_ERROR"),
            (400, "UNKNOWN_VALIDATION_ERROR"),
        ]

        for status, code in cases:

            with self.subTest(code=code):

                client, requests = self.make_client(
                    lambda request: httpx.Response(
                        status,
                        json={"error": code},
                    )
                )

                with self.assertRaises(
                    CardanoUncertainOutcomeError
                ) as raised:

                    await client.create_anchor(
                        "rule",
                        DIGEST,
                    )

                self.assertTrue(
                    raised.exception.requires_reconciliation
                )

                self.assertEqual(len(requests), 1)

    async def test_reconciliation_required(self):

        client, requests = self.make_client(
            lambda request: httpx.Response(
                409,
                json={
                    "error":
                        "RECONCILIATION_REQUIRED"
                },
            )
        )

        with self.assertRaises(
            CardanoReconciliationRequiredError
        ) as raised:

            await client.create_anchor(
                "rule",
                DIGEST,
            )

        self.assertTrue(
            raised.exception.requires_reconciliation
        )

        self.assertEqual(len(requests), 1)

    async def test_operation_conflict(self):

        client, requests = self.make_client(
            lambda request: httpx.Response(
                409,
                json={
                    "error": "OPERATION_CONFLICT"
                },
            )
        )

        with self.assertRaises(
            CardanoConflictError
        ) as raised:

            await client.create_anchor(
                "rule",
                DIGEST,
            )

        self.assertEqual(
            raised.exception.outcome,
            "UNCERTAIN",
        )

        self.assertTrue(
            raised.exception.requires_reconciliation
        )

        self.assertEqual(len(requests), 1)

    async def test_read_failure(self):

        client, requests = self.make_client(
            lambda request: httpx.Response(
                502,
                json={
                    "error": "BLOCKFROST_HTTP_ERROR"
                },
            )
        )

        with self.assertRaises(
            CardanoTransportError
        ) as raised:

            await client.verify_anchor(
                TX_HASH,
                "rule",
                DIGEST,
            )

        self.assertEqual(
            raised.exception.outcome,
            "READ_FAILED",
        )

        self.assertEqual(len(requests), 1)

    async def test_submission_transport_failures(self):

        for exception_type in (
            httpx.ConnectTimeout,
            httpx.ReadTimeout,
            httpx.WriteTimeout,
            httpx.ConnectError,
            httpx.RemoteProtocolError,
        ):

            with self.subTest(
                exception=exception_type.__name__,
            ):

                def handler(request):

                    raise exception_type(
                        "Simulated transport failure",
                        request=request,
                    )

                client, requests = self.make_client(
                    handler
                )

                with self.assertRaises(
                    CardanoUncertainOutcomeError
                ) as raised:

                    await client.create_anchor(
                        "rule",
                        DIGEST,
                    )

                error = raised.exception

                self.assertEqual(
                    error.outcome,
                    "UNCERTAIN",
                )

                self.assertTrue(
                    error.requires_reconciliation
                )

                self.assertEqual(len(requests), 1)

    async def test_verification_timeout(self):

        def handler(request):

            raise httpx.ReadTimeout(
                "Simulated timeout",
                request=request,
            )

        client, requests = self.make_client(handler)

        with self.assertRaises(
            CardanoTransportError
        ) as raised:

            await client.verify_anchor(
                TX_HASH,
                "rule",
                DIGEST,
            )

        self.assertEqual(
            raised.exception.code,
            "TIMEOUT",
        )

        self.assertEqual(
            raised.exception.outcome,
            "READ_FAILED",
        )

        self.assertEqual(len(requests), 1)

    async def test_redirect_is_not_followed(self):

        client, requests = self.make_client(
            lambda request: httpx.Response(
                307,
                headers={
                    "Location":
                        "http://example.com/redirect"
                },
            )
        )

        with self.assertRaises(
            CardanoUncertainOutcomeError
        ):

            await client.create_anchor(
                "rule",
                DIGEST,
            )

        self.assertEqual(len(requests), 1)

    async def test_cancellation_propagates(self):

        def handler(request):

            raise asyncio.CancelledError()

        client, requests = self.make_client(handler)

        with self.assertRaises(
            asyncio.CancelledError
        ):

            await client.create_anchor(
                "rule",
                DIGEST,
            )

        self.assertEqual(len(requests), 1)

    async def test_duplicate_receipt_replay(self):

        journal = {}

        execution_count = 0

        def handler(request):

            nonlocal execution_count

            body = json.loads(request.content)

            key = (
                body["kind"],
                body["digest"],
            )

            if key not in journal:

                execution_count += 1

                journal[key] = anchor_receipt(
                    kind=body["kind"],
                    commitment=body["digest"],
                )

            return httpx.Response(
                200,
                json=journal[key],
            )

        client, requests = self.make_client(handler)

        first = await client.create_anchor(
            "rule",
            DIGEST,
        )

        replay = await client.create_anchor(
            "rule",
            DIGEST,
        )

        self.assertEqual(
            first.cardano_tx_id,
            replay.cardano_tx_id,
        )

        self.assertEqual(execution_count, 1)

        self.assertEqual(len(requests), 2)

    async def test_structured_error_and_secret_redaction(self):

        client, requests = self.make_client(
            lambda request: httpx.Response(
                502,
                json={
                    "error": "BLOCKFROST_HTTP_ERROR",
                    "message": TOKEN,
                },
            )
        )

        with self.assertRaises(
            CardanoUncertainOutcomeError
        ) as raised:

            await client.create_anchor(
                "rule",
                DIGEST,
            )

        error = raised.exception

        result = error.to_dict()

        self.assertEqual(
            result["code"],
            "BLOCKFROST_HTTP_ERROR",
        )

        self.assertEqual(
            result["operation"],
            "create_anchor",
        )

        self.assertEqual(result["http_status"], 502)

        self.assertEqual(
            result["outcome"],
            "UNCERTAIN",
        )

        self.assertTrue(
            result["requires_reconciliation"]
        )

        self.assertNotIn(
            TOKEN,
            json.dumps(result),
        )

        self.assertEqual(len(requests), 1)


if __name__ == "__main__":

    unittest.main(verbosity=2)
