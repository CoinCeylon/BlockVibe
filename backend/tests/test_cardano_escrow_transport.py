import asyncio
import json
import unittest

import httpx

from app.integrations.cardano import (
    CardanoClient,
    CardanoConfig,
    CardanoError,
    CardanoValidationError,
    CardanoResponseValidationError,
    CardanoUncertainOutcomeError,
    EscrowLockReceipt,
    EscrowStatus,
    EscrowOperationEvidence,
)

from test_cardano_escrow_schemas import (
    RULE,
    FROZEN,
    LOCK_TX,
    REPORTED_TX,
    TENDER,
    BUYER,
    SUPPLIER,
    EXPLORER,
    SIGNATURE,
    terms,
    envelope,
    reference,
    lock_receipt,
    settlement,
    journal,
)


TOKEN = "a" * 64

OTHER_TX = "9" * 64


class EscrowTransportTests(
    unittest.IsolatedAsyncioTestCase
):

    def make_client(self, handler):

        return CardanoClient(
            CardanoConfig(api_token=TOKEN),
            transport=httpx.MockTransport(handler),
        )

    async def call(
        self,
        method,
        payload,
        *,
        status=200,
        **kwargs,
    ):

        async with self.make_client(
            lambda request: httpx.Response(
                status,
                json=payload,
            )
        ) as client:

            if method == "lock_escrow":

                return await client.lock_escrow(
                    envelope(),
                    RULE,
                    FROZEN,
                )

            return await getattr(
                client,
                method,
            )(
                TENDER,
                **kwargs,
            )


    # 1. Exact lock request and timeout.

    async def test_lock_transport(self):

        def handler(request):

            self.assertEqual(
                request.method,
                "POST",
            )

            self.assertEqual(
                request.url.path,
                "/v1/escrow/lock",
            )

            self.assertEqual(
                request.headers["Authorization"],
                "Bearer " + TOKEN,
            )

            self.assertEqual(
                json.loads(request.content),
                {
                    "authorization": envelope(),
                    "rule_tx": RULE,
                    "frozen_tx": FROZEN,
                },
            )

            self.assertEqual(
                request.extensions["timeout"]["read"],
                600.0,
            )

            return httpx.Response(
                200,
                json=lock_receipt(),
            )

        async with self.make_client(handler) as client:

            result = await client.lock_escrow(
                envelope(),
                RULE,
                FROZEN,
            )

        self.assertIsInstance(
            result,
            EscrowLockReceipt,
        )

        self.assertEqual(
            result.escrow_tx_id,
            LOCK_TX,
        )


    # 2. All tender-based endpoints.

    async def test_tender_endpoint_contracts(self):

        cases = (
            (
                "release_escrow",
                "release",
                settlement("RELEASED"),
                600.0,
            ),
            (
                "refund_escrow",
                "refund",
                settlement("REFUNDED"),
                600.0,
            ),
            (
                "get_escrow_status",
                "status",
                reference(
                    status="LOCKED",
                    confirmations=3,
                ),
                60.0,
            ),
            (
                "get_escrow_operation",
                "operation",
                journal(),
                60.0,
            ),
        )

        for method, endpoint, payload, timeout in cases:

            with self.subTest(method=method):

                def handler(request):

                    self.assertEqual(
                        request.method,
                        "POST",
                    )

                    self.assertEqual(
                        request.url.path,
                        "/v1/escrow/" + endpoint,
                    )

                    self.assertEqual(
                        request.headers["Authorization"],
                        "Bearer " + TOKEN,
                    )

                    self.assertEqual(
                        json.loads(request.content),
                        {"tender_id": TENDER},
                    )

                    self.assertEqual(
                        request.extensions["timeout"]["read"],
                        timeout,
                    )

                    return httpx.Response(
                        200,
                        json=payload,
                    )

                async with self.make_client(
                    handler
                ) as client:

                    result = await getattr(
                        client,
                        method,
                    )(TENDER)

                self.assertEqual(
                    result.model_dump(
                        exclude_unset=True,
                    ),
                    payload,
                )


    # 3. All supported blockchain status shapes.

    async def test_status_variants(self):

        cases = (
            reference(status="NOT_FOUND"),

            reference(
                status="PENDING",
                stage="lock",
                confirmations=1,
            ),

            reference(
                status="LOCKED",
                confirmations=3,
            ),

            reference(
                status="SPENT_UNVERIFIED",
                reason=(
                    "Missing or invalid spending "
                    "transaction reference"
                ),
            ),

            settlement("RELEASED"),

            settlement("REFUNDED"),
        )

        for payload in cases:

            with self.subTest(
                status=payload["status"],
            ):

                result = await self.call(
                    "get_escrow_status",
                    payload,
                )

                self.assertIsInstance(
                    result,
                    EscrowStatus,
                )

                self.assertEqual(
                    result.status,
                    payload["status"],
                )


    # 4. Actual provider fee encoding.

    async def test_fee_normalization(self):

        for fee in (244837, "244837"):

            result = await self.call(
                "release_escrow",
                settlement(fees_lovelace=fee),
            )

            self.assertEqual(
                result.fees_lovelace,
                244837,
            )

            self.assertIs(
                type(result.fees_lovelace),
                int,
            )

        for fee in (
            True,
            1.25,
            "-1",
            "1.25",
            "001",
            " 1",
            "9007199254740992",
        ):

            with self.subTest(fee=fee):

                with self.assertRaises(
                    CardanoUncertainOutcomeError
                ):

                    await self.call(
                        "release_escrow",
                        settlement(
                            fees_lovelace=fee
                        ),
                    )


    # 5. No HTTP requests for invalid local inputs.

    async def test_invalid_inputs(self):

        calls = 0

        def handler(request):

            nonlocal calls

            calls += 1

            return httpx.Response(500)

        async with self.make_client(handler) as client:

            for authorization, rule_tx in (
                (envelope(), "invalid"),

                (envelope(signature="invalid"), RULE),

                (
                    envelope(
                        payload=terms(
                            amount_lovelace=1
                        )
                    ),
                    RULE,
                ),
            ):

                with self.assertRaises(
                    CardanoValidationError
                ) as captured:

                    await client.lock_escrow(
                        authorization,
                        rule_tx,
                        FROZEN,
                    )

                self.assertEqual(
                    captured.exception.outcome,
                    "NOT_SUBMITTED",
                )

            for method in (
                "release_escrow",
                "refund_escrow",
                "get_escrow_status",
                "get_escrow_operation",
            ):

                with self.assertRaises(
                    CardanoValidationError
                ) as captured:

                    await getattr(
                        client,
                        method,
                    )(" ")

                expected = (
                    "READ_FAILED"
                    if method.startswith("get_")
                    else "NOT_SUBMITTED"
                )

                self.assertEqual(
                    captured.exception.outcome,
                    expected,
                )

        self.assertEqual(calls, 0)


    # 6. Lock terms must match the authorization.

    async def test_mismatched_lock_terms(self):

        for changes in (
            {"tender_id": "OTHER-TENDER"},
            {"winner_id": "different-winner"},
            {"proof_ref": "different-proof"},
            {"rule_commitment": OTHER_TX},
            {"frozen_bid_set": OTHER_TX},
            {"expires_ms": 1},
        ):

            with self.subTest(changes=changes):

                with self.assertRaises(
                    CardanoUncertainOutcomeError
                ) as captured:

                    await self.call(
                        "lock_escrow",
                        lock_receipt(
                            terms=terms(**changes)
                        ),
                    )

                self.assertEqual(
                    captured.exception.code,
                    "INVALID_RESPONSE",
                )

                self.assertTrue(
                    captured.exception.requires_reconciliation,
                )


    # 7. Settlement action mismatch.

    async def test_wrong_settlement_outcome(self):

        cases = (
            (
                "release_escrow",
                settlement("REFUNDED"),
            ),

            (
                "refund_escrow",
                settlement("RELEASED"),
            ),

            (
                "release_escrow",
                reference(
                    status="LOCKED",
                    confirmations=3,
                ),
            ),
        )

        for method, payload in cases:

            with self.assertRaises(
                CardanoUncertainOutcomeError
            ):

                await self.call(
                    method,
                    payload,
                )


    # 8. Match backend-persisted lock reference.

    async def test_expected_lock_validation(self):

        expected = EscrowLockReceipt.model_validate(
            lock_receipt()
        )

        result = await self.call(
            "release_escrow",
            settlement(),
            expected_lock=expected,
        )

        self.assertEqual(
            result.recipient,
            SUPPLIER,
        )

        cases = (
            settlement(
                escrow_tx_id=OTHER_TX,
                escrow_explorer=EXPLORER + OTHER_TX,
            ),

            settlement(
                escrow_output_index=1,
            ),

            settlement(
                amount_lovelace=6000000,
            ),

            settlement(
                recipient=BUYER,
            ),
        )

        for payload in cases:

            with self.assertRaises(
                CardanoUncertainOutcomeError
            ):

                await self.call(
                    "release_escrow",
                    payload,
                    expected_lock=expected,
                )

            with self.assertRaises(
                CardanoResponseValidationError
            ):

                await self.call(
                    "get_escrow_status",
                    payload,
                    expected_lock=expected,
                )


    # 9. Expected lock tender mismatch is local.

    async def test_expected_lock_wrong_tender(self):

        expected = EscrowLockReceipt.model_validate(
            lock_receipt(
                terms=terms(
                    tender_id="OTHER-TENDER"
                )
            )
        )

        calls = 0

        def handler(request):

            nonlocal calls

            calls += 1

            return httpx.Response(500)

        async with self.make_client(handler) as client:

            with self.assertRaises(
                CardanoValidationError
            ) as captured:

                await client.refund_escrow(
                    TENDER,
                    expected_lock=expected,
                )

            self.assertEqual(
                captured.exception.outcome,
                "NOT_SUBMITTED",
            )

        self.assertEqual(calls, 0)


    # 10. Preserve lock-operation hash distinctions.

    async def test_lock_operation_evidence(self):

        result = await self.call(
            "get_escrow_operation",
            journal(
                state="RECONCILIATION_REQUIRED",
                cardano_tx_id=None,
                reported_tx_id=REPORTED_TX,
                error_code="SUBMISSION_UNKNOWN",
            ),
        )

        self.assertIsInstance(
            result,
            EscrowOperationEvidence,
        )

        self.assertIsNone(
            result.cardano_tx_id,
        )

        self.assertEqual(
            result.reported_tx_id,
            REPORTED_TX,
        )


    # 11. Structured HTTP error handling.

    async def test_escrow_http_errors(self):

        cases = (
            (
                "lock_escrow",
                400,
                "INVALID_ANCHORS",
                "NOT_SUBMITTED",
            ),

            (
                "lock_escrow",
                400,
                "WALLET_MISMATCH",
                "NOT_SUBMITTED",
            ),

            (
                "release_escrow",
                401,
                "UNAUTHORIZED",
                "NOT_SUBMITTED",
            ),

            (
                "refund_escrow",
                409,
                "SERVICE_BUSY",
                "NOT_SUBMITTED",
            ),

            (
                "release_escrow",
                409,
                "RELEASE_DEADLINE",
                "UNCERTAIN",
            ),

            (
                "refund_escrow",
                409,
                "REFUND_TOO_EARLY",
                "UNCERTAIN",
            ),

            (
                "release_escrow",
                409,
                "ESCROW_NOT_LOCKED",
                "UNCERTAIN",
            ),

            (
                "release_escrow",
                409,
                "SETTLEMENT_UNVERIFIED",
                "UNCERTAIN",
            ),

            (
                "lock_escrow",
                409,
                "RECONCILIATION_REQUIRED",
                "UNCERTAIN",
            ),

            (
                "lock_escrow",
                409,
                "OPERATION_CONFLICT",
                "UNCERTAIN",
            ),

            (
                "lock_escrow",
                409,
                "ESCROW_OUTPUT_UNVERIFIED",
                "UNCERTAIN",
            ),

            (
                "get_escrow_status",
                404,
                "ESCROW_NOT_FOUND",
                "READ_FAILED",
            ),

            (
                "get_escrow_operation",
                404,
                "OPERATION_NOT_FOUND",
                "READ_FAILED",
            ),
        )

        for method, status, code, outcome in cases:

            with self.subTest(
                method=method,
                code=code,
            ):

                with self.assertRaises(
                    CardanoError
                ) as captured:

                    await self.call(
                        method,
                        {
                            "error": code,
                            "message":
                                "Private internal data",
                        },
                        status=status,
                    )

                error = captured.exception

                self.assertEqual(
                    error.code,
                    code,
                )

                self.assertEqual(
                    error.outcome,
                    outcome,
                )

                self.assertEqual(
                    error.http_status,
                    status,
                )

                self.assertNotIn(
                    "Private internal data",
                    str(error),
                )


    # 12. Timeout classification and no retries.

    async def test_timeout_no_retry(self):

        for method in (
            "lock_escrow",
            "release_escrow",
            "refund_escrow",
            "get_escrow_status",
            "get_escrow_operation",
        ):

            calls = 0

            def handler(request):

                nonlocal calls

                calls += 1

                raise httpx.ReadTimeout(
                    "Simulated timeout",
                    request=request,
                )

            async with self.make_client(
                handler
            ) as client:

                with self.assertRaises(
                    CardanoError
                ) as captured:

                    if method == "lock_escrow":

                        await client.lock_escrow(
                            envelope(),
                            RULE,
                            FROZEN,
                        )

                    else:

                        await getattr(
                            client,
                            method,
                        )(TENDER)

                expected = (
                    "READ_FAILED"
                    if method.startswith("get_")
                    else "UNCERTAIN"
                )

                self.assertEqual(
                    captured.exception.outcome,
                    expected,
                )

                self.assertEqual(
                    captured.exception.code,
                    "TIMEOUT",
                )

            self.assertEqual(calls, 1)


    # 13. Malformed successful responses.

    async def test_invalid_response(self):

        cases = (
            (
                "lock_escrow",
                CardanoUncertainOutcomeError,
            ),

            (
                "release_escrow",
                CardanoUncertainOutcomeError,
            ),

            (
                "refund_escrow",
                CardanoUncertainOutcomeError,
            ),

            (
                "get_escrow_status",
                CardanoResponseValidationError,
            ),

            (
                "get_escrow_operation",
                CardanoResponseValidationError,
            ),
        )

        for method, error_type in cases:

            with self.assertRaises(error_type):

                await self.call(
                    method,
                    {"unexpected": "response"},
                )


    # 14. Cancellation propagates to the caller.

    async def test_cancellation_propagates(self):

        async def handler(request):

            raise asyncio.CancelledError()

        async with self.make_client(handler) as client:

            with self.assertRaises(
                asyncio.CancelledError
            ):

                await client.release_escrow(
                    TENDER
                )


    # 15. Sensitive request values are not leaked.

    async def test_error_secret_redaction(self):

        with self.assertRaises(
            CardanoError
        ) as captured:

            await self.call(
                "lock_escrow",
                {
                    "error": SIGNATURE,
                    "message": TOKEN,
                },
                status=500,
            )

        error = captured.exception

        serialized = json.dumps(
            error.to_dict()
        )

        self.assertNotIn(
            SIGNATURE,
            serialized,
        )

        self.assertNotIn(
            TOKEN,
            serialized,
        )

        self.assertEqual(
            error.outcome,
            "UNCERTAIN",
        )


if __name__ == "__main__":

    unittest.main()
