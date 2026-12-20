import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpDown, GitCompareArrows, Network, Upload } from 'lucide-react';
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
import { ApiClientError, analysisApi, graphApi, normalizeApiError } from '@/services/apiClient';
import type { EdgeKind, GraphEdge, GraphNode, MetricsResponse } from '@/types/api';
import { getEdgeKindGranularityMeta } from '@/utils/formatters';

type EdgeSortKey = 'source' | 'target' | 'kind' | 'line';

export function DependencyAnalysisPage() {
  const navigate = useNavigate();
  const { activeProjectId, activeProject, activeRunId } = useWorkspace();

  const [language, setLanguage] = useState<'all' | 'java' | 'python'>('all');
  const [edgeKind, setEdgeKind] = useState<'all' | EdgeKind>('depends_on');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<EdgeSortKey>('source');
  const [sortAsc, setSortAsc] = useState(true);

  const [nodesById, setNodesById] = useState<Map<string, GraphNode>>(new Map());
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!activeProjectId || activeProject?.status !== 'COMPLETED') {
      setEdges([]);
      setMetrics(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const metricsEdgeKind =
      edgeKind === 'all' || edgeKind === 'contains' ? 'depends_on' : edgeKind;

    Promise.all([
      graphApi.getGraph(
        activeProjectId,
        {
          runId: activeRunId ?? undefined,
          language,
          edgeKind: edgeKind === 'all' ? undefined : [edgeKind],
          limit: 1500,
        },
        controller.signal,
      ),
      analysisApi.getMetrics(
        activeProjectId,
        { runId: activeRunId ?? undefined, edgeKind: metricsEdgeKind, limit: 500 },
        controller.signal,
      ),
    ])
      .then(([graphRes, metricsRes]) => {
        if (controller.signal.aborted) return;
        const map = new Map<string, GraphNode>();
        for (const n of graphRes.nodes) {
          map.set(n.id, n);
        }
        setNodesById(map);
        setEdges(graphRes.edges.filter((e) => (edgeKind === 'all' ? e.kind !== 'contains' : true)));
        setMetrics(metricsRes);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(normalizeApiError(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [activeProjectId, activeProject?.status, activeRunId, language, edgeKind, refreshTick]);

  const degreeCounts = useMemo(() => {
    const incoming = new Map<string, number>();
    const outgoing = new Map<string, number>();
    for (const e of edges) {
      outgoing.set(e.source, (outgoing.get(e.source) ?? 0) + 1);
      incoming.set(e.target, (incoming.get(e.target) ?? 0) + 1);
    }
    return { incoming, outgoing };
  }, [edges]);

  const filteredAndSortedEdges = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = edges.filter((e) => {
      if (!q) return true;
      return (
        e.source.toLowerCase().includes(q) ||
        e.target.toLowerCase().includes(q) ||
        (e.evidence_file ?? '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'source') cmp = a.source.localeCompare(b.source);
      else if (sortKey === 'target') cmp = a.target.localeCompare(b.target);
      else if (sortKey === 'kind') cmp = a.kind.localeCompare(b.kind);
      else cmp = (a.evidence_line ?? 0) - (b.evidence_line ?? 0);
      return sortAsc ? cmp : -cmp;
    });
  }, [edges, search, sortKey, sortAsc]);

  const activeMetricsEdgeKind =
    edgeKind === 'all' || edgeKind === 'contains' ? 'depends_on' : edgeKind;
  const activeEdgeGranularity = useMemo(
    () => getEdgeKindGranularityMeta(metrics?.analysis_edge_kind ?? activeMetricsEdgeKind),
    [metrics?.analysis_edge_kind, activeMetricsEdgeKind],
  );

  const toggleSort = (key: EdgeSortKey) => {
    if (sortKey === key) setSortAsc((prev) => !prev);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  if (!activeProjectId || !activeProject) {
    return (
      <PageContainer
        title="Dependency Analysis"
        description="Inspect dependency relationships, incoming/outgoing fan counts, and detected circular components."
      >
        <EmptyState
          icon={<GitCompareArrows className="h-5 w-5 text-[#528BFF]" />}
          title="No active repository selected"
          description="Select or upload a repository on the Projects page to analyze its dependency structure."
          action={
            <Link to="/projects">
              <Button variant="primary" leftIcon={<Upload className="h-4 w-4" />}>
                Go to Projects
              </Button>
            </Link>
          }
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer
      title="Dependency Analysis"
      description="Inspect typed dependencies, circular dependency chains, and source-line evidence."
      badge={
        <Badge variant="cyan" mono>
          {activeProject.name}
        </Badge>
      }
    >
      {error && (
        <ErrorState
          title="Failed to load dependency analysis"
          code={error.code}
          message={error.message}
          onRetry={() => setRefreshTick((t) => t + 1)}
        />
      )}

      {/* Summary strip */}
      {metrics && (
        <div className="grid gap-4 sm:grid-cols-4">
          <Card>
            <CardHeader>
              <CardDescription>Displayed Relationships</CardDescription>
              <CardTitle className="mt-1 font-mono text-2xl">{edges.length}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>{activeEdgeGranularity.metricCardLabel}</CardDescription>
              <CardTitle className="mt-1 font-mono text-2xl">
                {metrics.summary.edges_by_kind?.[metrics.analysis_edge_kind] ?? 0}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Strongly Connected Cycles</CardDescription>
              <CardTitle
                className={`mt-1 font-mono text-2xl ${
                  metrics.cycles.length > 0 ? 'text-[#F2B45C]' : 'text-[#54D6D0]'
                }`}
              >
                {metrics.cycles.length}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Nodes in Cycles</CardDescription>
              <CardTitle className="mt-1 font-mono text-2xl">
                {metrics.summary.nodes_in_cycles}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>
      )}

      {/* Cycles panel */}
      {metrics && (
        <Card>
          <CardHeader>
            <CardTitle>Circular Dependencies (Tarjan SCC)</CardTitle>
            <CardDescription>
              Strongly connected components on {metrics.analysis_edge_kind} edges (
              {activeEdgeGranularity.entityLabel})
            </CardDescription>
          </CardHeader>
          <CardContent>
            {metrics.cycles.length === 0 ? (
              <p className="text-sm text-[#54D6D0]">
                No circular dependencies detected on {metrics.analysis_edge_kind} edges.
              </p>
            ) : (
              <div className="space-y-3">
                {metrics.cycles.map((cycle) => {
                  const path = cycle.cycle_path ?? cycle.sample_path ?? cycle.members;
                  return (
                    <div
                      key={cycle.scc_id}
                      className="flex flex-col gap-3 rounded-lg border border-[#F2B45C]/35 bg-[#101522] p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="amber" mono>
                            {cycle.scc_id}
                          </Badge>
                          <Badge variant="default" mono>
                            {cycle.members.length} member(s)
                          </Badge>
                          {cycle.is_self_loop && (
                            <Badge variant="danger" mono>
                              SELF LOOP
                            </Badge>
                          )}
                        </div>
                        <p className="font-mono text-xs text-[#E9EDF5] break-all">
                          {path.join('  →  ')}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="shrink-0 whitespace-nowrap"
                        leftIcon={<Network className="h-3.5 w-3.5 text-[#F2B45C]" />}
                        onClick={() =>
                          navigate(
                            `/architecture?projectId=${encodeURIComponent(activeProjectId)}&focusCycles=1&nodeId=${encodeURIComponent(cycle.members[0])}`,
                          )
                        }
                      >
                        Open in Map
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Filters & relationships table */}
      <FilterBar className="justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Filter by source, target, or file..."
            className="w-64"
          />
          <Select
            aria-label="Language filter"
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'all' | 'java' | 'python')}
            options={[
              { value: 'all', label: 'All Languages' },
              { value: 'java', label: 'Java Only' },
              { value: 'python', label: 'Python Only' },
            ]}
          />
          <Select
            aria-label="Edge kind filter"
            value={edgeKind}
            onChange={(e) => setEdgeKind(e.target.value as 'all' | EdgeKind)}
            options={[
              { value: 'depends_on', label: 'depends_on (Normalized)' },
              { value: 'imports', label: 'imports' },
              { value: 'inherits', label: 'inherits' },
              { value: 'implements', label: 'implements' },
              { value: 'calls', label: 'calls' },
              { value: 'all', label: 'All Dependency Edges' },
            ]}
          />
        </div>
        <span className="font-mono text-xs text-[#8793A8]">
          {filteredAndSortedEdges.length} edge(s)
        </span>
      </FilterBar>

      {loading ? (
        <SkeletonTable rows={6} />
      ) : filteredAndSortedEdges.length === 0 ? (
        <EmptyState
          icon={<GitCompareArrows className="h-5 w-5 text-[#8793A8]" />}
          title="No matching dependency edges"
          description={`No ${edgeKind === 'all' ? 'dependency' : edgeKind} relationships matched your current filters. Try switching edge kind or clearing the search filter.`}
        />
      ) : (
        <TableContainer>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead
                  aria-sort={
                    sortKey === 'source' ? (sortAsc ? 'ascending' : 'descending') : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('source')}
                    className="inline-flex items-center gap-1 hover:text-[#E9EDF5]"
                  >
                    Source <ArrowUpDown className="h-3 w-3" />
                  </button>
                </TableHead>
                <TableHead
                  aria-sort={sortKey === 'kind' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('kind')}
                    className="inline-flex items-center gap-1 hover:text-[#E9EDF5]"
                  >
                    Kind <ArrowUpDown className="h-3 w-3" />
                  </button>
                </TableHead>
                <TableHead
                  aria-sort={
                    sortKey === 'target' ? (sortAsc ? 'ascending' : 'descending') : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('target')}
                    className="inline-flex items-center gap-1 hover:text-[#E9EDF5]"
                  >
                    Target <ArrowUpDown className="h-3 w-3" />
                  </button>
                </TableHead>
                <TableHead
                  aria-sort={sortKey === 'line' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('line')}
                    className="inline-flex items-center gap-1 hover:text-[#E9EDF5]"
                  >
                    Evidence <ArrowUpDown className="h-3 w-3" />
                  </button>
                </TableHead>
                <TableHead>Fan Counts</TableHead>
                <TableHead className="text-right">Map</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAndSortedEdges.map((edge, idx) => {
                const srcNode = nodesById.get(edge.source);
                const tgtNode = nodesById.get(edge.target);
                return (
                  <TableRow key={`${edge.source}-${edge.target}-${edge.kind}-${idx}`}>
                    <TableCell className="font-mono text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/architecture?projectId=${encodeURIComponent(activeProjectId)}&nodeId=${encodeURIComponent(edge.source)}`,
                          )
                        }
                        className="text-left text-[#528BFF] hover:underline break-all"
                      >
                        {edge.source}
                      </button>
                      {srcNode && (
                        <span className="ml-2 text-[10px] text-[#8793A8]">
                          [{srcNode.language} · {srcNode.kind}]
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={edge.kind === 'depends_on' ? 'cyan' : 'default'}
                        mono
                      >
                        {edge.kind}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/architecture?projectId=${encodeURIComponent(activeProjectId)}&nodeId=${encodeURIComponent(edge.target)}`,
                          )
                        }
                        className="text-left text-[#9878FF] hover:underline break-all"
                      >
                        {edge.target}
                      </button>
                      {tgtNode && (
                        <span className="ml-2 text-[10px] text-[#8793A8]">
                          [{tgtNode.kind}]
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-[#8793A8]">
                      {edge.evidence_file ?? '—'}
                      {edge.evidence_line ? `:${edge.evidence_line}` : ''}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-[#8793A8] whitespace-nowrap">
                      out:{degreeCounts.outgoing.get(edge.source) ?? 0} / in:
                      {degreeCounts.incoming.get(edge.target) ?? 0}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          navigate(
                            `/architecture?projectId=${encodeURIComponent(activeProjectId)}&nodeId=${encodeURIComponent(edge.source)}`,
                          )
                        }
                      >
                        Inspect
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </PageContainer>
  );
}
