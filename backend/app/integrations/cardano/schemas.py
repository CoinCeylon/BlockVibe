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
