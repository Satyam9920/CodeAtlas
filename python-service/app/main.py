"""FastAPI application entry point for CodeAtlas Python Analysis Engine."""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .api.routes import router
from .config import Settings, get_settings


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _configure_logging(log_level: str) -> logging.Logger:
    level = getattr(logging, log_level.upper(), logging.INFO)
    logging.basicConfig(
        level=level,
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )
    logger = logging.getLogger("codeatlas.python_service")
    logger.setLevel(level)
    return logger


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the CodeAtlas FastAPI application instance."""
    active_settings = settings or get_settings()
    is_prod_env = active_settings.environment.strip().lower() in {"prod", "production"}
    if (is_prod_env or active_settings.require_internal_token) and not active_settings.internal_api_token:
        raise RuntimeError(
            "INTERNAL_API_TOKEN must be configured when running in production or when REQUIRE_INTERNAL_TOKEN is enabled."
        )
    logger = _configure_logging(active_settings.log_level)

    application = FastAPI(
        title=active_settings.service_title,
        version=active_settings.service_version,
        description=(
            "Internal FastAPI service for static Python AST extraction, cross-language "
            "graph normalization, NetworkX SCC cycle detection, coupling metrics, "
            "reverse-BFS change-impact analysis, and graph filtering."
        ),
        docs_url="/docs" if active_settings.enable_api_docs else None,
        redoc_url="/redoc" if active_settings.enable_api_docs else None,
        openapi_url="/openapi.json" if active_settings.enable_api_docs else None,
    )
    application.state.settings_override = settings

    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(active_settings.cors_allow_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    application.include_router(router)

    @application.exception_handler(HTTPException)
    async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
        error_code = {
            400: "BAD_REQUEST",
            401: "UNAUTHORIZED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            409: "CONFLICT",
            422: "UNPROCESSABLE_ENTITY",
        }.get(exc.status_code, "REQUEST_ERROR")
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": error_code,
                "detail": exc.detail,
                "status": exc.status_code,
                "timestamp": _utc_now(),
            },
        )

    @application.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        errors = [
            {
                "loc": list(err.get("loc", ())),
                "msg": err.get("msg", "Invalid value"),
                "type": err.get("type", "value_error"),
            }
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            content={
                "error": "VALIDATION_ERROR",
                "detail": errors,
                "status": 422,
                "timestamp": _utc_now(),
            },
        )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error inside Python analysis service")
        return JSONResponse(
            status_code=500,
            content={
                "error": "INTERNAL_ERROR",
                "detail": "Internal analysis service error.",
                "status": 500,
                "timestamp": _utc_now(),
            },
        )

    return application


app = create_app()
