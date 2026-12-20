import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ExternalLink,
  FolderGit2,
  History,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { PageContainer } from '@/components/layout';
import { UploadProjectCard } from '@/components/projects/UploadProjectCard';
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
  Modal,
  SearchInput,
  Select,
  SkeletonTable,
  StatusIndicator,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  useToast,
} from '@/components/ui';
import { useWorkspace } from '@/context/WorkspaceContext';
import { normalizeApiError, projectsApi } from '@/services/apiClient';
import type { ProjectSummaryResponse } from '@/types/api';
import { formatCount, formatTimestamp } from '@/utils/formatters';

type SortOption = 'newest' | 'oldest' | 'name' | 'status';
type LangFilter = 'all' | 'java' | 'python' | 'mixed';

export function ProjectsPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const {
    projects,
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
  } = useWorkspace();

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [langFilter, setLangFilter] = useState<LangFilter>('all');
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummaryResponse | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q) && !p.project_id.toLowerCase().includes(q)) {
        return false;
      }
      const javaCount = p.language_summary?.java_files ?? 0;
      const pyCount = p.language_summary?.python_files ?? 0;
      if (langFilter === 'java' && !(javaCount > 0 && pyCount === 0)) return false;
      if (langFilter === 'python' && !(pyCount > 0 && javaCount === 0)) return false;
      if (langFilter === 'mixed' && !(javaCount > 0 && pyCount > 0)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'newest') return b.created_at.localeCompare(a.created_at);
      if (sortBy === 'oldest') return a.created_at.localeCompare(b.created_at);
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return a.status.localeCompare(b.status);
    });
  }, [projects, search, sortBy, langFilter]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await projectsApi.deleteProject(deleteTarget.project_id);
      await handleProjectDeleted(deleteTarget.project_id);
      notify({
        title: `Deleted "${deleteTarget.name}"`,
        description: 'Project and all persisted runs, nodes, edges, and metrics removed.',
        variant: 'info',
      });
      setDeleteTarget(null);
    } catch (err) {
      const normalized = normalizeApiError(err);
      notify({
        title: 'Failed to delete project',
        description: normalized.message,
        variant: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <PageContainer
      title="Projects"
      description="Upload repository ZIP archives, inspect analysis run history, and manage active project workspaces."
      badge={
        <Badge variant="default" mono>
          {projects.length} PROJECT(S)
        </Badge>
      }
      actions={
        <Button
          variant="secondary"
          size="sm"
          loading={loadingProjects}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => {
            void refreshProjects();
          }}
        >
          Refresh
        </Button>
      }
    >
      <UploadProjectCard onUploaded={handleProjectUploaded} />

      {projectsError && (
        <ErrorState
          title="Unable to load projects"
          code={projectsError.code}
          message={projectsError.message}
          onRetry={() => {
            void refreshProjects();
          }}
        />
      )}

      {/* Search, filter & project list */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Repository Directory</CardTitle>
              <CardDescription>
                Select any project to inspect its run history or open the Architecture Map
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Filter by name or ID..."
                className="w-56"
              />
              <Select
                aria-label="Filter by language"
                value={langFilter}
                onChange={(e) => setLangFilter(e.target.value as LangFilter)}
                options={[
                  { value: 'all', label: 'All Languages' },
                  { value: 'java', label: 'Java Only' },
                  { value: 'python', label: 'Python Only' },
                  { value: 'mixed', label: 'Mixed Polyglot' },
                ]}
              />
              <Select
                aria-label="Sort projects"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                options={[
                  { value: 'newest', label: 'Newest First' },
                  { value: 'oldest', label: 'Oldest First' },
                  { value: 'name', label: 'Name (A–Z)' },
                  { value: 'status', label: 'Status' },
                ]}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loadingProjects ? (
            <div className="p-4">
              <SkeletonTable rows={4} />
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<FolderGit2 className="h-5 w-5 text-[#8793A8]" />}
                title={projects.length === 0 ? 'No projects uploaded yet' : 'No matching projects'}
                description={
                  projects.length === 0
                    ? 'Upload a repository .zip archive above to run static analysis.'
                    : 'Adjust your search query or language filter.'
                }
              />
            </div>
          ) : (
            <TableContainer className="border-0 rounded-t-none">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Project</TableHead>
                    <TableHead>Languages</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProjects.map((proj) => {
                    const isSelected = proj.project_id === activeProjectId;
                    const j = proj.language_summary?.java_files ?? 0;
                    const py = proj.language_summary?.python_files ?? 0;
                    return (
                      <TableRow
                        key={proj.project_id}
                        className={isSelected ? 'bg-[#528BFF]/10' : undefined}
                      >
                        <TableCell>
                          <button
                            type="button"
                            onClick={() => selectProject(proj.project_id)}
                            className="text-left focus:outline-none"
                          >
                            <p className="font-medium text-[#E9EDF5] hover:text-[#528BFF]">
                              {proj.name}
                            </p>
                            <p className="font-mono text-[11px] text-[#8793A8]">
                              {proj.project_id}
                            </p>
                          </button>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1.5">
                            {j > 0 && (
                              <Badge variant="blue" mono>
                                Java ({j})
                              </Badge>
                            )}
                            {py > 0 && (
                              <Badge variant="violet" mono>
                                Python ({py})
                              </Badge>
                            )}
                            {j === 0 && py === 0 && <span className="text-xs text-[#8793A8]">—</span>}
                          </div>
                        </TableCell>
                        <TableCell>
                          <StatusIndicator status={proj.status} />
                        </TableCell>
                        <TableCell className="text-xs text-[#8793A8]">
                          {formatTimestamp(proj.created_at)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              size="sm"
                              variant={isSelected ? 'primary' : 'outline'}
                              rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
                              onClick={() => {
                                selectProject(proj.project_id);
                                navigate('/architecture');
                              }}
                            >
                              Open
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              aria-label={`Delete ${proj.name}`}
                              onClick={() => setDeleteTarget(proj)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* Active Project Details & Run History */}
      {activeProject && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Selected Project Details</CardTitle>
              <CardDescription className="font-mono text-xs">
                {activeProject.project_id}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {loadingActiveProject ? (
                <SkeletonTable rows={3} />
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-md border border-[#29364B] bg-[#101522] p-3">
                      <p className="text-xs text-[#8793A8]">Nodes</p>
                      <p className="mt-1 font-mono text-lg font-semibold text-[#E9EDF5]">
                        {formatCount(activeProject.summary_counts.nodes)}
                      </p>
                    </div>
                    <div className="rounded-md border border-[#29364B] bg-[#101522] p-3">
                      <p className="text-xs text-[#8793A8]">Edges</p>
                      <p className="mt-1 font-mono text-lg font-semibold text-[#E9EDF5]">
                        {formatCount(activeProject.summary_counts.edges)}
                      </p>
                    </div>
                    <div className="rounded-md border border-[#29364B] bg-[#101522] p-3">
                      <p className="text-xs text-[#8793A8]">Cycles</p>
                      <p className="mt-1 font-mono text-lg font-semibold text-[#F2B45C]">
                        {formatCount(activeProject.summary_counts.cycles)}
                      </p>
                    </div>
                  </div>

                  {activeProject.diagnostics.warnings.length > 0 && (
                    <div className="rounded-md border border-[#F2B45C]/40 bg-[#F2B45C]/10 p-3 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-medium text-[#F2B45C]">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>
                          {activeProject.diagnostics.warnings.length} Diagnostic Warning(s)
                        </span>
                      </div>
                      <ul className="max-h-36 overflow-y-auto space-y-1 text-xs text-[#E9EDF5]/90">
                        {activeProject.diagnostics.warnings.slice(0, 12).map((w, idx) => (
                          <li key={`${w.file_path}-${idx}`} className="font-mono text-[11px]">
                            [{w.category}] {w.file_path}
                            {w.line ? `:${w.line}` : ''} — {w.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#528BFF]" />
                <CardTitle>Analysis Run History</CardTitle>
              </div>
              <CardDescription>Click a run to set it as the active snapshot</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <TableContainer className="border-0 rounded-t-none">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Run ID</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Started</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {runs.map((run) => {
                      const selected = run.run_id === activeRunId;
                      return (
                        <TableRow
                          key={run.run_id}
                          className={selected ? 'bg-[#528BFF]/10' : 'cursor-pointer'}
                          onClick={() => setActiveRunId(run.run_id)}
                        >
                          <TableCell className="font-mono text-xs">
                            <span className={selected ? 'text-[#528BFF] font-semibold' : ''}>
                              {run.run_id}
                            </span>
                            {run.error_summary && (
                              <p className="mt-0.5 text-[11px] text-[#F28B8B] font-sans">
                                {run.error_summary}
                              </p>
                            )}
                          </TableCell>
                          <TableCell>
                            <StatusIndicator status={run.status} />
                          </TableCell>
                          <TableCell className="text-xs text-[#8793A8]">
                            {formatTimestamp(run.started_at)}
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
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Repository Project"
        description="This action permanently removes the project and cascades across all runs, nodes, edges, and metrics in SQLite."
        footer={
          <>
            <Button variant="ghost" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleting}
              onClick={() => {
                void confirmDelete();
              }}
            >
              Delete Project
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#E9EDF5]">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-[#E9EDF5]">{deleteTarget?.name}</span> (
          <code className="font-mono text-xs text-[#8793A8]">{deleteTarget?.project_id}</code>)?
        </p>
      </Modal>
    </PageContainer>
  );
}
