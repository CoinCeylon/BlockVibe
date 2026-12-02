
from typing import Any

import httpx

from fastapi import HTTPException

from app.core.config import settings

from app.schemas.auth import SessionResponse


# ==================================================
# SUPABASE CONFIGURATION
# ==================================================

def auth_configuration():

    if (
        not settings.SUPABASE_URL
        or settings.SUPABASE_PUBLISHABLE_KEY is None
    ):

        raise HTTPException(
            status_code=503,
            detail="Authentication service not configured.",
        )

    base_url = (
        settings.SUPABASE_URL.rstrip("/")
        + "/auth/v1"
    )

    headers = {
        "apikey": (
            settings.SUPABASE_PUBLISHABLE_KEY
            .get_secret_value()
        )
    }

    return base_url, headers


# ==================================================
# COMMON AUTH REQUEST
# ==================================================

def auth_request(
    endpoint: str,
    payload: dict[str, Any] | None = None,
    params: dict[str, str] | None = None,
    access_token: str | None = None,
):

    base_url, headers = auth_configuration()

    if access_token:

        headers["Authorization"] = (
            f"Bearer {access_token}"
        )

    try:

        response = httpx.post(
            f"{base_url}/{endpoint}",
            headers=headers,
            json=payload,
            params=params,
            timeout=15.0,
            follow_redirects=False,
        )

    except httpx.RequestError:

        raise HTTPException(
            status_code=503,
            detail="Authentication service unavailable.",
        ) from None

    if response.status_code == 429:

        raise HTTPException(
            status_code=429,
            detail="Too many authentication requests. Try again later.",
        )

    if response.status_code >= 500:

        raise HTTPException(
            status_code=503,
            detail="Authentication service unavailable.",
        )

    return response


# ==================================================
# REGISTER USER
# ==================================================

def register_user(
    email: str,
    password: str,
):

    response = auth_request(
        endpoint="signup",
        payload={
            "email": email,
            "password": password,
        },
    )

    if response.status_code in (200, 201):

        return

    try:

        body = response.json()

        error_code = (
            body.get("error_code")
            if isinstance(body, dict)
            else None
        )

    except ValueError:

        error_code = None

    # Avoid explicitly revealing existing accounts.

    if error_code in (
        "user_already_exists",
        "email_exists",
    ):

        return

    if response.status_code in (400, 422):

        raise HTTPException(
            status_code=400,
            detail="Registration could not be completed. Check your details.",
        )

    raise HTTPException(
        status_code=503,
        detail="Registration service unavailable.",
    )


# ==================================================
# SESSION RESPONSE PROCESSING
# ==================================================

def parse_session(response: httpx.Response):

    if response.status_code in (400, 401, 403, 422):

        raise HTTPException(
            status_code=401,
            detail="Invalid credentials or session.",
            headers={
                "WWW-Authenticate": "Bearer"
            },
        )

    if response.status_code != 200:

        raise HTTPException(
            status_code=503,
            detail="Authentication service unavailable.",
        )

    try:

        data = response.json()

        session = SessionResponse(
            access_token=data["access_token"],
            refresh_token=data["refresh_token"],
            token_type=data["token_type"],
            expires_in=data["expires_in"],
        )

        if (
            not session.access_token
            or not session.refresh_token
            or session.token_type.lower() != "bearer"
            or session.expires_in <= 0
        ):

            raise ValueError("Invalid session")

        return session

    except (KeyError, ValueError, TypeError):

        raise HTTPException(
            status_code=503,
            detail="Invalid authentication service response.",
        ) from None


# ==================================================
# PASSWORD LOGIN
# ==================================================

def login_user(
    email: str,
    password: str,
):

    response = auth_request(
        endpoint="token",
        params={
            "grant_type": "password"
        },
        payload={
            "email": email,
            "password": password,
        },
    )

    return parse_session(response)


# ==================================================
# REFRESH SESSION
# ==================================================

def refresh_session(
    refresh_token: str,
):

    response = auth_request(
        endpoint="token",
        params={
            "grant_type": "refresh_token"
        },
        payload={
            "refresh_token": refresh_token
        },
    )

    return parse_session(response)


# ==================================================
# LOGOUT CURRENT SESSION
# ==================================================

def logout_user(
    access_token: str,
):

    response = auth_request(
        endpoint="logout",
        params={
            "scope": "local"
        },
        access_token=access_token,
    )

    if response.status_code in (200, 204):

        return

    if response.status_code in (400, 401, 403):

        raise HTTPException(
            status_code=401,
            detail="Invalid or expired session.",
            headers={
                "WWW-Authenticate": "Bearer"
            },
        )

    raise HTTPException(
        status_code=503,
        detail="Logout service unavailable.",
    )
