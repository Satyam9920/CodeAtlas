import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiClientError, normalizeApiError, projectsApi } from '@/services/apiClient';
import type {
  AnalysisRunResponse,
  ProjectResponse,
  ProjectSummaryResponse,
} from '@/types/api';

const STORAGE_PROJECT_KEY = 'codeatlas.activeProjectId';

export interface WorkspaceContextValue {
  projects: ProjectSummaryResponse[];
  totalProjects: number;
  loadingProjects: boolean;
  projectsError: ApiClientError | null;
  activeProjectId: string | null;
  activeProject: ProjectResponse | null;
  loadingActiveProject: boolean;
  runs: AnalysisRunResponse[];
  activeRunId: string | null;
  selectProject: (projectId: string | null, runId?: string | null) => void;
  setActiveRunId: (runId: string | null) => void;
  refreshProjects: (preferredProjectId?: string) => Promise<void>;
  handleProjectUploaded: (created: ProjectResponse) => Promise<void>;
  handleProjectDeleted: (deletedId: string) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<ProjectSummaryResponse[]>([]);
  const [totalProjects, setTotalProjects] = useState(0);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [projectsError, setProjectsError] = useState<ApiClientError | null>(null);

  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(STORAGE_PROJECT_KEY);
    } catch {
      return null;
    }
  });
  const [activeProject, setActiveProject] = useState<ProjectResponse | null>(null);
  const [loadingActiveProject, setLoadingActiveProject] = useState(false);
  const [runs, setRuns] = useState<AnalysisRunResponse[]>([]);
  const [activeRunId, setActiveRunIdState] = useState<string | null>(null);

  const persistActiveId = useCallback((projectId: string | null) => {
    try {
      if (projectId) {
        window.localStorage.setItem(STORAGE_PROJECT_KEY, projectId);
      } else {
        window.localStorage.removeItem(STORAGE_PROJECT_KEY);
      }
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, []);

  const refreshProjects = useCallback(
    async (preferredProjectId?: string) => {
      setLoadingProjects(true);
      setProjectsError(null);
      try {
        const res = await projectsApi.listProjects(0, 100);
        setProjects(res.items);
        setTotalProjects(res.total_items);

        setActiveProjectId((currentId) => {
          const target = preferredProjectId ?? currentId;
          if (target && res.items.some((p) => p.project_id === target)) {
            persistActiveId(target);
            return target;
          }
          const completed = res.items.find((p) => p.status === 'COMPLETED');
          const fallback = completed?.project_id ?? res.items[0]?.project_id ?? null;
          persistActiveId(fallback);
          return fallback;
        });
      } catch (err) {
        setProjectsError(normalizeApiError(err));
      } finally {
        setLoadingProjects(false);
      }
    },
    [persistActiveId],
  );

  useEffect(() => {
    void refreshProjects();
  }, [refreshProjects]);

  useEffect(() => {
    if (!activeProjectId) {
      setActiveProject(null);
      setRuns([]);
      setActiveRunIdState(null);
      return;
    }

    const controller = new AbortController();
    setLoadingActiveProject(true);
    Promise.all([
      projectsApi.getProject(activeProjectId, controller.signal),
      projectsApi.listRuns(activeProjectId, controller.signal),
    ])
      .then(([proj, runList]) => {
        if (controller.signal.aborted) return;
        setActiveProject(proj);
        setRuns(runList);
        setActiveRunIdState((currentRun) => {
          if (currentRun && runList.some((r) => r.run_id === currentRun)) {
            return currentRun;
          }
          const latestCompleted = runList.find((r) => r.status === 'COMPLETED');
          return latestCompleted?.run_id ?? proj.latest_run?.run_id ?? runList[0]?.run_id ?? null;
        });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const normalized = normalizeApiError(err);
        if (normalized.status === 404) {
          setActiveProject(null);
          setRuns([]);
          setActiveRunIdState(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingActiveProject(false);
        }
      });

    return () => controller.abort();
  }, [activeProjectId]);

  const selectProject = useCallback(
    (projectId: string | null, runId?: string | null) => {
      persistActiveId(projectId);
      setActiveProjectId(projectId);
      setActiveRunIdState(runId ?? null);
    },
    [persistActiveId],
  );

  const setActiveRunId = useCallback((runId: string | null) => {
    setActiveRunIdState(runId);
  }, []);

  const handleProjectUploaded = useCallback(
    async (created: ProjectResponse) => {
      persistActiveId(created.project_id);
      setActiveProjectId(created.project_id);
      setActiveProject(created);
      setActiveRunIdState(created.run_id);
      await refreshProjects(created.project_id);
    },
    [persistActiveId, refreshProjects],
  );

  const handleProjectDeleted = useCallback(
    async (deletedId: string) => {
      if (activeProjectId === deletedId) {
        persistActiveId(null);
        setActiveProjectId(null);
        setActiveProject(null);
        setRuns([]);
        setActiveRunIdState(null);
      }
      await refreshProjects();
    },
    [activeProjectId, persistActiveId, refreshProjects],
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      projects,
      totalProjects,
      loadingProjects,
      projectsError,
      activeProjectId,
      activeProject,
      loadingActiveProject,
      runs,
      activeRunId,
      selectProject,
      setActiveRunId,
      refreshProjects,
      handleProjectUploaded,
      handleProjectDeleted,
    }),
    [
      projects,
      totalProjects,
      loadingProjects,
      projectsError,
      activeProjectId,
      activeProject,
      loadingActiveProject,
      runs,
      activeRunId,
      selectProject,
      setActiveRunId,
      refreshProjects,
      handleProjectUploaded,
      handleProjectDeleted,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside a WorkspaceProvider.');
  }
  return ctx;
}
