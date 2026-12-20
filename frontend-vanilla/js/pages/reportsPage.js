import { analysisApi } from '../services/apiClient.js';
import { store } from '../state/store.js';
import { escapeHtml } from '../utils/dom.js';
import { downloadBlob, formatCount, formatTimestamp, truncateIdentifier } from '../utils/formatters.js';
import { badge, emptyState, errorState, icon, skeletonCards, toast } from '../components/ui.js';

export async function mountReportsPage(container) {
  let disposed = false;
  let activeTab = 'summary'; // 'summary' | 'catalog' | 'json'
  let reportData = null;
  let loading = false;
  let errorMsg = null;

  async function loadReport() {
    const { activeProjectId, activeRunId } = store.state;
    if (!activeProjectId) {
      reportData = null;
      render();
      return;
    }

    loading = true;
    errorMsg = null;
    render();
    try {
      reportData = await analysisApi.getJsonReport(activeProjectId, activeRunId);
      loading = false;
      render();
    } catch (err) {
      loading = false;
      errorMsg = err?.message || 'Failed to load analysis report.';
      render();
    }
  }

  async function handleExport(format) {
    const { activeProjectId, activeRunId } = store.state;
    if (!activeProjectId) return;
    try {
      const { blob, filename } = await analysisApi.downloadReport(activeProjectId, format, activeRunId);
      downloadBlob(blob, filename);
      toast.show(`Downloaded ${filename}`, 'success');
    } catch (err) {
      toast.show(err?.message || `Failed to export ${format.toUpperCase()} report.`, 'error');
    }
  }

  function render() {
    if (disposed) return;
    const { projects, activeProjectId, runs, activeRunId } = store.state;
    if (!activeProjectId && projects.length === 0) {
      container.innerHTML = emptyState({
        title: 'No Repositories Analyzed',
        description: 'Upload a repository archive first to preview and download JSON and CSV reports.',
        ctaLabel: 'Go to Projects',
        ctaHref: '#/projects',
      });
      return;
    }

    if (loading && !reportData) {
      container.innerHTML = `<div class="page-stack">${skeletonCards(4)}</div>`;
      return;
    }

    if (errorMsg) {
      container.innerHTML = errorState({ message: errorMsg, retryId: 'report-retry-btn' });
      container.querySelector('#report-retry-btn')?.addEventListener('click', loadReport);
      return;
    }

    const summary = reportData?.summary || {};
    const nodes = reportData?.nodes || reportData?.top_nodes || [];
    const edges = reportData?.edges || [];
    const warnings = reportData?.diagnostics?.warnings || [];

    container.innerHTML = `
      <div class="page-stack">
        <div class="page-header">
          <div>
            <div class="page-eyebrow">Audit &amp; Export</div>
            <h1 class="page-title">Reports &amp; Exports</h1>
            <p class="page-subtitle">Inspect persistent static analysis snapshots and download portable CSV or structured JSON artifacts.</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn" id="export-csv-btn">${icon('download')} Export CSV</button>
            <button type="button" class="btn btn-primary" id="export-json-btn">${icon('download')} Export JSON</button>
          </div>
        </div>

        <div class="card card-compact">
          <div class="toolbar">
            <div class="field" style="min-width:220px">
              <label class="field-label" for="report-project-select">Project</label>
              <select id="report-project-select" class="select">
                ${projects
                  .map(
                    (p) =>
                      `<option value="${escapeHtml(p.project_id)}" ${p.project_id === activeProjectId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            ${
              runs.length
                ? `
              <div class="field" style="min-width:220px">
                <label class="field-label" for="report-run-select">Analysis Run</label>
                <select id="report-run-select" class="select">
                  ${runs
                    .map(
                      (r, idx) =>
                        `<option value="${escapeHtml(r.run_id)}" ${r.run_id === activeRunId ? 'selected' : ''}>Run #${runs.length - idx} (${escapeHtml(r.status)})</option>`
                    )
                    .join('')}
                </select>
              </div>`
                : ''
            }
          </div>
        </div>

        <div class="grid-kpi">
          <div class="card kpi-card kpi-blue">
            <div class="kpi-label">Nodes in Report</div>
            <div class="kpi-value">${formatCount(summary.total_nodes ?? summary.node_count ?? nodes.length)}</div>
            <div class="kpi-meta">Persisted symbols &amp; files</div>
          </div>
          <div class="card kpi-card kpi-cyan">
            <div class="kpi-label">Edges in Report</div>
            <div class="kpi-value">${formatCount(summary.total_edges ?? summary.edge_count ?? edges.length)}</div>
            <div class="kpi-meta">Normalized dependency links</div>
          </div>
          <div class="card kpi-card kpi-warning">
            <div class="kpi-label">Cycles Recorded</div>
            <div class="kpi-value">${formatCount(summary.total_cycles ?? summary.cycle_count ?? reportData?.cycles?.length ?? 0)}</div>
            <div class="kpi-meta">Tarjan SCC cycles</div>
          </div>
          <div class="card kpi-card">
            <div class="kpi-label">Created Timestamp</div>
            <div class="kpi-value" style="font-size:1.05rem">${escapeHtml(formatTimestamp(reportData?.generated_at || reportData?.created_at))}</div>
            <div class="kpi-meta">Backend run snapshot</div>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem">
          <div class="tabs" role="tablist">
            <button type="button" class="tab-btn ${activeTab === 'summary' ? 'is-active' : ''}" data-rep-tab="summary">Summary</button>
            <button type="button" class="tab-btn ${activeTab === 'catalog' ? 'is-active' : ''}" data-rep-tab="catalog">Nodes &amp; Edges</button>
            <button type="button" class="tab-btn ${activeTab === 'json' ? 'is-active' : ''}" data-rep-tab="json">Raw JSON</button>
          </div>
          ${
            activeTab === 'json'
              ? `<button type="button" class="btn btn-sm" id="copy-raw-json-btn">Copy JSON</button>`
              : ''
          }
        </div>

        ${
          activeTab === 'summary'
            ? `
          <div class="card">
            <div class="card-header"><h2 class="card-title">Top Analyzed Nodes (up to 15)</h2></div>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Node</th><th>Kind</th><th>Language</th><th>File</th></tr></thead>
                <tbody>
                  ${nodes
                    .slice(0, 15)
                    .map(
                      (n) => `
                    <tr>
                      <td class="font-mono">${escapeHtml(truncateIdentifier(n.qualified_name || n.name || n.label || n.id || n.node_id, 46))}</td>
                      <td>${badge(n.kind || n.node_kind || 'node', 'neutral')}</td>
                      <td>${badge(n.language || '—', n.language === 'python' ? 'cyan' : 'blue')}</td>
                      <td class="font-mono">${escapeHtml(truncateIdentifier(n.file_path || '—', 38))}</td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
            ${
              warnings.length
                ? `<div class="banner banner-warning" style="margin-top:1rem">
                    <div>
                      <strong>Diagnostic Warnings (${warnings.length})</strong>
                      <ul style="margin:0.35rem 0 0 1rem;padding:0;font-size:0.8rem">
                        ${warnings
                          .map((w) => {
                            const txt =
                              typeof w === 'string'
                                ? w
                                : `${w.message || w.code || 'Warning'}${w.file_path ? ` (${w.file_path})` : ''}`;
                            return `<li>${escapeHtml(txt)}</li>`;
                          })
                          .join('')}
                      </ul>
                    </div>
                  </div>`
                : ''
            }
          </div>`
            : activeTab === 'catalog'
            ? `
          <div class="grid-2">
            <div class="card">
              <div class="card-header"><h2 class="card-title">Nodes Sample (${Math.min(25, nodes.length)} of ${nodes.length})</h2></div>
              <div class="table-wrap">
                <table class="data-table">
                  <thead><tr><th>Label</th><th>Kind</th></tr></thead>
                  <tbody>
                    ${nodes
                      .slice(0, 25)
                      .map((n) => `<tr><td class="font-mono">${escapeHtml(truncateIdentifier(n.name || n.label || n.qualified_name || n.id || n.node_id, 34))}</td><td>${badge(n.kind || 'node', 'blue')}</td></tr>`)
                      .join('')}
                  </tbody>
                </table>
              </div>
            </div>
            <div class="card">
              <div class="card-header"><h2 class="card-title">Edges Sample (${Math.min(25, edges.length)} of ${edges.length})</h2></div>
              <div class="table-wrap">
                <table class="data-table">
                  <thead><tr><th>Source → Target</th><th>Kind</th></tr></thead>
                  <tbody>
                    ${edges
                      .slice(0, 25)
                      .map(
                        (e) =>
                          `<tr><td class="font-mono">${escapeHtml(truncateIdentifier(e.source || e.source_node_id, 18))} → ${escapeHtml(truncateIdentifier(e.target || e.target_node_id, 18))}</td><td>${badge(e.kind || e.edge_kind || 'depends_on', 'cyan')}</td></tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>
            </div>
          </div>`
            : `
          <div class="card">
            <div class="card-header"><h2 class="card-title">Raw JSON Payload</h2></div>
            <pre class="code-block">${escapeHtml(JSON.stringify(reportData, null, 2))}</pre>
          </div>`
        }
      </div>
    `;

    container.querySelector('#report-retry-btn')?.addEventListener('click', loadReport);
    container.querySelector('#export-csv-btn')?.addEventListener('click', () => handleExport('csv'));
    container.querySelector('#export-json-btn')?.addEventListener('click', () => handleExport('json'));
    container.querySelector('#report-project-select')?.addEventListener('change', (e) => {
      store.selectProject(e.target.value);
    });
    container.querySelector('#report-run-select')?.addEventListener('change', (e) => {
      store.setActiveRunId(e.target.value);
    });
    container.querySelectorAll('[data-rep-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.getAttribute('data-rep-tab');
        render();
      });
    });
    container.querySelector('#copy-raw-json-btn')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify(reportData, null, 2));
        toast.show('Copied report JSON to clipboard.', 'success');
      } catch {
        toast.show('Clipboard write permission denied.', 'error');
      }
    });
  }

  await loadReport();
  const unsub = store.subscribe((_, changed) => {
    if (changed.includes('activeProjectId') || changed.includes('activeRunId')) {
      loadReport();
    }
  });
  return () => {
    disposed = true;
    unsub();
  };
}
