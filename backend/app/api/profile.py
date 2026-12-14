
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

from app.models import Profile, AuditLog

from app.schemas.profile import (
    ProfileUpdateRequest,
    ProfileResponse,
)


router = APIRouter(
    prefix="/api/v1/auth",
    tags=["Authentication"],
)


@router.patch(
    "/profile",
    response_model=ProfileResponse,
)
def update_profile(

    request: ProfileUpdateRequest,

    response: Response,

    identity: AuthenticatedIdentity = Depends(
        get_current_identity
    ),

    db: Session = Depends(get_db),

):

    response.headers["Cache-Control"] = "no-store"

    supplied_fields = request.model_fields_set

    if not supplied_fields:

        raise HTTPException(
            status_code=422,
            detail="At least one profile field is required.",
        )

    if (
        "full_name" in supplied_fields
        and request.full_name is None
    ):

        raise HTTPException(
            status_code=422,
            detail="Full name cannot be null.",
        )

    with db.begin():

        profile = db.execute(
            select(Profile)
            .where(
                Profile.id == identity.user_id
            )
            .with_for_update()
        ).scalar_one_or_none()

        if profile is None or not profile.is_active:

            raise HTTPException(
                status_code=403,
                detail="Active user profile required.",
            )

        changed_fields = []

        if (
            "full_name" in supplied_fields
            and profile.full_name != request.full_name
        ):

            profile.full_name = request.full_name

            changed_fields.append("full_name")

        if "phone" in supplied_fields:

            new_phone = request.phone or None

            if profile.phone != new_phone:

                profile.phone = new_phone

                changed_fields.append("phone")

        if changed_fields:

            audit = AuditLog(
                actor_id=identity.user_id,
                event_type="USER_PROFILE_UPDATED",
                resource_type="profile",
                resource_id=identity.user_id,
                outcome="success",
                verification_source="backend",
                event_details={
                    "changed_fields": changed_fields,
                },
            )

            db.add(audit)

        db.flush()

        result = ProfileResponse(
            user_id=profile.id,
            full_name=profile.full_name,
            phone=profile.phone,
            avatar_url=profile.avatar_url,
        )

    return result
