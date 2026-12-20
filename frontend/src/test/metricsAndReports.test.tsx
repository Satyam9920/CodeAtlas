import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CodeMetricsPage } from '@/pages/CodeMetricsPage';
import { DependencyAnalysisPage } from '@/pages/DependencyAnalysisPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { analysisApi, graphApi, projectsApi } from '@/services/apiClient';
import type { MetricsResponse } from '@/types/api';
import {
  MOCK_METRICS,
  MOCK_PAGINATED_PROJECTS,
  MOCK_PROJECT_DETAIL,
  MOCK_REPORT,
  MOCK_RUN,
  renderWithAppProviders,
} from './fixtures';

describe('CodeMetricsPage and ReportsPage workflows', () => {
  beforeEach(() => {
    window.localStorage.setItem('codeatlas.activeProjectId', 'proj-101');
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue(MOCK_PAGINATED_PROJECTS);
    vi.spyOn(projectsApi, 'getProject').mockResolvedValue(MOCK_PROJECT_DETAIL);
    vi.spyOn(projectsApi, 'listRuns').mockResolvedValue([MOCK_RUN]);
    vi.spyOn(analysisApi, 'getMetrics').mockResolvedValue(MOCK_METRICS);
    vi.spyOn(analysisApi, 'getJsonReport').mockResolvedValue(MOCK_REPORT);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders CodeMetricsPage summary KPIs and filters cycle members accurately', async () => {
    const user = userEvent.setup();
    renderWithAppProviders(<CodeMetricsPage />);

    expect(await screen.findByText('Node Coupling Table (2)')).toBeInTheDocument();
    expect(screen.getByText('OrderService.java')).toBeInTheDocument();
    expect(screen.getByText('worker.py')).toBeInTheDocument();

    const cyclesCheckbox = screen.getByLabelText(/Cycle Members Only/i);
    await user.click(cyclesCheckbox);

    await waitFor(() => {
      expect(screen.getByText('Node Coupling Table (1)')).toBeInTheDocument();
    });
    expect(screen.getByText('OrderService.java')).toBeInTheDocument();
    expect(screen.queryByText('worker.py')).not.toBeInTheDocument();
  });

  it('renders ReportsPage preview tabs and exports JSON & CSV reports', async () => {
    const user = userEvent.setup();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const downloadSpy = vi
      .spyOn(analysisApi, 'downloadReport')
      .mockImplementation(async (_projectId, format) => ({
        blob: new Blob(['report-body'], {
          type: format === 'csv' ? 'text/csv' : 'application/json',
        }),
        filename: `mixed-polyglot-mini-report.${format}`,
      }));

    renderWithAppProviders(<ReportsPage />);

    expect(
      await screen.findByText('mixed-polyglot-mini — Analysis Report'),
    ).toBeInTheDocument();

    // Switch to Raw JSON tab
    await user.click(screen.getByRole('button', { name: 'Raw JSON' }));
    expect(await screen.findByRole('button', { name: /Copy JSON/i })).toBeInTheDocument();

    // Download CSV & JSON
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledWith('proj-101', 'csv', 'run-201');
    });

    await user.click(screen.getByRole('button', { name: 'Export JSON' }));
    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledWith('proj-101', 'json', 'run-201');
    });
    expect(clickSpy).toHaveBeenCalled();
  });

  it('switches CodeMetricsPage edge basis, resets kind filter, and displays symbol-level metrics', async () => {
    const user = userEvent.setup();
    const metricsSpy = vi.spyOn(analysisApi, 'getMetrics').mockImplementation(async (_id, params) => {
      if (params?.edgeKind === 'calls') {
        return {
          ...MOCK_METRICS,
          analysis_edge_kind: 'calls',
          summary: {
            ...MOCK_METRICS.summary,
            edges_by_kind: { ...MOCK_METRICS.summary.edges_by_kind, calls: 3 },
            cycle_count: 1,
            nodes_in_cycles: 2,
          },
          cycles: [
            {
              scc_id: 'scc_calls_1',
              edge_kind: 'calls',
              members: ['OrderService.java::process(1)', 'BillingClient.java::charge(1)'],
              cycle_path: [
                'OrderService.java::process(1)',
                'BillingClient.java::charge(1)',
                'OrderService.java::process(1)',
              ],
              is_self_loop: false,
            },
          ],
          node_metrics: [
            {
              node_id: 'OrderService.java::process(1)',
              name: 'process',
              kind: 'method',
              language: 'java',
              in_degree: 1,
              out_degree: 2,
              total_degree: 3,
              direct_dependencies_count: 2,
              direct_dependents_count: 1,
              direct_dependencies: ['BillingClient.java::charge(1)'],
              direct_dependents: ['OrderController.java::submit(0)'],
              in_cycle: true,
              scc_id: 'scc_calls_1',
            },
            {
              node_id: 'worker.py::run',
              name: 'run',
              kind: 'function',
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
        };
      }
      if (params?.edgeKind === 'implements') {
        return {
          ...MOCK_METRICS,
          analysis_edge_kind: 'implements',
          cycles: [],
          summary: {
            ...MOCK_METRICS.summary,
            edges_by_kind: { depends_on: 2 },
            cycle_count: 0,
            nodes_in_cycles: 0,
          },
          node_metrics: [],
        };
      }
      return MOCK_METRICS;
    });

    renderWithAppProviders(<CodeMetricsPage />);

    expect(await screen.findByText('Node Coupling Table (2)')).toBeInTheDocument();
    expect(screen.getByText(/Granularity: File nodes/i)).toBeInTheDocument();

    // Filter to 'file', then switch Edge Basis to 'calls' — kind filter must reset so method/function rows remain visible
    await user.selectOptions(screen.getByLabelText('Node Kind'), 'file');
    await user.selectOptions(screen.getByLabelText('Edge Basis'), 'calls');

    await waitFor(() => {
      expect(metricsSpy).toHaveBeenCalledWith(
        'proj-101',
        expect.objectContaining({ edgeKind: 'calls' }),
        expect.any(AbortSignal),
      );
    });

    expect(await screen.findByText('process')).toBeInTheDocument();
    expect(screen.getByText('run')).toBeInTheDocument();
    expect(screen.getByText(/Granularity: Function & Method nodes/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Node Kind')).toHaveValue('all');

    // Switch to 'implements' with zero matching metrics/edges -> empty state cleanly explains granularity
    await user.selectOptions(screen.getByLabelText('Edge Basis'), 'implements');
    expect(
      await screen.findByText(/No class & interface nodes were recorded for 'implements' edges/i),
    ).toBeInTheDocument();
  });

  it('displays non-zero inherits & implements class/interface metrics and empty-graph states cleanly', async () => {
    const user = userEvent.setup();
    vi.spyOn(analysisApi, 'getMetrics').mockImplementation(
      async (_id, params): Promise<MetricsResponse> => {
        const kind = params?.edgeKind ?? 'depends_on';
        if (kind === 'inherits') {
          return {
            ...MOCK_METRICS,
            analysis_edge_kind: 'inherits',
            cycles: [],
            summary: {
              ...MOCK_METRICS.summary,
              edges_by_kind: { inherits: 1 } as Record<string, number>,
              cycle_count: 0,
              nodes_in_cycles: 0,
            },
          node_metrics: [
            {
              node_id: 'BaseEntity.java::BaseEntity',
              name: 'BaseEntity',
              kind: 'class',
              language: 'java',
              in_degree: 1,
              out_degree: 0,
              total_degree: 1,
              direct_dependencies_count: 0,
              direct_dependents_count: 1,
              direct_dependencies: [],
              direct_dependents: ['OrderService.java::OrderService'],
              in_cycle: false,
              scc_id: null,
            },
          ],
        };
      }
      if (kind === 'implements') {
        return {
          ...MOCK_METRICS,
          analysis_edge_kind: 'implements',
          cycles: [],
          summary: {
            ...MOCK_METRICS.summary,
            edges_by_kind: { implements: 1 } as Record<string, number>,
            cycle_count: 0,
            nodes_in_cycles: 0,
          },
          node_metrics: [
            {
              node_id: 'Identifiable.java::Identifiable',
              name: 'Identifiable',
              kind: 'interface',
              language: 'java',
              in_degree: 2,
              out_degree: 0,
              total_degree: 2,
              direct_dependencies_count: 0,
              direct_dependents_count: 2,
              direct_dependencies: [],
              direct_dependents: ['BaseEntity.java::BaseEntity', 'User.java::User'],
              in_cycle: false,
              scc_id: null,
            },
          ],
        };
      }
      return {
        ...MOCK_METRICS,
        analysis_edge_kind: kind,
        cycles: [],
        summary: {
          ...MOCK_METRICS.summary,
          total_nodes: 0,
          total_edges: 0,
          edges_by_kind: {},
          cycle_count: 0,
          nodes_in_cycles: 0,
        },
        node_metrics: [],
      };
    });

    renderWithAppProviders(<CodeMetricsPage />);
    expect(
      await screen.findByText(/No file nodes were recorded for 'depends_on' edges in this run/i),
    ).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Edge Basis'), 'inherits');
    expect(await screen.findByText('BaseEntity')).toBeInTheDocument();
    expect(screen.getByText(/Granularity: Class & Interface nodes/i)).toBeInTheDocument();
    expect(screen.queryByText(/Granularity: File nodes/i)).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Edge Basis'), 'implements');
    expect(await screen.findByText('Identifiable')).toBeInTheDocument();
    expect(screen.getByText(/Granularity: Class & Interface nodes/i)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Edge Basis'), 'imports');
    expect(
      await screen.findByText(/Granularity: File, Module, Package, Class, Interface & Function nodes/i),
    ).toBeInTheDocument();
  });

  it('updates DependencyAnalysisPage edge kind filters, granularity labels, and empty states', async () => {
    const user = userEvent.setup();
    vi.spyOn(graphApi, 'getGraph').mockImplementation(async (_id, params) => {
      if (params?.edgeKind?.includes('calls')) {
        return {
          project_id: 'proj-101',
          run_id: 'run-201',
          schema_version: '1.0.0',
          filters_applied: { edgeKind: ['calls'] },
          total_matching_nodes: 2,
          truncated: false,
          nodes: [
            {
              id: 'OrderService.java::process(1)',
              name: 'process',
              kind: 'method',
              language: 'java',
              file_path: 'OrderService.java',
              start_line: 10,
              end_line: 20,
            },
            {
              id: 'worker.py::run',
              name: 'run',
              kind: 'function',
              language: 'python',
              file_path: 'worker.py',
              start_line: 5,
              end_line: 12,
            },
          ],
          edges: [
            {
              source: 'OrderService.java::process(1)',
              target: 'worker.py::run',
              kind: 'calls',
              evidence_file: 'OrderService.java',
              evidence_line: 15,
              confidence: 'static',
            },
          ],
        };
      }
      return {
        project_id: 'proj-101',
        run_id: 'run-201',
        schema_version: '1.0.0',
        filters_applied: { edgeKind: params?.edgeKind ?? ['depends_on'] },
        total_matching_nodes: 0,
        truncated: false,
        nodes: [],
        edges: [],
      };
    });

    const depMetricsSpy = vi.spyOn(analysisApi, 'getMetrics').mockImplementation(async (_id, params) => ({
      ...MOCK_METRICS,
      analysis_edge_kind: params?.edgeKind ?? 'depends_on',
      summary: {
        ...MOCK_METRICS.summary,
        edges_by_kind: { depends_on: 2, calls: 1 },
      },
    }));

    renderWithAppProviders(<DependencyAnalysisPage />);
    expect(await screen.findByText('File-Level depends_on')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Edge kind filter'), 'calls');

    await waitFor(() => {
      expect(depMetricsSpy).toHaveBeenCalledWith(
        'proj-101',
        expect.objectContaining({ edgeKind: 'calls' }),
        expect.any(AbortSignal),
      );
    });

    expect(await screen.findByText('Call Edges (Functions & Methods)')).toBeInTheDocument();
    expect(
      screen.getByText(/Strongly connected components on calls edges \(Function & Method nodes\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText('[java · method]')).toBeInTheDocument();

    // Switching to an edgeKind with zero edges renders informative empty state
    await user.selectOptions(screen.getByLabelText('Edge kind filter'), 'implements');
    expect(
      await screen.findByText(/No implements relationships matched your current filters/i),
    ).toBeInTheDocument();
  });
});
