import { analysisApi, graphApi } from '../services/apiClient.js';
import { store } from '../state/store.js';
import { escapeHtml } from '../utils/dom.js';
import { formatCount, truncateIdentifier } from '../utils/formatters.js';
import { badge, emptyState, errorState, skeletonCards } from '../components/ui.js';

const ALL_EDGE_KINDS = ['depends_on', 'imports', 'calls', 'inherits', 'implements'];

export async function mountImpactPage(container, { query = {} } = {}) {
  let disposed = false;
  let targetNodeId = query.impactNodeId || query.nodeId || '';
  let maxHops = Number(query.maxHops || 3);
  let selectedEdgeKinds = new Set(['depends_on', 'imports', 'calls', 'inherits', 'implements']);
  let tierFilter = 'all'; // 'all' | 'direct' | 'indirect'
  let explorerSearch = '';
  let explorerLang = 'all';
  let expandedPaths = new Set();

  let allNodes = [];
  let impactData = null;
  let loadingNodes = false;
  let loadingImpact = false;
  let errorMsg = null;

  async function loadNodesAndImpact() {
    const { activeProjectId, activeRunId } = store.state;
    if (!activeProjectId) {
      allNodes = [];
      impactData = null;
      render();
      return;
    }

    loadingNodes = true;
    errorMsg = null;
    render();
    try {
      const gRes = await graphApi.queryGraph(activeProjectId, {
        runId: activeRunId,
        limit: 250,
      });
      allNodes = gRes?.nodes || [];
      if (!targetNodeId || !allNodes.some((n) => (n.id || n.node_id) === targetNodeId)) {
        const firstNode = allNodes[0];
        targetNodeId = firstNode ? firstNode.id || firstNode.node_id : '';
      }
      loadingNodes = false;
      if (targetNodeId) {
        await runImpactQuery();
      } else {
        impactData = null;
        render();
      }
    } catch (err) {
      loadingNodes = false;
      errorMsg = err?.message || 'Failed to load candidate nodes.';
      render();
    }
  }

  async function runImpactQuery() {
    const { activeProjectId, activeRunId } = store.state;
    if (!activeProjectId || !targetNodeId) {
      impactData = null;
      render();
      return;
    }
    loadingImpact = true;
    errorMsg = null;
    render();
    try {
      impactData = await analysisApi.getImpact(activeProjectId, {
        nodeId: targetNodeId,
        runId: activeRunId,
        maxHops,
        edgeKinds: Array.from(selectedEdgeKinds),
      });
      loadingImpact = false;
      render();
    } catch (err) {
      loadingImpact = false;
      errorMsg = err?.message || 'Change-impact query failed.';
      render();
    }
  }

  function render() {
    if (disposed) return;
    const { activeProjectId, projects } = store.state;
    if (!activeProjectId && projects.length === 0) {
      container.innerHTML = emptyState({
        title: 'No Repositories Analyzed',
        description: 'Upload a Java or Python ZIP repository to trace upstream change-impact blast radius.',
        ctaLabel: 'Go to Projects',
        ctaHref: '#/projects',
      });
      return;
    }

    if (loadingNodes && !allNodes.length) {
      container.innerHTML = `<div class="page-stack">${skeletonCards(3)}</div>`;
      return;
    }

    const eq = explorerSearch.trim().toLowerCase();
    const explorerNodes = allNodes
      .filter((n) => {
        if (explorerLang !== 'all' && String(n.language || '').toLowerCase() !== explorerLang) return false;
        if (!eq) return true;
        return (
          String(n.name || n.label || '').toLowerCase().includes(eq) ||
          String(n.qualified_name || '').toLowerCase().includes(eq) ||
          String(n.id || n.node_id || '').toLowerCase().includes(eq)
        );
      })
      .slice(0, 60);

    const impactedList = (impactData?.impacted_nodes || impactData?.potential_impact_set || []).filter((item) => {
      if (tierFilter === 'direct') return item.impact_tier === 'direct' || item.hop_distance === 1;
      if (tierFilter === 'indirect') return item.impact_tier === 'indirect' || item.hop_distance >= 2;
      return true;
    });

    const disclaimer =
      impactData?.disclaimer ||
      'Potential Impact Set: statically reachable reverse dependencies bounded by maxHops. Dynamic reflection, runtime hooks, or unparsed config may widen true impact.';

    container.innerHTML = `
      <div class="page-stack">
        <div class="page-header">
          <div>
            <div class="page-eyebrow">Blast-Radius Estimation</div>
            <h1 class="page-title">Change Impact Analysis</h1>
            <p class="page-subtitle">Trace reverse dependency reachability, hop distances, and shortest evidence paths from any modified symbol or file.</p>
          </div>
          ${
            targetNodeId
              ? `<div class="page-actions">
                  <a class="btn btn-primary" href="#/architecture?impactNodeId=${encodeURIComponent(targetNodeId)}&maxHops=${maxHops}">Highlight in Architecture Map</a>
                </div>`
              : ''
          }
        </div>

        <div class="banner banner-warning">
          <span><strong>Scope Note:</strong> ${escapeHtml(disclaimer)}</span>
        </div>

        <div class="grid-split-main">
          <div class="page-stack" style="gap:1rem">
            <div class="card">
              <div class="toolbar">
                <div class="field" style="flex:1;min-width:220px">
                  <label class="field-label" for="impact-node-select">Target Node</label>
                  <select id="impact-node-select" class="select">
                    ${allNodes
                      .map((n) => {
                        const nid = n.id || n.node_id;
                        return `<option value="${escapeHtml(nid)}" ${nid === targetNodeId ? 'selected' : ''}>${escapeHtml(
                          n.qualified_name || n.name || n.label || nid
                        )} (${escapeHtml(n.kind || 'node')})</option>`;
                      })
                      .join('')}
                  </select>
                </div>
                <div class="field" style="min-width:120px">
                  <label class="field-label" for="impact-hops-select">Max Hops</label>
                  <select id="impact-hops-select" class="select">
                    ${[1, 2, 3, 4, 5, 6]
                      .map((h) => `<option value="${h}" ${maxHops === h ? 'selected' : ''}>${h} Hop${h > 1 ? 's' : ''}</option>`)
                      .join('')}
                  </select>
                </div>
              </div>

              <div style="margin-top:0.85rem">
                <div class="field-label" style="margin-bottom:0.4rem">Traversed Edge Kinds</div>
                <div class="pill-list">
                  ${ALL_EDGE_KINDS.map(
                    (ek) => `
                    <button type="button" class="pill-btn ${selectedEdgeKinds.has(ek) ? 'is-active' : ''}" data-edge-toggle="${ek}">
                      ${escapeHtml(ek)}
                    </button>
                  `
                  ).join('')}
                </div>
              </div>
            </div>

            ${errorMsg ? errorState({ message: errorMsg, retryId: 'impact-retry-btn' }) : ''}

            <div class="grid-3">
              <div class="card kpi-card kpi-blue">
                <div class="kpi-label">Total Impacted</div>
                <div class="kpi-value">${formatCount(impactData?.total_impacted_nodes ?? 0)}</div>
                <div class="kpi-meta">Unique reachable dependents</div>
              </div>
              <div class="card kpi-card kpi-warning">
                <div class="kpi-label">Direct (Hop 1)</div>
                <div class="kpi-value">${formatCount(impactData?.direct_impact_count ?? 0)}</div>
                <div class="kpi-meta">Immediate upstream callers/importers</div>
              </div>
              <div class="card kpi-card kpi-violet">
                <div class="kpi-label">Indirect (Hop 2+)</div>
                <div class="kpi-value">${formatCount(impactData?.indirect_impact_count ?? 0)}</div>
                <div class="kpi-meta">Transitive blast radius</div>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <div>
                  <h2 class="card-title">Impacted Nodes &amp; Path Evidence (${impactedList.length})</h2>
                  <p class="card-description">${loadingImpact ? 'Running BFS traversal...' : 'Expand any row to inspect hop-by-hop evidence paths.'}</p>
                </div>
                <div class="tabs">
                  <button type="button" class="tab-btn ${tierFilter === 'all' ? 'is-active' : ''}" data-tier="all">All</button>
                  <button type="button" class="tab-btn ${tierFilter === 'direct' ? 'is-active' : ''}" data-tier="direct">Direct</button>
                  <button type="button" class="tab-btn ${tierFilter === 'indirect' ? 'is-active' : ''}" data-tier="indirect">Indirect</button>
                </div>
              </div>

              ${
                impactedList.length
                  ? `
                <div class="list-clean">
                  ${impactedList
                    .map((item) => {
                      const nid = item.node_id || item.id;
                      const isOpen = expandedPaths.has(nid);
                      const steps = item.evidence_steps || [];
                      const shortest = item.shortest_path || item.path || [];
                      return `
                      <div class="card card-compact" style="background:var(--bg-midnight)">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap">
                          <div>
                            <div style="font-weight:600;color:var(--text-primary)">${escapeHtml(item.name || item.label || item.qualified_name || nid)}</div>
                            <div class="font-mono" style="font-size:0.73rem;color:var(--text-dim)">${escapeHtml(item.qualified_name || item.file_path || nid)}</div>
                          </div>
                          <div style="display:flex;align-items:center;gap:0.4rem">
                            ${badge(`Hop ${item.hop_distance}`, item.hop_distance === 1 ? 'warning' : 'violet')}
                            ${badge(item.impact_tier || (item.hop_distance === 1 ? 'direct' : 'indirect'), item.hop_distance === 1 ? 'blue' : 'cyan')}
                            <button type="button" class="btn btn-sm" data-toggle-path="${escapeHtml(nid)}">
                              ${isOpen ? 'Hide Evidence' : 'View Path'}
                            </button>
                          </div>
                        </div>
                        ${
                          isOpen
                            ? `
                          <div style="margin-top:0.65rem;padding-top:0.55rem;border-top:1px solid var(--border-slate);font-size:0.78rem">
                            ${
                              steps.length
                                ? steps
                                    .map((st) => {
                                      const kLabel = Array.isArray(st.kinds)
                                        ? st.kinds.join(', ')
                                        : st.edge_kind || st.kind || 'edge';
                                      return `
                                  <div class="font-mono" style="margin-bottom:0.25rem;color:var(--text-secondary)">
                                    ${escapeHtml(st.from || st.source_node_id)} —[${escapeHtml(kLabel)}]→ ${escapeHtml(st.to || st.target_node_id)}
                                  </div>`;
                                    })
                                    .join('')
                                : shortest.length
                                ? `<div class="font-mono" style="color:var(--text-secondary)">${shortest.map((p) => escapeHtml(p)).join(' → ')}</div>`
                                : `<span style="color:var(--text-muted)">No explicit evidence steps returned.</span>`
                            }
                          </div>`
                            : ''
                        }
                      </div>`;
                    })
                    .join('')}
                </div>`
                  : `<p style="color:var(--text-muted);font-size:0.86rem">Zero statically impacted nodes found within ${maxHops} hop(s) for the selected edge types.</p>`
              }
            </div>
          </div>

          <aside class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Target Explorer</h2>
                <p class="card-description">Pick any node to recalculate blast radius.</p>
              </div>
            </div>
            <div class="field" style="margin-bottom:0.65rem">
              <input id="impact-explorer-search" class="input" type="search" value="${escapeHtml(explorerSearch)}" placeholder="Search symbols..." />
            </div>
            <div class="tabs" style="margin-bottom:0.75rem">
              <button type="button" class="tab-btn ${explorerLang === 'all' ? 'is-active' : ''}" data-exp-lang="all">All</button>
              <button type="button" class="tab-btn ${explorerLang === 'java' ? 'is-active' : ''}" data-exp-lang="java">Java</button>
              <button type="button" class="tab-btn ${explorerLang === 'python' ? 'is-active' : ''}" data-exp-lang="python">Python</button>
            </div>
            <div class="list-clean" style="max-height:470px;overflow-y:auto">
              ${explorerNodes
                .map((n) => {
                  const nid = n.id || n.node_id;
                  return `
                <button
                  type="button"
                  class="kv-row btn-ghost"
                  data-pick-target="${escapeHtml(nid)}"
                  style="width:100%;text-align:left;padding:0.4rem 0.55rem;border-radius:6px;border:1px solid ${
                    nid === targetNodeId ? 'var(--accent-blue)' : 'var(--border-slate)'
                  }"
                >
                  <span class="truncate" style="max-width:210px" title="${escapeHtml(n.qualified_name || n.name || nid)}">${escapeHtml(
                    truncateIdentifier(n.label || n.name || nid, 28)
                  )}</span>
                  ${badge(n.kind || 'node', n.language === 'python' ? 'cyan' : 'blue')}
                </button>
              `;
                })
                .join('')}
            </div>
          </aside>
        </div>
      </div>
    `;

    container.querySelector('#impact-retry-btn')?.addEventListener('click', runImpactQuery);
    container.querySelector('#impact-node-select')?.addEventListener('change', (e) => {
      targetNodeId = e.target.value;
      runImpactQuery();
    });
    container.querySelector('#impact-hops-select')?.addEventListener('change', (e) => {
      maxHops = Number(e.target.value);
      runImpactQuery();
    });
    container.querySelectorAll('[data-edge-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ek = btn.getAttribute('data-edge-toggle');
        if (selectedEdgeKinds.has(ek)) {
          if (selectedEdgeKinds.size > 1) selectedEdgeKinds.delete(ek);
        } else {
          selectedEdgeKinds.add(ek);
        }
        runImpactQuery();
      });
    });
    container.querySelectorAll('[data-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tierFilter = btn.getAttribute('data-tier');
        render();
      });
    });
    container.querySelectorAll('[data-toggle-path]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nid = btn.getAttribute('data-toggle-path');
        if (expandedPaths.has(nid)) expandedPaths.delete(nid);
        else expandedPaths.add(nid);
        render();
      });
    });
    container.querySelector('#impact-explorer-search')?.addEventListener('input', (e) => {
      explorerSearch = e.target.value;
      render();
      const el = container.querySelector('#impact-explorer-search');
      if (el) {
        el.focus();
        el.setSelectionRange(explorerSearch.length, explorerSearch.length);
      }
    });
    container.querySelectorAll('[data-exp-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        explorerLang = btn.getAttribute('data-exp-lang');
        render();
      });
    });
    container.querySelectorAll('[data-pick-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        targetNodeId = btn.getAttribute('data-pick-target');
        runImpactQuery();
      });
    });
  }

  await loadNodesAndImpact();
  const unsub = store.subscribe((_, changed) => {
    if (changed.includes('activeProjectId') || changed.includes('activeRunId')) {
      targetNodeId = '';
      loadNodesAndImpact();
    }
  });
  return () => {
    disposed = true;
    unsub();
  };
}
