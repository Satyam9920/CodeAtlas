import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { DependencyAnalysisPage } from '@/pages/DependencyAnalysisPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { analysisApi, ApiClientError, graphApi, healthApi, projectsApi } from '@/services/apiClient';
import {
  MOCK_GRAPH,
  MOCK_HEALTH,
  MOCK_METRICS,
  MOCK_PAGINATED_PROJECTS,
  MOCK_PROJECT_DETAIL,
  MOCK_RUN,
  renderWithAppProviders,
} from './fixtures';

describe('Phase 7A regression tests for accessibility, error recovery, and mobile shell', () => {
  beforeEach(() => {
    window.localStorage.setItem('codeatlas.activeProjectId', 'proj-101');
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue(MOCK_PAGINATED_PROJECTS);
    vi.spyOn(projectsApi, 'getProject').mockResolvedValue(MOCK_PROJECT_DETAIL);
    vi.spyOn(projectsApi, 'listRuns').mockResolvedValue([MOCK_RUN]);
    vi.spyOn(healthApi, 'getHealth').mockResolvedValue(MOCK_HEALTH);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens mobile navigation dialog and closes cleanly on Escape key', async () => {
    const user = userEvent.setup();
    vi.spyOn(analysisApi, 'getMetrics').mockResolvedValue(MOCK_METRICS);

    renderWithAppProviders(<AppRoutes />, ['/']);

    const openMenuBtn = await screen.findByRole('button', { name: 'Open navigation menu' });
    await user.click(openMenuBtn);

    const dialog = await screen.findByRole('dialog', { name: 'Mobile navigation' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText('Schema v1.0.0 · Ready')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Mobile navigation' })).not.toBeInTheDocument();
    });
  });

  it('surfaces active run metrics failures on OverviewPage and recovers on retry', async () => {
    const user = userEvent.setup();
    const metricsSpy = vi
      .spyOn(analysisApi, 'getMetrics')
      .mockRejectedValueOnce(new ApiClientError('BACKEND_UNREACHABLE', 'Gateway timeout', 504))
      .mockResolvedValueOnce(MOCK_METRICS);

    renderWithAppProviders(<OverviewPage />);

    expect(await screen.findByText('Unable to load active run metrics')).toBeInTheDocument();
    const retryBtn = screen.getByRole('button', { name: /Retry/i });
    await user.click(retryBtn);

    await waitFor(() => {
      expect(metricsSpy).toHaveBeenCalledTimes(2);
      expect(screen.queryByText('Unable to load active run metrics')).not.toBeInTheDocument();
    });
  });

  it('exposes retry recovery and aria-sort state on DependencyAnalysisPage', async () => {
    const user = userEvent.setup();
    vi.spyOn(graphApi, 'getGraph')
      .mockRejectedValueOnce(new ApiClientError('HTTP_500', 'Transient error', 500))
      .mockResolvedValue(MOCK_GRAPH);
    vi.spyOn(analysisApi, 'getMetrics').mockResolvedValue(MOCK_METRICS);

    renderWithAppProviders(<DependencyAnalysisPage />);

    expect(await screen.findByText('Failed to load dependency analysis')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Retry/i }));

    const sourceSortBtn = await screen.findByRole('button', { name: /Source/i });
    const th = sourceSortBtn.closest('th');
    expect(th).toHaveAttribute('aria-sort', 'ascending');

    await user.click(sourceSortBtn);
    expect(th).toHaveAttribute('aria-sort', 'descending');
  });
});
