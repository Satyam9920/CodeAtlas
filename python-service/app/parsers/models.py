"""Typed result and diagnostic structures for the Python AST source parser."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any


class DiagnosticCategory(str, Enum):
    MALFORMED_FILE = "MALFORMED_FILE"
    UNRESOLVED_CALL = "UNRESOLVED_CALL"
    UNRESOLVED_IMPORT = "UNRESOLVED_IMPORT"
    EXTERNAL_IMPORT = "EXTERNAL_IMPORT"
    EXTERNAL_CALL = "EXTERNAL_CALL"
    MISSING_INPUT = "MISSING_INPUT"


@dataclass(frozen=True)
class ParseDiagnostic:
    category: DiagnosticCategory
    file_path: str
    line: int | None
    message: str


@dataclass(frozen=True)
class PythonParseResult:
    graph: dict[str, Any]
    diagnostics: list[ParseDiagnostic] = field(default_factory=list)
    parsed_file_count: int = 0
    failed_file_count: int = 0
    resolved_call_count: int = 0
    unresolved_call_count: int = 0
