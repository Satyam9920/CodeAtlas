# CodeAtlas — Architecture & Data Flow Diagrams

> Companion visual reference to [`../SYSTEM_ARCHITECTURE.md`](../SYSTEM_ARCHITECTURE.md).

---

## 1. High-Level Component Architecture

```mermaid
flowchart TB
    User["Developer / Student Browser"] --> UI["React + TypeScript + Vite<br/>Tailwind CSS • Cytoscape.js"]
    UI -->|"HTTP/REST (Multipart ZIP & JSON)"| API["Spring Boot Backend (Java 25)<br/>Upload Security • Lifecycle • Orchestration"]

    subgraph JavaLayer["Java Backend Responsibilities"]
        API --> Val["ZipSecurityValidator &<br/>Isolated Temp Workspace"]
        Val --> Disc["Source File Discovery<br/>(.java & .py)"]
        Disc --> JParser["JavaParser AST Module<br/>(Java Entities & Edges)"]
        API --> Export["JSON / CSV Report Generator"]
    end

    API <-->|"Internal HTTP/REST (JSON)"| PySvc["FastAPI Analysis Service (Python 3.11+)"]

    subgraph PyLayer["Python Analysis Engine"]
        PySvc --> PParser["Python ast Parser<br/>(Python Entities & Edges)"]
        PParser --> Norm["Cross-Language Graph Normalizer<br/>(Shared Schema + depends_on)"]
        Norm --> NX["NetworkX Engine<br/>SCC Cycles • Coupling Metrics • Reverse BFS"]
    end

    API <-->|"JDBC / SQLite"| DB[("SQLite Database<br/>projects • analysis_runs<br/>nodes • edges • metrics")]
```

---

## 2. End-to-End Upload & Analysis Sequence

```mermaid
sequenceDiagram
    actor U as User
    participant FE as React + Cytoscape UI
    participant SB as Spring Boot API
    participant JP as JavaParser Module
    participant FA as FastAPI + NetworkX
    participant DB as SQLite

    U->>FE: Upload repository.zip
    FE->>SB: POST /api/projects (multipart/form-data)
    SB->>SB: Validate ZIP (magic bytes, size, ratio, Zip Slip)
    SB->>SB: Extract to /tmp/codeatlas/<uuid>/
    SB->>DB: Insert project & analysis_run (RUNNING)
    SB->>JP: Parse discovered .java files
    JP-->>SB: Java nodes & typed edges
    SB->>FA: POST /internal/analyze (X-Internal-Token, python_files + java_graph)
    FA->>FA: Parse .py files with Python ast (text + PEP 420 namespaces)
    FA->>FA: Merge & normalize graph + derive depends_on
    FA->>FA: Run NetworkX SCC cycle detection & coupling metrics
    FA-->>SB: Unified nodes, edges, cycles, metrics, diagnostics
    SB->>DB: Persist nodes, edges, metrics; update run COMPLETED
    SB->>SB: Delete isolated workspace dir in finally block
    SB-->>FE: 201 Created (project_id, summary_counts)
    FE->>SB: GET /api/projects/{id}/graph?granularity=file
    SB->>DB: Query filtered nodes & edges
    SB-->>FE: Graph JSON
    FE->>U: Render interactive Cytoscape.js architecture map
```

> Security & granularity notes: Internal FastAPI routes enforce `X-Internal-Token` when `INTERNAL_API_TOKEN` is set, keep `ALLOW_WORKSPACE_PATH=false` by default, and resolve coupling metrics (`GET /api/projects/{id}/metrics?edgeKind=...`) dynamically across file and symbol node granularities (`depends_on`, `imports`, `inherits`, `implements`, `calls`).

---

## 3. Change-Impact Traversal Flow (Reverse Dependency BFS)

```mermaid
flowchart LR
    Target["Selected Target Node<br/>UserService.java"]
    H1A["Hop 1 Dependent<br/>UserController.java<br/>(imports / calls)"]
    H1B["Hop 1 Dependent<br/>AuthHelper.py<br/>(depends_on)"]
    H2A["Hop 2 Dependent<br/>AdminRouter.java<br/>(calls)"]

    H2A -->|"hop 2"| H1A
    H1A -->|"hop 1"| Target
    H1B -->|"hop 1"| Target
```

> Reverse traversal follows incoming edges $(u \to v \text{ becomes } v \to u)$ up to `maxHops`, returning shortest evidence paths labeled as the **Potential Impact Set**.

---

## 4. Database Entity-Relationship Diagram

```mermaid
erDiagram
    PROJECTS ||--o{ ANALYSIS_RUNS : has
    ANALYSIS_RUNS ||--o{ NODES : contains
    ANALYSIS_RUNS ||--o{ EDGES : contains
    ANALYSIS_RUNS ||--o{ METRICS : records

    PROJECTS {
        text id PK
        text name
        text created_at
        text language_summary
        text status
    }
    ANALYSIS_RUNS {
        text id PK
        text project_id FK
        text started_at
        text finished_at
        text status
        text schema_version
        text error_summary
    }
    NODES {
        integer id PK
        text run_id FK
        text stable_key
        text name
        text kind
        text language
        text file_path
        integer start_line
        integer end_line
    }
    EDGES {
        integer id PK
        text run_id FK
        text source_id
        text target_id
        text kind
        text evidence_file
        integer evidence_line
        text confidence
    }
    METRICS {
        integer id PK
        text run_id FK
        text metric_name
        text subject_id
        real value
        text details_json
    }
```
