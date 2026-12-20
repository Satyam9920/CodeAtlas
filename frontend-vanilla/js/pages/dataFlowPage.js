import { SYSTEM_DFD_LEVEL0, SYSTEM_DFD_LEVEL1, SYSTEM_DFD_LEVEL2_MAP } from '../data/codeatlasDfdModel.js';
import { graphApi } from '../services/apiClient.js';
import { store } from '../state/store.js';
import { escapeHtml } from '../utils/dom.js';
import { downloadBlob } from '../utils/formatters.js';
import { buildRepositoryDfdModels } from '../utils/repositoryDfdBuilder.js';
import { DfdSvgCanvas } from '../components/dfdCanvas.js';
import { renderDfdInspector } from '../components/dfdInspector.js';
import { badge, icon, toast } from '../components/ui.js';

export async function mountDataFlowPage(container) {
  let disposed = false;
  let dfdMode = 'system'; // 'system' | 'repository'
  let level = 'L1'; // 'L0' | 'L1' | 'L2'
  let selectedProcessId = 'P2';
  let selectedRepoModId = null;
  let searchQuery = '';
  let selectedElement = null;

  let repoGraph = null;
  let repoModels = null;
  let loadingRepo = false;
  let canvas = null;

  async function loadRepositoryGraph() {
    const { activeProjectId, activeRunId, activeProject } = store.state;
    if (!activeProjectId) {
      repoGraph = null;
      repoModels = null;
      render();
      return;
    }

    loadingRepo = true;
    render();
    try {
      repoGraph = await graphApi.queryGraph(activeProjectId, {
        runId: activeRunId,
        limit: 250,
      });
      repoModels = buildRepositoryDfdModels({
        projectName: activeProject?.name || 'Analyzed Repository',
        nodes: repoGraph?.nodes || [],
        edges: repoGraph?.edges || [],
        selectedModuleId: selectedRepoModId,
      });
      selectedRepoModId = repoModels.activeLevel2Id;
      loadingRepo = false;
      render();
    } catch {
      loadingRepo = false;
      repoModels = null;
      render();
    }
  }

  function getActiveDiagram() {
    if (dfdMode === 'system') {
      if (level === 'L0') return SYSTEM_DFD_LEVEL0;
      if (level === 'L2') return SYSTEM_DFD_LEVEL2_MAP[selectedProcessId] || SYSTEM_DFD_LEVEL2_MAP.P2;
      return SYSTEM_DFD_LEVEL1;
    }

    if (!repoModels) {
      return {
        id: 'repo-none',
        title: 'Repository Data Flow — No Active Project',
        subtitle: 'Select or upload a repository to build static inter-module data flows.',
        nodes: [],
        flows: [],
      };
    }
    if (level === 'L0') return repoModels.level0;
    if (level === 'L2') {
      return repoModels.level2Map[selectedRepoModId] || repoModels.level1;
    }
    return repoModels.level1;
  }

  function updateInspector() {
    const slot = container.querySelector('#dfd-inspector-slot');
    if (!slot) return;
    slot.innerHTML = renderDfdInspector({
      selectedElement,
      diagram: getActiveDiagram(),
      level,
    });
    slot.querySelector('#dfd-drill-btn')?.addEventListener('click', (e) => {
      const pid = e.target.getAttribute('data-drill-id');
      if (dfdMode === 'system' && SYSTEM_DFD_LEVEL2_MAP[pid]) {
        selectedProcessId = pid;
      } else if (dfdMode === 'repository' && repoModels?.level2Map?.[pid]) {
        selectedRepoModId = pid;
      }
      level = 'L2';
      selectedElement = null;
      render();
    });
  }

  function drawCanvas() {
    const host = container.querySelector('#dfd-canvas-host');
    const diagram = getActiveDiagram();
    if (!host || !diagram.nodes.length) return;

    if (!canvas) {
      canvas = new DfdSvgCanvas(host, {
        onSelect: (el) => {
          selectedElement = el;
          drawCanvas();
          updateInspector();
        },
        onDrillDown: (id) => {
          if (dfdMode === 'system' && SYSTEM_DFD_LEVEL2_MAP[id]) {
            selectedProcessId = id;
          } else if (dfdMode === 'repository' && repoModels?.level2Map?.[id]) {
            selectedRepoModId = id;
          }
          level = 'L2';
          selectedElement = null;
          render();
        },
      });
    } else {
      canvas.containerEl = host;
    }

    canvas.setData({ diagram, selectedElement, searchQuery });
  }

  function render() {
    if (disposed) return;
    const { activeProject } = store.state;
    const diagram = getActiveDiagram();

    const l2Options =
      dfdMode === 'system'
        ? Object.keys(SYSTEM_DFD_LEVEL2_MAP).map((id) => ({ id, label: SYSTEM_DFD_LEVEL2_MAP[id].title }))
        : (repoModels?.modules || []).map((m) => ({ id: m.id, label: m.label }));

    container.innerHTML = `
      <div class="page-stack">
        <div class="page-header">
          <div>
            <div class="page-eyebrow">Data Flow Intelligence</div>
            <h1 class="page-title">Data Flow Diagram (DFD)</h1>
            <p class="page-subtitle">Yourdon &amp; DeMarco multi-level notation distinguishing confirmed static imports, inferred call flows, and unresolved runtime boundaries.</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn btn-sm" id="dfd-export-svg">${icon('download')} Export SVG</button>
            <button type="button" class="btn btn-sm" id="dfd-export-json">${icon('download')} Export JSON</button>
          </div>
        </div>

        <div class="card card-compact">
          <div class="toolbar">
            <div class="tabs" role="tablist" aria-label="DFD source mode">
              <button type="button" class="tab-btn ${dfdMode === 'system' ? 'is-active' : ''}" data-dfd-mode="system">CodeAtlas System Pipeline</button>
              <button type="button" class="tab-btn ${dfdMode === 'repository' ? 'is-active' : ''}" data-dfd-mode="repository">
                Analyzed Repository${activeProject ? ` (${escapeHtml(activeProject.name)})` : ''}
              </button>
            </div>

            <div class="tabs" role="tablist" aria-label="DFD hierarchy level">
              <button type="button" class="tab-btn ${level === 'L0' ? 'is-active' : ''}" data-dfd-level="L0">Level 0 · Context</button>
              <button type="button" class="tab-btn ${level === 'L1' ? 'is-active' : ''}" data-dfd-level="L1">Level 1 · System</button>
              <button type="button" class="tab-btn ${level === 'L2' ? 'is-active' : ''}" data-dfd-level="L2">Level 2 · Drill-Down</button>
            </div>

            ${
              level === 'L2' && l2Options.length
                ? `
              <div class="field" style="min-width:210px">
                <select id="dfd-l2-select" class="select" aria-label="Level 2 target process">
                  ${l2Options
                    .map(
                      (o) =>
                        `<option value="${escapeHtml(o.id)}" ${
                          (dfdMode === 'system' ? selectedProcessId : selectedRepoModId) === o.id ? 'selected' : ''
                        }>${escapeHtml(o.label)}</option>`
                    )
                    .join('')}
                </select>
              </div>`
                : ''
            }

            <div class="field" style="flex:1;min-width:160px">
              <input id="dfd-search-input" class="input" type="search" value="${escapeHtml(searchQuery)}" placeholder="Search process, store, or flow..." />
            </div>
          </div>
        </div>

        <div class="grid-canvas-inspector">
          <div class="canvas-shell">
            <div class="canvas-toolbar">
              <div style="display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center">
                ${badge('Confirmed', 'cyan')}
                ${badge('Statically Inferred', 'violet')}
                ${badge('Unresolved', 'warning')}
              </div>
              <div style="display:flex;align-items:center;gap:0.35rem">
                <button type="button" class="btn btn-sm" id="dfd-zoom-out">−</button>
                <span class="font-mono" data-dfd-zoom style="font-size:0.78rem;min-width:44px;text-align:center">100%</span>
                <button type="button" class="btn btn-sm" id="dfd-zoom-in">+</button>
                <button type="button" class="btn btn-sm" id="dfd-fit-btn">Fit View</button>
              </div>
            </div>
            <div style="padding:0.6rem 0.95rem;border-bottom:1px solid var(--border-slate);background:var(--bg-sidebar)">
              <strong style="font-size:0.9rem;color:var(--text-primary)">${escapeHtml(diagram.title)}</strong>
              <span style="font-size:0.8rem;color:var(--text-secondary);margin-left:0.6rem">${escapeHtml(diagram.subtitle)}</span>
            </div>
            <div id="dfd-canvas-host" style="flex:1;display:flex;flex-direction:column">
              ${
                loadingRepo && dfdMode === 'repository'
                  ? `<div class="boot-splash" style="min-height:460px"><div class="boot-spinner"></div><span>Building repository DFD...</span></div>`
                  : diagram.nodes.length === 0
                  ? `<div class="state-panel" style="margin:2rem"><h3>No Repository Data Loaded</h3><p>Upload or select an analyzed project, or inspect the CodeAtlas System Pipeline tab.</p></div>`
                  : ''
              }
            </div>
          </div>
          <div id="dfd-inspector-slot"></div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-dfd-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dfdMode = btn.getAttribute('data-dfd-mode');
        selectedElement = null;
        if (dfdMode === 'repository' && !repoModels && store.state.activeProjectId) {
          loadRepositoryGraph();
        } else {
          render();
        }
      });
    });

    container.querySelectorAll('[data-dfd-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        level = btn.getAttribute('data-dfd-level');
        selectedElement = null;
        render();
      });
    });

    container.querySelector('#dfd-l2-select')?.addEventListener('change', (e) => {
      if (dfdMode === 'system') selectedProcessId = e.target.value;
      else selectedRepoModId = e.target.value;
      selectedElement = null;
      render();
    });

    container.querySelector('#dfd-search-input')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      drawCanvas();
    });

    container.querySelector('#dfd-zoom-in')?.addEventListener('click', () => canvas?.zoomBy(1.16));
    container.querySelector('#dfd-zoom-out')?.addEventListener('click', () => canvas?.zoomBy(0.86));
    container.querySelector('#dfd-fit-btn')?.addEventListener('click', () => canvas?.fitToView(true));

    container.querySelector('#dfd-export-svg')?.addEventListener('click', () => {
      const markup = canvas?.getSvgMarkup();
      if (!markup) {
        toast.show('No rendered diagram to export.', 'error');
        return;
      }
      downloadBlob(new Blob([markup], { type: 'image/svg+xml' }), `${diagram.id || 'codeatlas-dfd'}.svg`);
      toast.show('Exported DFD diagram SVG.', 'success');
    });

    container.querySelector('#dfd-export-json')?.addEventListener('click', () => {
      downloadBlob(
        new Blob([JSON.stringify(diagram, null, 2)], { type: 'application/json' }),
        `${diagram.id || 'codeatlas-dfd'}.json`
      );
      toast.show('Exported DFD model JSON.', 'success');
    });

    if (diagram.nodes.length > 0 && !(loadingRepo && dfdMode === 'repository')) {
      drawCanvas();
    }
    updateInspector();
  }

  render();
  if (store.state.activeProjectId) {
    loadRepositoryGraph();
  }

  const unsub = store.subscribe((_, changed) => {
    if (changed.includes('activeProjectId') || changed.includes('activeRunId')) {
      repoModels = null;
      selectedElement = null;
      if (dfdMode === 'repository') loadRepositoryGraph();
      else render();
    }
  });
  return () => {
    disposed = true;
    unsub();
    canvas?._cleanupWindowListeners?.();
  };
}
