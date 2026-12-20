import { escapeHtml } from '../utils/dom.js';
import { badge } from './ui.js';

export function renderDfdInspector({ selectedElement, diagram, level }) {
  if (!selectedElement) {
    return `
      <aside class="card inspector-card">
        <h2 class="card-title">DFD Element Inspector</h2>
        <p class="card-description">Click any External Entity, Process, Data Store, or Flow arrow to view inputs, outputs, and source evidence.</p>
        <div class="state-panel" style="padding:1.5rem 1rem">
          <h3>No Element Selected</h3>
          <p>Processes marked with ▾ support Level 2 drill-down.</p>
        </div>
      </aside>
    `;
  }

  const flows = diagram?.flows || [];
  const nodeMap = new Map((diagram?.nodes || []).map((n) => [n.id, n]));

  if (selectedElement.type === 'flow') {
    const f = selectedElement.item;
    const src = nodeMap.get(f.source);
    const tgt = nodeMap.get(f.target);
    const tone = f.confidence === 'confirmed' ? 'cyan' : f.confidence === 'inferred' ? 'violet' : 'warning';
    return `
      <aside class="card inspector-card">
        <div>
          ${badge(`DATA FLOW · ${(f.confidence || 'confirmed').toUpperCase()}`, tone)}
          <h2 class="card-title" style="margin-top:0.5rem">${escapeHtml(f.label)}</h2>
        </div>
        <div class="card card-compact" style="background:var(--bg-midnight)">
          <div class="kv-row"><span style="color:var(--text-muted)">Flow ID</span><span class="font-mono">${escapeHtml(f.id)}</span></div>
          <div class="kv-row"><span style="color:var(--text-muted)">From</span><span>${escapeHtml(src?.label || f.source)}</span></div>
          <div class="kv-row"><span style="color:var(--text-muted)">To</span><span>${escapeHtml(tgt?.label || f.target)}</span></div>
          <div class="kv-row"><span style="color:var(--text-muted)">Static Evidence</span><span>${escapeHtml(f.confidence || 'confirmed')}</span></div>
        </div>
      </aside>
    `;
  }

  const item = selectedElement.item;
  const inputs = flows.filter((f) => f.target === item.id);
  const outputs = flows.filter((f) => f.source === item.id);
  const tone = item.kind === 'entity' ? 'neutral' : item.kind === 'datastore' ? 'cyan' : 'blue';

  return `
    <aside class="card inspector-card">
      <div>
        <div style="display:flex;gap:0.35rem;flex-wrap:wrap;margin-bottom:0.45rem">
          ${badge(item.kind.toUpperCase(), tone)}
          ${item.code ? badge(item.code, 'violet') : ''}
        </div>
        <h2 class="card-title">${escapeHtml(item.label)}</h2>
        ${item.description ? `<p style="font-size:0.84rem;color:var(--text-secondary);margin-top:0.35rem">${escapeHtml(item.description)}</p>` : ''}
      </div>

      ${
        item.drillable && level !== 'L2'
          ? `<button type="button" class="btn btn-primary btn-sm" id="dfd-drill-btn" data-drill-id="${escapeHtml(item.id)}">Drill Down to Level 2</button>`
          : ''
      }

      <div>
        <div class="field-label" style="margin-bottom:0.35rem">Input Flows (${inputs.length})</div>
        ${
          inputs.length
            ? `<div class="list-clean">${inputs
                .map(
                  (f) => `<div class="kv-row"><span>${escapeHtml(f.label)}</span><span class="font-mono" style="font-size:0.75rem;color:var(--text-muted)">← ${escapeHtml(nodeMap.get(f.source)?.label || f.source)}</span></div>`
                )
                .join('')}</div>`
            : `<p style="font-size:0.8rem;color:var(--text-dim)">No incoming flows at this level.</p>`
        }
      </div>

      <div>
        <div class="field-label" style="margin-bottom:0.35rem">Output Flows (${outputs.length})</div>
        ${
          outputs.length
            ? `<div class="list-clean">${outputs
                .map(
                  (f) => `<div class="kv-row"><span>${escapeHtml(f.label)}</span><span class="font-mono" style="font-size:0.75rem;color:var(--text-muted)">→ ${escapeHtml(nodeMap.get(f.target)?.label || f.target)}</span></div>`
                )
                .join('')}</div>`
            : `<p style="font-size:0.8rem;color:var(--text-dim)">No outgoing flows at this level.</p>`
        }
      </div>

      ${
        item.sourceFiles?.length
          ? `
        <div>
          <div class="field-label" style="margin-bottom:0.35rem">Implementation / Source Evidence</div>
          <div class="list-clean">
            ${item.sourceFiles.map((sf) => `<code class="font-mono" style="font-size:0.75rem;color:var(--accent-cyan);word-break:break-all">${escapeHtml(sf)}</code>`).join('')}
          </div>
        </div>`
          : ''
      }

      ${
        item.endpoints?.length
          ? `
        <div>
          <div class="field-label" style="margin-bottom:0.35rem">Related API Endpoints</div>
          <div class="pill-list">
            ${item.endpoints.map((ep) => badge(ep, 'blue')).join('')}
          </div>
        </div>`
          : ''
      }
    </aside>
  `;
}
