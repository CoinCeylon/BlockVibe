from datetime import datetime

from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)


AnchorKind = Literal["rule", "bid", "frozen"]


Hash256 = Annotated[
    str,
    Field(
        min_length=64,
        max_length=64,
        pattern=r"^[0-9a-f]{64}$",
    ),
]


class StrictModel(BaseModel):

    model_config = ConfigDict(
        strict=True,
        extra="forbid",
        frozen=True,
    )


class CardanoHealth(StrictModel):

    service: Literal["FairTender Cardano API"]

    status: Literal["running"]

    network: Literal["preprod"]

    authorization_mode: Literal["DEMO"]

    busy: bool


class AnchorRequest(StrictModel):

    kind: AnchorKind

    digest: Hash256


class AnchorVerificationRequest(AnchorRequest):

    tx_hash: Hash256


class AnchorReceipt(StrictModel):

    status: Literal["CONFIRMED"]

    network: Literal["preprod"]

    cardano_tx_id: Hash256

    kind: AnchorKind

    commitment: Hash256

    confirmations: Annotated[
        int,
        Field(ge=2, le=9007199254740991),
    ]

    block_height: Annotated[
        int,
        Field(ge=1, le=9007199254740991),
    ]

    explorer: str

    @model_validator(mode="after")
    def validate_explorer(self) -> "AnchorReceipt":

        expected = (
            "https://preprod.cardanoscan.io/transaction/"
            + self.cardano_tx_id
        )

        if self.explorer != expected:
            raise ValueError(
                "Unexpected Cardano explorer URL"
            )

        return self


OperationState = Literal[
    "PENDING",
    "COMPLETED",
    "RECONCILIATION_REQUIRED",
]


JournalErrorCode = Annotated[
    str,
    Field(
        min_length=1,
        max_length=100,
        pattern=r"^[A-Z0-9_]+$",
    ),
]


JournalTimestamp = Annotated[
    str,
    Field(
        min_length=24,
        max_length=24,
        pattern=(
            r"^\d{4}-\d{2}-\d{2}T"
            r"\d{2}:\d{2}:\d{2}\.\d{3}Z$"
        ),
    ),
]


class AnchorOperationEvidence(StrictModel):

    network: Literal["preprod"]

    kind: AnchorKind

    commitment: Hash256

    state: OperationState

    cardano_tx_id: Hash256 | None

    reported_tx_id: Hash256 | None

    error_code: JournalErrorCode | None

    updated_at: JournalTimestamp

    in_progress: bool

    @model_validator(mode="after")
    def validate_operation_evidence(
        self,
    ) -> "AnchorOperationEvidence":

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
            self.in_progress
            and self.state != "PENDING"
        ):

            raise ValueError(
                "Only pending operations may be active"
            )

        if (
            self.state == "COMPLETED"
            and self.cardano_tx_id is None
        ):

            raise ValueError(
                "Completed operation requires a recorded transaction"
            )

        return self
