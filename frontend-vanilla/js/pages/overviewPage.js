import { store } from '../state/store.js';
import { escapeHtml } from '../utils/dom.js';
import { formatCount, formatTimestamp } from '../utils/formatters.js';
import { badge, emptyState, errorState, skeletonCards, statusBadge } from '../components/ui.js';

export async function mountOverviewPage(container) {
  function render() {
    const {
      projects,
      loadingProjects,
      projectsError,
      activeProject,
      activeProjectId,
      health,
      healthUnreachable,
    } = store.state;

    const gatewayLabel = healthUnreachable ? 'OFFLINE' : health?.status || 'CHECKING';

    if (loadingProjects && projects.length === 0) {
      container.innerHTML = `
        <div class="page-stack">
          <div class="page-header">
            <div>
              <div class="page-eyebrow">Workspace Overview</div>
              <h1 class="page-title">CodeAtlas Intelligence</h1>
            </div>
          </div>
          ${skeletonCards(4)}
        </div>
      `;
      return;
    }

    if (projectsError && projects.length === 0) {
      container.innerHTML = `
        <div class="page-stack">
          <div class="page-header">
            <div>
              <div class="page-eyebrow">Workspace Overview</div>
              <h1 class="page-title">CodeAtlas Intelligence</h1>
            </div>
          </div>
          ${errorState({ message: projectsError, retryId: 'overview-retry-btn' })}
        </div>
      `;
      container.querySelector('#overview-retry-btn')?.addEventListener('click', () => store.refreshProjects());
      return;
    }

    if (projects.length === 0) {
      container.innerHTML = `
        <div class="page-stack">
          <div class="page-header">
            <div>
              <div class="page-eyebrow">Workspace Overview</div>
              <h1 class="page-title">CodeAtlas Intelligence</h1>
              <p class="page-subtitle">Upload a Java or Python repository archive to inspect static dependencies, cycles, impact radius, and data flows.</p>
            </div>
            <div class="page-actions">
              <span style="font-size:0.8rem;color:var(--text-muted)">Gateway:</span>
              ${statusBadge(gatewayLabel)}
              <a class="btn btn-primary" href="#/projects">Upload Repository</a>
            </div>
          </div>
          ${emptyState({
            title: 'No Repositories Analyzed Yet',
            description: 'Upload a .zip repository (up to 100 MB) in the Projects workspace to populate graphs, metrics, change impact, and downloadable reports.',
            ctaLabel: 'Go to Projects & ZIP Upload',
            ctaHref: '#/projects',
          })}
        </div>
      `;
      return;
    }

    const totalNodes = Number(activeProject?.summary_counts?.nodes ?? 0);
    const totalEdges = Number(activeProject?.summary_counts?.edges ?? 0);
    const totalCycles = Number(activeProject?.summary_counts?.cycles ?? 0);

    const langSummary = activeProject?.language_summary || {};
    const langEntries = Object.entries(langSummary)
      .filter(([k, v]) => !k.startsWith('total_') && Number(v) > 0)
      .map(([k, v]) => [k.replace(/_files$/i, ''), Number(v)]);
    const langTotal = langEntries.reduce((acc, [, v]) => acc + v, 0);

    const latestRun = activeProject?.latest_run || null;
    const recentProjects = projects.slice(0, 6);

    container.innerHTML = `
      <div class="page-stack">
        <div class="page-header">
          <div>
            <div class="page-eyebrow">Workspace Overview</div>
            <h1 class="page-title">${escapeHtml(activeProject?.name || 'CodeAtlas Intelligence')}</h1>
            <p class="page-subtitle">Live static analysis telemetry backed by Java Spring Boot, FastAPI Python AST/JavaParser, and SQLite persistence.</p>
          </div>
          <div class="page-actions">
            <a class="btn" href="#/architecture">Architecture Map</a>
            <a class="btn" href="#/data-flow">Data Flow Diagram</a>
            <a class="btn btn-primary" href="#/projects">Upload Archive</a>
          </div>
        </div>

        <div class="grid-kpi">
          <div class="card kpi-card kpi-blue">
            <div class="kpi-label"><span>Extracted Nodes</span></div>
            <div class="kpi-value">${formatCount(totalNodes)}</div>
            <div class="kpi-meta">Files, packages, classes &amp; symbols</div>
          </div>
          <div class="card kpi-card kpi-cyan">
            <div class="kpi-label"><span>Dependency Edges</span></div>
            <div class="kpi-value">${formatCount(totalEdges)}</div>
            <div class="kpi-meta">Imports, calls, inheritance &amp; depends_on</div>
          </div>
          <div class="card kpi-card ${totalCycles > 0 ? 'kpi-warning' : 'kpi-violet'}">
            <div class="kpi-label"><span>Circular Cycles</span></div>
            <div class="kpi-value">${formatCount(totalCycles)}</div>
            <div class="kpi-meta">Tarjan strongly connected components</div>
          </div>
          <div class="card kpi-card">
            <div class="kpi-label"><span>Indexed Repositories</span><span>${statusBadge(gatewayLabel)}</span></div>
            <div class="kpi-value">${formatCount(projects.length)}</div>
            <div class="kpi-meta">Persisted in SQLite workspace</div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Language Distribution</h2>
                <p class="card-description">Extracted source units in the active repository run.</p>
              </div>
            </div>
            ${
              langTotal > 0
                ? `
              <div class="dist-bar" style="margin-bottom:0.85rem">
                ${langEntries
                  .map(([lang, count], idx) => {
                    const pct = (Number(count) / langTotal) * 100;
                    const color =
                      lang.toLowerCase() === 'java'
                        ? '#3B82F6'
                        : lang.toLowerCase() === 'python'
                        ? '#22D3EE'
                        : ['#8B5CF6', '#EC4899', '#22C55E', '#F59E0B'][idx % 4];
                    return `<div style="width:${pct.toFixed(1)}%;background:${color}" title="${escapeHtml(lang)}: ${count}"></div>`;
                  })
                  .join('')}
              </div>
              <div class="list-clean">
                ${langEntries
                  .map(([lang, count]) => {
                    const pct = ((Number(count) / langTotal) * 100).toFixed(1);
                    return `
                    <div class="kv-row">
                      <span>${badge(lang.toUpperCase(), lang.toLowerCase() === 'python' ? 'cyan' : 'blue')}</span>
                      <span class="font-mono">${formatCount(count)} nodes (${pct}%)</span>
                    </div>`;
                  })
                  .join('')}
              </div>`
                : `<p style="color:var(--text-muted);font-size:0.85rem">No language breakdown reported for this project yet.</p>`
            }
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Latest Run Telemetry</h2>
                <p class="card-description">Snapshot metadata from the currently active analysis run.</p>
              </div>
              ${statusBadge(activeProject?.status || latestRun?.status || 'UNKNOWN')}
            </div>
            <div class="list-clean">
              <div class="kv-row">
                <span style="color:var(--text-muted)">Project ID</span>
                <span class="font-mono">${escapeHtml(activeProjectId || '—')}</span>
              </div>
              <div class="kv-row">
                <span style="color:var(--text-muted)">Run ID</span>
                <span class="font-mono">${escapeHtml(store.state.activeRunId || activeProject?.run_id || '—')}</span>
              </div>
              <div class="kv-row">
                <span style="color:var(--text-muted)">Created / Analyzed</span>
                <span>${escapeHtml(formatTimestamp(latestRun?.started_at || activeProject?.created_at))}</span>
              </div>
              <div class="kv-row">
                <span style="color:var(--text-muted)">Files Scanned</span>
                <span class="font-mono">${formatCount(latestRun?.file_count)}</span>
              </div>
              <div class="kv-row">
                <span style="color:var(--text-muted)">Diagnostic Warnings</span>
                <span>${badge(String(activeProject?.diagnostics?.warnings?.length ?? 0), (activeProject?.diagnostics?.warnings?.length ?? 0) > 0 ? 'warning' : 'green')}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Recent Repositories</h2>
              <p class="card-description">Select any repository to switch the active workspace context.</p>
            </div>
            <a class="btn btn-sm" href="#/projects">View All Projects</a>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Repository</th>
                  <th>Status</th>
                  <th>Languages (Files)</th>
                  <th>Project ID</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                ${recentProjects
                  .map(
                    (p) => `
                  <tr class="${p.project_id === activeProjectId ? 'is-selected' : ''}" data-select-proj="${escapeHtml(p.project_id)}" style="cursor:pointer">
                    <td style="font-weight:600;color:var(--text-primary)">${escapeHtml(p.name)}</td>
                    <td>${statusBadge(p.status)}</td>
                    <td>${
                      Object.entries(p.language_summary || {})
                        .filter(([l, cnt]) => !l.startsWith('total_') && Number(cnt) > 0)
                        .map(([l, cnt]) => {
                          const label = l.replace(/_files$/i, '');
                          return badge(`${label.toUpperCase()} (${cnt})`, label === 'python' ? 'cyan' : 'blue');
                        })
                        .join(' ') || '—'
                    }</td>
                    <td class="font-mono">${escapeHtml(p.project_id)}</td>
                    <td>${escapeHtml(formatTimestamp(p.created_at))}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-select-proj]').forEach((row) => {
      row.addEventListener('click', () => {
        store.selectProject(row.getAttribute('data-select-proj'));
      });
    });
  }

  render();
  return store.subscribe(() => render());
}
