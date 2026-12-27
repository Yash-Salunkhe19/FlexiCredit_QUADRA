"""Application configuration, read from environment variables (or a local .env file)."""

import re
from functools import lru_cache
from typing import Literal, Self

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_PASSCODE_LENGTH = 16


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
        hide_input_in_errors=True,  # a rejected setting may be a password, and start-up errors end up in the host's logs
    )

    app_name: str = "FlexiCredit API"
    app_env: Literal["development", "test", "production"] = "development"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    database_url: str
    db_connect_timeout_seconds: int = Field(default=3, ge=1, le=60)
    cors_origins: str = "http://localhost:3000,http://localhost:5173"
    demo_access_token: SecretStr | None = None  # shared demo passcode; required in production

    @field_validator("demo_access_token", mode="before")
    @classmethod
    def _passcode(cls, value: object) -> object:
        text = value.get_secret_value() if isinstance(value, SecretStr) else value
        if text is None or text == "":
            return None
        if not isinstance(text, str) or len(text) < MIN_PASSCODE_LENGTH or not re.fullmatch(r"[!-~]+", text):
            raise ValueError(f"DEMO_ACCESS_TOKEN needs at least {MIN_PASSCODE_LENGTH} plain characters without spaces")
        return value

    @model_validator(mode="after")
    def _production_is_protected(self) -> Self:
        if self.app_env == "production":
            if self.demo_access_token is None:
                raise ValueError("DEMO_ACCESS_TOKEN is required when APP_ENV is production")
            # 127.0.0.1 allows a rehearsal on this computer. The development default, localhost, is refused.
            exact = r"https://[^/*\s]+|http://127\.0\.0\.1:\d+"
            if not self.cors_origin_list or not all(re.fullmatch(exact, o) for o in self.cors_origin_list):
                raise ValueError("CORS_ORIGINS must list exact https addresses in production, without * or a final /")
        return self

    @field_validator("database_url")
    @classmethod
    def _must_be_postgres(cls, value: str) -> str:
        if not value.startswith("postgresql+psycopg://"):
            raise ValueError("DATABASE_URL must start with postgresql+psycopg://")
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
