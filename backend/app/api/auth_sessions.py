
from fastapi import (
    APIRouter,
    Depends,
    Response,
)

from fastapi.security import (
    HTTPAuthorizationCredentials,
)

from app.core.security import (
    bearer_scheme,
    unauthorized,
)

from app.schemas.auth import (
    RegisterRequest,
    RegisterResponse,
    LoginRequest,
    RefreshRequest,
    SessionResponse,
)

from app.integrations.supabase_auth import (
    register_user,
    login_user,
    refresh_session,
    logout_user,
)


router = APIRouter(
    prefix="/api/v1/auth",
    tags=["Authentication"],
)


# ==================================================
# REGISTER
# ==================================================

@router.post(
    "/register",
    response_model=RegisterResponse,
    status_code=202,
)
def register(
    request: RegisterRequest,
    response: Response,
):

    response.headers["Cache-Control"] = "no-store"

    register_user(
        email=request.email.strip().lower(),
        password=request.password.get_secret_value(),
    )

    return RegisterResponse(
        message=(
            "If registration is available for this email, "
            "check your inbox for confirmation instructions."
        )
    )


# ==================================================
# LOGIN
# ==================================================

@router.post(
    "/login",
    response_model=SessionResponse,
)
def login(
    request: LoginRequest,
    response: Response,
):

    response.headers["Cache-Control"] = "no-store"

    return login_user(
        email=request.email.strip().lower(),
        password=request.password.get_secret_value(),
    )


# ==================================================
# REFRESH SESSION
# ==================================================

@router.post(
    "/refresh",
    response_model=SessionResponse,
)
def refresh(
    request: RefreshRequest,
    response: Response,
):

    response.headers["Cache-Control"] = "no-store"

    return refresh_session(
        refresh_token=(
            request.refresh_token.get_secret_value()
        ),
    )


# ==================================================
# LOGOUT
# ==================================================

@router.post(
    "/logout",
    status_code=204,
    response_class=Response,
)
def logout(
    credentials: HTTPAuthorizationCredentials | None = Depends(
        bearer_scheme
    ),
):

    if credentials is None:
        raise unauthorized()

    if credentials.scheme.lower() != "bearer":
        raise unauthorized()

    logout_user(
        access_token=credentials.credentials,
    )

    return Response(
        status_code=204,
        headers={
            "Cache-Control": "no-store"
        },
    )
