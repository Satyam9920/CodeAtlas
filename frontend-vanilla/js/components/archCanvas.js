import { escapeHtml } from '../utils/dom.js';
import { truncateIdentifier } from '../utils/formatters.js';

const EDGE_COLORS = {
  depends_on: '#3B82F6',
  imports: '#22D3EE',
  calls: '#8B5CF6',
  inherits: '#F59E0B',
  implements: '#22C55E',
  aggregated: '#94A3B8',
  cycle: '#EC4899',
};

function getNodeVisualStyle(node, { isSelected, isHighlighted, isImpactTarget, isImpacted }) {
  const lang = node.language || 'unknown';
  let fill = '#131D36';
  let stroke = '#334875';
  let accent = '#8B5CF6';

  if (lang === 'java') {
    fill = '#101D38';
    stroke = '#3B82F6';
    accent = '#3B82F6';
  } else if (lang === 'python') {
    fill = '#0E2036';
    stroke = '#22D3EE';
    accent = '#22D3EE';
  } else if (node.kind === 'package' || node.kind === 'module') {
    accent = '#EC4899';
    stroke = '#8B5CF6';
  }

  if (node.inCycle) {
    stroke = '#F59E0B';
  }
  if (isImpacted) {
    stroke = '#8B5CF6';
    fill = '#1C163B';
  }
  if (isImpactTarget) {
    stroke = '#EC4899';
    fill = '#2D142C';
  }
  if (isSelected) {
    stroke = '#F1F5F9';
    fill = '#1B2D54';
  } else if (isHighlighted) {
    stroke = '#22D3EE';
  }

  return { fill, stroke, accent };
}

export class ArchitectureSvgCanvas {
  constructor(containerEl, handlers = {}) {
    this.containerEl = containerEl;
    this.handlers = handlers;
    this.model = null;
    this.layout = null;
    this.selectedNodeId = null;
    this.searchQuery = '';
    this.highlightCycles = false;
    this.impactTargetId = null;
    this.impactedNodeIds = new Set();

    this.panX = 0;
    this.panY = 0;
    this.zoom = 1;
    this._dragging = false;
    this._dragMoved = false;
    this._startClientX = 0;
    this._startClientY = 0;
    this._startPanX = 0;
    this._startPanY = 0;
    this._cleanupWindowListeners = null;
  }

  setData({
    model,
    layout,
    selectedNodeId = null,
    searchQuery = '',
    highlightCycles = false,
    impactTargetId = null,
    impactedNodeIds = new Set(),
    preserveTransform = false,
  }) {
    this.model = model;
    this.layout = layout;
    this.selectedNodeId = selectedNodeId;
    this.searchQuery = searchQuery.trim().toLowerCase();
    this.highlightCycles = highlightCycles;
    this.impactTargetId = impactTargetId;
    this.impactedNodeIds = impactedNodeIds;

    this.render();
    if (!preserveTransform) {
      this.fitToView(true);
    }
  }

  getContentBounds() {
    if (!this.layout) return { minX: 0, minY: 0, width: 960, height: 540 };
    const { positions, groupBoxes } = this.layout;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const box of groupBoxes || []) {
      minX = Math.min(minX, box.x);
      minY = Math.min(minY, box.y);
      maxX = Math.max(maxX, box.x + box.w);
      maxY = Math.max(maxY, box.y + box.h);
    }
    for (const pos of positions?.values() || []) {
      minX = Math.min(minX, pos.x - pos.w / 2);
      minY = Math.min(minY, pos.y - pos.h / 2);
      maxX = Math.max(maxX, pos.x + pos.w / 2);
      maxY = Math.max(maxY, pos.y + pos.h / 2);
    }

    if (!Number.isFinite(minX)) {
      return { minX: 0, minY: 0, width: this.layout.width || 960, height: this.layout.height || 540 };
    }
    const pad = 28;
    return {
      minX: minX - pad,
      minY: minY - pad,
      width: Math.max(200, maxX - minX + pad * 2),
      height: Math.max(160, maxY - minY + pad * 2),
    };
  }

  fitToView(shouldRender = true) {
    if (!this.layout) return;
    const viewport = this.containerEl.querySelector('#arch-viewport') || this.containerEl;
    const rect = viewport.getBoundingClientRect();
    const viewW = Math.max(480, rect.width || 960);
    const viewH = Math.max(460, rect.height || 540);
    const bounds = this.getContentBounds();
    const scaleX = viewW / bounds.width;
    const scaleY = viewH / bounds.height;
    this.zoom = Math.max(0.3, Math.min(1.25, Math.min(scaleX, scaleY) * 0.94));
    this.panX = (viewW - bounds.width * this.zoom) / 2 - bounds.minX * this.zoom;
    this.panY = (viewH - bounds.height * this.zoom) / 2 - bounds.minY * this.zoom;
    if (shouldRender) this.applyTransform();
  }

  zoomBy(factor) {
    const nextZoom = Math.max(0.2, Math.min(2.6, this.zoom * factor));
    const rect = this.containerEl.getBoundingClientRect();
    const cx = (rect.width || 800) / 2;
    const cy = (rect.height || 520) / 2;
    const ratio = nextZoom / this.zoom;
    this.panX = cx - (cx - this.panX) * ratio;
    this.panY = cy - (cy - this.panY) * ratio;
    this.zoom = nextZoom;
    this.applyTransform();
  }

  applyTransform() {
    const g = this.containerEl.querySelector('#arch-viewport-group');
    if (g) {
      g.setAttribute('transform', `translate(${this.panX.toFixed(1)}, ${this.panY.toFixed(1)}) scale(${this.zoom.toFixed(3)})`);
    }
    const readout = this.containerEl.querySelector('[data-zoom-readout]');
    if (readout) {
      readout.textContent = `${Math.round(this.zoom * 100)}%`;
    }
  }

  render() {
    if (!this.model || !this.layout) return;
    const { visibleNodes, visibleEdges } = this.model;
    const { positions, groupBoxes } = this.layout;

    const neighborIds = new Set();
    if (this.selectedNodeId) {
      neighborIds.add(this.selectedNodeId);
      for (const e of visibleEdges) {
        if (e.source === this.selectedNodeId) neighborIds.add(e.target);
        if (e.target === this.selectedNodeId) neighborIds.add(e.source);
      }
    }

    const searchMatches = new Set();
    if (this.searchQuery) {
      for (const n of visibleNodes) {
        if (
          n.label.toLowerCase().includes(this.searchQuery) ||
          n.qualifiedName.toLowerCase().includes(this.searchQuery)
        ) {
          searchMatches.add(n.id);
        }
      }
    }

    const defsHtml = `
      <defs>
        ${Object.entries(EDGE_COLORS)
          .map(
            ([kind, color]) => `
          <marker id="arrow-${escapeHtml(kind)}" markerWidth="9" markerHeight="7" refX="8" refY="3.5" orient="auto">
            <polygon points="0 0, 9 3.5, 0 7" fill="${color}" />
          </marker>`
          )
          .join('')}
      </defs>
    `;

    const clustersHtml = groupBoxes
      .map(
        (box) => `
      <g class="arch-cluster" data-group-id="${escapeHtml(box.id)}">
        <rect
          x="${box.x}"
          y="${box.y}"
          width="${box.w}"
          height="${box.h}"
          rx="10"
          fill="rgba(17, 26, 46, 0.72)"
          stroke="${box.language === 'java' ? 'rgba(59,130,246,0.48)' : box.language === 'python' ? 'rgba(34,211,238,0.48)' : 'rgba(139,92,246,0.45)'}"
          stroke-width="1.3"
          stroke-dasharray="5 4"
        />
        <text x="${box.x + 12}" y="${box.y + 21}" fill="#CBD5E1" font-size="11.5" font-weight="600" font-family="Space Grotesk, sans-serif">
          ${escapeHtml(truncateIdentifier(box.label, 38))} (${box.memberCount})
        </text>
      </g>`
      )
      .join('');

    const edgesHtml = visibleEdges
      .map((edge) => {
        const p1 = positions.get(edge.source);
        const p2 = positions.get(edge.target);
        if (!p1 || !p2) return '';

        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / dist;
        const uy = dy / dist;

        const padStart = Math.min(dist * 0.35, 34);
        const padEnd = Math.min(dist * 0.35, 36);
        const x1 = p1.x + ux * padStart;
        const y1 = p1.y + uy * padStart;
        const x2 = p2.x - ux * padEnd;
        const y2 = p2.y - uy * padEnd;

        const isConnectedToSelection =
          this.selectedNodeId && (edge.source === this.selectedNodeId || edge.target === this.selectedNodeId);
        const isCycleHighlight = this.highlightCycles && edge.inCycle;
        const dimmed =
          (this.selectedNodeId && !isConnectedToSelection) ||
          (this.highlightCycles && !edge.inCycle && !isConnectedToSelection);

        const strokeKey = isCycleHighlight ? 'cycle' : EDGE_COLORS[edge.kind] ? edge.kind : 'depends_on';
        const strokeColor =
          this.selectedNodeId && edge.target === this.selectedNodeId
            ? '#22D3EE'
            : EDGE_COLORS[strokeKey] || '#3B82F6';
        const dash =
          edge.kind === 'imports' || edge.kind === 'aggregated'
            ? 'stroke-dasharray="5 3"'
            : edge.kind === 'calls'
            ? 'stroke-dasharray="2 3"'
            : '';

        // Slight quadratic curve so opposing edges separate cleanly
        const nx = -uy * 16;
        const ny = ux * 16;
        const mx = (x1 + x2) / 2 + nx;
        const my = (y1 + y2) / 2 + ny;

        return `
          <g opacity="${dimmed ? '0.35' : isConnectedToSelection || isCycleHighlight ? '0.98' : '0.82'}">
            <path
              d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}"
              fill="none"
              stroke="${strokeColor}"
              stroke-width="${isConnectedToSelection || isCycleHighlight ? '2.3' : '1.5'}"
              ${dash}
              marker-end="url(#arrow-${escapeHtml(strokeKey)})"
            />
            ${
              edge.count > 1
                ? `<text x="${mx.toFixed(1)}" y="${my.toFixed(1)}" fill="#F1F5F9" font-weight="600" font-size="10" text-anchor="middle">${edge.count}x</text>`
                : ''
            }
          </g>
        `;
      })
      .join('');

    const nodesHtml = visibleNodes
      .map((node) => {
        const pos = positions.get(node.id);
        if (!pos) return '';
        const x = pos.x - pos.w / 2;
        const y = pos.y - pos.h / 2;
        const isSelected = this.selectedNodeId === node.id;
        const isSearchMatch = searchMatches.has(node.id);
        const isImpactTarget = this.impactTargetId === node.id;
        const isImpacted = this.impactedNodeIds.has(node.id);
        const isHighlighted = isSearchMatch || (this.selectedNodeId && neighborIds.has(node.id));

        const dimmed =
          (this.selectedNodeId && !neighborIds.has(node.id)) ||
          (this.searchQuery && !isSearchMatch) ||
          (this.highlightCycles && !node.inCycle && !isSelected);

        const style = getNodeVisualStyle(node, {
          isSelected,
          isHighlighted,
          isImpactTarget,
          isImpacted,
        });

        const rx =
          node.kind === 'function' || node.kind === 'method'
            ? '20'
            : node.kind === 'package' || node.kind === 'module' || node.isCollapsedGroup
            ? '12'
            : '5';

        const kindShort = node.isCollapsedGroup ? `GROUP · ${node.memberCount}` : node.kind.toUpperCase();
        const label = truncateIdentifier(node.label, 21);

        return `
          <g
            class="arch-node"
            data-node-id="${escapeHtml(node.id)}"
            data-is-group="${node.isCollapsedGroup ? '1' : '0'}"
            data-group-id="${escapeHtml(node.groupId || '')}"
            style="cursor:pointer"
            opacity="${dimmed ? '0.45' : '1'}"
          >
            <rect
              x="${x.toFixed(1)}"
              y="${y.toFixed(1)}"
              width="${pos.w}"
              height="${pos.h}"
              rx="${rx}"
              fill="${style.fill}"
              stroke="${style.stroke}"
              stroke-width="${isSelected || isSearchMatch ? '2.2' : '1.4'}"
            />
            <rect
              x="${x.toFixed(1)}"
              y="${y.toFixed(1)}"
              width="5"
              height="${pos.h}"
              rx="2"
              fill="${style.accent}"
            />
            <text
              x="${(x + 13).toFixed(1)}"
              y="${(y + 16).toFixed(1)}"
              fill="#94A3B8"
              font-size="9"
              font-weight="600"
              font-family="JetBrains Mono, monospace"
            >${escapeHtml(kindShort)} · ${escapeHtml(node.language.toUpperCase())}</text>
            <text
              x="${(x + 13).toFixed(1)}"
              y="${(y + 32).toFixed(1)}"
              fill="#F1F5F9"
              font-size="11.5"
              font-weight="600"
              font-family="Inter, sans-serif"
            >${escapeHtml(label)}</text>
            ${
              node.inCycle
                ? `<circle cx="${(x + pos.w - 11).toFixed(1)}" cy="${(y + 12).toFixed(1)}" r="4.5" fill="#F59E0B"/>`
                : ''
            }
          </g>
        `;
      })
      .join('');

    this.containerEl.innerHTML = `
      <div class="canvas-viewport" id="arch-viewport">
        <svg class="canvas-svg" id="arch-svg" width="100%" height="560" aria-label="CodeAtlas interactive architecture diagram">
          ${defsHtml}
          <g id="arch-viewport-group" transform="translate(${this.panX.toFixed(1)}, ${this.panY.toFixed(1)}) scale(${this.zoom.toFixed(3)})">
            ${clustersHtml}
            ${edgesHtml}
            ${nodesHtml}
          </g>
        </svg>
        <div class="graph-tooltip" id="arch-tooltip" style="display:none"></div>
      </div>
    `;

    this.bindSvgEvents(visibleNodes);
    this.applyTransform();
  }

  bindSvgEvents(visibleNodes) {
    if (this._cleanupWindowListeners) {
      this._cleanupWindowListeners();
      this._cleanupWindowListeners = null;
    }

    const viewport = this.containerEl.querySelector('#arch-viewport');
    const tooltip = this.containerEl.querySelector('#arch-tooltip');
    if (!viewport) return;

    const nodeLookup = new Map(visibleNodes.map((n) => [n.id, n]));

    viewport.addEventListener('mousedown', (e) => {
      if (e.target.closest('.arch-node')) return;
      this._dragging = true;
      this._dragMoved = false;
      this._startClientX = e.clientX;
      this._startClientY = e.clientY;
      this._startPanX = this.panX;
      this._startPanY = this.panY;
      viewport.classList.add('is-panning');
    });

    const onMouseMove = (e) => {
      if (!this._dragging) return;
      const dx = e.clientX - this._startClientX;
      const dy = e.clientY - this._startClientY;
      if (Math.hypot(dx, dy) > 3) this._dragMoved = true;
      this.panX = this._startPanX + dx;
      this.panY = this._startPanY + dy;
      this.applyTransform();
    };

    const onMouseUp = () => {
      if (!this._dragging) return;
      this._dragging = false;
      viewport.classList.remove('is-panning');
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    this._cleanupWindowListeners = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    viewport.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        const nextZoom = Math.max(0.2, Math.min(2.6, this.zoom * factor));
        const rect = viewport.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const ratio = nextZoom / this.zoom;
        this.panX = mx - (mx - this.panX) * ratio;
        this.panY = my - (my - this.panY) * ratio;
        this.zoom = nextZoom;
        this.applyTransform();
      },
      { passive: false }
    );

    viewport.querySelectorAll('.arch-node').forEach((el) => {
      const nodeId = el.getAttribute('data-node-id');
      const isGroup = el.getAttribute('data-is-group') === '1';
      const groupId = el.getAttribute('data-group-id');
      const node = nodeLookup.get(nodeId);

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (tooltip) tooltip.style.display = 'none';
        if (isGroup && groupId && this.handlers.onToggleGroup) {
          this.handlers.onToggleGroup(groupId);
          return;
        }
        if (this.handlers.onSelectNode && node) {
          this.handlers.onSelectNode(node.id);
        }
      });

      el.addEventListener('mouseenter', (e) => {
        if (!tooltip || !node || this.selectedNodeId === node.id) return;
        const rect = viewport.getBoundingClientRect();
        tooltip.style.display = 'block';
        tooltip.style.left = `${Math.min(rect.width - 260, Math.max(12, e.clientX - rect.left + 12))}px`;
        tooltip.style.top = `${Math.max(12, e.clientY - rect.top - 10)}px`;
        tooltip.innerHTML = `
          <div style="font-weight:600;color:#F8FAFC;word-break:break-all">${escapeHtml(node.qualifiedName)}</div>
          <div style="color:#94A3B8;margin-top:2px">${escapeHtml(node.kind)} · ${escapeHtml(node.language)}${
            node.rawNode?.file_path ? ` · ${escapeHtml(node.rawNode.file_path)}` : ''
          }</div>
        `;
      });

      el.addEventListener('mouseleave', () => {
        if (tooltip) tooltip.style.display = 'none';
      });
    });

    viewport.addEventListener('click', () => {
      if (this._dragMoved) return;
      if (this.handlers.onSelectNode) {
        this.handlers.onSelectNode(null);
      }
    });
  }
}
