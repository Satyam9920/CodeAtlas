"""
Reproducible Phase 11 Experimental Evaluation & Scalability Benchmark Runner (NFR-2 & JB-1).

Launches an isolated FastAPI Python service and Spring Boot Java backend backed by a
temporary SQLite database under tests/evaluation/.eval-runtime/, uploads benchmark and
synthetic scaling ZIPs via real HTTP multipart requests, queries /graph, /cycles,
/metrics, and /impact endpoints, records Win32 RSS/PeakWorkingSet memory, and outputs
genuine Precision / Recall / F1 and scaling metrics to tests/evaluation/results.json.
"""

from __future__ import annotations

import argparse
import csv
import ctypes
from ctypes import wintypes
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import http.client
import io
import json
import os
import pathlib
import platform
import random
import re
import shutil
import statistics
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import uuid
import zipfile

EVAL_DIR = pathlib.Path(__file__).resolve().parent
REPO_ROOT = EVAL_DIR.parent.parent
RUNTIME_DIR = pathlib.Path(tempfile.gettempdir()) / f"codeatlas-eval-runtime-{os.getpid()}"
RESULTS_PATH = EVAL_DIR / "results.json"
CSV_RESULTS_PATH = EVAL_DIR / "results.csv"
GROUND_TRUTH_PATH = EVAL_DIR / "ground_truth.json"

HARNESS_VERSION = "1.2.0"
DEFAULT_SEED = 2026

PYTHON_PORT = int(os.environ.get("EVAL_PYTHON_PORT", "18101"))
BACKEND_PORT = int(os.environ.get("EVAL_BACKEND_PORT", "18180"))
INTERNAL_TOKEN = "codeatlas-eval-internal-token"

IGNORED_MANIFEST_DIRS = frozenset({
    "__pycache__",
    ".git",
    ".pytest_cache",
    ".mypy_cache",
    ".venv",
    "venv",
    "node_modules",
    "target",
    "build",
    "dist",
    ".eval-runtime",
    ".e2e-runtime",
})
IGNORED_MANIFEST_SUFFIXES = frozenset({
    ".pyc",
    ".pyo",
    ".zip",
    ".db",
    ".db-shm",
    ".db-wal",
    ".sqlite",
    ".sqlite3",
    ".log",
    ".tmp",
    ".swp",
})
IGNORED_MANIFEST_FILES = frozenset({
    "results.json",
    "results.csv",
    ".DS_Store",
    "Thumbs.db",
})


class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("cb", wintypes.DWORD),
        ("PageFaultCount", wintypes.DWORD),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
    ]


class MEMORYSTATUSEX(ctypes.Structure):
    _fields_ = [
        ("dwLength", wintypes.DWORD),
        ("dwMemoryLoad", wintypes.DWORD),
        ("ullTotalPhys", ctypes.c_uint64),
        ("ullAvailPhys", ctypes.c_uint64),
        ("ullTotalPageFile", ctypes.c_uint64),
        ("ullAvailPageFile", ctypes.c_uint64),
        ("ullTotalVirtual", ctypes.c_uint64),
        ("ullAvailVirtual", ctypes.c_uint64),
        ("sullAvailExtendedVirtual", ctypes.c_uint64),
    ]


class PROCESSENTRY32W(ctypes.Structure):
    _fields_ = [
        ("dwSize", wintypes.DWORD),
        ("cntUsage", wintypes.DWORD),
        ("th32ProcessID", wintypes.DWORD),
        ("th32DefaultHeapID", ctypes.POINTER(ctypes.c_ulong)),
        ("th32ModuleID", wintypes.DWORD),
        ("cntThreads", wintypes.DWORD),
        ("th32ParentProcessID", wintypes.DWORD),
        ("pcPriClassBase", ctypes.c_long),
        ("dwFlags", wintypes.DWORD),
        ("szExeFile", ctypes.c_wchar * 260),
    ]


def get_descendant_pids(root_pid: int) -> list[int]:
    if not root_pid or os.name != "nt":
        return []
    TH32CS_SNAPPROCESS = 0x00000002
    INVALID_HANDLE_VALUE = ctypes.c_void_p(-1).value
    kernel32 = ctypes.windll.kernel32
    snap = kernel32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
    if snap == INVALID_HANDLE_VALUE or not snap:
        return [root_pid]

    children_map: dict[int, list[int]] = {}
    try:
        entry = PROCESSENTRY32W()
        entry.dwSize = ctypes.sizeof(PROCESSENTRY32W)
        ok = kernel32.Process32FirstW(snap, ctypes.byref(entry))
        while ok:
            children_map.setdefault(int(entry.th32ParentProcessID), []).append(int(entry.th32ProcessID))
            ok = kernel32.Process32NextW(snap, ctypes.byref(entry))
    finally:
        kernel32.CloseHandle(snap)

    seen: list[int] = []
    queue = [root_pid]
    visited: set[int] = set()
    while queue:
        pid = queue.pop(0)
        if pid in visited:
            continue
        visited.add(pid)
        seen.append(pid)
        queue.extend(children_map.get(pid, []))
    return seen


def get_process_tree_memory_mb(root_pid: int | None) -> tuple[float, float] | tuple[None, None]:
    """Return total (working_set_mb, peak_working_set_mb) across root_pid + descendants on Windows."""
    if not root_pid or os.name != "nt":
        return None, None
    PROCESS_QUERY_INFORMATION = 0x0400
    PROCESS_VM_READ = 0x0010
    kernel32 = ctypes.windll.kernel32
    psapi = ctypes.windll.psapi

    total_ws = 0
    total_peak = 0
    measured = False
    for pid in get_descendant_pids(root_pid):
        handle = kernel32.OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ, False, pid)
        if not handle:
            continue
        try:
            pmc = PROCESS_MEMORY_COUNTERS()
            pmc.cb = ctypes.sizeof(PROCESS_MEMORY_COUNTERS)
            if psapi.GetProcessMemoryInfo(handle, ctypes.byref(pmc), pmc.cb):
                total_ws += pmc.WorkingSetSize
                total_peak += pmc.PeakWorkingSetSize
                measured = True
        finally:
            kernel32.CloseHandle(handle)
    if not measured:
        return None, None
    return round(total_ws / (1024 * 1024), 2), round(total_peak / (1024 * 1024), 2)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="CodeAtlas reproducible experimental evaluation harness.")
    parser.add_argument(
        "--seed",
        type=int,
        default=DEFAULT_SEED,
        help=f"Deterministic PRNG seed for synthetic scaling dataset generation (default: {DEFAULT_SEED}).",
    )
    return parser.parse_args(argv)


def _resolve_git_commit(repo_root: pathlib.Path = REPO_ROOT) -> str:
    try:
        proc = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            cwd=str(repo_root),
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        commit = proc.stdout.strip()
        if proc.returncode == 0 and commit:
            return commit
    except Exception:  # noqa: BLE001
        pass
    return "unavailable"


def collect_host_metadata(
    python_exe: pathlib.Path,
    java_home: pathlib.Path | None,
    seed: int = DEFAULT_SEED,
) -> dict:
    total_ram_gb: float | str = "unavailable"
    if os.name == "nt":
        mem = MEMORYSTATUSEX()
        mem.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(mem)):
            total_ram_gb = round(mem.ullTotalPhys / (1024**3), 2)

    java_exe = str(java_home / "bin" / "java.exe") if java_home else "java"
    java_line = "unavailable"
    try:
        java_ver = subprocess.run(
            [java_exe, "-version"],
            capture_output=True,
            text=True,
            check=False,
        )
        raw_java = (java_ver.stderr or java_ver.stdout).splitlines()
        if raw_java:
            java_line = raw_java[0].strip()
    except Exception:  # noqa: BLE001
        java_line = "unavailable"

    try:
        import fastapi
        fastapi_ver = fastapi.__version__
    except Exception:  # noqa: BLE001
        fastapi_ver = "unavailable"

    try:
        import networkx
        networkx_ver = networkx.__version__
    except Exception:  # noqa: BLE001
        networkx_ver = "unavailable"

    cpu_count = os.cpu_count()
    cpu_proc = platform.processor() or "unavailable"

    return {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "harness_version": HARNESS_VERSION,
        "git_commit": _resolve_git_commit(),
        "seed": seed,
        "os": platform.platform() or "unavailable",
        "architecture": platform.machine() or "unavailable",
        "cpu_logical_cores": cpu_count if cpu_count is not None else "unavailable",
        "cpu_processor": cpu_proc,
        "ram_total_gb": total_ram_gb,
        "java_version": java_line,
        "python_version": platform.python_version() or "unavailable",
        "fastapi_version": fastapi_ver,
        "networkx_version": networkx_ver,
        "python_service_timeout_ms": 30000,
    }


def _should_exclude_manifest_path(src_dir: pathlib.Path, file_path: pathlib.Path) -> bool:
    rel_parts = file_path.relative_to(src_dir).parts
    if any(part in IGNORED_MANIFEST_DIRS for part in rel_parts[:-1]):
        return True
    name = file_path.name
    if name in IGNORED_MANIFEST_FILES or file_path.suffix.lower() in IGNORED_MANIFEST_SUFFIXES:
        return True
    if name.startswith("~$") or name.endswith("~"):
        return True
    return False


def build_dataset_manifest(
    dataset_id: str,
    src_dir: pathlib.Path,
    *,
    origin: str,
    license_name: str,
    purposes: list[str],
    primary_purpose: str | None = None,
    language: str | None = None,
    seed: int | None = None,
) -> dict:
    """Compute sorted per-file SHA-256 digests and aggregate manifest hash excluding temp/cache/ZIP outputs."""
    src_dir = pathlib.Path(src_dir)
    included_paths = sorted(
        (p for p in src_dir.rglob("*") if p.is_file() and not _should_exclude_manifest_path(src_dir, p)),
        key=lambda p: p.relative_to(src_dir).as_posix(),
    )

    file_entries: list[dict[str, object]] = []
    detected_langs: set[str] = set()
    hasher = hashlib.sha256()

    for path_item in included_paths:
        rel = path_item.relative_to(src_dir).as_posix()
        raw = path_item.read_bytes()
        digest = hashlib.sha256(raw).hexdigest()
        suffix = path_item.suffix.lower()
        if suffix == ".java":
            lang = "java"
            detected_langs.add("java")
        elif suffix == ".py":
            lang = "python"
            detected_langs.add("python")
        else:
            lang = "other"

        file_entries.append(
            {
                "path": rel,
                "sha256": digest,
                "bytes": len(raw),
                "language": lang,
            }
        )
        hasher.update(f"{rel}:{digest}\n".encode("utf-8"))

    resolved_language = language or ("+".join(sorted(detected_langs)) if detected_langs else "unknown")
    try:
        rel_src = src_dir.resolve().relative_to(REPO_ROOT.resolve()).as_posix()
    except ValueError:
        rel_src = str(src_dir)

    manifest = {
        "dataset_id": dataset_id,
        "source_dir": rel_src,
        "language": resolved_language,
        "file_count": len(file_entries),
        "origin": origin,
        "license": license_name,
        "purpose": primary_purpose or (purposes[0] if purposes else "accuracy"),
        "purposes": list(purposes),
        "manifest_sha256": hasher.hexdigest(),
        "files": file_entries,
    }
    if seed is not None:
        manifest["seed"] = seed
    return manifest


def resolve_java_home() -> pathlib.Path | None:
    env_home = os.environ.get("JAVA_HOME")
    if env_home and pathlib.Path(env_home).exists():
        return pathlib.Path(env_home)
    candidate = pathlib.Path(r"C:\Program Files\Java\jdk-23")
    if candidate.exists():
        return candidate
    return None


def resolve_java_major_version(java_home: pathlib.Path | None) -> int:
    java_exe = str(java_home / "bin" / ("java.exe" if os.name == "nt" else "java")) if java_home else "java"
    try:
        proc = subprocess.run([java_exe, "-version"], capture_output=True, text=True, check=False)
        combined = f"{proc.stderr}\n{proc.stdout}"
        match = re.search(r'version "(\d+)', combined)
        if match:
            return int(match.group(1))
    except OSError:
        pass
    return 25


def resolve_mvn_cmd() -> pathlib.Path | str:
    portable = REPO_ROOT / ".tools" / "apache-maven-3.9.9" / "bin" / ("mvn.cmd" if os.name == "nt" else "mvn")
    return portable if portable.exists() else ("mvn.cmd" if os.name == "nt" else "mvn")


def zip_directory(src_dir: pathlib.Path, out_zip: pathlib.Path) -> dict:
    out_zip.parent.mkdir(parents=True, exist_ok=True)
    files = sorted(
        p for p in src_dir.rglob("*")
        if p.is_file() and "__pycache__" not in p.parts and p.suffix != ".pyc"
    )
    uncompressed_bytes = 0
    total_loc = 0
    java_files = 0
    python_files = 0
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in files:
            rel = file_path.relative_to(src_dir).as_posix()
            raw = file_path.read_bytes()
            uncompressed_bytes += len(raw)
            if file_path.suffix == ".java":
                java_files += 1
            elif file_path.suffix == ".py":
                python_files += 1
            total_loc += len(raw.decode("utf-8", errors="replace").splitlines())
            info = zipfile.ZipInfo(rel, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(info, raw)
    return {
        "zip_path": str(out_zip),
        "zip_bytes": out_zip.stat().st_size,
        "uncompressed_bytes": uncompressed_bytes,
        "java_files": java_files,
        "python_files": python_files,
        "total_files": java_files + python_files,
        "total_loc": total_loc,
    }


def generate_synthetic_tier_repo(
    target_dir: pathlib.Path,
    java_count: int,
    python_count: int,
    seed: int = DEFAULT_SEED,
) -> None:
    """Create a deterministic, seed-controlled polyglot repository of exact file counts."""
    if target_dir.exists():
        shutil.rmtree(target_dir)
    target_dir.mkdir(parents=True, exist_ok=True)
    rng = random.Random(seed)

    # Java classes spread across packages of 10 with inheritance + intra-group calls + periodic cycles
    for i in range(java_count):
        pkg_idx = i // 10
        pkg_name = f"com.scale.pkg{pkg_idx}"
        cls_name = f"ScaleService{i}"
        pkg_dir = target_dir / "src" / "main" / "java" / "com" / "scale" / f"pkg{pkg_idx}"
        pkg_dir.mkdir(parents=True, exist_ok=True)

        seed_factor = rng.randint(2, 99)
        imports = []
        body_calls = ["long acc = input + 1L;"]
        extends_clause = ""

        # Within each 10-file package: file 0 is base class; file 1 extends file 0; 2<->3 form a cycle
        pos = i % 10
        base_idx = pkg_idx * 10
        if pos == 1 and base_idx < java_count:
            extends_clause = f" extends ScaleService{base_idx}"
        if pos >= 2 and i - 1 >= base_idx:
            prev_cls = f"ScaleService{i - 1}"
            body_calls.append(f"{prev_cls} prevSvc = new {prev_cls}();")
            body_calls.append("acc += prevSvc.compute(input - 1L);")
        if pos == 2 and i + 1 < java_count:
            next_cls = f"ScaleService{i + 1}"
            body_calls.append(f"{next_cls} nextSvc = new {next_cls}();")
            body_calls.append("acc += nextSvc.helper(input);")
        if pkg_idx > 0 and pos == 0:
            prev_pkg = f"com.scale.pkg{pkg_idx - 1}"
            prev_cls = f"ScaleService{(pkg_idx - 1) * 10}"
            imports.append(f"import {prev_pkg}.{prev_cls};")
            body_calls.append(f"{prev_cls} upstreamSvc = new {prev_cls}();")
            body_calls.append("acc += upstreamSvc.compute(input);")

        lines = [f"// Synthetic scaling fixture seed={seed}", f"package {pkg_name};", ""]
        if imports:
            lines.extend(imports)
            lines.append("")
        lines.append(f"public class {cls_name}{extends_clause} {{")
        lines.append("    public long helper(long value) {")
        lines.append(f"        return value * {seed_factor}L;")
        lines.append("    }")
        lines.append("")
        lines.append("    public long compute(long input) {")
        lines.append("        if (input <= 0L) return 1L;")
        for stmt in body_calls:
            lines.append(f"        {stmt}")
        lines.append("        return acc;")
        lines.append("    }")
        lines.append("}")
        lines.append("")
        (pkg_dir / f"{cls_name}.java").write_text("\n".join(lines), encoding="utf-8")

    # Python modules under PEP 420 src/ layout grouped in folders of 10
    for i in range(python_count):
        pkg_idx = i // 10
        mod_name = f"worker_{i}"
        pkg_dir = target_dir / "src" / "scale" / f"pkg_{pkg_idx}"
        pkg_dir.mkdir(parents=True, exist_ok=True)

        seed_offset = rng.randint(1, 50)
        pos = i % 10
        base_idx = pkg_idx * 10
        lines = [f"# Synthetic scaling fixture seed={seed}"]
        if pos >= 1 and i - 1 >= base_idx:
            lines.append(f"from . import worker_{i - 1}")
        if pos == 2 and i + 1 < python_count:
            lines.append(f"from . import worker_{i + 1}")
        if pkg_idx > 0 and pos == 0:
            lines.append(f"from ..pkg_{pkg_idx - 1} import worker_{(pkg_idx - 1) * 10}")
        lines.append("")

        if pos == 1 and base_idx < python_count:
            lines.append(f"class Worker{i}(worker_{base_idx}.Worker{base_idx}):")
        else:
            lines.append(f"class Worker{i}:")
        lines.append("    def step(self, value: int) -> int:")
        lines.append(f"        return value + {seed_offset}")
        lines.append("")
        lines.append("")
        lines.append("def run_task(x: int) -> int:")
        lines.append("    total = x + 1")
        if pos >= 1 and i - 1 >= base_idx:
            lines.append(f"    total += worker_{i - 1}.Worker{i - 1}().step(x)")
        if pos == 2 and i + 1 < python_count:
            lines.append(f"    total += worker_{i + 1}.Worker{i + 1}().step(x)")
        if pkg_idx > 0 and pos == 0:
            lines.append(f"    total += worker_{(pkg_idx - 1) * 10}.Worker{(pkg_idx - 1) * 10}().step(x)")
        lines.append("    return total")
        lines.append("")
        (pkg_dir / f"{mod_name}.py").write_text("\n".join(lines), encoding="utf-8")


def wait_for_health(url: str, predicate, timeout_s: float, log_path: pathlib.Path, label: str) -> None:
    deadline = time.monotonic() + timeout_s
    last_err = "not started"
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2.0) as resp:
                body = resp.read().decode("utf-8", errors="replace")
                if predicate(resp.status, body):
                    return
                last_err = f"HTTP {resp.status}: {body[:200]}"
        except Exception as exc:  # noqa: BLE001
            last_err = str(exc)
        time.sleep(0.3)
    tail = log_path.read_text(encoding="utf-8", errors="replace")[-3000:] if log_path.exists() else ""
    raise RuntimeError(f"Timed out waiting for {label} ({last_err}). Log tail:\n{tail}")


def detect_spring_boot_pid(log_path: pathlib.Path, fallback_pid: int) -> int:
    if log_path.exists():
        text = log_path.read_text(encoding="utf-8", errors="replace")
        match = re.search(r"Starting CodeAtlasApplication.*with PID (\d+)", text)
        if match:
            return int(match.group(1))
    return fallback_pid


def kill_pid_tree(pid: int | None) -> None:
    if not pid:
        return
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True, check=False)
    else:
        try:
            os.kill(pid, 9)
        except OSError:
            pass


@dataclass
class EvalServices:
    python_proc: subprocess.Popen
    backend_proc: subprocess.Popen
    spring_jvm_pid: int
    backend_url: str
    log_handles: list = None
    python_log_path: pathlib.Path | None = None
    backend_log_path: pathlib.Path | None = None


def start_isolated_services(python_exe: pathlib.Path, java_home: pathlib.Path | None) -> EvalServices:
    if RUNTIME_DIR.exists():
        shutil.rmtree(RUNTIME_DIR, ignore_errors=True)
    data_dir = RUNTIME_DIR / "data"
    workspaces_dir = RUNTIME_DIR / "workspaces"
    logs_dir = RUNTIME_DIR / "logs"
    data_dir.mkdir(parents=True, exist_ok=True)
    workspaces_dir.mkdir(parents=True, exist_ok=True)
    logs_dir.mkdir(parents=True, exist_ok=True)

    python_log_path = logs_dir / "python-service.log"
    python_log_file = python_log_path.open("w", encoding="utf-8")
    python_env = os.environ.copy()
    python_env.update(
        {
            "PYTHON_SERVICE_HOST": "127.0.0.1",
            "PYTHON_SERVICE_PORT": str(PYTHON_PORT),
            "INTERNAL_API_TOKEN": INTERNAL_TOKEN,
            "ENABLE_API_DOCS": "false",
            "ALLOW_WORKSPACE_PATH": "false",
        }
    )
    python_proc = subprocess.Popen(
        [
            str(python_exe),
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(PYTHON_PORT),
        ],
        cwd=str(REPO_ROOT / "python-service"),
        env=python_env,
        stdin=subprocess.DEVNULL,
        stdout=python_log_file,
        stderr=subprocess.STDOUT,
    )

    wait_for_health(
        f"http://127.0.0.1:{PYTHON_PORT}/health",
        lambda status, body: status == 200 and '"UP"' in body,
        30.0,
        python_log_path,
        "Python FastAPI service",
    )

    mvn_cmd = str(resolve_mvn_cmd())
    pom_path = str(REPO_ROOT / "java-backend" / "pom.xml")
    java_major = resolve_java_major_version(java_home)
    use_java23_profile = java_major == 23
    target_dir = "target-java23" if use_java23_profile else "target"
    profile_args = ["-Pjava23"] if use_java23_profile else []
    jar_path = REPO_ROOT / "java-backend" / target_dir / "codeatlas-java-backend-0.1.0-SNAPSHOT.jar"
    if jar_path.exists():
        java_exe = str(java_home / "bin" / ("java.exe" if os.name == "nt" else "java")) if java_home else "java"
        backend_cmd = [java_exe, "-jar", str(jar_path)]
    elif os.name == "nt":
        backend_cmd = [os.environ.get("ComSpec", "cmd.exe"), "/d", "/c", mvn_cmd, "-o", *profile_args, "-f", pom_path, "spring-boot:run"]
    else:
        backend_cmd = [mvn_cmd, "-o", *profile_args, "-f", pom_path, "spring-boot:run"]

    backend_log_path = logs_dir / "java-backend.log"
    backend_log_file = backend_log_path.open("w", encoding="utf-8")
    backend_env = os.environ.copy()
    if java_home:
        backend_env["JAVA_HOME"] = str(java_home)
    backend_env.update(
        {
            "SERVER_PORT": str(BACKEND_PORT),
            "PYTHON_SERVICE_URL": f"http://127.0.0.1:{PYTHON_PORT}",
            "INTERNAL_API_TOKEN": INTERNAL_TOKEN,
            "CODEATLAS_DB_PATH": str(data_dir / "codeatlas-eval.db"),
            "CODEATLAS_TEMP_DIR": str(workspaces_dir),
            "CODEATLAS_SCHEMA_PATH": str(REPO_ROOT / "shared" / "graph-schema" / "graph.v1.schema.json"),
        }
    )
    backend_proc = subprocess.Popen(
        backend_cmd,
        cwd=str(REPO_ROOT / "java-backend"),
        env=backend_env,
        stdin=subprocess.DEVNULL,
        stdout=backend_log_file,
        stderr=subprocess.STDOUT,
    )

    def backend_ready(status: int, body: str) -> bool:
        if status != 200:
            return False
        parsed = json.loads(body)
        return parsed.get("status") == "UP" and parsed.get("database") == "UP" and parsed.get("python_service") == "UP"

    wait_for_health(
        f"http://127.0.0.1:{BACKEND_PORT}/health",
        backend_ready,
        45.0,
        backend_log_path,
        "Spring Boot Java backend",
    )
    spring_pid = detect_spring_boot_pid(backend_log_path, backend_proc.pid)

    return EvalServices(
        python_proc=python_proc,
        backend_proc=backend_proc,
        spring_jvm_pid=spring_pid,
        backend_url=f"http://127.0.0.1:{BACKEND_PORT}",
        log_handles=[python_log_file, backend_log_file],
        python_log_path=python_log_path,
        backend_log_path=backend_log_path,
    )


def upload_zip_multipart(backend_url: str, zip_path: pathlib.Path, project_name: str, timeout_s: float = 120.0) -> tuple[int, dict, float]:
    boundary = f"----CodeAtlasEval{uuid.uuid4().hex}"
    zip_bytes = zip_path.read_bytes()
    parts = [
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="name"\r\n\r\n'
        f"{project_name}\r\n".encode("utf-8"),
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{zip_path.name}"\r\n'
        f"Content-Type: application/zip\r\n\r\n".encode("utf-8"),
        zip_bytes,
        f"\r\n--{boundary}--\r\n".encode("utf-8"),
    ]
    payload = b"".join(parts)

    parsed = urllib.parse.urlparse(backend_url)
    conn = http.client.HTTPConnection(parsed.hostname, parsed.port, timeout=timeout_s)
    t0 = time.perf_counter()
    try:
        conn.request(
            "POST",
            "/api/projects",
            body=payload,
            headers={
                "Content-Type": f"multipart/form-data; boundary={boundary}",
                "Content-Length": str(len(payload)),
            },
        )
        resp = conn.getresponse()
        raw = resp.read().decode("utf-8", errors="replace")
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return resp.status, json.loads(raw) if raw else {}, elapsed_ms
    finally:
        conn.close()


def api_get_raw(backend_url: str, path_and_query: str, timeout_s: float = 60.0) -> tuple[int, str, float]:
    t0 = time.perf_counter()
    req = urllib.request.Request(f"{backend_url}{path_and_query}")
    with urllib.request.urlopen(req, timeout=timeout_s) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return resp.status, raw, elapsed_ms


def api_get_json(backend_url: str, path_and_query: str, timeout_s: float = 60.0) -> tuple[int, dict, float]:
    status, raw, elapsed_ms = api_get_raw(backend_url, path_and_query, timeout_s=timeout_s)
    return status, json.loads(raw), elapsed_ms


def api_delete(backend_url: str, project_id: str) -> int:
    parsed = urllib.parse.urlparse(backend_url)
    conn = http.client.HTTPConnection(parsed.hostname, parsed.port, timeout=30.0)
    try:
        conn.request("DELETE", f"/api/projects/{project_id}")
        resp = conn.getresponse()
        resp.read()
        return resp.status
    finally:
        conn.close()


def score_sets(predicted: set, expected: set) -> dict:
    tp_items = sorted(predicted & expected)
    fp_items = sorted(predicted - expected)
    fn_items = sorted(expected - predicted)
    tp = len(tp_items)
    fp = len(fp_items)
    fn = len(fn_items)
    precision = round(tp / (tp + fp), 4) if (tp + fp) > 0 else (1.0 if fn == 0 else 0.0)
    recall = round(tp / (tp + fn), 4) if (tp + fn) > 0 else (1.0 if fp == 0 else 0.0)
    f1 = round((2 * precision * recall) / (precision + recall), 4) if (precision + recall) > 0 else 0.0
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "fp_items": fp_items,
        "fn_items": fn_items,
    }


def evaluate_extraction(
    services: EvalServices,
    datasets: list[dict],
    zips_dir: pathlib.Path,
    repo_runs: dict[str, dict],
) -> dict:
    per_dataset = []
    # Aggregate by (group, bucket)
    agg: dict[tuple[str, str], dict[str, int]] = {}
    uploaded_cache: dict[str, str] = {}

    for ds in datasets:
        ds_id = ds["dataset_id"]
        src_dir = REPO_ROOT / ds["source_dir"]
        cache_key = str(src_dir)
        zip_path = zips_dir / f"{ds_id}.zip"
        meta = zip_directory(src_dir, zip_path)
        status, proj_res, elapsed_ms = upload_zip_multipart(services.backend_url, zip_path, ds_id)
        succeeded = status in (200, 201) and proj_res.get("status") == "COMPLETED"
        project_id = proj_res.get("project_id")
        repo_runs[cache_key] = {
            "dataset_id": ds_id,
            "group": ds["group"],
            "source_dir": ds["source_dir"],
            "project_id": project_id,
            "http_status": status,
            "status": proj_res.get("status") or f"HTTP_{status}",
            "succeeded": succeeded,
            "files": meta,
            "analysis_ms": elapsed_ms,
        }
        if not succeeded or not project_id:
            per_dataset.append(
                {
                    "dataset_id": ds_id,
                    "group": ds["group"],
                    "project_id": project_id,
                    "status": proj_res.get("status") or f"HTTP_{status}",
                    "files": meta,
                    "analysis_ms": elapsed_ms,
                    "nodes_extracted": 0,
                    "edges_extracted": 0,
                    "scores": {},
                }
            )
            continue
        uploaded_cache[ds_id] = project_id

        _, graph_res, _ = api_get_json(services.backend_url, f"/api/projects/{project_id}/graph?granularity=all&limit=2000")
        edges = graph_res["edges"]

        by_bucket: dict[str, set[tuple[str, str]]] = {
            "imports": set(),
            "inherits_implements": set(),
            "calls": set(),
            "depends_on": set(),
        }
        for edge in edges:
            kind = edge["kind"]
            pair = (edge["source"], edge["target"])
            if kind == "imports":
                by_bucket["imports"].add(pair)
            elif kind in ("inherits", "implements"):
                by_bucket["inherits_implements"].add(pair)
            elif kind == "calls":
                by_bucket["calls"].add(pair)
            elif kind == "depends_on":
                by_bucket["depends_on"].add(pair)

        dataset_scores = {}
        for bucket, exp_pairs in ds["expected_edges"].items():
            exp_set = {tuple(p) for p in exp_pairs}
            sc = score_sets(by_bucket[bucket], exp_set)
            dataset_scores[bucket] = sc

            key = (ds["group"], bucket)
            slot = agg.setdefault(key, {"tp": 0, "fp": 0, "fn": 0})
            slot["tp"] += sc["tp"]
            slot["fp"] += sc["fp"]
            slot["fn"] += sc["fn"]

        per_dataset.append(
            {
                "dataset_id": ds_id,
                "group": ds["group"],
                "project_id": project_id,
                "status": "COMPLETED",
                "files": meta,
                "analysis_ms": elapsed_ms,
                "nodes_extracted": len(graph_res["nodes"]),
                "edges_extracted": len(edges),
                "scores": dataset_scores,
            }
        )

    grouped_summary = []
    for (group, bucket), counts in sorted(agg.items()):
        tp, fp, fn = counts["tp"], counts["fp"], counts["fn"]
        p = round(tp / (tp + fp), 4) if (tp + fp) > 0 else 0.0
        r = round(tp / (tp + fn), 4) if (tp + fn) > 0 else 0.0
        f1 = round((2 * p * r) / (p + r), 4) if (p + r) > 0 else 0.0
        grouped_summary.append(
            {
                "group": group,
                "edge_kind": bucket,
                "tp": tp,
                "fp": fp,
                "fn": fn,
                "precision": p,
                "recall": r,
                "f1": f1,
            }
        )

    return {"per_dataset": per_dataset, "summary_by_language_edge": grouped_summary, "project_ids": uploaded_cache}


def evaluate_cycles(
    services: EvalServices,
    cycle_cases: list[dict],
    project_ids: dict[str, str],
    zips_dir: pathlib.Path,
    repo_runs: dict[str, dict],
) -> dict:
    case_results = []
    total_tp = total_fp = total_fn = 0

    for idx, case in enumerate(cycle_cases):
        case_id = case["case_id"]
        src_dir = REPO_ROOT / case["source_dir"]
        cache_key = str(src_dir)
        if cache_key not in project_ids:
            zip_path = zips_dir / f"cycle_{idx}.zip"
            meta = zip_directory(src_dir, zip_path)
            status, res, elapsed_ms = upload_zip_multipart(services.backend_url, zip_path, f"eval-{case_id}")
            succeeded = status in (200, 201) and res.get("status") == "COMPLETED"
            pid_new = res.get("project_id")
            repo_runs[cache_key] = {
                "dataset_id": pathlib.Path(case["source_dir"]).name,
                "group": "java",
                "source_dir": case["source_dir"],
                "project_id": pid_new,
                "http_status": status,
                "status": res.get("status") or f"HTTP_{status}",
                "succeeded": succeeded,
                "files": meta,
                "analysis_ms": elapsed_ms,
            }
            if not succeeded or not pid_new:
                raise RuntimeError(f"Cycle case {case_id} failed: {res}")
            project_ids[cache_key] = pid_new

        pid = project_ids[cache_key]
        edge_kind = case["edge_kind"]
        _, cycles_res, _ = api_get_json(
            services.backend_url,
            f"/api/projects/{pid}/metrics?edgeKind={urllib.parse.quote(edge_kind)}&limit=500",
        )

        predicted_sccs = {frozenset(c["members"]) for c in cycles_res.get("cycles", [])}
        expected_sccs = {frozenset(m) for m in case["expected_sccs"]}

        tp = len(predicted_sccs & expected_sccs)
        fp = len(predicted_sccs - expected_sccs)
        fn = len(expected_sccs - predicted_sccs)
        total_tp += tp
        total_fp += fp
        total_fn += fn

        precision = round(tp / (tp + fp), 4) if (tp + fp) > 0 else 1.0
        recall = round(tp / (tp + fn), 4) if (tp + fn) > 0 else 1.0
        f1 = round((2 * precision * recall) / (precision + recall), 4) if (precision + recall) > 0 else (1.0 if tp + fp + fn == 0 else 0.0)

        case_results.append(
            {
                "case_id": case_id,
                "edge_kind": edge_kind,
                "expected_count": len(expected_sccs),
                "detected_count": len(predicted_sccs),
                "tp": tp,
                "fp": fp,
                "fn": fn,
                "precision": precision,
                "recall": recall,
                "f1": f1,
                "sample_paths": [c.get("cycle_path") or c.get("sample_path") for c in cycles_res.get("cycles", [])],
            }
        )

    agg_p = round(total_tp / (total_tp + total_fp), 4) if (total_tp + total_fp) > 0 else 1.0
    agg_r = round(total_tp / (total_tp + total_fn), 4) if (total_tp + total_fn) > 0 else 1.0
    agg_f1 = round((2 * agg_p * agg_r) / (agg_p + agg_r), 4) if (agg_p + agg_r) > 0 else 0.0
    return {
        "cases": case_results,
        "aggregate": {
            "tp": total_tp,
            "fp": total_fp,
            "fn": total_fn,
            "precision": agg_p,
            "recall": agg_r,
            "f1": agg_f1,
        },
    }


_JAVA_STAGE_RE = re.compile(
    r"Stage timings project_id=(?P<project_id>\S+) run_id=(?P<run_id>\S+) "
    r"java_parse_ms=(?P<java_parse_ms>[0-9.]+) "
    r"python_analyze_rpc_ms=(?P<python_analyze_rpc_ms>[0-9.]+) "
    r"persistence_ms=(?P<persistence_ms>[0-9.]+)"
)
_PY_STAGE_RE = re.compile(
    r"Analyzed project_id=(?P<project_id>\S+) run_id=(?P<run_id>\S+) "
    r".*?py_parse_ms=(?P<py_parse_ms>[0-9.]+) "
    r"graph_build_ms=(?P<graph_build_ms>[0-9.]+) "
    r"initial_metrics_ms=(?P<initial_metrics_ms>[0-9.]+)"
)


def parse_stage_timings_from_log_text(backend_log: str, python_log: str, project_id: str) -> dict:
    """Extract directly measured stage timings from structured Java & Python service logs."""
    timings: dict[str, object] = {
        "measurement_method": "direct_structured_log_timing",
        "estimated_fields": [],
        "java_parse_ms": None,
        "python_parse_ms": None,
        "graph_build_ms": None,
        "initial_metrics_ms": None,
        "python_analyze_rpc_ms": None,
        "persistence_ms": None,
    }
    if not project_id:
        return timings

    for m in _JAVA_STAGE_RE.finditer(backend_log or ""):
        if m.group("project_id") == project_id:
            timings["java_parse_ms"] = float(m.group("java_parse_ms"))
            timings["python_analyze_rpc_ms"] = float(m.group("python_analyze_rpc_ms"))
            timings["persistence_ms"] = float(m.group("persistence_ms"))

    for m in _PY_STAGE_RE.finditer(python_log or ""):
        if m.group("project_id") == project_id:
            timings["python_parse_ms"] = float(m.group("py_parse_ms"))
            timings["graph_build_ms"] = float(m.group("graph_build_ms"))
            timings["initial_metrics_ms"] = float(m.group("initial_metrics_ms"))

    return timings


def parse_stage_timings_from_logs(services: EvalServices, project_id: str | None) -> dict:
    if not project_id:
        return parse_stage_timings_from_log_text("", "", "")
    backend_text = (
        services.backend_log_path.read_text(encoding="utf-8", errors="replace")
        if services.backend_log_path and services.backend_log_path.exists()
        else ""
    )
    python_text = (
        services.python_log_path.read_text(encoding="utf-8", errors="replace")
        if services.python_log_path and services.python_log_path.exists()
        else ""
    )
    return parse_stage_timings_from_log_text(backend_text, python_text, project_id)


def _metric_stats(values: list[float]) -> dict[str, float | None]:
    if not values:
        return {"mean": None, "min": None, "max": None}
    return {
        "mean": round(statistics.mean(values), 2),
        "min": round(min(values), 2),
        "max": round(max(values), 2),
    }


def _validate_evidence_steps(
    steps: list[dict] | None,
    impacted_node_id: str,
    target_node_id: str,
    expected_step_count: int,
    directed_edges_by_pair: dict[tuple[str, str], set[str]],
    allowed_edge_kinds: set[str],
) -> tuple[str, str | None]:
    """Validate reverse-dependency evidence steps against the analyzed graph.

    In CodeAtlas's impact API contract, reverse-BFS starts from `target_node_id` (changed node)
    and constructs forward dependency paths `[impacted_node_id, ..., target_node_id]` where each
    step `{from, to}` corresponds to a directed edge `from -> to` in the graph.
    Returns `(status, reason)` where `status` is `'valid'`, `'invalid'`, or `'missing'`.
    """
    if not steps:
        return "missing", "No shortest_path or evidence_steps returned."

    if len(steps) != expected_step_count:
        return (
            "invalid",
            f"Expected {expected_step_count} traversed edge(s) for node {impacted_node_id}, got {len(steps)}.",
        )

    if steps[0].get("from") != impacted_node_id or steps[-1].get("to") != target_node_id:
        return (
            "invalid",
            f"Evidence path endpoints mismatch for {impacted_node_id} -> {target_node_id}: "
            f"got start={steps[0].get('from')!r}, end={steps[-1].get('to')!r}.",
        )

    for idx, step in enumerate(steps):
        src = step.get("from")
        tgt = step.get("to")
        if idx > 0 and steps[idx - 1].get("to") != src:
            return "invalid", f"Non-contiguous evidence step at index {idx}: {steps[idx - 1].get('to')!r} != {src!r}."

        edge_kinds_in_graph = directed_edges_by_pair.get((src, tgt))
        if not edge_kinds_in_graph:
            return "invalid", f"Referenced edge ({src!r} -> {tgt!r}) does not exist in analyzed graph."

        step_kinds = set(step.get("kinds") or [])
        if step.get("kind"):
            step_kinds.add(step["kind"])
        if step_kinds and not (step_kinds & edge_kinds_in_graph):
            return "invalid", f"Edge kinds mismatch for ({src!r} -> {tgt!r}): step={sorted(step_kinds)}, graph={sorted(edge_kinds_in_graph)}."
        if allowed_edge_kinds and not (edge_kinds_in_graph & allowed_edge_kinds):
            return "invalid", f"Edge ({src!r} -> {tgt!r}) kinds {sorted(edge_kinds_in_graph)} outside traversed {sorted(allowed_edge_kinds)}."

    return "valid", None


def evaluate_impact_case_payload(impact_res: dict, case: dict, graph_edges: list[dict]) -> dict:
    """Evaluate a single change-impact response against ground truth, hop/tier rules, and graph edges."""
    case_id = case["case_id"]
    target_node_id = case["target_node_id"]
    allowed_edge_kinds = set(case.get("edge_kinds") or ["depends_on"]) - {"contains"}

    predicted_items = impact_res.get("impacted_nodes") or impact_res.get("potential_impact_set") or []
    items_by_id = {item["node_id"]: item for item in predicted_items}
    predicted = set(items_by_id.keys())
    expected = set(case.get("expected_impacted") or [])
    expected_hops: dict[str, int] = case.get("expected_hops") or {}

    sc = score_sets(predicted, expected)

    directed_edges_by_pair: dict[tuple[str, str], set[str]] = {}
    for edge in graph_edges:
        ek = edge.get("kind")
        if ek in allowed_edge_kinds:
            directed_edges_by_pair.setdefault((edge["source"], edge["target"]), set()).add(ek)

    hop_matches = 0
    hop_mismatches = 0
    tier_matches = 0
    tier_mismatches = 0
    evidence_valid = 0
    evidence_invalid = 0
    evidence_missing = 0
    validation_issues: list[str] = []

    for nid in sorted(predicted & expected):
        item = items_by_id[nid]
        actual_hop = item.get("hop_distance")
        actual_tier = item.get("impact_tier")

        exp_hop = expected_hops.get(nid)
        if exp_hop is not None:
            if actual_hop == exp_hop:
                hop_matches += 1
            else:
                hop_mismatches += 1
                validation_issues.append(f"{nid}: hop expected={exp_hop}, actual={actual_hop}")
            ref_hop = exp_hop
        else:
            ref_hop = actual_hop

        expected_tier = "direct" if ref_hop == 1 else "indirect"
        if actual_tier == expected_tier:
            tier_matches += 1
        else:
            tier_mismatches += 1
            validation_issues.append(f"{nid}: impact_tier expected={expected_tier!r}, actual={actual_tier!r}")

        steps = item.get("shortest_path")
        if steps is None:
            steps = item.get("evidence_steps")

        ev_status, ev_reason = _validate_evidence_steps(
            steps=steps,
            impacted_node_id=nid,
            target_node_id=target_node_id,
            expected_step_count=ref_hop if isinstance(ref_hop, int) else -1,
            directed_edges_by_pair=directed_edges_by_pair,
            allowed_edge_kinds=allowed_edge_kinds,
        )
        if ev_status == "valid":
            evidence_valid += 1
        elif ev_status == "missing":
            evidence_missing += 1
            validation_issues.append(f"{nid}: missing evidence path ({ev_reason})")
        else:
            evidence_invalid += 1
            validation_issues.append(f"{nid}: invalid evidence path ({ev_reason})")

    return {
        "case_id": case_id,
        "target_node_id": target_node_id,
        "max_hops": case["max_hops"],
        "expected_count": len(expected),
        "predicted_count": len(predicted),
        **sc,
        "hop_matches": hop_matches,
        "hop_mismatches": hop_mismatches,
        "tier_matches": tier_matches,
        "tier_mismatches": tier_mismatches,
        "evidence_paths_valid": evidence_valid,
        "evidence_paths_invalid": evidence_invalid,
        "evidence_paths_missing": evidence_missing,
        "validation_issues": validation_issues,
        "notes": case.get("notes", ""),
    }


def evaluate_impact(services: EvalServices, impact_cases: list[dict], project_ids: dict[str, str], zips_dir: pathlib.Path) -> dict:
    case_results = []
    graph_edges_cache: dict[str, list[dict]] = {}
    total_tp = total_fp = total_fn = 0
    total_hop_matches = total_hop_mismatches = 0
    total_tier_matches = total_tier_mismatches = 0
    total_ev_valid = total_ev_invalid = total_ev_missing = 0

    for idx, case in enumerate(impact_cases):
        case_id = case["case_id"]
        src_dir = REPO_ROOT / case["source_dir"]
        cache_key = str(src_dir)
        if cache_key not in project_ids:
            zip_path = zips_dir / f"impact_{idx}.zip"
            zip_directory(src_dir, zip_path)
            status, res, _ = upload_zip_multipart(services.backend_url, zip_path, f"eval-{case_id}")
            if status not in (200, 201):
                raise RuntimeError(f"Impact case {case_id} failed: {res}")
            project_ids[cache_key] = res["project_id"]

        pid = project_ids[cache_key]
        if pid not in graph_edges_cache:
            _, graph_res, _ = api_get_json(services.backend_url, f"/api/projects/{pid}/graph?granularity=all&limit=2000")
            graph_edges_cache[pid] = graph_res.get("edges", [])

        qs = urllib.parse.urlencode(
            {
                "nodeId": case["target_node_id"],
                "maxHops": case["max_hops"],
                "edgeKinds": ",".join(case["edge_kinds"]),
            }
        )
        _, impact_res, _ = api_get_json(services.backend_url, f"/api/projects/{pid}/impact?{qs}")
        case_entry = evaluate_impact_case_payload(impact_res, case, graph_edges_cache[pid])

        total_tp += case_entry["tp"]
        total_fp += case_entry["fp"]
        total_fn += case_entry["fn"]
        total_hop_matches += case_entry["hop_matches"]
        total_hop_mismatches += case_entry["hop_mismatches"]
        total_tier_matches += case_entry["tier_matches"]
        total_tier_mismatches += case_entry["tier_mismatches"]
        total_ev_valid += case_entry["evidence_paths_valid"]
        total_ev_invalid += case_entry["evidence_paths_invalid"]
        total_ev_missing += case_entry["evidence_paths_missing"]
        case_results.append(case_entry)

    agg_p = round(total_tp / (total_tp + total_fp), 4) if (total_tp + total_fp) > 0 else 0.0
    agg_r = round(total_tp / (total_tp + total_fn), 4) if (total_tp + total_fn) > 0 else 0.0
    agg_f1 = round((2 * agg_p * agg_r) / (agg_p + agg_r), 4) if (agg_p + agg_r) > 0 else 0.0
    return {
        "cases": case_results,
        "aggregate": {
            "tp": total_tp,
            "fp": total_fp,
            "fn": total_fn,
            "precision": agg_p,
            "recall": agg_r,
            "f1": agg_f1,
            "hop_matches": total_hop_matches,
            "hop_mismatches": total_hop_mismatches,
            "tier_matches": total_tier_matches,
            "tier_mismatches": total_tier_mismatches,
            "evidence_paths_valid": total_ev_valid,
            "evidence_paths_invalid": total_ev_invalid,
            "evidence_paths_missing": total_ev_missing,
        },
    }


def summarize_scaling_trials(
    tier_name: str,
    meta: dict,
    raw_trials: list[dict],
    seed: int = DEFAULT_SEED,
    dataset_manifest: dict | None = None,
) -> dict:
    """Aggregate successful scaling trials while preserving failed trial records."""
    ok_trials = [t for t in raw_trials if t.get("status") == "SUCCESS"]
    failures = sum(1 for t in raw_trials if t.get("status") != "SUCCESS")
    total_trials = len(raw_trials)

    upload_stats = _metric_stats([t["upload_ms"] for t in ok_trials if t.get("upload_ms") is not None])
    graph_stats = _metric_stats([t["graph_ms"] for t in ok_trials if t.get("graph_ms") is not None])
    metrics_stats = _metric_stats([t["metrics_ms"] for t in ok_trials if t.get("metrics_ms") is not None])
    cycles_stats = _metric_stats([t["cycles_ms"] for t in ok_trials if t.get("cycles_ms") is not None])
    impact_stats = _metric_stats([t["impact_ms"] for t in ok_trials if t.get("impact_ms") is not None])
    report_stats = _metric_stats([t["report_ms"] for t in ok_trials if t.get("report_ms") is not None])

    stage_summary = {}
    for stage_key in (
        "java_parse_ms",
        "python_parse_ms",
        "graph_build_ms",
        "initial_metrics_ms",
        "python_analyze_rpc_ms",
        "persistence_ms",
    ):
        vals = [
            float(t["stage_timings"][stage_key])
            for t in ok_trials
            if isinstance(t.get("stage_timings"), dict) and t["stage_timings"].get(stage_key) is not None
        ]
        stage_summary[stage_key] = _metric_stats(vals)

    java_peaks = [t["jvm_peak_rss_mb"] for t in ok_trials if t.get("jvm_peak_rss_mb") is not None]
    py_peaks = [t["python_peak_rss_mb"] for t in ok_trials if t.get("python_peak_rss_mb") is not None]
    last_ok = ok_trials[-1] if ok_trials else {}

    entry = {
        "tier": tier_name,
        "seed": seed,
        "purpose": "scalability-only",
        "origin": "Project-owned synthetic scaling generator",
        "license": "Project-owned / Internal",
        "manifest_sha256": dataset_manifest.get("manifest_sha256") if dataset_manifest else None,
        "trials": total_trials,
        "failures": failures,
        "failure_rate_pct": round((failures / total_trials) * 100.0, 2) if total_trials > 0 else 0.0,
        "java_files": meta["java_files"],
        "python_files": meta["python_files"],
        "total_files": meta["total_files"],
        "total_loc": meta["total_loc"],
        "zip_kb": round(meta["zip_bytes"] / 1024.0, 2),
        "uncompressed_kb": round(meta["uncompressed_bytes"] / 1024.0, 2),
        "nodes": last_ok.get("node_count") or 0,
        "edges": last_ok.get("edge_count") or 0,
        "cycles": last_ok.get("cycle_count") or 0,
        "upload_mean_ms": upload_stats["mean"],
        "upload_min_ms": upload_stats["min"],
        "upload_max_ms": upload_stats["max"],
        "graph_mean_ms": graph_stats["mean"],
        "metrics_mean_ms": metrics_stats["mean"],
        "cycles_mean_ms": cycles_stats["mean"],
        "impact_mean_ms": impact_stats["mean"],
        "report_mean_ms": report_stats["mean"],
        "query_stats_ms": {
            "graph": graph_stats,
            "metrics": metrics_stats,
            "cycles": cycles_stats,
            "impact": impact_stats,
            "report": report_stats,
        },
        "stage_timings_ms": stage_summary,
        "java_peak_rss_mb": max(java_peaks) if java_peaks else None,
        "python_peak_rss_mb": max(py_peaks) if py_peaks else None,
        "combined_peak_rss_mb": round((max(java_peaks) if java_peaks else 0.0) + (max(py_peaks) if py_peaks else 0.0), 2),
        "timeout_headroom_pct": round(((30000.0 - upload_stats["max"]) / 30000.0) * 100.0, 2) if upload_stats["max"] is not None else None,
        "raw_trials": raw_trials,
    }
    return entry


def evaluate_scaling(
    services: EvalServices,
    scaling_dir: pathlib.Path,
    seed: int = DEFAULT_SEED,
) -> tuple[list[dict], list[dict]]:
    tiers = [
        ("Small", 10, 10),
        ("Medium", 50, 50),
        ("Larger", 150, 150),
    ]
    # Warmup upload so JVM & Python JIT/caches settle before timing trials
    warmup_dir = scaling_dir / "warmup"
    generate_synthetic_tier_repo(warmup_dir, 4, 4, seed=seed)
    warmup_zip = scaling_dir / "warmup.zip"
    zip_directory(warmup_dir, warmup_zip)
    w_status, w_res, _ = upload_zip_multipart(services.backend_url, warmup_zip, "scale-warmup")
    if w_status in (200, 201) and w_res.get("project_id"):
        api_delete(services.backend_url, w_res["project_id"])

    results = []
    manifests = []
    for tier_name, java_n, py_n in tiers:
        repo_dir = scaling_dir / tier_name.lower()
        zip_path = scaling_dir / f"scale-{tier_name.lower()}.zip"
        generate_synthetic_tier_repo(repo_dir, java_n, py_n, seed=seed)
        manifest = build_dataset_manifest(
            f"scale-{tier_name.lower()}",
            repo_dir,
            origin="Project-owned synthetic scaling generator",
            license_name="Project-owned / Internal",
            purposes=["scalability-only"],
            primary_purpose="scalability-only",
            language="java+python",
            seed=seed,
        )
        manifests.append(manifest)
        meta = zip_directory(repo_dir, zip_path)
        raw_trials: list[dict] = []

        for trial in range(1, 4):
            pid: str | None = None
            trial_record: dict[str, object] = {
                "dataset_id": f"scale-{tier_name.lower()}",
                "tier": tier_name,
                "seed": seed,
                "trial": trial,
                "file_count": meta["total_files"],
                "node_count": None,
                "edge_count": None,
                "cycle_count": None,
                "upload_ms": None,
                "graph_ms": None,
                "metrics_ms": None,
                "cycles_ms": None,
                "impact_ms": None,
                "report_ms": None,
                "jvm_peak_rss_mb": None,
                "python_peak_rss_mb": None,
                "status": "FAILED",
                "error": None,
                "stage_timings": parse_stage_timings_from_logs(services, None),
            }
            try:
                status, res, upload_ms = upload_zip_multipart(
                    services.backend_url,
                    zip_path,
                    f"scale-{tier_name.lower()}-t{trial}",
                    timeout_s=120.0,
                )
                trial_record["upload_ms"] = upload_ms
                if status not in (200, 201) or res.get("status") != "COMPLETED":
                    trial_record["error"] = f"HTTP {status}: {res.get('message') or res.get('error_code') or res.get('status') or 'upload failed'}"
                    raw_trials.append(trial_record)
                    continue

                pid = res["project_id"]
                trial_record["node_count"] = res["summary_counts"]["nodes"]
                trial_record["edge_count"] = res["summary_counts"]["edges"]
                trial_record["cycle_count"] = res["summary_counts"]["cycles"]
                trial_record["stage_timings"] = parse_stage_timings_from_logs(services, pid)

                _, _, g_ms = api_get_json(services.backend_url, f"/api/projects/{pid}/graph?granularity=file&limit=500")
                _, _, m_ms = api_get_json(services.backend_url, f"/api/projects/{pid}/metrics?edgeKind=depends_on&limit=500")
                _, _, c_ms = api_get_json(services.backend_url, f"/api/projects/{pid}/metrics?edgeKind=calls&limit=500")
                target = urllib.parse.quote("src/main/java/com/scale/pkg0/ScaleService0.java", safe="")
                _, _, i_ms = api_get_json(services.backend_url, f"/api/projects/{pid}/impact?nodeId={target}&maxHops=3&edgeKinds=depends_on")
                _, _, r_ms = api_get_raw(services.backend_url, f"/api/projects/{pid}/report?format=json")

                trial_record["graph_ms"] = g_ms
                trial_record["metrics_ms"] = m_ms
                trial_record["cycles_ms"] = c_ms
                trial_record["impact_ms"] = i_ms
                trial_record["report_ms"] = r_ms

                _, j_peak = get_process_tree_memory_mb(services.spring_jvm_pid)
                _, p_peak = get_process_tree_memory_mb(services.python_proc.pid)
                trial_record["jvm_peak_rss_mb"] = j_peak
                trial_record["python_peak_rss_mb"] = p_peak
                trial_record["status"] = "SUCCESS"
            except Exception as exc:  # noqa: BLE001
                trial_record["error"] = str(exc)
            finally:
                if pid:
                    try:
                        api_delete(services.backend_url, pid)
                    except Exception:  # noqa: BLE001
                        pass
            raw_trials.append(trial_record)

        results.append(
            summarize_scaling_trials(
                tier_name,
                meta,
                raw_trials,
                seed=seed,
                dataset_manifest=manifest,
            )
        )
    return results, manifests


EXPECTED_METRIC_NODE_KINDS = {
    "depends_on": {"file", "module"},
    "imports": {"file", "module", "package", "class", "interface", "function"},
    "calls": {"function", "method"},
    "inherits": {"class", "interface"},
    "implements": {"class", "interface"},
}

EXPECTED_EXPORT_JSON_KEYS = {
    "schema_version",
    "project_id",
    "run_id",
    "project_name",
    "status",
    "summary",
    "cycles",
    "node_metrics",
    "nodes",
    "edges",
    "diagnostics",
}

EXPECTED_CSV_HEADERS = [
    "record_type",
    "id_or_source",
    "name_or_target",
    "kind",
    "language",
    "in_degree",
    "out_degree",
    "total_degree",
    "in_cycle",
    "scc_id",
    "evidence_file",
    "evidence_line",
]


def evaluate_structural_metrics(services: EvalServices, repo_runs: dict[str, dict]) -> dict:
    checks = []
    passed = 0
    edge_kind_totals: dict[str, dict[str, int]] = {}

    for run in repo_runs.values():
        if not run["succeeded"] or not run["project_id"]:
            continue
        pid = run["project_id"]
        ds_id = run["dataset_id"]

        for edge_kind, allowed_kinds in EXPECTED_METRIC_NODE_KINDS.items():
            status, res, latency_ms = api_get_json(
                services.backend_url,
                f"/api/projects/{pid}/metrics?edgeKind={urllib.parse.quote(edge_kind)}&limit=500",
            )
            summary = res.get("summary") or {}
            node_metrics = res.get("node_metrics") or []
            granularity_ok = all(nm.get("kind") in allowed_kinds for nm in node_metrics)
            degree_ok = all(
                nm.get("total_degree") == (nm.get("in_degree", 0) + nm.get("out_degree", 0))
                for nm in node_metrics
            )
            ok = status == 200 and granularity_ok and degree_ok
            if ok:
                passed += 1

            evaluated_nodes = len(node_metrics)
            edges_by_kind = summary.get("edges_by_kind") or {}
            directed_edges = int(edges_by_kind.get(edge_kind, 0) or 0)
            cycle_count = int(summary.get("cycle_count", len(res.get("cycles") or [])) or 0)
            max_in = max((int(nm.get("in_degree", 0) or 0) for nm in node_metrics), default=0)
            max_out = max((int(nm.get("out_degree", 0) or 0) for nm in node_metrics), default=0)

            slot = edge_kind_totals.setdefault(edge_kind, {"evaluated_nodes": 0, "directed_edges": 0, "cycles": 0})
            slot["evaluated_nodes"] += evaluated_nodes
            slot["directed_edges"] += directed_edges
            slot["cycles"] += cycle_count

            checks.append(
                {
                    "dataset_id": ds_id,
                    "edge_kind": edge_kind,
                    "http_status": status,
                    "latency_ms": latency_ms,
                    "evaluated_nodes": evaluated_nodes,
                    "directed_edges": directed_edges,
                    "cycle_count": cycle_count,
                    "max_in_degree": max_in,
                    "max_out_degree": max_out,
                    "granularity_valid": granularity_ok,
                    "degree_invariant_valid": degree_ok,
                    "passed": ok,
                }
            )

    total = len(checks)
    return {
        "checks_passed": passed,
        "checks_total": total,
        "pass_rate_pct": round((passed / total) * 100.0, 2) if total > 0 else 0.0,
        "aggregate_by_edge_kind": edge_kind_totals,
        "checks": checks,
    }


def evaluate_resolution_and_exports(
    services: EvalServices,
    repo_runs: dict[str, dict],
    manifests_by_id: dict[str, dict] | None = None,
) -> tuple[list[dict], dict]:
    inventory = []
    export_cases = []
    exports_passed = 0
    manifests_by_id = manifests_by_id or {}

    for run in repo_runs.values():
        ds_id = run["dataset_id"]
        manifest = manifests_by_id.get(ds_id)
        provenance_fields = (
            {
                "origin": manifest["origin"],
                "license": manifest["license"],
                "purpose": manifest["purpose"],
                "purposes": manifest["purposes"],
                "manifest_sha256": manifest["manifest_sha256"],
            }
            if manifest
            else {}
        )
        if not run["succeeded"] or not run["project_id"]:
            inventory.append(
                {
                    "dataset_id": ds_id,
                    "group": run["group"],
                    "source_dir": run["source_dir"],
                    "status": run["status"],
                    "files": run["files"],
                    "analysis_ms": run["analysis_ms"],
                    "nodes": 0,
                    "edges": 0,
                    **provenance_fields,
                }
            )
            continue

        pid = run["project_id"]
        j_status, j_raw, j_ms = api_get_raw(services.backend_url, f"/api/projects/{pid}/report?format=json")
        c_status, c_raw, c_ms = api_get_raw(services.backend_url, f"/api/projects/{pid}/report?format=csv")

        j_doc = json.loads(j_raw) if j_raw else {}
        nodes = j_doc.get("nodes") or []
        edges = j_doc.get("edges") or []
        node_metrics = j_doc.get("node_metrics") or []
        warnings = (j_doc.get("diagnostics") or {}).get("warnings") or []

        node_counts_by_kind: dict[str, int] = {}
        for n in nodes:
            k = n.get("kind", "unknown")
            node_counts_by_kind[k] = node_counts_by_kind.get(k, 0) + 1

        edge_counts_by_kind: dict[str, int] = {}
        for e in edges:
            k = e.get("kind", "unknown")
            edge_counts_by_kind[k] = edge_counts_by_kind.get(k, 0) + 1

        warnings_by_code: dict[str, int] = {}
        for w in warnings:
            code = w.get("category") or w.get("code") or "UNKNOWN"
            warnings_by_code[code] = warnings_by_code.get(code, 0) + 1

        imports_resolved = edge_counts_by_kind.get("imports", 0)
        unresolved_imports = warnings_by_code.get("UNRESOLVED_IMPORT", 0)
        external_imports = warnings_by_code.get("EXTERNAL_IMPORT", 0)
        internal_import_den = imports_resolved + unresolved_imports
        import_coverage_pct = round((imports_resolved / internal_import_den) * 100.0, 2) if internal_import_den > 0 else 100.0

        inventory.append(
            {
                "dataset_id": ds_id,
                "group": run["group"],
                "source_dir": run["source_dir"],
                "status": run["status"],
                "files": run["files"],
                "analysis_ms": run["analysis_ms"],
                "stage_timings": parse_stage_timings_from_logs(services, pid),
                "nodes": len(nodes),
                "edges": len(edges),
                "node_counts_by_kind": node_counts_by_kind,
                "edge_counts_by_kind": edge_counts_by_kind,
                "warnings_total": len(warnings),
                "warnings_by_code": warnings_by_code,
                "external_imports": external_imports,
                "unresolved_imports": unresolved_imports,
                "internal_import_resolution_coverage_pct": import_coverage_pct,
                **provenance_fields,
            }
        )

        # Verify JSON + CSV export schema & row parity
        json_schema_ok = j_status == 200 and EXPECTED_EXPORT_JSON_KEYS.issubset(j_doc.keys()) and j_doc.get("status") == "COMPLETED"
        reader = csv.reader(io.StringIO(c_raw))
        rows = list(reader)
        csv_header = rows[0] if rows else []
        csv_data_rows = rows[1:] if len(rows) > 1 else []
        csv_node_rows = sum(1 for r in csv_data_rows if r and r[0] == "NODE_METRIC")
        csv_edge_rows = sum(1 for r in csv_data_rows if r and r[0] == "EDGE")
        expected_csv_edges = sum(1 for e in edges if e.get("kind") != "contains")
        csv_schema_ok = (
            c_status == 200
            and csv_header == EXPECTED_CSV_HEADERS
            and csv_node_rows == len(node_metrics)
            and csv_edge_rows == expected_csv_edges
        )
        both_ok = json_schema_ok and csv_schema_ok
        if both_ok:
            exports_passed += 1

        export_cases.append(
            {
                "dataset_id": ds_id,
                "json_status": j_status,
                "json_bytes": len(j_raw.encode("utf-8")),
                "json_ms": j_ms,
                "json_schema_valid": json_schema_ok,
                "csv_status": c_status,
                "csv_bytes": len(c_raw.encode("utf-8")),
                "csv_ms": c_ms,
                "csv_schema_valid": csv_schema_ok,
                "csv_node_metric_rows": csv_node_rows,
                "expected_node_metric_rows": len(node_metrics),
                "csv_edge_rows": csv_edge_rows,
                "expected_csv_edge_rows": expected_csv_edges,
                "passed": both_ok,
            }
        )

    total_exports = len(export_cases)
    export_summary = {
        "passed_count": exports_passed,
        "total_count": total_exports,
        "pass_rate_pct": round((exports_passed / total_exports) * 100.0, 2) if total_exports > 0 else 0.0,
        "cases": export_cases,
    }
    return inventory, export_summary


def build_analysis_success_summary(repo_runs: dict[str, dict], scaling: list[dict]) -> dict:
    bench_attempted = len(repo_runs)
    bench_succeeded = sum(1 for r in repo_runs.values() if r["succeeded"])
    scale_attempted = sum(t["trials"] for t in scaling)
    scale_succeeded = sum(t["trials"] - t["failures"] for t in scaling)
    total_attempted = bench_attempted + scale_attempted
    total_succeeded = bench_succeeded + scale_succeeded
    return {
        "benchmark_repos_attempted": bench_attempted,
        "benchmark_repos_succeeded": bench_succeeded,
        "benchmark_success_rate_pct": round((bench_succeeded / bench_attempted) * 100.0, 2) if bench_attempted > 0 else 0.0,
        "scaling_trials_attempted": scale_attempted,
        "scaling_trials_succeeded": scale_succeeded,
        "scaling_success_rate_pct": round((scale_succeeded / scale_attempted) * 100.0, 2) if scale_attempted > 0 else 0.0,
        "overall_runs_attempted": total_attempted,
        "overall_runs_succeeded": total_succeeded,
        "overall_success_rate_pct": round((total_succeeded / total_attempted) * 100.0, 2) if total_attempted > 0 else 0.0,
    }


def write_results_csv(output: dict, csv_path: pathlib.Path) -> None:
    rows: list[list[object]] = [["section", "item_id", "metric", "value", "unit", "notes"]]

    host = output.get("host_environment") or {}
    seed_val = output.get("seed", host.get("seed", DEFAULT_SEED))
    rows.append(["provenance", "run", "seed", seed_val, "int", f"harness_version={host.get('harness_version', 'unavailable')}"])
    rows.append(["provenance", "run", "git_commit", host.get("git_commit", "unavailable"), "sha", f"timestamp_utc={host.get('timestamp_utc', 'unavailable')}"])
    rows.append(["provenance", "environment", "os", host.get("os", "unavailable"), "text", f"arch={host.get('architecture', 'unavailable')}"])
    rows.append(["provenance", "environment", "cpu_logical_cores", host.get("cpu_logical_cores", "unavailable"), "cores", str(host.get("cpu_processor", "unavailable"))])
    rows.append(["provenance", "environment", "ram_total_gb", host.get("ram_total_gb", "unavailable"), "GB", ""])
    rows.append(["provenance", "environment", "java_version", host.get("java_version", "unavailable"), "version", ""])
    rows.append(["provenance", "environment", "python_version", host.get("python_version", "unavailable"), "version", f"fastapi={host.get('fastapi_version', 'unavailable')},networkx={host.get('networkx_version', 'unavailable')}"])

    for manifest in output.get("dataset_manifests") or []:
        ds_id = manifest["dataset_id"]
        rows.append([
            "provenance",
            ds_id,
            "manifest_sha256",
            manifest["manifest_sha256"],
            "sha256",
            f"purpose={manifest.get('purpose', 'accuracy')};files={manifest.get('file_count', 0)};license={manifest.get('license', 'unavailable')};origin={manifest.get('origin', 'unavailable')}",
        ])

    sr = output["analysis_success"]
    rows.append(["analysis_success", "benchmarks", "success_rate", sr["benchmark_success_rate_pct"], "pct", f"{sr['benchmark_repos_succeeded']}/{sr['benchmark_repos_attempted']}"])
    rows.append(["analysis_success", "scaling_trials", "success_rate", sr["scaling_success_rate_pct"], "pct", f"{sr['scaling_trials_succeeded']}/{sr['scaling_trials_attempted']}"])
    rows.append(["analysis_success", "overall", "success_rate", sr["overall_success_rate_pct"], "pct", f"{sr['overall_runs_succeeded']}/{sr['overall_runs_attempted']}"])

    for repo in output["repository_inventory"]:
        rid = repo["dataset_id"]
        f = repo["files"]
        rows.append(["repository_inventory", rid, "total_files", f["total_files"], "files", f"java={f['java_files']},python={f['python_files']}"])
        rows.append(["repository_inventory", rid, "total_loc", f["total_loc"], "lines", repo["source_dir"]])
        rows.append(["repository_inventory", rid, "zip_bytes", f["zip_bytes"], "bytes", ""])
        rows.append(["repository_inventory", rid, "analysis_duration", repo["analysis_ms"], "ms", repo["status"]])
        rows.append(["repository_inventory", rid, "nodes", repo["nodes"], "count", ""])
        rows.append(["repository_inventory", rid, "edges", repo["edges"], "count", ""])
        rows.append(["resolution_coverage", rid, "internal_import_resolution_coverage", repo.get("internal_import_resolution_coverage_pct", 0.0), "pct", f"external={repo.get('external_imports', 0)},unresolved={repo.get('unresolved_imports', 0)}"])

    for row in output["extraction"]["summary_by_language_edge"]:
        item = f"{row['group']}:{row['edge_kind']}"
        rows.append(["extraction_accuracy", item, "precision", row["precision"], "ratio", f"tp={row['tp']},fp={row['fp']},fn={row['fn']}"])
        rows.append(["extraction_accuracy", item, "recall", row["recall"], "ratio", ""])
        rows.append(["extraction_accuracy", item, "f1", row["f1"], "ratio", ""])

    c_agg = output["cycle_detection"]["aggregate"]
    rows.append(["cycle_detection", "aggregate", "precision", c_agg["precision"], "ratio", f"tp={c_agg['tp']},fp={c_agg['fp']},fn={c_agg['fn']}"])
    rows.append(["cycle_detection", "aggregate", "recall", c_agg["recall"], "ratio", ""])
    rows.append(["cycle_detection", "aggregate", "f1", c_agg["f1"], "ratio", ""])

    i_agg = output["change_impact"]["aggregate"]
    rows.append(["change_impact", "aggregate", "precision", i_agg["precision"], "ratio", f"tp={i_agg['tp']},fp={i_agg['fp']},fn={i_agg['fn']}"])
    rows.append(["change_impact", "aggregate", "recall", i_agg["recall"], "ratio", ""])
    rows.append(["change_impact", "aggregate", "f1", i_agg["f1"], "ratio", ""])
    rows.append(["change_impact", "aggregate", "hop_matches", i_agg.get("hop_matches", 0), "count", f"mismatches={i_agg.get('hop_mismatches', 0)}"])
    rows.append(["change_impact", "aggregate", "tier_matches", i_agg.get("tier_matches", 0), "count", f"mismatches={i_agg.get('tier_mismatches', 0)}"])
    rows.append(["change_impact", "aggregate", "evidence_paths_valid", i_agg.get("evidence_paths_valid", 0), "count", f"invalid={i_agg.get('evidence_paths_invalid', 0)},missing={i_agg.get('evidence_paths_missing', 0)}"])

    sm = output["structural_metrics"]
    rows.append(["structural_metrics", "aggregate", "pass_rate", sm["pass_rate_pct"], "pct", f"{sm['checks_passed']}/{sm['checks_total']}"])

    ex = output["exports"]
    rows.append(["export_correctness", "aggregate", "pass_rate", ex["pass_rate_pct"], "pct", f"{ex['passed_count']}/{ex['total_count']}"])

    for s in output["scaling"]:
        tid = s["tier"]
        rows.append(["scaling", tid, "total_files", s["total_files"], "files", f"java={s['java_files']},python={s['python_files']}"])
        rows.append(["scaling", tid, "upload_mean_ms", s["upload_mean_ms"], "ms", f"min={s['upload_min_ms']},max={s['upload_max_ms']}"])
        rows.append(["scaling", tid, "graph_mean_ms", s["graph_mean_ms"], "ms", ""])
        rows.append(["scaling", tid, "metrics_mean_ms", s["metrics_mean_ms"], "ms", ""])
        rows.append(["scaling", tid, "impact_mean_ms", s["impact_mean_ms"], "ms", ""])
        rows.append(["scaling", tid, "report_mean_ms", s.get("report_mean_ms"), "ms", ""])
        for st_key, st_stats in (s.get("stage_timings_ms") or {}).items():
            if isinstance(st_stats, dict):
                rows.append(["scaling_stage_timings", tid, st_key, st_stats.get("mean"), "ms", f"min={st_stats.get('min')},max={st_stats.get('max')}"])
        rows.append(["scaling", tid, "java_peak_rss_mb", s["java_peak_rss_mb"], "MB", ""])
        rows.append(["scaling", tid, "python_peak_rss_mb", s["python_peak_rss_mb"], "MB", ""])
        rows.append(["scaling", tid, "combined_peak_rss_mb", s["combined_peak_rss_mb"], "MB", ""])

    with csv_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerows(rows)


def build_committed_dataset_manifests(
    dataset_catalog: dict[str, dict],
    repo_root: pathlib.Path = REPO_ROOT,
) -> list[dict]:
    manifests: list[dict] = []
    for ds_id, meta in dataset_catalog.items():
        manifests.append(
            build_dataset_manifest(
                dataset_id=ds_id,
                src_dir=repo_root / meta["source_dir"],
                origin=meta["origin"],
                license_name=meta["license"],
                purposes=list(meta.get("purposes") or [meta.get("primary_purpose", "accuracy")]),
                primary_purpose=meta.get("primary_purpose"),
                language=meta.get("language"),
            )
        )
    return manifests


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    gt = json.loads(GROUND_TRUTH_PATH.read_text(encoding="utf-8"))
    python_exe = pathlib.Path(sys.executable).resolve()
    java_home = resolve_java_home()
    host = collect_host_metadata(python_exe, java_home, seed=args.seed)
    committed_manifests = build_committed_dataset_manifests(gt.get("dataset_catalog") or {})
    manifests_by_id = {m["dataset_id"]: m for m in committed_manifests}

    services: EvalServices | None = None
    try:
        services = start_isolated_services(python_exe, java_home)
        zips_dir = RUNTIME_DIR / "zips"
        scaling_dir = RUNTIME_DIR / "scaling"
        repo_runs: dict[str, dict] = {}

        extraction = evaluate_extraction(services, gt["extraction_benchmarks"], zips_dir, repo_runs)
        project_cache = {str(REPO_ROOT / ds["source_dir"]): extraction["project_ids"][ds["dataset_id"]] for ds in gt["extraction_benchmarks"]}
        cycles = evaluate_cycles(services, gt["cycle_benchmarks"], project_cache, zips_dir, repo_runs)
        impact = evaluate_impact(services, gt["impact_benchmarks"], project_cache, zips_dir)
        structural_metrics = evaluate_structural_metrics(services, repo_runs)
        repository_inventory, exports = evaluate_resolution_and_exports(services, repo_runs, manifests_by_id=manifests_by_id)
        scaling, scaling_manifests = evaluate_scaling(services, scaling_dir, seed=args.seed)
        analysis_success = build_analysis_success_summary(repo_runs, scaling)

        all_manifests = committed_manifests + scaling_manifests
        raw_trials = [trial for tier_entry in scaling for trial in tier_entry.get("raw_trials", [])]

        output = {
            "seed": args.seed,
            "host_environment": host,
            "dataset_manifests": all_manifests,
            "external_oss_status": "Skipped offline/unpinned external GitHub downloads; evaluated 3 controlled sample fixtures + 4 committed multi-file Java/Python benchmarks + 3 deterministic multi-tier scaling suites.",
            "analysis_success": analysis_success,
            "repository_inventory": repository_inventory,
            "extraction": {
                "summary_by_language_edge": extraction["summary_by_language_edge"],
                "per_dataset": extraction["per_dataset"],
            },
            "cycle_detection": cycles,
            "change_impact": impact,
            "structural_metrics": structural_metrics,
            "exports": exports,
            "scaling": scaling,
            "raw_trials": raw_trials,
            "usability": {
                "status": "Pending live participant session (0 trials conducted; no synthetic participant scores fabricated)",
            },
        }
        RESULTS_PATH.write_text(json.dumps(output, indent=2), encoding="utf-8")
        write_results_csv(output, CSV_RESULTS_PATH)
        compact = {
            "timestamp_utc": output["host_environment"]["timestamp_utc"],
            "harness_version": output["host_environment"]["harness_version"],
            "git_commit": output["host_environment"]["git_commit"],
            "seed": output["seed"],
            "manifest_count": len(output["dataset_manifests"]),
            "analysis_success": output["analysis_success"],
            "cycle_detection": output["cycle_detection"]["aggregate"],
            "change_impact": output["change_impact"]["aggregate"],
            "structural_metrics_pass_rate_pct": output["structural_metrics"]["pass_rate_pct"],
            "exports_pass_rate_pct": output["exports"]["pass_rate_pct"],
            "results_json": str(RESULTS_PATH),
            "results_csv": str(CSV_RESULTS_PATH),
        }
        print(json.dumps(compact, indent=2), flush=True)
        return 0
    finally:
        if services is not None:
            kill_pid_tree(services.spring_jvm_pid)
            kill_pid_tree(services.backend_proc.pid)
            kill_pid_tree(services.python_proc.pid)
            for fh in (services.log_handles or []):
                try:
                    fh.close()
                except OSError:
                    pass
        time.sleep(0.4)
        shutil.rmtree(RUNTIME_DIR, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
