
from dataclasses import dataclass
from uuid import UUID

from fastapi import Depends, Header, HTTPException

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db

from app.core.security import (
    AuthenticatedIdentity,
    get_current_identity,
)

from app.models import (
    Profile,
    Organization,
    OrganizationMember,
)


# ==================================================
# VERIFIED ORGANIZATION ACCESS CONTEXT
# ==================================================

@dataclass(frozen=True)
class OrganizationContext:

    user_id: UUID
    organization_id: UUID
    organization_name: str
    organization_type: str
    role: str


# ==================================================
# ORGANIZATION MEMBERSHIP VERIFICATION
# ==================================================

def get_organization_context(

    organization_id: UUID = Header(
        ...,
        alias="X-Organization-ID",
    ),

    identity: AuthenticatedIdentity = Depends(
        get_current_identity
    ),

    db: Session = Depends(get_db),

) -> OrganizationContext:

    profile = db.get(
        Profile,
        identity.user_id,
    )

    if profile is None or not profile.is_active:

        raise HTTPException(
            status_code=403,
            detail="Active user profile required.",
        )

    row = db.execute(

        select(
            OrganizationMember,
            Organization,
        )

        .join(
            Organization,
            Organization.id
            == OrganizationMember.organization_id,
        )

        .where(
            OrganizationMember.profile_id
            == identity.user_id,

            OrganizationMember.organization_id
            == organization_id,

            OrganizationMember.is_active.is_(True),

            Organization.is_active.is_(True),
        )

    ).one_or_none()

    if row is None:

        raise HTTPException(
            status_code=403,
            detail="Organization access denied.",
        )

    membership, organization = row

    if membership.role not in (
        "buyer",
        "supplier",
        "auditor",
    ):

        raise HTTPException(
            status_code=403,
            detail="Invalid organization role.",
        )

    if (
        membership.role in ("buyer", "supplier")
        and membership.role
        != organization.organization_type
    ):

        raise HTTPException(
            status_code=403,
            detail="Invalid organization membership.",
        )

    return OrganizationContext(
        user_id=identity.user_id,
        organization_id=organization.id,
        organization_name=organization.name,
        organization_type=organization.organization_type,
        role=membership.role,
    )


# ==================================================
# REUSABLE ROLE REQUIREMENT
# ==================================================

def require_roles(*allowed_roles: str):

    def dependency(

        context: OrganizationContext = Depends(
            get_organization_context
        ),

    ) -> OrganizationContext:

        if context.role not in allowed_roles:

            raise HTTPException(
                status_code=403,
                detail="Insufficient permissions.",
            )

        return context

    return dependency


# ==================================================
# COMMON ROLE DEPENDENCIES
# ==================================================

require_buyer = require_roles("buyer")

require_supplier = require_roles("supplier")

require_auditor = require_roles("auditor")

require_buyer_or_auditor = require_roles(
    "buyer",
    "auditor",
)
