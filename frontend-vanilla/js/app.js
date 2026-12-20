import { AppShell } from './components/layout.js';
import { store } from './state/store.js';
import { applyTheme, getSavedThemeConfig } from './state/theme.js';

// Apply persisted or default Midnight Aurora theme immediately before first paint
applyTheme({ ...getSavedThemeConfig(), persist: false });

function parseHashRoute() {
  const raw = window.location.hash || '#/';
  const stripped = raw.startsWith('#') ? raw.slice(1) : raw;
  const [pathPart, queryPart] = stripped.split('?');
  const path = pathPart && pathPart.startsWith('/') ? pathPart : `/${pathPart || ''}`;
  const normalizedPath = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path || '/';

  const query = {};
  if (queryPart) {
    const params = new URLSearchParams(queryPart);
    params.forEach((v, k) => {
      query[k] = v;
    });
  }

  return { path: normalizedPath, query };
}

const ROUTE_LOADERS = {
  '/': () => import('./pages/overviewPage.js').then((m) => m.mountOverviewPage),
  '/projects': () => import('./pages/projectsPage.js').then((m) => m.mountProjectsPage),
  '/architecture': () => import('./pages/architecturePage.js').then((m) => m.mountArchitecturePage),
  '/data-flow': () => import('./pages/dataFlowPage.js').then((m) => m.mountDataFlowPage),
  '/dependencies': () => import('./pages/dependenciesPage.js').then((m) => m.mountDependenciesPage),
  '/impact': () => import('./pages/impactPage.js').then((m) => m.mountImpactPage),
  '/metrics': () => import('./pages/metricsPage.js').then((m) => m.mountMetricsPage),
  '/reports': () => import('./pages/reportsPage.js').then((m) => m.mountReportsPage),
  '/settings': () => import('./pages/settingsPage.js').then((m) => m.mountSettingsPage),
};

async function bootstrap() {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  const shell = new AppShell(appRoot);
  shell.mount();

  store.subscribe((state) => shell.syncShellState(state));

  let activeCleanup = null;
  let routeSeq = 0;

  async function handleRouteChange() {
    const seq = ++routeSeq;
    const { path, query } = parseHashRoute();
    shell.setRoute(path);

    if (typeof activeCleanup === 'function') {
      try {
        activeCleanup();
      } catch {
        // Ignore cleanup errors on route transition
      }
      activeCleanup = null;
    }

    const mountEl = shell.getPageMount();
    if (!mountEl) return;

    mountEl.innerHTML = `<div class="boot-splash" style="min-height:320px"><div class="boot-spinner"></div><span>Loading view...</span></div>`;

    const loader =
      ROUTE_LOADERS[path] || (() => import('./pages/notFoundPage.js').then((m) => m.mountNotFoundPage));

    try {
      const mountFn = await loader();
      if (seq !== routeSeq) return;
      const cleanup = await mountFn(mountEl, { query });
      if (seq !== routeSeq) {
        if (typeof cleanup === 'function') cleanup();
        return;
      }
      activeCleanup = cleanup || null;
    } catch (err) {
      if (seq !== routeSeq) return;
      mountEl.innerHTML = `<div class="banner banner-error"><strong>Failed to load route module:</strong> ${err?.message || 'Unknown error'}</div>`;
    }
  }

  window.addEventListener('hashchange', handleRouteChange);

  await store.init();
  await handleRouteChange();
}

bootstrap();
