
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class OnboardingRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    full_name: str = Field(
        min_length=2,
        max_length=150,
    )

    organization_name: str = Field(
        min_length=2,
        max_length=200,
    )

    organization_type: Literal["buyer", "supplier"]

    phone: str | None = Field(
        default=None,
        max_length=30,
    )

    registration_number: str | None = Field(
        default=None,
        max_length=100,
    )


class OnboardingResponse(BaseModel):

    user_id: UUID

    organization_id: UUID

    organization_name: str

    role: Literal["buyer", "supplier"]

    onboarding_required: bool


class OrganizationContextResponse(BaseModel):

    user_id: UUID

    organization_id: UUID

    organization_name: str

    organization_type: Literal["buyer", "supplier"]

    role: Literal["buyer", "supplier", "auditor"]
