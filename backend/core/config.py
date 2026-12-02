"""Load runtime configuration from environment variables and an optional .env file."""

from functools import lru_cache
from uuid import UUID

from pydantic import PostgresDsn
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Multi-Agent AI System for IT Support"
    environment: str = "development"
    debug: bool = False
    database_url: PostgresDsn = "postgresql+psycopg://resolve@127.0.0.1:55433/resolve"
    demo_mode: bool = True
    demo_user_id: UUID = UUID("00000000-0000-0000-0000-000000000001")
    cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    embedding_cache_directory: str = "./data/models"


@lru_cache
def get_settings() -> Settings:
    return Settings()
