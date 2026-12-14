import base64
import unittest

from pydantic import ValidationError

from app.integrations.cardano.escrow_schemas import (
    EscrowAuthorizationPayload,
    EscrowAuthorizationEnvelope,
    EscrowLockRequest,
    EscrowTenderRequest,
    EscrowLockReceipt,
    EscrowStatus,
    EscrowOperationEvidence,
)


RULE = "a" * 64

FROZEN = "b" * 64

LOCK_TX = "c" * 64

SETTLEMENT_TX = "d" * 64

DATUM = "e" * 64

REPORTED_TX = "f" * 64

BUYER = "addr_test1" + "q" * 50

SUPPLIER = "addr_test1" + "w" * 50

COORDINATOR = "addr_test1" + "e" * 50

SCRIPT = "addr_test1" + "r" * 50

TENDER = "1d806a43-c95c-4040-8e34-715b3dd81e78"

WINNER = "54f54927-3dfd-4d98-a532-96cdc907f7fa"

EXPLORER = (
    "https://preprod.cardanoscan.io/transaction/"
)

SIGNATURE = base64.b64encode(
    bytes(range(64))
).decode("ascii")


def terms(**overrides):

    return {
        "mode": "DEMO",
        "tender_id": TENDER,
        "winner_id": WINNER,
        "rule_commitment": RULE,
        "frozen_bid_set": FROZEN,
        "proof_ref": "demo-proof-fixture",
        "buyer_address": BUYER,
        "supplier_address": SUPPLIER,
        "coordinator_address": COORDINATOR,
        "amount_lovelace": 5000000,
        "deadline_ms": 1796315736259,
        "expires_ms": 1796315556259,
        **overrides,
    }


def envelope(**overrides):

    return {
        "payload": terms(),
        "signature": SIGNATURE,
        **overrides,
    }


def reference(**overrides):

    return {
        "network": "preprod",
        "escrow_tx_id": LOCK_TX,
        "escrow_output_index": 0,
        "amount_lovelace": 5000000,
        "escrow_explorer": EXPLORER + LOCK_TX,
        **overrides,
    }


def lock_receipt(**overrides):

    return {
        **reference(),
        "status": "LOCKED",
        "authorization_mode": "DEMO",
        "datum_hash": DATUM,
        "script_address": SCRIPT,
        "terms": terms(),
        "confirmations": 3,
        **overrides,
    }


def settlement(status="RELEASED", **overrides):

    return {
        **reference(),
        "status": status,
        "settlement_tx_id": SETTLEMENT_TX,
        "settlement_explorer":
            EXPLORER + SETTLEMENT_TX,
        "confirmations": 3,
        "recipient":
            SUPPLIER if status == "RELEASED" else BUYER,
        "fees_lovelace": 244837,
        **overrides,
    }


def journal(**overrides):

    return {
        "state": "COMPLETED",
        "cardano_tx_id": LOCK_TX,
        "reported_tx_id": None,
        "error_code": None,
        "updated_at":
            "2026-12-04T06:26:40.699Z",
        **overrides,
    }


class EscrowSchemaTests(unittest.TestCase):

    # 1. Valid authorization terms.

    def test_valid_authorization(self):

        result = EscrowAuthorizationPayload.model_validate(
            terms()
        )

        self.assertEqual(
            result.amount_lovelace,
            5000000,
        )

        self.assertEqual(
            result.mode,
            "DEMO",
        )


    # 2. Invalid authorization terms.

    def test_invalid_authorization(self):

        cases = [
            {"mode": "VERIFIED"},

            {"amount_lovelace": 2999999},

            {"amount_lovelace": "5000000"},

            {"amount_lovelace": True},

            {"amount_lovelace": 9007199254740992},

            {"deadline_ms": 0},

            {"expires_ms": 1796315736260},

            {"rule_commitment": "invalid"},

            {"frozen_bid_set": "A" * 64},

            {"tender_id": "   "},

            {"winner_id": ""},

            {"proof_ref": " "},

            {"buyer_address": "addr1invalid"},

            {"supplier_address": BUYER},

            {"coordinator_address": BUYER},

            {"unexpected_field": "invalid"},
        ]

        for overrides in cases:

            with self.subTest(overrides=overrides):

                with self.assertRaises(ValidationError):

                    EscrowAuthorizationPayload.model_validate(
                        terms(**overrides)
                    )


    # 3. Valid authorization signature encoding.

    def test_authorization_envelope(self):

        result = EscrowAuthorizationEnvelope.model_validate(
            envelope()
        )

        self.assertEqual(
            result.signature,
            SIGNATURE,
        )

        self.assertNotIn(
            SIGNATURE,
            repr(result),
        )


    # 4. Invalid signature encoding.

    def test_invalid_signature_encoding(self):

        for signature in (
            "",
            "!" * 88,
            base64.b64encode(bytes(63)).decode(),
            base64.b64encode(bytes(65)).decode(),
        ):

            with self.subTest(signature=signature):

                with self.assertRaises(ValidationError):

                    EscrowAuthorizationEnvelope.model_validate(
                        envelope(signature=signature)
                    )


    # 5. Lock request and replay compatibility.

    def test_lock_request(self):

        request = {
            "authorization": envelope(),
            "rule_tx": RULE,
            "frozen_tx": FROZEN,
        }

        result = EscrowLockRequest.model_validate(
            request
        )

        self.assertEqual(
            result.model_dump(),
            request,
        )

        # Do not reject old signed terms locally.
        # The server supports completed operation replay.

        self.assertEqual(
            result.authorization.payload.expires_ms,
            1796315556259,
        )

        for field in (
            "rule_tx",
            "frozen_tx",
        ):

            with self.assertRaises(ValidationError):

                EscrowLockRequest.model_validate({
                    **request,
                    field: "invalid",
                })


    # 6. Tender identity validation.

    def test_tender_request(self):

        for tender_id in (
            TENDER,
            "DEMO-001",
        ):

            result = EscrowTenderRequest(
                tender_id=tender_id
            )

            self.assertEqual(
                result.tender_id,
                tender_id,
            )

        for tender_id in (
            "",
            "   ",
            "a" * 129,
            123,
            None,
        ):

            with self.assertRaises(ValidationError):

                EscrowTenderRequest(
                    tender_id=tender_id
                )


    # 7. Valid lock receipt.

    def test_confirmed_lock_receipt(self):

        result = EscrowLockReceipt.model_validate(
            lock_receipt()
        )

        self.assertEqual(
            result.escrow_tx_id,
            LOCK_TX,
        )

        self.assertEqual(
            result.terms.tender_id,
            TENDER,
        )

        self.assertEqual(
            result.status,
            "LOCKED",
        )


    # 8. Invalid lock receipt.

    def test_invalid_lock_receipt(self):

        cases = [
            {"network": "mainnet"},

            {"status": "PENDING"},

            {"authorization_mode": "VERIFIED"},

            {"confirmations": 1},

            {"escrow_output_index": -1},

            {"escrow_output_index": True},

            {"datum_hash": "invalid"},

            {"escrow_explorer": "https://example.com"},

            {"amount_lovelace": 6000000},

            {"terms": terms(amount_lovelace=6000000)},

            {"unexpected_field": "invalid"},
        ]

        for overrides in cases:

            with self.subTest(overrides=overrides):

                with self.assertRaises(ValidationError):

                    EscrowLockReceipt.model_validate(
                        lock_receipt(**overrides)
                    )


    # 9. Supported blockchain status shapes.

    def test_supported_statuses(self):

        cases = [
            reference(
                status="NOT_FOUND",
            ),

            reference(
                status="PENDING",
                stage="lock",
                confirmations=0,
            ),

            reference(
                status="PENDING",
                stage="settlement",
                confirmations=1,
                settlement_tx_id=SETTLEMENT_TX,
                settlement_explorer=
                    EXPLORER + SETTLEMENT_TX,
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

            reference(
                status="SPENT_UNVERIFIED",
                settlement_tx_id=SETTLEMENT_TX,
                settlement_explorer=
                    EXPLORER + SETTLEMENT_TX,
                reason="Unknown settlement redeemer",
            ),

            settlement("RELEASED"),

            settlement("REFUNDED"),
        ]

        for payload in cases:

            with self.subTest(status=payload["status"]):

                result = EscrowStatus.model_validate(
                    payload
                )

                self.assertEqual(
                    result.model_dump(exclude_unset=True),
                    payload,
                )


    # 10. Invalid status combinations.

    def test_invalid_status_combinations(self):

        cases = [
            reference(
                status="UNKNOWN",
            ),

            reference(
                status="LOCKED",
            ),

            reference(
                status="LOCKED",
                confirmations=1,
            ),

            reference(
                status="NOT_FOUND",
                confirmations=None,
            ),

            reference(
                status="PENDING",
                confirmations=1,
            ),

            reference(
                status="PENDING",
                stage="lock",
                confirmations=2,
            ),

            reference(
                status="PENDING",
                stage="settlement",
                confirmations=1,
            ),

            reference(
                status="SPENT_UNVERIFIED",
            ),

            reference(
                status="SPENT_UNVERIFIED",
                reason="Unknown settlement redeemer",
                settlement_tx_id=SETTLEMENT_TX,
            ),

            settlement(
                confirmations=1,
            ),

            settlement(
                recipient=None,
            ),

            settlement(
                fees_lovelace=-1,
            ),

            settlement(
                settlement_explorer="https://example.com",
            ),

            settlement(
                settlement_tx_id=LOCK_TX,
                settlement_explorer=EXPLORER + LOCK_TX,
            ),

            settlement(
                unexpected_secret="invalid",
            ),
        ]

        for payload in cases:

            with self.subTest(payload=payload):

                with self.assertRaises(ValidationError):

                    EscrowStatus.model_validate(
                        payload
                    )


    # 11. Lock operation evidence.

    def test_operation_evidence(self):

        cases = [
            journal(),

            journal(
                state="PENDING",
                cardano_tx_id=None,
            ),

            journal(
                state="RECONCILIATION_REQUIRED",
                cardano_tx_id=None,
                reported_tx_id=REPORTED_TX,
                error_code="SUBMISSION_UNKNOWN",
            ),

            journal(
                state="RECONCILIATION_REQUIRED",
                reported_tx_id=REPORTED_TX,
            ),
        ]

        for payload in cases:

            result = EscrowOperationEvidence.model_validate(
                payload
            )

            self.assertEqual(
                result.model_dump(),
                payload,
            )


    # 12. Invalid lock operation evidence.

    def test_invalid_operation_evidence(self):

        cases = [
            journal(cardano_tx_id=None),

            journal(state="FAILED"),

            journal(reported_tx_id="invalid"),

            journal(error_code="Private error message"),

            journal(updated_at="invalid"),

            journal(
                updated_at=
                    "2026-02-31T06:26:40.699Z"
            ),

            journal(in_progress=True),
        ]

        for payload in cases:

            with self.assertRaises(ValidationError):

                EscrowOperationEvidence.model_validate(
                    payload
                )


if __name__ == "__main__":

    unittest.main()
