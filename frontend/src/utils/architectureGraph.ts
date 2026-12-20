import type { CycleInfo, EdgeKind, GraphEdge, GraphNode, NodeKind, NodeMetric } from '@/types/api';

export type GraphLayoutName = 'clustered' | 'hierarchy' | 'layered' | 'cose' | 'circle';
export type GraphGroupMode = 'auto' | 'package' | 'folder' | 'file' | 'none';

export interface VisualGroupNode {
  id: string;
  label: string;
  fullName: string;
  groupLevel: 'project' | 'package' | 'folder' | 'file' | 'class';
  language: GraphNode['language'];
  parentId: string | null;
  childCount: number;
  collapsed: boolean;
  backingNode?: GraphNode;
}

export interface VisualLeafNode {
  node: GraphNode;
  parentId: string | null;
  degree: number;
  inDegree: number;
  outDegree: number;
  inCycle: boolean;
  sccId: string | null;
  canCollapse?: boolean;
}

export interface VisualEdgeItem {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  confidence: GraphEdge['confidence'];
  rawEdge: GraphEdge;
  isAggregated: boolean;
  aggregatedCount: number;
  aggregatedKinds: EdgeKind[];
}

export interface VisualArchitectureGraph {
  groups: VisualGroupNode[];
  leaves: VisualLeafNode[];
  edges: VisualEdgeItem[];
  collapsibleGroupIds: string[];
  positions: Record<string, { x: number; y: number }>;
  clusterSummaries: Array<{
    id: string;
    label: string;
    groupLevel: VisualGroupNode['groupLevel'];
    language: GraphNode['language'];
    childCount: number;
    collapsed: boolean;
  }>;
}

export interface RelatedSymbolsSummary {
  parentContainer: GraphNode | null;
  childSymbols: GraphNode[];
  siblingSymbols: GraphNode[];
}

const DEPENDENCY_EDGE_KINDS = new Set<EdgeKind>([
  'depends_on',
  'imports',
  'inherits',
  'implements',
  'calls',
]);

function dirnamePosix(filePath: string | null | undefined): string | null {
  if (!filePath) return null;
  const normalized = filePath.replace(/\\/g, '/');
  const idx = normalized.lastIndexOf('/');
  if (idx <= 0) return '(root)';
  return normalized.slice(0, idx);
}

function derivePackageFromPath(filePath: string | null | undefined, language: GraphNode['language']): string | null {
  const dir = dirnamePosix(filePath);
  if (!dir || dir === '(root)') return null;
  if (language === 'java') {
    const marker = 'src/main/java/';
    const markerIdx = dir.indexOf(marker);
    if (markerIdx >= 0) {
      const pkg = dir.slice(markerIdx + marker.length).replace(/\//g, '.');
      if (pkg) return pkg;
    }
    const parts = dir.split('/').filter(Boolean);
    const comIdx = parts.findIndex((p) => p === 'com' || p === 'org' || p === 'io' || p === 'net');
    if (comIdx >= 0) {
      return parts.slice(comIdx).join('.');
    }
    return parts.join('.');
  }
  if (language === 'python') {
    return dir.replace(/\//g, '.');
  }
  return dir;
}

function getMetadataString(node: GraphNode, key: string): string | null {
  const val = node.metadata?.[key];
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

export function formatShortLabel(node: GraphNode): string {
  if (node.kind === 'interface') {
    return `«interface»\n${node.name}`;
  }
  if (node.kind === 'package' || node.kind === 'module') {
    const parts = node.name.split('.');
    return parts.length > 2 ? `…${parts.slice(-2).join('.')}` : node.name;
  }
  if (node.kind === 'method' || node.kind === 'function') {
    return `${node.name}()`;
  }
  return node.name;
}

export function computeNodeBoxSize(
  node: GraphNode,
  degree: number,
): { width: number; height: number } {
  const displayName = node.kind === 'method' || node.kind === 'function' ? `${node.name}()` : node.name;
  const charCount = Math.min(26, Math.max(8, displayName.length));
  const degreeBoost = Math.min(26, Math.floor(degree * 3.5));

  if (node.kind === 'project') {
    return { width: Math.max(150, charCount * 8 + 24), height: 48 };
  }
  if (node.kind === 'package' || node.kind === 'module') {
    return { width: Math.max(142, charCount * 7.6 + 24), height: 42 };
  }
  if (node.kind === 'file') {
    return { width: Math.max(132, Math.min(210, charCount * 7.4 + 28 + degreeBoost)), height: 40 };
  }
  if (node.kind === 'class' || node.kind === 'interface') {
    const extraHeight = node.kind === 'interface' ? 46 : 40;
    return {
      width: Math.max(128, Math.min(205, charCount * 7.4 + 30 + Math.floor(degreeBoost * 0.7))),
      height: extraHeight,
    };
  }
  return {
    width: Math.max(106, Math.min(180, charCount * 6.8 + 24)),
    height: 30,
  };
}

function buildContainsHierarchy(nodes: GraphNode[], edges: GraphEdge[]): Map<string, string> {
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const parentOf = new Map<string, string>();

  for (const edge of edges) {
    if (edge.kind === 'contains' && nodeById.has(edge.source) && nodeById.has(edge.target)) {
      if (edge.source !== edge.target) {
        parentOf.set(edge.target, edge.source);
      }
    }
  }

  // Fallback structural containment derived strictly from canonical node IDs & file_path
  const fileNodeByPath = new Map<string, GraphNode>();
  for (const n of nodes) {
    if (n.kind === 'file' && n.file_path) {
      fileNodeByPath.set(n.file_path, n);
    }
  }

  for (const n of nodes) {
    if (parentOf.has(n.id)) continue;
    if (n.kind === 'method' || n.kind === 'function' || n.kind === 'class' || n.kind === 'interface') {
      const sepIdx = n.id.indexOf('::');
      if (sepIdx > 0) {
        const filePart = n.id.slice(0, sepIdx);
        const symbolPart = n.id.slice(sepIdx + 2);
        const dotIdx = symbolPart.lastIndexOf('.');
        if ((n.kind === 'method' || n.kind === 'function') && dotIdx > 0) {
          const ownerClassId = `${filePart}::${symbolPart.slice(0, dotIdx)}`;
          if (nodeById.has(ownerClassId)) {
            parentOf.set(n.id, ownerClassId);
            continue;
          }
        }
        const owningFile = fileNodeByPath.get(filePart) ?? (nodeById.has(filePart) ? nodeById.get(filePart) : undefined);
        if (owningFile && owningFile.id !== n.id) {
          parentOf.set(n.id, owningFile.id);
          continue;
        }
      }
      if (n.file_path) {
        const owningFile = fileNodeByPath.get(n.file_path);
        if (owningFile && owningFile.id !== n.id) {
          parentOf.set(n.id, owningFile.id);
        }
      }
    }
  }

  return parentOf;
}

function getEffectiveGroupMode(
  groupMode: GraphGroupMode,
  nodes: GraphNode[],
): Exclude<GraphGroupMode, 'auto'> {
  if (groupMode !== 'auto') return groupMode;
  const hasSymbols = nodes.some(
    (n) => n.kind === 'class' || n.kind === 'interface' || n.kind === 'method' || n.kind === 'function',
  );
  if (hasSymbols) return 'file';
  return 'package';
}

export function buildVisualArchitectureGraph(
  nodes: GraphNode[],
  edges: GraphEdge[],
  metrics: NodeMetric[],
  cycles: CycleInfo[],
  groupMode: GraphGroupMode,
  collapsedGroupIds: Set<string>,
  layoutName: GraphLayoutName,
): VisualArchitectureGraph {
  const effectiveMode = getEffectiveGroupMode(groupMode, nodes);
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const metricById = new Map(metrics.map((m) => [m.node_id, m]));
  const cycleSet = new Set<string>();
  for (const c of cycles) {
    for (const m of c.members) cycleSet.add(m);
  }

  // Degree calculation from visible edges + persisted metrics
  const localIn = new Map<string, number>();
  const localOut = new Map<string, number>();
  for (const e of edges) {
    if (e.kind === 'contains') continue;
    localOut.set(e.source, (localOut.get(e.source) ?? 0) + 1);
    localIn.set(e.target, (localIn.get(e.target) ?? 0) + 1);
  }

  const containsParent = buildContainsHierarchy(nodes, edges);

  // Build parent tree (real container nodes or synthetic package/folder/file cluster containers)
  const syntheticGroups = new Map<string, VisualGroupNode>();
  const rawParentByNodeId = new Map<string, string | null>();

  if (effectiveMode !== 'none') {
    for (const node of nodes) {
      if (node.kind === 'project') {
        rawParentByNodeId.set(node.id, null);
        continue;
      }

      // If a real parent from contains/id hierarchy exists in nodes
      const directParentId = containsParent.get(node.id);
      if (directParentId && nodeById.has(directParentId)) {
        const directParent = nodeById.get(directParentId)!;
        // Skip wrapping inside project root if grouping by package/folder/file for cleaner architecture layout
        if (directParent.kind !== 'project') {
          rawParentByNodeId.set(node.id, directParentId);
          continue;
        }
      }

      if (node.kind === 'package' || node.kind === 'module') {
        rawParentByNodeId.set(node.id, null);
        continue;
      }

      if (effectiveMode === 'file') {
        // Group symbols inside a synthetic file cluster if their file node wasn't fetched
        if (
          (node.kind === 'class' || node.kind === 'interface' || node.kind === 'method' || node.kind === 'function') &&
          node.file_path
        ) {
          const fileGroupId = `cluster::file::${node.file_path}`;
          if (!syntheticGroups.has(fileGroupId)) {
            const parts = node.file_path.split('/');
            const fileName = parts[parts.length - 1] ?? node.file_path;
            const pkgGroupId = ensurePackageOrFolderCluster(
              syntheticGroups,
              node,
              'package',
            );
            syntheticGroups.set(fileGroupId, {
              id: fileGroupId,
              label: fileName,
              fullName: node.file_path,
              groupLevel: 'file',
              language: node.language,
              parentId: pkgGroupId,
              childCount: 0,
              collapsed: false,
            });
          }
          rawParentByNodeId.set(node.id, fileGroupId);
          continue;
        }
        // Files themselves cluster into packages/folders
        const pkgGroupId = ensurePackageOrFolderCluster(syntheticGroups, node, 'package');
        rawParentByNodeId.set(node.id, pkgGroupId);
      } else {
        const clusterId = ensurePackageOrFolderCluster(syntheticGroups, node, effectiveMode);
        rawParentByNodeId.set(node.id, clusterId);
      }
    }
  }

  // Ensure every real parent node that also wants a package/folder parent gets linked cleanly
  if (effectiveMode !== 'none') {
    for (const node of nodes) {
      if ((node.kind === 'file' || node.kind === 'module') && !rawParentByNodeId.get(node.id)) {
        const clusterId = ensurePackageOrFolderCluster(
          syntheticGroups,
          node,
          effectiveMode === 'folder' ? 'folder' : 'package',
        );
        if (clusterId) {
          rawParentByNodeId.set(node.id, clusterId);
        }
      }
    }
  }

  // Count children per container (both real containers and synthetic groups)
  const childrenByParent = new Map<string, string[]>();
  const registerChild = (parentId: string | null | undefined, childId: string) => {
    if (!parentId || parentId === childId) return;
    const arr = childrenByParent.get(parentId) ?? [];
    arr.push(childId);
    childrenByParent.set(parentId, arr);
  };
  for (const [childId, pId] of rawParentByNodeId.entries()) {
    registerChild(pId, childId);
  }
  for (const g of syntheticGroups.values()) {
    registerChild(g.parentId, g.id);
  }

  // Prune singleton package/folder wrappers when only 1 child exists and mode isn't explicit folder/package with multiple clusters
  // Keeping groups with >= 1 item when multiple groups exist makes architectural layers much clearer!
  const allGroupIds = new Set<string>([...syntheticGroups.keys()]);
  for (const [parentId, kids] of childrenByParent.entries()) {
    if (kids.length > 0) {
      allGroupIds.add(parentId);
    }
  }

  const getParentOfAny = (id: string): string | null => {
    if (syntheticGroups.has(id)) {
      return syntheticGroups.get(id)!.parentId;
    }
    return rawParentByNodeId.get(id) ?? null;
  };

  const getAncestors = (id: string): string[] => {
    const chain: string[] = [];
    const seen = new Set<string>([id]);
    let cur = getParentOfAny(id);
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      chain.push(cur);
      cur = getParentOfAny(cur);
    }
    return chain;
  };

  // Resolve highest collapsed ancestor for any node/group
  const resolveCollapsedTarget = (id: string): string => {
    const ancestors = getAncestors(id);
    // Walk from outermost ancestor inward; first collapsed ancestor swallows everything beneath it
    for (let i = ancestors.length - 1; i >= 0; i -= 1) {
      if (collapsedGroupIds.has(ancestors[i])) {
        return ancestors[i];
      }
    }
    return id;
  };

  // Determine which groups stay visible as containers vs collapsed summary nodes
  const visibleGroups: VisualGroupNode[] = [];
  const visibleGroupIdSet = new Set<string>();

  for (const g of syntheticGroups.values()) {
    const ownerTarget = resolveCollapsedTarget(g.id);
    if (ownerTarget !== g.id) {
      // Hidden inside a collapsed ancestor
      continue;
    }
    const kids = childrenByParent.get(g.id) ?? [];
    if (kids.length === 0) continue;
    const isCollapsed = collapsedGroupIds.has(g.id);
    visibleGroups.push({
      ...g,
      childCount: countLeafDescendants(g.id, childrenByParent, syntheticGroups),
      collapsed: isCollapsed,
    });
    visibleGroupIdSet.add(g.id);
  }

  // Also allow real backend container nodes (e.g., file/class/package) to behave as visual compound parents when they have visible children
  const realContainerIds = new Set<string>();
  for (const n of nodes) {
    const kids = childrenByParent.get(n.id) ?? [];
    if (kids.length > 0 && resolveCollapsedTarget(n.id) === n.id) {
      realContainerIds.add(n.id);
    }
  }

  const visibleLeaves: VisualLeafNode[] = [];
  const visibleLeafIds = new Set<string>();

  for (const node of nodes) {
    const resolved = resolveCollapsedTarget(node.id);
    if (resolved !== node.id) {
      // Hidden inside a collapsed container
      continue;
    }
    const metric = metricById.get(node.id);
    const inDeg = metric?.in_degree ?? localIn.get(node.id) ?? 0;
    const outDeg = metric?.out_degree ?? localOut.get(node.id) ?? 0;
    const deg = metric?.total_degree ?? inDeg + outDeg;
    const rawParent = rawParentByNodeId.get(node.id) ?? null;
    const effectiveParent =
      rawParent && (visibleGroupIdSet.has(rawParent) || realContainerIds.has(rawParent))
        ? rawParent
        : null;

    if (realContainerIds.has(node.id) && !collapsedGroupIds.has(node.id)) {
      visibleGroups.push({
        id: node.id,
        label: node.name,
        fullName: node.file_path ? `${node.name} (${node.file_path})` : node.name,
        groupLevel:
          node.kind === 'package' || node.kind === 'module'
            ? 'package'
            : node.kind === 'file'
              ? 'file'
              : 'class',
        language: node.language,
        parentId: effectiveParent,
        childCount: countLeafDescendants(node.id, childrenByParent, syntheticGroups),
        collapsed: false,
        backingNode: node,
      });
      visibleGroupIdSet.add(node.id);
      continue;
    }

    visibleLeaves.push({
      node,
      parentId: effectiveParent,
      degree: deg,
      inDegree: inDeg,
      outDegree: outDeg,
      inCycle: Boolean(metric?.in_cycle || cycleSet.has(node.id)),
      sccId: metric?.scc_id ?? null,
      canCollapse: (childrenByParent.get(node.id)?.length ?? 0) > 0,
    });
    visibleLeafIds.add(node.id);
  }

  const allRenderedIds = new Set<string>([...visibleLeafIds, ...visibleGroupIdSet]);

  // Resolve visible edges, aggregating endpoints hidden inside collapsed groups cleanly
  const visualEdges: VisualEdgeItem[] = [];
  const aggregatedEdgeBuckets = new Map<
    string,
    {
      source: string;
      target: string;
      kinds: Set<EdgeKind>;
      sampleEdge: GraphEdge;
      count: number;
    }
  >();

  for (const edge of edges) {
    if (!nodeById.has(edge.source) || !nodeById.has(edge.target)) continue;
    const visSource = resolveCollapsedTarget(edge.source);
    const visTarget = resolveCollapsedTarget(edge.target);
    if (!allRenderedIds.has(visSource) || !allRenderedIds.has(visTarget)) continue;
    if (visSource === visTarget) continue;

    const isDirect = visSource === edge.source && visTarget === edge.target;
    if (isDirect) {
      visualEdges.push({
        id: `${edge.source}|${edge.target}|${edge.kind}|${edge.evidence_line ?? 0}`,
        source: visSource,
        target: visTarget,
        kind: edge.kind,
        confidence: edge.confidence,
        rawEdge: edge,
        isAggregated: false,
        aggregatedCount: 1,
        aggregatedKinds: [edge.kind],
      });
    } else {
      if (edge.kind === 'contains') continue;
      const bucketKey = `${visSource}=>${visTarget}`;
      const existing = aggregatedEdgeBuckets.get(bucketKey);
      if (existing) {
        existing.count += 1;
        existing.kinds.add(edge.kind);
      } else {
        aggregatedEdgeBuckets.set(bucketKey, {
          source: visSource,
          target: visTarget,
          kinds: new Set([edge.kind]),
          sampleEdge: edge,
          count: 1,
        });
      }
    }
  }

  for (const [bucketKey, bucket] of aggregatedEdgeBuckets.entries()) {
    const kinds = Array.from(bucket.kinds);
    const primaryKind: EdgeKind = kinds.includes('depends_on')
      ? 'depends_on'
      : kinds[0];
    visualEdges.push({
      id: `agg::${bucketKey}`,
      source: bucket.source,
      target: bucket.target,
      kind: primaryKind,
      confidence: bucket.sampleEdge.confidence,
      rawEdge: {
        ...bucket.sampleEdge,
        source: bucket.source,
        target: bucket.target,
        kind: primaryKind,
      },
      isAggregated: true,
      aggregatedCount: bucket.count,
      aggregatedKinds: kinds,
    });
  }

  const collapsibleGroupIds = Array.from(allGroupIds).filter(
    (id) => (childrenByParent.get(id)?.length ?? 0) > 0,
  );

  // Build cluster summary list for interactive group controls (expand/collapse pills)
  const clusterSummaries: VisualArchitectureGraph['clusterSummaries'] = [];
  for (const g of syntheticGroups.values()) {
    const count = countLeafDescendants(g.id, childrenByParent, syntheticGroups);
    if (count > 0) {
      clusterSummaries.push({
        id: g.id,
        label: g.label,
        groupLevel: g.groupLevel,
        language: g.language,
        childCount: count,
        collapsed: collapsedGroupIds.has(g.id),
      });
    }
  }
  for (const n of nodes) {
    const count = childrenByParent.get(n.id)?.length ?? 0;
    if (count > 0) {
      clusterSummaries.push({
        id: n.id,
        label: n.name,
        groupLevel: n.kind === 'file' ? 'file' : n.kind === 'package' || n.kind === 'module' ? 'package' : 'class',
        language: n.language,
        childCount: count,
        collapsed: collapsedGroupIds.has(n.id),
      });
    }
  }
  clusterSummaries.sort((a, b) => a.label.localeCompare(b.label));

  // Position calculation for deterministic layouts (clustered, hierarchy, layered, circle)
  const positions = computeArchitecturePositions(
    visibleGroups,
    visibleLeaves,
    visualEdges,
    layoutName,
  );

  return {
    groups: visibleGroups,
    leaves: visibleLeaves,
    edges: visualEdges,
    collapsibleGroupIds,
    positions,
    clusterSummaries,
  };
}

function ensurePackageOrFolderCluster(
  syntheticGroups: Map<string, VisualGroupNode>,
  node: GraphNode,
  mode: 'package' | 'folder',
): string | null {
  const pkg =
    mode === 'package'
      ? getMetadataString(node, 'package_or_module') ??
        derivePackageFromPath(node.file_path, node.language)
      : dirnamePosix(node.file_path);

  const label = pkg || (node.language === 'java' ? 'java-root' : node.language === 'python' ? 'python-root' : 'system');
  const groupId = `cluster::${mode}::${node.language}::${label}`;
  if (!syntheticGroups.has(groupId)) {
    syntheticGroups.set(groupId, {
      id: groupId,
      label,
      fullName: label,
      groupLevel: mode,
      language: node.language,
      parentId: null,
      childCount: 0,
      collapsed: false,
    });
  }
  return groupId;
}

function countLeafDescendants(
  id: string,
  childrenByParent: Map<string, string[]>,
  syntheticGroups: Map<string, VisualGroupNode>,
  visited = new Set<string>(),
): number {
  if (visited.has(id)) return 0;
  visited.add(id);
  const children = childrenByParent.get(id) ?? [];
  let total = 0;
  for (const child of children) {
    if (syntheticGroups.has(child)) {
      total += countLeafDescendants(child, childrenByParent, syntheticGroups, visited);
    } else {
      const sub = childrenByParent.get(child);
      if (sub && sub.length > 0) {
        total += countLeafDescendants(child, childrenByParent, syntheticGroups, visited);
      } else {
        total += 1;
      }
    }
  }
  return total;
}

function computeArchitecturePositions(
  groups: VisualGroupNode[],
  leaves: VisualLeafNode[],
  edges: VisualEdgeItem[],
  layoutName: GraphLayoutName,
): Record<string, { x: number; y: number }> {
  const positions: Record<string, { x: number; y: number }> = {};

  // Positionable terminal elements: all visible leaves + any visible group that is collapsed (no visible children)
  const nonEmptyParentIds = new Set<string>();
  for (const l of leaves) {
    if (l.parentId) nonEmptyParentIds.add(l.parentId);
  }
  for (const g of groups) {
    if (g.parentId) nonEmptyParentIds.add(g.parentId);
  }

  const terminalIds: Array<{
    id: string;
    label: string;
    language: GraphNode['language'];
    kind: NodeKind | 'group';
    parentId: string | null;
    inDegree: number;
    outDegree: number;
    filePath: string;
  }> = [];

  for (const l of leaves) {
    terminalIds.push({
      id: l.node.id,
      label: l.node.name,
      language: l.node.language,
      kind: l.node.kind,
      parentId: l.parentId,
      inDegree: l.inDegree,
      outDegree: l.outDegree,
      filePath: l.node.file_path ?? '',
    });
  }
  for (const g of groups) {
    if (g.collapsed || !nonEmptyParentIds.has(g.id)) {
      terminalIds.push({
        id: g.id,
        label: g.label,
        language: g.language,
        kind: g.backingNode?.kind ?? 'package',
        parentId: g.parentId,
        inDegree: 0,
        outDegree: 0,
        filePath: g.fullName,
      });
    }
  }

  if (terminalIds.length === 0) return positions;

  const groupMap = new Map(groups.map((g) => [g.id, g]));
  const rootClusterOf = (parentId: string | null): string => {
    let cur = parentId;
    const seen = new Set<string>();
    let lastValid = parentId ?? '__root__';
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      lastValid = cur;
      cur = groupMap.get(cur)?.parentId ?? null;
    }
    return lastValid;
  };

  if (layoutName === 'clustered') {
    // Group terminal nodes by root cluster, arrange clusters in balanced 2D columns,
    // and space children inside each cluster using dependency rank
    const byCluster = new Map<string, typeof terminalIds>();
    for (const item of terminalIds) {
      const cid = rootClusterOf(item.parentId);
      const list = byCluster.get(cid) ?? [];
      list.push(item);
      byCluster.set(cid, list);
    }

    const clusters = Array.from(byCluster.entries()).sort((a, b) => {
      const langA = a[1][0]?.language ?? '';
      const langB = b[1][0]?.language ?? '';
      if (langA !== langB) return langA.localeCompare(langB);
      return b[1].length - a[1].length;
    });

    const clusterCols = Math.max(1, Math.min(3, Math.ceil(Math.sqrt(clusters.length))));
    const clusterGapX = 110;
    const clusterGapY = 100;
    const cellW = 210;
    const cellH = 86;

    // Precompute cluster bounding box dimensions
    const clusterBoxes = clusters.map(([cid, items]) => {
      // Sort items internally by architectural flow (sources at top -> sinks at bottom)
      items.sort((a, b) => {
        const scoreA = a.outDegree - a.inDegree;
        const scoreB = b.outDegree - b.inDegree;
        if (scoreA !== scoreB) return scoreB - scoreA;
        return a.label.localeCompare(b.label);
      });
      const innerCols = items.length <= 2 ? items.length : Math.min(3, Math.ceil(Math.sqrt(items.length)));
      const innerRows = Math.ceil(items.length / Math.max(1, innerCols));
      return {
        cid,
        items,
        innerCols,
        width: Math.max(240, innerCols * cellW + 50),
        height: Math.max(130, innerRows * cellH + 60),
      };
    });

    // Place cluster boxes row by row cleanly
    let curY = 80;
    for (let i = 0; i < clusterBoxes.length; i += clusterCols) {
      const rowSlice = clusterBoxes.slice(i, i + clusterCols);
      const rowHeight = Math.max(...rowSlice.map((b) => b.height));
      let curX = 100;
      for (const box of rowSlice) {
        box.items.forEach((item, idx) => {
          const col = idx % box.innerCols;
          const row = Math.floor(idx / box.innerCols);
          positions[item.id] = {
            x: curX + 115 + col * cellW,
            y: curY + 55 + row * cellH,
          };
        });
        curX += box.width + clusterGapX;
      }
      curY += rowHeight + clusterGapY;
    }
    return positions;
  }

  if (layoutName === 'hierarchy') {
    // Topological longest-path layering along dependency direction (source -> target)
    const idSet = new Set(terminalIds.map((t) => t.id));
    const adj = new Map<string, Set<string>>();
    const indeg = new Map<string, number>();
    for (const item of terminalIds) {
      adj.set(item.id, new Set());
      indeg.set(item.id, 0);
    }
    for (const edge of edges) {
      if (!DEPENDENCY_EDGE_KINDS.has(edge.kind)) continue;
      if (!idSet.has(edge.source) || !idSet.has(edge.target) || edge.source === edge.target) continue;
      if (!adj.get(edge.source)!.has(edge.target)) {
        adj.get(edge.source)!.add(edge.target);
        indeg.set(edge.target, (indeg.get(edge.target) ?? 0) + 1);
      }
    }

    // Kahn-like rank assignment breaking cycles deterministically by out-degree - in-degree
    const rank = new Map<string, number>();
    const remaining = new Set(idSet);
    let currentLayer = 0;
    while (remaining.size > 0) {
      let zeroIn = Array.from(remaining).filter((id) => (indeg.get(id) ?? 0) === 0);
      if (zeroIn.length === 0) {
        // Cycle break: pick node with highest net fan-out
        zeroIn = [
          Array.from(remaining).sort((a, b) => {
            const ta = terminalIds.find((t) => t.id === a)!;
            const tb = terminalIds.find((t) => t.id === b)!;
            return tb.outDegree - tb.inDegree - (ta.outDegree - ta.inDegree) || a.localeCompare(b);
          })[0],
        ];
      }
      for (const id of zeroIn) {
        rank.set(id, currentLayer);
        remaining.delete(id);
        for (const nxt of adj.get(id) ?? []) {
          if (remaining.has(nxt)) {
            indeg.set(nxt, Math.max(0, (indeg.get(nxt) ?? 1) - 1));
          }
        }
      }
      currentLayer += 1;
    }

    const layers = new Map<number, typeof terminalIds>();
    for (const item of terminalIds) {
      const r = rank.get(item.id) ?? 0;
      const bucket = layers.get(r) ?? [];
      bucket.push(item);
      layers.set(r, bucket);
    }

    const layerKeys = Array.from(layers.keys()).sort((a, b) => a - b);
    const maxWidthCount = Math.max(...layerKeys.map((k) => layers.get(k)!.length));
    const stepX = 225;
    const stepY = 145;
    const totalCanvasW = Math.max(600, maxWidthCount * stepX);

    layerKeys.forEach((lk, rowIdx) => {
      const rowItems = layers.get(lk)!.sort((a, b) => {
        const cA = rootClusterOf(a.parentId);
        const cB = rootClusterOf(b.parentId);
        if (cA !== cB) return cA.localeCompare(cB);
        return a.label.localeCompare(b.label);
      });
      const rowWidth = (rowItems.length - 1) * stepX;
      const startX = (totalCanvasW - rowWidth) / 2;
      rowItems.forEach((item, colIdx) => {
        positions[item.id] = {
          x: startX + colIdx * stepX,
          y: 90 + rowIdx * stepY,
        };
      });
    });
    return positions;
  }

  if (layoutName === 'layered') {
    // 4-tier architectural stratification inferred strictly from real path/kind/coupling metadata
    const classifyTier = (item: (typeof terminalIds)[number]): number => {
      const lower = `${item.label} ${item.filePath}`.toLowerCase();
      if (
        item.kind === 'project' ||
        /controller|routes|router|handler|api|endpoint|cli|main|app\.py/.test(lower) ||
        (item.inDegree === 0 && item.outDegree > 0)
      ) {
        return 0; // Entry / API / Presentation Tier
      }
      if (/service|manager|engine|orchestrat|worker|runner|processor/.test(lower) || (item.inDegree > 0 && item.outDegree > 0)) {
        return 1; // Application / Service Logic Tier
      }
      if (item.kind === 'interface' || /base|identifiable|model|entity|schema|repository|store|db|core/.test(lower) || (item.outDegree === 0 && item.inDegree > 0)) {
        return 3; // Core Domain Contracts & Data Entities Tier
      }
      return 2; // Supporting Modules / Helpers Tier
    };

    const tiers = new Map<number, typeof terminalIds>();
    for (const item of terminalIds) {
      const t = classifyTier(item);
      const list = tiers.get(t) ?? [];
      list.push(item);
      tiers.set(t, list);
    }

    const nonEmptyTiers = [0, 1, 2, 3].filter((t) => (tiers.get(t)?.length ?? 0) > 0);
    const stepX = 220;
    const stepY = 165;
    const maxCols = Math.max(1, ...nonEmptyTiers.map((t) => tiers.get(t)!.length));
    const spanW = Math.max(620, maxCols * stepX);

    nonEmptyTiers.forEach((tierKey, idx) => {
      const items = tiers.get(tierKey)!.sort((a, b) => a.language.localeCompare(b.language) || a.label.localeCompare(b.label));
      const rowW = (items.length - 1) * stepX;
      const startX = (spanW - rowW) / 2;
      items.forEach((item, cIdx) => {
        positions[item.id] = {
          x: startX + cIdx * stepX,
          y: 90 + idx * stepY,
        };
      });
    });
    return positions;
  }

  if (layoutName === 'circle') {
    const ordered = [...terminalIds].sort((a, b) => {
      if (a.language !== b.language) return a.language.localeCompare(b.language);
      const cA = rootClusterOf(a.parentId);
      const cB = rootClusterOf(b.parentId);
      if (cA !== cB) return cA.localeCompare(cB);
      return a.label.localeCompare(b.label);
    });
    const radius = Math.max(210, ordered.length * 32);
    const center = radius + 120;
    ordered.forEach((item, idx) => {
      const angle = (2 * Math.PI * idx) / ordered.length - Math.PI / 2;
      positions[item.id] = {
        x: Math.round(center + radius * Math.cos(angle)),
        y: Math.round(center + radius * Math.sin(angle)),
      };
    });
    return positions;
  }

  return positions;
}

export function extractRelatedSymbols(
  selectedNode: GraphNode | null,
  allNodes: GraphNode[],
  allEdges: GraphEdge[],
): RelatedSymbolsSummary {
  if (!selectedNode) {
    return { parentContainer: null, childSymbols: [], siblingSymbols: [] };
  }

  const nodeById = new Map(allNodes.map((n) => [n.id, n]));
  const containsChildren = new Map<string, GraphNode[]>();
  const containsParent = new Map<string, GraphNode>();

  for (const edge of allEdges) {
    if (edge.kind !== 'contains') continue;
    const src = nodeById.get(edge.source);
    const tgt = nodeById.get(edge.target);
    if (edge.source === selectedNode.id && !tgt) {
      const sep = edge.target.lastIndexOf('::');
      const shortName = sep >= 0 ? edge.target.slice(sep + 2) : edge.target;
      const inferredKind: NodeKind = shortName.includes('(')
        ? 'method'
        : selectedNode.kind === 'class' || selectedNode.kind === 'interface'
          ? 'method'
          : 'class';
      const stub: GraphNode = {
        id: edge.target,
        name: shortName,
        kind: inferredKind,
        language: selectedNode.language,
        file_path: selectedNode.file_path,
        start_line: edge.evidence_line,
        end_line: edge.evidence_line,
      };
      const list = containsChildren.get(edge.source) ?? [];
      list.push(stub);
      containsChildren.set(edge.source, list);
      continue;
    }
    if (edge.target === selectedNode.id && !src) {
      const inferredKind: NodeKind = edge.source.includes('::pkg::')
        ? 'package'
        : edge.source.includes('::')
          ? 'class'
          : 'file';
      const stub: GraphNode = {
        id: edge.source,
        name: edge.source.split('::').pop() ?? edge.source,
        kind: inferredKind,
        language: selectedNode.language,
        file_path: selectedNode.file_path,
        start_line: null,
        end_line: null,
      };
      containsParent.set(edge.target, stub);
      continue;
    }
    if (!src || !tgt) continue;
    const list = containsChildren.get(src.id) ?? [];
    list.push(tgt);
    containsChildren.set(src.id, list);
    containsParent.set(tgt.id, src);
  }

  // Augment strictly via canonical file_path / id hierarchy when contains edges aren't loaded
  const parentContainer =
    containsParent.get(selectedNode.id) ??
    (selectedNode.file_path
      ? allNodes.find(
          (n) =>
            n.id !== selectedNode.id &&
            ((selectedNode.kind === 'method' &&
              (n.kind === 'class' || n.kind === 'interface') &&
              selectedNode.id.startsWith(`${n.id}.`)) ||
              (selectedNode.kind !== 'file' &&
                n.kind === 'file' &&
                n.file_path === selectedNode.file_path)),
        ) ?? null
      : null);

  const directKids = containsChildren.get(selectedNode.id) ?? [];
  const inferredKids =
    directKids.length > 0
      ? directKids
      : allNodes.filter((n) => {
          if (n.id === selectedNode.id) return false;
          if (selectedNode.kind === 'file' && selectedNode.file_path) {
            return (
              n.file_path === selectedNode.file_path &&
              (n.kind === 'class' || n.kind === 'interface' || n.kind === 'function' || n.kind === 'method')
            );
          }
          if (selectedNode.kind === 'class' || selectedNode.kind === 'interface') {
            return n.kind === 'method' && n.id.startsWith(`${selectedNode.id}.`);
          }
          if (selectedNode.kind === 'package' || selectedNode.kind === 'module') {
            return n.metadata?.package_or_module === selectedNode.name;
          }
          return false;
        });

  const siblingSymbols =
    selectedNode.file_path && selectedNode.kind !== 'file'
      ? allNodes.filter(
          (n) =>
            n.id !== selectedNode.id &&
            n.file_path === selectedNode.file_path &&
            (n.kind === 'class' || n.kind === 'interface' || n.kind === 'function'),
        )
      : [];

  return {
    parentContainer,
    childSymbols: inferredKids.slice(0, 25),
    siblingSymbols: siblingSymbols.slice(0, 15),
  };
}
