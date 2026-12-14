from functools import lru_cache
from base64 import urlsafe_b64decode
from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", extra="ignore", hide_input_in_errors=True
    )
    environment: str = "development"
    database_url: str = "sqlite:///./authshield.db"
    auth_database_url: SecretStr = SecretStr("")
    school_database_url: SecretStr = SecretStr("")
    audit_database_url: SecretStr = SecretStr("")
    jwt_secret: SecretStr
    encryption_key: SecretStr
    audit_key: SecretStr
    password_pepper: SecretStr
    access_minutes: int = 15
    refresh_days: int = 7
    cors_origins: str = (
        "http://localhost:8080,http://127.0.0.1:8080,http://localhost:5173"
    )
    ai_provider: str = "disabled"
    ai_base_url: str = "http://localhost:11434/v1"
    ai_api_key: SecretStr = SecretStr("")
    ai_model: str = "qwen2.5:7b"
    ai_embedding_model: str = ""
    ai_allow_cloud: bool = False
    s3_endpoint: str = ""
    s3_access_key: SecretStr = SecretStr("")
    s3_secret_key: SecretStr = SecretStr("")
    s3_bucket: str = "authshield"
    storage_path: str = "./storage"
    payment_webhook_key: SecretStr = SecretStr("")

    def store_urls(self):
        return {
            "auth_db": self.auth_database_url.get_secret_value(),
            "school_db": self.school_database_url.get_secret_value(),
            "worm_audit_db": self.audit_database_url.get_secret_value(),
        }

    @model_validator(mode="after")
    def validate_secrets(self):
        for name in ("jwt_secret", "audit_key", "password_pepper"):
            if len(getattr(self, name).get_secret_value()) < 32:
                raise ValueError(f"{name} must contain at least 32 characters")
        if len(urlsafe_b64decode(self.encryption_key.get_secret_value())) != 32:
            raise ValueError("ENCRYPTION_KEY must be a 32-byte URL-safe base64 key")
        urls = self.store_urls()
        if any(urls.values()):
            if not all(urls.values()):
                raise ValueError("Configure all three AuthShield PostgreSQL URLs")
            for name, dsn in urls.items():
                try:
                    url = make_url(dsn)
                    valid = (
                        url.drivername == "postgresql+psycopg" and url.database == name
                    )
                except (ArgumentError, ValueError):
                    valid = False
                if not valid:
                    raise ValueError(f"Expected a postgresql+psycopg URL for {name}")
        else:
            try:
                database_url = make_url(self.database_url)
                valid_database = database_url.drivername in (
                    "sqlite",
                    "mysql+pymysql",
                    "postgresql+psycopg",
                )
            except (ArgumentError, ValueError):
                valid_database = False
            if not valid_database:
                raise ValueError(
                    "DATABASE_URL must use sqlite, mysql+pymysql, or postgresql+psycopg"
                )
            if self.environment == "production" and database_url.drivername == "sqlite":
                raise ValueError("Production requires PostgreSQL or MySQL")
        if self.ai_provider not in ("disabled", "local", "openai-compatible"):
            raise ValueError("Unsupported AI_PROVIDER")
        if self.ai_provider == "openai-compatible" and not self.ai_allow_cloud:
            raise ValueError("Cloud AI requires explicit AI_ALLOW_CLOUD=true")
        return self


@lru_cache
def settings():
    return Settings()
