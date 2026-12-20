import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  FolderGit2,
  GitBranch,
  Layers,
  Network,
  Radar,
  Upload,
} from 'lucide-react';
import { CodeAtlasLogo } from '@/assets/CodeAtlasLogo';
import { PageContainer } from '@/components/layout';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  SkeletonCard,
  SkeletonTable,
  StatusIndicator,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useBackendHealth } from '@/hooks/useBackendHealth';
import { ApiClientError, analysisApi, normalizeApiError } from '@/services/apiClient';
import type { MetricsResponse } from '@/types/api';
import { formatCount, formatTimestamp } from '@/utils/formatters';

export function OverviewPage() {
  const navigate = useNavigate();
  const {
    projects,
    totalProjects,
    loadingProjects,
    projectsError,
    activeProjectId,
    activeProject,
    activeRunId,
    selectProject,
    refreshProjects,
  } = useWorkspace();
  const { health } = useBackendHealth();

  const [activeMetrics, setActiveMetrics] = useState<MetricsResponse | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [metricsError, setMetricsError] = useState<ApiClientError | null>(null);
  const [metricsRetryTick, setMetricsRetryTick] = useState(0);

  useEffect(() => {
    if (!activeProjectId || activeProject?.status !== 'COMPLETED') {
      setActiveMetrics(null);
      setMetricsError(null);
      return;
    }
    const controller = new AbortController();
    setLoadingMetrics(true);
    setMetricsError(null);
    analysisApi
      .getMetrics(
        activeProjectId,
        { runId: activeRunId ?? undefined, edgeKind: 'depends_on', limit: 10 },
        controller.signal,
      )
      .then((res) => {
        if (!controller.signal.aborted) setActiveMetrics(res);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setActiveMetrics(null);
          setMetricsError(normalizeApiError(err));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingMetrics(false);
      });

    return () => controller.abort();
  }, [activeProjectId, activeProject?.status, activeRunId, metricsRetryTick]);

  const totalJavaFiles = projects.reduce(
    (sum, p) => sum + (p.language_summary?.java_files ?? 0),
    0,
  );
  const totalPythonFiles = projects.reduce(
    (sum, p) => sum + (p.language_summary?.python_files ?? 0),
    0,
  );
  const totalFiles = totalJavaFiles + totalPythonFiles;
  const javaPct = totalFiles > 0 ? Math.round((totalJavaFiles / totalFiles) * 100) : 0;
  const pythonPct = totalFiles > 0 ? 100 - javaPct : 0;

  const activeNodes =
    activeMetrics?.summary?.total_nodes ?? activeProject?.summary_counts?.nodes ?? 0;
  const activeEdges =
    activeMetrics?.summary?.total_edges ?? activeProject?.summary_counts?.edges ?? 0;
  const activeCycles =
    activeMetrics?.summary?.cycle_count ?? activeProject?.summary_counts?.cycles ?? 0;

  return (
    <PageContainer
      title="Overview"
      description="Repository intelligence summary, structural risk indicators, and recent analysis activity."
      badge={
        activeProject ? (
          <Badge variant="cyan" mono>
            ACTIVE: {activeProject.name}
          </Badge>
        ) : undefined
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/projects">
            <Button variant="secondary" size="sm" leftIcon={<Upload className="h-3.5 w-3.5" />}>
              Upload Repository
            </Button>
          </Link>
          <Link to="/architecture">
            <Button
              variant="primary"
              size="sm"
              disabled={!activeProject}
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Architecture Map
            </Button>
          </Link>
        </div>
      }
    >
      {projectsError && (
        <ErrorState
          title="Unable to fetch workspace projects"
          code={projectsError.code}
          message={projectsError.message}
          onRetry={() => {
            void refreshProjects();
          }}
        />
      )}

      {metricsError && !projectsError && (
        <ErrorState
          title="Unable to load active run metrics"
          code={metricsError.code}
          message={metricsError.message}
          onRetry={() => setMetricsRetryTick((t) => t + 1)}
        />
      )}

      {loadingProjects ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <SkeletonTable rows={4} />
        </div>
      ) : projects.length === 0 ? (
        <div className="space-y-6">
          <Card>
            <CardContent className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
              <CodeAtlasLogo size="lg" showTagline />
              <StatusIndicator
                status={health?.status ?? 'DOWN'}
                label={health ? `GATEWAY ${health.status}` : 'BACKEND OFFLINE'}
              />
            </CardContent>
          </Card>

          <EmptyState
            icon={<FolderGit2 className="h-5 w-5 text-[#528BFF]" />}
            title="No analyzed repositories yet"
            description="Upload a Java, Python, or mixed-language repository .zip archive to extract its structural dependency graph, detect circular dependencies, and trace change impact."
            action={
              <Link to="/projects">
                <Button variant="primary" leftIcon={<Upload className="h-4 w-4" />}>
                  Upload Repository ZIP
                </Button>
              </Link>
            }
          />
        </div>
      ) : (
        <>
          {/* KPI summary cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader>
                <CardDescription>Analyzed Repositories</CardDescription>
                <CardTitle className="mt-1 font-mono text-2xl">
                  {formatCount(totalProjects)}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-2.5 text-xs text-[#8793A8]">
                {projects.filter((p) => p.status === 'COMPLETED').length} completed ·{' '}
                {projects.filter((p) => p.status === 'FAILED').length} failed
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardDescription>Supported Source Files</CardDescription>
                <CardTitle className="mt-1 font-mono text-2xl">
                  {formatCount(totalFiles)}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-2.5 text-xs text-[#8793A8]">
                <span className="text-[#528BFF] font-mono">{totalJavaFiles} Java</span> ·{' '}
                <span className="text-[#9878FF] font-mono">{totalPythonFiles} Python</span>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardDescription>Active Graph Entities</CardDescription>
                <CardTitle className="mt-1 font-mono text-2xl">
                  {loadingMetrics ? '...' : formatCount(activeNodes)}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-2.5 text-xs text-[#8793A8]">
                <span className="font-mono text-[#E9EDF5]">{formatCount(activeEdges)}</span> typed
                relationships in active run
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardDescription>Detected Dependency Cycles</CardDescription>
                <CardTitle
                  className={`mt-1 font-mono text-2xl ${
                    activeCycles > 0 ? 'text-[#F2B45C]' : 'text-[#54D6D0]'
                  }`}
                >
                  {loadingMetrics ? '...' : formatCount(activeCycles)}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-2.5 text-xs text-[#8793A8]">
                {activeMetrics?.summary?.nodes_in_cycles ?? 0} file(s) participating in SCCs
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {/* Language distribution & active run */}
            <Card className="lg:col-span-1">
              <CardHeader>
                <CardTitle>Language Distribution</CardTitle>
                <CardDescription>Across all discovered repository sources</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#101522] flex">
                  {javaPct > 0 && (
                    <div
                      className="h-full bg-[#528BFF]"
                      style={{ width: `${javaPct}%` }}
                      title={`Java: ${javaPct}%`}
                    />
                  )}
                  {pythonPct > 0 && (
                    <div
                      className="h-full bg-[#9878FF]"
                      style={{ width: `${pythonPct}%` }}
                      title={`Python: ${pythonPct}%`}
                    />
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-md border border-[#29364B] bg-[#101522] p-3">
                    <div className="flex items-center gap-1.5 text-[#8793A8]">
                      <span className="h-2 w-2 rounded-full bg-[#528BFF]" />
                      <span>Java</span>
                    </div>
                    <p className="mt-1 font-mono text-sm font-semibold text-[#E9EDF5]">
                      {totalJavaFiles} ({javaPct}%)
                    </p>
                  </div>
                  <div className="rounded-md border border-[#29364B] bg-[#101522] p-3">
                    <div className="flex items-center gap-1.5 text-[#8793A8]">
                      <span className="h-2 w-2 rounded-full bg-[#9878FF]" />
                      <span>Python</span>
                    </div>
                    <p className="mt-1 font-mono text-sm font-semibold text-[#E9EDF5]">
                      {totalPythonFiles} ({pythonPct}%)
                    </p>
                  </div>
                </div>

                {activeProject && (
                  <div className="rounded-md border border-[#29364B] bg-[#101522] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#E9EDF5]">Latest Run Telemetry</span>
                      <StatusIndicator status={activeProject.status} />
                    </div>
                    <p className="font-mono text-[11px] text-[#8793A8]">
                      Run: {activeProject.latest_run?.run_id ?? '—'}
                    </p>
                    <p className="text-xs text-[#8793A8]">
                      Completed: {formatTimestamp(activeProject.latest_run?.finished_at ?? activeProject.created_at)}
                    </p>
                    {activeProject.diagnostics.warnings.length > 0 && (
                      <div className="flex items-center gap-1.5 text-xs text-[#F2B45C]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{activeProject.diagnostics.warnings.length} parser warning(s)</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  <Link to="/impact">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-between"
                      leftIcon={<Radar className="h-3.5 w-3.5 text-[#54D6D0]" />}
                      rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    >
                      Trace Change Impact
                    </Button>
                  </Link>
                  <Link to="/dependencies">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-between"
                      leftIcon={<GitBranch className="h-3.5 w-3.5 text-[#F2B45C]" />}
                      rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    >
                      Inspect Dependency Cycles
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>

            {/* Recent projects table */}
            <Card className="lg:col-span-2">
              <CardHeader
                action={
                  <Link to="/projects">
                    <Button variant="ghost" size="sm">
                      View All
                    </Button>
                  </Link>
                }
              >
                <CardTitle>Recent Projects</CardTitle>
                <CardDescription>Select a repository to focus all analysis views</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <TableContainer className="border-0 rounded-t-none">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Repository</TableHead>
                        <TableHead>Files</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Analyzed</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {projects.slice(0, 6).map((proj) => {
                        const isActive = proj.project_id === activeProjectId;
                        return (
                          <TableRow
                            key={proj.project_id}
                            className={isActive ? 'bg-[#528BFF]/8' : undefined}
                          >
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <Layers className="h-4 w-4 text-[#528BFF] shrink-0" />
                                <div>
                                  <p className="font-medium text-[#E9EDF5]">{proj.name}</p>
                                  <p className="font-mono text-[11px] text-[#8793A8]">
                                    {proj.project_id}
                                  </p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="font-mono text-xs text-[#8793A8]">
                              {proj.language_summary?.java_files ?? 0}J /{' '}
                              {proj.language_summary?.python_files ?? 0}P
                            </TableCell>
                            <TableCell>
                              <StatusIndicator status={proj.status} />
                            </TableCell>
                            <TableCell className="text-xs text-[#8793A8]">
                              {formatTimestamp(proj.created_at)}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant={isActive ? 'secondary' : 'outline'}
                                leftIcon={<Network className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  selectProject(proj.project_id);
                                  navigate('/architecture');
                                }}
                              >
                                {isActive ? 'Open Map' : 'Select'}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </PageContainer>
  );
}
