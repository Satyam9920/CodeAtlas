import { store } from '../state/store.js';
import { escapeHtml } from '../utils/dom.js';
import { badge, codeAtlasLogoSvg, icon } from './ui.js';

export const NAV_SECTIONS = [
  {
    id: 'workspace',
    label: 'Workspace',
    items: [
      { route: '/', label: 'Overview', icon: 'overview' },
      { route: '/projects', label: 'Projects', icon: 'projects' },
    ],
  },
  {
    id: 'analysis',
    label: 'Intelligence',
    items: [
      { route: '/architecture', label: 'Architecture Map', icon: 'architecture' },
      { route: '/data-flow', label: 'Data Flow Diagram', icon: 'dataFlow' },
      { route: '/dependencies', label: 'Dependency Analysis', icon: 'dependencies' },
      { route: '/impact', label: 'Change Impact', icon: 'impact' },
      { route: '/metrics', label: 'Code Metrics', icon: 'metrics' },
      { route: '/reports', label: 'Reports', icon: 'reports' },
    ],
  },
  {
    id: 'system',
    label: 'System',
    items: [{ route: '/settings', label: 'Settings', icon: 'settings' }],
  },
];

export function findRouteMeta(routePath) {
  for (const section of NAV_SECTIONS) {
    const found = section.items.find((i) => i.route === routePath);
    if (found) return { sectionLabel: section.label, pageLabel: found.label };
  }
  return { sectionLabel: 'Workspace', pageLabel: 'Not Found' };
}

function renderHealthPill(state) {
  if (state.checkingHealth && !state.health) {
    return badge('API CHECKING', 'neutral', true);
  }
  if (state.healthUnreachable || !state.health) {
    return badge('BACKEND OFFLINE', 'critical', true);
  }
  if (state.health.status === 'UP') {
    return badge('API UP', 'green', true);
  }
  if (state.health.status === 'DEGRADED') {
    return badge('API DEGRADED', 'warning', true);
  }
  return badge(`API ${state.health.status || 'DOWN'}`, 'critical', true);
}

export class AppShell {
  constructor(rootEl) {
    this.rootEl = rootEl;
    this.currentRoute = '/';
    this.mounted = false;
    this.onEscape = (e) => {
      if (e.key === 'Escape' && store.state.mobileSidebarOpen) {
        store.setMobileSidebarOpen(false);
      }
    };
  }

  mount() {
    if (this.mounted) return;
    this.mounted = true;

    this.rootEl.innerHTML = `
      <div class="app-shell" id="app-shell">
        <div class="sidebar-backdrop" id="sidebar-backdrop"></div>
        <aside class="sidebar" aria-label="Primary navigation">
          <div class="sidebar-brand">
            <a href="#/" class="brand-link" title="CodeAtlas Overview">
              ${codeAtlasLogoSvg(32)}
              <div class="brand-text">
                <span class="brand-title">CODEATLAS</span>
                <span class="brand-subtitle">Repository Intelligence</span>
              </div>
            </a>
            <button
              type="button"
              class="btn btn-ghost btn-icon desktop-collapse-btn"
              id="toggle-sidebar-btn"
              title="Toggle sidebar width"
              aria-label="Toggle sidebar width"
            >
              ${icon('chevronLeft')}
            </button>
          </div>
          <nav class="sidebar-nav" id="sidebar-nav"></nav>
          <div class="sidebar-footer">
            <span class="sidebar-footer-text" style="font-size:0.72rem;color:var(--text-dim)">Vanilla ES6+ UI</span>
            <span class="badge badge-cyan sidebar-footer-text">100 MB ZIP</span>
          </div>
        </aside>
        <div class="app-main-col">
          <header class="app-header">
            <div class="header-left">
              <button
                type="button"
                class="btn btn-ghost btn-icon mobile-menu-btn"
                id="mobile-menu-btn"
                aria-label="Open navigation menu"
              >
                ${icon('menu')}
              </button>
              <div class="header-breadcrumb" id="header-breadcrumb"></div>
            </div>
            <div class="header-controls">
              <label class="sr-only" for="global-project-select">Active Project</label>
              <select class="select select-compact" id="global-project-select" title="Active project"></select>
              <label class="sr-only" for="global-run-select">Analysis Run</label>
              <select class="select select-compact" id="global-run-select" title="Active analysis run" style="display:none"></select>
              <span id="header-health-slot"></span>
              <button
                type="button"
                class="btn btn-sm btn-icon"
                id="global-refresh-btn"
                title="Refresh backend status and repositories"
                aria-label="Refresh workspace"
              >
                ${icon('refresh')}
              </button>
            </div>
          </header>
          <main class="app-content" id="page-mount"></main>
        </div>
      </div>
    `;

    this.renderNav();
    this.syncShellState(store.state);
    this.bindEvents();
    document.addEventListener('keydown', this.onEscape);
  }

  getPageMount() {
    return this.rootEl.querySelector('#page-mount');
  }

  setRoute(routePath) {
    this.currentRoute = routePath;
    this.renderNav();
    this.renderBreadcrumb();
    if (store.state.mobileSidebarOpen) {
      store.setMobileSidebarOpen(false);
    }
  }

  renderNav() {
    const navEl = this.rootEl.querySelector('#sidebar-nav');
    if (!navEl) return;
    navEl.innerHTML = NAV_SECTIONS.map(
      (section) => `
      <div>
        <div class="nav-section-label">${escapeHtml(section.label)}</div>
        <div class="nav-list">
          ${section.items
            .map(
              (item) => `
            <a
              href="#${item.route}"
              class="nav-item ${this.currentRoute === item.route ? 'is-active' : ''}"
              title="${escapeHtml(item.label)}"
              data-route="${escapeHtml(item.route)}"
            >
              ${icon(item.icon)}
              <span class="nav-item-label">${escapeHtml(item.label)}</span>
            </a>
          `
            )
            .join('')}
        </div>
      </div>
    `
    ).join('');
  }

  renderBreadcrumb() {
    const bc = this.rootEl.querySelector('#header-breadcrumb');
    if (!bc) return;
    const { sectionLabel, pageLabel } = findRouteMeta(this.currentRoute);
    bc.innerHTML = `
      <span>${escapeHtml(sectionLabel)}</span>
      <span aria-hidden="true">/</span>
      <span class="header-breadcrumb-page">${escapeHtml(pageLabel)}</span>
    `;
  }

  syncShellState(state) {
    const shell = this.rootEl.querySelector('#app-shell');
    if (!shell) return;
    shell.classList.toggle('is-collapsed', state.sidebarCollapsed);
    shell.classList.toggle('is-mobile-open', state.mobileSidebarOpen);

    const collapseBtn = this.rootEl.querySelector('#toggle-sidebar-btn');
    if (collapseBtn) {
      collapseBtn.innerHTML = state.sidebarCollapsed ? icon('chevronRight') : icon('chevronLeft');
    }

    const projSelect = this.rootEl.querySelector('#global-project-select');
    if (projSelect) {
      if (!state.projects.length) {
        projSelect.innerHTML = `<option value="">No repositories</option>`;
        projSelect.disabled = true;
      } else {
        projSelect.disabled = false;
        projSelect.innerHTML = state.projects
          .map(
            (p) =>
              `<option value="${escapeHtml(p.project_id)}" ${
                p.project_id === state.activeProjectId ? 'selected' : ''
              }>${escapeHtml(p.name)}</option>`
          )
          .join('');
      }
    }

    const runSelect = this.rootEl.querySelector('#global-run-select');
    if (runSelect) {
      if (state.runs.length > 1) {
        runSelect.style.display = '';
        runSelect.innerHTML = state.runs
          .map(
            (r, idx) =>
              `<option value="${escapeHtml(r.run_id)}" ${r.run_id === state.activeRunId ? 'selected' : ''}>Run #${
                state.runs.length - idx
              } (${escapeHtml(r.status)})</option>`
          )
          .join('');
      } else {
        runSelect.style.display = 'none';
      }
    }

    const healthSlot = this.rootEl.querySelector('#header-health-slot');
    if (healthSlot) {
      healthSlot.innerHTML = renderHealthPill(state);
    }

    this.renderBreadcrumb();
  }

  bindEvents() {
    this.rootEl.querySelector('#toggle-sidebar-btn')?.addEventListener('click', () => {
      store.toggleSidebarCollapse();
    });
    this.rootEl.querySelector('#mobile-menu-btn')?.addEventListener('click', () => {
      store.setMobileSidebarOpen(!store.state.mobileSidebarOpen);
    });
    this.rootEl.querySelector('#sidebar-backdrop')?.addEventListener('click', () => {
      store.setMobileSidebarOpen(false);
    });
    this.rootEl.querySelector('#global-project-select')?.addEventListener('change', (e) => {
      store.selectProject(e.target.value || null);
    });
    this.rootEl.querySelector('#global-run-select')?.addEventListener('change', (e) => {
      store.setActiveRunId(e.target.value || null);
    });
    this.rootEl.querySelector('#global-refresh-btn')?.addEventListener('click', () => {
      store.refreshHealth();
      store.refreshProjects();
    });
  }
}
