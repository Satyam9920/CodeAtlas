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
    const instance = {
      on: vi.fn(),
      off: vi.fn(),
      batch: vi.fn((fn: () => void) => fn()),
      elements: vi.fn(() => emptyCollection),
      nodes: vi.fn(() => emptyCollection),
      edges: vi.fn(() => emptyCollection),
      getElementById: vi.fn(() => emptyCollection),
      zoom: vi.fn(() => 1),
      fit: vi.fn(),
      layout: vi.fn(() => ({ run: vi.fn() })),
      destroy: vi.fn(),
    };
    return instance;
  };
  return {
    default: vi.fn(() => createMockCy()),
  };
});

import { AppRoutes } from '@/routes/AppRoutes';
import { ArchitectureMapPage } from '@/pages/ArchitectureMapPage';
import { ChangeImpactPage } from '@/pages/ChangeImpactPage';
import { analysisApi, graphApi, healthApi, projectsApi } from '@/services/apiClient';
import {
  MOCK_GRAPH,
  MOCK_HEALTH,
  MOCK_IMPACT,
  MOCK_METRICS,
  MOCK_NODE_DETAIL,
  MOCK_PAGINATED_PROJECTS,
  MOCK_PROJECT_DETAIL,
  MOCK_RUN,
  renderWithAppProviders,
} from './fixtures';

describe('ArchitectureMapPage and ChangeImpactPage integration flows', () => {
  beforeEach(() => {
    window.localStorage.setItem('codeatlas.activeProjectId', 'proj-101');
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue(MOCK_PAGINATED_PROJECTS);
    vi.spyOn(projectsApi, 'getProject').mockResolvedValue(MOCK_PROJECT_DETAIL);
    vi.spyOn(projectsApi, 'listRuns').mockResolvedValue([MOCK_RUN]);
    vi.spyOn(graphApi, 'getGraph').mockResolvedValue(MOCK_GRAPH);
    vi.spyOn(graphApi, 'getNodeDetails').mockResolvedValue(MOCK_NODE_DETAIL);
    vi.spyOn(analysisApi, 'getMetrics').mockResolvedValue(MOCK_METRICS);
    vi.spyOn(analysisApi, 'getImpact').mockResolvedValue(MOCK_IMPACT);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders ArchitectureMapPage with live graph metrics, cycle banner, and filter controls', async () => {
    renderWithAppProviders(<ArchitectureMapPage />);

    expect(await screen.findByRole('heading', { name: 'Architecture Map' })).toBeInTheDocument();
    expect(await screen.findByText('Detected Cycles (1)')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search node or file...')).toBeInTheDocument();
    expect(screen.getByLabelText('Language filter')).toBeInTheDocument();
  });

  it('renders ChangeImpactPage with static estimate disclaimer, counts, and expandable evidence path', async () => {
    const user = userEvent.setup();
    renderWithAppProviders(<ChangeImpactPage />, [
      '/impact?projectId=proj-101&nodeId=file%3ABillingClient.java&maxHops=3',
    ]);

    expect(
      await screen.findByText(/Static reverse-dependency estimate; runtime reflection/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Potential Impact Set')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Affected Components (2)')).toBeInTheDocument();
    });

    // Expand dependency path evidence for OrderService.java
    const toggleBtn = screen.getByRole('button', {
      name: /Toggle path evidence for OrderService\.java/i,
    });
    await user.click(toggleBtn);

    expect(await screen.findByText('Dependency Path Evidence')).toBeInTheDocument();
    expect(screen.getByText(/src\/main\/java\/OrderService\.java:4/)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Highlight in Architecture Map/i }),
    ).toBeInTheDocument();
  });

  it('resets selected node, focus neighborhood, and stale query params when switching projects (FE-1)', async () => {
    const user = userEvent.setup();
    const project2Summary = {
      project_id: 'proj-202',
      name: 'python-service-sample',
      created_at: '2026-11-30T10:00:00Z',
      language_summary: { java_files: 0, python_files: 3, total_supported_files: 3 },
      status: 'COMPLETED' as const,
    };
    const project2Run = { ...MOCK_RUN, run_id: 'run-202', project_id: 'proj-202' };
    const project2Detail = {
      ...MOCK_PROJECT_DETAIL,
      project_id: 'proj-202',
      run_id: 'run-202',
      name: 'python-service-sample',
      latest_run: project2Run,
    };

    vi.spyOn(healthApi, 'getHealth').mockResolvedValue(MOCK_HEALTH);
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue({
      items: [MOCK_PAGINATED_PROJECTS.items[0], project2Summary],
      page: 0,
      size: 100,
      total_items: 2,
    });
    vi.spyOn(projectsApi, 'getProject').mockImplementation(async (id) =>
      id === 'proj-202' ? project2Detail : MOCK_PROJECT_DETAIL,
    );
    vi.spyOn(projectsApi, 'listRuns').mockImplementation(async (id) =>
      id === 'proj-202' ? [project2Run] : [MOCK_RUN],
    );
    const getGraphSpy = vi.spyOn(graphApi, 'getGraph').mockImplementation(async (id) => ({
      ...MOCK_GRAPH,
      project_id: id,
      run_id: id === 'proj-202' ? 'run-202' : 'run-201',
    }));
    const getNodeDetailsSpy = vi.spyOn(graphApi, 'getNodeDetails').mockResolvedValue(MOCK_NODE_DETAIL);

    renderWithAppProviders(<AppRoutes />, [
      '/architecture?projectId=proj-101&nodeId=file%3AOrderService.java',
    ]);

    // Initial deep-linked node is inspected
    expect(await screen.findByRole('button', { name: 'Focus Neighborhood' })).toBeInTheDocument();
    expect(getNodeDetailsSpy).toHaveBeenCalledWith(
      'proj-101',
      'file:OrderService.java',
      'run-201',
      expect.any(AbortSignal),
    );

    // Focus its neighborhood before switching projects
    await user.click(screen.getByRole('button', { name: 'Focus Neighborhood' }));
    expect(await screen.findByRole('button', { name: 'Clear focus node' })).toBeInTheDocument();

    getNodeDetailsSpy.mockClear();
    getGraphSpy.mockClear();

    // Switch active project via Header selector -> inspector, focus, and URL params reset cleanly
    await user.selectOptions(screen.getByLabelText('Active project'), 'proj-202');

    await waitFor(() => {
      expect(getGraphSpy).toHaveBeenCalledWith(
        'proj-202',
        expect.not.objectContaining({ focusNodeId: 'file:OrderService.java' }),
        expect.any(AbortSignal),
      );
    });

    expect(
      await screen.findByText(/Click any node or dependency edge on the canvas to inspect/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear focus node' })).not.toBeInTheDocument();
    expect(getNodeDetailsSpy).not.toHaveBeenCalled();
    expect(getGraphSpy).toHaveBeenCalledTimes(1);
  });

  it('clears stale ?nodeId without ?projectId when switching projects via Header without extra reloads (FE-1)', async () => {
    const user = userEvent.setup();
    const project2Summary = {
      project_id: 'proj-202',
      name: 'python-service-sample',
      created_at: '2026-11-30T10:00:00Z',
      language_summary: { java_files: 0, python_files: 3, total_supported_files: 3 },
      status: 'COMPLETED' as const,
    };
    const project2Run = { ...MOCK_RUN, run_id: 'run-202', project_id: 'proj-202' };
    const project2Detail = {
      ...MOCK_PROJECT_DETAIL,
      project_id: 'proj-202',
      run_id: 'run-202',
      name: 'python-service-sample',
      latest_run: project2Run,
    };

    vi.spyOn(healthApi, 'getHealth').mockResolvedValue(MOCK_HEALTH);
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue({
      items: [MOCK_PAGINATED_PROJECTS.items[0], project2Summary],
      page: 0,
      size: 100,
      total_items: 2,
    });
    vi.spyOn(projectsApi, 'getProject').mockImplementation(async (id) =>
      id === 'proj-202' ? project2Detail : MOCK_PROJECT_DETAIL,
    );
    vi.spyOn(projectsApi, 'listRuns').mockImplementation(async (id) =>
      id === 'proj-202' ? [project2Run] : [MOCK_RUN],
    );
    const getGraphSpy = vi.spyOn(graphApi, 'getGraph').mockImplementation(async (id) => ({
      ...MOCK_GRAPH,
      project_id: id,
      run_id: id === 'proj-202' ? 'run-202' : 'run-201',
    }));
    const getNodeDetailsSpy = vi.spyOn(graphApi, 'getNodeDetails').mockResolvedValue(MOCK_NODE_DETAIL);

    // Initial deep-link only sets ?nodeId= (no ?projectId=); relies on persisted proj-101
    renderWithAppProviders(<AppRoutes />, ['/architecture?nodeId=file%3AOrderService.java']);

    expect(await screen.findByRole('button', { name: 'Focus Neighborhood' })).toBeInTheDocument();
    getNodeDetailsSpy.mockClear();
    getGraphSpy.mockClear();

    await user.selectOptions(screen.getByLabelText('Active project'), 'proj-202');

    await waitFor(() => {
      expect(getGraphSpy).toHaveBeenCalledWith(
        'proj-202',
        expect.not.objectContaining({ focusNodeId: expect.anything() }),
        expect.any(AbortSignal),
      );
    });

    expect(
      await screen.findByText(/Click any node or dependency edge on the canvas to inspect/i),
    ).toBeInTheDocument();
    expect(getNodeDetailsSpy).not.toHaveBeenCalled();
    expect(getGraphSpy).toHaveBeenCalledTimes(1);
  });

  it('still selects target node when navigating directly to /architecture with ?projectId and ?nodeId (FE-1)', async () => {
    const project2Detail = {
      ...MOCK_PROJECT_DETAIL,
      project_id: 'proj-202',
      run_id: 'run-202',
      name: 'python-service-sample',
      latest_run: { ...MOCK_RUN, run_id: 'run-202', project_id: 'proj-202' },
    };
    const project2NodeDetail = {
      project_id: 'proj-202',
      run_id: 'run-202',
      node: {
        id: 'app/main.py',
        name: 'main.py',
        kind: 'file' as const,
        language: 'python' as const,
        file_path: 'app/main.py',
        start_line: 1,
        end_line: 40,
      },
      incoming_edges: [],
      outgoing_edges: [],
    };

    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue({
      items: [
        MOCK_PAGINATED_PROJECTS.items[0],
        {
          project_id: 'proj-202',
          name: 'python-service-sample',
          created_at: '2026-11-30T10:00:00Z',
          language_summary: { java_files: 0, python_files: 3, total_supported_files: 3 },
          status: 'COMPLETED',
        },
      ],
      page: 0,
      size: 100,
      total_items: 2,
    });
    vi.spyOn(projectsApi, 'getProject').mockImplementation(async (id) =>
      id === 'proj-202' ? project2Detail : MOCK_PROJECT_DETAIL,
    );
    vi.spyOn(projectsApi, 'listRuns').mockImplementation(async (id) => [
      { ...MOCK_RUN, run_id: id === 'proj-202' ? 'run-202' : 'run-201', project_id: id },
    ]);
    const getNodeDetailsSpy = vi
      .spyOn(graphApi, 'getNodeDetails')
      .mockResolvedValue(project2NodeDetail);

    renderWithAppProviders(<ArchitectureMapPage />, [
      '/architecture?projectId=proj-202&nodeId=app%2Fmain.py',
    ]);

    expect(await screen.findByText('main.py')).toBeInTheDocument();
    expect(getNodeDetailsSpy).toHaveBeenCalledWith(
      'proj-202',
      'app/main.py',
      'run-202',
      expect.any(AbortSignal),
    );
    expect(getNodeDetailsSpy).not.toHaveBeenCalledWith(
      'proj-101',
      'app/main.py',
      expect.anything(),
      expect.anything(),
    );
  });

  it('resets selected target node cleanly without stale impact calls when switching projects on ChangeImpactPage', async () => {
    const user = userEvent.setup();
    const project2Summary = {
      project_id: 'proj-202',
      name: 'python-service-sample',
      created_at: '2026-11-30T10:00:00Z',
      language_summary: { java_files: 0, python_files: 3, total_supported_files: 3 },
      status: 'COMPLETED' as const,
    };
    const project2Run = { ...MOCK_RUN, run_id: 'run-202', project_id: 'proj-202' };
    const project2Detail = {
      ...MOCK_PROJECT_DETAIL,
      project_id: 'proj-202',
      run_id: 'run-202',
      name: 'python-service-sample',
      latest_run: project2Run,
    };
    const pythonGraph = {
      ...MOCK_GRAPH,
      project_id: 'proj-202',
      run_id: 'run-202',
      nodes: [
        {
          id: 'app/main.py',
          name: 'main.py',
          kind: 'file' as const,
          language: 'python' as const,
          file_path: 'app/main.py',
          start_line: 1,
          end_line: 25,
        },
      ],
      edges: [],
    };
    const pythonImpact = {
      ...MOCK_IMPACT,
      project_id: 'proj-202',
      run_id: 'run-202',
      target_node: pythonGraph.nodes[0],
      total_impacted_nodes: 0,
      direct_impact_count: 0,
      indirect_impact_count: 0,
      impacted_nodes: [],
    };

    vi.spyOn(healthApi, 'getHealth').mockResolvedValue(MOCK_HEALTH);
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue({
      items: [MOCK_PAGINATED_PROJECTS.items[0], project2Summary],
      page: 0,
      size: 100,
      total_items: 2,
    });
    vi.spyOn(projectsApi, 'getProject').mockImplementation(async (id) =>
      id === 'proj-202' ? project2Detail : MOCK_PROJECT_DETAIL,
    );
    vi.spyOn(projectsApi, 'listRuns').mockImplementation(async (id) =>
      id === 'proj-202' ? [project2Run] : [MOCK_RUN],
    );
    vi.spyOn(graphApi, 'getGraph').mockImplementation(async (id) =>
      id === 'proj-202' ? pythonGraph : MOCK_GRAPH,
    );
    const getImpactSpy = vi
      .spyOn(analysisApi, 'getImpact')
      .mockImplementation(async (id) => (id === 'proj-202' ? pythonImpact : MOCK_IMPACT));

    renderWithAppProviders(<AppRoutes />, [
      '/impact?projectId=proj-101&nodeId=file%3ABillingClient.java&maxHops=3',
    ]);

    expect(await screen.findByText('Affected Components (2)')).toBeInTheDocument();
    getImpactSpy.mockClear();

    await user.selectOptions(screen.getByLabelText('Active project'), 'proj-202');

    await waitFor(() => {
      expect(getImpactSpy).toHaveBeenCalledWith(
        'proj-202',
        expect.objectContaining({ nodeId: 'app/main.py' }),
        expect.any(AbortSignal),
      );
    });

    expect(getImpactSpy).not.toHaveBeenCalledWith(
      'proj-202',
      expect.objectContaining({ nodeId: 'file:BillingClient.java' }),
      expect.any(AbortSignal),
    );
  });
});
