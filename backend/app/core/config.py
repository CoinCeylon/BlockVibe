
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import (
    BaseSettings,
    SettingsConfigDict,
)


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):

    # Application configuration

    APP_NAME: str = "FairTender AI"
    APP_ENV: str = "development"
    DEBUG: bool = False

    # Backend configuration

    BACKEND_HOST: str = "127.0.0.1"
    BACKEND_PORT: int = 8000
    FRONTEND_URL: str = "http://localhost:5173"

    # Database configuration

    DATABASE_URL: SecretStr

    # Supabase authentication configuration

    SUPABASE_URL: str = ""
    SUPABASE_PUBLISHABLE_KEY: SecretStr | None = None

    # Environment configuration

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        hide_input_in_errors=True,
    )


settings = Settings()
