export type NodeKind =
  | 'project'
  | 'package'
  | 'module'
  | 'file'
  | 'class'
  | 'interface'
  | 'function'
  | 'method';

export type EdgeKind =
  | 'imports'
  | 'contains'
  | 'inherits'
  | 'implements'
  | 'calls'
  | 'depends_on';

export type Language = 'java' | 'python' | 'system';

export type ConfidenceLevel = 'static' | 'inferred_local' | 'unresolved_external';

export type AnalysisStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export interface HealthResponse {
  status: 'UP' | 'DEGRADED' | 'DOWN';
  service: string;
  database: 'UP' | 'DOWN';
  python_service: 'UP' | 'DOWN';
  timestamp: string;
}

export interface ApiErrorResponse {
  error_code: string;
  message: string;
  status: number;
  timestamp: string;
}

export interface LanguageSummary {
  java_files?: number;
  python_files?: number;
  total_supported_files?: number;
}

export interface AnalysisRunResponse {
  run_id: string;
  project_id: string;
  started_at: string;
  finished_at: string | null;
  status: AnalysisStatus;
  schema_version: string;
  error_summary: string | null;
}

export interface DiagnosticWarning {
  category: string;
  file_path: string;
  line: number | null;
  message: string;
  language?: string;
}

export interface ProjectResponse {
  project_id: string;
  run_id: string | null;
  name: string;
  status: AnalysisStatus;
  created_at: string;
  language_summary: LanguageSummary;
  summary_counts: {
    nodes: number;
    edges: number;
    cycles: number;
  };
  latest_run: AnalysisRunResponse | null;
  diagnostics: {
    warnings: DiagnosticWarning[];
  };
}

export interface ProjectSummaryResponse {
  project_id: string;
  name: string;
  created_at: string;
  language_summary: LanguageSummary;
  status: AnalysisStatus;
}

export interface PaginatedProjectsResponse {
  items: ProjectSummaryResponse[];
  page: number;
  size: number;
  total_items: number;
}

export interface GraphNode {
  id: string;
  name: string;
  kind: NodeKind;
  language: Language;
  file_path: string | null;
  start_line: number | null;
  end_line: number | null;
  metadata?: Record<string, unknown> | null;
}

export interface GraphEdge {
  source: string;
  target: string;
  kind: EdgeKind;
  evidence_file: string | null;
  evidence_line: number | null;
  confidence: ConfidenceLevel;
  derived_from?: EdgeKind[] | null;
}

export interface GraphQueryResponse {
  project_id: string;
  run_id: string;
  schema_version: string;
  filters_applied: Record<string, unknown>;
  total_matching_nodes: number;
  truncated: boolean;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface NodeDetailResponse {
  project_id: string;
  run_id: string;
  node: GraphNode;
  incoming_edges: GraphEdge[];
  outgoing_edges: GraphEdge[];
}

export interface CycleInfo {
  scc_id: string;
  edge_kind: string;
  members: string[];
  cycle_path: string[];
  sample_path?: string[];
  is_self_loop: boolean;
}

export interface NodeMetric {
  node_id: string;
  name: string;
  kind: NodeKind;
  language: Language;
  in_degree: number;
  out_degree: number;
  total_degree: number;
  direct_dependencies_count: number;
  direct_dependents_count: number;
  direct_dependencies: string[];
  direct_dependents: string[];
  in_cycle: boolean;
  scc_id: string | null;
}

export interface MetricsSummary {
  total_nodes: number;
  total_edges: number;
  nodes_by_language: Record<string, number>;
  nodes_by_kind: Record<string, number>;
  edges_by_kind: Record<string, number>;
  cycle_count: number;
  nodes_in_cycles: number;
}

export interface MetricsResponse {
  project_id: string;
  run_id: string;
  analysis_edge_kind: string;
  summary: MetricsSummary;
  cycles: CycleInfo[];
  node_metrics: NodeMetric[];
  caveat: string;
}

export interface ImpactEvidenceStep {
  from: string;
  to: string;
  kinds: string[];
  kind: string;
  evidence_file: string | null;
  evidence_line: number | null;
}

export interface ImpactedNode {
  node_id: string;
  name: string;
  kind: NodeKind;
  language: Language;
  file_path: string | null;
  hop_distance: number;
  impact_tier: 'direct' | 'indirect';
  path: string[];
  shortest_path: ImpactEvidenceStep[];
  evidence_steps: ImpactEvidenceStep[];
}

export interface ImpactResponse {
  project_id: string;
  run_id: string;
  target_node: {
    id: string;
    name: string;
    kind: NodeKind;
    language: Language;
    file_path: string | null;
  };
  max_hops: number;
  edge_kinds_traversed: string[];
  label: string;
  disclaimer: string;
  total_impacted_nodes: number;
  direct_impact_count: number;
  indirect_impact_count: number;
  impacted_nodes: ImpactedNode[];
  potential_impact_set: ImpactedNode[];
}

export interface JsonReportResponse {
  schema_version: string;
  project_id: string;
  run_id: string;
  project_name: string;
  status: AnalysisStatus;
  created_at: string;
  language_summary: LanguageSummary;
  summary: MetricsSummary;
  cycles: CycleInfo[];
  node_metrics: NodeMetric[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  diagnostics: {
    warnings: DiagnosticWarning[];
  };
  caveat: string;
}

export interface GraphFilterParams {
  runId?: string;
  language?: 'all' | 'java' | 'python';
  granularity?: 'file' | 'symbol' | 'all';
  nodeKind?: NodeKind[];
  edgeKind?: EdgeKind[];
  search?: string;
  focusNodeId?: string;
  depth?: number;
  limit?: number;
  offset?: number;
}

export interface MetricsQueryParams {
  runId?: string;
  edgeKind?: 'depends_on' | 'imports' | 'calls' | 'inherits' | 'implements';
  sortBy?: 'in_degree' | 'out_degree' | 'total_degree';
  limit?: number;
}

export interface ImpactQueryParams {
  nodeId: string;
  runId?: string;
  maxHops?: number;
  edgeKinds?: EdgeKind[];
}
