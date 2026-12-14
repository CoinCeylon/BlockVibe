
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Response,
)

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.database import get_db

from app.core.security import (
    AuthenticatedIdentity,
    get_current_identity,
)

from app.core.authorization import (
    OrganizationContext,
    require_roles,
)

from app.schemas.onboarding import (
    OnboardingRequest,
    OnboardingResponse,
    OrganizationContextResponse,
)

from app.models import (
    Profile,
    Organization,
    OrganizationMember,
    AuditLog,
)


router = APIRouter(
    prefix="/api/v1/auth",
    tags=["Authentication"],
)


# ==================================================
# USER ONBOARDING
# ==================================================

@router.post(
    "/onboarding",
    response_model=OnboardingResponse,
    status_code=201,
)
def complete_onboarding(

    request: OnboardingRequest,

    response: Response,

    identity: AuthenticatedIdentity = Depends(
        get_current_identity
    ),

    db: Session = Depends(get_db),

):

    response.headers["Cache-Control"] = "no-store"

    with db.begin():

        # Create the profile if it does not already exist.

        db.execute(
            insert(Profile)
            .values(
                id=identity.user_id,
                full_name=request.full_name,
                phone=request.phone,
            )
            .on_conflict_do_nothing(
                index_elements=["id"]
            )
        )

        # Lock the profile during onboarding to prevent
        # concurrent requests creating duplicate organizations.

        profile = db.execute(
            select(Profile)
            .where(
                Profile.id == identity.user_id
            )
            .with_for_update()
        ).scalar_one()

        if not profile.is_active:

            raise HTTPException(
                status_code=403,
                detail="User profile is inactive.",
            )

        # Reject repeat onboarding, including accounts
        # with previously inactive memberships.

        existing_membership = db.execute(
            select(OrganizationMember.id)
            .where(
                OrganizationMember.profile_id
                == identity.user_id
            )
            .limit(1)
        ).scalar_one_or_none()

        if existing_membership is not None:

            raise HTTPException(
                status_code=409,
                detail="User onboarding already completed.",
            )

        profile.full_name = request.full_name
        profile.phone = request.phone

        # Create a new organization.

        organization = Organization(
            name=request.organization_name,
            organization_type=request.organization_type,
            registration_number=request.registration_number,
        )

        db.add(organization)
        db.flush()

        # Assign role from the allowed organization type.
        # No client-supplied role is accepted.

        assigned_role = request.organization_type

        membership = OrganizationMember(
            organization_id=organization.id,
            profile_id=identity.user_id,
            role=assigned_role,
        )

        db.add(membership)
        db.flush()

        # Record onboarding in the audit trail.

        audit = AuditLog(
            actor_id=identity.user_id,
            actor_organization_id=organization.id,
            actor_role=assigned_role,
            event_type="USER_ONBOARDING_COMPLETED",
            resource_type="organization",
            resource_id=organization.id,
            outcome="success",
            verification_source="backend",
            event_details={
                "organization_type": assigned_role,
            },
        )

        db.add(audit)

        # Capture response before transaction commit.

        result = OnboardingResponse(
            user_id=identity.user_id,
            organization_id=organization.id,
            organization_name=organization.name,
            role=assigned_role,
            onboarding_required=False,
        )

    return result


# ==================================================
# GET VERIFIED ORGANIZATION CONTEXT
# ==================================================

@router.get(
    "/context",
    response_model=OrganizationContextResponse,
)
def get_access_context(

    response: Response,

    context: OrganizationContext = Depends(
        require_roles(
            "buyer",
            "supplier",
            "auditor",
        )
    ),

):

    response.headers["Cache-Control"] = "no-store"

    return OrganizationContextResponse(
        user_id=context.user_id,
        organization_id=context.organization_id,
        organization_name=context.organization_name,
        organization_type=context.organization_type,
        role=context.role,
    )
