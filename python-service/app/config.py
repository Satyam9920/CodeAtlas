"""Configuration settings for the CodeAtlas FastAPI analysis service."""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache


def _parse_origins(raw: str | None) -> tuple[str, ...]:
    if not raw or not raw.strip():
        return (
            "http://localhost:8080",
            "http://127.0.0.1:8080",
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        )
    return tuple(item.strip() for item in raw.split(",") if item.strip())


def _parse_int(raw: str | None, default: int) -> int:
    if raw is None:
        return default
    try:
        return int(raw.strip())
    except ValueError:
        return default


def _parse_bool(raw: str | None, default: bool) -> bool:
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    """Environment-backed runtime settings aligned with .env.example."""

    service_name: str = "codeatlas-python-service"
    service_title: str = "CodeAtlas Python Analysis Service"
    service_version: str = "0.1.0"
    schema_version: str = "1.0.0"
    host: str = "127.0.0.1"
    port: int = 8001
    log_level: str = "INFO"
    environment: str = "development"
    max_impact_hops: int = 6
    enable_api_docs: bool = True
    require_internal_token: bool = False
    internal_api_token: str = ""
    allow_workspace_path: bool = False
    allowed_workspace_root: str | None = None
    cors_allow_origins: tuple[str, ...] = (
        "http://localhost:8080",
        "http://127.0.0.1:8080",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Load and cache runtime settings from environment variables."""
    env_name = (
        os.getenv("APP_ENV") or os.getenv("ENVIRONMENT") or "development"
    ).strip().lower() or "development"
    require_token_default = env_name in {"prod", "production"}
    return Settings(
        host=os.getenv("PYTHON_SERVICE_HOST", "127.0.0.1").strip() or "127.0.0.1",
        port=_parse_int(os.getenv("PYTHON_SERVICE_PORT"), 8001),
        log_level=(os.getenv("LOG_LEVEL", "INFO").strip() or "INFO").upper(),
        environment=env_name,
        max_impact_hops=_parse_int(os.getenv("MAX_IMPACT_HOPS"), 6),
        enable_api_docs=_parse_bool(os.getenv("ENABLE_API_DOCS"), True),
        require_internal_token=_parse_bool(os.getenv("REQUIRE_INTERNAL_TOKEN"), require_token_default),
        internal_api_token=os.getenv("INTERNAL_API_TOKEN", "").strip(),
        allow_workspace_path=_parse_bool(os.getenv("ALLOW_WORKSPACE_PATH"), False),
        allowed_workspace_root=(os.getenv("ALLOWED_WORKSPACE_ROOT") or "").strip() or None,
        cors_allow_origins=_parse_origins(os.getenv("CORS_ALLOW_ORIGINS")),
    )
