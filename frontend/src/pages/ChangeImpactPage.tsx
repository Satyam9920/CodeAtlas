import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Flame,
  Network,
  RefreshCw,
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
  FilterBar,
  FilterGroup,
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
import type { EdgeKind, GraphNode, ImpactResponse, ImpactedNode } from '@/types/api';

const IMPACT_EDGE_OPTIONS: { value: EdgeKind; label: string }[] = [
  { value: 'depends_on', label: 'depends_on' },
  { value: 'imports', label: 'imports' },
  { value: 'calls', label: 'calls' },
  { value: 'inherits', label: 'inherits' },
  { value: 'implements', label: 'implements' },
];

type TierFilter = 'all' | 'direct' | 'indirect';

export function ChangeImpactPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeProjectId, activeProject, activeRunId, selectProject } = useWorkspace();

  const paramProjectId = searchParams.get('projectId');
  const paramNodeId = searchParams.get('nodeId');
  const paramMaxHops = searchParams.get('maxHops');

  const prevParamProjectIdRef = useRef<string | null>(paramProjectId);
  const prevActiveProjectIdRef = useRef<string | null>(activeProjectId);
  const didInitUrlSyncRef = useRef(false);

  const isActiveProjectLoaded = Boolean(
    activeProjectId && activeProject && activeProject.project_id === activeProjectId,
  );

  // Catalog of selectable nodes for the active project
  const [scopedProjectId, setScopedProjectId] = useState<string | null>(activeProjectId);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [nodesLoading, setNodesLoading] = useState(false);
  const [nodesError, setNodesError] = useState<ApiClientError | null>(null);
  const [nodeSearch, setNodeSearch] = useState('');
  const [catalogLanguage, setCatalogLanguage] = useState<'all' | 'java' | 'python'>('all');

  // Impact query parameters
  const initialMatchesUrlTarget = !paramProjectId || paramProjectId === activeProjectId;
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    initialMatchesUrlTarget ? (paramNodeId ?? '') : '',
  );
  const [maxHops, setMaxHops] = useState<number>(() => {
    const parsed = Number(paramMaxHops);
    return Number.isFinite(parsed) && parsed >= 1 && parsed <= 6 ? parsed : 3;
  });
  const [selectedEdgeKinds, setSelectedEdgeKinds] = useState<EdgeKind[]>([
    'depends_on',
    'imports',
    'calls',
    'inherits',
    'implements',
  ]);
  const [refreshTick, setRefreshTick] = useState(0);

  // Impact results state
  const [impact, setImpact] = useState<ImpactResponse | null>(null);
  const [impactLoading, setImpactLoading] = useState(false);
  const [impactError, setImpactError] = useState<ApiClientError | null>(null);
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [resultSearch, setResultSearch] = useState('');
  const [expandedEvidenceIds, setExpandedEvidenceIds] = useState<Set<string>>(new Set());

  // Synchronously clear project-scoped target/catalog/impact state when activeProjectId changes
  if (scopedProjectId !== activeProjectId) {
    const matchesUrlTarget = Boolean(
      activeProjectId && paramNodeId && (!paramProjectId || paramProjectId === activeProjectId),
    );
    setScopedProjectId(activeProjectId);
    setNodes([]);
    setNodesLoading(false);
    setNodesError(null);
    setSelectedNodeId(matchesUrlTarget ? (paramNodeId ?? '') : '');
    setImpact(null);
    setImpactLoading(false);
    setImpactError(null);
    setExpandedEvidenceIds(new Set());
  }

  // Reconcile URL ?projectId navigation vs manual workspace project switches
  useEffect(() => {
    const paramChanged = prevParamProjectIdRef.current !== paramProjectId;
    const projectChanged = prevActiveProjectIdRef.current !== activeProjectId;
    const isInitial = !didInitUrlSyncRef.current;

    prevParamProjectIdRef.current = paramProjectId;
    prevActiveProjectIdRef.current = activeProjectId;
    didInitUrlSyncRef.current = true;

    if ((isInitial || paramChanged) && paramProjectId && paramProjectId !== activeProjectId) {
      selectProject(paramProjectId);
      return;
    }

    if (
      projectChanged &&
      (searchParams.has('projectId') || searchParams.has('nodeId') || searchParams.has('maxHops')) &&
      (!paramProjectId || paramProjectId !== activeProjectId)
    ) {
      const next = new URLSearchParams(searchParams);
      next.delete('projectId');
      next.delete('nodeId');
      next.delete('maxHops');
      setSearchParams(next, { replace: true });
    }
  }, [paramProjectId, activeProjectId, selectProject, searchParams, setSearchParams]);

  // Sync URL nodeId changes
  useEffect(() => {
    if (paramNodeId && (!paramProjectId || paramProjectId === activeProjectId)) {
      setSelectedNodeId(paramNodeId);
    }
  }, [paramNodeId, paramProjectId, activeProjectId]);

  useEffect(() => {
    if (paramMaxHops) {
      const parsed = Number(paramMaxHops);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 6) {
        setMaxHops(parsed);
      }
    }
  }, [paramMaxHops]);

  // Load candidate nodes when project/run changes
  useEffect(() => {
    if (!activeProjectId || !isActiveProjectLoaded || activeProject?.status !== 'COMPLETED') {
      setNodes([]);
      setImpact(null);
      if (!paramNodeId || (paramProjectId && paramProjectId !== activeProjectId)) {
        setSelectedNodeId('');
      }
      return;
    }

    const controller = new AbortController();
    setNodesLoading(true);
    setNodesError(null);

    graphApi
      .getGraph(
        activeProjectId,
        {
          runId: activeRunId ?? undefined,
          granularity: 'all',
          limit: 1500,
        },
        controller.signal,
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        const selectable = res.nodes.filter((n) => n.kind !== 'project');
        setNodes(selectable);
        setSelectedNodeId((prev) => {
          const urlMatchesProject = !paramProjectId || paramProjectId === activeProjectId;
          if (urlMatchesProject && paramNodeId && selectable.some((n) => n.id === paramNodeId)) {
            return paramNodeId;
          }
          if (prev && selectable.some((n) => n.id === prev)) {
            return prev;
          }
          const preferred =
            selectable.find((n) => n.kind === 'file') ?? selectable[0] ?? null;
          return preferred ? preferred.id : '';
        });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setNodesError(normalizeApiError(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setNodesLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeProjectId, isActiveProjectLoaded, activeProject?.status, activeRunId, paramNodeId, paramProjectId]);

  // Fetch impact trace whenever selectedNodeId, maxHops, edgeKinds, or refreshTick changes
  useEffect(() => {
    if (
      !activeProjectId ||
      !isActiveProjectLoaded ||
      activeProject?.status !== 'COMPLETED' ||
      !selectedNodeId
    ) {
      setImpact(null);
      return;
    }

    const controller = new AbortController();
    setImpactLoading(true);
    setImpactError(null);

    analysisApi
      .getImpact(
        activeProjectId,
        {
          nodeId: selectedNodeId,
          runId: activeRunId ?? undefined,
          maxHops,
          edgeKinds: selectedEdgeKinds.length > 0 ? selectedEdgeKinds : undefined,
        },
        controller.signal,
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        setImpact(res);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setImpactError(normalizeApiError(err));
        setImpact(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setImpactLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    activeProjectId,
    isActiveProjectLoaded,
    activeProject?.status,
    activeRunId,
    selectedNodeId,
    maxHops,
    selectedEdgeKinds,
    refreshTick,
  ]);

  const filteredCatalog = useMemo(() => {
    const q = nodeSearch.trim().toLowerCase();
    return nodes
      .filter((n) => (catalogLanguage === 'all' ? true : n.language === catalogLanguage))
      .filter((n) => {
        if (!q) return true;
        return (
          n.name.toLowerCase().includes(q) ||
          n.id.toLowerCase().includes(q) ||
          (n.file_path?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [nodes, catalogLanguage, nodeSearch]);

  const impactedRows: ImpactedNode[] = useMemo(() => {
    if (!impact) return [];
    const list = impact.impacted_nodes ?? impact.potential_impact_set ?? [];
    const q = resultSearch.trim().toLowerCase();
    return list
      .filter((item) => (tierFilter === 'all' ? true : item.impact_tier === tierFilter))
      .filter((item) => {
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.node_id.toLowerCase().includes(q) ||
          (item.file_path?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => a.hop_distance - b.hop_distance || a.name.localeCompare(b.name));
  }, [impact, tierFilter, resultSearch]);

  const toggleEvidence = (nodeId: string) => {
    setExpandedEvidenceIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  };

  const handleSelectTarget = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    setExpandedEvidenceIds(new Set());
    if (activeProjectId) {
      setSearchParams({ projectId: activeProjectId, nodeId, maxHops: String(maxHops) });
    }
  };

  const handleToggleEdgeKind = (values: string[]) => {
    if (values.length === 0) return;
    setSelectedEdgeKinds(values as EdgeKind[]);
  };

  const selectedNodeMeta = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  return (
    <PageContainer
      title="Change Impact"
      description="Estimate static reverse-dependency ripple effects up to N hops across files, classes, and symbols."
      actions={
        impact && activeProjectId ? (
          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              navigate(
                `/architecture?projectId=${encodeURIComponent(activeProjectId)}&impactNodeId=${encodeURIComponent(
                  impact.target_node.id,
                )}&maxHops=${maxHops}`,
              )
            }
          >
            <Network className="h-3.5 w-3.5" />
            Highlight in Architecture Map
          </Button>
        ) : undefined
      }
    >
      {!activeProjectId ? (
        <EmptyState
          icon={<Flame className="h-6 w-6" />}
          title="No project selected"
          description="Upload or select an analyzed repository to trace downstream static change impact."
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
          description="Change impact analysis requires a completed graph run."
          action={
            <Link to="/projects">
              <Button variant="secondary">Inspect Run Details</Button>
            </Link>
          }
        />
      ) : (
        <>
          <div className="rounded-lg border border-[#F2B45C]/35 bg-[#F2B45C]/10 px-4 py-3 text-xs text-[#F2B45C]">
            <div className="flex flex-wrap items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{impact?.label ?? 'Potential Impact Set'}</span>
            </div>
            <p className="mt-1 text-[#E9EDF5]/90">
              {impact?.disclaimer ??
                'Estimated using static reverse-dependency traversal across AST and structural imports/calls. Dynamic dispatch, reflection, or runtime configuration bindings are not included.'}
            </p>
          </div>

          <FilterBar>
            <Select
              label="Target Node"
              value={selectedNodeId}
              onChange={(e) => handleSelectTarget(e.target.value)}
              disabled={nodesLoading || nodes.length === 0}
              className="min-w-[260px]"
              options={
                nodes.length === 0
                  ? [{ value: '', label: 'No nodes available' }]
                  : filteredCatalog.slice(0, 250).map((n) => ({
                      value: n.id,
                      label: `${n.name} (${n.kind} · ${n.language})`,
                    }))
              }
            />

            <Select
              label="Max Hops"
              value={String(maxHops)}
              onChange={(e) => setMaxHops(Number(e.target.value))}
              options={[1, 2, 3, 4, 5, 6].map((h) => ({
                value: String(h),
                label: h === 1 ? '1 hop (Direct only)' : `${h} hops`,
              }))}
            />

            <FilterGroup
              label="Traversed Edges"
              options={IMPACT_EDGE_OPTIONS}
              selected={selectedEdgeKinds}
              onChange={handleToggleEdgeKind}
            />

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setRefreshTick((t) => t + 1)}
              disabled={!selectedNodeId || impactLoading}
              loading={impactLoading}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Trace Impact
            </Button>
          </FilterBar>

          {nodesError && (
            <ErrorState
              title="Failed to load project nodes"
              message={nodesError.message}
              code={nodesError.code}
            />
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left column: searchable target picker */}
            <Card className="lg:col-span-4">
              <CardHeader>
                <CardTitle>Target Explorer</CardTitle>
                <CardDescription>
                  Select any file, class, or function to trace dependents ({filteredCatalog.length}{' '}
                  shown)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <SearchInput
                  value={nodeSearch}
                  onChange={setNodeSearch}
                  placeholder="Filter candidate nodes..."
                  aria-label="Filter candidate target nodes"
                />

                <div className="flex gap-1.5">
                  {(['all', 'java', 'python'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setCatalogLanguage(lang)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                        catalogLanguage === lang
                          ? 'border-[#528BFF]/60 bg-[#528BFF]/15 text-[#E9EDF5]'
                          : 'border-[#29364B] bg-[#101522] text-[#8793A8] hover:text-[#E9EDF5]'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>

                {nodesLoading ? (
                  <SkeletonTable rows={5} />
                ) : filteredCatalog.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#8793A8]">
                    No nodes match the current filter.
                  </p>
                ) : (
                  <ul className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
                    {filteredCatalog.slice(0, 120).map((node) => {
                      const active = node.id === selectedNodeId;
                      return (
                        <li key={node.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectTarget(node.id)}
                            className={`w-full rounded-md border px-2.5 py-2 text-left transition-colors ${
                              active
                                ? 'border-[#528BFF]/60 bg-[#528BFF]/15 text-[#E9EDF5]'
                                : 'border-[#29364B]/80 bg-[#101522]/70 text-[#E9EDF5] hover:border-[#3A4A63]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-mono text-xs font-medium">
                                {node.name}
                              </span>
                              <Badge
                                variant={
                                  node.language === 'java'
                                    ? 'blue'
                                    : node.language === 'python'
                                      ? 'cyan'
                                      : 'default'
                                }
                                mono
                              >
                                {node.kind}
                              </Badge>
                            </div>
                            {node.file_path && (
                              <p className="mt-0.5 truncate font-mono text-[11px] text-[#8793A8]">
                                {node.file_path}
                              </p>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* Right column: Impact summary + impacted nodes + evidence chain */}
            <div className="space-y-6 lg:col-span-8">
              {impactError && (
                <ErrorState
                  title="Failed to compute change impact"
                  message={impactError.message}
                  code={impactError.code}
                  onRetry={() => setRefreshTick((t) => t + 1)}
                />
              )}

              {impactLoading ? (
                <SkeletonTable rows={6} />
              ) : !impact ? (
                <EmptyState
                  icon={<Flame className="h-6 w-6" />}
                  title="Select a target node"
                  description="Choose a file, class, or function from the Target Explorer to inspect downstream impact."
                />
              ) : (
                <>
                  {/* KPI summary */}
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <Card className="p-4">
                      <p className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
                        Total Impacted
                      </p>
                      <p className="mt-1.5 font-display text-2xl font-semibold text-[#E9EDF5]">
                        {impact.total_impacted_nodes}
                      </p>
                      <p className="mt-1 text-xs text-[#8793A8]">Within {impact.max_hops} hops</p>
                    </Card>

                    <Card className="p-4">
                      <p className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
                        Direct (Hop 1)
                      </p>
                      <p className="mt-1.5 font-display text-2xl font-semibold text-[#54D6D0]">
                        {impact.direct_impact_count}
                      </p>
                      <p className="mt-1 text-xs text-[#8793A8]">Immediate dependents</p>
                    </Card>

                    <Card className="p-4">
                      <p className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
                        Indirect (Hop 2+)
                      </p>
                      <p className="mt-1.5 font-display text-2xl font-semibold text-[#9878FF]">
                        {impact.indirect_impact_count}
                      </p>
                      <p className="mt-1 text-xs text-[#8793A8]">Transitive blast radius</p>
                    </Card>

                    <Card className="p-4">
                      <p className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
                        Target Node
                      </p>
                      <p className="mt-1.5 truncate font-mono text-sm font-semibold text-[#E9EDF5]">
                        {impact.target_node.name}
                      </p>
                      <p className="mt-1 truncate font-mono text-[11px] text-[#8793A8]">
                        {impact.target_node.kind} · {impact.target_node.language}
                        {selectedNodeMeta?.start_line ? ` · L${selectedNodeMeta.start_line}` : ''}
                      </p>
                    </Card>
                  </div>

                  {/* Impacted Nodes Table & Path Evidence */}
                  <Card>
                    <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <CardTitle>Affected Components ({impactedRows.length})</CardTitle>
                        <CardDescription>
                          Reverse-dependency paths rooted at{' '}
                          <span className="font-mono text-[#E9EDF5]">
                            {impact.target_node.name}
                          </span>
                        </CardDescription>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {(['all', 'direct', 'indirect'] as const).map((tier) => (
                          <button
                            key={tier}
                            type="button"
                            onClick={() => setTierFilter(tier)}
                            className={`rounded-md border px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                              tierFilter === tier
                                ? 'border-[#528BFF]/60 bg-[#528BFF]/15 text-[#E9EDF5]'
                                : 'border-[#29364B] bg-[#101522] text-[#8793A8] hover:text-[#E9EDF5]'
                            }`}
                          >
                            {tier}
                          </button>
                        ))}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <SearchInput
                        value={resultSearch}
                        onChange={setResultSearch}
                        placeholder="Search impacted nodes by name or file path..."
                        aria-label="Search impacted nodes"
                      />

                      {impactedRows.length === 0 ? (
                        <EmptyState
                          icon={<Flame className="h-5 w-5" />}
                          title="No downstream dependents found"
                          description="No nodes statically depend on this component along the selected edge kinds within the configured hop limit."
                        />
                      ) : (
                        <TableContainer>
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="px-2.5 py-2.5">Component</TableHead>
                                <TableHead className="px-2 py-2.5">Tier</TableHead>
                                <TableHead className="px-2 py-2.5">Hops</TableHead>
                                <TableHead className="px-2 py-2.5">Lang</TableHead>
                                <TableHead className="px-2.5 py-2.5 text-right">Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {impactedRows.map((row) => {
                                const evidence =
                                  row.shortest_path?.length > 0
                                    ? row.shortest_path
                                    : row.evidence_steps ?? [];
                                const isExpanded = expandedEvidenceIds.has(row.node_id);
                                return (
                                  <TableRow key={row.node_id}>
                                    <TableCell className="px-2.5 py-2.5">
                                      <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          {evidence.length > 0 && (
                                            <button
                                              type="button"
                                              onClick={() => toggleEvidence(row.node_id)}
                                              aria-label={`Toggle path evidence for ${row.name}`}
                                              className="rounded p-0.5 text-[#8793A8] hover:bg-[#29364B]/60 hover:text-[#E9EDF5]"
                                            >
                                              {isExpanded ? (
                                                <ChevronDown className="h-3.5 w-3.5" />
                                              ) : (
                                                <ChevronRight className="h-3.5 w-3.5" />
                                              )}
                                            </button>
                                          )}
                                          <span className="font-mono text-xs font-medium text-[#E9EDF5]">
                                            {row.name}
                                          </span>
                                          <Badge mono>{row.kind}</Badge>
                                        </div>
                                        {row.file_path && (
                                          <p className="break-all font-mono text-[11px] text-[#8793A8]">
                                            {row.file_path}
                                          </p>
                                        )}
                                        {isExpanded && evidence.length > 0 && (
                                          <div className="mt-2 max-w-full space-y-1 rounded-md border border-[#29364B] bg-[#101522] p-2">
                                            <p className="text-[11px] font-medium uppercase tracking-wider text-[#8793A8]">
                                              Dependency Path Evidence
                                            </p>
                                            {evidence.map((step, idx) => (
                                              <div
                                                key={`${step.from}-${step.to}-${idx}`}
                                                className="flex flex-wrap items-center gap-1.5 break-all font-mono text-[11px] text-[#E9EDF5]"
                                              >
                                                <span className="break-all">{step.from}</span>
                                                <ArrowRight className="h-3 w-3 shrink-0 text-[#528BFF]" />
                                                <Badge variant="amber" mono>
                                                  {step.kinds?.join(', ') || step.kind}
                                                </Badge>
                                                <ArrowRight className="h-3 w-3 shrink-0 text-[#528BFF]" />
                                                <span className="break-all">{step.to}</span>
                                                {step.evidence_file && (
                                                  <span className="break-all text-[#8793A8]">
                                                    ({step.evidence_file}
                                                    {step.evidence_line
                                                      ? `:${step.evidence_line}`
                                                      : ''}
                                                    )
                                                  </span>
                                                )}
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </TableCell>
                                    <TableCell className="px-2 py-2.5">
                                      <Badge
                                        variant={row.impact_tier === 'direct' ? 'cyan' : 'violet'}
                                        mono
                                      >
                                        {row.impact_tier}
                                      </Badge>
                                    </TableCell>
                                    <TableCell className="px-2 py-2.5 font-mono text-xs text-[#E9EDF5]">
                                      {row.hop_distance}
                                    </TableCell>
                                    <TableCell className="px-2 py-2.5">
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
                                    <TableCell className="px-2.5 py-2.5 text-right whitespace-nowrap">
                                      <div className="flex justify-end gap-1.5">
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => handleSelectTarget(row.node_id)}
                                        >
                                          Trace
                                        </Button>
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
                </>
              )}
            </div>
          </div>
        </>
      )}
    </PageContainer>
  );
}
