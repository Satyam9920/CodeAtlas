# CodeAtlas — Phase 8 Reproducible Evaluation Results & Analysis

> **Source Evaluation JSON:** [`results.json`](../tests/evaluation/results.json)  
> **Execution Timestamp (UTC):** `2026-12-01T08:13:36.363488+00:00` · **Seed:** `2026` · **Harness Version:** `1.2.0` · **Git Commit:** `unavailable`  
> **Regenerate Command:** `.\python-service\.venv\Scripts\python.exe .\tests\evaluation\generate_report.py`

---

## 1. Executive Summary

| Evaluation Dimension | Measured Outcome | Dataset Scope & Conditions |
| :--- | :--- | :--- |
| **Analysis Completion Rate** | `16 / 16` (`100.00%`) | `7/7` committed benchmarks + `9/9` synthetic scaling trials |
| **Extraction (`depends_on` / `imports`)** | `depends_on` F1 = `0.9200` (P=`0.9200`, R=`0.9200`); `imports` F1 = `0.9000` | 5 accuracy datasets (`java`, `python`, `mixed`), manually labeled ground truth |
| **Cycle Detection (Tarjan SCC)** | TP=`8`, FP=`0`, FN=`0`, F1 = `1.0000` | 6 benchmark cases across `depends_on` and symbol `calls` (`0` false positives on acyclic diamond DAG) |
| **Change Impact (Reverse BFS)** | P=`0.9231`, R=`0.8571`, F1=`0.8889`; Hop=`12`, Tier=`12`, Evidence Paths=`12` (`0` invalid/missing) | 8 labeled scenarios across `1..6` hops (includes reflection, `importlib`, and unused-import edge boundaries) |
| **Structural Metrics & Exports** | Metrics: `35/35` (`100.00%`); Exports: `7/7` (`100.00%`) | All 7 committed datasets across 5 edge granularities & JSON/CSV export parity |
| **Human Usability Evaluation** | **`PENDING`** (`Pending live participant session (0 trials conducted; no synthetic participant scores fabricated)`) | Ready-to-run protocol/templates prepared in `docs/usability-*.md`; `0` synthetic human responses fabricated |

## 2. Execution Environment & Dataset Provenance

### 2.1 Recorded Host Environment

| Parameter | Value |
| :--- | :--- |
| **Execution Seed** | `2026` |
| **Harness Version** | `1.2.0` |
| **Git Commit** | `unavailable` |
| **OS** | `Windows-11-10.0.26300-SP0` |
| **Architecture** | `AMD64` |
| **Logical CPU Cores** | `12` |
| **Processor** | `Intel64 Family 6 Model 154 Stepping 3, GenuineIntel` |
| **Total Physical RAM (GB)** | `7.71` |
| **Java Version** | `java version "23" 2024-09-17` |
| **Python Version** | `3.14.10` |
| **FastAPI Version** | `0.165.0` |
| **NetworkX Version** | `3.7` |
| **Python Service Timeout (ms)** | `30000` |

### 2.2 Dataset Manifests (Committed Benchmarks vs. `scalability-only` Synthetic Tiers)

Every dataset entry records its verified file count, declared evaluation role (`purpose`), origin/license, and deterministic aggregate `manifest_sha256` computed over lexicographically sorted relative POSIX file SHA-256 checksums.

| Dataset ID | Purpose(s) | Language | Files | Origin | License | Aggregate `manifest_sha256` (Prefix) |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| `java-sample-mini` | `accuracy, cycle, impact` | `java` | `5` | Project-owned controlled fixture repository | `Project-owned / Internal` | `dcf47fdc2ae834aa...` |
| `java17-orders-bench` | `accuracy, impact` | `java` | `8` | Project-owned curated Java 17 benchmark repository | `Project-owned / Internal` | `aa7213e90f1c9dd5...` |
| `python-sample-mini` | `accuracy, cycle, impact` | `python` | `5` | Project-owned controlled fixture repository | `Project-owned / Internal` | `a742fd1f55bb72d7...` |
| `python-pep420-bench` | `accuracy, impact` | `python` | `5` | Project-owned curated Python PEP 420 benchmark repository | `Project-owned / Internal` | `cbb8c4557a1334d4...` |
| `mixed-polyglot-mini` | `accuracy, cycle, impact` | `java+python` | `7` | Project-owned controlled polyglot fixture repository | `Project-owned / Internal` | `e312226f6f29fe23...` |
| `acyclic-dag-mini` | `cycle` | `java` | `4` | Project-owned acyclic diamond DAG control benchmark | `Project-owned / Internal` | `a9ca9d12ba1fdca2...` |
| `cycle-suite-bench` | `cycle` | `java` | `5` | Project-owned cycle diversity benchmark (file + calls SCCs) | `Project-owned / Internal` | `b379ac62f0a47d67...` |
| `scale-small` | `scalability-only` | `java+python` | `20` | Project-owned synthetic scaling generator | `Project-owned / Internal` | `a1e815f8794004c7...` |
| `scale-medium` | `scalability-only` | `java+python` | `100` | Project-owned synthetic scaling generator | `Project-owned / Internal` | `f9690909d6298f5e...` |
| `scale-larger` | `scalability-only` | `java+python` | `300` | Project-owned synthetic scaling generator | `Project-owned / Internal` | `b467867d8c12a529...` |

## 3. Benchmark Repository Inventory & Stage Timings

| Dataset ID | Purpose | Files (`J/P`) | LOC | Analysis (ms) | Java Parse (ms) | Python Parse (ms) | Graph Build (ms) | Python RPC Total (ms) | Persistence (ms) | Nodes / Edges | Warnings | Import Cov. |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :---: |
| `java-sample-mini` | `accuracy` | `5` (`5/0`) | `78` | `683.07` | `347.88` | `0.00` | `54.21` | `124.64` | `26.27` | `26 / 41` | `0` | `100.00%` |
| `java17-orders-bench` | `accuracy` | `8` (`8/0`) | `78` | `173.15` | `68.24` | `0.00` | `46.15` | `56.93` | `5.30` | `28 / 44` | `0` | `100.00%` |
| `python-sample-mini` | `accuracy` | `5` (`0/5`) | `40` | `118.46` | `0.00` | `31.03` | `41.57` | `82.65` | `2.27` | `22 / 35` | `UNRESOLVED_CALL:2` | `100.00%` |
| `python-pep420-bench` | `accuracy` | `5` (`0/5`) | `30` | `176.60` | `0.00` | `87.01` | `41.95` | `141.24` | `3.58` | `22 / 30` | `UNRESOLVED_CALL:1` | `100.00%` |
| `mixed-polyglot-mini` | `accuracy` | `7` (`3/4`) | `76` | `148.44` | `15.86` | `20.02` | `63.00` | `90.84` | `3.10` | `32 / 50` | `0` | `100.00%` |
| `acyclic-dag-mini` | `cycle` | `4` (`4/0`) | `32` | `97.58` | `16.61` | `0.00` | `37.94` | `44.37` | `3.24` | `14 / 21` | `0` | `100.00%` |
| `cycle-suite-bench` | `cycle` | `5` (`5/0`) | `42` | `113.30` | `25.65` | `0.00` | `38.72` | `49.29` | `2.77` | `18 / 27` | `0` | `100.00%` |

## 4. Extraction Accuracy Results

![Extraction Accuracy Chart](../tests/evaluation/generated/extraction_accuracy.svg)

### 4.1 Summary by Language Scope & Edge Kind

| Scope | Edge Kind | TP | FP | FN | Precision | Recall | F1 Score |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `java` | `calls` | `8` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` |
| `java` | `depends_on` | `11` | `1` | `1` | `0.9167` | `0.9167` | `0.9167` |
| `java` | `imports` | `8` | `1` | `1` | `0.8889` | `0.8889` | `0.8889` |
| `java` | `inherits_implements` | `4` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` |
| `mixed` | `calls` | `7` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` |
| `mixed` | `depends_on` | `6` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` |
| `mixed` | `imports` | `4` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` |
| `mixed` | `inherits_implements` | `2` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` |
| `python` | `calls` | `7` | `0` | `1` | `1.0000` | `0.8750` | `0.9333` |
| `python` | `depends_on` | `6` | `1` | `1` | `0.8571` | `0.8571` | `0.8571` |
| `python` | `imports` | `6` | `1` | `1` | `0.8571` | `0.8571` | `0.8571` |
| `python` | `inherits_implements` | `2` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` |

### 4.2 Per-Dataset Extraction Breakdown

| Dataset ID | Group | Edge Bucket | TP | FP | FN | Precision | Recall | F1 | Recorded Mismatches (FP / FN) |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `java-sample-mini` | `java` | `imports` | `4` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `java-sample-mini` | `java` | `inherits_implements` | `2` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `java-sample-mini` | `java` | `calls` | `5` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `java-sample-mini` | `java` | `depends_on` | `5` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `java17-orders-bench` | `java` | `imports` | `4` | `1` | `1` | `0.8000` | `0.8000` | `0.8000` | FP: src/main/java/com/bench/service/CheckoutService.java -> src/main/java/com/bench/service/UnusedHelper.java::UnusedHelper; FN: src/main/java/com/bench/service/CheckoutService.java -> src/main/java/com/bench/service/LateFeeRule.java::LateFeeRule |
| `java17-orders-bench` | `java` | `inherits_implements` | `2` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `java17-orders-bench` | `java` | `calls` | `3` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `java17-orders-bench` | `java` | `depends_on` | `6` | `1` | `1` | `0.8571` | `0.8571` | `0.8571` | FP: src/main/java/com/bench/service/CheckoutService.java -> src/main/java/com/bench/service/UnusedHelper.java; FN: src/main/java/com/bench/service/CheckoutService.java -> src/main/java/com/bench/service/LateFeeRule.java |
| `python-sample-mini` | `python` | `imports` | `4` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `python-sample-mini` | `python` | `inherits_implements` | `1` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `python-sample-mini` | `python` | `calls` | `5` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `python-sample-mini` | `python` | `depends_on` | `4` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `python-pep420-bench` | `python` | `imports` | `2` | `1` | `1` | `0.6667` | `0.6667` | `0.6667` | FP: src/shop/orders/runner.py -> src/shop/common/audit_stub.py; FN: src/shop/orders/runner.py -> src/shop/common/dynamic_plugin.py |
| `python-pep420-bench` | `python` | `inherits_implements` | `1` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `python-pep420-bench` | `python` | `calls` | `2` | `0` | `1` | `1.0000` | `0.6667` | `0.8000` | FN: src/shop/orders/runner.py::process_order -> src/shop/orders/pricing.py::DiscountRule.compute_total |
| `python-pep420-bench` | `python` | `depends_on` | `2` | `1` | `1` | `0.6667` | `0.6667` | `0.6667` | FP: src/shop/orders/runner.py -> src/shop/common/audit_stub.py; FN: src/shop/orders/runner.py -> src/shop/common/dynamic_plugin.py |
| `mixed-polyglot-mini` | `mixed` | `imports` | `4` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `mixed-polyglot-mini` | `mixed` | `inherits_implements` | `2` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `mixed-polyglot-mini` | `mixed` | `calls` | `7` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |
| `mixed-polyglot-mini` | `mixed` | `depends_on` | `6` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | None |

## 5. SCC Cycle Detection & Structural Metrics

![Cycle Detection Chart](../tests/evaluation/generated/cycle_detection.svg)

| Case ID | Edge Kind | Expected SCCs | Detected SCCs | TP | FP | FN | Precision | Recall | F1 | Verified Sample Paths |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `acyclic-diamond-dag` | `depends_on` | `0` | `0` | `0` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | N/A (acyclic control) |
| `java-2node-mutual-cycle` | `depends_on` | `1` | `1` | `1` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | src/main/java/com/example/billing/BillingService.java -> src/main/java/com/example/service/OrderService.java -> src/main/java/com/example/billing/BillingService.java |
| `python-2node-mutual-cycle` | `depends_on` | `1` | `1` | `1` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | app/audit.py -> app/auth.py -> app/audit.py |
| `mixed-multi-scc-cycles` | `depends_on` | `2` | `2` | `2` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | java-gateway/com/polyglot/service/MetricsHelper.java -> java-gateway/com/polyglot/service/TaskRouter.java -> java-gateway/com/polyglot/service/MetricsHelper.java; py-worker/worker/notifier.py -> py-worker/worker/task_runner.py -> py-worker/worker/notifier.py |
| `java-3node-transitive-file-cycles` | `depends_on` | `2` | `2` | `2` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | src/com/calls/Ping.java -> src/com/calls/Pong.java -> src/com/calls/Ping.java; src/com/cycles/StepA.java -> src/com/cycles/StepB.java -> src/com/cycles/StepC.java -> src/com/cycles/StepA.java |
| `java-symbol-level-call-cycles` | `calls` | `2` | `2` | `2` | `0` | `0` | `1.0000` | `1.0000` | `1.0000` | src/com/calls/Ping.java::Ping.ping(1) -> src/com/calls/Pong.java::Pong.pong(1) -> src/com/calls/Ping.java::Ping.ping(1); src/com/cycles/StepA.java::StepA.run(0) -> src/com/cycles/StepB.java::StepB.next(0) -> src/com/cycles/StepC.java::StepC.finish(0) -> src/com/cycles/StepA.java::StepA.run(0) |
| **Aggregate** | `depends_on` + `calls` | **`8`** | **`8`** | **`8`** | **`0`** | **`0`** | **`1.0000`** | **`1.0000`** | **`1.0000`** | `100%` parity across all 6 benchmarks |

### 5.1 Multi-Granularity Structural Metrics & Export Parity

| Edge Basis | Nodes Evaluated (7-Repo Sum) | Directed Edges | Cycles Found | Granularity & Degree Invariant Pass Rate |
| :--- | :---: | :---: | :---: | :---: |
| `depends_on` | `39` | `34` | `6` | `7 / 7` (`100.00%`) |
| `imports` | `110` | `20` | `0` | `7 / 7` (`100.00%`) |
| `calls` | `55` | `31` | `2` | `7 / 7` (`100.00%`) |
| `inherits` | `31` | `5` | `0` | `7 / 7` (`100.00%`) |
| `implements` | `31` | `3` | `0` | `7 / 7` (`100.00%`) |

- **Export Parity (`JSON` + `CSV`):** `7 / 7` (`100.00%`) datasets passed exact schema checks and row-count parity (`NODE_METRIC` rows and non-`contains` `EDGE` rows).

## 6. Change-Impact Analysis Evaluation

![Change-Impact Chart](../tests/evaluation/generated/impact_accuracy.svg)

| Case ID | Target Node | Max Hops | Expected | Predicted | TP / FP / FN | P / R / F1 | Hop Matches (Mis.) | Tier Matches (Mis.) | Valid Ev. Paths (Inv./Miss.) | Notes |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `java-identifiable-hop1` | `src/main/java/com/example/core/Identifiable.java` | `1` | `1` | `1` | `1/0/0` | `1.00/1.00/1.00` | `1` (`0`) | `1` (`0`) | `1` (`0/0`) | Direct 1-hop interface implementer. |
| `java-identifiable-hop2` | `src/main/java/com/example/core/Identifiable.java` | `2` | `2` | `2` | `2/0/0` | `1.00/1.00/1.00` | `2` (`0`) | `2` (`0`) | `2` (`0/0`) | 2-hop transitive dependents across BaseEntity inheritance. |
| `java-identifiable-hop3` | `src/main/java/com/example/core/Identifiable.java` | `3` | `4` | `4` | `4/0/0` | `1.00/1.00/1.00` | `4` (`0`) | `4` (`0`) | `4` (`0/0`) | Full 3-hop reverse blast radius on java-sample-mini. |
| `python-models-hop2` | `app/models.py` | `2` | `3` | `3` | `3/0/0` | `1.00/1.00/1.00` | `3` (`0`) | `3` (`0`) | `3` (`0/0`) | 2-hop Python reverse impact through relative import and cycle edge. |
| `mixed-basetask-hop6` | `java-gateway/com/polyglot/model/BaseTask.java` | `6` | `2` | `2` | `2/0/0` | `1.00/1.00/1.00` | `2` (`0`) | `2` (`0`) | `2` (`0/0`) | Intra-Java impact reaches 2 dependents within 6 hops; cross-language IPC/queue links between Java gateway and Python worker are intentionally out of static AST scope. |
| `java17-reflection-boundary-hop3` | `src/main/java/com/bench/service/LateFeeRule.java` | `3` | `1` | `0` | `0/0/1` | `0.00/0.00/0.00` | `0` (`0`) | `0` (`0`) | `0` (`0/0`) | Honest FN: CheckoutService loads LateFeeRule via Class.forName("com.bench.service.LateFeeRule"), which static analysis does not predict. |
| `python-pep420-unused-import-fp-hop3` | `src/shop/common/audit_stub.py` | `3` | `0` | `1` | `0/1/0` | `0.00/0.00/0.00` | `0` (`0`) | `0` (`0`) | `0` (`0/0`) | Honest conservative FP: runner.py imports audit_stub without runtime invocation, so static reverse-BFS predicts runner.py as potentially impacted. |
| `python-pep420-importlib-fn-hop3` | `src/shop/common/dynamic_plugin.py` | `3` | `1` | `0` | `0/0/1` | `0.00/0.00/0.00` | `0` (`0`) | `0` (`0`) | `0` (`0/0`) | Honest FN: runner.py loads dynamic_plugin via importlib.import_module("shop.common.dynamic_plugin"). |
| **Aggregate (8 Scenarios)** | — | `1..6` | **`14`** | **`13`** | **`12/1/2`** | **`0.9231/0.8571/0.8889`** | **`12`** (`0`) | **`12`** (`0`) | **`12`** (`0/0`) | Exact hop, tier (`direct` vs. `indirect`), and path validity on every true positive |

## 7. Performance, Stage Timings & Memory Scaling (`scalability-only`)

> **Scope Note:** All synthetic multi-tier repositories (`scale-small`, `scale-medium`, `scale-larger`, generated with `--seed 2026`) are classified strictly as `scalability-only` and excluded from accuracy claims.

![Runtime Scaling Chart](../tests/evaluation/generated/runtime_scaling.svg)

![Stage Timings Chart](../tests/evaluation/generated/stage_timings.svg)

![Memory Scaling Chart](../tests/evaluation/generated/memory_scaling.svg)

### 7.1 Tier Summary (Aggregated Over Successful Trials Only)

| Tier | Files (`J/P`) | LOC | Nodes / Edges / Cycles | Failures | Upload Mean (Min–Max ms) | Graph / Metrics / Cycles / Impact / Report (ms) | Java / Python / Combined RSS (MB) | Timeout Headroom (`30 s`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Small** | `20` (`10/10`) | `278` | `94 / 144 / 2` | `0/3` | `338.50` (`317.23–379.48`) | `12.11` / `13.20` / `70.48` / `69.52` / `12.50` | `185.64` / `76.00` / **`261.64`** | `98.74%` |
| **Medium** | `100` (`50/50`) | `1,414` | `462 / 740 / 10` | `0/3` | `1284.70` (`913.49–1889.61`) | `18.50` / `14.02` / `210.60` / `218.52` / `18.28` | `203.78` / `80.73` / **`284.51`** | `93.70%` |
| **Larger** | `300` (`150/150`) | `4,254` | `1,382 / 2,230 / 30` | `0/3` | `3517.70` (`2829.18–4805.62`) | `28.74` / `8.53` / `565.24` / `540.47` / `37.81` | `285.06` / `91.25` / **`376.31`** | `83.98%` |

### 7.2 Stage-Level Timing Summary (`direct_structured_log_timing`)

`python_analyze_rpc_ms` represents the full Spring Boot → FastAPI HTTP roundtrip (multipart/JSON serialization + Python parsing + NetworkX graph normalization + initial metrics computation + FastAPI response serialization), distinct from `python_parse_ms` (Python AST parsing alone).

| Tier | Java Parse Mean (Min–Max ms) | Python Parse Only Mean (Min–Max ms) | Graph Build Mean (ms) | Initial Metrics Mean (ms) | Full Python Analyze RPC Mean (ms) | SQLite Persistence Mean (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Small** | `61.52` (`55.34–72.60`) | `84.19` (`50.22–146.18`) | `103.37` | `0.27` | `200.11` | `5.54` |
| **Medium** | `242.49` (`175.26–323.12`) | `465.67` (`193.61–962.69`) | `352.15` | `0.99` | `850.60` | `12.77` |
| **Larger** | `517.70` (`437.36–653.56`) | `1473.95` (`752.81–2778.35`) | `963.18` | `4.12` | `2507.55` | `32.34` |

### 7.3 Preserved Raw Trial Measurements

| Tier | Trial | Status | Upload (ms) | Java Parse (ms) | Python Parse (ms) | Graph Build (ms) | Python RPC (ms) | Persistence (ms) | Graph / Cycles / Impact Q (ms) | Java / Python Peak RSS (MB) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `Small` | `1` | `SUCCESS` | `379.48` | `56.63` | `146.18` | `100.05` | `256.21` | `5.93` | `16.60` / `73.81` / `72.00` | `185.29` / `75.95` |
| `Small` | `2` | `SUCCESS` | `317.23` | `55.34` | `56.18` | `111.02` | `182.47` | `5.47` | `14.50` / `68.62` / `68.70` | `185.64` / `76.00` |
| `Small` | `3` | `SUCCESS` | `318.80` | `72.60` | `50.22` | `99.03` | `161.65` | `5.22` | `5.24` / `69.01` / `67.87` | `185.64` / `76.00` |
| `Medium` | `1` | `SUCCESS` | `1889.61` | `323.12` | `962.69` | `339.68` | `1330.27` | `14.97` | `20.30` / `203.44` / `204.20` | `187.42` / `80.28` |
| `Medium` | `2` | `SUCCESS` | `1051.01` | `229.10` | `240.72` | `376.83` | `658.08` | `12.79` | `19.96` / `226.23` / `221.76` | `193.24` / `80.63` |
| `Medium` | `3` | `SUCCESS` | `913.49` | `175.26` | `193.61` | `339.93` | `563.45` | `10.56` | `15.24` / `202.12` / `229.59` | `203.78` / `80.73` |
| `Larger` | `1` | `SUCCESS` | `4805.62` | `462.19` | `2778.35` | `948.12` | `3782.18` | `36.73` | `32.49` / `560.30` / `531.35` | `222.12` / `91.25` |
| `Larger` | `2` | `SUCCESS` | `2829.18` | `437.36` | `890.70` | `985.87` | `1954.20` | `29.79` | `26.29` / `539.39` / `554.13` | `231.33` / `91.25` |
| `Larger` | `3` | `SUCCESS` | `2918.30` | `653.56` | `752.81` | `955.54` | `1786.26` | `30.51` | `27.44` / `596.04` / `535.94` | `285.06` / `91.25` |

## 8. Failed Trials, Validation Issues & Anomalies

- **Benchmark Repository Failures:** `0`
- **Scaling Trial Failures:** `0`
- **Impact Hop / Tier / Evidence Validation Issues:** `0`
- **Trial-1 Cold-Cache Latency Spike (Measured Observation):** In every synthetic scaling tier, Trial 1 recorded substantially higher `python_parse_ms` than Trials 2–3 (`146.18 ms` -> `56.18 / 50.22 ms` in `Small`; `962.69 ms` -> `240.72 / 193.61 ms` in `Medium`; `2,778.35 ms` -> `890.70 / 752.81 ms` in `Larger`). Even with a prior 8-file warmup upload, scanning newly written 50–150 Python modules on the first pass per tier incurs cold OS filesystem / AST-index traversal overhead (`graph_build_ms` remains consistent across trials at `~100 ms` / `~350 ms` / `~960 ms`).

## 9. Interpretation of Findings & Technical Limitations

### 9.1 Measured Findings
1. **Structural Extraction Parity:** On cleanly typed Java (`java-sample-mini`), regular Python (`python-sample-mini`), and polyglot subtrees (`mixed-polyglot-mini`), precision, recall, and F1 measured **`1.0000`** across all 4 edge buckets (`imports`, `inherits_implements`, `calls`, `depends_on`). `inherits` and `implements` extraction measured **`1.0000` F1** across all evaluated datasets, including Java 17 constructs (`record`, `enum`, `@interface`, `import static`).
2. **Exact Cycle & Multi-Granularity Alignment:** NetworkX Tarjan SCC detection scored **`1.0000` F1** (`8/8` SCCs across mutual 2-file cycles, 3-file transitive cycles, polyglot multi-SCCs, symbol-level `calls` cycles, and `0` false positives on the diamond DAG). All `35/35` multi-granularity metrics checks (`depends_on`, `imports`, `calls`, `inherits`, `implements`) and `7/7` JSON/CSV exports passed.
3. **Verified Reverse-BFS Impact Paths:** All `12/12` true-positive predicted impact items matched exact ground-truth `hop_distance`, `impact_tier` (`direct` for hop 1, `indirect` for hop $\ge 2$), and contiguous directed evidence paths present in the persisted graph.
4. **Query vs. Ingestion Scaling Behavior:** Read-only SQLite endpoints (`/graph`, `/metrics`, `/report`) stayed under `40 ms` (`8.53–37.81 ms` mean) at `300` files (`1,382` nodes / `2,230` edges). Conversely, `/metrics?edgeKind=calls` (`565.24 ms`) and `/impact` (`540.47 ms`) scale linearly with graph size because Spring Boot forwards graph payloads over HTTP to FastAPI for on-demand NetworkX reconstruction.

### 9.2 Directly Observed Static-Analysis Boundaries (Honest FPs & FNs)
- **Java Reflection (`Class.forName`) — False Negative:** `java17-orders-bench` (`CheckoutService.java` -> `LateFeeRule.java`) missed reflective string loading in `imports`, `depends_on`, and 3-hop Change Impact (`recall = 0.8000` `imports`, `0.8571` `depends_on`).
- **Python Dynamic Imports (`importlib.import_module`) — False Negative:** `python-pep420-bench` (`runner.py` -> `dynamic_plugin.py`) missed dynamic string-based module imports without executing uploaded code.
- **Unannotated Local Call Receivers — False Negative:** `python-pep420-bench` missed `rule.compute_total(amount)` in `calls` (`recall = 0.6667` on `python-pep420-bench`, `0.8750` Python aggregate `calls` recall) because local variable `rule = pricing.DiscountRule()` lacks type annotations, though class instantiation and file-level `depends_on` were still captured.
- **Unused Imports — Conservative False Positive:** Unused static imports (`CheckoutService -> UnusedHelper` in Java; `runner.py -> audit_stub.py` in Python) surface as `imports`, `depends_on`, and conservative 1-hop Change Impact alerts.
- **Cross-Language Runtime IPC — Out of AST Scope:** In `mixed-polyglot-mini`, intra-Java and intra-Python dependencies extract at `1.0000` F1, whereas runtime HTTP/queue boundaries between the Java gateway and Python worker are intentionally unlinked in static AST extraction.

### 9.3 Hypotheses vs. Untested Regime
- **Inferred Scaling Bottleneck (Inferred from Stage Timings):** Because `python_parse_ms` (mean `1,473.95 ms`) and `graph_build_ms` (`963.18 ms`) dominate `Larger` upload latency (`3,517.70 ms` mean vs. `517.70 ms` Java parse and `32.34 ms` SQLite commit), further scaling beyond `1,000` files would likely benefit most from caching/parallelizing Python AST parsing and persisting precomputed adjacency structures for `/cycles` and `/impact` queries rather than tuning SQLite writes.
- **Untested Regime (`> 300` Files & Human Usability):** Repositories exceeding `300` files / `4,254` LOC were not benchmarked directly under Phase 8D; human usability evaluation remains `PENDING` (`0` live sessions) and is tracked separately in [`docs/usability-results.md`](./usability-results.md).
