# CodeAtlas — Experimental Evaluation Plan & Recorded Results

> **Primary Reference:** `CodeAtlas_Final_Year_Project_Guide (1).pdf` (Sections 3, 14, 19)  
> **Rule:** Never report an accuracy or scaling number unless produced by a recorded experiment in a fixed, documented environment.  
> **Reproducible Harness:** [`tests/evaluation/run_evaluation.py`](../tests/evaluation/run_evaluation.py) · **Report Generator:** [`tests/evaluation/generate_report.py`](../tests/evaluation/generate_report.py) · **Latest Analysis Report & Charts:** [`docs/evaluation-results.md`](./evaluation-results.md)  
> **Ground Truth:** [`tests/evaluation/ground_truth.json`](../tests/evaluation/ground_truth.json) · **Raw JSON:** [`tests/evaluation/results.json`](../tests/evaluation/results.json) · **CSV Summary:** [`tests/evaluation/results.csv`](../tests/evaluation/results.csv) · **Historical NFR-2 Snapshot (`2026-11-30`):** [`tests/evaluation/historical/nfr2-2026-11-30/`](../tests/evaluation/historical/nfr2-2026-11-30/)

> [!NOTE]
> **Phase 8D–8E Refresh (`2026-12-01T08:13:36Z`, Seed `2026`):** The historical Phase 11 / NFR-2 record below (`2026-11-30T19:30:21Z`) is preserved verbatim alongside [`tests/evaluation/historical/nfr2-2026-11-30/`](../tests/evaluation/historical/nfr2-2026-11-30/). The full Phase 8D seeded run (including Phase 8B hop/tier/evidence-path validation, per-stage timings, and Phase 8C SHA-256 dataset manifests) and generated SVG charts live in [`docs/evaluation-results.md`](./evaluation-results.md).

---

## 1. Fixed Test Environment Record (NFR-2 Refresh — `2026-11-30T19:30:21Z`)

| Parameter | Recorded Value |
| :--- | :--- |
| **Execution Timestamp (UTC)** | `2026-11-30T19:30:21.139072+00:00` |
| **OS / Architecture** | `Windows-11-10.0.26300-SP0` (`AMD64`) |
| **CPU & RAM** | `12` logical cores, `7.71 GB` physical RAM |
| **Java / Maven Version** | Oracle JDK `23` (`java version "23" 2024-09-17`), Apache Maven `3.9.9` |
| **Python / FastAPI / NetworkX** | Python `3.14.10`, FastAPI `0.165.0`, NetworkX `3.7` |
| **Node / Frontend / Browser** | Node.js `v24.11.1`, Vite `6.0.11`, Google Chrome (`@playwright/test` `chrome` channel for E2E) |
| **Timeout Configuration** | `PYTHON_SERVICE_TIMEOUT_MS = 30000` (`java-backend/src/main/resources/application.properties`), `INTERNAL_API_TOKEN` enabled, `ENABLE_API_DOCS=false`, `ALLOW_WORKSPACE_PATH=false` |
| **Persistence Isolation** | Ephemeral SQLite DB (`%TEMP%\codeatlas-eval-runtime-<pid>\data\codeatlas-eval.db`) and temporary workspaces cleaned on exit |

### Reproduction Command
```powershell
$env:JAVA_HOME = "C:\Program Files\Java\jdk-23"
.\python-service\.venv\Scripts\python.exe .\tests\evaluation\run_evaluation.py --seed 2026
```
This single command starts an isolated Uvicorn (`127.0.0.1:18101`) + Spring Boot (`127.0.0.1:18180`) pair, generates synthetic scaling tiers deterministically from `--seed` (default `2026`), records full environment + dataset provenance manifests, executes all 7 benchmark repositories + 9 scaling trials (plus 1 warmup upload), writes [`tests/evaluation/results.json`](../tests/evaluation/results.json) and [`tests/evaluation/results.csv`](../tests/evaluation/results.csv), and cleans up ephemeral runtime files on exit.

### Reproducibility & Dataset Provenance Protocol (Phase 8C)
- **Deterministic Seed (`--seed`, default `2026`):** `run_evaluation.py` seeds `random.Random(seed)` when synthesizing scaling repositories so repeated runs with `--seed 2026` produce byte-identical synthetic files and identical `manifest_sha256` digests, while changing `--seed` alters the seeded constant factors while preserving structural topology and file counts.
- **Per-File & Aggregate SHA-256 Manifests:** For every committed and synthetic dataset, `build_dataset_manifest()` sorts included files lexicographically by POSIX relative path (excluding `.git`, `__pycache__`, `*.pyc`, `*.zip`, `*.tmp`, `results.json`, and `results.csv`), records each file's SHA-256 digest and byte size, and computes `manifest_sha256 = sha256(concat("<rel_path>:<file_sha256>\n"))`.
- **Recorded Provenance Fields:** `results.json` (`seed`, `host_environment`, `dataset_manifests`) and `results.csv` (`provenance` rows) record `seed`, `harness_version`, `git_commit` (`"unavailable"` if `.git` metadata is absent), `os`, `architecture`, `cpu_logical_cores`, `cpu_processor`, `ram_total_gb`, `java_version`, `python_version`, `fastapi_version`, `networkx_version`, plus per-dataset `dataset_id`, `source_dir`, `language`, `file_count`, `origin`, `license`, `purpose`, `purposes`, and `manifest_sha256`. Any unobtainable field is recorded verbatim as `"unavailable"` rather than estimated or guessed.

### Metric Definitions (Measured vs. Estimated vs. Pending)

- **Measured:** Directly recorded per run by [`run_evaluation.py`](../tests/evaluation/run_evaluation.py) via HTTP multipart uploads, REST JSON/CSV API responses, and Win32 `GetProcessMemoryInfo` (`WorkingSetSize` / `PeakWorkingSetSize` summed over the Java JVM and Python Uvicorn process trees):
  1. *Analysis success rate*: fraction of upload+analysis executions returning HTTP `200`/`201` with `status == "COMPLETED"`.
  2. *Analysis duration*: wall-clock `POST /api/projects` end-to-end latency in `ms`, plus query latencies on `/graph`, `/metrics`, `/impact`, and `/report`.
  3. *Repository size & source-file count*: ZIP bytes, uncompressed bytes, Java `.java` count, Python `.py` count, total file count, and total source LOC.
  4. *Graph node & edge counts*: persisted graph node counts (`project`, `package`, `module`, `file`, `class`, `interface`, `function`, `method`) and edge counts (`contains`, `imports`, `inherits`, `implements`, `calls`, `depends_on`).
  5. *Import/dependency resolution coverage*: extracted `imports` edge count vs. `UNRESOLVED_IMPORT`, `EXTERNAL_IMPORT`, and `UNRESOLVED_CALL` diagnostics from `GET /api/projects/{id}/report?format=json`, alongside Precision/Recall/F1 against manually labeled behavioral ground truth.
  6. *Cycle detection*: Tarjan SCC Precision/Recall/F1 across acyclic, mutual-2, transitive-3, polyglot multi-SCC, and symbol `calls` cases.
  7. *Change-impact behavior*: bounded Reverse-BFS Potential Impact Set Precision/Recall/F1 over `1..6` hops.
  8. *Structural metric generation*: pass rate of `GET /api/projects/{id}/metrics?edgeKind=...` across all 5 edge kinds (`depends_on`, `imports`, `calls`, `inherits`, `implements`) verifying schema validity, entity granularity alignment, and `total_degree == in_degree + out_degree`.
  9. *Export correctness*: pass rate of `GET /api/projects/{id}/report?format=json` and `?format=csv` verifying schema completeness and exact row parity (`NODE_METRIC` rows and non-`contains` `EDGE` rows).
  10. *Memory usage*: Peak RSS (MB) per runtime tier across JVM and Python process trees.
- **Estimated:** Linear throughput extrapolations beyond the largest tested tier (`300` files / `3,953` LOC) in Section 3.6.
- **Pending:** Live human participant usability trials (`Section 5`) and external OSS repository clones (`Section 2`).

---

## 2. Evaluation Datasets

> **External Open-Source Repository Policy:** External GitHub repository downloads were **skipped** for offline reproducibility and to avoid unpinned external mutations. No external URLs or commit hashes are fabricated. Instead, all 3 controlled polyglot fixtures and 4 inspectable, committed multi-file Java/Python benchmark repositories (explicitly incorporating modern Java 17 constructs, PEP 420 namespace layouts, diamond DAGs, 3-node cycles, and deliberate static-analysis boundaries) plus 3 synthetic multi-tier scaling suites are evaluated end-to-end against live Spring Boot + FastAPI + SQLite.

| Dataset Name | Purpose | Origin & License | Location / Source | File Count (Java / Py) | LOC | Ground Truth Method |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `java-sample-mini` | `accuracy` (`accuracy`, `cycle`, `impact`) | Project-owned (`Project-owned / Internal`) | [`sample-repositories/java-sample-mini`](../sample-repositories/java-sample-mini) | `5` (`5 / 0`) | `78` | 100% manually labeled (`expected-graph.json` & `expected-analysis.json`) |
| `java17-orders-bench` | `accuracy` (`accuracy`, `impact`) | Project-owned (`Project-owned / Internal`) | [`tests/evaluation/benchmarks/java17-orders-bench`](../tests/evaluation/benchmarks/java17-orders-bench) | `8` (`8 / 0`) | `78` | 100% manually labeled (`enum`, `record`, `@interface`, `import static`, `Class.forName` FN, unused import FP) |
| `python-sample-mini` | `accuracy` (`accuracy`, `cycle`, `impact`) | Project-owned (`Project-owned / Internal`) | [`sample-repositories/python-sample-mini`](../sample-repositories/python-sample-mini) | `5` (`0 / 5`) | `40` | 100% manually labeled (`expected-graph.json` & `expected-analysis.json`) |
| `python-pep420-bench` | `accuracy` (`accuracy`, `impact`) | Project-owned (`Project-owned / Internal`) | [`tests/evaluation/benchmarks/python-pep420-bench`](../tests/evaluation/benchmarks/python-pep420-bench) | `5` (`0 / 5`) | `30` | 100% manually labeled (PEP 420 `src/` layout, `importlib` FN, unannotated local call FN, dead import FP) |
| `mixed-polyglot-mini` | `accuracy` (`accuracy`, `cycle`, `impact`) | Project-owned (`Project-owned / Internal`) | [`sample-repositories/mixed-polyglot-mini`](../sample-repositories/mixed-polyglot-mini) | `7` (`3 / 4`) | `76` | 100% manually labeled (`expected-graph.json` & `expected-analysis.json`) |
| `cycle-suite-bench` | `cycle` | Project-owned (`Project-owned / Internal`) | [`tests/evaluation/benchmarks/cycle-suite-bench`](../tests/evaluation/benchmarks/cycle-suite-bench) | `5` (`5 / 0`) | `42` | 100% manually labeled (3-node file cycle + 2-method `calls` cycle) |
| `acyclic-dag-mini` | `cycle` | Project-owned (`Project-owned / Internal`) | [`tests/evaluation/benchmarks/acyclic-dag-mini`](../tests/evaluation/benchmarks/acyclic-dag-mini) | `4` (`4 / 0`) | `32` | 100% manually labeled (diamond DAG verifying 0 false cycle positives) |
| `scale-small` / `scale-medium` / `scale-larger` (`Small` / `Medium` / `Larger`) | `scalability-only` | Deterministic generator (`seed=2026`, `Project-owned / Internal`) | Generated deterministically by [`run_evaluation.py`](../tests/evaluation/run_evaluation.py) | `20` (`10/10`), `100` (`50/50`), `300` (`150/150`) | `257` / `1,313` / `3,953` | Programmatically seeded packages, inheritance, calls, and cycles across 3 repeats after warmup (**never used for accuracy precision/recall claims**) |

---

## 3. Recorded Metrics & Benchmark Results

### 3.0 Analysis Success Rate, Repository Sizes, Graph Counts & Resolution Coverage

- **Analysis Success Rate (Measured):** **`7 / 7`** benchmark repositories (`100.0%`), **`9 / 9`** multi-tier scaling runs (`100.0%`), **`16 / 16` overall (`100.0%`)**.

| Dataset ID | Files (`J / P`) | LOC | ZIP Size | Analysis Time | Nodes / Edges Extracted | Diagnostics (`warnings`) | Internal Import Resolution Coverage |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- | :---: |
| `java-sample-mini` | `5` (`5 / 0`) | `78` | `1,770 B` | `458.05 ms` | `26` / `41` (`4` imports, `5` calls) | `0` | `100.0%` (`0` unresolved) |
| `java17-orders-bench` | `8` (`8 / 0`) | `78` | `2,569 B` | `156.36 ms` | `28` / `44` (`5` imports, `3` calls) | `0` | `100.0%` (`0` unresolved) |
| `python-sample-mini` | `5` (`0 / 5`) | `40` | `1,118 B` | `110.70 ms` | `22` / `35` (`4` imports, `5` calls) | `2` (`UNRESOLVED_CALL: 2`) | `100.0%` (`0` unresolved) |
| `python-pep420-bench` | `5` (`0 / 5`) | `30` | `1,298 B` | `117.39 ms` | `22` / `30` (`3` imports, `2` calls) | `1` (`UNRESOLVED_CALL: 1`) | `100.0%` (`0` unresolved) |
| `mixed-polyglot-mini` | `7` (`3 / 4`) | `76` | `2,086 B` | `165.74 ms` | `32` / `50` (`4` imports, `7` calls) | `0` | `100.0%` (`0` unresolved) |
| `acyclic-dag-mini` | `4` (`4 / 0`) | `32` | `980 B` | `104.07 ms` | `14` / `21` (`0` imports, `4` calls) | `0` | `100.0%` (`0` unresolved) |
| `cycle-suite-bench` | `5` (`5 / 0`) | `42` | `1,194 B` | `111.73 ms` | `18` / `27` (`0` imports, `5` calls) | `0` | `100.0%` (`0` unresolved) |

### 3.1 Extraction Accuracy (Target: $\ge 90\%$ Precision on Labeled Import / Dependency Edges)

Ground truth compares CodeAtlas's extracted `imports`, `inherits`/`implements`, `calls`, and normalized `depends_on` edges against active behavioral program dependencies so static-analysis limitations (`Class.forName`, `importlib.import_module`, unused dead imports, unannotated local variable receiver methods) appear honestly as false negatives and false positives.

| Dataset Scope | Edge Kind | TP | FP | FN | Precision | Recall | F1 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Java** (`java-sample-mini` + `java17-orders-bench`) | `imports` | 8 | 1 | 1 | `0.8889` (`88.89%`) | `0.8889` (`88.89%`) | `0.8889` |
| **Java** (`java-sample-mini` + `java17-orders-bench`) | `inherits` / `implements` | 4 | 0 | 0 | `1.0000` (`100.0%`) | `1.0000` (`100.0%`) | `1.0000` |
| **Java** (`java-sample-mini` + `java17-orders-bench`) | `calls` | 8 | 0 | 0 | `1.0000` (`100.0%`) | `1.0000` (`100.0%`) | `1.0000` |
| **Java** (`java-sample-mini` + `java17-orders-bench`) | `depends_on` | 11 | 1 | 1 | `0.9167` (`91.67%`) | `0.9167` (`91.67%`) | `0.9167` |
| **Python** (`python-sample-mini` + `python-pep420-bench`) | `imports` | 6 | 1 | 1 | `0.8571` (`85.71%`) | `0.8571` (`85.71%`) | `0.8571` |
| **Python** (`python-sample-mini` + `python-pep420-bench`) | `inherits` | 2 | 0 | 0 | `1.0000` (`100.0%`) | `1.0000` (`100.0%`) | `1.0000` |
| **Python** (`python-sample-mini` + `python-pep420-bench`) | `calls` | 7 | 0 | 1 | `1.0000` (`100.0%`) | `0.8750` (`87.50%`) | `0.9333` |
| **Python** (`python-sample-mini` + `python-pep420-bench`) | `depends_on` | 6 | 1 | 1 | `0.8571` (`85.71%`) | `0.8571` (`85.71%`) | `0.8571` |
| **Mixed** (`mixed-polyglot-mini`) | `imports` | 4 | 0 | 0 | `1.0000` (`100.0%`) | `1.0000` (`100.0%`) | `1.0000` |
| **Mixed** (`mixed-polyglot-mini`) | `inherits` / `implements` | 2 | 0 | 0 | `1.0000` (`100.0%`) | `1.0000` (`100.0%`) | `1.0000` |
| **Mixed** (`mixed-polyglot-mini`) | `calls` | 7 | 0 | 0 | `1.0000` (`100.0%`) | `1.0000` (`100.0%`) | `1.0000` |
| **Mixed** (`mixed-polyglot-mini`) | `depends_on` | 6 | 0 | 0 | `1.0000` (`100.0%`) | `1.0000` (`100.0%`) | `1.0000` |
| **Combined Aggregate (`imports`)** | `imports` | **18** | **2** | **2** | **`0.9000` (`90.00%`)** | **`0.9000` (`90.00%`)** | **`0.9000`** |
| **Combined Aggregate (`depends_on`)** | `depends_on` | **23** | **2** | **2** | **`0.9200` (`92.00%`)** | **`0.9200` (`92.00%`)** | **`0.9200`** |

- **Target Check:** Combined normalized dependency (`depends_on`) precision is **`92.00%`** and combined `imports` precision is **`90.00%`**, meeting the $\ge 90\%$ MVP acceptance criterion even with deliberate reflective, `importlib`, and unused-import stress cases included.

### 3.2 Cycle Detection Verification (Tarjan SCC)

Queried via live `GET /api/projects/{id}/metrics?edgeKind=...` against Spring Boot + FastAPI NetworkX engine:

| Case ID | Edge Basis | Expected Cycles | Detected Cycles | TP / FP / FN | Precision / Recall / F1 | Sample Path Verified |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `acyclic-diamond-dag` | `depends_on` | 0 | 0 | `0 / 0 / 0` | `1.0 / 1.0 / 1.0` | N/A (`0` false positives on diamond convergence) |
| `java-2node-mutual-cycle` | `depends_on` | 1 | 1 | `1 / 0 / 0` | `1.0 / 1.0 / 1.0` | `BillingService.java -> OrderService.java -> BillingService.java` |
| `python-2node-mutual-cycle` | `depends_on` | 1 | 1 | `1 / 0 / 0` | `1.0 / 1.0 / 1.0` | `app/audit.py -> app/auth.py -> app/audit.py` |
| `mixed-multi-scc-cycles` | `depends_on` | 2 | 2 | `2 / 0 / 0` | `1.0 / 1.0 / 1.0` | `MetricsHelper <-> TaskRouter`; `notifier.py <-> task_runner.py` |
| `java-3node-transitive-file-cycles` | `depends_on` | 2 | 2 | `2 / 0 / 0` | `1.0 / 1.0 / 1.0` | `StepA -> StepB -> StepC -> StepA`; `Ping <-> Pong` |
| `java-symbol-level-call-cycles` | `calls` | 2 | 2 | `2 / 0 / 0` | `1.0 / 1.0 / 1.0` | `StepA.run(0) -> StepB.next(0) -> StepC.finish(0) -> StepA.run(0)`; `Ping.ping(1) <-> Pong.pong(1)` |
| **Aggregate (6 Cases, 8 SCCs)** | `depends_on` + `calls` | **8** | **8** | **`8 / 0 / 0`** | **`1.0000 / 1.0000 / 1.0000`** | **Exact 100% SCC & path parity** |

### 3.3 Change-Impact Analysis Evaluation (Reverse-BFS Potential Impact Set)

| Case ID & Target Node | Max Hops | Expected | Predicted | TP / FP / FN | Precision | Recall | F1 | Concrete Notes on Missed / Extra Nodes |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `java-identifiable-hop1` (`Identifiable.java`) | 1 | 1 | 1 | `1 / 0 / 0` | `1.0000` | `1.0000` | `1.0000` | Direct `BaseEntity.java` implementer |
| `java-identifiable-hop2` (`Identifiable.java`) | 2 | 2 | 2 | `2 / 0 / 0` | `1.0000` | `1.0000` | `1.0000` | Reaches `BaseEntity.java`, `OrderService.java` |
| `java-identifiable-hop3` (`Identifiable.java`) | 3 | 4 | 4 | `4 / 0 / 0` | `1.0000` | `1.0000` | `1.0000` | Reaches full `java-sample-mini` cascade |
| `python-models-hop2` (`app/models.py`) | 2 | 3 | 3 | `3 / 0 / 0` | `1.0000` | `1.0000` | `1.0000` | Reaches `auth.py`, `audit.py`, `routes.py` |
| `mixed-basetask-hop6` (`BaseTask.java`) | 6 | 2 | 2 | `2 / 0 / 0` | `1.0000` | `1.0000` | `1.0000` | Reaches `TaskRouter`, `MetricsHelper`; cross-language IPC edges out of AST scope |
| `java17-reflection-boundary-hop3` (`LateFeeRule.java`) | 3 | 1 | 0 | `0 / 0 / 1` | `0.0000` | `0.0000` | `0.0000` | **Honest FN:** Missed `CheckoutService.java` loading `LateFeeRule` via `Class.forName(...)` |
| `python-pep420-unused-import-fp-hop3` (`audit_stub.py`) | 3 | 0 | 1 | `0 / 1 / 0` | `0.0000` | `0.0000` | `0.0000` | **Honest FP:** Unused import in `runner.py` flagged conservatively as potential dependent |
| `python-pep420-importlib-fn-hop3` (`dynamic_plugin.py`) | 3 | 1 | 0 | `0 / 0 / 1` | `0.0000` | `0.0000` | `0.0000` | **Honest FN:** Missed `runner.py` loading plugin via `importlib.import_module(...)` |
| **Aggregate (8 Scenarios)** | `1..6` | **14** | **13** | **`12 / 1 / 2`** | **`0.9231` (`92.31%`)** | **`0.8571` (`85.71%`)** | **`0.8889`** | **Overall Potential Impact Set P/R/F1** |

### 3.4 Structural Metric Generation Verification (`INT-1` Multi-Granularity)

Queried `GET /api/projects/{id}/metrics?edgeKind=...&limit=500` across all 7 benchmark repositories and all 5 supported edge kinds (`35 / 35` checks passed = **`100.0%`**; verified allowed node granularities per `edgeKind` and `total_degree == in_degree + out_degree`):

| Edge Basis | Expected Entity Granularities | Nodes Evaluated (7-Repo Sum) | Directed Edges Evaluated | Cycles Detected | Granularity & Degree Invariant Checks |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `depends_on` | `file`, `module` | `39` | `34` | `6` | `7 / 7` (`100.0%`) |
| `imports` | `file`, `module`, `package`, `class`, `interface`, `function` | `110` | `20` | `0` | `7 / 7` (`100.0%`) |
| `calls` | `function`, `method` | `55` | `31` | `2` | `7 / 7` (`100.0%`) |
| `inherits` | `class`, `interface` | `31` | `5` | `0` | `7 / 7` (`100.0%`) |
| `implements` | `class`, `interface` | `31` | `3` | `0` | `7 / 7` (`100.0%`) |
| **Total** | **5 Edge Bases** | **266** | **93** | **8** | **`35 / 35` (`100.0%`)** |

### 3.5 JSON & CSV Report Export Verification

Queried `GET /api/projects/{id}/report?format=json` and `?format=csv` across all 7 benchmark repositories (**`7 / 7` passed = `100.0%`**):
- Every JSON export returned HTTP `200`, `status == "COMPLETED"`, all 11 required top-level fields (`schema_version`, `project_id`, `run_id`, `project_name`, `status`, `summary`, `cycles`, `node_metrics`, `nodes`, `edges`, `diagnostics`), and `9,033–22,476 B` payloads in `6.75–15.73 ms`.
- Every CSV export returned HTTP `200`, exact 12-column header parity, exact `NODE_METRIC` row counts (`4–8` rows matching JSON `node_metrics`), exact non-`contains` `EDGE` row counts (`8–19` rows matching JSON `edges`), and `1,450–4,102 B` payloads in `4.62–20.41 ms`.

### 3.6 Performance, Memory & Repository Scaling Benchmark (`JB-1`)

Measured across **3 repeated full-pipeline trials per tier** after 1 warmup upload (`POST /api/projects` → ZIP security validation → JavaParser + FastAPI AST/NetworkX → SQLite persistence), plus live query latencies:

| Tier | Files (`J / P`) | LOC | ZIP / Uncomp. (KB) | Nodes / Edges / Cycles | Upload+Analyze Mean (Min–Max ms) | Query Means (`graph` / `metrics` / `calls-scc` / `impact` ms) | Peak RSS (`Java` + `Python` MB) | Failures (`0..3`) | Timeout Headroom (`30,000 ms`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Small** | `20` (`10 / 10`) | `257` | `6.06 / 5.70` | `94 / 144 / 2` | **`249.21 ms`** (`245.50–251.22`) | `13.57 / 11.17 / 66.94 / 60.84` | `197.53 + 75.84 = 273.37 MB` | `0 / 3` (`0.0%`) | `99.16%` |
| **Medium** | `100` (`50 / 50`) | `1,313` | `30.79 / 29.62` | `462 / 740 / 10` | **`839.33 ms`** (`792.51–911.48`) | `11.66 / 12.94 / 189.73 / 182.20` | `199.08 + 80.44 = 279.52 MB` | `0 / 3` (`0.0%`) | `96.96%` |
| **Larger** | `300` (`150 / 150`) | `3,953` | `93.29 / 89.86` | `1,382 / 2,230 / 30` | **`2,222.86 ms`** (`2,048.95–2,505.34`) | `23.33 / 14.70 / 522.04 / 510.19` | `250.18 + 91.69 = 341.87 MB` | `0 / 3` (`0.0%`) | `91.65%` |

#### `JB-1` Synchronous Orchestration Trade-off & Safe Capacity Assessment
- `POST /api/projects` remains intentionally synchronous (Architecture Decision `JB-1`, Guide Section 6), executing ZIP validation, JavaParser, FastAPI `/internal/analyze`, and SQLite transaction commit inside a single HTTP request governed by `PYTHON_SERVICE_TIMEOUT_MS = 30000 ms`.
- **Empirical Finding (Measured):** At **300 files (1,382 nodes, 2,230 edges)**, worst-case total upload + analysis + SQLite commit latency measured **`2,505.34 ms`** (**`91.65%` headroom** under `30,000 ms`), with **`0.0%` failures** and combined RSS under **`342 MB`**. Default `PYTHON_SERVICE_TIMEOUT_MS = 30000 ms` was therefore preserved unchanged.
- **Estimated Ceiling (Extrapolated — Not Measured Directly):** Extrapolating linearly from `~7.4–8.4 ms/file` observed across 100–300 files on this fixture grammar, synchronous requests stay well under `30,000 ms` up to **~500–1,000 source files** under light/moderate AST complexity. Multi-thousand-file monorepos (`> 1,500–2,000` files, dense call graphs, or archives exceeding `MAX_ZIP_ENTRIES = 5000`) remain candidates for future asynchronous job queuing (`PENDING` → `RUNNING` → `COMPLETED` polling).

---

## 4. Documented False Positives, False Negatives & Limitations

Every error mode below was **directly observed** in [`tests/evaluation/results.json`](../tests/evaluation/results.json):

1. **False Negative — Java Reflection (`Class.forName`):**
   - Observed in `java17-orders-bench`: `CheckoutService.java` invokes `Class.forName("com.bench.service.LateFeeRule")`. Neither `imports`, `depends_on`, nor 3-hop Change Impact predicted `CheckoutService.java` as dependent on `LateFeeRule.java`.
2. **False Negative — Python Dynamic Imports (`importlib.import_module`):**
   - Observed in `python-pep420-bench`: `src/shop/orders/runner.py` loads `"shop.common.dynamic_plugin"` dynamically via `importlib.import_module(...)`. Static AST parsing cannot resolve runtime string module loading without unsafe execution.
3. **False Negative — Python Unannotated Local Object Method Dispatch:**
   - Observed in `python-pep420-bench`: inside `runner.py::process_order`, `rule = pricing.DiscountRule()` constructs an unannotated local variable; calling `rule.compute_total(amount)` fell outside Python AST's deterministic call resolver (`calls` recall `87.50%`), whereas the constructor instantiation (`DiscountRule`) and file-level `depends_on` edge (`runner.py -> pricing.py`) were both captured cleanly.
4. **False Negative — Cross-Language IPC / Process Boundaries:**
   - Observed in `mixed-polyglot-mini`: intra-Java and intra-Python subgraphs are extracted at 100% precision/recall within language trees, whereas implicit runtime communication across HTTP/queues between Java gateway and Python workers lies outside static AST visibility.
5. **Conservative False Positive — Unused / Dead Imports:**
   - Observed in `java17-orders-bench` (`CheckoutService.java -> UnusedHelper.java`) and `python-pep420-bench` (`runner.py -> audit_stub.py`): statically imported symbols that are never invoked at runtime still produce `imports` and `depends_on` edges, conservatively surfacing the importing file in Change Impact as a *potential* dependent.
6. **Java `new ClassName().method()` Inline Chains Without Typed Variables:**
   - Observed during initial benchmark construction: `JavaRelationshipExtractor` skips heuristic resolution when a method call's receiver is an untyped temporary `ObjectCreationExpr` fallback (`new StepB().next()`) if SymbolSolver cannot resolve an arbitrary directory layout; declaring a typed reference (`StepB nextStep = new StepB(); nextStep.next();`) resolves deterministically.

---

## 5. Task-Based Usability Evaluation Protocol (Live Participant Trials Pending)

> **Status:** **`Pending live participant session`** (`0` participant sessions executed to date; no simulated names, completion times, or survey numbers have been fabricated).  
> **Ready-to-Use Materials:** [`docs/usability-test-protocol.md`](./usability-test-protocol.md) · [`docs/usability-participant-response-template.md`](./usability-participant-response-template.md) · [`docs/usability-facilitator-checklist.md`](./usability-facilitator-checklist.md) · [`docs/usability-results.md`](./usability-results.md)  
> **Separation Rule:** Automated Playwright browser journeys verify functional UI behavior only and are strictly separated from [`docs/usability-results.md`](./usability-results.md).

### 5.1 Standardized Unassisted Task Protocol (`N = 3–5` Target Evaluators)

| Task ID | Task Instruction Given to Evaluator | Completion Criteria | Max Expected Time |
| :--- | :--- | :--- | :---: |
| **U1 — Repository Upload** | Upload a provided sample `.zip` archive (`mixed-polyglot-mini.zip`) and open its project details. | Project reaches `COMPLETED` with Java & Python counts visible | `90 s` |
| **U2 — Architecture Map & Filters** | Open Architecture Map, filter to `Java Only` then back to `All`, search for a node, and inspect its incoming/outgoing coordinates. | `NodeInspectorPanel` displays file path, line range, and coupling counts | `120 s` |
| **U3 — Cycle Identification** | Navigate to Dependency Analysis, locate an intentional circular dependency, and highlight it on the Architecture Map. | Evaluator identifies both files forming at least 1 SCC cycle | `120 s` |
| **U4 — Change-Impact Trace** | Navigate to Change Impact, select `Identifiable.java` (or `BaseTask.java`), set `Max Hops = 2`, and inspect 1 dependency evidence path. | Correct hop count read aloud + disclaimer ("Potential Impact Set") noted | `120 s` |
| **U5 — Symbol-Level Coupling Metrics** | Open Code Metrics and switch `Edge Basis` from `depends_on` to `calls` or `implements`. | Evaluator identifies the highest-degree node under the chosen edge basis | `90 s` |
| **U6 — Portable Export** | Open Reports and export both `.json` and `.csv` reports. | Both files downloaded locally without developer assistance | `60 s` |

### 5.2 Measurement & System Usability Scale (SUS) Template (Unpopulated)

| Participant ID | Role / Background | Tasks Completed (`0..6`) | Self-Corrections / Errors | Total Time-on-Task (s) | SUS Score (`0..100`) | Qualitative Notes |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `P-01..P-05` | *Pending live participant session* | `—` | `—` | `—` | `—` | Record verbatim feedback after live user trials |
