# CodeAtlas Python Analysis Service (Phases 2B, 3 & 4B)

This directory contains the Python static analysis engine and FastAPI microservice of CodeAtlas:
- **Phase 2B:** Standalone `PythonSourceParser` built on Python's standard-library `ast` module.
- **Phase 3:** Cross-language graph normalizer and NetworkX analysis engine (`app/graph/`).
- **Phase 4B:** Internal FastAPI REST service (`app/main.py`, `app/config.py`, `app/api/`, `app/services/`) ready for Spring Boot integration.

---

## 1. Parser Architecture (`app/parsers/`)

| Module | Responsibility |
| :--- | :--- |
| `app/parsers/models.py` | Typed `DiagnosticCategory`, `ParseDiagnostic`, and `PythonParseResult` dataclasses separating the schema-valid graph dictionary from resolution diagnostics. |
| `app/parsers/symbol_index.py` | `PythonSymbolIndex` storing packages, modules, classes, functions, and methods plus deterministic relative-import path resolution and inheritance-chain method lookup. |
| `app/parsers/python_ast_parser.py` | `PythonSourceParser` implementing two-pass static AST extraction, import/inheritance/call resolution, syntax-error isolation, and deduplication. |

---

## 2. AST Extraction Process

1. **Discovery (Data-Only):** Walks `.py` files beneath `project_root` (ignoring `.git`, `.venv`, `venv`, `__pycache__`, `node_modules`, `build`, `dist`, `.pytest_cache`). Files are read strictly as UTF-8 text and parsed with `ast.parse()`—**never executed or imported**.
2. **Pass 1 (Entity Indexing):**
   - Registers `project`, `package` (both `__init__.py` packages and PEP 420 namespace package directories with nullable coordinates and `metadata.namespace_package=true`), `file`, logical `module` (`python::mod::<dotted_name>`), `class`, `function`, and `method` nodes. Standard `src/` layout containers without `__init__.py`, project-manifest root directories (`pyproject.toml`/`setup.py`/`setup.cfg` without `__init__.py`), configured `source_roots`, and non-identifier wrapper directories (e.g. `my-repo/`) act as source roots rather than package segments, allowing multiple roots to contribute disjoint modules into one PEP 420 namespace package.
   - Emits `contains` edges along `project -> package -> file -> module -> class/function -> method`.
   - Uses AST `lineno` and `end_lineno`, so decorated functions/classes (`@decorator`) report the `def`/`class` declaration line consistently with JavaParser's non-annotation declaration start line.
   - If a file raises `SyntaxError`, `UnicodeDecodeError`, or `ValueError`, a `MALFORMED_FILE` diagnostic is recorded and parsing continues for all remaining valid files.
3. **Pass 2 (Relationship Resolution):**
   - **Absolute & Relative Imports:** Resolves `import x`, `from x import y`, `from .mod import sym`, `from ..pkg import sym`, and `from mod import *` against unambiguously indexed repository modules and top-level symbols. Colliding dotted module candidates across multiple roots are flagged as `UNRESOLVED_IMPORT` (ambiguous import diagnostic) rather than arbitrarily picking one target. External standard-library/third-party imports are recorded as `EXTERNAL_IMPORT` diagnostics without fabricating nodes.
   - **Inheritance:** Resolves `ClassDef.bases` against local classes and imported bindings to emit `inherits` edges.
   - **Calls:** Resolves `ast.Call` inside functions and methods for:
     - Direct intra-repo function calls and class constructor calls (`ClassName(...)` $\to$ `__init__`).
     - `self.method(...)` / `cls.method(...)` across class and base-class hierarchies (`static` on owner class, `inferred_local` on inherited methods).
     - Imported module attribute calls (`mod.fn(...)`) and variables with explicit type annotations (`var: ClassName`) or direct constructor assignments (`var = ClassName(...)`).
     - Python built-ins and external library calls are logged as `EXTERNAL_CALL`; dynamic/unresolvable calls (e.g., `super().__init__()`, untyped receivers, unknown functions) are logged as `UNRESOLVED_CALL` and never fabricated.

---

## 3. Deterministic Identifier Conventions

Aligned with [`../shared/graph-schema/README.md`](../shared/graph-schema/README.md) and `java-backend`:

| Entity | Identifier Format | Example |
| :--- | :--- | :--- |
| Project | `project::<project_id>` | `project::python-sample-mini` |
| Package | `python::pkg::<dotted_package>` | `python::pkg::app` |
| Module | `python::mod::<dotted_module>` | `python::mod::app.auth` |
| File | `<relative_posix_path>` | `app/auth.py` |
| Class | `<file_path>::<ClassName>` | `app/models.py::User` |
| Method | `<file_path>::<ClassName>.<method>` | `app/models.py::User.display_name` |
| Function | `<file_path>::<func>` | `app/auth.py::authenticate` |

---

## 4. Known Limitations (Phase 2B)

1. **Inter-procedural return-type inference:** Calls on variables assigned from function return values without explicit annotations (e.g., `user = authenticate(name); user.display_name()`) are reported as `UNRESOLVED_CALL` rather than guessed.
2. **`super().method()` / `super().__init__()` chaining:** Calls whose receiver is an `ast.Call` expression (`super()`) are currently logged as `UNRESOLVED_CALL`.
3. **Dynamic features:** `importlib.import_module`, dynamic `__import__`, runtime `sys.path` mutation, `exec`/`eval`, monkey-patching, runtime-mutated `__all__`, and decorator-wrapped signature replacement cannot be resolved purely statically.
4. **`depends_on` projection edges:** Aggregated file-level `depends_on` edges are deferred to Phase 3's cross-language Graph Normalizer (matching JavaParser's Phase 2A boundary).

---

## 5. FastAPI Service Endpoints (Phase 4B)

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Readiness status plus Python, FastAPI, NetworkX, and schema versions. |
| `POST` | `/internal/analyze` | Parse `.py` source files (or workspace directory), merge optional `java_graph`, normalize `depends_on`, and compute cycles + metrics. |
| `POST` | `/internal/metrics` | Compute coupling metrics and SCC cycles on a validated graph document. |
| `POST` | `/internal/cycles` | Run NetworkX SCC cycle detection on selected dependency edge kinds. |
| `POST` | `/internal/impact` | Execute reverse-BFS change-impact traversal returning `POTENTIAL IMPACT SET` and evidence steps. |
| `POST` | `/internal/filter` | Non-mutating graph filtering by language, node/edge kinds, file path, search, and neighborhood depth. |
| `POST` | `/internal/report` | Compile summary metrics, cycles, dependency edges, and optional change-impact report. |

### Starting the Service Locally

```powershell
cd C:\Users\satya\OneDrive\Desktop\CodeAtlas\python-service
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

## 6. Running Tests (Isolated Virtual Environment)

Using the isolated virtual environment at `python-service/.venv`:

```powershell
& "C:\Users\satya\OneDrive\Desktop\CodeAtlas\python-service\.venv\Scripts\python.exe" -m pytest "C:\Users\satya\OneDrive\Desktop\CodeAtlas\python-service\tests" -v
```

Validate shared schema fixtures:

```powershell
& "C:\Users\satya\OneDrive\Desktop\CodeAtlas\python-service\.venv\Scripts\python.exe" -m unittest discover -s "C:\Users\satya\OneDrive\Desktop\CodeAtlas\shared\graph-schema\tests" -v
```
