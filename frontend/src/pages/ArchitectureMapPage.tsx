import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Crosshair,
  FolderTree,
  Network,
  Upload,
  Workflow,
  X,
} from 'lucide-react';
import {
  CytoscapeGraphCanvas,
  edgeIdentity,
  type GraphGroupMode,
  type GraphLayoutName,
} from '@/components/graph/CytoscapeGraphCanvas';
import { NodeInspectorPanel } from '@/components/graph/NodeInspectorPanel';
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
  LoadingState,
  SearchInput,
  Select,
} from '@/components/ui';
import { useWorkspace } from '@/context/WorkspaceContext';
import { ApiClientError, analysisApi, graphApi, normalizeApiError } from '@/services/apiClient';
import type {
  EdgeKind,
  GraphEdge,
  GraphQueryResponse,
  ImpactResponse,
  MetricsResponse,
  NodeDetailResponse,
  NodeKind,
} from '@/types/api';
import { buildVisualArchitectureGraph, extractRelatedSymbols } from '@/utils/architectureGraph';

const NODE_KIND_OPTIONS: { value: NodeKind; label: string }[] = [
  { value: 'file', label: 'file' },
  { value: 'class', label: 'class' },
  { value: 'interface', label: 'interface' },
  { value: 'function', label: 'function' },
  { value: 'method', label: 'method' },
  { value: 'module', label: 'module' },
  { value: 'package', label: 'package' },
];

const EDGE_KIND_OPTIONS: { value: EdgeKind; label: string }[] = [
  { value: 'depends_on', label: 'depends_on' },
  { value: 'imports', label: 'imports' },
  { value: 'inherits', label: 'inherits' },
  { value: 'implements', label: 'implements' },
  { value: 'calls', label: 'calls' },
  { value: 'contains', label: 'contains' },
];

export function ArchitectureMapPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    projects,
    activeProjectId,
    activeProject,
    loadingActiveProject,
    activeRunId,
    selectProject,
  } = useWorkspace();

  // Sync optional ?projectId query param into shared workspace context
  const paramProjectId = searchParams.get('projectId');
  const paramNodeId = searchParams.get('nodeId');
  const paramImpactNodeId = searchParams.get('impactNodeId');
  const paramMaxHops = searchParams.get('maxHops');
  const paramFocusCycles = searchParams.get('focusCycles') === '1';

  const prevParamProjectIdRef = useRef<string | null>(paramProjectId);
  const prevActiveProjectIdRef = useRef<string | null>(activeProjectId);
  const didInitUrlSyncRef = useRef(false);

  const isActiveProjectLoaded = Boolean(
    activeProjectId && activeProject && activeProject.project_id === activeProjectId,
  );
  const isProjectCompleted = isActiveProjectLoaded && activeProject?.status === 'COMPLETED';
  const activeProjectSummary = useMemo(
    () => projects.find((p) => p.project_id === activeProjectId) ?? null,
    [projects, activeProjectId],
  );

  // Filter & layout controls
  const [language, setLanguage] = useState<'all' | 'java' | 'python'>('all');
  const [granularity, setGranularity] = useState<'file' | 'symbol' | 'all'>('file');
  const [selectedNodeKinds, setSelectedNodeKinds] = useState<string[]>([]);
  const [selectedEdgeKinds, setSelectedEdgeKinds] = useState<string[]>(['depends_on', 'imports']);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [depth, setDepth] = useState<number>(1);
  const [layoutName, setLayoutName] = useState<GraphLayoutName>('clustered');
  const [groupMode, setGroupMode] = useState<GraphGroupMode>('auto');
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<string>>(() => new Set());
  const [highlightCycles, setHighlightCycles] = useState<boolean>(true);
  const [limit, setLimit] = useState<number>(300);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  // Graph + metrics + inspector state
  const [scopedProjectId, setScopedProjectId] = useState<string | null>(activeProjectId);
  const [graphData, setGraphData] = useState<GraphQueryResponse | null>(null);
  const [loadingGraph, setLoadingGraph] = useState(false);
  const [graphError, setGraphError] = useState<ApiClientError | null>(null);
  const [metricsData, setMetricsData] = useState<MetricsResponse | null>(null);

  const initialMatchesUrlTarget = !paramProjectId || paramProjectId === activeProjectId;
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    initialMatchesUrlTarget ? paramNodeId : null,
  );
  const [selectedEdge, setSelectedEdge] = useState<GraphEdge | null>(null);
  const [nodeDetail, setNodeDetail] = useState<NodeDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<ApiClientError | null>(null);

  const [impactOverlay, setImpactOverlay] = useState<ImpactResponse | null>(null);
  const [impactError, setImpactError] = useState<ApiClientError | null>(null);

  // Synchronously clear project-scoped inspector/focus/graph/collapse state when activeProjectId changes
  if (scopedProjectId !== activeProjectId) {
    const isInitialProjectHydration = scopedProjectId === null;
    const matchesUrlTarget = Boolean(
      activeProjectId &&
        paramNodeId &&
        (paramProjectId === activeProjectId || (isInitialProjectHydration && !paramProjectId)),
    );
    setScopedProjectId(activeProjectId);
    setSelectedNodeId(matchesUrlTarget ? paramNodeId : null);
    setSelectedEdge(null);
    setNodeDetail(null);
    setLoadingDetail(false);
    setDetailError(null);
    setFocusNodeId(null);
    setImpactOverlay(null);
    setImpactError(null);
    setGraphData(null);
    setGraphError(null);
    setMetricsData(null);
    setCollapsedGroupIds(new Set());
    if (matchesUrlTarget && paramNodeId?.includes('::')) {
      setGranularity('all');
    }
  }

  // Reconcile URL ?projectId navigation vs manual workspace project switches
  useEffect(() => {
    const paramChanged = prevParamProjectIdRef.current !== paramProjectId;
    const prevProject = prevActiveProjectIdRef.current;
    const projectChanged = prevProject !== activeProjectId;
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
      prevProject !== null &&
      (searchParams.has('projectId') ||
        searchParams.has('nodeId') ||
        searchParams.has('impactNodeId') ||
        searchParams.has('maxHops') ||
        searchParams.has('focusCycles')) &&
      (!paramProjectId || paramProjectId !== activeProjectId)
    ) {
      const next = new URLSearchParams(searchParams);
      next.delete('projectId');
      next.delete('nodeId');
      next.delete('impactNodeId');
      next.delete('maxHops');
      next.delete('focusCycles');
      setSearchParams(next, { replace: true });
      return;
    }

    if (paramNodeId && (!paramProjectId || paramProjectId === activeProjectId)) {
      setSelectedNodeId(paramNodeId);
      if (paramNodeId.includes('::')) {
        setGranularity('all');
      }
    }
  }, [paramProjectId, paramNodeId, activeProjectId, selectProject, searchParams, setSearchParams]);

  useEffect(() => {
    if (paramFocusCycles) {
      setHighlightCycles(true);
      setGranularity('file');
    }
  }, [paramFocusCycles]);

  // Fetch graph whenever active project, run, or filters change
  useEffect(() => {
    if (!activeProjectId || !isProjectCompleted) {
      setGraphData(null);
      setGraphError(null);
      return;
    }

    const controller = new AbortController();
    setLoadingGraph(true);
    setGraphError(null);

    graphApi
      .getGraph(
        activeProjectId,
        {
          runId: activeRunId ?? undefined,
          language,
          granularity,
          nodeKind: selectedNodeKinds.length > 0 ? (selectedNodeKinds as NodeKind[]) : undefined,
          edgeKind: selectedEdgeKinds.length > 0 ? (selectedEdgeKinds as EdgeKind[]) : undefined,
          search: searchQuery.trim() || undefined,
          focusNodeId: focusNodeId ?? undefined,
          depth: focusNodeId ? depth : undefined,
          limit,
          offset: 0,
        },
        controller.signal,
      )
      .then((res) => {
        if (!controller.signal.aborted) {
          setGraphData(res);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setGraphError(normalizeApiError(err));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingGraph(false);
        }
      });

    return () => controller.abort();
  }, [
    activeProjectId,
    isProjectCompleted,
    activeRunId,
    language,
    granularity,
    selectedNodeKinds,
    selectedEdgeKinds,
    searchQuery,
    focusNodeId,
    depth,
    limit,
    refreshTick,
  ]);

  // Fetch cycle & node coupling metrics for active project/run
  useEffect(() => {
    if (!activeProjectId || !isProjectCompleted) {
      setMetricsData(null);
      return;
    }
    const controller = new AbortController();
    analysisApi
      .getMetrics(
        activeProjectId,
        { runId: activeRunId ?? undefined, edgeKind: 'depends_on', limit: 500 },
        controller.signal,
      )
      .then((res) => {
        if (!controller.signal.aborted) setMetricsData(res);
      })
      .catch(() => {
        if (!controller.signal.aborted) setMetricsData(null);
      });
    return () => controller.abort();
  }, [activeProjectId, isProjectCompleted, activeRunId]);

  // Fetch impact overlay if navigated from Change Impact page (?impactNodeId=...)
  useEffect(() => {
    if (!activeProjectId || !isProjectCompleted || !paramImpactNodeId) {
      setImpactOverlay(null);
      setImpactError(null);
      return;
    }
    const controller = new AbortController();
    setImpactError(null);
    const hops = paramMaxHops ? Number(paramMaxHops) : 3;
    analysisApi
      .getImpact(
        activeProjectId,
        {
          nodeId: paramImpactNodeId,
          runId: activeRunId ?? undefined,
          maxHops: Number.isFinite(hops) ? hops : 3,
          edgeKinds: ['depends_on'],
        },
        controller.signal,
      )
      .then((res) => {
        if (!controller.signal.aborted) {
          setImpactOverlay(res);
          setSelectedNodeId(paramImpactNodeId);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setImpactOverlay(null);
          setImpactError(normalizeApiError(err));
        }
      });
    return () => controller.abort();
  }, [activeProjectId, isProjectCompleted, activeRunId, paramImpactNodeId, paramMaxHops, refreshTick]);

  // Fetch selected node details for inspector
  useEffect(() => {
    if (!activeProjectId || !selectedNodeId || !isProjectCompleted) {
      setNodeDetail(null);
      setLoadingDetail(false);
      setDetailError(null);
      return;
    }
    const controller = new AbortController();
    setLoadingDetail(true);
    setDetailError(null);

    graphApi
      .getNodeDetails(activeProjectId, selectedNodeId, activeRunId ?? undefined, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setNodeDetail(res);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setDetailError(normalizeApiError(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false);
      });

    return () => controller.abort();
  }, [activeProjectId, isProjectCompleted, activeRunId, selectedNodeId]);

  const impactedHopsById = useMemo(() => {
    const map = new Map<string, number>();
    if (!impactOverlay) return map;
    for (const item of impactOverlay.impacted_nodes) {
      map.set(item.node_id, item.hop_distance);
    }
    return map;
  }, [impactOverlay]);

  const selectedMetric = useMemo(() => {
    if (!selectedNodeId || !metricsData) return null;
    return metricsData.node_metrics.find((m) => m.node_id === selectedNodeId) ?? null;
  }, [metricsData, selectedNodeId]);

  const visualPreview = useMemo(() => {
    if (!graphData) return null;
    return buildVisualArchitectureGraph(
      graphData.nodes,
      graphData.edges,
      metricsData?.node_metrics ?? [],
      metricsData?.cycles ?? [],
      groupMode,
      collapsedGroupIds,
      layoutName,
    );
  }, [graphData, metricsData, groupMode, collapsedGroupIds, layoutName]);

  const relatedSymbols = useMemo(() => {
    if (!nodeDetail) return null;
    return extractRelatedSymbols(
      nodeDetail.node,
      graphData?.nodes ?? [],
      [
        ...(graphData?.edges ?? []),
        ...nodeDetail.incoming_edges,
        ...nodeDetail.outgoing_edges,
      ],
    );
  }, [nodeDetail, graphData]);

  const handleToggleGroupCollapse = useCallback((groupId: string) => {
    setCollapsedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  }, []);

  const handleCollapseAllGroups = () => {
    if (!visualPreview) return;
    setCollapsedGroupIds(new Set(visualPreview.collapsibleGroupIds));
  };

  const handleExpandAllGroups = () => {
    setCollapsedGroupIds(new Set());
  };

  const handleSelectNode = useCallback((nodeId: string) => {
    setSelectedEdge(null);
    setSelectedNodeId(nodeId);
  }, []);

  const handleSelectEdge = useCallback((edge: GraphEdge) => {
    setSelectedNodeId(null);
    setNodeDetail(null);
    setSelectedEdge(edge);
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedNodeId(null);
    setNodeDetail(null);
    setSelectedEdge(null);
  }, []);

  const clearImpactOverlay = () => {
    setImpactOverlay(null);
    const next = new URLSearchParams(searchParams);
    next.delete('impactNodeId');
    next.delete('maxHops');
    setSearchParams(next);
  };

  if (!activeProjectId || (!activeProject && !loadingActiveProject)) {
    return (
      <PageContainer
        title="Architecture Map"
        description="Interactive cross-language Cytoscape.js visualization of repository structure and dependencies."
      >
        <EmptyState
          icon={<Network className="h-5 w-5 text-[#528BFF]" />}
          title="No active repository selected"
          description="Upload a Java, Python, or mixed-language repository archive on the Projects page to visualize its architecture graph."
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
      title="Architecture Map"
      description="Inspect package clusters, hierarchical dependencies, classes, methods, and dependency cycles."
      badge={
        <Badge variant="cyan" mono>
          {isActiveProjectLoaded
            ? activeProject!.name
            : (activeProjectSummary?.name ?? activeProjectId)}
        </Badge>
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/data-flow">
            <Button size="sm" variant="outline" leftIcon={<Workflow className="h-3.5 w-3.5 text-[#54D6D0]" />}>
              Open Data Flow Diagram
            </Button>
          </Link>
          <Button
            size="sm"
            variant={highlightCycles ? 'secondary' : 'outline'}
            onClick={() => setHighlightCycles((prev) => !prev)}
            className={highlightCycles ? 'border-[#F2B45C]/60 text-[#F2B45C]' : undefined}
          >
            {highlightCycles ? 'Cycles Highlighted' : 'Highlight Cycles'}
          </Button>
          {impactOverlay && (
            <Button
              size="sm"
              variant="outline"
              leftIcon={<X className="h-3.5 w-3.5" />}
              onClick={clearImpactOverlay}
            >
              Clear Impact Overlay ({impactOverlay.total_impacted_nodes})
            </Button>
          )}
        </div>
      }
    >
      {/* Primary filter bar */}
      <FilterBar className="justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search node or file..."
            className="w-56"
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
            aria-label="Granularity"
            value={granularity}
            onChange={(e) => {
              setGranularity(e.target.value as 'file' | 'symbol' | 'all');
              setCollapsedGroupIds(new Set());
            }}
            options={[
              { value: 'file', label: 'Granularity: File' },
              { value: 'symbol', label: 'Granularity: Symbol' },
              { value: 'all', label: 'Granularity: All' },
            ]}
          />
          <Select
            aria-label="Graph layout"
            value={layoutName}
            onChange={(e) => setLayoutName(e.target.value as GraphLayoutName)}
            options={[
              { value: 'clustered', label: 'Layout: Clustered (Packages)' },
              { value: 'hierarchy', label: 'Layout: Hierarchical DAG' },
              { value: 'layered', label: 'Layout: Layered Architecture' },
              { value: 'cose', label: 'Layout: Force (COSE)' },
              { value: 'circle', label: 'Layout: Circle' },
            ]}
          />
          <Select
            aria-label="Grouping mode"
            value={groupMode}
            onChange={(e) => {
              setGroupMode(e.target.value as GraphGroupMode);
              setCollapsedGroupIds(new Set());
            }}
            options={[
              { value: 'auto', label: 'Grouping: Auto' },
              { value: 'package', label: 'Grouping: Packages' },
              { value: 'folder', label: 'Grouping: Folders' },
              { value: 'file', label: 'Grouping: File & Class' },
              { value: 'none', label: 'Grouping: Flat' },
            ]}
          />
        </div>

        {focusNodeId && (
          <div className="flex items-center gap-2 rounded-md border border-[#528BFF]/40 bg-[#528BFF]/10 px-2.5 py-1 text-xs">
            <Crosshair className="h-3.5 w-3.5 text-[#528BFF]" />
            <span className="font-mono text-[#E9EDF5] max-w-[14rem] truncate">{focusNodeId}</span>
            <Select
              aria-label="Neighborhood depth"
              value={String(depth)}
              onChange={(e) => setDepth(Number(e.target.value))}
              options={[
                { value: '0', label: 'Depth 0' },
                { value: '1', label: 'Depth 1' },
                { value: '2', label: 'Depth 2' },
                { value: '3', label: 'Depth 3' },
              ]}
              className="h-7 text-xs"
            />
            <button
              type="button"
              aria-label="Clear focus node"
              onClick={() => setFocusNodeId(null)}
              className="rounded p-0.5 text-[#8793A8] hover:text-[#E9EDF5]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </FilterBar>

      {/* Secondary kind filters & Cluster Expand/Collapse controls */}
      <div className="flex flex-col gap-2.5 rounded-lg border border-[#29364B] bg-[#192235] px-4 py-3">
        <FilterGroup
          label="Edges"
          options={EDGE_KIND_OPTIONS}
          selected={selectedEdgeKinds}
          onChange={setSelectedEdgeKinds}
        />
        <FilterGroup
          label="Nodes"
          options={NODE_KIND_OPTIONS}
          selected={selectedNodeKinds}
          onChange={setSelectedNodeKinds}
        />

        {visualPreview && visualPreview.clusterSummaries.length > 0 && groupMode !== 'none' && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#29364B]/70 pt-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8793A8]">
              <FolderTree className="h-3.5 w-3.5 text-[#528BFF]" />
              Groups ({visualPreview.clusterSummaries.length})
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleExpandAllGroups}
              disabled={collapsedGroupIds.size === 0}
              className="h-6 px-2 text-[11px]"
            >
              Expand All
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleCollapseAllGroups}
              disabled={visualPreview.collapsibleGroupIds.length === 0}
              className="h-6 px-2 text-[11px]"
            >
              Collapse All
            </Button>
            <div className="flex flex-wrap items-center gap-1.5">
              {visualPreview.clusterSummaries.slice(0, 12).map((cluster) => (
                <button
                  key={cluster.id}
                  type="button"
                  onClick={() => handleToggleGroupCollapse(cluster.id)}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                    cluster.collapsed
                      ? 'border-[#528BFF]/60 bg-[#528BFF]/15 text-[#E9EDF5]'
                      : 'border-[#29364B] bg-[#101522] text-[#8793A8] hover:border-[#528BFF]/40 hover:text-[#E9EDF5]'
                  }`}
                >
                  {cluster.collapsed ? (
                    <ChevronRight className="h-3 w-3 text-[#528BFF]" />
                  ) : (
                    <ChevronDown className="h-3 w-3 text-[#54D6D0]" />
                  )}
                  <span className="max-w-[160px] truncate">{cluster.label}</span>
                  <span className="text-[10px] opacity-75">({cluster.childCount})</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {graphData?.truncated && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#F2B45C]/40 bg-[#F2B45C]/10 px-4 py-2.5 text-xs text-[#F2B45C]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Showing {graphData.nodes.length} of {graphData.total_matching_nodes} matching nodes
              to keep rendering responsive.
            </span>
          </div>
          {limit < 1500 && (
            <Button size="sm" variant="outline" onClick={() => setLimit(1500)}>
              Load up to 1,500 nodes
            </Button>
          )}
        </div>
      )}

      {graphError && (
        <ErrorState
          title="Failed to load architecture graph"
          code={graphError.code}
          message={graphError.message}
          onRetry={() => setRefreshTick((t) => t + 1)}
        />
      )}

      {impactError && !graphError && (
        <ErrorState
          title="Failed to compute change-impact overlay"
          code={impactError.code}
          message={impactError.message}
          onRetry={() => setRefreshTick((t) => t + 1)}
        />
      )}

      {/* Graph Canvas + Node Inspector */}
      <div className="grid gap-4 lg:grid-cols-[1fr_23rem] items-start">
        <div className="space-y-4">
          {loadingGraph || !isActiveProjectLoaded ? (
            <LoadingState label="Rendering architecture graph..." className="h-[600px]" />
          ) : !graphData || graphData.nodes.length === 0 ? (
            <EmptyState
              icon={<Network className="h-5 w-5 text-[#8793A8]" />}
              title="No matching graph entities"
              description="Adjust your language, granularity, node kind, or search filters to display nodes."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setLanguage('all');
                    setGranularity('file');
                    setSelectedNodeKinds([]);
                    setSelectedEdgeKinds(['depends_on', 'imports']);
                    setSearchQuery('');
                    setFocusNodeId(null);
                    setGroupMode('auto');
                    setCollapsedGroupIds(new Set());
                  }}
                >
                  Reset Filters
                </Button>
              }
            />
          ) : (
            <CytoscapeGraphCanvas
              nodes={graphData.nodes}
              edges={graphData.edges}
              metrics={metricsData?.node_metrics ?? []}
              selectedNodeId={selectedNodeId}
              selectedEdgeKey={selectedEdge ? edgeIdentity(selectedEdge) : null}
              highlightCycles={highlightCycles}
              cycles={metricsData?.cycles ?? []}
              impactedHopsById={impactedHopsById}
              impactTargetId={impactOverlay?.target_node.id ?? null}
              layoutName={layoutName}
              groupMode={groupMode}
              collapsedGroupIds={collapsedGroupIds}
              onToggleGroupCollapse={handleToggleGroupCollapse}
              onSelectNode={handleSelectNode}
              onSelectEdge={handleSelectEdge}
              onClearSelection={handleClearSelection}
            />
          )}

          {/* Detected cycles strip for quick focus */}
          {metricsData && metricsData.cycles.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">
                  Detected Cycles ({metricsData.cycles.length})
                </CardTitle>
                <CardDescription>
                  Click any cycle member to inspect and highlight incoming/outgoing relationships
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {metricsData.cycles.map((c) => (
                  <div
                    key={c.scc_id}
                    className="flex flex-wrap items-center gap-1.5 rounded-md border border-[#F2B45C]/35 bg-[#101522] px-2.5 py-1.5 text-xs"
                  >
                    <Badge variant="amber" mono>
                      {c.scc_id}
                    </Badge>
                    {c.members.map((member) => (
                      <button
                        key={member}
                        type="button"
                        onClick={() => {
                          setGranularity('file');
                          setCollapsedGroupIds(new Set());
                          handleSelectNode(member);
                        }}
                        className="font-mono text-[11px] text-[#E9EDF5] hover:text-[#528BFF] hover:underline"
                      >
                        {member}
                      </button>
                    ))}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <NodeInspectorPanel
          nodeDetail={nodeDetail}
          nodeMetric={selectedMetric}
          relatedSymbols={relatedSymbols}
          selectedEdge={selectedEdge}
          loading={loadingDetail}
          error={detailError}
          onSelectNode={handleSelectNode}
          onFocusNeighborhood={(nodeId) => {
            setFocusNodeId(nodeId);
            setSelectedNodeId(nodeId);
          }}
          onTraceImpact={(nodeId) => {
            navigate(
              `/impact?projectId=${encodeURIComponent(activeProjectId)}&nodeId=${encodeURIComponent(nodeId)}`,
            );
          }}
          onClose={handleClearSelection}
        />
      </div>
    </PageContainer>
  );
}
