export const GROUPING_MODES = [
  { id: 'auto', label: 'Auto (Package / Folder)' },
  { id: 'package', label: 'Package / Module' },
  { id: 'folder', label: 'Directory Folder' },
  { id: 'file', label: 'Source File' },
  { id: 'none', label: 'Ungrouped' },
];

export const LAYOUT_MODES = [
  { id: 'clustered', label: 'Clustered Modules' },
  { id: 'hierarchy', label: 'Hierarchical Flow' },
  { id: 'layered', label: 'Layered Tiers' },
  { id: 'force', label: 'Force-Directed' },
  { id: 'circle', label: 'Circular Ring' },
];

export function getNodeId(node) {
  return node?.id || node?.node_id || '';
}

export function getNodeLabel(node) {
  return node.label || node.name || node.qualified_name || getNodeId(node) || 'Unknown';
}

export function getNodeQualifiedName(node) {
  return node.qualified_name || node.name || node.label || getNodeId(node) || '';
}

export function getNodeKind(node) {
  return String(node.kind || node.node_kind || 'file').toLowerCase();
}

export function getEdgeKind(edge) {
  return String(edge.kind || edge.edge_kind || 'depends_on').toLowerCase();
}

export function getEdgeSource(edge) {
  return edge.source || edge.source_node_id;
}

export function getEdgeTarget(edge) {
  return edge.target || edge.target_node_id;
}

export function deriveGroupInfo(node, groupingMode = 'auto') {
  if (groupingMode === 'none') {
    return null;
  }

  const filePath = String(node.file_path || '').replace(/\\/g, '/');
  const pkgName = node.package_name || node.metadata?.package_name || '';
  const qName = getNodeQualifiedName(node);

  if (groupingMode === 'file') {
    const fileLabel = filePath ? filePath.split('/').pop() : getNodeLabel(node);
    const id = `file:${filePath || getNodeId(node)}`;
    return { id, label: fileLabel || id, kind: 'file' };
  }

  if (groupingMode === 'package' || groupingMode === 'auto') {
    if (pkgName) {
      return { id: `pkg:${pkgName}`, label: pkgName, kind: 'package' };
    }
    if (qName.includes('.') && !qName.endsWith('.py') && !qName.endsWith('.java')) {
      const parts = qName.split('.');
      if (parts.length > 1) {
        const prefix = parts.slice(0, -1).join('.');
        return { id: `pkg:${prefix}`, label: prefix, kind: 'package' };
      }
    }
    if (groupingMode === 'package' && filePath) {
      const dir = filePath.includes('/') ? filePath.slice(0, filePath.lastIndexOf('/')) : '(root)';
      return { id: `pkg:${dir}`, label: dir, kind: 'package' };
    }
  }

  if (groupingMode === 'folder' || groupingMode === 'auto') {
    if (filePath) {
      const idx = filePath.lastIndexOf('/');
      const dir = idx > 0 ? filePath.slice(0, idx) : '(root)';
      return { id: `dir:${dir}`, label: dir, kind: 'folder' };
    }
  }

  const lang = node.language || 'repo';
  return { id: `lang:${lang}`, label: `${lang} modules`, kind: 'module' };
}

export function buildGroupedArchitectureModel({
  nodes = [],
  edges = [],
  cycleNodeIds = new Set(),
  groupingMode = 'auto',
  collapsedGroupIds = new Set(),
  hiddenEdgeKinds = new Set(),
}) {
  const nodeById = new Map();
  const groupMap = new Map();
  const nodeToGroupId = new Map();

  for (const node of nodes) {
    const nid = getNodeId(node);
    if (!nid) continue;
    nodeById.set(nid, node);
    const groupInfo = deriveGroupInfo(node, groupingMode);
    if (groupInfo) {
      nodeToGroupId.set(nid, groupInfo.id);
      if (!groupMap.has(groupInfo.id)) {
        groupMap.set(groupInfo.id, {
          id: groupInfo.id,
          label: groupInfo.label,
          kind: groupInfo.kind,
          languageCounts: {},
          memberIds: [],
          hasCycle: false,
        });
      }
      const g = groupMap.get(groupInfo.id);
      g.memberIds.push(nid);
      const lang = (node.language || 'unknown').toLowerCase();
      g.languageCounts[lang] = (g.languageCounts[lang] || 0) + 1;
      if (cycleNodeIds.has(nid)) {
        g.hasCycle = true;
      }
    }
  }

  const groups = Array.from(groupMap.values()).map((g) => {
    const dominantLang =
      Object.entries(g.languageCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'unknown';
    return {
      ...g,
      language: dominantLang,
      collapsed: collapsedGroupIds.has(g.id),
    };
  });

  const visibleNodes = [];
  const collapsedNodeMap = new Map();

  for (const group of groups) {
    if (group.collapsed) {
      const summaryNodeId = `group-summary:${group.id}`;
      collapsedNodeMap.set(group.id, summaryNodeId);
      visibleNodes.push({
        id: summaryNodeId,
        isCollapsedGroup: true,
        groupId: group.id,
        label: group.label,
        qualifiedName: `${group.label} (${group.memberIds.length} items)`,
        kind: 'group',
        language: group.language,
        memberCount: group.memberIds.length,
        inCycle: group.hasCycle,
        rawNode: null,
      });
    }
  }

  for (const node of nodes) {
    const nid = getNodeId(node);
    if (!nid) continue;
    const gid = nodeToGroupId.get(nid);
    if (gid && collapsedNodeMap.has(gid)) {
      continue;
    }
    visibleNodes.push({
      id: nid,
      isCollapsedGroup: false,
      groupId: gid || null,
      label: getNodeLabel(node),
      qualifiedName: getNodeQualifiedName(node),
      kind: getNodeKind(node),
      language: (node.language || 'unknown').toLowerCase(),
      memberCount: 1,
      inCycle: cycleNodeIds.has(nid),
      rawNode: node,
    });
  }

  const visibleIds = new Set(visibleNodes.map((n) => n.id));
  const edgeAggregateMap = new Map();

  for (const edge of edges) {
    const kind = getEdgeKind(edge);
    if (hiddenEdgeKinds.has(kind)) continue;

    let src = getEdgeSource(edge);
    let tgt = getEdgeTarget(edge);
    const srcGid = nodeToGroupId.get(src);
    const tgtGid = nodeToGroupId.get(tgt);

    if (srcGid && collapsedNodeMap.has(srcGid)) {
      src = collapsedNodeMap.get(srcGid);
    }
    if (tgtGid && collapsedNodeMap.has(tgtGid)) {
      tgt = collapsedNodeMap.get(tgtGid);
    }

    if (!visibleIds.has(src) || !visibleIds.has(tgt) || src === tgt) {
      continue;
    }

    const isAggregated = src.startsWith('group-summary:') || tgt.startsWith('group-summary:');
    const key = isAggregated ? `${src}->${tgt}` : `${src}->${tgt}:${kind}`;
    const inCycle = cycleNodeIds.has(getEdgeSource(edge)) && cycleNodeIds.has(getEdgeTarget(edge));

    if (!edgeAggregateMap.has(key)) {
      edgeAggregateMap.set(key, {
        id: edge.edge_id || key,
        source: src,
        target: tgt,
        kind: isAggregated ? 'aggregated' : kind,
        kinds: new Set([kind]),
        count: 1,
        inCycle,
        lineNumber: edge.line_number || null,
      });
    } else {
      const existing = edgeAggregateMap.get(key);
      existing.count += 1;
      existing.kinds.add(kind);
      if (inCycle) existing.inCycle = true;
    }
  }

  const visibleEdges = Array.from(edgeAggregateMap.values()).map((e) => ({
    ...e,
    kinds: Array.from(e.kinds),
  }));

  return {
    groups,
    visibleNodes,
    visibleEdges,
  };
}

function getTierRankForKind(kind) {
  switch (kind) {
    case 'package':
    case 'module':
      return 0;
    case 'file':
      return 1;
    case 'interface':
    case 'class':
      return 2;
    case 'function':
    case 'method':
      return 3;
    default:
      return 2;
  }
}

export function computeArchitectureLayout({
  groups = [],
  visibleNodes = [],
  visibleEdges = [],
  layoutMode = 'clustered',
}) {
  const positions = new Map();
  const groupBoxes = [];

  if (visibleNodes.length === 0) {
    return { positions, groupBoxes, width: 960, height: 540 };
  }

  const NODE_W = 168;
  const NODE_H = 44;

  if (layoutMode === 'clustered' && groups.some((g) => !g.collapsed)) {
    const expandedGroups = groups.filter((g) => !g.collapsed);
    const collapsedNodes = visibleNodes.filter((n) => n.isCollapsedGroup);
    const ungroupedNodes = visibleNodes.filter((n) => !n.groupId && !n.isCollapsedGroup);

    const blocks = [];
    for (const grp of expandedGroups) {
      const members = visibleNodes.filter((n) => !n.isCollapsedGroup && n.groupId === grp.id);
      if (!members.length) continue;
      const cols = Math.max(1, Math.ceil(Math.sqrt(members.length)));
      const rows = Math.ceil(members.length / cols);
      const padX = 22;
      const padTop = 36;
      const padBottom = 18;
      const gapX = 24;
      const gapY = 20;
      const w = cols * NODE_W + Math.max(0, cols - 1) * gapX + padX * 2;
      const h = rows * NODE_H + Math.max(0, rows - 1) * gapY + padTop + padBottom;
      blocks.push({ kind: 'group', group: grp, members, cols, w, h, padX, padTop, gapX, gapY });
    }

    for (const cNode of collapsedNodes) {
      blocks.push({ kind: 'single', node: cNode, w: NODE_W + 28, h: NODE_H + 16 });
    }
    for (const uNode of ungroupedNodes) {
      blocks.push({ kind: 'single', node: uNode, w: NODE_W, h: NODE_H });
    }

    const totalCols = Math.max(1, Math.min(3, Math.ceil(Math.sqrt(blocks.length))));
    const colWidths = Array(totalCols).fill(0);
    const rowHeights = [];
    blocks.forEach((b, idx) => {
      const col = idx % totalCols;
      const row = Math.floor(idx / totalCols);
      colWidths[col] = Math.max(colWidths[col], b.w);
      rowHeights[row] = Math.max(rowHeights[row] || 0, b.h);
    });

    const outerGap = 42;
    const startX = 48;
    const startY = 48;
    const colOffsets = [startX];
    for (let c = 1; c < totalCols; c++) {
      colOffsets[c] = colOffsets[c - 1] + colWidths[c - 1] + outerGap;
    }
    const rowOffsets = [startY];
    for (let r = 1; r < rowHeights.length; r++) {
      rowOffsets[r] = rowOffsets[r - 1] + rowHeights[r - 1] + outerGap;
    }

    blocks.forEach((b, idx) => {
      const col = idx % totalCols;
      const row = Math.floor(idx / totalCols);
      const bx = colOffsets[col];
      const by = rowOffsets[row];
      if (b.kind === 'group') {
        groupBoxes.push({
          id: b.group.id,
          label: b.group.label,
          language: b.group.language,
          x: bx,
          y: by,
          w: b.w,
          h: b.h,
          memberCount: b.members.length,
        });
        b.members.forEach((m, mi) => {
          const mc = mi % b.cols;
          const mr = Math.floor(mi / b.cols);
          const cx = bx + b.padX + mc * (NODE_W + b.gapX) + NODE_W / 2;
          const cy = by + b.padTop + mr * (NODE_H + b.gapY) + NODE_H / 2;
          positions.set(m.id, { x: cx, y: cy, w: NODE_W, h: NODE_H });
        });
      } else {
        positions.set(b.node.id, {
          x: bx + b.w / 2,
          y: by + b.h / 2,
          w: b.node.isCollapsedGroup ? NODE_W + 18 : NODE_W,
          h: NODE_H,
        });
      }
    });

    const totalWidth =
      (colOffsets[totalCols - 1] || startX) + (colWidths[totalCols - 1] || NODE_W) + 64;
    const totalHeight =
      (rowOffsets[rowHeights.length - 1] || startY) + (rowHeights[rowHeights.length - 1] || NODE_H) + 64;
    return { positions, groupBoxes, width: Math.max(960, totalWidth), height: Math.max(540, totalHeight) };
  }

  if (layoutMode === 'hierarchy' || layoutMode === 'layered') {
    const ranks = new Map();
    if (layoutMode === 'layered') {
      for (const n of visibleNodes) {
        ranks.set(n.id, getTierRankForKind(n.kind));
      }
    } else {
      const inDegree = new Map(visibleNodes.map((n) => [n.id, 0]));
      const adj = new Map(visibleNodes.map((n) => [n.id, []]));
      for (const e of visibleEdges) {
        if (adj.has(e.source) && inDegree.has(e.target)) {
          adj.get(e.source).push(e.target);
          inDegree.set(e.target, inDegree.get(e.target) + 1);
        }
      }
      const queue = visibleNodes.filter((n) => inDegree.get(n.id) === 0).map((n) => n.id);
      if (queue.length === 0 && visibleNodes.length > 0) queue.push(visibleNodes[0].id);
      for (const id of queue) ranks.set(id, 0);

      let cursor = 0;
      const visited = new Set(queue);
      while (cursor < queue.length) {
        const curr = queue[cursor++];
        const r = ranks.get(curr) || 0;
        for (const nxt of adj.get(curr) || []) {
          ranks.set(nxt, Math.max(ranks.get(nxt) || 0, Math.min(8, r + 1)));
          if (!visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
      }
      for (const n of visibleNodes) {
        if (!ranks.has(n.id)) ranks.set(n.id, 0);
      }
    }

    const buckets = new Map();
    for (const n of visibleNodes) {
      const r = ranks.get(n.id) || 0;
      if (!buckets.has(r)) buckets.set(r, []);
      buckets.get(r).push(n);
    }
    const sortedRanks = Array.from(buckets.keys()).sort((a, b) => a - b);

    const horizontalGap = layoutMode === 'layered' ? 240 : 200;
    const verticalGap = layoutMode === 'layered' ? 74 : 112;
    let maxW = 960;
    let maxH = 540;

    sortedRanks.forEach((rankVal, rankIdx) => {
      const list = buckets.get(rankVal);
      list.forEach((node, idx) => {
        if (layoutMode === 'layered') {
          const x = 130 + rankIdx * horizontalGap;
          const y = 85 + idx * verticalGap;
          positions.set(node.id, { x, y, w: NODE_W, h: NODE_H });
          maxW = Math.max(maxW, x + NODE_W);
          maxH = Math.max(maxH, y + NODE_H);
        } else {
          const x = 130 + idx * horizontalGap;
          const y = 85 + rankIdx * verticalGap;
          positions.set(node.id, { x, y, w: NODE_W, h: NODE_H });
          maxW = Math.max(maxW, x + NODE_W);
          maxH = Math.max(maxH, y + NODE_H);
        }
      });
    });

    return { positions, groupBoxes, width: maxW + 80, height: maxH + 80 };
  }

  if (layoutMode === 'circle') {
    const cx = 540;
    const cy = 360;
    const radius = Math.max(180, Math.min(340, visibleNodes.length * 16));
    visibleNodes.forEach((n, idx) => {
      const angle = (idx / Math.max(1, visibleNodes.length)) * Math.PI * 2 - Math.PI / 2;
      positions.set(n.id, {
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
        w: NODE_W,
        h: NODE_H,
      });
    });
    const span = (radius + NODE_W) * 2 + 80;
    return { positions, groupBoxes, width: Math.max(1080, span), height: Math.max(720, span * 0.72) };
  }

  // Deterministic Force-Directed (Fruchterman-Reingold style)
  const width = Math.max(1050, Math.min(1800, 700 + visibleNodes.length * 24));
  const height = Math.max(660, Math.min(1250, 480 + visibleNodes.length * 16));
  const coords = new Map();
  const cols = Math.max(1, Math.ceil(Math.sqrt(visibleNodes.length)));
  visibleNodes.forEach((n, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    coords.set(n.id, {
      x: 150 + ((c + 0.5) / cols) * (width - 300),
      y: 110 + ((r + 0.5) / Math.ceil(visibleNodes.length / cols)) * (height - 220),
    });
  });

  const k = Math.sqrt((width * height) / Math.max(1, visibleNodes.length)) * 0.92;
  const iterations = Math.min(85, visibleNodes.length > 150 ? 45 : 85);

  for (let iter = 0; iter < iterations; iter++) {
    const disp = new Map(visibleNodes.map((n) => [n.id, { dx: 0, dy: 0 }]));
    const temp = Math.max(8, (width / 10) * (1 - iter / iterations));

    for (let i = 0; i < visibleNodes.length; i++) {
      const u = visibleNodes[i];
      const pu = coords.get(u.id);
      for (let j = i + 1; j < visibleNodes.length; j++) {
        const v = visibleNodes[j];
        const pv = coords.get(v.id);
        let dx = pu.x - pv.x;
        let dy = pu.y - pv.y;
        const dist = Math.max(18, Math.hypot(dx, dy));
        const force = (k * k) / dist;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        disp.get(u.id).dx += fx;
        disp.get(u.id).dy += fy;
        disp.get(v.id).dx -= fx;
        disp.get(v.id).dy -= fy;
      }
    }

    for (const e of visibleEdges) {
      const pu = coords.get(e.source);
      const pv = coords.get(e.target);
      if (!pu || !pv) continue;
      const dx = pu.x - pv.x;
      const dy = pu.y - pv.y;
      const dist = Math.max(18, Math.hypot(dx, dy));
      const force = (dist * dist) / Math.max(40, k * 1.4);
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      disp.get(e.source).dx -= fx;
      disp.get(e.source).dy -= fy;
      disp.get(e.target).dx += fx;
      disp.get(e.target).dy += fy;
    }

    for (const n of visibleNodes) {
      const p = coords.get(n.id);
      const d = disp.get(n.id);
      const mag = Math.max(0.01, Math.hypot(d.dx, d.dy));
      p.x += (d.dx / mag) * Math.min(mag, temp);
      p.y += (d.dy / mag) * Math.min(mag, temp);
      p.x = Math.max(115, Math.min(width - 115, p.x));
      p.y = Math.max(60, Math.min(height - 60, p.y));
    }
  }

  for (const n of visibleNodes) {
    const p = coords.get(n.id);
    positions.set(n.id, { x: p.x, y: p.y, w: NODE_W, h: NODE_H });
  }

  return { positions, groupBoxes, width, height };
}
