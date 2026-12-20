import { escapeHtml } from '../utils/dom.js';
import { truncateIdentifier } from '../utils/formatters.js';

function clipText(str, maxLen) {
  if (!str) return '';
  if (str.length <= maxLen) return str;
  return `${str.slice(0, maxLen - 1)}…`;
}

const FLOW_STYLES = {
  confirmed: { color: '#22D3EE', dash: '', label: 'Confirmed Flow' },
  inferred: { color: '#8B5CF6', dash: '6 4', label: 'Statically Inferred' },
  unresolved: { color: '#F59E0B', dash: '2 4', label: 'Unresolved Boundary' },
};

export class DfdSvgCanvas {
  constructor(containerEl, handlers = {}) {
    this.containerEl = containerEl;
    this.handlers = handlers;
    this.diagram = null;
    this.selectedElement = null;
    this.searchQuery = '';
    this.zoom = 1;
    this.panX = 20;
    this.panY = 20;
    this._dragging = false;
    this._cleanupWindowListeners = null;
  }

  setData({ diagram, selectedElement = null, searchQuery = '', preserveTransform = false }) {
    this.diagram = diagram;
    this.selectedElement = selectedElement;
    this.searchQuery = searchQuery.trim().toLowerCase();
    this.render();
    if (!preserveTransform) {
      this.fitToView(true);
    }
  }

  getBounds() {
    const nodes = this.diagram?.nodes || [];
    if (!nodes.length) return { minX: 0, minY: 0, width: 920, height: 480 };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
      const nx = n.x || 0;
      const ny = n.y || 0;
      minX = Math.min(minX, nx);
      minY = Math.min(minY, ny);
      maxX = Math.max(maxX, nx + 228);
      maxY = Math.max(maxY, ny + 82);
    }
    const pad = 36;
    return {
      minX: minX - pad,
      minY: minY - pad,
      width: Math.max(320, maxX - minX + pad * 2),
      height: Math.max(220, maxY - minY + pad * 2),
    };
  }

  fitToView(shouldRender = true) {
    const bounds = this.getBounds();
    const viewport = this.containerEl.querySelector('#dfd-viewport') || this.containerEl;
    const rect = viewport.getBoundingClientRect();
    const viewW = Math.max(480, rect.width || 920);
    const viewH = Math.max(460, rect.height || 520);
    this.zoom = Math.max(0.35, Math.min(1.15, Math.min(viewW / bounds.width, viewH / bounds.height) * 0.94));
    this.panX = (viewW - bounds.width * this.zoom) / 2 - bounds.minX * this.zoom;
    this.panY = (viewH - bounds.height * this.zoom) / 2 - bounds.minY * this.zoom;
    if (shouldRender) this.applyTransform();
  }

  zoomBy(factor) {
    this.zoom = Math.max(0.3, Math.min(2.4, this.zoom * factor));
    this.applyTransform();
  }

  applyTransform() {
    const g = this.containerEl.querySelector('#dfd-viewport-group');
    if (g) {
      g.setAttribute('transform', `translate(${this.panX.toFixed(1)}, ${this.panY.toFixed(1)}) scale(${this.zoom.toFixed(3)})`);
    }
    const readout = this.containerEl.querySelector('[data-dfd-zoom]');
    if (readout) readout.textContent = `${Math.round(this.zoom * 100)}%`;
  }

  getSvgMarkup() {
    const svg = this.containerEl.querySelector('#dfd-svg');
    if (!svg) return '';
    return new XMLSerializer().serializeToString(svg);
  }

  render() {
    const nodes = this.diagram?.nodes || [];
    const flows = this.diagram?.flows || [];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    const W = 228;
    const H = 76;

    const flowsHtml = flows
      .map((flow) => {
        const s = nodeMap.get(flow.source);
        const t = nodeMap.get(flow.target);
        if (!s || !t) return '';
        const style = FLOW_STYLES[flow.confidence] || FLOW_STYLES.confirmed;
        const sx = s.x + W / 2;
        const sy = s.y + H / 2;
        const tx = t.x + W / 2;
        const ty = t.y + H / 2;
        const dx = tx - sx;
        const dy = ty - sy;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / dist;
        const uy = dy / dist;

        const x1 = sx + ux * (Math.abs(ux) > Math.abs(uy) ? W / 2 : H / 2);
        const y1 = sy + uy * (Math.abs(ux) > Math.abs(uy) ? H / 2 : H / 2);
        const x2 = tx - ux * (Math.abs(ux) > Math.abs(uy) ? W / 2 + 6 : H / 2 + 6);
        const y2 = ty - uy * (Math.abs(ux) > Math.abs(uy) ? H / 2 : H / 2 + 6);

        const curveOffset = Math.abs(dx) > 420 ? -52 : sx === tx || sy === ty ? 0 : 24;
        const mx = (x1 + x2) / 2 - uy * curveOffset;
        const my = (y1 + y2) / 2 + ux * curveOffset;
        const isSel = this.selectedElement?.type === 'flow' && this.selectedElement.item.id === flow.id;
        const dimmed =
          this.searchQuery &&
          !(flow.label || '').toLowerCase().includes(this.searchQuery) &&
          !(s.label || '').toLowerCase().includes(this.searchQuery) &&
          !(t.label || '').toLowerCase().includes(this.searchQuery);

        return `
          <g class="dfd-flow" data-flow-id="${escapeHtml(flow.id)}" style="cursor:pointer" opacity="${dimmed ? '0.28' : '1'}">
            <path
              d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}"
              fill="none"
              stroke="${isSel ? '#F1F5F9' : style.color}"
              stroke-width="${isSel ? '2.6' : '1.9'}"
              ${style.dash ? `stroke-dasharray="${style.dash}"` : ''}
              marker-end="url(#dfd-arrow-${escapeHtml(flow.confidence || 'confirmed')})"
            />
            <rect
              x="${(mx - 68).toFixed(1)}"
              y="${(my - 10).toFixed(1)}"
              width="136"
              height="18"
              rx="4"
              fill="#080D1A"
              stroke="${style.color}"
              stroke-opacity="0.6"
              stroke-width="1"
            />
            <text
              x="${mx.toFixed(1)}"
              y="${(my + 3).toFixed(1)}"
              fill="#F1F5F9"
              font-size="9.5"
              font-weight="600"
              text-anchor="middle"
              font-family="Inter, sans-serif"
            >${escapeHtml(clipText(flow.label, 24))}</text>
          </g>
        `;
      })
      .join('');

    const nodesHtml = nodes
      .map((node) => {
        const isSel = this.selectedElement?.type === 'node' && this.selectedElement.item.id === node.id;
        const matchesSearch =
          !this.searchQuery ||
          (node.label || '').toLowerCase().includes(this.searchQuery) ||
          (node.description || '').toLowerCase().includes(this.searchQuery);
        const x = node.x;
        const y = node.y;

        let shapeHtml = '';
        if (node.kind === 'entity') {
          shapeHtml = `
            <rect x="${x}" y="${y}" width="${W}" height="${H}" rx="4" fill="#18142E" stroke="${isSel ? '#F1F5F9' : '#EC4899'}" stroke-width="${isSel ? '2.4' : '1.6'}"/>
            <text x="${x + 12}" y="${y + 20}" fill="#F9A8D4" font-size="9.5" font-weight="700" font-family="JetBrains Mono, monospace">EXTERNAL ENTITY</text>
          `;
        } else if (node.kind === 'datastore') {
          shapeHtml = `
            <rect x="${x}" y="${y}" width="${W}" height="${H}" fill="#0D2234" stroke="none"/>
            <line x1="${x}" y1="${y}" x2="${x + W}" y2="${y}" stroke="${isSel ? '#F1F5F9' : '#22D3EE'}" stroke-width="2"/>
            <line x1="${x}" y1="${y + H}" x2="${x + W}" y2="${y + H}" stroke="${isSel ? '#F1F5F9' : '#22D3EE'}" stroke-width="2"/>
            <line x1="${x + 36}" y1="${y}" x2="${x + 36}" y2="${y + H}" stroke="#22D3EE" stroke-opacity="0.5" stroke-width="1.3"/>
            <text x="${x + 18}" y="${y + 41}" fill="#22D3EE" font-size="11" font-weight="700" text-anchor="middle" font-family="JetBrains Mono, monospace">${escapeHtml(node.code || 'D')}</text>
            <text x="${x + 46}" y="${y + 21}" fill="#67E8F9" font-size="9" font-weight="700" font-family="JetBrains Mono, monospace">DATA STORE</text>
          `;
        } else {
          shapeHtml = `
            <rect x="${x}" y="${y}" width="${W}" height="${H}" rx="12" fill="#111C36" stroke="${isSel ? '#F1F5F9' : '#3B82F6'}" stroke-width="${isSel ? '2.4' : '1.7'}"/>
            <rect x="${x}" y="${y}" width="${W}" height="22" rx="10" fill="rgba(59, 130, 246, 0.2)"/>
            <text x="${x + 12}" y="${y + 15}" fill="#93C5FD" font-size="10" font-weight="700" font-family="JetBrains Mono, monospace">${escapeHtml(node.code || 'P')} · PROCESS${node.drillable ? ' ▾' : ''}</text>
          `;
        }

        const labelX = node.kind === 'datastore' ? x + 46 : x + 12;
        const labelMax = node.kind === 'datastore' ? 23 : 28;

        return `
          <g class="dfd-node" data-dfd-node-id="${escapeHtml(node.id)}" style="cursor:pointer" opacity="${matchesSearch ? '1' : '0.28'}">
            ${shapeHtml}
            <text x="${labelX}" y="${y + 44}" fill="#F1F5F9" font-size="11.5" font-weight="600" font-family="Inter, sans-serif">
              ${escapeHtml(clipText(node.label, labelMax + 2))}
            </text>
            <text x="${labelX}" y="${y + 60}" fill="#94A3B8" font-size="9.5" font-family="Inter, sans-serif">
              ${escapeHtml(clipText(node.description || '', labelMax + 8))}
            </text>
          </g>
        `;
      })
      .join('');

    this.containerEl.innerHTML = `
      <div class="canvas-viewport" id="dfd-viewport">
        <svg class="canvas-svg" id="dfd-svg" xmlns="http://www.w3.org/2000/svg" width="100%" height="520" aria-label="CodeAtlas Data Flow Diagram">
          <defs>
            ${Object.entries(FLOW_STYLES)
              .map(
                ([k, s]) => `
              <marker id="dfd-arrow-${k}" markerWidth="9" markerHeight="7" refX="8" refY="3.5" orient="auto">
                <polygon points="0 0, 9 3.5, 0 7" fill="${s.color}" />
              </marker>`
              )
              .join('')}
          </defs>
          <g id="dfd-viewport-group" transform="translate(${this.panX.toFixed(1)}, ${this.panY.toFixed(1)}) scale(${this.zoom.toFixed(3)})">
            ${flowsHtml}
            ${nodesHtml}
          </g>
        </svg>
      </div>
    `;

    this.bindEvents(nodes, flows);
    this.applyTransform();
  }

  bindEvents(nodes, flows) {
    if (this._cleanupWindowListeners) {
      this._cleanupWindowListeners();
      this._cleanupWindowListeners = null;
    }

    const viewport = this.containerEl.querySelector('#dfd-viewport');
    if (!viewport) return;
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const flowMap = new Map(flows.map((f) => [f.id, f]));

    let startX = 0;
    let startY = 0;
    let basePanX = this.panX;
    let basePanY = this.panY;

    viewport.addEventListener('mousedown', (e) => {
      if (e.target.closest('.dfd-node') || e.target.closest('.dfd-flow')) return;
      this._dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      basePanX = this.panX;
      basePanY = this.panY;
      viewport.classList.add('is-panning');
    });

    const onMouseMove = (e) => {
      if (!this._dragging) return;
      this.panX = basePanX + (e.clientX - startX);
      this.panY = basePanY + (e.clientY - startY);
      this.applyTransform();
    };

    const onMouseUp = () => {
      this._dragging = false;
      viewport.classList.remove('is-panning');
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    this._cleanupWindowListeners = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    viewport.querySelectorAll('.dfd-node').forEach((el) => {
      const id = el.getAttribute('data-dfd-node-id');
      const node = nodeMap.get(id);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handlers.onSelect?.({ type: 'node', item: node });
      });
      el.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (node?.drillable) {
          this.handlers.onDrillDown?.(node.id);
        }
      });
    });

    viewport.querySelectorAll('.dfd-flow').forEach((el) => {
      const id = el.getAttribute('data-flow-id');
      const flow = flowMap.get(id);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handlers.onSelect?.({ type: 'flow', item: flow });
      });
    });
  }
}
