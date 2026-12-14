
from datetime import datetime, timezone
from typing import Literal
from uuid import UUID


from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictInt,
    StrictStr,
    field_validator,
    model_validator,
)


MAX_SAFE_INTEGER = 9007199254740991


class TenderRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )


# ==================================================
# TENDER ITEM REQUEST
# ==================================================

class TenderItemRequest(TenderRequest):

    product_name: str = Field(
        min_length=2,
        max_length=200,
    )

    description: str | None = Field(
        default=None,
        max_length=2000,
    )

    quantity: int = Field(
        strict=True,
        ge=1,
        le=1000000,
    )

    unit: str = Field(
        default="unit",
        min_length=1,
        max_length=30,
    )

    required_specifications: dict[
        str, StrictStr | StrictInt | StrictBool
    ] = Field(
        default_factory=dict,
        max_length=50,
    )

    min_warranty_months: int = Field(
        default=0,
        strict=True,
        ge=0,
        le=120,
    )


# ==================================================
# ELIGIBILITY CRITERION REQUEST
# ==================================================

class TenderCriterionRequest(TenderRequest):

    criterion_type: Literal[
        "supplier_credential",
        "supplier_registration",
    ]

    name: str = Field(
        min_length=2,
        max_length=200,
    )

    description: str | None = Field(
        default=None,
        max_length=2000,
    )

    parameters: dict[
        str, StrictStr | StrictInt | StrictBool
    ] = Field(
        default_factory=dict,
        max_length=30,
    )


# ==================================================
# CREATE DRAFT TENDER
# ==================================================

class TenderCreateRequest(TenderRequest):

    title: str = Field(
        min_length=3,
        max_length=250,
    )

    description: str = Field(
        min_length=3,
        max_length=10000,
    )

    category: str = Field(
        min_length=2,
        max_length=100,
    )

    budget_minor: int = Field(
        strict=True,
        gt=0,
        le=MAX_SAFE_INTEGER,
    )

    currency: Literal["LKR"] = "LKR"

    submission_deadline: AwareDatetime

    max_delivery_days: int | None = Field(
        default=None,
        strict=True,
        ge=1,
        le=3650,
    )

    evaluation_method: Literal[
        "lowest_price_eligible"
    ] = "lowest_price_eligible"

    items: list[TenderItemRequest] = Field(
        min_length=1,
        max_length=100,
    )

    criteria: list[TenderCriterionRequest] = Field(
        default_factory=list,
        max_length=50,
    )

    @field_validator("submission_deadline")
    @classmethod
    def validate_deadline(cls, value):

        value = value.astimezone(timezone.utc)

        if value <= datetime.now(timezone.utc):

            raise ValueError(
                "Submission deadline must be in the future."
            )

        return value


# ==================================================
# TENDER RESPONSE SCHEMAS
# ==================================================

class TenderItemResponse(TenderItemRequest):

    id: UUID
    position: int


class TenderCriterionResponse(TenderCriterionRequest):

    id: UUID
    position: int


class TenderSummaryResponse(BaseModel):

    id: UUID

    reference: str

    buyer_organization_id: UUID

    title: str

    category: str

    budget_minor: int

    currency: str

    submission_deadline: datetime

    status: str

    created_at: datetime

    published_at: datetime | None


class TenderDetailResponse(TenderSummaryResponse):

    description: str

    max_delivery_days: int | None

    evaluation_method: str

    rule_version: int

    rule_commitment: str | None

    frozen_bid_set: str | None

    items: list[TenderItemResponse]

    criteria: list[TenderCriterionResponse]
    

# ==================================================
# UPDATE DRAFT TENDER
# ==================================================

class TenderUpdateRequest(TenderRequest):

    expected_rule_version: int = Field(
        strict=True,
        ge=1,
        le=2147483647,
    )

    title: str | None = Field(
        default=None,
        min_length=3,
        max_length=250,
    )

    description: str | None = Field(
        default=None,
        min_length=3,
        max_length=10000,
    )

    category: str | None = Field(
        default=None,
        min_length=2,
        max_length=100,
    )

    budget_minor: int | None = Field(
        default=None,
        strict=True,
        gt=0,
        le=MAX_SAFE_INTEGER,
    )

    submission_deadline: AwareDatetime | None = None

    max_delivery_days: int | None = Field(
        default=None,
        strict=True,
        ge=1,
        le=3650,
    )

    items: list[TenderItemRequest] | None = Field(
        default=None,
        min_length=1,
        max_length=100,
    )

    criteria: list[TenderCriterionRequest] | None = Field(
        default=None,
        max_length=50,
    )

    @field_validator("submission_deadline")
    @classmethod
    def validate_updated_deadline(cls, value):

        if value is None:
            return value

        value = value.astimezone(timezone.utc)

        if value <= datetime.now(timezone.utc):

            raise ValueError(
                "Submission deadline must be in the future."
            )

        return value

    @model_validator(mode="after")
    def validate_update(self):

        supplied = (
            self.model_fields_set
            - {"expected_rule_version"}
        )

        if not supplied:

            raise ValueError(
                "At least one update field is required."
            )

        for field in supplied:

            if (
                field != "max_delivery_days"
                and getattr(self, field) is None
            ):

                raise ValueError(
                    f"{field} cannot be null."
                )

        return self


# ==================================================
# CANCEL DRAFT TENDER
# ==================================================

class TenderCancelRequest(TenderRequest):

    expected_rule_version: int = Field(
        strict=True,
        ge=1,
        le=2147483647,
    )

    reason: str = Field(
        min_length=3,
        max_length=500,
    )

