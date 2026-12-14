import base64
import binascii
import re

from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field, field_validator, model_validator

from .schemas import (
    StrictModel,
    Hash256,
    OperationState,
    JournalErrorCode,
    JournalTimestamp,
)


MAX_SAFE_INTEGER = 9007199254740991

MIN_ESCROW_AMOUNT = 3000000

EXPLORER_BASE = (
    "https://preprod.cardanoscan.io/transaction/"
)


# ============================================================
# 1. Shared validation types
# ============================================================

TenderId = Annotated[
    str,
    Field(min_length=1, max_length=128),
]

NonEmptyString = Annotated[
    str,
    Field(min_length=1),
]

PreprodAddress = Annotated[
    str,
    Field(
        min_length=11,
        pattern=r"^addr_test1[023456789acdefghjklmnpqrstuvwxyz]+$",
    ),
]

SafePositiveInteger = Annotated[
    int,
    Field(ge=1, le=MAX_SAFE_INTEGER),
]

SafeNonNegativeInteger = Annotated[
    int,
    Field(ge=0, le=MAX_SAFE_INTEGER),
]

EscrowAmount = Annotated[
    int,
    Field(
        ge=MIN_ESCROW_AMOUNT,
        le=MAX_SAFE_INTEGER,
    ),
]

ConfirmedDepth = Annotated[
    int,
    Field(ge=2, le=MAX_SAFE_INTEGER),
]

EscrowState = Literal[
    "NOT_FOUND",
    "PENDING",
    "LOCKED",
    "SPENT_UNVERIFIED",
    "RELEASED",
    "REFUNDED",
]

UnverifiedReason = Literal[
    "Missing or invalid spending transaction reference",
    "Settlement transaction unavailable or invalid",
    "Escrow input not verified",
    "Ambiguous spending redeemers",
    "Unknown settlement redeemer",
    "Expected payment output missing",
]


# ============================================================
# 2. Signed authorization payload
# ============================================================

class EscrowAuthorizationPayload(StrictModel):

    mode: Literal["DEMO"]

    tender_id: TenderId

    winner_id: NonEmptyString

    rule_commitment: Hash256

    frozen_bid_set: Hash256

    proof_ref: NonEmptyString

    buyer_address: PreprodAddress

    supplier_address: PreprodAddress

    coordinator_address: PreprodAddress

    amount_lovelace: EscrowAmount

    deadline_ms: SafePositiveInteger

    expires_ms: SafePositiveInteger

    @model_validator(mode="after")
    def validate_terms(
        self,
    ) -> "EscrowAuthorizationPayload":

        if not self.tender_id.strip():

            raise ValueError(
                "Invalid tender identity"
            )

        if (
            not self.winner_id.strip()
            or not self.proof_ref.strip()
        ):

            raise ValueError(
                "Invalid authorization identity"
            )

        if self.expires_ms > self.deadline_ms:

            raise ValueError(
                "Authorization expiry exceeds deadline"
            )

        addresses = {
            self.buyer_address,
            self.supplier_address,
            self.coordinator_address,
        }

        if len(addresses) != 3:

            raise ValueError(
                "Escrow participants must be distinct"
            )

        return self


# ============================================================
# 3. Signed authorization envelope
# ============================================================

class EscrowAuthorizationEnvelope(StrictModel):

    payload: EscrowAuthorizationPayload

    signature: Annotated[
        str,
        Field(
            min_length=88,
            max_length=88,
            repr=False,
        ),
    ]

    @model_validator(mode="after")
    def validate_signature_encoding(
        self,
    ) -> "EscrowAuthorizationEnvelope":

        try:

            decoded = base64.b64decode(
                self.signature,
                validate=True,
            )

        except (ValueError, binascii.Error):

            raise ValueError(
                "Invalid authorization signature encoding"
            ) from None

        if (
            len(decoded) != 64
            or base64.b64encode(decoded).decode("ascii")
                != self.signature
        ):

            raise ValueError(
                "Invalid Ed25519 signature encoding"
            )

        return self


# ============================================================
# 4. REST request models
# ============================================================

class EscrowLockRequest(StrictModel):

    authorization: EscrowAuthorizationEnvelope

    rule_tx: Hash256

    frozen_tx: Hash256


class EscrowTenderRequest(StrictModel):

    tender_id: TenderId

    @model_validator(mode="after")
    def validate_tender_id(
        self,
    ) -> "EscrowTenderRequest":

        if not self.tender_id.strip():

            raise ValueError(
                "Invalid tender identity"
            )

        return self


# ============================================================
# 5. Common escrow reference
# ============================================================

class EscrowReference(StrictModel):

    network: Literal["preprod"]

    escrow_tx_id: Hash256

    escrow_output_index: SafeNonNegativeInteger

    amount_lovelace: EscrowAmount

    escrow_explorer: str

    @model_validator(mode="after")
    def validate_escrow_explorer(
        self,
    ) -> "EscrowReference":

        expected = (
            EXPLORER_BASE + self.escrow_tx_id
        )

        if self.escrow_explorer != expected:

            raise ValueError(
                "Unexpected escrow explorer URL"
            )

        return self


# ============================================================
# 6. Confirmed lock receipt
# ============================================================

class EscrowLockReceipt(EscrowReference):

    status: Literal["LOCKED"]

    authorization_mode: Literal["DEMO"]

    datum_hash: Hash256

    script_address: PreprodAddress

    terms: EscrowAuthorizationPayload

    confirmations: ConfirmedDepth

    @model_validator(mode="after")
    def validate_lock_receipt(
        self,
    ) -> "EscrowLockReceipt":

        if (
            self.amount_lovelace
            != self.terms.amount_lovelace
        ):

            raise ValueError(
                "Escrow amount does not match signed terms"
            )

        if (
            self.authorization_mode
            != self.terms.mode
        ):

            raise ValueError(
                "Escrow authorization mode mismatch"
            )

        return self


# ============================================================
# 7. Blockchain status and settlement evidence
# ============================================================

class EscrowStatus(EscrowReference):

    status: EscrowState

    stage: Literal[
        "lock",
        "settlement",
    ] | None = None

    confirmations: SafeNonNegativeInteger | None = None

    settlement_tx_id: Hash256 | None = None

    settlement_explorer: str | None = None

    recipient: PreprodAddress | None = None

    fees_lovelace: SafeNonNegativeInteger | None = None

    reason: UnverifiedReason | None = None

    @field_validator("fees_lovelace", mode="before")
    @classmethod
    def normalize_provider_fee(cls, value):

        # Blockfrost represents lovelace fees as
        # decimal strings in transaction responses.
        # Permit only canonical non-negative integers.

        if isinstance(value, str):

            if not re.fullmatch(
                r"(0|[1-9][0-9]{0,15})",
                value,
            ):

                raise ValueError(
                    "Invalid settlement fee encoding"
                )

            return int(value)

        return value

    @model_validator(mode="after")
    def validate_status_evidence(
        self,
    ) -> "EscrowStatus":

        base_fields = {
            "network",
            "escrow_tx_id",
            "escrow_output_index",
            "amount_lovelace",
            "escrow_explorer",
            "status",
        }

        settlement_fields = {
            "settlement_tx_id",
            "settlement_explorer",
        }

        supplied = (
            self.model_fields_set - base_fields
        )

        if self.status == "NOT_FOUND":

            expected = set()

        elif self.status == "LOCKED":

            expected = {
                "confirmations",
            }

        elif self.status == "PENDING":

            expected = {
                "stage",
                "confirmations",
            }

            if self.stage == "settlement":

                expected |= settlement_fields

            elif self.stage != "lock":

                raise ValueError(
                    "Pending status requires a valid stage"
                )

        elif self.status == "SPENT_UNVERIFIED":

            expected = {
                "reason",
            }

            if (
                supplied.intersection(
                    settlement_fields
                )
            ):

                expected |= settlement_fields

        else:

            # RELEASED or REFUNDED

            expected = settlement_fields | {
                "confirmations",
                "recipient",
                "fees_lovelace",
            }


        # Reject status-inappropriate fields.

        if supplied != expected:

            raise ValueError(
                "Invalid escrow status field combination"
            )


        # Present evidence fields must not be null.

        for field in expected:

            if getattr(self, field) is None:

                raise ValueError(
                    "Missing required escrow evidence"
                )


        # Validate confirmation depth.

        if self.status == "PENDING":

            if self.confirmations >= 2:

                raise ValueError(
                    "Pending confirmation depth is invalid"
                )

        if self.status in (
            "LOCKED",
            "RELEASED",
            "REFUNDED",
        ):

            if self.confirmations < 2:

                raise ValueError(
                    "Insufficient confirmation depth"
                )


        # Validate settlement identity.

        if self.settlement_tx_id is not None:

            if (
                self.settlement_tx_id
                == self.escrow_tx_id
            ):

                raise ValueError(
                    "Settlement cannot equal the lock transaction"
                )

            expected_explorer = (
                EXPLORER_BASE
                + self.settlement_tx_id
            )

            if (
                self.settlement_explorer
                != expected_explorer
            ):

                raise ValueError(
                    "Unexpected settlement explorer URL"
                )


        return self


# ============================================================
# 8. Escrow lock journal evidence
# ============================================================

class EscrowOperationEvidence(StrictModel):

    state: OperationState

    cardano_tx_id: Hash256 | None

    reported_tx_id: Hash256 | None

    error_code: JournalErrorCode | None

    updated_at: JournalTimestamp

    @model_validator(mode="after")
    def validate_operation_evidence(
        self,
    ) -> "EscrowOperationEvidence":

        try:

            datetime.fromisoformat(
                self.updated_at.replace(
                    "Z",
                    "+00:00",
                )
            )

        except ValueError:

            raise ValueError(
                "Invalid journal timestamp"
            ) from None

        if (
            self.state == "COMPLETED"
            and self.cardano_tx_id is None
        ):

            raise ValueError(
                "Completed operation requires a recorded transaction"
            )

        return self
