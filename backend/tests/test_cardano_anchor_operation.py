import json
import unittest

import httpx

from app.integrations.cardano import (
    AnchorOperationEvidence,
    CardanoClient,
    CardanoConfig,
    CardanoError,
    CardanoValidationError,
    CardanoResponseValidationError,
)


TOKEN = "a" * 64

DIGEST = "b" * 64

TX_HASH = "c" * 64

REPORTED_HASH = "d" * 64

OTHER_DIGEST = "e" * 64


def evidence(**overrides):

    return {
        "network": "preprod",
        "kind": "rule",
        "commitment": DIGEST,
        "state": "COMPLETED",
        "cardano_tx_id": TX_HASH,
        "reported_tx_id": None,
        "error_code": None,
        "updated_at":
            "2026-12-04T06:26:40.699Z",
        "in_progress": False,
        **overrides,
    }


class AnchorOperationTests(
    unittest.IsolatedAsyncioTestCase
):

    def make_client(self, handler):

        return CardanoClient(
            CardanoConfig(
                api_token=TOKEN,
            ),

            transport=httpx.MockTransport(
                handler,
            ),
        )


    async def lookup_response(
        self,
        payload,
        status=200,
        kind="rule",
        digest=DIGEST,
    ):

        async with self.make_client(
            lambda request: httpx.Response(
                status,
                json=payload,
            )
        ) as client:

            return await client.get_anchor_operation(
                kind,
                digest,
            )


    # 1. Validate request and authentication.

    async def test_completed_operation(self):

        def handler(request):

            self.assertEqual(
                request.method,
                "POST",
            )

            self.assertEqual(
                request.url.path,
                "/v1/anchors/operation",
            )

            self.assertEqual(
                request.headers["Authorization"],
                "Bearer " + TOKEN,
            )

            self.assertEqual(
                json.loads(request.content),
                {
                    "kind": "rule",
                    "digest": DIGEST,
                },
            )

            timeout = request.extensions["timeout"]

            self.assertEqual(
                timeout["read"],
                60.0,
            )

            return httpx.Response(
                200,
                json=evidence(),
            )

        async with self.make_client(
            handler,
        ) as client:

            result = await client.get_anchor_operation(
                "rule",
                DIGEST,
            )

        self.assertIsInstance(
            result,
            AnchorOperationEvidence,
        )

        self.assertEqual(
            result.state,
            "COMPLETED",
        )

        self.assertEqual(
            result.cardano_tx_id,
            TX_HASH,
        )


    # 2. All commitment kinds are supported.

    async def test_all_anchor_kinds(self):

        for kind in (
            "rule",
            "bid",
            "frozen",
        ):

            with self.subTest(kind=kind):

                result = await self.lookup_response(
                    evidence(kind=kind),
                    kind=kind,
                )

                self.assertEqual(
                    result.kind,
                    kind,
                )


    # 3. Active and inactive pending records.

    async def test_pending_activity_states(self):

        for active in (True, False):

            with self.subTest(active=active):

                result = await self.lookup_response(
                    evidence(
                        state="PENDING",
                        cardano_tx_id=None,
                        in_progress=active,
                    )
                )

                self.assertEqual(
                    result.state,
                    "PENDING",
                )

                self.assertIs(
                    result.in_progress,
                    active,
                )

                self.assertIsNone(
                    result.cardano_tx_id,
                )


    # 4. Never promote unverified reported hashes.

    async def test_uncertain_hash_separation(self):

        result = await self.lookup_response(
            evidence(
                state="RECONCILIATION_REQUIRED",
                cardano_tx_id=None,
                reported_tx_id=REPORTED_HASH,
                error_code="SUBMISSION_UNKNOWN",
            )
        )

        self.assertIsNone(
            result.cardano_tx_id,
        )

        self.assertEqual(
            result.reported_tx_id,
            REPORTED_HASH,
        )

        result = await self.lookup_response(
            evidence(
                state="RECONCILIATION_REQUIRED",
                cardano_tx_id=TX_HASH,
                reported_tx_id=REPORTED_HASH,
            )
        )

        self.assertEqual(
            result.cardano_tx_id,
            TX_HASH,
        )

        self.assertEqual(
            result.reported_tx_id,
            REPORTED_HASH,
        )


    # 5. Missing operation is a structured read failure.

    async def test_operation_not_found(self):

        with self.assertRaises(
            CardanoError
        ) as captured:

            await self.lookup_response(
                {
                    "error": "OPERATION_NOT_FOUND",
                },
                status=404,
            )

        error = captured.exception

        self.assertEqual(
            error.code,
            "OPERATION_NOT_FOUND",
        )

        self.assertEqual(
            error.http_status,
            404,
        )

        self.assertEqual(
            error.outcome,
            "READ_FAILED",
        )

        self.assertFalse(
            error.requires_reconciliation,
        )


    # 6. Corrupted journal errors are sanitized.

    async def test_invalid_journal_error(self):

        with self.assertRaises(
            CardanoError
        ) as captured:

            await self.lookup_response(
                {
                    "error": "ANCHOR_JOURNAL_INVALID",
                    "message": "Private internal data",
                },
                status=500,
            )

        error = captured.exception

        self.assertEqual(
            error.code,
            "ANCHOR_JOURNAL_INVALID",
        )

        self.assertEqual(
            error.outcome,
            "READ_FAILED",
        )

        self.assertNotIn(
            "Private internal data",
            str(error),
        )


    # 7. Invalid input never performs an HTTP request.

    async def test_invalid_local_request(self):

        calls = 0

        def handler(request):

            nonlocal calls

            calls += 1

            return httpx.Response(500)

        async with self.make_client(
            handler,
        ) as client:

            for kind, digest in (
                ("unknown", DIGEST),
                ("rule", "invalid"),
                ("rule", "A" * 64),
            ):

                with self.subTest(
                    kind=kind,
                    digest=digest,
                ):

                    with self.assertRaises(
                        CardanoValidationError
                    ) as captured:

                        await client.get_anchor_operation(
                            kind,
                            digest,
                        )

                    self.assertEqual(
                        captured.exception.outcome,
                        "READ_FAILED",
                    )

        self.assertEqual(calls, 0)


    # 8. Reject evidence for a different commitment.

    async def test_mismatched_evidence(self):

        for overrides in (
            {"kind": "bid"},
            {"commitment": OTHER_DIGEST},
        ):

            with self.subTest(
                overrides=overrides,
            ):

                with self.assertRaises(
                    CardanoResponseValidationError
                ) as captured:

                    await self.lookup_response(
                        evidence(**overrides)
                    )

                self.assertEqual(
                    captured.exception.code,
                    "INVALID_RESPONSE",
                )


    # 9. Strict response validation.

    async def test_invalid_response_schema(self):

        cases = [
            evidence(
                network="mainnet",
            ),

            evidence(
                state="UNKNOWN",
            ),

            evidence(
                cardano_tx_id=None,
            ),

            evidence(
                cardano_tx_id="invalid",
            ),

            evidence(
                reported_tx_id="invalid",
            ),

            evidence(
                in_progress=True,
            ),

            evidence(
                state="RECONCILIATION_REQUIRED",
                in_progress=True,
            ),

            evidence(
                in_progress="false",
            ),

            evidence(
                error_code="unsafe error text",
            ),

            evidence(
                updated_at="invalid",
            ),

            evidence(
                updated_at=
                    "2026-02-31T06:26:40.699Z",
            ),

            evidence(
                unexpected_secret="private",
            ),
        ]

        missing = evidence()

        del missing["reported_tx_id"]

        cases.append(missing)

        for payload in cases:

            with self.subTest(payload=payload):

                with self.assertRaises(
                    CardanoResponseValidationError
                ) as captured:

                    await self.lookup_response(
                        payload,
                    )

                self.assertEqual(
                    captured.exception.outcome,
                    "READ_FAILED",
                )

                self.assertEqual(
                    captured.exception.code,
                    "INVALID_RESPONSE",
                )


    # 10. Transport and HTTP failures are read failures.

    async def test_read_failures(self):

        for status, code in (
            (401, "UNAUTHORIZED"),
            (409, "SERVICE_BUSY"),
            (500, "REQUEST_FAILED"),
        ):

            with self.subTest(status=status):

                with self.assertRaises(
                    CardanoError
                ) as captured:

                    await self.lookup_response(
                        {"error": code},
                        status=status,
                    )

                self.assertEqual(
                    captured.exception.outcome,
                    "READ_FAILED",
                )

                self.assertEqual(
                    captured.exception.code,
                    code,
                )


        calls = 0

        def timeout_handler(request):

            nonlocal calls

            calls += 1

            raise httpx.ReadTimeout(
                "Simulated timeout",
                request=request,
            )

        async with self.make_client(
            timeout_handler,
        ) as client:

            with self.assertRaises(
                CardanoError
            ) as captured:

                await client.get_anchor_operation(
                    "rule",
                    DIGEST,
                )

            self.assertEqual(
                captured.exception.code,
                "TIMEOUT",
            )

            self.assertEqual(
                captured.exception.outcome,
                "READ_FAILED",
            )

        self.assertEqual(calls, 1)


if __name__ == "__main__":

    unittest.main()
