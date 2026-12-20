import { analysisApi, graphApi } from '../services/apiClient.js';
import { store } from '../state/store.js';
import { escapeHtml } from '../utils/dom.js';
import {
  GROUPING_MODES,
  LAYOUT_MODES,
  buildGroupedArchitectureModel,
  computeArchitectureLayout,
} from '../utils/architectureGraph.js';
import { ArchitectureSvgCanvas } from '../components/archCanvas.js';
import { renderNodeInspector } from '../components/nodeInspector.js';
import { badge, emptyState, errorState } from '../components/ui.js';

export async function mountArchitecturePage(container, { query = {} } = {}) {
  let disposed = false;
  let layoutMode = 'clustered';
  let groupingMode = 'auto';
  let languageFilter = '';
  let nodeKindFilter = '';
  let searchQuery = '';
  let highlightCycles = query.focusCycles === '1';
  let selectedNodeId = query.nodeId || query.impactNodeId || null;
  let focusNodeId = query.focusNodeId || '';
  let impactTargetId = query.impactNodeId || null;
  let impactMaxHops = Number(query.maxHops || 3);
  let impactedNodeIds = new Set();

  let collapsedGroupIds = new Set();
  let hiddenEdgeKinds = new Set();

  let graphData = null;
  let cycleNodeIds = new Set();
  let loadingGraph = false;
  let graphError = null;

  let nodeDetail = null;
  let loadingDetail = false;
  let detailError = null;

  let svgCanvas = null;
  let activeProjectLoadedKey = '';

  async function loadGraph() {
    const { activeProjectId, activeRunId } = store.state;
    if (!activeProjectId) {
      graphData = null;
      render();
      return;
    }

    const key = `${activeProjectId}:${activeRunId || 'latest'}:${languageFilter}:${nodeKindFilter}:${focusNodeId}`;
    activeProjectLoadedKey = key;
    loadingGraph = true;
    graphError = null;
    render();

    try {
      const [gRes, mRes] = await Promise.all([
        graphApi.queryGraph(activeProjectId, {
          runId: activeRunId,
          language: languageFilter || undefined,
          nodeKind: nodeKindFilter || undefined,
          focusNodeId: focusNodeId || undefined,
          depth: focusNodeId ? 2 : undefined,
          limit: 300,
        }),
        analysisApi.getMetrics(activeProjectId, { runId: activeRunId, limit: 200 }).catch(() => null),
      ]);

      if (key !== activeProjectLoadedKey) return;
      graphData = gRes;

      const cSet = new Set();
      for (const cyc of mRes?.cycles || []) {
        for (const nid of cyc.members || cyc.node_ids || []) cSet.add(nid);
      }
      cycleNodeIds = cSet;

      if (impactTargetId) {
        try {
          const impRes = await analysisApi.getImpact(activeProjectId, {
            nodeId: impactTargetId,
            runId: activeRunId,
            maxHops: impactMaxHops,
          });
          impactedNodeIds = new Set(
            (impRes?.impacted_nodes || impRes?.potential_impact_set || []).map((n) => n.node_id || n.id)
          );
        } catch {
          impactedNodeIds = new Set();
        }
      }

      loadingGraph = false;
      render();
      if (selectedNodeId) {
        loadNodeDetail(selectedNodeId);
      }
    } catch (err) {
      loadingGraph = false;
      graphError = err?.message || 'Failed to query repository architecture graph.';
      render();
    }
  }

  async function loadNodeDetail(nodeId) {
    const { activeProjectId, activeRunId } = store.state;
    selectedNodeId = nodeId;
    if (!nodeId || !activeProjectId) {
      nodeDetail = null;
      detailError = null;
      updateInspectorOnly();
      drawCanvas(true);
      return;
    }

    loadingDetail = true;
    detailError = null;
    updateInspectorOnly();
    drawCanvas(true);

    try {
      nodeDetail = await graphApi.getNodeDetails(activeProjectId, nodeId, activeRunId);
      loadingDetail = false;
      updateInspectorOnly();
    } catch (err) {
      loadingDetail = false;
      detailError = err?.message || 'Unable to load node details.';
      updateInspectorOnly();
    }
  }

  function updateInspectorOnly() {
    const slot = container.querySelector('#arch-inspector-slot');
    if (!slot) return;
    slot.innerHTML = renderNodeInspector({
      selectedNodeId,
      nodeDetail,
      loadingDetail,
      detailError,
      allNodes: graphData?.nodes || [],
      cycleNodeIds,
      projectId: store.state.activeProjectId,
    });
    bindInspectorActions();
  }

  function bindInspectorActions() {
    const slot = container.querySelector('#arch-inspector-slot');
    if (!slot) return;
    slot.querySelectorAll('[data-inspect-node]').forEach((btn) => {
      btn.addEventListener('click', () => {
        loadNodeDetail(btn.getAttribute('data-inspect-node'));
      });
    });
    slot.querySelector('#inspector-focus-btn')?.addEventListener('click', () => {
      if (selectedNodeId) {
        focusNodeId = selectedNodeId;
        loadGraph();
      }
    });
  }

  function drawCanvas(preserveTransform = false) {
    const canvasHost = container.querySelector('#arch-canvas-host');
    if (!canvasHost || !graphData) return;

    const model = buildGroupedArchitectureModel({
      nodes: graphData.nodes || [],
      edges: graphData.edges || [],
      cycleNodeIds,
      groupingMode,
      collapsedGroupIds,
      hiddenEdgeKinds,
    });

    const layout = computeArchitectureLayout({
      groups: model.groups,
      visibleNodes: model.visibleNodes,
      visibleEdges: model.visibleEdges,
      layoutMode,
    });

    if (!svgCanvas) {
      svgCanvas = new ArchitectureSvgCanvas(canvasHost, {
        onSelectNode: (id) => loadNodeDetail(id),
        onToggleGroup: (gid) => {
          if (collapsedGroupIds.has(gid)) collapsedGroupIds.delete(gid);
          else collapsedGroupIds.add(gid);
          renderGroupPills(model.groups);
          drawCanvas(false);
        },
      });
    } else {
      svgCanvas.containerEl = canvasHost;
    }

    svgCanvas.setData({
      model,
      layout,
      selectedNodeId,
      searchQuery,
      highlightCycles,
      impactTargetId,
      impactedNodeIds,
      preserveTransform,
    });

    renderGroupPills(model.groups);
  }

  function renderGroupPills(groups = []) {
    const host = container.querySelector('#arch-group-pills');
    if (!host) return;
    if (!groups.length || groupingMode === 'none') {
      host.innerHTML = '';
      return;
    }
    host.innerHTML = `
      <span style="font-size:0.74rem;color:var(--text-muted);margin-right:0.25rem">Groups:</span>
      ${groups
        .slice(0, 14)
        .map(
          (g) => `
        <button type="button" class="pill-btn ${g.collapsed ? '' : 'is-active'}" data-toggle-group="${escapeHtml(g.id)}" title="Click to collapse or expand group">
          ${g.collapsed ? '+' : '−'} ${escapeHtml(g.label)} (${g.memberIds.length})
        </button>
      `
        )
        .join('')}
    `;
    host.querySelectorAll('[data-toggle-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gid = btn.getAttribute('data-toggle-group');
        if (collapsedGroupIds.has(gid)) collapsedGroupIds.delete(gid);
        else collapsedGroupIds.add(gid);
        drawCanvas(false);
      });
    });
  }

  function render() {
    if (disposed) return;
    const { activeProjectId, projects } = store.state;
    if (!activeProjectId && projects.length === 0) {
      container.innerHTML = emptyState({
        title: 'No Analyzed Repository Available',
        description: 'Upload a repository archive first to visualize its software architecture graph.',
        ctaLabel: 'Go to Projects',
        ctaHref: '#/projects',
      });
      return;
    }

    const totalNodes = graphData?.nodes?.length ?? 0;
    const totalEdges = graphData?.edges?.length ?? 0;

    container.innerHTML = `
      <div class="page-stack">
        <div class="page-header">
          <div>
            <div class="page-eyebrow">Architecture Intelligence</div>
            <h1 class="page-title">Architecture Map</h1>
            <p class="page-subtitle">Interactive multi-layout dependency explorer grouped by package, folder, or file with cycle &amp; impact overlays.</p>
          </div>
          <div class="page-actions">
            ${badge(`${totalNodes} Nodes`, 'blue')}
            ${badge(`${totalEdges} Edges`, 'cyan')}
            ${cycleNodeIds.size > 0 ? badge(`${cycleNodeIds.size} Cycle Nodes`, 'warning') : ''}
          </div>
        </div>

        ${
          impactTargetId
            ? `<div class="banner banner-info">
                <span><strong>Change Impact Overlay Active:</strong> Highlighting ${impactedNodeIds.size} statically impacted node(s) within ${impactMaxHops} hop(s) of <code>${escapeHtml(impactTargetId)}</code>.</span>
                <button type="button" class="btn btn-sm" id="clear-impact-overlay-btn">Clear Overlay</button>
              </div>`
            : ''
        }

        <div class="card card-compact">
          <div class="toolbar">
            <div class="field" style="min-width:165px">
              <label class="field-label" for="arch-layout-select">Layout</label>
              <select id="arch-layout-select" class="select">
                ${LAYOUT_MODES.map((m) => `<option value="${m.id}" ${layoutMode === m.id ? 'selected' : ''}>${escapeHtml(m.label)}</option>`).join('')}
              </select>
            </div>
            <div class="field" style="min-width:170px">
              <label class="field-label" for="arch-group-select">Grouping</label>
              <select id="arch-group-select" class="select">
                ${GROUPING_MODES.map((m) => `<option value="${m.id}" ${groupingMode === m.id ? 'selected' : ''}>${escapeHtml(m.label)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="arch-lang-select">Language</label>
              <select id="arch-lang-select" class="select">
                <option value="" ${languageFilter === '' ? 'selected' : ''}>All</option>
                <option value="java" ${languageFilter === 'java' ? 'selected' : ''}>Java</option>
                <option value="python" ${languageFilter === 'python' ? 'selected' : ''}>Python</option>
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="arch-kind-select">Node Kind</label>
              <select id="arch-kind-select" class="select">
                <option value="" ${nodeKindFilter === '' ? 'selected' : ''}>All Kinds</option>
                <option value="file" ${nodeKindFilter === 'file' ? 'selected' : ''}>File</option>
                <option value="class" ${nodeKindFilter === 'class' ? 'selected' : ''}>Class</option>
                <option value="interface" ${nodeKindFilter === 'interface' ? 'selected' : ''}>Interface</option>
                <option value="function" ${nodeKindFilter === 'function' ? 'selected' : ''}>Function</option>
                <option value="method" ${nodeKindFilter === 'method' ? 'selected' : ''}>Method</option>
              </select>
            </div>
            <div class="field" style="flex:1;min-width:165px">
              <label class="field-label" for="arch-search-input">Search Symbol</label>
              <input id="arch-search-input" class="input" type="search" value="${escapeHtml(searchQuery)}" placeholder="Highlight node..." />
            </div>
            <button type="button" class="btn ${highlightCycles ? 'btn-primary' : ''}" id="arch-cycle-toggle">
              Highlight Cycles
            </button>
            ${
              focusNodeId
                ? `<button type="button" class="btn btn-sm" id="arch-clear-focus">Reset Focus</button>`
                : ''
            }
          </div>
          <div class="pill-list" id="arch-group-pills" style="margin-top:0.65rem"></div>
        </div>

        ${
          graphError
            ? errorState({ message: graphError, retryId: 'arch-retry-btn' })
            : `
          <div class="grid-canvas-inspector">
            <div class="canvas-shell">
              <div class="canvas-toolbar">
                <div class="pill-list">
                  ${badge('Java = Blue', 'blue')}
                  ${badge('Python = Cyan', 'cyan')}
                  ${badge('Calls = Purple', 'violet')}
                  ${badge('Target = Pink', 'pink')}
                  ${badge('Cycle = Orange', 'warning')}
                </div>
                <div style="display:flex;align-items:center;gap:0.35rem">
                  <button type="button" class="btn btn-sm" id="arch-zoom-out" title="Zoom out">−</button>
                  <span class="font-mono" data-zoom-readout style="font-size:0.78rem;min-width:44px;text-align:center">100%</span>
                  <button type="button" class="btn btn-sm" id="arch-zoom-in" title="Zoom in">+</button>
                  <button type="button" class="btn btn-sm" id="arch-fit-btn">Fit View</button>
                </div>
              </div>
              <div id="arch-canvas-host" style="flex:1;display:flex;flex-direction:column">
                ${
                  loadingGraph
                    ? `<div class="boot-splash" style="min-height:480px"><div class="boot-spinner"></div><span>Loading graph geometry...</span></div>`
                    : totalNodes === 0
                    ? `<div class="state-panel" style="margin:2rem"><h3>No Graph Nodes Match Filters</h3><p>Adjust language, node kind, or focus filters to inspect nodes.</p></div>`
                    : ''
                }
              </div>
            </div>
            <div id="arch-inspector-slot"></div>
          </div>`
        }
      </div>
    `;

    container.querySelector('#arch-retry-btn')?.addEventListener('click', loadGraph);
    container.querySelector('#clear-impact-overlay-btn')?.addEventListener('click', () => {
      impactTargetId = null;
      impactedNodeIds = new Set();
      render();
    });
    container.querySelector('#arch-clear-focus')?.addEventListener('click', () => {
      focusNodeId = '';
      loadGraph();
    });
    container.querySelector('#arch-layout-select')?.addEventListener('change', (e) => {
      layoutMode = e.target.value;
      drawCanvas(false);
    });
    container.querySelector('#arch-group-select')?.addEventListener('change', (e) => {
      groupingMode = e.target.value;
      collapsedGroupIds = new Set();
      drawCanvas(false);
    });
    container.querySelector('#arch-lang-select')?.addEventListener('change', (e) => {
      languageFilter = e.target.value;
      loadGraph();
    });
    container.querySelector('#arch-kind-select')?.addEventListener('change', (e) => {
      nodeKindFilter = e.target.value;
      loadGraph();
    });
    container.querySelector('#arch-search-input')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      drawCanvas(true);
    });
    container.querySelector('#arch-cycle-toggle')?.addEventListener('click', () => {
      highlightCycles = !highlightCycles;
      render();
    });
    container.querySelector('#arch-zoom-in')?.addEventListener('click', () => svgCanvas?.zoomBy(1.18));
    container.querySelector('#arch-zoom-out')?.addEventListener('click', () => svgCanvas?.zoomBy(0.84));
    container.querySelector('#arch-fit-btn')?.addEventListener('click', () => svgCanvas?.fitToView(true));

    if (!loadingGraph && !graphError && graphData && totalNodes > 0) {
      drawCanvas(false);
    }
    updateInspectorOnly();
  }

  await loadGraph();
  const unsub = store.subscribe((_, changed) => {
    if (changed.includes('activeProjectId') || changed.includes('activeRunId')) {
      selectedNodeId = null;
      focusNodeId = '';
      collapsedGroupIds = new Set();
      loadGraph();
    }
  });
  return () => {
    disposed = true;
    unsub();
    svgCanvas?._cleanupWindowListeners?.();
  };
}
