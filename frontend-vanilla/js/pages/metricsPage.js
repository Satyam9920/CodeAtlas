import { analysisApi } from '../services/apiClient.js';
import { store } from '../state/store.js';
import { escapeHtml } from '../utils/dom.js';
import { formatCount, truncateIdentifier } from '../utils/formatters.js';
import { badge, emptyState, errorState, skeletonCards } from '../components/ui.js';

function renderDistributionCard(title, countsMap) {
  const entries = Object.entries(countsMap || {});
  const total = entries.reduce((acc, [, v]) => acc + Number(v), 0);
  const palette = ['#3B82F6', '#22D3EE', '#8B5CF6', '#EC4899', '#22C55E', '#F59E0B'];

  return `
    <div class="card">
      <div class="card-header" style="margin-bottom:0.65rem">
        <h3 class="card-title" style="font-size:0.94rem">${escapeHtml(title)}</h3>
      </div>
      ${
        total > 0
          ? `
        <div class="dist-bar" style="margin-bottom:0.75rem">
          ${entries
            .map(([k, v], idx) => `<div style="width:${((Number(v) / total) * 100).toFixed(1)}%;background:${palette[idx % palette.length]}" title="${escapeHtml(k)}: ${v}"></div>`)
            .join('')}
        </div>
        <div class="list-clean">
          ${entries
            .map(
              ([k, v]) => `
            <div class="kv-row">
              <span>${escapeHtml(k)}</span>
              <span class="font-mono">${formatCount(v)} (${((Number(v) / total) * 100).toFixed(0)}%)</span>
            </div>`
            )
            .join('')}
        </div>`
          : `<p style="font-size:0.82rem;color:var(--text-muted)">No measurements available.</p>`
      }
    </div>
  `;
}

export async function mountMetricsPage(container) {
  let disposed = false;
  let edgeBasis = 'depends_on';
  let sortBy = 'total_degree';
  let searchQuery = '';
  let langFilter = 'all';
  let kindFilter = 'all';
  let cycleOnly = false;

  let metricsData = null;
  let loading = false;
  let errorMsg = null;

  async function loadMetrics() {
    const { activeProjectId, activeRunId } = store.state;
    if (!activeProjectId) {
      metricsData = null;
      render();
      return;
    }

    loading = true;
    errorMsg = null;
    render();
    try {
      metricsData = await analysisApi.getMetrics(activeProjectId, {
        runId: activeRunId,
        edgeKind: edgeBasis,
        sortBy,
        limit: 250,
      });
      loading = false;
      render();
    } catch (err) {
      loading = false;
      errorMsg = err?.message || 'Failed to load code metrics.';
      render();
    }
  }

  function render() {
    if (disposed) return;
    const { activeProjectId, projects } = store.state;
    if (!activeProjectId && projects.length === 0) {
      container.innerHTML = emptyState({
        title: 'No Repositories Analyzed',
        description: 'Upload a repository archive to inspect coupling fan-in/fan-out scores and complexity metrics.',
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
      container.innerHTML = errorState({ message: errorMsg, retryId: 'metrics-retry-btn' });
      container.querySelector('#metrics-retry-btn')?.addEventListener('click', loadMetrics);
      return;
    }

    const rawNodes = metricsData?.node_metrics || [];
    const cycles = metricsData?.cycles || [];
    const cycleSet = new Set();
    for (const c of cycles) {
      for (const nid of c.members || c.node_ids || []) cycleSet.add(nid);
    }

    const kindCounts = {};
    const langCounts = {};
    let maxFanIn = 0;
    let maxFanOut = 0;

    for (const nm of rawNodes) {
      const k = nm.kind || nm.node_kind || 'unknown';
      const l = nm.language || 'unknown';
      kindCounts[k] = (kindCounts[k] || 0) + 1;
      langCounts[l] = (langCounts[l] || 0) + 1;
      maxFanIn = Math.max(maxFanIn, Number(nm.in_degree ?? nm.fan_in ?? 0));
      maxFanOut = Math.max(maxFanOut, Number(nm.out_degree ?? nm.fan_out ?? 0));
    }

    const q = searchQuery.trim().toLowerCase();
    const filtered = rawNodes
      .filter((nm) => {
        if (langFilter !== 'all' && String(nm.language || '').toLowerCase() !== langFilter) return false;
        if (kindFilter !== 'all' && String(nm.kind || nm.node_kind || '').toLowerCase() !== kindFilter) return false;
        if (cycleOnly && !nm.in_cycle && !cycleSet.has(nm.node_id)) return false;
        if (q) {
          const text = `${nm.label || ''} ${nm.qualified_name || ''} ${nm.node_id || ''}`.toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      })
      .slice(0, 200);

    const uniqueKinds = Array.from(new Set(rawNodes.map((n) => (n.kind || n.node_kind || '').toLowerCase()).filter(Boolean)));

    container.innerHTML = `
      <div class="page-stack">
        <div class="page-header">
          <div>
            <div class="page-eyebrow">Coupling &amp; Structural Telemetry</div>
            <h1 class="page-title">Code Metrics</h1>
            <p class="page-subtitle">Per-node fan-in, fan-out, total degree, and structural participation scored against real parsed dependency graphs.</p>
          </div>
        </div>

        ${
          metricsData?.caveat
            ? `<div class="banner banner-info"><span><strong>Metric Basis Caveat:</strong> ${escapeHtml(metricsData.caveat)}</span></div>`
            : ''
        }

        <div class="grid-kpi">
          <div class="card kpi-card kpi-blue">
            <div class="kpi-label">Evaluated Nodes</div>
            <div class="kpi-value">${formatCount(metricsData?.summary?.total_nodes ?? metricsData?.summary?.node_count ?? rawNodes.length)}</div>
            <div class="kpi-meta">Nodes scored in run</div>
          </div>
          <div class="card kpi-card kpi-cyan">
            <div class="kpi-label">Total Basis Edges</div>
            <div class="kpi-value">${formatCount(metricsData?.summary?.total_edges ?? metricsData?.summary?.edge_count ?? 0)}</div>
            <div class="kpi-meta">Relationship basis: ${escapeHtml(edgeBasis)}</div>
          </div>
          <div class="card kpi-card ${cycleSet.size > 0 ? 'kpi-warning' : 'kpi-green'}">
            <div class="kpi-label">Cycle Members</div>
            <div class="kpi-value">${formatCount(cycleSet.size)}</div>
            <div class="kpi-meta">Nodes in circular SCCs</div>
          </div>
          <div class="card kpi-card kpi-violet">
            <div class="kpi-label">Peak Fan-In / Fan-Out</div>
            <div class="kpi-value">${maxFanIn} / ${maxFanOut}</div>
            <div class="kpi-meta">Max incoming &amp; outgoing links</div>
          </div>
        </div>

        <div class="grid-3">
          ${renderDistributionCard('Node Kinds', kindCounts)}
          ${renderDistributionCard('Languages', langCounts)}
          ${renderDistributionCard('Cycle Participation', {
            'In Cycle (SCC)': cycleSet.size,
            Acyclic: Math.max(0, rawNodes.length - cycleSet.size),
          })}
        </div>

        <div class="card card-compact">
          <div class="toolbar">
            <div class="field" style="flex:1;min-width:170px">
              <label class="field-label" for="metrics-search">Search Symbol</label>
              <input id="metrics-search" class="input" type="search" value="${escapeHtml(searchQuery)}" placeholder="Filter symbol or file..." />
            </div>
            <div class="field">
              <label class="field-label" for="metrics-basis">Edge Basis</label>
              <select id="metrics-basis" class="select">
                ${['depends_on', 'imports', 'calls', 'inherits', 'implements']
                  .map((b) => `<option value="${b}" ${edgeBasis === b ? 'selected' : ''}>${b}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="metrics-sort">Sort By</label>
              <select id="metrics-sort" class="select">
                <option value="total_degree" ${sortBy === 'total_degree' ? 'selected' : ''}>Total Degree</option>
                <option value="in_degree" ${sortBy === 'in_degree' ? 'selected' : ''}>In-Degree (Fan-In)</option>
                <option value="out_degree" ${sortBy === 'out_degree' ? 'selected' : ''}>Out-Degree (Fan-Out)</option>
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="metrics-lang">Language</label>
              <select id="metrics-lang" class="select">
                <option value="all" ${langFilter === 'all' ? 'selected' : ''}>All</option>
                <option value="java" ${langFilter === 'java' ? 'selected' : ''}>Java</option>
                <option value="python" ${langFilter === 'python' ? 'selected' : ''}>Python</option>
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="metrics-kind">Kind</label>
              <select id="metrics-kind" class="select">
                <option value="all" ${kindFilter === 'all' ? 'selected' : ''}>All Kinds</option>
                ${uniqueKinds.map((k) => `<option value="${escapeHtml(k)}" ${kindFilter === k ? 'selected' : ''}>${escapeHtml(k)}</option>`).join('')}
              </select>
            </div>
            <label style="display:inline-flex;align-items:center;gap:0.4rem;padding-bottom:0.45rem;cursor:pointer">
              <input id="metrics-cycle-only" type="checkbox" ${cycleOnly ? 'checked' : ''} />
              <span>Cycle Members Only</span>
            </label>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Node Coupling Matrix (${filtered.length})</h2>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Symbol / File</th>
                  <th>Kind</th>
                  <th>Language</th>
                  <th>Fan-In</th>
                  <th>Fan-Out</th>
                  <th>Total</th>
                  <th>Cycle</th>
                  <th>Inspect</th>
                </tr>
              </thead>
              <tbody>
                ${filtered
                  .map((nm) => {
                    const inCyc = Boolean(nm.in_cycle || cycleSet.has(nm.node_id));
                    const inDeg = nm.in_degree ?? nm.fan_in ?? 0;
                    const outDeg = nm.out_degree ?? nm.fan_out ?? 0;
                    const totDeg = nm.total_degree ?? Number(inDeg) + Number(outDeg);
                    const display = nm.name || nm.qualified_name || nm.label || nm.node_id;
                    return `
                    <tr>
                      <td class="font-mono" title="${escapeHtml(display)}">${escapeHtml(truncateIdentifier(display, 44))}</td>
                      <td>${badge(nm.kind || nm.node_kind || 'node', 'neutral')}</td>
                      <td>${badge(nm.language || '—', nm.language === 'python' ? 'cyan' : 'blue')}</td>
                      <td class="font-mono">${formatCount(inDeg)}</td>
                      <td class="font-mono">${formatCount(outDeg)}</td>
                      <td class="font-mono" style="font-weight:700;color:var(--text-primary)">${formatCount(totDeg)}</td>
                      <td>${inCyc ? badge('CYCLE', 'warning') : '—'}</td>
                      <td>
                        <div style="display:flex;gap:0.35rem">
                          <a class="btn btn-sm" href="#/architecture?nodeId=${encodeURIComponent(nm.node_id)}">Map</a>
                          <a class="btn btn-sm" href="#/impact?impactNodeId=${encodeURIComponent(nm.node_id)}">Impact</a>
                        </div>
                      </td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#metrics-retry-btn')?.addEventListener('click', loadMetrics);
    container.querySelector('#metrics-basis')?.addEventListener('change', (e) => {
      edgeBasis = e.target.value;
      loadMetrics();
    });
    container.querySelector('#metrics-sort')?.addEventListener('change', (e) => {
      sortBy = e.target.value;
      loadMetrics();
    });
    container.querySelector('#metrics-lang')?.addEventListener('change', (e) => {
      langFilter = e.target.value;
      render();
    });
    container.querySelector('#metrics-kind')?.addEventListener('change', (e) => {
      kindFilter = e.target.value;
      render();
    });
    container.querySelector('#metrics-cycle-only')?.addEventListener('change', (e) => {
      cycleOnly = e.target.checked;
      render();
    });
    container.querySelector('#metrics-search')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      render();
      const input = container.querySelector('#metrics-search');
      if (input) {
        input.focus();
        input.setSelectionRange(searchQuery.length, searchQuery.length);
      }
    });
  }

  await loadMetrics();
  const unsub = store.subscribe((_, changed) => {
    if (changed.includes('activeProjectId') || changed.includes('activeRunId')) {
      loadMetrics();
    }
  });
  return () => {
    disposed = true;
    unsub();
  };
}
