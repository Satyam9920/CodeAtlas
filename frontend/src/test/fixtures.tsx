import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render } from '@testing-library/react';
import { ToastProvider } from '@/components/ui';
import { WorkspaceProvider } from '@/context/WorkspaceContext';
import type {
  AnalysisRunResponse,
  GraphQueryResponse,
  HealthResponse,
  ImpactResponse,
  JsonReportResponse,
  MetricsResponse,
  NodeDetailResponse,
  PaginatedProjectsResponse,
  ProjectResponse,
} from '@/types/api';

export const MOCK_PROJECT_SUMMARY = {
  project_id: 'proj-101',
  name: 'mixed-polyglot-mini',
  created_at: '2026-11-29T10:00:00Z',
  language_summary: {
    java_files: 3,
    python_files: 2,
    total_supported_files: 5,
  },
  status: 'COMPLETED' as const,
};

export const MOCK_RUN: AnalysisRunResponse = {
  run_id: 'run-201',
  project_id: 'proj-101',
  started_at: '2026-11-29T10:00:00Z',
  finished_at: '2026-11-29T10:00:02Z',
  status: 'COMPLETED',
  schema_version: '1.0',
  error_summary: null,
};

export const MOCK_PROJECT_DETAIL: ProjectResponse = {
  project_id: 'proj-101',
  run_id: 'run-201',
  name: 'mixed-polyglot-mini',
  status: 'COMPLETED',
  created_at: '2026-11-29T10:00:00Z',
  language_summary: {
    java_files: 3,
    python_files: 2,
    total_supported_files: 5,
  },
  summary_counts: {
    nodes: 4,
    edges: 3,
    cycles: 1,
  },
  latest_run: MOCK_RUN,
  diagnostics: {
    warnings: [
      {
        category: 'DYNAMIC_IMPORT',
        file_path: 'python/worker.py',
        line: 12,
        message: 'Dynamic importlib usage skipped for static resolution.',
        language: 'python',
      },
    ],
  },
};

export const MOCK_PAGINATED_PROJECTS: PaginatedProjectsResponse = {
  items: [MOCK_PROJECT_SUMMARY],
  page: 0,
  size: 100,
  total_items: 1,
};

export const MOCK_GRAPH: GraphQueryResponse = {
  project_id: 'proj-101',
  run_id: 'run-201',
  schema_version: '1.0',
  filters_applied: { language: 'all', granularity: 'file' },
  total_matching_nodes: 3,
  truncated: false,
  nodes: [
    {
      id: 'file:OrderService.java',
      name: 'OrderService.java',
      kind: 'file',
      language: 'java',
      file_path: 'src/main/java/OrderService.java',
      start_line: 1,
      end_line: 45,
    },
    {
      id: 'file:BillingClient.java',
      name: 'BillingClient.java',
      kind: 'file',
      language: 'java',
      file_path: 'src/main/java/BillingClient.java',
      start_line: 1,
      end_line: 30,
    },
    {
      id: 'file:worker.py',
      name: 'worker.py',
      kind: 'file',
      language: 'python',
      file_path: 'python/worker.py',
      start_line: 1,
      end_line: 25,
    },
  ],
  edges: [
    {
      source: 'file:OrderService.java',
      target: 'file:BillingClient.java',
      kind: 'depends_on',
      evidence_file: 'src/main/java/OrderService.java',
      evidence_line: 4,
      confidence: 'static',
    },
    {
      source: 'file:BillingClient.java',
      target: 'file:OrderService.java',
      kind: 'depends_on',
      evidence_file: 'src/main/java/BillingClient.java',
      evidence_line: 7,
      confidence: 'static',
    },
  ],
};

export const MOCK_NODE_DETAIL: NodeDetailResponse = {
  project_id: 'proj-101',
  run_id: 'run-201',
  node: MOCK_GRAPH.nodes[0],
  incoming_edges: [MOCK_GRAPH.edges[1]],
  outgoing_edges: [MOCK_GRAPH.edges[0]],
};

export const MOCK_METRICS: MetricsResponse = {
  project_id: 'proj-101',
  run_id: 'run-201',
  analysis_edge_kind: 'depends_on',
  summary: {
    total_nodes: 3,
    total_edges: 2,
    nodes_by_language: { java: 2, python: 1 },
    nodes_by_kind: { file: 3 },
    edges_by_kind: { depends_on: 2 },
    cycle_count: 1,
    nodes_in_cycles: 2,
  },
  cycles: [
    {
      scc_id: 'scc-1',
      edge_kind: 'depends_on',
      members: ['file:OrderService.java', 'file:BillingClient.java'],
      cycle_path: ['file:OrderService.java', 'file:BillingClient.java', 'file:OrderService.java'],
      is_self_loop: false,
    },
  ],
  node_metrics: [
    {
      node_id: 'file:OrderService.java',
      name: 'OrderService.java',
      kind: 'file',
      language: 'java',
      in_degree: 1,
      out_degree: 1,
      total_degree: 2,
      direct_dependencies_count: 1,
      direct_dependents_count: 1,
      direct_dependencies: ['file:BillingClient.java'],
      direct_dependents: ['file:BillingClient.java'],
      in_cycle: true,
      scc_id: 'scc-1',
    },
    {
      node_id: 'file:worker.py',
      name: 'worker.py',
      kind: 'file',
      language: 'python',
      in_degree: 0,
      out_degree: 0,
      total_degree: 0,
      direct_dependencies_count: 0,
      direct_dependents_count: 0,
      direct_dependencies: [],
      direct_dependents: [],
      in_cycle: false,
      scc_id: null,
    },
  ],
  caveat: 'Metrics reflect static dependency edges extracted by JavaParser and Python AST.',
};

export const MOCK_IMPACT: ImpactResponse = {
  project_id: 'proj-101',
  run_id: 'run-201',
  target_node: {
    id: 'file:BillingClient.java',
    name: 'BillingClient.java',
    kind: 'file',
    language: 'java',
    file_path: 'src/main/java/BillingClient.java',
  },
  max_hops: 3,
  edge_kinds_traversed: ['depends_on', 'imports'],
  label: 'Potential Impact Set',
  disclaimer: 'Static reverse-dependency estimate; runtime reflection and dynamic dispatch are excluded.',
  total_impacted_nodes: 2,
  direct_impact_count: 1,
  indirect_impact_count: 1,
  impacted_nodes: [
    {
      node_id: 'file:OrderService.java',
      name: 'OrderService.java',
      kind: 'file',
      language: 'java',
      file_path: 'src/main/java/OrderService.java',
      hop_distance: 1,
      impact_tier: 'direct',
      path: ['file:BillingClient.java', 'file:OrderService.java'],
      shortest_path: [
        {
          from: 'file:OrderService.java',
          to: 'file:BillingClient.java',
          kinds: ['depends_on'],
          kind: 'depends_on',
          evidence_file: 'src/main/java/OrderService.java',
          evidence_line: 4,
        },
      ],
      evidence_steps: [],
    },
    {
      node_id: 'file:worker.py',
      name: 'worker.py',
      kind: 'file',
      language: 'python',
      file_path: 'python/worker.py',
      hop_distance: 2,
      impact_tier: 'indirect',
      path: ['file:BillingClient.java', 'file:OrderService.java', 'file:worker.py'],
      shortest_path: [],
      evidence_steps: [],
    },
  ],
  potential_impact_set: [],
};

export const MOCK_REPORT: JsonReportResponse = {
  schema_version: '1.0',
  project_id: 'proj-101',
  run_id: 'run-201',
  project_name: 'mixed-polyglot-mini',
  status: 'COMPLETED',
  created_at: '2026-11-29T10:00:02Z',
  language_summary: MOCK_PROJECT_DETAIL.language_summary,
  summary: MOCK_METRICS.summary,
  cycles: MOCK_METRICS.cycles,
  node_metrics: MOCK_METRICS.node_metrics,
  nodes: MOCK_GRAPH.nodes,
  edges: MOCK_GRAPH.edges,
  diagnostics: MOCK_PROJECT_DETAIL.diagnostics,
  caveat: MOCK_METRICS.caveat,
};

export const MOCK_HEALTH: HealthResponse = {
  status: 'UP',
  service: 'codeatlas-backend',
  database: 'UP',
  python_service: 'UP',
  timestamp: '2026-11-29T10:00:05Z',
};

export function renderWithAppProviders(ui: ReactNode, initialEntries: string[] = ['/']) {
  return render(
    <MemoryRouter
      initialEntries={initialEntries}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <ToastProvider>
        <WorkspaceProvider>{ui}</WorkspaceProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}
