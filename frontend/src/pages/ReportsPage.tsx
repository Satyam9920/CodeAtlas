import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Upload,
} from 'lucide-react';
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
import { ApiClientError, analysisApi, normalizeApiError } from '@/services/apiClient';
import type { JsonReportResponse } from '@/types/api';

type PreviewTab = 'summary' | 'graph' | 'raw';

export function ReportsPage() {
  const { notify } = useToast();
  const {
    projects,
    activeProjectId,
    activeProject,
    runs,
    activeRunId,
    selectProject,
    setActiveRunId,
  } = useWorkspace();

  const [report, setReport] = useState<JsonReportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<'json' | 'csv' | null>(null);
  const [previewTab, setPreviewTab] = useState<PreviewTab>('summary');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!activeProjectId || activeProject?.status !== 'COMPLETED') {
      setReport(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    analysisApi
      .getJsonReport(activeProjectId, activeRunId ?? undefined, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setReport(res);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(normalizeApiError(err));
        setReport(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeProjectId, activeProject?.status, activeRunId, refreshTick]);

  const handleDownload = async (format: 'json' | 'csv') => {
    if (!activeProjectId) return;
    setDownloadingFormat(format);
    try {
      const { blob, filename } = await analysisApi.downloadReport(
        activeProjectId,
        format,
        activeRunId ?? undefined,
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      notify({
        variant: 'success',
        title: `${format.toUpperCase()} report downloaded`,
        description: `Saved ${filename}`,
      });
    } catch (err) {
      const normalized = normalizeApiError(err);
      notify({
        variant: 'error',
        title: `Failed to export ${format.toUpperCase()} report`,
        description: normalized.message,
      });
    } finally {
      setDownloadingFormat(null);
    }
  };

  const rawJsonText = useMemo(() => {
    if (!report) return '';
    return JSON.stringify(report, null, 2);
  }, [report]);

  const handleCopyJson = async () => {
    if (!rawJsonText) return;
    try {
      await navigator.clipboard.writeText(rawJsonText);
      notify({
        variant: 'success',
        title: 'JSON report copied',
        description: 'Full report payload copied to clipboard.',
      });
    } catch {
      notify({
        variant: 'warning',
        title: 'Clipboard access unavailable',
        description: 'Use the Download JSON button to save the report locally.',
      });
    }
  };

  return (
    <PageContainer
      title="Reports"
      description="Preview persisted analysis reports and download portable JSON or CSV exports."
      actions={
        activeProjectId && activeProject?.status === 'COMPLETED' ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleDownload('csv')}
              loading={downloadingFormat === 'csv'}
              disabled={downloadingFormat !== null}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleDownload('json')}
              loading={downloadingFormat === 'json'}
              disabled={downloadingFormat !== null}
            >
              <FileJson className="h-3.5 w-3.5" />
              Export JSON
            </Button>
          </div>
        ) : undefined
      }
    >
      {projects.length === 0 || !activeProjectId ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No reports available"
          description="Upload and analyze a project repository first to generate downloadable architecture reports."
          action={
            <Link to="/projects">
              <Button variant="primary">
                <Upload className="h-4 w-4" />
                Go to Projects
              </Button>
            </Link>
          }
        />
      ) : (
        <>
          {/* Scope Selector */}
          <Card>
            <CardContent className="flex flex-wrap items-end gap-4 pt-5">
              <Select
                label="Report Project"
                value={activeProjectId}
                onChange={(e) => selectProject(e.target.value)}
                className="min-w-[220px]"
                options={projects.map((p) => ({
                  value: p.project_id,
                  label: `${p.name} (${p.status})`,
                }))}
              />

              {runs.length > 0 && (
                <Select
                  label="Analysis Run"
                  value={activeRunId ?? runs[0]?.run_id ?? ''}
                  onChange={(e) => setActiveRunId(e.target.value || null)}
                  className="min-w-[220px]"
                  options={runs.map((run) => ({
                    value: run.run_id,
                    label: `${run.run_id.slice(0, 8)} · ${run.status} (${new Date(run.started_at).toLocaleDateString()})`,
                  }))}
                />
              )}

              <div className="ml-auto flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDownload('csv')}
                  disabled={activeProject?.status !== 'COMPLETED' || downloadingFormat !== null}
                  loading={downloadingFormat === 'csv'}
                >
                  <Download className="h-3.5 w-3.5" />
                  Download CSV
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDownload('json')}
                  disabled={activeProject?.status !== 'COMPLETED' || downloadingFormat !== null}
                  loading={downloadingFormat === 'json'}
                >
                  <Download className="h-3.5 w-3.5" />
                  Download JSON
                </Button>
              </div>
            </CardContent>
          </Card>

          {activeProject && activeProject.status !== 'COMPLETED' ? (
            <EmptyState
              icon={<AlertTriangle className="h-6 w-6" />}
              title={`Project status is ${activeProject.status}`}
              description="Reports can only be generated and exported for completed analysis runs."
            />
          ) : error ? (
            <ErrorState
              title="Failed to load report preview"
              message={error.message}
              code={error.code}
              onRetry={() => setRefreshTick((t) => t + 1)}
            />
          ) : loading ? (
            <SkeletonTable rows={6} />
          ) : !report ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title="Report preview empty"
              description="No report payload was returned for the selected run."
            />
          ) : (
            <>
              {/* Report metadata bar */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Card className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
                    Report Status
                  </p>
                  <div className="mt-2">
                    <StatusIndicator status={report.status} />
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-[#8793A8]">
                    Schema v{report.schema_version}
                  </p>
                </Card>

                <Card className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
                    Source Coverage
                  </p>
                  <p className="mt-1.5 font-display text-2xl font-semibold text-[#E9EDF5]">
                    {report.language_summary.total_supported_files ?? 0}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#8793A8]">
                    {report.language_summary.java_files ?? 0} Java ·{' '}
                    {report.language_summary.python_files ?? 0} Python
                  </p>
                </Card>

                <Card className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
                    Graph Elements
                  </p>
                  <p className="mt-1.5 font-display text-2xl font-semibold text-[#E9EDF5]">
                    {report.summary.total_nodes} / {report.summary.total_edges}
                  </p>
                  <p className="mt-1 text-xs text-[#8793A8]">Nodes / Edges recorded</p>
                </Card>

                <Card className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
                    Diagnostics & Cycles
                  </p>
                  <p className="mt-1.5 font-display text-2xl font-semibold text-[#E9EDF5]">
                    {report.summary.cycle_count} cycles
                  </p>
                  <p className="mt-1 text-xs text-[#8793A8]">
                    {report.diagnostics?.warnings?.length ?? 0} parser warning(s)
                  </p>
                </Card>
              </div>

              {/* Preview Tabs */}
              <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>{report.project_name} — Analysis Report</CardTitle>
                    <CardDescription className="font-mono text-xs">
                      run_id: {report.run_id} · generated {new Date(report.created_at).toLocaleString()}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(['summary', 'graph', 'raw'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setPreviewTab(tab)}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                          previewTab === tab
                            ? 'border-[#528BFF]/60 bg-[#528BFF]/15 text-[#E9EDF5]'
                            : 'border-[#29364B] bg-[#101522] text-[#8793A8] hover:text-[#E9EDF5]'
                        }`}
                      >
                        {tab === 'graph' ? 'Nodes & Edges' : tab === 'raw' ? 'Raw JSON' : 'Summary'}
                      </button>
                    ))}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {previewTab === 'summary' && (
                    <div className="space-y-6">
                      {report.caveat && (
                        <p className="rounded-md border border-[#29364B] bg-[#101522] px-3.5 py-2.5 text-xs text-[#8793A8]">
                          {report.caveat}
                        </p>
                      )}

                      <div>
                        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#8793A8]">
                          Top Coupled Nodes (Top 15)
                        </h4>
                        <TableContainer>
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Node</TableHead>
                                <TableHead>Kind</TableHead>
                                <TableHead>Language</TableHead>
                                <TableHead className="text-right">In</TableHead>
                                <TableHead className="text-right">Out</TableHead>
                                <TableHead className="text-right">Total</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {report.node_metrics.slice(0, 15).map((m) => (
                                <TableRow key={m.node_id}>
                                  <TableCell className="font-mono text-xs text-[#E9EDF5]">
                                    {m.name}
                                  </TableCell>
                                  <TableCell>
                                    <Badge mono>{m.kind}</Badge>
                                  </TableCell>
                                  <TableCell>
                                    <Badge
                                      variant={
                                        m.language === 'java'
                                          ? 'blue'
                                          : m.language === 'python'
                                            ? 'cyan'
                                            : 'default'
                                      }
                                      mono
                                    >
                                      {m.language}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="text-right font-mono text-xs text-[#54D6D0]">
                                    {m.in_degree}
                                  </TableCell>
                                  <TableCell className="text-right font-mono text-xs text-[#528BFF]">
                                    {m.out_degree}
                                  </TableCell>
                                  <TableCell className="text-right font-mono text-xs font-semibold text-[#E9EDF5]">
                                    {m.total_degree}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </div>

                      {report.diagnostics?.warnings?.length > 0 && (
                        <div>
                          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#F2B45C]">
                            Parser Diagnostics ({report.diagnostics.warnings.length})
                          </h4>
                          <ul className="space-y-1.5">
                            {report.diagnostics.warnings.map((w, idx) => (
                              <li
                                key={`${w.file_path}-${idx}`}
                                className="rounded-md border border-[#F2B45C]/30 bg-[#F2B45C]/5 px-3 py-2 text-xs"
                              >
                                <span className="font-mono text-[#F2B45C]">[{w.category}]</span>{' '}
                                <span className="font-mono text-[#E9EDF5]">{w.file_path}</span>
                                {w.line != null && (
                                  <span className="font-mono text-[#8793A8]">:{w.line}</span>
                                )}
                                <p className="mt-0.5 text-[#8793A8]">{w.message}</p>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {previewTab === 'graph' && (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                      <div>
                        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#8793A8]">
                          Nodes Preview ({Math.min(25, report.nodes.length)} of {report.nodes.length})
                        </h4>
                        <TableContainer>
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Kind</TableHead>
                                <TableHead>Lang</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {report.nodes.slice(0, 25).map((n) => (
                                <TableRow key={n.id}>
                                  <TableCell className="font-mono text-xs text-[#E9EDF5]">
                                    {n.name}
                                  </TableCell>
                                  <TableCell>
                                    <Badge mono>{n.kind}</Badge>
                                  </TableCell>
                                  <TableCell className="font-mono text-xs text-[#8793A8]">
                                    {n.language}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </div>

                      <div>
                        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#8793A8]">
                          Edges Preview ({Math.min(25, report.edges.length)} of {report.edges.length})
                        </h4>
                        <TableContainer>
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Source</TableHead>
                                <TableHead>Kind</TableHead>
                                <TableHead>Target</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {report.edges.slice(0, 25).map((e, idx) => (
                                <TableRow key={`${e.source}-${e.kind}-${e.target}-${idx}`}>
                                  <TableCell className="max-w-[140px] truncate font-mono text-xs text-[#E9EDF5]">
                                    {e.source}
                                  </TableCell>
                                  <TableCell>
                                    <Badge variant="blue" mono>
                                      {e.kind}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="max-w-[140px] truncate font-mono text-xs text-[#8793A8]">
                                    {e.target}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </div>
                    </div>
                  )}

                  {previewTab === 'raw' && (
                    <div className="space-y-2">
                      <div className="flex justify-end">
                        <Button variant="secondary" size="sm" onClick={handleCopyJson}>
                          <Copy className="h-3.5 w-3.5" />
                          Copy JSON
                        </Button>
                      </div>
                      <pre className="max-h-[480px] overflow-auto rounded-lg border border-[#29364B] bg-[#101522] p-4 font-mono text-xs text-[#E9EDF5]">
                        {rawJsonText}
                      </pre>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </>
      )}
    </PageContainer>
  );
}
