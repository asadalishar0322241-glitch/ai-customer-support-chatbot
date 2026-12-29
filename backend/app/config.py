import json
import re
from pathlib import Path
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Config(BaseSettings):
    model_config = SettingsConfigDict(env_file=Path(__file__).parents[1] / ".env", extra="ignore",
                                      env_ignore_empty=True)  # an empty system variable must not hide .env

    database_url: str = "sqlite:///./support.db"
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    admin_api_key: str = ""
    open_admin: bool = False  # public demo only: anyone can use the dashboard without a key
    rate_limit_per_minute: int = 30
    groq_api_key: str = ""

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_origins(cls, value):  # "https://a.com,https://b.com" or a JSON list
        if isinstance(value, str):
            value = json.loads(value) if value.strip().startswith("[") else value.split(",")
        return [origin.strip().rstrip("/") for origin in value if origin.strip()]

    @field_validator("groq_api_key")
    @classmethod
    def clean_key(cls, value):  # pasted keys often carry spaces or quotes
        return re.sub(r"[\s\"']", "", value)


config = Config()
