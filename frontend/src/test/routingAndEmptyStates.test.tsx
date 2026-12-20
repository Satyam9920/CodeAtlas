import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { AppRoutes } from '@/routes/AppRoutes';
import { healthApi, projectsApi } from '@/services/apiClient';
import { MOCK_HEALTH, renderWithAppProviders } from './fixtures';

describe('Routing and empty state rendering across all CodeAtlas routes', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.spyOn(projectsApi, 'listProjects').mockResolvedValue({
      items: [],
      page: 0,
      size: 100,
      total_items: 0,
    });
    vi.spyOn(healthApi, 'getHealth').mockResolvedValue(MOCK_HEALTH);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Overview empty state cleanly when no projects exist', async () => {
    renderWithAppProviders(<AppRoutes />, ['/']);

    expect(await screen.findByText('No analyzed repositories yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Upload Repository ZIP/i })).toBeInTheDocument();
  });

  it.each([
    { path: '/projects', heading: 'Projects', emptyText: 'No projects uploaded yet' },
    {
      path: '/architecture',
      heading: 'Architecture Map',
      emptyText: 'No active repository selected',
    },
    {
      path: '/dependencies',
      heading: 'Dependency Analysis',
      emptyText: 'No active repository selected',
    },
    { path: '/impact', heading: 'Change Impact', emptyText: 'No project selected' },
    { path: '/metrics', heading: 'Code Metrics', emptyText: 'No project selected' },
    { path: '/reports', heading: 'Reports', emptyText: 'No reports available' },
  ])('renders $path cleanly with real view and empty state', async ({ path, heading, emptyText }) => {
    renderWithAppProviders(<AppRoutes />, [path]);

    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(emptyText)).toBeInTheDocument();
    });
  });

  it('renders Settings page with live system health readout', async () => {
    renderWithAppProviders(<AppRoutes />, ['/settings']);

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(await screen.findByText('Service Health Telemetry')).toBeInTheDocument();
    expect(screen.getByText('Spring Boot Gateway')).toBeInTheDocument();
    expect(screen.getByText('Python FastAPI Engine')).toBeInTheDocument();
    expect(await screen.findAllByText('UP')).not.toHaveLength(0);
  });

  it('renders NotFoundPage on unknown routes', async () => {
    renderWithAppProviders(<AppRoutes />, ['/unknown-route']);
    expect(await screen.findByRole('heading', { name: 'Route Not Found' })).toBeInTheDocument();
    expect(screen.getByText('404 — Unknown Route')).toBeInTheDocument();
  });
});
