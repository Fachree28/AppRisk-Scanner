from __future__ import annotations

from typing import List

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables.

    Production deployments should provide DATABASE_URL, SECRET_KEY, and
    BACKEND_CORS_ORIGINS through the hosting platform rather than committing
    secrets to the repository.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    PROJECT_NAME: str = "AppRisk Scanner"
    PROJECT_VERSION: str = "1.2.0"
    API_V1_STR: str = "/api/v1"
    APP_ENV: str = "development"

    # Database. SQLite remains available for tests / quick local development,
    # while hosted production must provide a PostgreSQL connection string.
    DATABASE_URL: str = "sqlite:///./apprisk.db"
    AUTO_CREATE_TABLES: bool = True

    # Security
    SECRET_KEY: str = "dev-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    # HTTP / CORS
    BACKEND_CORS_ORIGINS: List[str] = Field(
        default_factory=lambda: ["http://localhost:3000"]
    )
    TRUSTED_HOSTS: List[str] = Field(default_factory=lambda: ["*"])

    # File upload
    UPLOAD_DIR: str = "./uploads"
    # Development limit. Large uploads are streamed to disk instead of loaded fully into RAM.
    MAX_FILE_SIZE: int = 5 * 1024 * 1024 * 1024  # 5 GB
    ANALYSIS_TIMEOUT_SECONDS: int = 120
    STRING_SCAN_LIMIT_BYTES: int = 2 * 1024 * 1024  # 2 MB awal untuk suspicious string
    MAX_ARCHIVE_ENTRIES: int = 1000
    ALLOWED_EXTENSIONS: List[str] = Field(
        default_factory=lambda: [
            "exe",
            "msi",
            "dll",
            "scr",
            "zip",
            "rar",
            "apk",
            "jar",
            "bat",
            "cmd",
            "ps1",
            "vbs",
            "js",
            "sh",
        ]
    )

    @field_validator("DATABASE_URL")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        """Normalize common hosted Postgres URLs for SQLAlchemy + psycopg 3."""
        value = value.strip()
        if value.startswith("postgres://"):
            return value.replace("postgres://", "postgresql+psycopg://", 1)
        if value.startswith("postgresql://"):
            return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value

    @field_validator("BACKEND_CORS_ORIGINS", "TRUSTED_HOSTS")
    @classmethod
    def strip_list_values(cls, values: List[str]) -> List[str]:
        return [item.strip().rstrip("/") for item in values if item.strip()]

    @model_validator(mode="after")
    def validate_production_settings(self) -> "Settings":
        if self.APP_ENV.lower() == "production":
            if self.DATABASE_URL.startswith("sqlite"):
                raise ValueError("Production must use PostgreSQL, not SQLite")
            if self.SECRET_KEY == "dev-secret-key-change-in-production" or len(self.SECRET_KEY) < 32:
                raise ValueError("Production SECRET_KEY must be changed and at least 32 characters")
        return self


settings = Settings()
