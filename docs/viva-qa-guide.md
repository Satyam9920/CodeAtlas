# CodeAtlas — Technical & Academic Viva Defense Q&A Guide (24 Questions)

Every answer below is grounded directly in the verified CodeAtlas codebase, security controls, test suites, and Phase 11 empirical measurements (`tests/evaluation/results.json`).

---

### A. Architecture, Scope & Integration Design

**Q1. What is CodeAtlas's core contribution compared to an IDE or a regular linter?**  
CodeAtlas unifies static structural analysis across **Java** and **Python** into one versioned JSON graph schema (`graph.v1.schema.json`), persists relational queryable snapshots in SQLite, computes Tarjan Strongly Connected Components (SCC) cycles and multi-granularity coupling metrics, and visualizes bounded Reverse-BFS **Potential Impact Sets** in an interactive browser UI without compiling or executing uploaded code.

**Q2. Why use a 3-tier architecture (React + Spring Boot + FastAPI) instead of one monolith or a CLI script?**  
JavaParser runs natively on the JVM, while Python's built-in `ast` module and `NetworkX` run natively in Python. Keeping each parser in its own language runtime avoids fragile JNI or ad-hoc subprocess hacks, isolates untrusted ZIP handling cleanly in Spring Boot, and maps neatly to 4 independent engineering workstreams while communicating solely over versioned JSON REST contracts.

**Q3. Why is `shared/graph-schema/graph.v1.schema.json` Draft 2020-12 treated as an immutable contract?**  
Enforcing a strict Draft 2020-12 schema guarantees that both JavaParser and Python AST outputs satisfy identical entity (`project`, `package`, `module`, `file`, `class`, `interface`, `function`, `method`) and typed edge (`contains`, `imports`, `inherits`, `implements`, `calls`, `depends_on`) invariants before any graph analytics or SQLite inserts occur. All `10/10` schema unit tests enforce this contract automatically.

**Q4. Why did you choose normalized SQLite tables (`projects`, `analysis_runs`, `nodes`, `edges`, `metrics`) instead of storing one JSON blob per project?**  
Per `DATABASE_DESIGN.md`, normalized relational tables allow `/api/projects/{id}/graph` to filter by `language`, `kind`, `search`, and `limit`/`offset` directly in indexed SQL queries (`idx_nodes_run_lang_kind`, `idx_edges_run_kind`) without loading large graph blobs into JVM memory on every filter interaction—while keeping future PostgreSQL migration straightforward.

**Q5. Why keep `POST /api/projects` synchronous (`JB-1`) rather than introducing Kafka or RabbitMQ?**  
Per the project guide (Section 6), synchronous bounded orchestration avoids operational complexity while protecting latency via archive size caps (`25 MB`) and explicit HTTP timeouts (`PYTHON_SERVICE_TIMEOUT_MS = 30,000 ms`). Our Phase 11 benchmarks confirm 300-file polyglot repositories finish in `3.44 s` mean (`4.16 s` max), leaving `86.14%` headroom beneath the `30 s` ceiling.

---

### B. Static Analysis, Parsers & Language Support

**Q6. Is CodeAtlas a compiler or full semantic verifier?**  
No. CodeAtlas performs deterministic, text-only static syntax and scoped symbol analysis. Uploaded `.java`, `.py`, `pom.xml`, and `setup.py` files are treated strictly as untrusted data and are never compiled or executed.

**Q7. How does JavaParser resolve Java 17 constructs (`enum`, `record`, `@interface`, `import static`) without changing `graph.v1.schema.json` (`ACC-1`)?**  
`JavaSourceParser` indexes all `TypeDeclaration<?>` subclasses: mapping `EnumDeclaration` and `RecordDeclaration` (including compact constructors) to schema `kind = "class"` with `metadata.declaration_kind = "enum"` / `"record"`, and `AnnotationDeclaration` to `kind = "interface"` with `metadata.declaration_kind = "annotation"`. `JavaRelationshipExtractor` resolves static imports to their owning intra-repo type without wildcard explosion.

**Q8. How does the Python parser support modern PEP 420 namespace packages (`ACC-2`)?**  
When walking parent directories from a `.py` file, `_resolve_module_identity` continues ascending past directories lacking `__init__.py` as long as segments are valid Python identifiers, stopping cleanly at the workspace root, ignored folders, keywords, non-identifier wrappers (e.g., `py-worker/`), and PEP 517/621 `src/` containers. Virtual PEP 420 `package` nodes emit nullable source coordinates with `metadata.namespace_package = True`.

**Q9. How does CodeAtlas avoid collapsing all relationships into one generic dependency edge?**  
Raw edges remain strictly typed (`contains`, `imports`, `inherits`, `implements`, `calls`) while `normalizer.py` derives a separate `depends_on` file-level projection (from `imports`, `inherits`, `implements`, and `calls` only, never `contains`) with `derived_from` provenance preserved.

**Q10. What caused the `INT-1` bug you fixed, and how does `Edge Basis` granularity work now?**  
Previously, changing `edgeKind` to symbol-level edges like `calls` or `implements` still filtered node metrics by `file` nodes, yielding zero degrees. After `INT-1`, `GraphPersistenceService` and Python `metrics.py` resolve canonical node kinds per edge kind (`depends_on` $\to$ `file`; `imports` $\to$ `file`/`package`/`class`/`interface`/`function`; `inherits`/`implements` $\to$ `class`/`interface`; `calls` $\to$ `function`/`method`), returning `400 INVALID_EDGE_KIND` for non-coupling kinds like `contains`.

---

### C. Graph Algorithms & Change Impact

**Q11. How are circular dependencies detected, and what is the time complexity?**  
`cycles.py` builds a deduplicated `networkx.DiGraph` over the requested dependency projection and executes Tarjan's Strongly Connected Components algorithm (`nx.strongly_connected_components`) in $O(V + E)$ linear time, flagging SCCs with $|V_{\text{scc}}| > 1$ or direct self-loops ($u \to u$) and extracting simple closed cycle paths.

**Q12. Does a diamond dependency graph (`A -> B`, `A -> C`, `B -> D`, `C -> D`) produce a false cycle?**  
No. Diamond DAGs have multiple directed paths from `A` to `D` without back-edges, so every SCC has size 1 with no self-loop. Our `acyclic-diamond-dag` Phase 11 benchmark explicitly verified `0` detected cycles (`TP=0, FP=0, FN=0`).

**Q13. How does Change-Impact Analysis work, and why is it always labeled *"Potential Impact Set"*?**  
`impact.py` reverses directed dependency edges ($G^R$) and runs bounded Breadth-First Search up to `max_hops` (enforced dynamically by `MAX_IMPACT_HOPS` under `PY-1`), returning shortest evidence paths and hop distances. Because static reachability cannot prove runtime execution—and misses dynamic runtime bindings while conservatively flagging unused imports—the UI prominently displays the *"Potential Impact Set"* disclaimer.

---

### D. Security & Hardening (`NFR-1`, `SEC-1`, `DEP-1`)

**Q14. How do you prevent Zip Slip, Zip Bombs, and malicious code execution on uploads?**  
`ZipSecurityValidator` checks `.zip` extension, ZIP magic bytes (`50 4B 03 04`), compressed upload limit (`25 MB`), max entry count (`5,000`), streaming uncompressed byte count (`100 MB`) and compression ratio (`100:1`), single-file limit (`2 MB`), symlink rejection, duplicate path rejection, and canonical `Path.normalize()` workspace containment (`!resolved.startsWith(workspaceRoot)`), deleting the temp workspace in a `finally` block. Neither Maven nor Python interpreters ever execute uploaded files.

**Q15. How is the internal Python FastAPI service secured against unauthorized direct calls (`SEC-1`)?**  
1. FastAPI binds by default to loopback (`127.0.0.1:8001`).
2. When `INTERNAL_API_TOKEN` is configured, all `/internal/*` routes require matching `X-Internal-Token` headers (`hmac.compare_digest`, HTTP `401` otherwise), while `/health` stays public for probes.
3. `ALLOW_WORKSPACE_PATH` defaults to `false` (`403 FORBIDDEN`); when enabled, paths are confined beneath `ALLOWED_WORKSPACE_ROOT`.
4. Setting `ENABLE_API_DOCS=false` disables `/docs`, `/redoc`, and `/openapi.json` (`404`).

---

### E. Testing, Evaluation Metrics & Honest Limitations

**Q16. Why didn't your Phase 11 accuracy benchmarks report `100%` everywhere?**  
Because `100%` across real static analysis usually signals omitted edge cases. We deliberately included negative static-boundary cases (`Class.forName` reflection in Java, `importlib.import_module` and unannotated local instance dispatch in Python, plus unused dead imports) in `java17-orders-bench` and `python-pep420-bench`. Measured combined Precision/Recall is **`92.00%`** (`depends_on`) and **`90.00%`** (`imports`), meeting our $\ge 90\%$ MVP acceptance target honestly.

**Q17. Explain one concrete False Positive and one False Negative observed in your benchmarks.**  
- **False Positive:** `CheckoutService.java` imports `UnusedHelper`, and `runner.py` imports `audit_stub`, without calling them at runtime; static AST extracts the import edge, flagging the file in Potential Impact Sets.
- **False Negative:** `CheckoutService.java` invokes `Class.forName("com.bench.service.LateFeeRule")`, and `runner.py` constructs an unannotated local `rule = pricing.DiscountRule()` before `rule.compute_total(amount)` (`Python calls` Recall `87.50%`), which deterministic AST parsing conservatively skips rather than guessing.

**Q18. Did you evaluate open-source repositories, and why or why not?**  
External GitHub repository downloads were skipped so the evaluation harness remains 100% deterministic and offline-reproducible (`docs/evaluation-plan.md` states this explicitly without fabricating external URLs or commit SHAs). Instead, we combined the 3 controlled polyglot fixtures, 4 committed multi-file Java/Python benchmarks, and 3 synthetic multi-tier scaling suites (`20`, `100`, `300` files).

**Q19. What is the status of human usability testing?**  
A structured 6-task protocol (`U1`–`U6`) and System Usability Scale (SUS) rubric are ready in `docs/evaluation-plan.md`, with human trial scores honestly marked **`Pending live participant session`** (`0` fabricated scores). Meanwhile, all 10 interactive end-to-end user flows are automatically verified in real headless Chrome via Playwright (`tests/e2e/codeatlas.e2e.spec.ts`).

**Q20. What bug did your Playwright E2E suite uncover during Phase 10?**  
While Playwright verified project switching on `ChangeImpactPage`, switching `activeProjectId` while a node from the previous project was selected fired a stale `GET /api/projects/{newId}/impact?nodeId={oldNode}` returning HTTP `404` before the new node catalog finished loading—just like `FE-1` on `ArchitectureMapPage`. Adding synchronous `scopedProjectId !== activeProjectId` state reset and an `isActiveProjectLoaded` check eliminated the race completely.

**Q21. What are the measured runtime and memory figures across repository sizes (`JB-1`)?**  
Measured over 3 repeats per tier after warmup on Windows 11 (`12` logical cores, `7.71 GB` RAM):
- **20 files (`94` nodes):** `329.35 ms` mean, `274.54 MB` combined RSS (`Java 198.64 + Python 75.90`).
- **100 files (`462` nodes):** `1,591.83 ms` mean, `282.46 MB` combined RSS.
- **300 files (`1,382` nodes, `2,230` edges):** `3,442.83 ms` mean (`4,158.74 ms` max), `365.27 MB` combined RSS (`Java 273.73 + Python 91.54`), `0%` failures.

**Q22. How would CodeAtlas scale if an organization uploaded a 5,000-file repository?**  
First, `MAX_ZIP_ENTRIES` (`5,000`) and synchronous `PYTHON_SERVICE_TIMEOUT_MS` (`30,000 ms`) protect local resources. Supporting massive monorepos cleanly requires migrating `POST /api/projects` to asynchronous job execution (`PENDING` $\to$ `RUNNING` $\to$ `COMPLETED` polling) backed by PostgreSQL rather than extending synchronous HTTP timeouts.

**Q23. Why not send source code directly to an LLM/AI instead of writing parsers and NetworkX code?**  
LLMs are non-deterministic, slow, costly, cannot guarantee exact source-line traceability on every node/edge, and raise privacy concerns when sending private codebases to external APIs. Deterministic AST parsers + NetworkX provide reproducible, testable ground truth (`126` automated checks/journeys), upon which any future opt-in AI explanation layer could safely sit.

**Q24. How is every team member's module tested independently and together?**  
Each stream owns dedicated unit tests (`JavaSourceParserTest`, `ZipSecurityValidatorTest`, `PythonAnalysisClientTest`, `test_python_ast_parser.py`, `test_graph_engine.py`, `test_fastapi_service.py`, `test_graph_schema.py`, and Vitest suites), plus live multi-service integration tests (`Phase4CEndToEndIntegrationTest`, `Phase4DVerificationIntegrationTest`) and full-stack Chrome browser E2E (`tests/e2e/codeatlas.e2e.spec.ts`).
