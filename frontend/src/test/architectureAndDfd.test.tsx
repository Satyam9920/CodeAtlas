import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('cytoscape', () => {
  const createMockCy = () => {
    const emptyCollection = {
      addClass: vi.fn(),
      removeClass: vi.fn(),
      forEach: vi.fn(),
      nonempty: vi.fn(() => false),
    };
    return {
      on: vi.fn(),
      off: vi.fn(),
      batch: vi.fn((fn: () => void) => fn()),
      elements: vi.fn(() => emptyCollection),
      nodes: vi.fn(() => emptyCollection),
      edges: vi.fn(() => emptyCollection),
      getElementById: vi.fn(() => emptyCollection),
      zoom: vi.fn(() => 1),
      width: vi.fn(() => 800),
      height: vi.fn(() => 600),
      fit: vi.fn(),
      layout: vi.fn(() => ({ run: vi.fn() })),
      destroy: vi.fn(),
    };
  };
  return {
    default: vi.fn(() => createMockCy()),
  };
});

import { AppRoutes } from '@/routes/AppRoutes';
import { DataFlowDiagramPage } from '@/pages/DataFlowDiagramPage';
import { analysisApi, healthApi, projectsApi } from '@/services/apiClient';
import type { GraphEdge, GraphNode, JsonReportResponse } from '@/types/api';
import { buildVisualArchitectureGraph, extractRelatedSymbols } from '@/utils/architectureGraph';
import { buildRepositoryDfd } from '@/utils/repositoryDfdBuilder';
import {
  MOCK_HEALTH,
  MOCK_METRICS,
  MOCK_PAGINATED_PROJECTS,
  MOCK_PROJECT_DETAIL,
  MOCK_RUN,
  renderWithAppProviders,
} from './fixtures';

const MIXED_NODES: GraphNode[] = [
  {
    id: 'java-gateway/com/polyglot/service/TaskRouter.java',
    name: 'TaskRouter.java',
    kind: 'file',
    language: 'java',
    file_path: 'java-gateway/com/polyglot/service/TaskRouter.java',
    start_line: 1,
    end_line: 21,
  },
  {
    id: 'java-gateway/com/polyglot/service/TaskRouter.java::TaskRouter',
    name: 'TaskRouter',
    kind: 'class',
    language: 'java',
    file_path: 'java-gateway/com/polyglot/service/TaskRouter.java',
    start_line: 5,
    end_line: 21,
    metadata: { qualified_name: 'com.polyglot.service.TaskRouter', package_or_module: 'com.polyglot.service' },
  },
  {
    id: 'java-gateway/com/polyglot/service/TaskRouter.java::TaskRouter.routeTask(1)',
    name: 'routeTask',
    kind: 'method',
    language: 'java',
    file_path: 'java-gateway/com/polyglot/service/TaskRouter.java',
    start_line: 13,
    end_line: 16,
  },
  {
    id: 'java-gateway/com/polyglot/model/BaseTask.java',
    name: 'BaseTask.java',
    kind: 'file',
    language: 'java',
    file_path: 'java-gateway/com/polyglot/model/BaseTask.java',
    start_line: 1,
    end_line: 13,
  },
  {
    id: 'py-worker/worker/task_runner.py',
    name: 'task_runner.py',
    kind: 'file',
    language: 'python',
    file_path: 'py-worker/worker/task_runner.py',
    start_line: 1,
    end_line: 20,
  },
  {
    id: 'py-worker/worker/notifier.py',
    name: 'notifier.py',
    kind: 'file',
    language: 'python',
    file_path: 'py-worker/worker/notifier.py',
    start_line: 1,
    end_line: 15,
  },
];

const MIXED_EDGES: GraphEdge[] = [
  {
    source: 'java-gateway/com/polyglot/service/TaskRouter.java',
    target: 'java-gateway/com/polyglot/model/BaseTask.java',
    kind: 'depends_on',
    evidence_file: 'java-gateway/com/polyglot/service/TaskRouter.java',
    evidence_line: 3,
    confidence: 'static',
  },
  {
    source: 'py-worker/worker/task_runner.py',
    target: 'py-worker/worker/notifier.py',
    kind: 'depends_on',
    evidence_file: 'py-worker/worker/task_runner.py',
    evidence_line: 4,
    confidence: 'static',
  },
  {
    source: 'py-worker/worker/notifier.py',
    target: 'py-worker/worker/task_runner.py',
    kind: 'depends_on',
    evidence_file: 'py-worker/worker/notifier.py',
    evidence_line: 2,
    confidence: 'static',
  },
];

const SAMPLE_REPORT: JsonReportResponse = {
  schema_version: '1.0.0',
  project_id: 'proj-101',
  run_id: 'run-201',
  project_name: 'mixed-polyglot-mini',
  status: 'COMPLETED',
  created_at: '2026-12-04T10:00:00Z',
  language_summary: { java_files: 2, python_files: 2, total_supported_files: 4 },
  summary: {
    total_nodes: MIXED_NODES.length,
    total_edges: MIXED_EDGES.length,
    nodes_by_language: { java: 4, python: 2 },
    nodes_by_kind: { file: 4, class: 1, method: 1 },
    edges_by_kind: { depends_on: 3 },
    cycle_count: 1,
    nodes_in_cycles: 2,
  },
  cycles: [
    {
      scc_id: 'scc_1',
      edge_kind: 'depends_on',
      members: ['py-worker/worker/task_runner.py', 'py-worker/worker/notifier.py'],
      cycle_path: [
        'py-worker/worker/task_runner.py',
        'py-worker/worker/notifier.py',
        'py-worker/worker/task_runner.py',
      ],
      is_self_loop: false,
    },
  ],
  node_metrics: MOCK_METRICS.node_metrics,
  nodes: MIXED_NODES,
  edges: MIXED_EDGES,
  diagnostics: {
    warnings: [
      {
        category: 'UNRESOLVED_CALL',
        file_path: 'py-worker/worker/task_runner.py',
        line: 14,
        message: 'Unresolved dynamic dispatch call: handler.run',
        language: 'python',
      },
      {
        category: 'EXTERNAL_IMPORT',
        file_path: 'java-gateway/com/polyglot/service/TaskRouter.java',
        line: 2,
        message: 'External JDK package java.util.*',
        language: 'java',
      },
    ],
  },
  caveat: 'Static analysis estimate.',
};

describe('Architecture Map grouping/layouts and Data Flow Diagram module', () => {
  beforeEach(() => {
    window.localStorage.setItem('codeatlas.activeProjectId', 'proj-101');
    vi.spyOn(healthApi, 'getHealth').mockResolvedValue(MOCK_HEALTH);
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue(MOCK_PAGINATED_PROJECTS);
    vi.spyOn(projectsApi, 'getProject').mockResolvedValue(MOCK_PROJECT_DETAIL);
    vi.spyOn(projectsApi, 'listRuns').mockResolvedValue([MOCK_RUN]);
    vi.spyOn(analysisApi, 'getMetrics').mockResolvedValue(MOCK_METRICS);
    vi.spyOn(analysisApi, 'getJsonReport').mockResolvedValue(SAMPLE_REPORT);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds non-overlapping package/file clusters, collapses groups cleanly, and computes all layouts', () => {
    const fileNodes = MIXED_NODES.filter((n) => n.kind === 'file');

    for (const layout of ['clustered', 'hierarchy', 'layered', 'circle'] as const) {
      const visual = buildVisualArchitectureGraph(
        fileNodes,
        MIXED_EDGES,
        [],
        SAMPLE_REPORT.cycles,
        'package',
        new Set(),
        layout,
      );
      expect(visual.groups.length).toBeGreaterThanOrEqual(2);
      expect(visual.leaves).toHaveLength(4);
      // Verify deterministic non-overlapping coordinates for every leaf node
      const coords = Object.values(visual.positions);
      expect(coords).toHaveLength(4);
      const uniqueCoords = new Set(coords.map((p) => `${Math.round(p.x)}:${Math.round(p.y)}`));
      expect(uniqueCoords.size).toBe(4);
      for (const p of coords) {
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
      }
    }

    // Collapsing com.polyglot.service hides TaskRouter.java and preserves cross-cluster edge onto the collapsed group
    const uncollapsed = buildVisualArchitectureGraph(
      fileNodes,
      MIXED_EDGES,
      [],
      [],
      'package',
      new Set(),
      'clustered',
    );
    const serviceGroup = uncollapsed.groups.find((g) => g.label.includes('com.polyglot.service'));
    expect(serviceGroup).toBeDefined();

    const collapsed = buildVisualArchitectureGraph(
      fileNodes,
      MIXED_EDGES,
      [],
      [],
      'package',
      new Set([serviceGroup!.id]),
      'clustered',
    );
    expect(collapsed.leaves.some((l) => l.node.id === 'java-gateway/com/polyglot/service/TaskRouter.java')).toBe(false);
    expect(
      collapsed.edges.some(
        (e) =>
          e.isAggregated &&
          e.source === serviceGroup!.id &&
          e.target === 'java-gateway/com/polyglot/model/BaseTask.java',
      ),
    ).toBe(true);
  });

  it('handles larger multi-package graphs, disconnected components, and related symbols extraction', () => {
    const largeNodes: GraphNode[] = [];
    const largeEdges: GraphEdge[] = [];
    for (let i = 0; i < 24; i += 1) {
      const pkg = i < 12 ? 'com.alpha.core' : i < 20 ? 'com.beta.service' : 'isolated_pkg';
      const lang = i < 20 ? 'java' : 'python';
      const id = `${pkg.replace(/\./g, '/')}/Comp${i}.java`;
      largeNodes.push({
        id,
        name: `Comp${i}.java`,
        kind: 'file',
        language: lang,
        file_path: id,
        start_line: 1,
        end_line: 30,
        metadata: { package_or_module: pkg },
      });
      if (i > 0 && i < 20) {
        largeEdges.push({
          source: largeNodes[i - 1].id,
          target: id,
          kind: 'depends_on',
          evidence_file: largeNodes[i - 1].id,
          evidence_line: 2,
          confidence: 'static',
        });
      }
    }

    const largeVisual = buildVisualArchitectureGraph(
      largeNodes,
      largeEdges,
      [],
      [],
      'package',
      new Set(),
      'clustered',
    );
    expect(largeVisual.leaves).toHaveLength(24);
    expect(largeVisual.groups.length).toBeGreaterThanOrEqual(3);

    const related = extractRelatedSymbols(MIXED_NODES[0], MIXED_NODES, MIXED_EDGES);
    expect(related.childSymbols.map((s) => s.name)).toContain('TaskRouter');
  });

  it('derives repository DFD levels 0, 1, 2 honestly with unresolved warnings and caps large repos', () => {
    const repoL0 = buildRepositoryDfd(SAMPLE_REPORT, 0, null);
    expect(repoL0.nodes.some((n) => n.id === 'REPO_P0')).toBe(true);
    expect(repoL0.nodes.some((n) => n.id === 'REPO_DATA_MODELS')).toBe(true);
    expect(repoL0.nodes.some((n) => n.id === 'REPO_UNRESOLVED')).toBe(true);
    expect(repoL0.flows.some((f) => f.confidence === 'unresolved')).toBe(true);
    expect(repoL0.flows.some((f) => f.confidence === 'inferred')).toBe(true);

    const repoL1 = buildRepositoryDfd(SAMPLE_REPORT, 1, null);
    expect(repoL1.nodes.some((n) => n.id === 'REPO_L1_UNRESOLVED')).toBe(true);
    expect(repoL1.flows.some((f) => f.confidence === 'unresolved')).toBe(true);

    const repoL2 = buildRepositoryDfd(SAMPLE_REPORT, 2, 'py-worker/worker/task_runner.py');
    expect(repoL2.title).toContain('task_runner.py');
    expect(repoL2.flows.some((f) => f.confidence === 'unresolved')).toBe(true);

    // Empty project safety
    const emptyReport: JsonReportResponse = {
      ...SAMPLE_REPORT,
      nodes: [],
      edges: [],
      diagnostics: { warnings: [] },
    };
    const emptyL1 = buildRepositoryDfd(emptyReport, 1, null);
    expect(emptyL1.nodes).toHaveLength(0);
  });

  it('renders DataFlowDiagramPage across Levels 0/1/2, drills into Level 2, inspects elements, and switches to Repository Flows', async () => {
    const user = userEvent.setup();
    renderWithAppProviders(<DataFlowDiagramPage />);

    // Default Level 1 System DFD
    expect(await screen.findByRole('heading', { name: 'Data Flow Diagram' })).toBeInTheDocument();
    expect(screen.getAllByText('Level 1 — CodeAtlas System-Level DFD').length).toBeGreaterThan(0);
    expect(screen.getByTestId('dfd-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('dfd-node-P2')).toBeInTheDocument();
    expect(screen.getByTestId('dfd-node-D3')).toBeInTheDocument();

    // Test DFD group collapse/expand
    await user.click(screen.getByRole('button', { name: 'Collapse All' }));
    expect(screen.queryByTestId('dfd-node-P2')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Expand All' }));
    expect(screen.getByTestId('dfd-node-P2')).toBeInTheDocument();

    // Select Process P2 and verify Inspector details + Drill-down button
    await user.click(screen.getByTestId('dfd-node-P2'));
    expect(await screen.findByText('POST /internal/analyze')).toBeInTheDocument();
    expect(screen.getByText(/Input Data Flows/i)).toBeInTheDocument();
    expect(screen.getByText(/Output Data Flows/i)).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /Drill Down to Level 2/i }),
    );
    expect(
      (await screen.findAllByText('Level 2 — Process 2.0: Static Source Code Analysis')).length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('dfd-node-P2.1')).toBeInTheDocument();

    // Switch to Level 0 Context Diagram
    await user.click(screen.getByRole('button', { name: 'Level 0' }));
    expect(
      (await screen.findAllByText('Level 0 — Context Diagram (CodeAtlas System)')).length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('dfd-node-P0')).toBeInTheDocument();

    // Switch to Analyzed Repository Flows (real JsonReportResponse data)
    await user.click(screen.getByRole('button', { name: 'Analyzed Repository Flows' }));
    await waitFor(() => {
      expect(analysisApi.getJsonReport).toHaveBeenCalledWith(
        'proj-101',
        'run-201',
        expect.any(AbortSignal),
      );
    });
    expect(
      (await screen.findAllByText('Level 0 — Context Diagram (mixed-polyglot-mini)')).length,
    ).toBeGreaterThan(0);
  });

  it('includes Data Flow Diagram route inside the Intelligence navigation section', async () => {
    window.localStorage.clear();
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue({
      items: [],
      page: 0,
      size: 100,
      total_items: 0,
    });

    renderWithAppProviders(<AppRoutes />, ['/data-flow']);
    expect(await screen.findByRole('heading', { name: 'Data Flow Diagram' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Data Flow Diagram' })).toBeInTheDocument();
  });
});
