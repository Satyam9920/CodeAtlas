import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type Page, type TestInfo } from '@playwright/test';

interface E2ERuntimeState {
  urls: {
    python: string;
    backend: string;
    frontend: string;
  };
  dbPath: string;
  fixtures: {
    javaZip: string;
    pythonZip: string;
    mixedZip: string;
    acyclicZip: string;
    zipSlipZip: string;
    invalidTextFile: string;
  };
}

let state: E2ERuntimeState;

function readE2EState(): E2ERuntimeState {
  const runtimeDir =
    process.env.E2E_RUNTIME_DIR || path.join(os.tmpdir(), 'codeatlas-e2e-runtime');
  const statePath = path.join(runtimeDir, 'runtime-state.json');
  if (!fs.existsSync(statePath)) {
    throw new Error(`E2E runtime state file not found at ${statePath}.`);
  }
  return JSON.parse(fs.readFileSync(statePath, 'utf-8')) as E2ERuntimeState;
}

function attachRuntimeMonitors(page: Page, allowHttpError = false) {
  const pageErrors: string[] = [];
  const consoleLogs: string[] = [];
  const consoleErrors: string[] = [];
  const httpErrors: string[] = [];
  const failedRequests: string[] = [];

  const onPageError = (err: Error) => {
    pageErrors.push(err.message);
  };
  const onConsole = (msg: { type: () => string; text: () => string; location: () => { url?: string } }) => {
    const loc = msg.location()?.url || '';
    const text = msg.text();
    const entry = loc ? `[${msg.type()}] ${text} (${loc})` : `[${msg.type()}] ${text}`;
    consoleLogs.push(entry);
    if (msg.type() === 'error') {
      if (loc.includes('fonts.googleapis.com') || loc.includes('fonts.gstatic.com')) {
        return;
      }
      if (allowHttpError && text.startsWith('Failed to load resource: the server responded with a status of')) {
        return;
      }
      consoleErrors.push(entry);
    }
  };
  const onResponse = (res: { status: () => number; url: () => string }) => {
    if (!allowHttpError && res.status() >= 400) {
      httpErrors.push(`${res.status()} ${res.url()}`);
    }
  };
  const onRequestFailed = (req: { url: () => string; failure: () => { errorText?: string } | null }) => {
    const url = req.url();
    const reason = req.failure()?.errorText || 'failed';
    // External font stylesheets cannot resolve in offline sandboxes; monitor local/app requests strictly.
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost')) {
      return;
    }
    if (!reason.includes('ERR_ABORTED')) {
      failedRequests.push(`${url} (${reason})`);
    }
  };

  page.on('pageerror', onPageError);
  page.on('console', onConsole);
  page.on('response', onResponse);
  page.on('requestfailed', onRequestFailed);

  return {
    assertClean() {
      expect(pageErrors, 'Uncaught page errors').toEqual([]);
      expect(failedRequests, 'Failed network requests').toEqual([]);
      expect(httpErrors, 'Unexpected HTTP >= 400 responses').toEqual([]);
      expect(consoleErrors, 'Console errors').toEqual([]);
    },
    async finish(testInfo: TestInfo) {
      page.off('pageerror', onPageError);
      page.off('console', onConsole);
      page.off('response', onResponse);
      page.off('requestfailed', onRequestFailed);

      if (testInfo.status !== testInfo.expectedStatus) {
        const dump = [
          '=== PAGE ERRORS ===',
          ...(pageErrors.length ? pageErrors : ['(none)']),
          '=== FAILED REQUESTS ===',
          ...(failedRequests.length ? failedRequests : ['(none)']),
          '=== HTTP ERRORS ===',
          ...(httpErrors.length ? httpErrors : ['(none)']),
          '=== CONSOLE LOGS ===',
          ...(consoleLogs.length ? consoleLogs : ['(none)']),
        ].join('\n');
        await testInfo.attach('browser-diagnostics.txt', {
          body: dump,
          contentType: 'text/plain',
        });
      }
    },
  };
}

async function selectActiveProjectByName(page: Page, projectName: string) {
  const projectSelect = page.getByLabel('Active project');
  await expect(projectSelect).toBeVisible();
  const targetOption = projectSelect.locator('option', { hasText: projectName }).first();
  await expect(targetOption).toHaveCount(1);
  const projectId = await targetOption.getAttribute('value');
  expect(projectId).toBeTruthy();
  await projectSelect.selectOption(projectId!);
  return projectId!;
}

async function uploadProjectZip(
  page: Page,
  zipPath: string,
  projectName: string,
) {
  await page.goto('/projects');
  await expect(page.getByRole('heading', { name: 'Projects', exact: true, level: 1 })).toBeVisible();

  await page.getByLabel('Choose ZIP repository file').setInputFiles(zipPath);
  await page.getByLabel('Project Name (optional)').fill(projectName);

  const uploadBtn = page.getByRole('button', { name: 'Upload & Analyze' });
  await expect(uploadBtn).toBeEnabled();
  await uploadBtn.click();

  const row = page.locator('tbody tr', { hasText: projectName }).first();
  await expect(row).toBeVisible({ timeout: 45_000 });
  await expect(row).toContainText('COMPLETED', { timeout: 45_000 });
  await expect(page.getByText('Selected Project Details', { exact: true })).toBeVisible();

  return row;
}

test.describe.serial('CodeAtlas End-to-End Critical User Journeys', () => {
  test.beforeAll(() => {
    state = readE2EState();
    expect(state.dbPath).toContain('codeatlas-e2e-runtime');
  });

  test.afterAll(async ({ request }) => {
    // Clean up any projects remaining in the isolated E2E backend even if intermediate tests failed.
    if (!state?.urls?.backend) return;
    try {
      const listResp = await request.get(`${state.urls.backend}/api/projects?size=100`);
      if (!listResp.ok()) return;
      const body = (await listResp.json()) as { projects?: Array<{ project_id: string }> };
      for (const proj of body.projects ?? []) {
        await request.delete(`${state.urls.backend}/api/projects/${encodeURIComponent(proj.project_id)}`);
      }
    } catch {
      // Best-effort API cleanup; globalTeardown also deletes the isolated temp DB & workspace root.
    }
  });

  test('A1. App startup renders empty dashboard and navigates all 8 sidebar routes without errors', async ({
    page,
  }, testInfo) => {
    const monitor = attachRuntimeMonitors(page);
    try {
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'Overview', exact: true, level: 1 })).toBeVisible();
      await expect(page.getByText('API UP', { exact: true })).toBeVisible();
      await expect(page.getByText('No analyzed repositories yet', { exact: true })).toBeVisible();

      const sidebarNav = page.getByRole('navigation', { name: 'Main navigation' });
      const routes: Array<{ label: string; urlPattern: RegExp; heading: string; emptyText?: string }> = [
        {
          label: 'Projects',
          urlPattern: /\/projects$/,
          heading: 'Projects',
          emptyText: 'No projects uploaded yet',
        },
        {
          label: 'Architecture Map',
          urlPattern: /\/architecture$/,
          heading: 'Architecture Map',
          emptyText: 'No active repository selected',
        },
        {
          label: 'Dependency Analysis',
          urlPattern: /\/dependencies$/,
          heading: 'Dependency Analysis',
          emptyText: 'No active repository selected',
        },
        {
          label: 'Change Impact',
          urlPattern: /\/impact$/,
          heading: 'Change Impact',
          emptyText: 'No project selected',
        },
        {
          label: 'Code Metrics',
          urlPattern: /\/metrics$/,
          heading: 'Code Metrics',
          emptyText: 'No project selected',
        },
        {
          label: 'Reports',
          urlPattern: /\/reports$/,
          heading: 'Reports',
          emptyText: 'No reports available',
        },
        { label: 'Settings', urlPattern: /\/settings$/, heading: 'Settings' },
        { label: 'Overview', urlPattern: /\/$/, heading: 'Overview' },
      ];

      for (const route of routes) {
        await sidebarNav.getByRole('link', { name: route.label, exact: true }).click();
        await expect(page).toHaveURL(route.urlPattern);
        await expect(
          page.getByRole('heading', { name: route.heading, exact: true, level: 1 }),
        ).toBeVisible();
        if (route.emptyText) {
          await expect(page.getByText(route.emptyText, { exact: true })).toBeVisible();
        }
        if (route.label === 'Settings') {
          await expect(page.getByText(state.urls.backend, { exact: true })).toBeVisible();
          await expect(page.getByText('Spring Boot Gateway', { exact: true })).toBeVisible();
          await expect(page.getByText('SQLite Persistence', { exact: true })).toBeVisible();
          await expect(page.getByText('Python FastAPI Engine', { exact: true })).toBeVisible();
        }
      }

      monitor.assertClean();
    } finally {
      await monitor.finish(testInfo);
    }
  });

  test('B1. Upload valid Java sample ZIP (java-sample-mini) and open Architecture Map', async ({
    page,
  }, testInfo) => {
    const monitor = attachRuntimeMonitors(page);
    try {
      const row = await uploadProjectZip(page, state.fixtures.javaZip, 'java-sample-mini');
      await expect(row).toContainText('Java (5)');

      await row.getByRole('button', { name: 'Open' }).click();
      await expect(page).toHaveURL(/\/architecture/);

      const graphWrapper = page.getByTestId('cytoscape-canvas');
      await expect(graphWrapper).toBeVisible();
      const nodeCount = Number(await graphWrapper.getAttribute('data-node-count'));
      const edgeCount = Number(await graphWrapper.getAttribute('data-edge-count'));
      expect(nodeCount).toBeGreaterThan(0);
      expect(edgeCount).toBeGreaterThan(0);

      const canvasBox = await graphWrapper.locator('canvas').first().boundingBox();
      expect(canvasBox).not.toBeNull();
      expect(canvasBox!.width).toBeGreaterThan(200);
      expect(canvasBox!.height).toBeGreaterThan(200);

      monitor.assertClean();
    } finally {
      await monitor.finish(testInfo);
    }
  });

  test('B2. Upload valid Python sample ZIP (python-sample-mini) and verify directory listing', async ({
    page,
  }, testInfo) => {
    const monitor = attachRuntimeMonitors(page);
    try {
      const row = await uploadProjectZip(page, state.fixtures.pythonZip, 'python-sample-mini');
      await expect(row).toContainText('Python (5)');
      await expect(page.getByText('Selected Project Details', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Active project')).toContainText('python-sample-mini');

      monitor.assertClean();
    } finally {
      await monitor.finish(testInfo);
    }
  });

  test('B3. Upload mixed & acyclic fixtures and exercise directory filters + empty search state', async ({
    page,
  }, testInfo) => {
    const monitor = attachRuntimeMonitors(page);
    try {
      const mixedRow = await uploadProjectZip(page, state.fixtures.mixedZip, 'mixed-polyglot-mini');
      await expect(mixedRow).toContainText('Java (3)');
      await expect(mixedRow).toContainText('Python (4)');

      const acyclicRow = await uploadProjectZip(page, state.fixtures.acyclicZip, 'acyclic-dag-mini');
      await expect(acyclicRow).toContainText('Java (4)');
      await expect(page.getByText('4 PROJECT(S)', { exact: true })).toBeVisible();

      // Verify language filter and search empty state on Repository Directory table
      const directoryTbody = page.locator('tbody').first();
      await page.getByLabel('Filter by language').selectOption('python');
      await expect(directoryTbody.locator('tr')).toHaveCount(1);
      await expect(directoryTbody).toContainText('python-sample-mini');

      await page.getByLabel('Filter by language').selectOption('mixed');
      await expect(directoryTbody.locator('tr')).toHaveCount(1);
      await expect(directoryTbody).toContainText('mixed-polyglot-mini');

      await page.getByLabel('Filter by language').selectOption('all');
      await page.getByPlaceholder('Filter by name or ID...').fill('does-not-exist-repo');
      await expect(page.getByText('No matching projects', { exact: true })).toBeVisible();
      await page.getByPlaceholder('Filter by name or ID...').fill('');

      monitor.assertClean();
    } finally {
      await monitor.finish(testInfo);
    }
  });

  test('C1. Architecture Map node selection, inspector details, filters, search, and FE-1 project switch', async ({
    page,
  }, testInfo) => {
    const monitor = attachRuntimeMonitors(page);
    try {
      await page.goto('/architecture');
      await expect(
        page.getByRole('heading', { name: 'Architecture Map', exact: true, level: 1 }),
      ).toBeVisible();

      await selectActiveProjectByName(page, 'mixed-polyglot-mini');

      const graphWrapper = page.getByTestId('cytoscape-canvas');
      await expect(graphWrapper).toBeVisible();
      const initialFileNodes = Number(await graphWrapper.getAttribute('data-node-count'));
      expect(initialFileNodes).toBeGreaterThanOrEqual(7);

      const canvasBox = await graphWrapper.locator('canvas').first().boundingBox();
      expect(canvasBox).not.toBeNull();
      expect(canvasBox!.width).toBeGreaterThan(200);
      expect(canvasBox!.height).toBeGreaterThan(200);

      // Select a real graph node via Detected Cycles strip and verify Node Inspector details
      await expect(page.getByText('Detected Cycles (2)', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'py-worker/worker/task_runner.py' }).click();

      await expect(page.getByText('File Path', { exact: true })).toBeVisible();
      await expect(page.getByText('Coupling (In / Out)', { exact: true })).toBeVisible();
      await expect(page.getByText('1 in · 2 out', { exact: true })).toBeVisible();

      // Exercise graph filters: granularity, language, search
      await page.getByLabel('Granularity').selectOption('all');
      await expect
        .poll(async () => Number(await graphWrapper.getAttribute('data-node-count')))
        .toBeGreaterThan(initialFileNodes);

      await page.getByLabel('Language filter').selectOption('java');
      await expect(graphWrapper).toBeVisible();
      const javaAllNodes = Number(await graphWrapper.getAttribute('data-node-count'));
      expect(javaAllNodes).toBeGreaterThan(0);

      await page.getByPlaceholder('Search node or file...').fill('TaskRouter');
      await expect
        .poll(async () => Number(await graphWrapper.getAttribute('data-node-count')))
        .toBeLessThan(javaAllNodes);

      // Reset filters and select a Python node before switching projects (FE-1 live regression test)
      await page.getByPlaceholder('Search node or file...').fill('');
      await page.getByLabel('Language filter').selectOption('all');
      await page.getByLabel('Granularity').selectOption('file');
      await page.getByRole('button', { name: 'py-worker/worker/task_runner.py' }).click();
      await expect(page.getByText('1 in · 2 out', { exact: true })).toBeVisible();

      // Switch to java-sample-mini while Python node was inspected — must NOT fire stale 404
      await selectActiveProjectByName(page, 'java-sample-mini');

      await expect(page.getByText('Detected Cycles (1)', { exact: true })).toBeVisible();
      await expect(
        page.getByText(
          'Click any node or dependency edge on the canvas to inspect source coordinates and evidence.',
        ),
      ).toBeVisible();
      await expect(page.getByText('Unable to inspect node')).toHaveCount(0);

      monitor.assertClean();
    } finally {
      await monitor.finish(testInfo);
    }
  });

  test('C2. Architecture Map displays loading state, recoverable graph error UI, and Retry recovery', async ({
    page,
  }, testInfo) => {
    const monitor = attachRuntimeMonitors(page, true);
    try {
      await page.goto('/architecture');
      await selectActiveProjectByName(page, 'java-sample-mini');
      await expect(page.getByTestId('cytoscape-canvas')).toBeVisible();

      // Intercept the next graph fetch cleanly so loading + error states are deterministically verified
      let releaseFailure!: () => void;
      const failureGate = new Promise<void>((resolve) => {
        releaseFailure = resolve;
      });
      let intercepted = false;
      await page.route('**/api/projects/*/graph*', async (route) => {
        if (intercepted) {
          await route.continue();
          return;
        }
        intercepted = true;
        await failureGate;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 'E2E_GRAPH_LOAD_ERROR',
            message: 'Simulated temporary graph fetch failure.',
          }),
        });
      });

      // Trigger graph reload via granularity switch and verify loading state while gated
      await page.getByLabel('Granularity').selectOption('symbol');
      await expect(page.getByText('Rendering architecture graph...', { exact: true })).toBeVisible();
      releaseFailure();

      await expect(page.getByText('Failed to load architecture graph', { exact: true })).toBeVisible();
      await expect(page.getByText('Simulated temporary graph fetch failure.', { exact: true })).toBeVisible();

      await page.unroute('**/api/projects/*/graph*');
      await page.getByRole('button', { name: 'Retry' }).click();

      const canvas = page.getByTestId('cytoscape-canvas');
      await expect(canvas).toBeVisible();
      expect(Number(await canvas.getAttribute('data-node-count'))).toBeGreaterThan(0);

      monitor.assertClean();
    } finally {
      await monitor.finish(testInfo);
    }
  });

  test('D1. Dependency Analysis verifies cyclic vs acyclic SCC detection and INT-1 edge-kind switching', async ({
    page,
  }, testInfo) => {
    const monitor = attachRuntimeMonitors(page);
    try {
      await page.goto('/dependencies');
      await expect(
        page.getByRole('heading', { name: 'Dependency Analysis', exact: true, level: 1 }),
      ).toBeVisible();

      // Known cyclic Java fixture (BillingService <-> OrderService)
      await selectActiveProjectByName(page, 'java-sample-mini');
      await expect(page.getByText('Circular Dependencies (Tarjan SCC)', { exact: true })).toBeVisible();
      await expect(page.getByText('File-Level depends_on', { exact: true })).toBeVisible();
      await expect(page.locator('p.break-all', { hasText: 'BillingService.java' })).toBeVisible();
      await expect(page.locator('p.break-all', { hasText: 'OrderService.java' })).toBeVisible();

      const edgeFilter = page.getByLabel('Edge kind filter');
      await edgeFilter.selectOption('calls');
      await expect(page.getByText('Call Edges (Functions & Methods)', { exact: true })).toBeVisible();
      await expect(page.getByText(/edges \(Function & Method nodes\)/)).toBeVisible();

      await edgeFilter.selectOption('implements');
      await expect(
        page.getByText('Implementation Edges (Classes & Interfaces)', { exact: true }),
      ).toBeVisible();
      await expect(page.getByText(/edges \(Class & Interface nodes\)/)).toBeVisible();

      // Switch to acyclic diamond DAG fixture -> must report zero false cycles
      await edgeFilter.selectOption('depends_on');
      await selectActiveProjectByName(page, 'acyclic-dag-mini');
      await expect(
        page.getByText('No circular dependencies detected on depends_on edges.', { exact: true }),
      ).toBeVisible();
      await expect(page.locator('tbody')).toContainText('RootApp.java');

      monitor.assertClean();
    } finally {
      await monitor.finish(testInfo);
    }
  });

  test('E1. Change Impact verifies hop expansion (1 vs 3), evidence, and invalid input handling', async ({
    page,
  }, testInfo) => {
    const monitor = attachRuntimeMonitors(page, true);
    try {
      await page.goto('/impact');
      await expect(page.getByRole('heading', { name: 'Change Impact', exact: true, level: 1 })).toBeVisible();
      const javaProjectId = await selectActiveProjectByName(page, 'java-sample-mini');

      await expect(page.getByText('Potential Impact Set', { exact: true })).toBeVisible();
      await expect(
        page.getByText(/Estimated using static reverse-dependency traversal/i),
      ).toBeVisible();

      await page
        .getByLabel('Target Node', { exact: true })
        .selectOption('src/main/java/com/example/core/Identifiable.java');

      // 1-hop impact -> only BaseEntity.java directly implements Identifiable.java
      await page.getByLabel('Max Hops', { exact: true }).selectOption('1');
      await expect(page.getByText('Affected Components (1)', { exact: true })).toBeVisible();
      await expect(page.locator('tbody')).toContainText('BaseEntity.java');

      // 3-hop impact -> full 4-file downstream cascade
      await page.getByLabel('Max Hops', { exact: true }).selectOption('3');
      await expect(page.getByText('Affected Components (4)', { exact: true })).toBeVisible();
      await expect(page.locator('tbody')).toContainText('OrderService.java');
      await expect(page.locator('tbody')).toContainText('BillingService.java');
      await expect(page.locator('tbody')).toContainText('OrderController.java');

      await page.getByLabel('Toggle path evidence for OrderService.java', { exact: true }).click();
      await expect(page.getByText('Dependency Path Evidence', { exact: true })).toBeVisible();

      // Invalid UI filter & out-of-range query param safety check
      await page.getByLabel('Filter candidate target nodes').fill('no-such-node-xyz');
      await expect(page.getByText('No nodes match the current filter.', { exact: true })).toBeVisible();
      await page.getByLabel('Filter candidate target nodes').fill('');

      await page.goto(`/impact?projectId=${encodeURIComponent(javaProjectId)}&maxHops=99`);
      await expect(page.getByLabel('Max Hops', { exact: true })).toHaveValue('3');

      // Verify backend validation rejects out-of-range maxHops=99 with structured 400 error
      const invalidApiResp = await page.request.get(
        `${state.urls.backend}/api/projects/${encodeURIComponent(javaProjectId)}/impact?nodeId=${encodeURIComponent('src/main/java/com/example/core/Identifiable.java')}&maxHops=99`,
      );
      expect(invalidApiResp.status()).toBe(400);
      const errBody = (await invalidApiResp.json()) as { error_code?: string };
      expect(errBody.error_code).toBe('INVALID_MAX_HOPS');

      monitor.assertClean();
    } finally {
      await monitor.finish(testInfo);
    }
  });

  test('F1. Code Metrics renders coupling values and updates across INT-1 Edge Basis switches', async ({
    page,
  }, testInfo) => {
    const monitor = attachRuntimeMonitors(page);
    try {
      await page.goto('/metrics');
      await expect(page.getByRole('heading', { name: 'Code Metrics', exact: true, level: 1 })).toBeVisible();
      await selectActiveProjectByName(page, 'java-sample-mini');

      await expect(page.getByText('File nodes', { exact: true })).toBeVisible();
      await expect(page.locator('tbody tr').first()).toBeVisible();

      const edgeBasis = page.getByLabel('Edge Basis');
      await edgeBasis.selectOption('calls');
      await expect(page.getByText('Function & Method nodes', { exact: true })).toBeVisible();
      await expect(page.locator('tbody tr').first()).toBeVisible();

      await edgeBasis.selectOption('implements');
      await expect(page.getByText('Class & Interface nodes', { exact: true })).toBeVisible();
      await expect(page.locator('tbody')).toContainText('BaseEntity');

      monitor.assertClean();
    } finally {
      await monitor.finish(testInfo);
    }
  });

  test('F2. Reports exports valid non-empty JSON and CSV downloads with schema and row parity', async ({
    page,
  }, testInfo) => {
    const monitor = attachRuntimeMonitors(page);
    try {
      await page.goto('/reports');
      await expect(page.getByRole('heading', { name: 'Reports', exact: true, level: 1 })).toBeVisible();
      await selectActiveProjectByName(page, 'java-sample-mini');
      await expect(page.getByText('java-sample-mini — Analysis Report', { exact: true })).toBeVisible();

      const [jsonDownload] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Export JSON' }).click(),
      ]);
      expect(jsonDownload.suggestedFilename()).toMatch(/\.json$/);
      const jsonPath = await jsonDownload.path();
      expect(jsonPath).toBeTruthy();
      const jsonPayload = JSON.parse(fs.readFileSync(jsonPath!, 'utf-8')) as {
        schema_version: string;
        nodes: Array<unknown>;
        edges: Array<{ kind: string }>;
        node_metrics: Array<unknown>;
        cycles: Array<unknown>;
      };
      expect(jsonPayload.schema_version).toBe('1.0.0');
      expect(jsonPayload.nodes.length).toBe(26);
      expect(jsonPayload.edges.length).toBe(41);
      expect(jsonPayload.cycles.length).toBe(1);

      const [csvDownload] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Export CSV' }).click(),
      ]);
      expect(csvDownload.suggestedFilename()).toMatch(/\.csv$/);
      const csvPath = await csvDownload.path();
      expect(csvPath).toBeTruthy();
      const csvLines = fs
        .readFileSync(csvPath!, 'utf-8')
        .trim()
        .split(/\r?\n/);
      expect(csvLines[0]).toBe(
        'record_type,id_or_source,name_or_target,kind,language,in_degree,out_degree,total_degree,in_cycle,scc_id,evidence_file,evidence_line',
      );
      const metricRows = csvLines.filter((l) => l.startsWith('NODE_METRIC,'));
      const edgeRows = csvLines.filter((l) => l.startsWith('EDGE,'));
      expect(metricRows.length).toBe(jsonPayload.node_metrics.length);
      expect(edgeRows.length).toBe(jsonPayload.edges.filter((e) => e.kind !== 'contains').length);

      monitor.assertClean();
    } finally {
      await monitor.finish(testInfo);
    }
  });

  test('B4. Delete a project via confirmation modal and verify complete removal', async ({
    page,
  }, testInfo) => {
    const monitor = attachRuntimeMonitors(page);
    try {
      await page.goto('/projects');
      await expect(page.getByText('4 PROJECT(S)', { exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'Delete python-sample-mini' }).click();
      await expect(
        page.getByRole('heading', { name: 'Delete Repository Project', exact: true }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Delete Project' }).click();

      await expect(page.getByText('3 PROJECT(S)', { exact: true })).toBeVisible();
      await expect(
        page.locator('tbody').first().locator('tr', { hasText: 'python-sample-mini' }),
      ).toHaveCount(0);

      monitor.assertClean();
    } finally {
      await monitor.finish(testInfo);
    }
  });

  test('B5. Reject invalid and Zip-Slip archives cleanly with user-facing error and valid upload recovery', async ({
    page,
  }, testInfo) => {
    const monitor = attachRuntimeMonitors(page, true);
    try {
      await page.goto('/projects');

      // Client-side extension guard
      await page.getByLabel('Choose ZIP repository file').setInputFiles(state.fixtures.invalidTextFile);
      await expect(
        page.getByText('Only .zip repository archives are supported.', { exact: true }),
      ).toBeVisible();

      // Server-side Zip Slip path traversal guard
      await page.getByLabel('Choose ZIP repository file').setInputFiles(state.fixtures.zipSlipZip);
      await page.getByRole('button', { name: 'Upload & Analyze' }).click();
      await expect(page.getByText('Upload Validation / Analysis Error', { exact: true })).toBeVisible({
        timeout: 15_000,
      });

      // Recovery: selecting and uploading a valid archive succeeds cleanly
      const recoveredRow = await uploadProjectZip(
        page,
        state.fixtures.pythonZip,
        'python-recovered',
      );
      await expect(recoveredRow).toContainText('COMPLETED');

      monitor.assertClean();
    } finally {
      await monitor.finish(testInfo);
    }
  });
});
