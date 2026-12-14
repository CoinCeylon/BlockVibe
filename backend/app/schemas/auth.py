
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
)


class AuthRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        hide_input_in_errors=True,
    )


# ==================================================
# REGISTRATION REQUEST
# ==================================================

class RegisterRequest(AuthRequest):

    email: str = Field(
        min_length=3,
        max_length=254,
    )

    password: SecretStr = Field(
        min_length=12,
        max_length=128,
    )


# ==================================================
# LOGIN REQUEST
# ==================================================

class LoginRequest(AuthRequest):

    email: str = Field(
        min_length=3,
        max_length=254,
    )

    password: SecretStr = Field(
        min_length=1,
        max_length=128,
    )


# ==================================================
# SESSION REFRESH REQUEST
# ==================================================

class RefreshRequest(AuthRequest):

    refresh_token: SecretStr = Field(
        min_length=1,
        max_length=4096,
    )


# ==================================================
# API RESPONSES
# ==================================================

class RegisterResponse(BaseModel):

    message: str


class SessionResponse(BaseModel):

    access_token: str

    refresh_token: str

    token_type: str

    expires_in: int
