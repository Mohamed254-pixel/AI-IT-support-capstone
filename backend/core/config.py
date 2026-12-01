"""Load runtime configuration from environment variables and an optional .env file."""

from functools import lru_cache

from pydantic import PostgresDsn
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Multi-Agent AI System for IT Support"
    environment: str = "development"
    debug: bool = False
    database_url: PostgresDsn = "postgresql+psycopg://localhost:5432/it_support"


@lru_cache
def get_settings() -> Settings:
    return Settings()
