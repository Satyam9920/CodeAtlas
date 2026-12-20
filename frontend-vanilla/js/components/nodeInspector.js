import { escapeHtml } from '../utils/dom.js';
import { getEdgeKindGranularityMeta, truncateIdentifier } from '../utils/formatters.js';
import { badge } from './ui.js';

export function renderNodeInspector({
  selectedNodeId,
  nodeDetail,
  loadingDetail,
  detailError,
  allNodes = [],
  cycleNodeIds = new Set(),
  projectId,
}) {
  if (!selectedNodeId) {
    return `
      <aside class="card inspector-card">
        <div class="card-header" style="margin-bottom:0">
          <div>
            <h2 class="card-title">Architecture Inspector</h2>
            <p class="card-description">Select any node on the canvas to inspect dependencies, source location, and related symbols.</p>
          </div>
        </div>
        <div class="state-panel" style="padding:1.5rem 1rem">
          <h3>No Node Selected</h3>
          <p>Click a package, file, class, or function node in the Architecture Map to inspect its relationships.</p>
        </div>
      </aside>
    `;
  }

  if (loadingDetail) {
    return `
      <aside class="card inspector-card">
        <h2 class="card-title">Architecture Inspector</h2>
        <div class="skeleton" style="height:24px;width:70%"></div>
        <div class="skeleton" style="height:16px;width:90%"></div>
        <div class="skeleton" style="height:80px;width:100%"></div>
      </aside>
    `;
  }

  if (detailError) {
    return `
      <aside class="card inspector-card">
        <h2 class="card-title">Architecture Inspector</h2>
        <div class="banner banner-error">${escapeHtml(detailError)}</div>
      </aside>
    `;
  }

  const node = nodeDetail?.node || allNodes.find((n) => (n.id || n.node_id) === selectedNodeId);
  if (!node) {
    return `
      <aside class="card inspector-card">
        <h2 class="card-title">Architecture Inspector</h2>
        <div class="banner banner-warning">Selected node metadata was not returned by backend.</div>
      </aside>
    `;
  }

  const nodeId = node.id || node.node_id;
  const incoming = Array.isArray(nodeDetail?.incoming_edges) ? nodeDetail.incoming_edges : [];
  const outgoing = Array.isArray(nodeDetail?.outgoing_edges) ? nodeDetail.outgoing_edges : [];
  const label = node.label || node.name || node.qualified_name || nodeId;
  const qName = node.qualified_name || node.name || label;
  const filePath = node.file_path || '—';
  const startLine = node.start_line ?? node.line_number ?? null;
  const endLine = node.end_line ?? null;
  const lineText = startLine ? (endLine && endLine !== startLine ? `Lines ${startLine}–${endLine}` : `Line ${startLine}`) : '—';
  const inCycle = cycleNodeIds.has(nodeId);

  const relatedSymbols = allNodes
    .filter((n) => (n.id || n.node_id) !== nodeId && node.file_path && n.file_path === node.file_path)
    .slice(0, 12);

  const renderEdgeRows = (edges, direction) => {
    if (!edges.length) {
      return `<p style="font-size:0.8rem;color:var(--text-dim)">None observed in active subgraph.</p>`;
    }
    return `
      <div class="list-clean">
        ${edges
          .slice(0, 25)
          .map((e) => {
            const targetId = direction === 'out' ? e.target_node_id || e.target : e.source_node_id || e.source;
            const kind = e.edge_kind || e.kind || 'depends_on';
            const meta = getEdgeKindGranularityMeta(kind);
            return `
              <button
                type="button"
                class="kv-row btn-ghost"
                data-inspect-node="${escapeHtml(targetId)}"
                style="width:100%;text-align:left;padding:0.35rem 0.45rem;border-radius:6px;border:1px solid var(--border-slate)"
              >
                <span class="font-mono truncate" style="font-size:0.76rem;color:var(--text-primary)" title="${escapeHtml(targetId)}">
                  ${escapeHtml(truncateIdentifier(targetId, 34))}
                </span>
                ${badge(kind, meta.tone)}
              </button>
            `;
          })
          .join('')}
      </div>
    `;
  };

  return `
    <aside class="card inspector-card" aria-label="Architecture node inspector">
      <div>
        <div style="display:flex;flex-wrap:wrap;gap:0.35rem;margin-bottom:0.45rem">
          ${badge(node.kind || 'node', 'blue')}
          ${badge(node.language || 'unknown', node.language === 'python' ? 'cyan' : 'violet')}
          ${inCycle ? badge('IN CYCLE', 'warning') : ''}
        </div>
        <h2 class="card-title" style="word-break:break-word">${escapeHtml(label)}</h2>
        <div class="font-mono" style="font-size:0.74rem;color:var(--text-muted);margin-top:0.25rem;word-break:break-all">
          ${escapeHtml(qName)}
        </div>
      </div>

      <div class="card card-compact" style="background:var(--bg-midnight)">
        <div class="kv-row">
          <span style="color:var(--text-muted)">File Path</span>
          <span class="font-mono truncate" style="max-width:195px" title="${escapeHtml(filePath)}">${escapeHtml(filePath)}</span>
        </div>
        <div class="kv-row">
          <span style="color:var(--text-muted)">Source Location</span>
          <span class="font-mono">${escapeHtml(lineText)}</span>
        </div>
        <div class="kv-row">
          <span style="color:var(--text-muted)">Incoming / Outgoing</span>
          <span>${incoming.length} in · ${outgoing.length} out</span>
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:0.45rem">
        <a
          class="btn btn-sm btn-primary"
          href="#/impact?projectId=${encodeURIComponent(projectId || '')}&impactNodeId=${encodeURIComponent(nodeId)}"
        >Analyze Impact</a>
        <button type="button" class="btn btn-sm" id="inspector-focus-btn">Focus Neighborhood</button>
      </div>

      <div>
        <div class="field-label" style="margin-bottom:0.35rem">Incoming Dependencies (${incoming.length})</div>
        ${renderEdgeRows(incoming, 'in')}
      </div>

      <div>
        <div class="field-label" style="margin-bottom:0.35rem">Outgoing Dependencies (${outgoing.length})</div>
        ${renderEdgeRows(outgoing, 'out')}
      </div>

      ${
        relatedSymbols.length
          ? `
        <div>
          <div class="field-label" style="margin-bottom:0.35rem">Related Symbols in File (${relatedSymbols.length})</div>
          <div class="pill-list">
            ${relatedSymbols
              .map(
                (sym) => `
              <button type="button" class="pill-btn" data-inspect-node="${escapeHtml(sym.id || sym.node_id)}" title="${escapeHtml(sym.qualified_name || sym.name || sym.id)}">
                ${escapeHtml(truncateIdentifier(sym.label || sym.name || sym.id, 24))}
              </button>
            `
              )
              .join('')}
          </div>
        </div>`
          : ''
      }
    </aside>
  `;
}
