
from dataclasses import dataclass
from uuid import UUID

import httpx

from fastapi import Depends, HTTPException, status
from fastapi.security import (
    HTTPAuthorizationCredentials,
    HTTPBearer,
)

from app.core.config import settings


bearer_scheme = HTTPBearer(auto_error=False)


# ==================================================
# VERIFIED USER IDENTITY
# ==================================================

@dataclass(frozen=True)
class AuthenticatedIdentity:

    user_id: UUID
    email: str


# ==================================================
# AUTHENTICATION ERRORS
# ==================================================

def unauthorized():

    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or missing authentication token.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def authentication_unavailable():

    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Authentication service unavailable.",
    )


# ==================================================
# ACCESS TOKEN VERIFICATION
# ==================================================

def get_current_identity(
    credentials: HTTPAuthorizationCredentials | None = Depends(
        bearer_scheme
    ),
) -> AuthenticatedIdentity:

    if credentials is None:
        raise unauthorized()

    if credentials.scheme.lower() != "bearer":
        raise unauthorized()

    if (
        not settings.SUPABASE_URL
        or settings.SUPABASE_PUBLISHABLE_KEY is None
    ):

        raise HTTPException(
            status_code=503,
            detail="Authentication service not configured.",
        )

    url = (
        settings.SUPABASE_URL.rstrip("/")
        + "/auth/v1/user"
    )

    headers = {
        "apikey": (
            settings.SUPABASE_PUBLISHABLE_KEY
            .get_secret_value()
        ),
        "Authorization": (
            f"Bearer {credentials.credentials}"
        ),
    }

    try:

        response = httpx.get(
            url,
            headers=headers,
            timeout=10.0,
            follow_redirects=False,
        )

    except httpx.RequestError:

        raise authentication_unavailable() from None

    if response.status_code in (400, 401, 403):
        raise unauthorized()

    if response.status_code != 200:
        raise authentication_unavailable()

    try:

        user = response.json()

        if not isinstance(user, dict):
            raise ValueError("Invalid user response")

        user_id = UUID(user["id"])

        email = user.get("email")

        if not isinstance(email, str) or not email:
            raise unauthorized()

        if user.get("is_anonymous", False):
            raise unauthorized()

        if not user.get("email_confirmed_at"):

            raise HTTPException(
                status_code=403,
                detail="Email confirmation required.",
            )

        return AuthenticatedIdentity(
            user_id=user_id,
            email=email,
        )

    except (KeyError, ValueError, TypeError, AttributeError):

        raise authentication_unavailable() from None
