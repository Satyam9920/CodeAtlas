import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Download,
  GitFork,
  Layers,
  Network,
  Upload,
  Workflow,
} from 'lucide-react';
import { DfdCanvas } from '@/components/dfd/DfdCanvas';
import { DfdInspectorPanel } from '@/components/dfd/DfdInspectorPanel';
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
  LoadingState,
  SearchInput,
  Select,
} from '@/components/ui';
import { useWorkspace } from '@/context/WorkspaceContext';
import {
  buildSystemDfd,
  LEVEL1_PROCESS_LIST,
  type DfdLevel,
} from '@/data/codeatlasDfdModel';
import { ApiClientError, analysisApi, normalizeApiError } from '@/services/apiClient';
import type { JsonReportResponse } from '@/types/api';
import {
  buildRepositoryDfd,
  listRepositoryLevel1Components,
} from '@/utils/repositoryDfdBuilder';

type DfdScopeMode = 'system' | 'repository';

export function DataFlowDiagramPage() {
  const {
    activeProjectId,
    activeProject,
    activeRunId,
    loadingActiveProject,
  } = useWorkspace();

  const isActiveProjectLoaded = Boolean(
    activeProjectId && activeProject && activeProject.project_id === activeProjectId,
  );
  const isProjectCompleted = isActiveProjectLoaded && activeProject?.status === 'COMPLETED';

  const [scopeMode, setScopeMode] = useState<DfdScopeMode>('system');
  const [level, setLevel] = useState<DfdLevel>(1);
  const [level2SystemProcessId, setLevel2SystemProcessId] = useState<string>('P2');
  const [level2RepoComponentId, setLevel2RepoComponentId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<string>>(() => new Set());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedFlowId, setSelectedFlowId] = useState<string | null>(null);

  // Real repository report payload used for Analyzed Repository DFD mode
  const [scopedProjectId, setScopedProjectId] = useState<string | null>(activeProjectId);
  const [reportData, setReportData] = useState<JsonReportResponse | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState<ApiClientError | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  if (scopedProjectId !== activeProjectId) {
    setScopedProjectId(activeProjectId);
    setReportData(null);
    setReportError(null);
    setLevel2RepoComponentId(null);
    setSelectedNodeId(null);
    setSelectedFlowId(null);
    setCollapsedGroupIds(new Set());
  }

  useEffect(() => {
    if (scopeMode !== 'repository' || !activeProjectId || !isProjectCompleted) {
      return;
    }
    const controller = new AbortController();
    setLoadingReport(true);
    setReportError(null);

    analysisApi
      .getJsonReport(activeProjectId, activeRunId ?? undefined, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setReportData(res);
          const comps = listRepositoryLevel1Components(res);
          setLevel2RepoComponentId((prev) =>
            prev && comps.some((c) => c.id === prev) ? prev : (comps[0]?.id ?? null),
          );
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setReportError(normalizeApiError(err));
          setReportData(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingReport(false);
        }
      });

    return () => controller.abort();
  }, [scopeMode, activeProjectId, isProjectCompleted, activeRunId, reloadTick]);

  const repoComponents = useMemo(
    () => listRepositoryLevel1Components(reportData),
    [reportData],
  );

  const diagram = useMemo(() => {
    if (scopeMode === 'repository' && reportData) {
      return buildRepositoryDfd(reportData, level, level2RepoComponentId);
    }
    return buildSystemDfd(level, level2SystemProcessId, isProjectCompleted ? activeProject : null);
  }, [
    scopeMode,
    reportData,
    level,
    level2RepoComponentId,
    level2SystemProcessId,
    isProjectCompleted,
    activeProject,
  ]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? diagram.nodes.find((n) => n.id === selectedNodeId) ?? null : null),
    [diagram.nodes, selectedNodeId],
  );

  const selectedFlow = useMemo(
    () => (selectedFlowId ? diagram.flows.find((f) => f.id === selectedFlowId) ?? null : null),
    [diagram.flows, selectedFlowId],
  );

  const confidenceCounts = useMemo(() => {
    const counts = { confirmed: 0, inferred: 0, unresolved: 0 };
    for (const f of diagram.flows) {
      counts[f.confidence] += 1;
    }
    return counts;
  }, [diagram.flows]);

  const handleSelectLevel = (nextLevel: DfdLevel) => {
    setLevel(nextLevel);
    setSelectedNodeId(null);
    setSelectedFlowId(null);
    setCollapsedGroupIds(new Set());
  };

  const handleDrillDownProcess = useCallback(
    (targetId: string) => {
      if (scopeMode === 'repository') {
        setLevel2RepoComponentId(targetId);
      } else {
        setLevel2SystemProcessId(targetId);
      }
      setLevel(2);
      setSelectedNodeId(null);
      setSelectedFlowId(null);
      setCollapsedGroupIds(new Set());
    },
    [scopeMode],
  );

  const handleToggleGroup = (groupId: string) => {
    setCollapsedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handleExportDfdJson = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      mode: scopeMode,
      project_id: activeProjectId ?? null,
      project_name: activeProject?.name ?? null,
      diagram,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codeatlas-dfd-${scopeMode}-L${diagram.level}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const showRepoEmptyState =
    scopeMode === 'repository' && (!activeProjectId || (!activeProject && !loadingActiveProject));

  return (
    <PageContainer
      title="Data Flow Diagram"
      description="Inspect information movement, processing tiers, SQLite data stores, and static repository data flows across DFD Levels 0, 1, and 2."
      badge={
        <Badge variant="cyan" mono>
          {scopeMode === 'system'
            ? `SYSTEM DFD · L${level}`
            : `REPO DFD · ${activeProject?.name ?? 'NO PROJECT'}`}
        </Badge>
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/architecture">
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Network className="h-3.5 w-3.5 text-[#528BFF]" />}
            >
              Open Architecture Map
            </Button>
          </Link>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<Download className="h-3.5 w-3.5 text-[#54D6D0]" />}
            onClick={handleExportDfdJson}
            disabled={showRepoEmptyState || diagram.nodes.length === 0}
          >
            Export DFD JSON
          </Button>
        </div>
      }
    >
      {/* Controls & Level Navigation */}
      <FilterBar className="justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {/* Perspective Switch */}
          <div className="inline-flex rounded-md border border-[#29364B] bg-[#101522] p-0.5">
            <button
              type="button"
              onClick={() => {
                setScopeMode('system');
                setSelectedNodeId(null);
                setSelectedFlowId(null);
                setCollapsedGroupIds(new Set());
              }}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                scopeMode === 'system'
                  ? 'bg-[#528BFF]/20 text-[#E9EDF5]'
                  : 'text-[#8793A8] hover:text-[#E9EDF5]'
              }`}
            >
              CodeAtlas System Pipeline
            </button>
            <button
              type="button"
              onClick={() => {
                setScopeMode('repository');
                setSelectedNodeId(null);
                setSelectedFlowId(null);
                setCollapsedGroupIds(new Set());
              }}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                scopeMode === 'repository'
                  ? 'bg-[#9878FF]/20 text-[#E9EDF5]'
                  : 'text-[#8793A8] hover:text-[#E9EDF5]'
              }`}
            >
              Analyzed Repository Flows
            </button>
          </div>

          {/* DFD Level 0 / 1 / 2 Selector */}
          <div
            role="group"
            aria-label="DFD Level Navigation"
            className="inline-flex rounded-md border border-[#29364B] bg-[#101522] p-0.5"
          >
            {([0, 1, 2] as DfdLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => handleSelectLevel(lvl)}
                className={`rounded px-2.5 py-1 font-mono text-xs transition-colors ${
                  level === lvl
                    ? 'bg-[#54D6D0]/20 text-[#54D6D0]'
                    : 'text-[#8793A8] hover:text-[#E9EDF5]'
                }`}
              >
                Level {lvl}
              </button>
            ))}
          </div>

          {/* Level 2 Drill-down process selector */}
          {level === 2 && scopeMode === 'system' && (
            <Select
              aria-label="Level 2 Process"
              value={level2SystemProcessId}
              onChange={(e) => {
                setLevel2SystemProcessId(e.target.value);
                setSelectedNodeId(null);
                setSelectedFlowId(null);
              }}
              options={LEVEL1_PROCESS_LIST.map((p) => ({
                value: p.id,
                label: `P${p.code} · ${p.name}`,
              }))}
            />
          )}

          {level === 2 && scopeMode === 'repository' && repoComponents.length > 0 && (
            <Select
              aria-label="Level 2 Repository Component"
              value={level2RepoComponentId ?? repoComponents[0].id}
              onChange={(e) => {
                setLevel2RepoComponentId(e.target.value);
                setSelectedNodeId(null);
                setSelectedFlowId(null);
              }}
              options={repoComponents.map((c) => ({
                value: c.id,
                label: `${c.code} · ${c.name}`,
              }))}
            />
          )}

          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search process, store, flow..."
            className="w-60"
          />
        </div>

        {level === 2 && (
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<Layers className="h-3.5 w-3.5 text-[#9878FF]" />}
            onClick={() => handleSelectLevel(1)}
          >
            Back to Level 1
          </Button>
        )}
      </FilterBar>

      {/* Subheader: Title, Confidence breakdown, and Group Expand/Collapse */}
      <div className="flex flex-col gap-2.5 rounded-lg border border-[#29364B] bg-[#192235] px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-[#E9EDF5]">{diagram.title}</p>
            <p className="text-xs text-[#8793A8]">{diagram.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="cyan" mono>
              CONFIRMED: {confidenceCounts.confirmed}
            </Badge>
            <Badge variant="violet" mono>
              INFERRED: {confidenceCounts.inferred}
            </Badge>
            <Badge variant="amber" mono>
              UNRESOLVED: {confidenceCounts.unresolved}
            </Badge>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded border border-[#29364B] bg-[#101522] px-3 py-2 text-xs text-[#8793A8]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F2B45C]" />
          <span>{diagram.caveat}</span>
        </div>

        {diagram.groups.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#29364B]/70 pt-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8793A8]">
              DFD Groups
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setCollapsedGroupIds(new Set())}
              disabled={collapsedGroupIds.size === 0}
              className="h-6 px-2 text-[11px]"
            >
              Expand All
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setCollapsedGroupIds(new Set(diagram.groups.map((g) => g.id)))}
              className="h-6 px-2 text-[11px]"
            >
              Collapse All
            </Button>
            {diagram.groups.map((grp) => {
              const collapsed = collapsedGroupIds.has(grp.id);
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => handleToggleGroup(grp.id)}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                    collapsed
                      ? 'border-[#528BFF]/60 bg-[#528BFF]/15 text-[#E9EDF5]'
                      : 'border-[#29364B] bg-[#101522] text-[#8793A8] hover:border-[#528BFF]/40 hover:text-[#E9EDF5]'
                  }`}
                >
                  {collapsed ? (
                    <ChevronRight className="h-3 w-3 text-[#528BFF]" />
                  ) : (
                    <ChevronDown className="h-3 w-3 text-[#54D6D0]" />
                  )}
                  <span>{grp.label}</span>
                  <span className="text-[10px] opacity-75">({grp.nodeIds.length})</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Content */}
      {showRepoEmptyState ? (
        <EmptyState
          icon={<Workflow className="h-5 w-5 text-[#9878FF]" />}
          title="No analyzed repository selected for Repository DFD"
          description="Select or upload a repository on Projects to infer static repository data flows, or switch back to CodeAtlas System Pipeline to inspect the platform DFD."
          action={
            <div className="flex flex-wrap gap-2">
              <Link to="/projects">
                <Button variant="primary" leftIcon={<Upload className="h-4 w-4" />}>
                  Go to Projects
                </Button>
              </Link>
              <Button variant="outline" onClick={() => setScopeMode('system')}>
                View System DFD
              </Button>
            </div>
          }
        />
      ) : scopeMode === 'repository' && loadingReport ? (
        <LoadingState label="Deriving static data flows from analyzed repository..." className="h-[520px]" />
      ) : scopeMode === 'repository' && reportError ? (
        <ErrorState
          title="Unable to load repository report for DFD"
          code={reportError.code}
          message={reportError.message}
          onRetry={() => setReloadTick((t) => t + 1)}
        />
      ) : diagram.nodes.length === 0 ? (
        <EmptyState
          icon={<Workflow className="h-5 w-5 text-[#8793A8]" />}
          title="No DFD elements available"
          description="This repository contains no parsed components or resolved static flows at this level."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_23rem] items-start">
          <div className="space-y-4">
            <DfdCanvas
              diagram={diagram}
              selectedNodeId={selectedNodeId}
              selectedFlowId={selectedFlowId}
              searchQuery={searchQuery}
              collapsedGroupIds={collapsedGroupIds}
              onSelectNode={(id) => {
                setSelectedFlowId(null);
                setSelectedNodeId(id);
              }}
              onSelectFlow={(id) => {
                setSelectedNodeId(null);
                setSelectedFlowId(id);
              }}
              onClearSelection={() => {
                setSelectedNodeId(null);
                setSelectedFlowId(null);
              }}
              onDrillDownProcess={handleDrillDownProcess}
              onToggleGroupCollapse={handleToggleGroup}
            />

            {/* Quick Process & Data Store Index */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">
                  Elements Directory ({diagram.nodes.length})
                </CardTitle>
                <CardDescription>
                  Click any symbol to inspect its input/output flows, or drill down into Level 2 processes.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {diagram.nodes.map((node) => (
                  <div
                    key={node.id}
                    className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs transition-colors ${
                      selectedNodeId === node.id
                        ? 'border-[#528BFF] bg-[#528BFF]/15'
                        : 'border-[#29364B] bg-[#101522]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFlowId(null);
                        setSelectedNodeId(node.id);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="font-mono text-[10px] text-[#54D6D0]">
                        {node.kind === 'process' ? `P${node.code}` : node.code} · {node.kind.replace('_', ' ')}
                      </span>
                      <p className="truncate font-medium text-[#E9EDF5]">{node.label}</p>
                    </button>
                    {node.drilldownLevel2Id && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Drill down ${node.label}`}
                        onClick={() => handleDrillDownProcess(node.drilldownLevel2Id!)}
                        className="h-7 shrink-0 px-2 text-[11px] text-[#9878FF]"
                      >
                        <GitFork className="h-3 w-3 mr-1" />
                        L2
                      </Button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <DfdInspectorPanel
            diagram={diagram}
            selectedNode={selectedNode}
            selectedFlow={selectedFlow}
            onSelectNode={(id) => {
              setSelectedFlowId(null);
              setSelectedNodeId(id);
            }}
            onSelectFlow={(id) => {
              setSelectedNodeId(null);
              setSelectedFlowId(id);
            }}
            onDrillDownProcess={handleDrillDownProcess}
            onClose={() => {
              setSelectedNodeId(null);
              setSelectedFlowId(null);
            }}
          />
        </div>
      )}
    </PageContainer>
  );
}
