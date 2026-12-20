"""Pydantic v2 request and response contracts for the FastAPI analysis service."""

from __future__ import annotations

import re
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_serializer

_DRIVE_OR_ABS = re.compile(r"^(?:[a-zA-Z]:|/|\\)")

LanguageLiteral = Literal["java", "python", "system"]
NodeKindLiteral = Literal[
    "project",
    "package",
    "module",
    "file",
    "class",
    "interface",
    "function",
    "method",
]
EdgeKindLiteral = Literal[
    "imports",
    "contains",
    "inherits",
    "implements",
    "calls",
    "depends_on",
]
ConfidenceLiteral = Literal["static", "inferred_local", "unresolved_external"]


class PythonSourceFile(BaseModel):
    """Single Python source file submitted as UTF-8 text (never executed)."""

    file_path: str = Field(..., min_length=1)
    content: str

    @field_validator("file_path")
    @classmethod
    def validate_relative_posix_path(cls, value: str) -> str:
        norm = value.replace("\\", "/").strip()
        if not norm or _DRIVE_OR_ABS.match(norm) or "\x00" in norm:
            raise ValueError("file_path must be a safe relative path.")
        if ".." in norm.split("/"):
            raise ValueError("file_path must not contain '..' traversal segments.")
        if not norm.endswith(".py"):
            raise ValueError("file_path must end with '.py'.")
        return norm


class AnalyzeRequest(BaseModel):
    """Internal analysis request accepting Python files or a workspace path plus optional Java graph."""

    schema_version: str = Field(default="1.0.0", pattern=r"^1\.\d+\.\d+$")
    project_id: str = Field(..., min_length=1, pattern=r"^[a-zA-Z0-9][a-zA-Z0-9._-]*$")
    project_name: str | None = None
    run_id: str | None = None
    workspace_path: str | None = None
    python_files: list[PythonSourceFile] = Field(default_factory=list)
    java_graph: dict[str, Any] | None = None
    edge_kind: str = Field(default="depends_on")

    @field_validator("workspace_path")
    @classmethod
    def validate_workspace_path(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned or "\x00" in cleaned:
            raise ValueError("workspace_path must be a non-empty valid directory path.")
        return cleaned


class MetricsRequest(BaseModel):
    """Request to compute structural coupling metrics and SCC cycles on a validated graph."""

    graph: dict[str, Any]
    edge_kind: str = Field(default="depends_on")
    node_kinds: list[str] | None = Field(default=None)


class CyclesRequest(BaseModel):
    """Request to detect circular dependencies via NetworkX SCC on a validated graph."""

    graph: dict[str, Any]
    edge_kinds: list[str] = Field(default_factory=lambda: ["depends_on"])


class ImpactRequest(BaseModel):
    """Request to compute reverse-dependency BFS Potential Impact Set from a target node."""

    graph: dict[str, Any]
    target_node_id: str = Field(..., min_length=1)
    max_hops: int | None = Field(default=3, ge=0)
    edge_kinds: list[str] = Field(default_factory=lambda: ["depends_on"])


class FilterRequest(BaseModel):
    """Request to produce a non-mutating filtered view of a validated graph."""

    graph: dict[str, Any]
    languages: list[LanguageLiteral] | None = None
    node_kinds: list[NodeKindLiteral] | None = None
    edge_kinds: list[EdgeKindLiteral] | None = None
    file_path: str | None = None
    search: str | None = None
    focus_node_id: str | None = None
    depth: int | None = Field(default=None, ge=0, le=20)


class ReportRequest(BaseModel):
    """Request to build a structured analysis report (summary, cycles, metrics, optional impact)."""

    graph: dict[str, Any]
    edge_kind: str = Field(default="depends_on")
    target_node_id: str | None = None
    max_hops: int = Field(default=3, ge=0)


class ErrorResponse(BaseModel):
    """Consistent sanitized error payload returned on 4xx/5xx responses."""

    error: str
    detail: Any
    status: int
    timestamp: str


class HealthResponse(BaseModel):
    """Service readiness and runtime metadata."""

    status: str
    service: str
    version: str
    python_version: str
    fastapi_version: str
    networkx_version: str
    schema_version: str
    timestamp: str


class ProjectMetadataModel(BaseModel):
    name: str
    languages: list[Literal["java", "python"]]
    source_type: Literal["zip", "fixture"] | None = None
    file_count: int | None = None
    created_at: str | None = None
    notes: str | None = None

    @model_serializer(mode="plain")
    def _serialize(self) -> dict[str, Any]:
        out: dict[str, Any] = {"name": self.name, "languages": self.languages}
        for key in ("source_type", "file_count", "created_at", "notes"):
            val = getattr(self, key)
            if val is not None:
                out[key] = val
        return out


class GraphNodeModel(BaseModel):
    id: str
    name: str
    kind: NodeKindLiteral
    language: LanguageLiteral
    file_path: str | None = None
    start_line: int | None = None
    end_line: int | None = None
    metadata: dict[str, Any] | None = None

    @model_serializer(mode="plain")
    def _serialize(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "id": self.id,
            "name": self.name,
            "kind": self.kind,
            "language": self.language,
            "file_path": self.file_path,
            "start_line": self.start_line,
            "end_line": self.end_line,
        }
        if self.metadata is not None:
            out["metadata"] = self.metadata
        return out


class GraphEdgeModel(BaseModel):
    source: str
    target: str
    kind: EdgeKindLiteral
    evidence_file: str | None = None
    evidence_line: int | None = None
    confidence: ConfidenceLiteral
    derived_from: list[EdgeKindLiteral] | None = None

    @model_serializer(mode="plain")
    def _serialize(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "source": self.source,
            "target": self.target,
            "kind": self.kind,
            "evidence_file": self.evidence_file,
            "evidence_line": self.evidence_line,
            "confidence": self.confidence,
        }
        if self.derived_from is not None:
            out["derived_from"] = self.derived_from
        return out


class GraphDocumentModel(BaseModel):
    schema_version: str
    project_id: str
    project_metadata: ProjectMetadataModel
    nodes: list[GraphNodeModel]
    edges: list[GraphEdgeModel]


class CycleModel(BaseModel):
    scc_id: str
    edge_kind: str
    members: list[str]
    cycle_path: list[str]
    is_self_loop: bool


class NodeMetricModel(BaseModel):
    node_id: str
    name: str
    kind: NodeKindLiteral
    language: LanguageLiteral
    in_degree: int
    out_degree: int
    total_degree: int
    direct_dependencies_count: int
    direct_dependents_count: int
    direct_dependencies: list[str]
    direct_dependents: list[str]
    in_cycle: bool
    scc_id: str | None = None


class MetricsSummaryModel(BaseModel):
    total_nodes: int
    total_edges: int
    nodes_by_language: dict[str, int]
    nodes_by_kind: dict[str, int]
    edges_by_kind: dict[str, int]
    cycle_count: int
    nodes_in_cycles: int


class MetricsResponse(BaseModel):
    project_id: str | None = None
    analysis_edge_kind: str
    summary: MetricsSummaryModel
    cycles: list[CycleModel]
    node_metrics: list[NodeMetricModel]
    node_metrics_by_id: dict[str, NodeMetricModel]
    caveat: str


class CyclesResponse(BaseModel):
    project_id: str | None = None
    edge_kinds: list[str]
    cycle_count: int
    cycles: list[CycleModel]


class TargetNodeSummaryModel(BaseModel):
    id: str
    name: str
    kind: NodeKindLiteral
    language: LanguageLiteral
    file_path: str | None = None


class EvidenceStepModel(BaseModel):
    from_node: str = Field(..., alias="from")
    to: str
    kinds: list[str]
    evidence_file: str | None = None
    evidence_line: int | None = None

    model_config = {"populate_by_name": True}


class ImpactedNodeModel(BaseModel):
    node_id: str
    name: str
    kind: NodeKindLiteral
    language: LanguageLiteral
    file_path: str | None = None
    hop_distance: int
    impact_tier: Literal["direct", "indirect"]
    path: list[str]
    evidence_steps: list[EvidenceStepModel]


class ImpactResponse(BaseModel):
    project_id: str | None = None
    label: str
    disclaimer: str
    target_node: TargetNodeSummaryModel
    max_hops: int | None = None
    edge_kinds_traversed: list[str]
    total_impacted_nodes: int
    direct_impact_count: int
    indirect_impact_count: int
    potential_impact_set: list[ImpactedNodeModel]


class DiagnosticWarningModel(BaseModel):
    category: str
    file_path: str
    line: int | None = None
    message: str


class AnalyzeDiagnosticsModel(BaseModel):
    python_parse_errors: list[DiagnosticWarningModel]
    warnings: list[DiagnosticWarningModel]
    parsed_python_files: int
    failed_python_files: int
    unsupported_files_skipped: int = 0
    resolved_python_calls: int
    unresolved_python_calls: int


class AnalyzeResponse(BaseModel):
    schema_version: str
    project_id: str
    run_id: str | None = None
    project_metadata: ProjectMetadataModel
    nodes: list[GraphNodeModel]
    edges: list[GraphEdgeModel]
    graph: GraphDocumentModel
    cycles: list[CycleModel]
    node_metrics: list[NodeMetricModel]
    summary: MetricsSummaryModel
    diagnostics: AnalyzeDiagnosticsModel
    caveat: str


class ReportResponse(BaseModel):
    schema_version: str
    project_id: str | None = None
    project_metadata: dict[str, Any]
    summary: MetricsSummaryModel
    cycles: list[CycleModel]
    node_metrics: list[NodeMetricModel]
    dependencies: list[GraphEdgeModel]
    impact: ImpactResponse | None = None
    caveat: str
