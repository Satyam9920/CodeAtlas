"""FastAPI endpoints exposing Python AST parsing, graph normalization, NetworkX metrics, cycles, impact, filtering, and reports."""

from __future__ import annotations

import hmac
import platform
from datetime import datetime, timezone

import fastapi
import networkx as nx
from fastapi import APIRouter, Depends, Header, HTTPException, Request

from app.config import Settings, get_settings
from app.services import (
    analyze_repository_payload,
    run_cycles,
    run_filter,
    run_impact,
    run_metrics,
    run_report,
)

from .schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    CyclesRequest,
    CyclesResponse,
    ErrorResponse,
    FilterRequest,
    GraphDocumentModel,
    HealthResponse,
    ImpactRequest,
    ImpactResponse,
    MetricsRequest,
    MetricsResponse,
    ReportRequest,
    ReportResponse,
)

def _active_settings(request: Request) -> Settings:
    override = getattr(request.app.state, "settings_override", None)
    return override if override is not None else get_settings()


def require_internal_token(
    request: Request,
    x_internal_token: str | None = Header(default=None, alias="X-Internal-Token"),
) -> None:
    """Enforce X-Internal-Token via constant-time check when INTERNAL_API_TOKEN is configured."""
    expected = _active_settings(request).internal_api_token
    if not expected:
        return
    if not x_internal_token or not hmac.compare_digest(
        x_internal_token.encode("utf-8"),
        expected.encode("utf-8"),
    ):
        raise HTTPException(
            status_code=401,
            detail="Missing or invalid internal authentication token.",
        )


router = APIRouter()
internal_router = APIRouter(dependencies=[Depends(require_internal_token)])

_ERROR_RESPONSES = {
    400: {"model": ErrorResponse},
    401: {"model": ErrorResponse},
    403: {"model": ErrorResponse},
    404: {"model": ErrorResponse},
    409: {"model": ErrorResponse},
    422: {"model": ErrorResponse},
    500: {"model": ErrorResponse},
}


@router.get("/", tags=["Health"])
def root() -> dict[str, str]:
    """Return a basic service status message for the root endpoint."""
    return {
        "message": "CodeAtlas API is running successfully",
    }


@router.get("/health", response_model=HealthResponse, tags=["Health"])
def health(request: Request) -> dict[str, str]:
    settings = _active_settings(request)
    return {
        "status": "UP",
        "service": settings.service_name,
        "version": settings.service_version,
        "python_version": platform.python_version(),
        "fastapi_version": fastapi.__version__,
        "networkx_version": nx.__version__,
        "schema_version": settings.schema_version,
        "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    }


@internal_router.post(
    "/internal/analyze",
    response_model=AnalyzeResponse,
    responses=_ERROR_RESPONSES,
    tags=["Analysis"],
)
def analyze_repository(request: AnalyzeRequest, raw_request: Request) -> dict:
    return analyze_repository_payload(request, settings=_active_settings(raw_request))


@internal_router.post(
    "/internal/metrics",
    response_model=MetricsResponse,
    responses=_ERROR_RESPONSES,
    tags=["Metrics"],
)
def calculate_metrics(request: MetricsRequest) -> dict:
    return run_metrics(request)


@internal_router.post(
    "/internal/cycles",
    response_model=CyclesResponse,
    responses=_ERROR_RESPONSES,
    tags=["Cycles"],
)
def detect_graph_cycles(request: CyclesRequest) -> dict:
    return run_cycles(request)


@internal_router.post(
    "/internal/impact",
    response_model=ImpactResponse,
    response_model_by_alias=True,
    responses=_ERROR_RESPONSES,
    tags=["Impact"],
)
def calculate_impact(request: ImpactRequest, raw_request: Request) -> dict:
    return run_impact(request, settings=_active_settings(raw_request))


@internal_router.post(
    "/internal/filter",
    response_model=GraphDocumentModel,
    responses=_ERROR_RESPONSES,
    tags=["Filtering"],
)
def apply_filter(request: FilterRequest) -> dict:
    return run_filter(request)


@internal_router.post(
    "/internal/report",
    response_model=ReportResponse,
    response_model_by_alias=True,
    responses=_ERROR_RESPONSES,
    tags=["Reports"],
)
def generate_report(request: ReportRequest, raw_request: Request) -> dict:
    return run_report(request, settings=_active_settings(raw_request))


router.include_router(internal_router)
