import { deriveGroupInfo, getEdgeKind, getEdgeSource, getEdgeTarget, getNodeId, getNodeKind, getNodeLabel } from './architectureGraph.js';

function classifyEdgeConfidence(edgeKind) {
  if (edgeKind === 'imports' || edgeKind === 'inherits' || edgeKind === 'implements' || edgeKind === 'depends_on') {
    return 'confirmed';
  }
  if (edgeKind === 'calls') {
    return 'inferred';
  }
  return 'unresolved';
}

export function buildRepositoryDfdModels({ projectName = 'Analyzed Repository', nodes = [], edges = [], selectedModuleId = null }) {
  if (!nodes.length) {
    const emptyDiag = {
      id: 'repo-dfd-empty',
      title: `${projectName} — No Nodes Extracted`,
      subtitle: 'No analyzable Java or Python symbols were extracted for this run.',
      nodes: [],
      flows: [],
    };
    return { level0: emptyDiag, level1: emptyDiag, level2Map: {}, modules: [] };
  }

  // Group symbols into architectural modules (packages / folders)
  const moduleMap = new Map();
  const nodeToModuleId = new Map();

  for (const node of nodes) {
    const nid = getNodeId(node);
    const grp = deriveGroupInfo(node, 'auto') || { id: 'mod:root', label: 'root' };
    nodeToModuleId.set(nid, grp.id);
    if (!moduleMap.has(grp.id)) {
      moduleMap.set(grp.id, {
        id: grp.id,
        label: grp.label,
        members: [],
        languages: new Set(),
      });
    }
    const mod = moduleMap.get(grp.id);
    mod.members.push(node);
    if (node.language) mod.languages.add(node.language);
  }

  const modules = Array.from(moduleMap.values());

  // Identify boundary entry nodes (zero incoming edges) vs sink/storage modules
  const inCountByMod = new Map(modules.map((m) => [m.id, 0]));
  const outCountByMod = new Map(modules.map((m) => [m.id, 0]));
  const interModFlowsMap = new Map();
  const isolatedNodeCount = { count: 0 };

  const connectedNodeIds = new Set();
  for (const e of edges) {
    const src = getEdgeSource(e);
    const tgt = getEdgeTarget(e);
    connectedNodeIds.add(src);
    connectedNodeIds.add(tgt);

    const srcMod = nodeToModuleId.get(src);
    const tgtMod = nodeToModuleId.get(tgt);
    if (!srcMod || !tgtMod || srcMod === tgtMod) continue;

    const kind = getEdgeKind(e);
    const confidence = classifyEdgeConfidence(kind);
    const key = `${srcMod}->${tgtMod}`;
    inCountByMod.set(tgtMod, (inCountByMod.get(tgtMod) || 0) + 1);
    outCountByMod.set(srcMod, (outCountByMod.get(srcMod) || 0) + 1);

    if (!interModFlowsMap.has(key)) {
      interModFlowsMap.set(key, {
        id: `MF-${interModFlowsMap.size + 1}`,
        source: srcMod,
        target: tgtMod,
        kinds: new Set([kind]),
        count: 1,
        confidence,
      });
    } else {
      const f = interModFlowsMap.get(key);
      f.count += 1;
      f.kinds.add(kind);
      if (f.confidence !== 'confirmed' && confidence === 'confirmed') {
        f.confidence = 'confirmed';
      }
    }
  }

  for (const n of nodes) {
    if (!connectedNodeIds.has(getNodeId(n))) isolatedNodeCount.count += 1;
  }

  // Level 0 Context Diagram
  const level0 = {
    id: 'repo-dfd-l0',
    title: `${projectName} Level 0 — Repository Context`,
    subtitle: 'Static boundary between external inputs, the analyzed repository system, and unresolved runtime boundaries.',
    nodes: [
      {
        id: 'R-E1',
        kind: 'entity',
        label: 'Callers / External Consumers',
        description: 'External callers or entry scripts invoking repository entry modules.',
        x: 80,
        y: 190,
      },
      {
        id: 'R-P0',
        code: '0',
        kind: 'process',
        label: projectName,
        description: `${nodes.length} extracted symbols across ${modules.length} module groups and ${edges.length} static edges.`,
        x: 420,
        y: 185,
      },
      {
        id: 'R-D1',
        code: 'D?',
        kind: 'datastore',
        label: 'External / Dynamic Boundaries',
        description: `${isolatedNodeCount.count} disconnected symbols or dynamic runtime targets not statically resolved.`,
        x: 760,
        y: 190,
      },
    ],
    flows: [
      { id: 'RF0-1', source: 'R-E1', target: 'R-P0', label: `Entry symbols (${modules.filter((m) => (inCountByMod.get(m.id) || 0) === 0).length} root modules)`, confidence: 'inferred' },
      ...(isolatedNodeCount.count > 0
        ? [{ id: 'RF0-2', source: 'R-P0', target: 'R-D1', label: `${isolatedNodeCount.count} unresolved / disconnected symbols`, confidence: 'unresolved' }]
        : []),
    ],
  };

  // Level 1 Module Flow Diagram
  const cols = Math.max(1, Math.min(3, Math.ceil(Math.sqrt(modules.length))));
  const l1Nodes = modules.map((mod, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const isStoreLike = /repo|store|dao|db|cache|model/i.test(mod.label);
    return {
      id: mod.id,
      code: `M${idx + 1}`,
      kind: isStoreLike ? 'datastore' : 'process',
      drillable: true,
      label: mod.label,
      description: `${mod.members.length} symbols (${Array.from(mod.languages).join(', ') || 'unknown'}). Click to drill into Level 2.`,
      x: 110 + col * 300,
      y: 90 + row * 170,
    };
  });

  const l1Flows = Array.from(interModFlowsMap.values()).map((f) => ({
    id: f.id,
    source: f.source,
    target: f.target,
    label: `${Array.from(f.kinds).join('/')} (${f.count})`,
    confidence: f.confidence,
  }));

  if (isolatedNodeCount.count > 0) {
    l1Nodes.push({
      id: 'R-UNRESOLVED',
      code: '?',
      kind: 'entity',
      label: `Unresolved / Isolated (${isolatedNodeCount.count})`,
      description: 'Symbols with zero incoming or outgoing static edges (e.g. reflection, framework entry points, or dead code).',
      x: 110 + cols * 290,
      y: 90,
    });
  }

  const level1 = {
    id: 'repo-dfd-l1',
    title: `${projectName} Level 1 — Module Data & Dependency Flows`,
    subtitle: 'Inter-module confirmed (imports/inherits/depends_on), inferred (calls), and unresolved static flows.',
    nodes: l1Nodes,
    flows: l1Flows,
  };

  // Level 2 Module Symbol Drill-Downs
  const level2Map = {};
  for (const mod of modules) {
    const members = mod.members.slice(0, 18);
    const memberIds = new Set(members.map((m) => getNodeId(m)));
    const mCols = Math.max(1, Math.min(3, Math.ceil(Math.sqrt(members.length))));
    const mNodes = members.map((n, idx) => {
      const nid = getNodeId(n);
      const col = idx % mCols;
      const row = Math.floor(idx / mCols);
      const kind = getNodeKind(n);
      const dfdKind = /store|dao|repository|db/i.test(getNodeLabel(n))
        ? 'datastore'
        : kind === 'file' || kind === 'module'
        ? 'entity'
        : 'process';
      return {
        id: nid,
        code: `${idx + 1}`,
        kind: dfdKind,
        label: getNodeLabel(n),
        description: `${n.qualified_name || nid} (${kind})`,
        x: 90 + col * 285,
        y: 85 + row * 145,
        sourceFiles: n.file_path ? [n.file_path] : [],
      };
    });

    const mFlows = edges
      .filter((e) => memberIds.has(getEdgeSource(e)) && memberIds.has(getEdgeTarget(e)))
      .slice(0, 40)
      .map((e, idx) => {
        const k = getEdgeKind(e);
        return {
          id: `L2F-${idx}`,
          source: getEdgeSource(e),
          target: getEdgeTarget(e),
          label: k,
          confidence: classifyEdgeConfidence(k),
        };
      });

    level2Map[mod.id] = {
      id: `repo-l2-${mod.id}`,
      title: `Level 2 — Module ${mod.label}`,
      subtitle: `Internal static flows across ${members.length}${mod.members.length > 18 ? ` of ${mod.members.length}` : ''} symbols.`,
      nodes: mNodes,
      flows: mFlows,
    };
  }

  return {
    level0,
    level1,
    level2Map,
    modules,
    activeLevel2Id: selectedModuleId && level2Map[selectedModuleId] ? selectedModuleId : modules[0]?.id || null,
  };
}
