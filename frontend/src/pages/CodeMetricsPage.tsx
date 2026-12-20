import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, BarChart3, Info, Upload } from 'lucide-react';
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
  FilterBar,
  SearchInput,
  Select,
  SkeletonTable,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import { useWorkspace } from '@/context/WorkspaceContext';
import { ApiClientError, analysisApi, normalizeApiError } from '@/services/apiClient';
import type { MetricsQueryParams, MetricsResponse } from '@/types/api';
import { getEdgeKindGranularityMeta } from '@/utils/formatters';

type MetricEdgeBasis = NonNullable<MetricsQueryParams['edgeKind']>;
type MetricSortBy = NonNullable<MetricsQueryParams['sortBy']> | 'name';

export function CodeMetricsPage() {
  const navigate = useNavigate();
  const { activeProjectId, activeProject, activeRunId } = useWorkspace();

  const [edgeKind, setEdgeKind] = useState<MetricEdgeBasis>('depends_on');
  const [sortBy, setSortBy] = useState<MetricSortBy>('total_degree');
  const [languageFilter, setLanguageFilter] = useState<'all' | 'java' | 'python' | 'system'>('all');
  const [kindFilter, setKindFilter] = useState<string>('all');
  const [cyclesOnly, setCyclesOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);

  useEffect(() => {
    if (!activeProjectId || activeProject?.status !== 'COMPLETED') {
      setMetrics(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    analysisApi
      .getMetrics(
        activeProjectId,
        {
          runId: activeRunId ?? undefined,
          edgeKind,
          sortBy: sortBy === 'name' ? 'total_degree' : sortBy,
          limit: 500,
        },
        controller.signal,
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        setMetrics(res);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(normalizeApiError(err));
        setMetrics(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeProjectId, activeProject?.status, activeRunId, edgeKind, sortBy, refreshTick]);

  const granularityMeta = useMemo(
    () => getEdgeKindGranularityMeta(metrics?.analysis_edge_kind ?? edgeKind),
    [metrics?.analysis_edge_kind, edgeKind],
  );

  const availableKinds = useMemo(() => {
    if (!metrics) return [];
    return Array.from(new Set(metrics.node_metrics.map((m) => m.kind))).sort();
  }, [metrics]);

  const filteredNodeMetrics = useMemo(() => {
    if (!metrics) return [];
    const q = search.trim().toLowerCase();
    const list = metrics.node_metrics
      .filter((m) => (languageFilter === 'all' ? true : m.language === languageFilter))
      .filter((m) => (kindFilter === 'all' ? true : m.kind === kindFilter))
      .filter((m) => (cyclesOnly ? m.in_cycle : true))
      .filter((m) => {
        if (!q) return true;
        return m.name.toLowerCase().includes(q) || m.node_id.toLowerCase().includes(q);
      });

    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return [...list].sort((a, b) => b[sortBy] - a[sortBy] || a.name.localeCompare(b.name));
  }, [metrics, languageFilter, kindFilter, cyclesOnly, search, sortBy]);

  const languageBars = useMemo(() => {
    if (!metrics) return [];
    const entries = Object.entries(metrics.summary.nodes_by_language ?? {});
    const max = Math.max(1, ...entries.map(([, count]) => count));
    return entries.map(([key, count]) => ({ key, count, pct: Math.round((count / max) * 100) }));
  }, [metrics]);

  const edgeKindBars = useMemo(() => {
    if (!metrics) return [];
    const entries = Object.entries(metrics.summary.edges_by_kind ?? {});
    const max = Math.max(1, ...entries.map(([, count]) => count));
    return entries.map(([key, count]) => ({ key, count, pct: Math.round((count / max) * 100) }));
  }, [metrics]);

  const nodeKindBars = useMemo(() => {
    if (!metrics) return [];
    const entries = Object.entries(metrics.summary.nodes_by_kind ?? {});
    const max = Math.max(1, ...entries.map(([, count]) => count));
    return entries.map(([key, count]) => ({ key, count, pct: Math.round((count / max) * 100) }));
  }, [metrics]);

  return (
    <PageContainer
      title="Code Metrics"
      description="Inspect structural coupling (fan-in, fan-out), cycle participation, and node/edge composition."
    >
      {!activeProjectId ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="No project selected"
          description="Select or upload an analyzed project to examine structural complexity and coupling metrics."
          action={
            <Link to="/projects">
              <Button variant="primary">
                <Upload className="h-4 w-4" />
                Go to Projects
              </Button>
            </Link>
          }
        />
      ) : activeProject && activeProject.status !== 'COMPLETED' ? (
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6" />}
          title={`Project status is ${activeProject.status}`}
          description="Code metrics are generated after analysis reaches COMPLETED status."
          action={
            <Link to="/projects">
              <Button variant="secondary">Inspect Run Status</Button>
            </Link>
          }
        />
      ) : (
        <>
          <FilterBar>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search node metrics..."
              className="w-64"
              aria-label="Search node metrics"
            />

            <Select
              label="Edge Basis"
              value={edgeKind}
              onChange={(e) => {
                setEdgeKind(e.target.value as MetricEdgeBasis);
                setKindFilter('all');
              }}
              options={[
                { value: 'depends_on', label: getEdgeKindGranularityMeta('depends_on').selectOptionLabel },
                { value: 'imports', label: getEdgeKindGranularityMeta('imports').selectOptionLabel },
                { value: 'calls', label: getEdgeKindGranularityMeta('calls').selectOptionLabel },
                { value: 'inherits', label: getEdgeKindGranularityMeta('inherits').selectOptionLabel },
                { value: 'implements', label: getEdgeKindGranularityMeta('implements').selectOptionLabel },
              ]}
            />

            <Select
              label="Sort By"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as MetricSortBy)}
              options={[
                { value: 'total_degree', label: 'Total Degree (Hubs)' },
                { value: 'in_degree', label: 'Fan-In (In-Degree)' },
                { value: 'out_degree', label: 'Fan-Out (Out-Degree)' },
                { value: 'name', label: 'Node Name (A-Z)' },
              ]}
            />

            <Select
              label="Language"
              value={languageFilter}
              onChange={(e) =>
                setLanguageFilter(e.target.value as 'all' | 'java' | 'python' | 'system')
              }
              options={[
                { value: 'all', label: 'All Languages' },
                { value: 'java', label: 'Java' },
                { value: 'python', label: 'Python' },
                { value: 'system', label: 'System / External' },
              ]}
            />

            <Select
              label="Node Kind"
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Kinds' },
                ...availableKinds.map((kind) => ({ value: kind, label: kind })),
              ]}
            />

            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-[#29364B] bg-[#101522] px-3 py-1.5 text-xs text-[#E9EDF5]">
              <input
                type="checkbox"
                checked={cyclesOnly}
                onChange={(e) => setCyclesOnly(e.target.checked)}
                className="accent-[#F2B45C]"
              />
              Cycle Members Only
            </label>
          </FilterBar>

          {error && (
            <ErrorState
              title="Failed to load metrics"
              message={error.message}
              code={error.code}
              onRetry={() => setRefreshTick((t) => t + 1)}
            />
          )}

          {loading ? (
            <SkeletonTable rows={7} />
          ) : !metrics ? (
            <EmptyState
              icon={<BarChart3 className="h-6 w-6" />}
              title="Metrics unavailable"
              description="No structural metrics were returned for the selected run."
            />
          ) : (
            <>
              {/* Caveat notice */}
              {metrics.caveat && (
                <div className="flex items-start gap-2.5 rounded-lg border border-[#29364B] bg-[#192235]/80 px-4 py-3 text-xs text-[#8793A8]">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#528BFF]" />
                  <span>{metrics.caveat}</span>
                </div>
              )}

              {/* Summary KPIs */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Card className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
                    Total Nodes
                  </p>
                  <p className="mt-1.5 font-display text-2xl font-semibold text-[#E9EDF5]">
                    {metrics.summary.total_nodes}
                  </p>
                  <p className="mt-1 text-xs text-[#8793A8]">Across files and symbols</p>
                </Card>

                <Card className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
                    Total Edges
                  </p>
                  <p className="mt-1.5 font-display text-2xl font-semibold text-[#E9EDF5]">
                    {metrics.summary.total_edges}
                  </p>
                  <p className="mt-1 text-xs text-[#8793A8]">
                    Basis: <span className="font-mono text-[#E9EDF5]">{metrics.analysis_edge_kind}</span>
                    {' · '}
                    <span>{granularityMeta.entityLabel}</span>
                  </p>
                </Card>

                <Card className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
                    Circular Dependencies
                  </p>
                  <p
                    className={`mt-1.5 font-display text-2xl font-semibold ${
                      metrics.summary.cycle_count > 0 ? 'text-[#F2B45C]' : 'text-[#54D6D0]'
                    }`}
                  >
                    {metrics.summary.cycle_count}
                  </p>
                  <p className="mt-1 text-xs text-[#8793A8]">Strongly connected components</p>
                </Card>

                <Card className="p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
                    Nodes in Cycles
                  </p>
                  <p className="mt-1.5 font-display text-2xl font-semibold text-[#E9EDF5]">
                    {metrics.summary.nodes_in_cycles}
                  </p>
                  <p className="mt-1 text-xs text-[#8793A8]">Components in circular chains</p>
                </Card>
              </div>

              {/* Distribution breakdown cards */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <Card>
                  <CardHeader>
                    <CardTitle>Nodes by Language</CardTitle>
                    <CardDescription>Detected structural nodes per ecosystem</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {languageBars.length === 0 ? (
                      <p className="text-xs text-[#8793A8]">No language counts recorded.</p>
                    ) : (
                      languageBars.map((bar) => (
                        <div key={bar.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono uppercase text-[#E9EDF5]">{bar.key}</span>
                            <span className="font-mono text-[#8793A8]">{bar.count}</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-[#101522]">
                            <div
                              className={`h-full rounded-full ${
                                bar.key === 'java'
                                  ? 'bg-[#528BFF]'
                                  : bar.key === 'python'
                                    ? 'bg-[#54D6D0]'
                                    : 'bg-[#8793A8]'
                              }`}
                              style={{ width: `${bar.pct}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Nodes by Kind</CardTitle>
                    <CardDescription>AST & container hierarchy distribution</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {nodeKindBars.length === 0 ? (
                      <p className="text-xs text-[#8793A8]">No node kind counts recorded.</p>
                    ) : (
                      nodeKindBars.map((bar) => (
                        <div key={bar.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-[#E9EDF5]">{bar.key}</span>
                            <span className="font-mono text-[#8793A8]">{bar.count}</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-[#101522]">
                            <div
                              className="h-full rounded-full bg-[#9878FF]"
                              style={{ width: `${bar.pct}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Edges by Relationship</CardTitle>
                    <CardDescription>Static relationship density per edge kind</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {edgeKindBars.length === 0 ? (
                      <p className="text-xs text-[#8793A8]">No edge counts recorded.</p>
                    ) : (
                      edgeKindBars.map((bar) => (
                        <div key={bar.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-[#E9EDF5]">{bar.key}</span>
                            <span className="font-mono text-[#8793A8]">{bar.count}</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-[#101522]">
                            <div
                              className="h-full rounded-full bg-[#528BFF]"
                              style={{ width: `${bar.pct}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Node coupling metrics table */}
              <Card>
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>Node Coupling Table ({filteredNodeMetrics.length})</CardTitle>
                    <CardDescription>
                      Granularity: {granularityMeta.entityLabel} · Fan-in (`in_degree`) = incoming dependents · Fan-out (`out_degree`) = outgoing dependencies
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent>
                  {filteredNodeMetrics.length === 0 ? (
                    <EmptyState
                      icon={<BarChart3 className="h-5 w-5" />}
                      title="No matching node metrics"
                      description={
                        metrics.node_metrics.length === 0
                          ? `No ${granularityMeta.entityLabel.toLowerCase()} were recorded for '${metrics.analysis_edge_kind}' edges in this run.`
                          : 'Adjust your search term, kind filter, or cycle toggle.'
                      }
                    />
                  ) : (
                    <TableContainer>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Node</TableHead>
                            <TableHead>Kind</TableHead>
                            <TableHead>Language</TableHead>
                            <TableHead className="text-right">Fan-In</TableHead>
                            <TableHead className="text-right">Fan-Out</TableHead>
                            <TableHead className="text-right">Total</TableHead>
                            <TableHead>Cycle</TableHead>
                            <TableHead className="text-right">Inspect</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredNodeMetrics.slice(0, 200).map((row) => (
                            <TableRow key={row.node_id}>
                              <TableCell>
                                <div>
                                  <p className="font-mono text-xs font-medium text-[#E9EDF5]">
                                    {row.name}
                                  </p>
                                  <p className="max-w-[320px] truncate font-mono text-[11px] text-[#8793A8]">
                                    {row.node_id}
                                  </p>
                                </div>
                              </TableCell>
                              <TableCell>
                                <Badge mono>{row.kind}</Badge>
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    row.language === 'java'
                                      ? 'blue'
                                      : row.language === 'python'
                                        ? 'cyan'
                                        : 'default'
                                  }
                                  mono
                                >
                                  {row.language}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs text-[#54D6D0]">
                                {row.in_degree}
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs text-[#528BFF]">
                                {row.out_degree}
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs font-semibold text-[#E9EDF5]">
                                {row.total_degree}
                              </TableCell>
                              <TableCell>
                                {row.in_cycle ? (
                                  <Badge variant="amber" mono>
                                    {row.scc_id ?? 'cycle'}
                                  </Badge>
                                ) : (
                                  <span className="font-mono text-xs text-[#8793A8]">—</span>
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex justify-end gap-1.5">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      navigate(
                                        `/architecture?projectId=${encodeURIComponent(
                                          activeProjectId,
                                        )}&nodeId=${encodeURIComponent(row.node_id)}`,
                                      )
                                    }
                                  >
                                    Map
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      navigate(
                                        `/impact?projectId=${encodeURIComponent(
                                          activeProjectId,
                                        )}&nodeId=${encodeURIComponent(row.node_id)}`,
                                      )
                                    }
                                  >
                                    Impact
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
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
