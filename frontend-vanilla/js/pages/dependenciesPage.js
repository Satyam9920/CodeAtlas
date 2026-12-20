import { analysisApi, graphApi } from '../services/apiClient.js';
import { store } from '../state/store.js';
import { escapeHtml } from '../utils/dom.js';
import { formatCount, getEdgeKindGranularityMeta, truncateIdentifier } from '../utils/formatters.js';
import { badge, emptyState, errorState, skeletonCards } from '../components/ui.js';

export async function mountDependenciesPage(container) {
  let disposed = false;
  let edgeKindFilter = 'depends_on';
  let sortCol = 'source';
  let sortDir = 'asc';
  let searchQuery = '';

  let metricsData = null;
  let graphData = null;
  let loading = false;
  let errorMsg = null;

  async function loadData() {
    const { activeProjectId, activeRunId } = store.state;
    if (!activeProjectId) {
      metricsData = null;
      graphData = null;
      render();
      return;
    }

    loading = true;
    errorMsg = null;
    render();
    try {
      const [mRes, gRes] = await Promise.all([
        analysisApi.getMetrics(activeProjectId, {
          runId: activeRunId,
          edgeKind: edgeKindFilter || undefined,
          limit: 200,
        }),
        graphApi.queryGraph(activeProjectId, {
          runId: activeRunId,
          edgeKind: edgeKindFilter || undefined,
          limit: 300,
        }),
      ]);
      metricsData = mRes;
      graphData = gRes;
      loading = false;
      render();
    } catch (err) {
      loading = false;
      errorMsg = err?.message || 'Failed to load dependency metrics.';
      render();
    }
  }

  function render() {
    if (disposed) return;
    const { activeProjectId, projects } = store.state;
    if (!activeProjectId && projects.length === 0) {
      container.innerHTML = emptyState({
        title: 'No Repositories Analyzed',
        description: 'Upload a Java or Python ZIP repository to inspect strongly connected components and dependency edges.',
        ctaLabel: 'Go to Projects',
        ctaHref: '#/projects',
      });
      return;
    }

    if (loading && !metricsData) {
      container.innerHTML = `<div class="page-stack">${skeletonCards(4)}</div>`;
      return;
    }

    if (errorMsg) {
      container.innerHTML = errorState({ message: errorMsg, retryId: 'dep-retry-btn' });
      container.querySelector('#dep-retry-btn')?.addEventListener('click', loadData);
      return;
    }

    const cycles = metricsData?.cycles || [];
    const nodeMetrics = metricsData?.node_metrics || [];
    const rawEdges = graphData?.edges || [];
    const totalEdges = Number(metricsData?.summary?.total_edges ?? rawEdges.length);
    const maxFanIn = nodeMetrics.reduce((m, n) => Math.max(m, Number(n.in_degree ?? n.fan_in ?? 0)), 0);
    const maxFanOut = nodeMetrics.reduce((m, n) => Math.max(m, Number(n.out_degree ?? n.fan_out ?? 0)), 0);

    const q = searchQuery.trim().toLowerCase();
    const filteredEdges = rawEdges
      .filter((e) => {
        if (!q) return true;
        const src = String(e.source || e.source_node_id || '').toLowerCase();
        const tgt = String(e.target || e.target_node_id || '').toLowerCase();
        const kind = String(e.kind || e.edge_kind || '').toLowerCase();
        return src.includes(q) || tgt.includes(q) || kind.includes(q);
      })
      .slice()
      .sort((a, b) => {
        let va = '';
        let vb = '';
        if (sortCol === 'source') {
          va = a.source || a.source_node_id || '';
          vb = b.source || b.source_node_id || '';
        } else if (sortCol === 'target') {
          va = a.target || a.target_node_id || '';
          vb = b.target || b.target_node_id || '';
        } else if (sortCol === 'kind') {
          va = a.kind || a.edge_kind || '';
          vb = b.kind || b.edge_kind || '';
        } else {
          return sortDir === 'asc'
            ? Number(a.evidence_line ?? a.line_number ?? 0) - Number(b.evidence_line ?? b.line_number ?? 0)
            : Number(b.evidence_line ?? b.line_number ?? 0) - Number(a.evidence_line ?? a.line_number ?? 0);
        }
        return sortDir === 'asc' ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
      });

    const basisMeta = getEdgeKindGranularityMeta(edgeKindFilter || 'depends_on');

    container.innerHTML = `
      <div class="page-stack">
        <div class="page-header">
          <div>
            <div class="page-eyebrow">Structural Coupling</div>
            <h1 class="page-title">Dependency Analysis</h1>
            <p class="page-subtitle">Tarjan Strongly Connected Components (SCC) cycle detection and directional dependency catalog.</p>
          </div>
          <div class="page-actions">
            <div class="field">
              <select id="dep-edge-basis" class="select" aria-label="Edge basis filter">
                <option value="depends_on" ${edgeKindFilter === 'depends_on' ? 'selected' : ''}>depends_on (Normalized File)</option>
                <option value="imports" ${edgeKindFilter === 'imports' ? 'selected' : ''}>imports</option>
                <option value="calls" ${edgeKindFilter === 'calls' ? 'selected' : ''}>calls</option>
                <option value="inherits" ${edgeKindFilter === 'inherits' ? 'selected' : ''}>inherits</option>
                <option value="implements" ${edgeKindFilter === 'implements' ? 'selected' : ''}>implements</option>
              </select>
            </div>
          </div>
        </div>

        <div class="banner banner-info">
          <span>Active Edge Basis: <strong>${escapeHtml(basisMeta.label)}</strong> — ${escapeHtml(basisMeta.scope)}</span>
        </div>

        <div class="grid-kpi">
          <div class="card kpi-card ${cycles.length > 0 ? 'kpi-warning' : 'kpi-green'}">
            <div class="kpi-label">Circular Cycles (SCC)</div>
            <div class="kpi-value">${formatCount(cycles.length)}</div>
            <div class="kpi-meta">${cycles.length ? 'Non-trivial strongly connected components' : 'Acyclic under selected basis'}</div>
          </div>
          <div class="card kpi-card kpi-blue">
            <div class="kpi-label">Evaluated Edges</div>
            <div class="kpi-value">${formatCount(totalEdges)}</div>
            <div class="kpi-meta">Directional edges matching basis</div>
          </div>
          <div class="card kpi-card kpi-cyan">
            <div class="kpi-label">Max Fan-In</div>
            <div class="kpi-value">${formatCount(maxFanIn)}</div>
            <div class="kpi-meta">Highest incoming dependants</div>
          </div>
          <div class="card kpi-card kpi-violet">
            <div class="kpi-label">Max Fan-Out</div>
            <div class="kpi-value">${formatCount(maxFanOut)}</div>
            <div class="kpi-meta">Highest outgoing dependencies</div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Detected Dependency Cycles (${cycles.length})</h2>
              <p class="card-description">Groups of mutually reachable nodes computed via Tarjan SCC.</p>
            </div>
          </div>
          ${
            cycles.length
              ? `
            <div class="grid-2">
              ${cycles
                .map((c, idx) => {
                  const members = c.members || c.node_ids || [];
                  return `
                <div class="card card-compact" style="background:var(--bg-surface);border-color:rgba(194,118,22,0.4)">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem">
                    <strong>${badge(`Cycle #${idx + 1} · ${c.size ?? members.length} nodes`, 'warning')}</strong>
                    <a class="btn btn-sm" href="#/architecture?focusCycles=1&nodeId=${encodeURIComponent(members[0] || '')}">Open in Map</a>
                  </div>
                  <div class="pill-list">
                    ${members.map((id) => `<span class="badge font-mono">${escapeHtml(truncateIdentifier(id, 30))}</span>`).join('')}
                  </div>
                </div>
              `;
                })
                .join('')}
            </div>`
              : `<p style="color:var(--text-muted);font-size:0.86rem">Zero dependency cycles detected for edge basis <code>${escapeHtml(edgeKindFilter)}</code>.</p>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Dependency Edge Catalog (${filteredEdges.length})</h2>
              <p class="card-description">Click column headers to sort source, relationship kind, target, or line number.</p>
            </div>
            <input id="dep-search" class="input" type="search" value="${escapeHtml(searchQuery)}" placeholder="Filter source or target..." style="max-width:260px" />
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th aria-sort="${sortCol === 'source' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button type="button" class="sort-btn" data-sort="source">Source</button></th>
                  <th aria-sort="${sortCol === 'kind' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button type="button" class="sort-btn" data-sort="kind">Kind</button></th>
                  <th aria-sort="${sortCol === 'target' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button type="button" class="sort-btn" data-sort="target">Target</button></th>
                  <th aria-sort="${sortCol === 'line' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button type="button" class="sort-btn" data-sort="line">Line</button></th>
                </tr>
              </thead>
              <tbody>
                ${filteredEdges
                  .slice(0, 200)
                  .map((e) => {
                    const src = e.source || e.source_node_id;
                    const tgt = e.target || e.target_node_id;
                    const k = e.kind || e.edge_kind || 'depends_on';
                    return `
                    <tr>
                      <td class="font-mono" title="${escapeHtml(src)}">${escapeHtml(truncateIdentifier(src, 44))}</td>
                      <td>${badge(k, getEdgeKindGranularityMeta(k).tone)}</td>
                      <td class="font-mono" title="${escapeHtml(tgt)}">${escapeHtml(truncateIdentifier(tgt, 44))}</td>
                      <td class="font-mono">${e.evidence_line ?? e.line_number ?? '—'}</td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#dep-edge-basis')?.addEventListener('change', (e) => {
      edgeKindFilter = e.target.value;
      loadData();
    });
    container.querySelector('#dep-search')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      render();
      const input = container.querySelector('#dep-search');
      if (input) {
        input.focus();
        input.setSelectionRange(searchQuery.length, searchQuery.length);
      }
    });
    container.querySelectorAll('[data-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const col = btn.getAttribute('data-sort');
        if (sortCol === col) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        else {
          sortCol = col;
          sortDir = 'asc';
        }
        render();
      });
    });
  }

  await loadData();
  const unsub = store.subscribe((_, changed) => {
    if (changed.includes('activeProjectId') || changed.includes('activeRunId')) {
      loadData();
    }
  });
  return () => {
    disposed = true;
    unsub();
  };
}
