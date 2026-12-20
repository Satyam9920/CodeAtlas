PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    language_summary TEXT NOT NULL,
    status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS analysis_runs (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    started_at TEXT NOT NULL,
    finished_at TEXT NULL,
    status TEXT NOT NULL,
    schema_version TEXT NOT NULL,
    error_summary TEXT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS nodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT NOT NULL,
    stable_key TEXT NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    language TEXT NOT NULL,
    file_path TEXT NULL,
    start_line INTEGER NULL,
    end_line INTEGER NULL,
    metadata_json TEXT NULL,
    UNIQUE (run_id, stable_key),
    FOREIGN KEY (run_id) REFERENCES analysis_runs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_nodes_run_lang_kind ON nodes(run_id, language, kind);
CREATE INDEX IF NOT EXISTS idx_nodes_run_name ON nodes(run_id, name);

CREATE TABLE IF NOT EXISTS edges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT NOT NULL,
    source_id TEXT NOT NULL,
    target_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    evidence_file TEXT NULL,
    evidence_line INTEGER NULL,
    confidence TEXT NOT NULL,
    derived_from_json TEXT NULL,
    UNIQUE (run_id, source_id, target_id, kind, evidence_file, evidence_line),
    FOREIGN KEY (run_id) REFERENCES analysis_runs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_edges_run_kind ON edges(run_id, kind);
CREATE INDEX IF NOT EXISTS idx_edges_run_source ON edges(run_id, source_id);
CREATE INDEX IF NOT EXISTS idx_edges_run_target ON edges(run_id, target_id);

CREATE TABLE IF NOT EXISTS metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT NOT NULL,
    metric_name TEXT NOT NULL,
    subject_id TEXT NULL,
    value REAL NULL,
    details_json TEXT NOT NULL,
    FOREIGN KEY (run_id) REFERENCES analysis_runs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_metrics_run_name ON metrics(run_id, metric_name);
CREATE INDEX IF NOT EXISTS idx_metrics_run_subject ON metrics(run_id, subject_id);
