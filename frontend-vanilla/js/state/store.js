import { healthApi, projectsApi } from '../services/apiClient.js';

const ACTIVE_PROJECT_STORAGE_KEY = 'codeatlas.activeProjectId';
const SIDEBAR_COLLAPSE_KEY = 'codeatlas.sidebarCollapsed';

function safeGetStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key, value) {
  try {
    if (value === null || value === undefined || value === '') {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage access errors
  }
}

class WorkspaceStore {
  constructor() {
    this.state = {
      projects: [],
      totalProjects: 0,
      loadingProjects: false,
      projectsError: null,

      activeProjectId: safeGetStorage(ACTIVE_PROJECT_STORAGE_KEY) || null,
      activeProject: null,
      runs: [],
      activeRunId: null,
      loadingProjectDetail: false,

      health: null,
      checkingHealth: false,
      healthUnreachable: false,

      sidebarCollapsed: safeGetStorage(SIDEBAR_COLLAPSE_KEY) === 'true',
      mobileSidebarOpen: false,
    };
    this.listeners = new Set();
    this._projectDetailRequestSeq = 0;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(changedKeys = []) {
    for (const fn of this.listeners) {
      fn(this.state, changedKeys);
    }
  }

  setState(patch, changedKeys = Object.keys(patch)) {
    this.state = { ...this.state, ...patch };
    this.emit(changedKeys);
  }

  toggleSidebarCollapse() {
    const next = !this.state.sidebarCollapsed;
    safeSetStorage(SIDEBAR_COLLAPSE_KEY, String(next));
    this.setState({ sidebarCollapsed: next }, ['sidebarCollapsed']);
  }

  setMobileSidebarOpen(open) {
    this.setState({ mobileSidebarOpen: Boolean(open) }, ['mobileSidebarOpen']);
  }

  async init() {
    await Promise.all([this.refreshHealth(), this.refreshProjects()]);
  }

  async refreshHealth() {
    this.setState({ checkingHealth: true }, ['checkingHealth']);
    try {
      const health = await healthApi.getHealth();
      this.setState(
        { health, checkingHealth: false, healthUnreachable: false },
        ['health', 'checkingHealth', 'healthUnreachable']
      );
    } catch {
      this.setState(
        { health: null, checkingHealth: false, healthUnreachable: true },
        ['health', 'checkingHealth', 'healthUnreachable']
      );
    }
  }

  async refreshProjects() {
    this.setState({ loadingProjects: true, projectsError: null }, ['loadingProjects', 'projectsError']);
    try {
      const res = await projectsApi.listProjects(0, 100);
      const items = Array.isArray(res?.items) ? res.items : [];
      const total = Number(res?.total_items ?? items.length);

      let targetId = this.state.activeProjectId;
      if (targetId && !items.some((p) => p.project_id === targetId)) {
        targetId = null;
      }
      if (!targetId && items.length > 0) {
        targetId = items[0].project_id;
      }

      this.setState(
        {
          projects: items,
          totalProjects: total,
          loadingProjects: false,
          projectsError: null,
        },
        ['projects', 'totalProjects', 'loadingProjects', 'projectsError']
      );

      if (targetId) {
        await this.selectProject(targetId);
      } else {
        safeSetStorage(ACTIVE_PROJECT_STORAGE_KEY, null);
        this.setState(
          { activeProjectId: null, activeProject: null, runs: [], activeRunId: null },
          ['activeProjectId', 'activeProject', 'runs', 'activeRunId']
        );
      }
    } catch (err) {
      this.setState(
        {
          loadingProjects: false,
          projectsError: err?.message || 'Failed to load repositories from backend.',
        },
        ['loadingProjects', 'projectsError']
      );
    }
  }

  async selectProject(projectId, preferredRunId = null) {
    if (!projectId) {
      safeSetStorage(ACTIVE_PROJECT_STORAGE_KEY, null);
      this.setState(
        { activeProjectId: null, activeProject: null, runs: [], activeRunId: null, loadingProjectDetail: false },
        ['activeProjectId', 'activeProject', 'runs', 'activeRunId', 'loadingProjectDetail']
      );
      return;
    }

    const seq = ++this._projectDetailRequestSeq;
    safeSetStorage(ACTIVE_PROJECT_STORAGE_KEY, projectId);
    this.setState(
      { activeProjectId: projectId, loadingProjectDetail: true },
      ['activeProjectId', 'loadingProjectDetail']
    );

    try {
      const [detail, runs] = await Promise.all([
        projectsApi.getProject(projectId),
        projectsApi.listRuns(projectId).catch(() => []),
      ]);
      if (seq !== this._projectDetailRequestSeq) return;

      const normalizedRuns = Array.isArray(runs) ? runs : [];
      const latestCompleted = normalizedRuns.find((r) => r.status === 'COMPLETED');
      const nextRunId =
        preferredRunId && normalizedRuns.some((r) => r.run_id === preferredRunId)
          ? preferredRunId
          : detail?.run_id || latestCompleted?.run_id || normalizedRuns[0]?.run_id || null;

      this.setState(
        {
          activeProject: detail,
          runs: normalizedRuns,
          activeRunId: nextRunId,
          loadingProjectDetail: false,
        },
        ['activeProject', 'runs', 'activeRunId', 'loadingProjectDetail']
      );
    } catch (err) {
      if (seq !== this._projectDetailRequestSeq) return;
      this.setState(
        {
          activeProject: null,
          runs: [],
          activeRunId: null,
          loadingProjectDetail: false,
          projectsError: err?.message || 'Failed to load project details.',
        },
        ['activeProject', 'runs', 'activeRunId', 'loadingProjectDetail', 'projectsError']
      );
    }
  }

  setActiveRunId(runId) {
    if (runId === this.state.activeRunId) return;
    this.setState({ activeRunId: runId || null }, ['activeRunId']);
  }

  async handleProjectUploaded(projectResponse) {
    if (projectResponse?.project_id) {
      safeSetStorage(ACTIVE_PROJECT_STORAGE_KEY, projectResponse.project_id);
      this.setState(
        { activeProjectId: projectResponse.project_id, activeRunId: projectResponse.run_id || null },
        ['activeProjectId', 'activeRunId']
      );
    }
    await this.refreshProjects();
  }

  async handleProjectDeleted(deletedId) {
    if (this.state.activeProjectId === deletedId) {
      safeSetStorage(ACTIVE_PROJECT_STORAGE_KEY, null);
      this.setState(
        { activeProjectId: null, activeProject: null, runs: [], activeRunId: null },
        ['activeProjectId', 'activeProject', 'runs', 'activeRunId']
      );
    }
    await this.refreshProjects();
  }
}

export const store = new WorkspaceStore();
