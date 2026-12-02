
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Response,
)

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


router = APIRouter(
    prefix="/api/v1/auth",
    tags=["Authentication"],
)


# ==================================================
# GET CURRENT AUTHENTICATED USER
# ==================================================

@router.get("/me")
def get_current_user(
    response: Response,

    identity: AuthenticatedIdentity = Depends(
        get_current_identity
    ),

    db: Session = Depends(get_db),
):

    response.headers["Cache-Control"] = "no-store"

    # Retrieve application profile

    profile = db.get(
        Profile,
        identity.user_id,
    )

    # User exists in Supabase Auth but has not onboarded

    if profile is None:

        return {
            "user_id": str(identity.user_id),
            "email": identity.email,
            "profile": None,
            "memberships": [],
            "onboarding_required": True,
        }

    # Reject inactive application users

    if not profile.is_active:

        raise HTTPException(
            status_code=403,
            detail="User profile is inactive.",
        )

    # Retrieve active organization memberships

    rows = db.execute(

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

            OrganizationMember.is_active.is_(True),

            Organization.is_active.is_(True),
        )

    ).all()

    memberships = [

        {
            "organization_id": str(organization.id),

            "organization_name": organization.name,

            "organization_type": (
                organization.organization_type
            ),

            "role": membership.role,
        }

        for membership, organization in rows
    ]

    # Return authenticated application user

    return {
        "user_id": str(identity.user_id),

        "email": identity.email,

        "profile": {
            "full_name": profile.full_name,
            "phone": profile.phone,
            "avatar_url": profile.avatar_url,
        },

        "memberships": memberships,

        "onboarding_required": not bool(memberships),
    }
