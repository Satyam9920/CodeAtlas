# CodeAtlas — Shared Schema & API Contract Summary

> Quick reference contract for all 4 team members. Full endpoint specifications live in [`../API_DOCUMENTATION.md`](../API_DOCUMENTATION.md).

---

## 1. Shared Graph Schema Rules (`v1.0.0`)

1. **Canonical Node Kinds:** `project`, `package`, `module`, `file`, `class`, `interface`, `function`, `method`
2. **Canonical Edge Kinds:** `imports`, `contains`, `inherits`, `implements`, `calls`, `depends_on`
3. **Canonical Languages:** `java`, `python`, `system`
4. **Canonical Confidence Levels:** `static`, `inferred_local`, `unresolved_external`
5. **Path Normalization:** Always use forward slashes (`/`) relative to the extracted archive root; never store absolute host filesystem paths (`C:\...`, `D:\...`, `/tmp/...`).
6. **ID Stability Within a Run:**
   - File: `src/service/UserService.java`
   - Class/Interface: `src/service/UserService.java::UserService`
   - Method/Function: `src/service/UserService.java::UserService.findById(1)` or `analytics/pipeline.py::run_pipeline`
   - Package/Module: `java::pkg::com.example.service` or `python::pkg::analytics`

---

## 2. Endpoint Contract Matrix

| Service | Endpoint | Method | Purpose | Owner |
| :--- | :--- | :--- | :--- | :--- |
| Spring Boot | `/health` | `GET` | Service + DB + Python engine health | Member 2 |
| Spring Boot | `/api/projects` | `POST` | Upload ZIP, validate, parse, analyze, persist | Member 2 |
| Spring Boot | `/api/projects` | `GET` | List analyzed projects | Member 2 |
| Spring Boot | `/api/projects/{id}` | `GET` | Project metadata & latest run status | Member 2 |
| Spring Boot | `/api/projects/{id}/graph` | `GET` | Filtered & paginated graph (`language`, `granularity`, `nodeKind`, `edgeKind`, `search`, `focusNodeId`, `depth`) | Member 2 |
| Spring Boot | `/api/projects/{id}/metrics` | `GET` | Summary counts, SCC cycles, coupling metrics | Member 2 |
| Spring Boot | `/api/projects/{id}/impact` | `GET` | Reverse-BFS potential impact set (`?nodeId=...&maxHops=3`) | Member 2 / 3 |
| Spring Boot | `/api/projects/{id}/report` | `GET` | Export report (`?format=json` or `csv`) | Member 2 |
| FastAPI | `/health` | `GET` | Python service readiness | Member 3 |
| FastAPI | `/internal/analyze` | `POST` | Parse Python AST, normalize combined graph, compute SCC & metrics | Member 3 |
| FastAPI | `/internal/impact` | `POST` | Compute reverse-BFS impact traversal & evidence paths | Member 3 |

---

## 3. Change Control Rule

Any PR modifying field names, enum values, node ID formatting, or REST response shapes **must** be reviewed by at least one member from the consuming service/stream before merge.
