import type {
  DfdDiagramDefinition,
  DfdFlow,
  DfdFlowConfidence,
  DfdLevel,
  DfdNode,
  DfdTierGroup,
} from '@/data/codeatlasDfdModel';
import type { DiagnosticWarning, GraphEdge, GraphNode, JsonReportResponse } from '@/types/api';

export interface RepositoryComponentSummary {
  id: string;
  code: string;
  name: string;
  language: GraphNode['language'];
  filePath: string | null;
}

function classifyRoleFromPath(node: GraphNode): 'external_entity' | 'process' | 'data_store' {
  const lower = `${node.name} ${node.file_path ?? ''}`.toLowerCase();
  // Data Access Objects (DAO) are active processing components; models, schemas, repositories, and DB connections represent stores
  if (/(^|[/._-])(model|models|entity|entities|schema|repository|store|database|db|dbconnection|persistence)([/._-]|$)/.test(lower)) {
    return 'data_store';
  }
  return 'process';
}

function summarizeEdgeKindPayload(edge: GraphEdge): {
  label: string;
  confidence: DfdFlowConfidence;
  description: string;
} {
  if (edge.kind === 'calls' && edge.confidence === 'static') {
    return {
      label: 'calls (static)',
      confidence: 'confirmed',
      description: 'Statically resolved invocation site from source AST.',
    };
  }
  if (edge.kind === 'imports' || edge.kind === 'inherits' || edge.kind === 'implements') {
    return {
      label: `${edge.kind} (${edge.confidence})`,
      confidence: edge.confidence === 'unresolved_external' ? 'unresolved' : 'confirmed',
      description: `Verified static ${edge.kind} declaration in source.`,
    };
  }
  if (edge.kind === 'depends_on') {
    const basis = edge.derived_from?.length ? edge.derived_from.join('+') : 'static refs';
    return {
      label: `flow inferred (${basis})`,
      confidence: 'inferred',
      description: `Component interaction statically inferred from aggregated ${basis} edges (runtime data payloads are not evaluated).`,
    };
  }
  return {
    label: `${edge.kind} (${edge.confidence})`,
    confidence: edge.confidence === 'unresolved_external' ? 'unresolved' : 'inferred',
    description: `Statically extracted ${edge.kind} relationship.`,
  };
}

export function listRepositoryLevel1Components(
  report: JsonReportResponse | null,
): RepositoryComponentSummary[] {
  if (!report) return [];
  const files = report.nodes
    .filter((n) => n.kind === 'file')
    .sort((a, b) => a.name.localeCompare(b.name));
  return files.map((f, idx) => ({
    id: f.id,
    code: `${idx + 1}.0`,
    name: f.name,
    language: f.language,
    filePath: f.file_path,
  }));
}

export function buildRepositoryDfd(
  report: JsonReportResponse,
  level: DfdLevel,
  selectedComponentId: string | null,
): DfdDiagramDefinition {
  const fileNodes = report.nodes.filter((n) => n.kind === 'file');
  const warnings = report.diagnostics?.warnings ?? [];
  const unresolvedWarnings = warnings.filter(
    (w) => w.category === 'UNRESOLVED_CALL' || w.category === 'MALFORMED_FILE',
  );
  const externalWarnings = warnings.filter(
    (w) => w.category === 'EXTERNAL_IMPORT' || w.category === 'EXTERNAL_CALL',
  );

  if (level === 0) {
    return buildRepositoryLevel0(report, fileNodes, externalWarnings, unresolvedWarnings);
  }
  if (level === 1) {
    return buildRepositoryLevel1(report, fileNodes, externalWarnings, unresolvedWarnings);
  }
  return buildRepositoryLevel2(
    report,
    fileNodes,
    selectedComponentId,
    warnings,
  );
}

function buildRepositoryLevel0(
  report: JsonReportResponse,
  fileNodes: GraphNode[],
  externalWarnings: DiagnosticWarning[],
  unresolvedWarnings: DiagnosticWarning[],
): DfdDiagramDefinition {
  const nodes: DfdNode[] = [];
  const flows: DfdFlow[] = [];

  const entryFiles = fileNodes.filter((n) =>
    /(controller|route|router|api|endpoint|main|cli|gateway)/i.test(`${n.name} ${n.file_path ?? ''}`),
  );
  const storeFiles = fileNodes.filter((n) => classifyRoleFromPath(n) === 'data_store');

  nodes.push({
    id: 'REPO_P0',
    code: '0',
    label: report.project_name,
    kind: 'process',
    description: `Analyzed repository (${report.summary.total_nodes} nodes, ${report.summary.total_edges} edges, ${report.summary.cycle_count} cycle(s)).`,
    x: 490,
    y: 220,
    width: 240,
    height: 92,
    runtimeBadge: `${fileNodes.length} files`,
    sourceFiles: fileNodes.slice(0, 12).map((f) => f.file_path ?? f.id),
    apiEndpoints: [],
  });

  if (entryFiles.length > 0) {
    nodes.push({
      id: 'REPO_EXT_CALLERS',
      code: 'E1',
      label: 'Inferred Entry Callers',
      kind: 'external_entity',
      confidence: 'inferred',
      description: `External callers inferred from entry/controller/route modules (${entryFiles.map((e) => e.name).join(', ')}). Runtime request payloads are not inspected statically.`,
      x: 110,
      y: 220,
      sourceFiles: entryFiles.map((f) => f.file_path ?? f.id),
      apiEndpoints: [],
    });
    flows.push({
      id: 'r0-entry',
      source: 'REPO_EXT_CALLERS',
      target: 'REPO_P0',
      label: `Entry Invocation (${entryFiles.length} entry module${entryFiles.length > 1 ? 's' : ''})`,
      dataPayload: 'Inferred from route/controller naming',
      confidence: 'inferred',
      description: 'Inferred boundary interaction based on controller/route/gateway source files.',
      evidence: entryFiles.map((f) => f.file_path ?? f.name).join(', '),
    });
  }

  if (storeFiles.length > 0) {
    nodes.push({
      id: 'REPO_DATA_MODELS',
      code: 'D1',
      label: 'Model / Data Entities',
      kind: 'data_store',
      confidence: 'inferred',
      description: `Repository model/entity/store modules identified by static naming/structure (${storeFiles.map((s) => s.name).join(', ')}).`,
      x: 490,
      y: 410,
      sourceFiles: storeFiles.map((f) => f.file_path ?? f.id),
      apiEndpoints: [],
    });
    const storeIds = new Set(storeFiles.map((s) => s.id));
    const inboundEdges = report.edges.filter(
      (e) => e.kind === 'depends_on' && storeIds.has(e.target) && !storeIds.has(e.source),
    );
    flows.push({
      id: 'r0-store',
      source: 'REPO_P0',
      target: 'REPO_DATA_MODELS',
      label:
        inboundEdges.length > 0
          ? `${inboundEdges.length} static refs to models`
          : 'Defined model schemas',
      dataPayload: storeFiles.map((s) => s.name).join(', '),
      confidence: 'inferred',
      description: 'Static dependency references targeting model/entity files (read/write direction cannot be guaranteed without runtime dataflow tracking).',
      evidence: inboundEdges.slice(0, 4).map((e) => `${e.evidence_file ?? ''}:${e.evidence_line ?? ''}`).join(', '),
    });
  }

  if (externalWarnings.length > 0) {
    nodes.push({
      id: 'REPO_EXT_LIBS',
      code: 'E2',
      label: `External Libraries (${externalWarnings.length})`,
      kind: 'external_entity',
      confidence: 'confirmed',
      description: 'External standard-library or third-party imports/calls recorded as boundary diagnostics outside uploaded repository scope.',
      x: 880,
      y: 130,
      sourceFiles: Array.from(new Set(externalWarnings.map((w) => w.file_path))),
      apiEndpoints: [],
    });
    flows.push({
      id: 'r0-ext',
      source: 'REPO_P0',
      target: 'REPO_EXT_LIBS',
      label: `${externalWarnings.length} external boundary call(s)/import(s)`,
      dataPayload: externalWarnings
        .slice(0, 3)
        .map((w) => w.message)
        .join('; '),
      confidence: 'confirmed',
      description: 'External library references flagged by static parsers.',
      evidence: externalWarnings
        .slice(0, 4)
        .map((w) => `${w.file_path}${w.line ? `:${w.line}` : ''}`)
        .join(', '),
    });
  }

  if (unresolvedWarnings.length > 0) {
    nodes.push({
      id: 'REPO_UNRESOLVED',
      code: 'E?',
      label: `Unresolved Flows (${unresolvedWarnings.length})`,
      kind: 'external_entity',
      confidence: 'unresolved',
      description:
        'Dynamic dispatch, reflection (Class.forName / importlib), or unannotated receiver calls that static AST analysis honestly marks unresolved.',
      x: 880,
      y: 310,
      sourceFiles: Array.from(new Set(unresolvedWarnings.map((w) => w.file_path))),
      apiEndpoints: [],
    });
    flows.push({
      id: 'r0-unresolved',
      source: 'REPO_P0',
      target: 'REPO_UNRESOLVED',
      label: `${unresolvedWarnings.length} unresolved runtime reference(s)`,
      dataPayload: unresolvedWarnings
        .slice(0, 3)
        .map((w) => w.message)
        .join('; '),
      confidence: 'unresolved',
      description: 'Cannot be statically resolved without runtime execution or type annotations.',
      evidence: unresolvedWarnings
        .slice(0, 4)
        .map((w) => `${w.file_path}${w.line ? `:${w.line}` : ''}`)
        .join(', '),
    });
  }

  return {
    title: `Level 0 — Context Diagram (${report.project_name})`,
    subtitle:
      'Repository-level context inferred strictly from analyzed files, model entities, external boundaries, and unresolved diagnostic warnings.',
    level: 0,
    scopeId: report.project_id,
    nodes,
    flows,
    groups: [],
    caveat:
      'Static AST parsing observes imports, inheritance, and call sites, not live runtime values. Unresolved calls and external libraries are shown explicitly rather than guessed.',
  };
}

function buildRepositoryLevel1(
  report: JsonReportResponse,
  fileNodes: GraphNode[],
  externalWarnings: DiagnosticWarning[],
  unresolvedWarnings: DiagnosticWarning[],
): DfdDiagramDefinition {
  if (fileNodes.length === 0) {
    return {
      title: `Level 1 — Static Component Flows (${report.project_name})`,
      subtitle: 'No parsed source files found in this project run.',
      level: 1,
      scopeId: report.project_id,
      nodes: [],
      flows: [],
      groups: [],
      caveat: 'Upload a repository containing valid .java or .py files to inspect component flows.',
    };
  }

  const metricById = new Map(report.node_metrics.map((m) => [m.node_id, m]));
  // Cap large repositories cleanly to the top 16 files by total degree so labels never overlap
  const sortedFiles = [...fileNodes].sort((a, b) => {
    const degA = metricById.get(a.id)?.total_degree ?? 0;
    const degB = metricById.get(b.id)?.total_degree ?? 0;
    return degB - degA || a.name.localeCompare(b.name);
  });
  const selectedFiles = sortedFiles.slice(0, 16);
  const selectedIds = new Set(selectedFiles.map((f) => f.id));

  // Topological longest-path horizontal layering (left-to-right data flow)
  const depEdges = report.edges.filter(
    (e) =>
      e.kind === 'depends_on' &&
      selectedIds.has(e.source) &&
      selectedIds.has(e.target) &&
      e.source !== e.target,
  );
  const rawCallOrImportEdges = report.edges.filter(
    (e) =>
      (e.kind === 'calls' || e.kind === 'imports') &&
      selectedIds.has(e.source) &&
      selectedIds.has(e.target) &&
      e.source !== e.target,
  );

  // Use depends_on when available; fall back to file-to-file imports/calls if depends_on empty
  const activeEdges = depEdges.length > 0 ? depEdges : rawCallOrImportEdges;

  // Map file pairs backed by concrete static call sites in the underlying symbol graph
  const callCountsByFilePair = new Map<string, number>();
  const nodeFileById = new Map(report.nodes.map((n) => [n.id, n.file_path ?? n.id]));
  for (const edge of report.edges) {
    if (edge.kind !== 'calls' || edge.confidence !== 'static') continue;
    const sf = nodeFileById.get(edge.source);
    const tf = nodeFileById.get(edge.target);
    if (!sf || !tf || sf === tf || !selectedIds.has(sf) || !selectedIds.has(tf)) continue;
    const key = `${sf}=>${tf}`;
    callCountsByFilePair.set(key, (callCountsByFilePair.get(key) ?? 0) + 1);
  }

  // Assign topological column depths along activeEdges so chains flow cleanly left-to-right
  const adj = new Map<string, Set<string>>();
  const indeg = new Map<string, number>();
  for (const f of selectedFiles) {
    adj.set(f.id, new Set());
    indeg.set(f.id, 0);
  }
  for (const e of activeEdges) {
    if (!adj.get(e.source)?.has(e.target)) {
      adj.get(e.source)?.add(e.target);
      indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1);
    }
  }

  const depthByFileId = new Map<string, number>();
  const remaining = new Set(selectedFiles.map((f) => f.id));
  let curCol = 0;
  while (remaining.size > 0) {
    let layer = Array.from(remaining).filter((id) => (indeg.get(id) ?? 0) === 0);
    if (layer.length === 0) {
      // Break any cycle cleanly by net fan-out
      layer = [
        Array.from(remaining).sort((a, b) => {
          const ma = metricById.get(a);
          const mb = metricById.get(b);
          const netA = (ma?.out_degree ?? 0) - (ma?.in_degree ?? 0);
          const netB = (mb?.out_degree ?? 0) - (mb?.in_degree ?? 0);
          return netB - netA || a.localeCompare(b);
        })[0],
      ];
    }
    for (const id of layer) {
      depthByFileId.set(id, curCol);
      remaining.delete(id);
      for (const nxt of adj.get(id) ?? []) {
        if (remaining.has(nxt)) {
          indeg.set(nxt, Math.max(0, (indeg.get(nxt) ?? 1) - 1));
        }
      }
    }
    curCol += 1;
  }

  const maxDepth = Math.max(1, ...Array.from(depthByFileId.values()));
  const columns = new Map<number, GraphNode[]>();
  for (const file of selectedFiles) {
    const role = classifyRoleFromPath(file);
    const rawDepth = depthByFileId.get(file.id) ?? 0;
    // Push passive data stores to the rightmost tier unless they already sit at maxDepth
    const colIdx = role === 'data_store' ? Math.max(rawDepth, maxDepth) : rawDepth;
    const list = columns.get(colIdx) ?? [];
    list.push(file);
    columns.set(colIdx, list);
  }

  const sortedColKeys = Array.from(columns.keys()).sort((a, b) => a - b);
  const groupsMap = new Map<string, DfdTierGroup>();
  const nodes: DfdNode[] = [];

  let seq = 1;
  const colStepX = 320;
  const maxRowsInAnyCol = Math.max(1, ...Array.from(columns.values()).map((c) => c.length));

  sortedColKeys.forEach((colKey, visualColIdx) => {
    const colFiles = columns.get(colKey)!;
    // Vertically center sparser columns against the tallest column for visual balance
    const colHeight = colFiles.length * 135;
    const maxTotalHeight = maxRowsInAnyCol * 135;
    const startY = 85 + Math.round((maxTotalHeight - colHeight) / 2);

    colFiles.forEach((file, rowIdx) => {
      const role = classifyRoleFromPath(file);
      const m = metricById.get(file.id);
      const code = role === 'data_store' ? `D${seq}` : `${seq}.0`;
      const tierKey = file.language;
      if (!groupsMap.has(tierKey)) {
        groupsMap.set(tierKey, {
          id: `grp-lang-${tierKey}`,
          label: `${tierKey.toUpperCase()} Components`,
          tierKey,
          nodeIds: [],
        });
      }
      groupsMap.get(tierKey)!.nodeIds.push(file.id);

      nodes.push({
        id: file.id,
        code,
        label: file.name,
        kind: role,
        tier: tierKey,
        drilldownLevel2Id: file.id,
        confidence: role === 'data_store' ? 'inferred' : 'confirmed',
        description:
          role === 'data_store'
            ? `Inferred model/data-store module (${file.file_path ?? file.id}).`
            : `Source component (${file.file_path ?? file.id}) with ${m?.in_degree ?? 0} incoming and ${m?.out_degree ?? 0} outgoing dependencies.`,
        x: 90 + visualColIdx * colStepX,
        y: startY + rowIdx * 135,
        runtimeBadge: m?.in_cycle ? 'Cycle' : file.language.toUpperCase(),
        sourceFiles: [file.file_path ?? file.id],
        apiEndpoints: [],
      });
      seq += 1;
    });
  });

  const flows: DfdFlow[] = [];
  const seenFlows = new Set<string>();
  const targetRoleMap = new Map(nodes.map((n) => [n.id, n.kind]));
  for (const edge of activeEdges) {
    const key = `${edge.source}=>${edge.target}`;
    if (seenFlows.has(key)) continue;
    seenFlows.add(key);

    const staticCallCount = callCountsByFilePair.get(key) ?? 0;
    const targetIsStore = targetRoleMap.get(edge.target) === 'data_store';
    const meta = summarizeEdgeKindPayload(edge);

    // Promote direct static call flows between processes/stores (while keeping pure entity/import links inferred)
    const promotedConfidence: DfdFlowConfidence =
      staticCallCount > 0 && !targetIsStore
        ? 'confirmed'
        : staticCallCount > 0 && targetIsStore && edge.target.toLowerCase().includes('db')
          ? 'confirmed'
          : meta.confidence;
    const label =
      promotedConfidence === 'confirmed' && staticCallCount > 0
        ? `${staticCallCount} static call${staticCallCount > 1 ? 's' : ''}`
        : targetIsStore
          ? `entity flow (${staticCallCount > 0 ? `${staticCallCount} calls` : 'imports'})`
          : meta.label;

    flows.push({
      id: `rf1-${flows.length + 1}`,
      source: edge.source,
      target: edge.target,
      label,
      dataPayload: edge.derived_from?.length
        ? `Derived from ${edge.derived_from.join(', ')}${staticCallCount > 0 ? ` (${staticCallCount} call sites)` : ''}`
        : `${edge.kind} evidence`,
      confidence: promotedConfidence,
      description:
        promotedConfidence === 'confirmed'
          ? `Confirmed static invocation flow backed by ${staticCallCount} resolved AST call site(s).`
          : meta.description,
      evidence:
        edge.evidence_file && edge.evidence_line
          ? `${edge.evidence_file}:L${edge.evidence_line}`
          : edge.evidence_file ?? undefined,
    });
  }

  const maxColHeight = maxRowsInAnyCol * 135;
  if (externalWarnings.length > 0) {
    const extId = 'REPO_L1_EXTERNAL';
    nodes.push({
      id: extId,
      code: 'E_EXT',
      label: `External APIs / Libs (${externalWarnings.length})`,
      kind: 'external_entity',
      confidence: 'confirmed',
      description: 'Third-party/stdlib symbols outside uploaded repository scope referenced in parser diagnostics.',
      x: 1160,
      y: 120,
      sourceFiles: Array.from(new Set(externalWarnings.map((w) => w.file_path))),
      apiEndpoints: [],
    });
    const byFile = new Map<string, DiagnosticWarning[]>();
    for (const w of externalWarnings) {
      if (!selectedIds.has(w.file_path)) continue;
      const list = byFile.get(w.file_path) ?? [];
      list.push(w);
      byFile.set(w.file_path, list);
    }
    for (const [filePath, list] of byFile.entries()) {
      flows.push({
        id: `rf1-ext-${filePath}`,
        source: filePath,
        target: extId,
        label: `${list.length} external ref(s)`,
        dataPayload: list.slice(0, 2).map((w) => w.message).join('; '),
        confidence: 'confirmed',
        description: 'External library import/call detected statically.',
        evidence: list.slice(0, 3).map((w) => `${w.file_path}${w.line ? `:L${w.line}` : ''}`).join(', '),
      });
    }
  }

  if (unresolvedWarnings.length > 0) {
    const unresId = 'REPO_L1_UNRESOLVED';
    nodes.push({
      id: unresId,
      code: 'E?',
      label: `Unresolved Calls (${unresolvedWarnings.length})`,
      kind: 'external_entity',
      confidence: 'unresolved',
      description:
        'Calls/imports that static AST analysis could not resolve deterministically (e.g. reflection, super(), or duck-typed receivers).',
      x: 1160,
      y: Math.max(280, Math.min(440, maxColHeight)),
      sourceFiles: Array.from(new Set(unresolvedWarnings.map((w) => w.file_path))),
      apiEndpoints: [],
    });
    const byFile = new Map<string, DiagnosticWarning[]>();
    for (const w of unresolvedWarnings) {
      if (!selectedIds.has(w.file_path)) continue;
      const list = byFile.get(w.file_path) ?? [];
      list.push(w);
      byFile.set(w.file_path, list);
    }
    for (const [filePath, list] of byFile.entries()) {
      flows.push({
        id: `rf1-unres-${filePath}`,
        source: filePath,
        target: unresId,
        label: `${list.length} unresolved call(s)`,
        dataPayload: list.slice(0, 2).map((w) => w.message).join('; '),
        confidence: 'unresolved',
        description: 'Static parser recorded an explicit unresolved boundary instead of fabricating an edge.',
        evidence: list.slice(0, 3).map((w) => `${w.file_path}${w.line ? `:L${w.line}` : ''}`).join(', '),
      });
    }
  }

  const truncatedNote =
    fileNodes.length > selectedFiles.length
      ? ` Showing top ${selectedFiles.length} of ${fileNodes.length} files by coupling degree.`
      : '';

  return {
    title: `Level 1 — Repository Component Flow (${report.project_name})`,
    subtitle: `Static module interactions and candidate data entities.${truncatedNote} Click any component to inspect or drill down to Level 2.`,
    level: 1,
    scopeId: report.project_id,
    nodes,
    flows,
    groups: Array.from(groupsMap.values()),
    caveat:
      'Green/Cyan arrows indicate statically confirmed imports/calls; Violet dashed arrows indicate depends_on flows inferred from static edges; Amber dashed arrows mark unresolved runtime behavior.',
  };
}

function buildRepositoryLevel2(
  report: JsonReportResponse,
  fileNodes: GraphNode[],
  selectedComponentId: string | null,
  warnings: DiagnosticWarning[],
): DfdDiagramDefinition {
  const targetFile =
    fileNodes.find((f) => f.id === selectedComponentId) ?? fileNodes[0] ?? null;

  if (!targetFile) {
    return {
      title: `Level 2 — Component Detail (${report.project_name})`,
      subtitle: 'No source file available for Level 2 drill-down.',
      level: 2,
      scopeId: report.project_id,
      nodes: [],
      flows: [],
      groups: [],
      caveat: 'Upload a valid archive to inspect internal symbol flows.',
    };
  }

  const nodeById = new Map(report.nodes.map((n) => [n.id, n]));
  const internalSymbols = report.nodes.filter(
    (n) =>
      n.id !== targetFile.id &&
      n.file_path === targetFile.file_path &&
      (n.kind === 'class' || n.kind === 'interface' || n.kind === 'function' || n.kind === 'method'),
  );
  const symbolSet = new Set([targetFile.id, ...internalSymbols.map((s) => s.id)]);

  // Collect real cross-boundary incoming & outgoing dependency edges
  const incomingEdges = report.edges.filter(
    (e) => e.kind !== 'contains' && symbolSet.has(e.target) && !symbolSet.has(e.source),
  );
  const outgoingEdges = report.edges.filter(
    (e) => e.kind !== 'contains' && symbolSet.has(e.source) && !symbolSet.has(e.target),
  );
  const internalEdges = report.edges.filter(
    (e) => e.kind !== 'contains' && symbolSet.has(e.source) && symbolSet.has(e.target) && e.source !== e.target,
  );
  const fileWarnings = warnings.filter((w) => w.file_path === targetFile.file_path);

  const nodes: DfdNode[] = [];
  const flows: DfdFlow[] = [];
  const renderedIds = new Set<string>();

  // Left column: External / Upstream callers
  const uniqueSources = Array.from(new Set(incomingEdges.map((e) => e.source))).slice(0, 8);
  uniqueSources.forEach((srcId, idx) => {
    const srcNode = nodeById.get(srcId);
    if (!srcNode || renderedIds.has(srcId)) return;
    renderedIds.add(srcId);
    nodes.push({
      id: srcId,
      code: `IN.${idx + 1}`,
      label: srcNode.name,
      kind: 'external_entity',
      confidence: 'confirmed',
      description: `Upstream caller/dependent (${srcNode.kind}) referencing ${targetFile.name}.`,
      x: 90,
      y: 95 + idx * 115,
      sourceFiles: srcNode.file_path ? [srcNode.file_path] : [],
      apiEndpoints: [],
    });
  });

  // Center column: Internal classes, interfaces, functions, methods (or file node if no symbols)
  const centerItems = internalSymbols.length > 0 ? internalSymbols.slice(0, 10) : [targetFile];
  centerItems.forEach((sym, idx) => {
    if (renderedIds.has(sym.id)) return;
    renderedIds.add(sym.id);
    const kind = classifyRoleFromPath(sym);
    nodes.push({
      id: sym.id,
      code: `2.${idx + 1}`,
      label: sym.kind === 'method' || sym.kind === 'function' ? `${sym.name}()` : sym.name,
      kind,
      confidence: 'confirmed',
      description: `${sym.kind} in ${sym.file_path ?? targetFile.id}${sym.start_line ? ` (L${sym.start_line}–L${sym.end_line})` : ''}.`,
      x: 470,
      y: 85 + idx * 105,
      runtimeBadge: sym.kind,
      sourceFiles: sym.file_path ? [sym.file_path] : [],
      apiEndpoints: [],
    });
  });

  // Right column: Outgoing targets + file diagnostics (unresolved/external)
  const uniqueTargets = Array.from(new Set(outgoingEdges.map((e) => e.target))).slice(0, 8);
  uniqueTargets.forEach((tgtId, idx) => {
    const tgtNode = nodeById.get(tgtId);
    if (!tgtNode || renderedIds.has(tgtId)) return;
    renderedIds.add(tgtId);
    const tgtKind = classifyRoleFromPath(tgtNode);
    nodes.push({
      id: tgtId,
      code: tgtKind === 'data_store' ? `D.${idx + 1}` : `OUT.${idx + 1}`,
      label: tgtNode.name,
      kind: tgtKind === 'data_store' ? 'data_store' : 'external_entity',
      confidence: 'confirmed',
      description: `Downstream target (${tgtNode.kind}) referenced by ${targetFile.name}.`,
      x: 870,
      y: 95 + idx * 115,
      sourceFiles: tgtNode.file_path ? [tgtNode.file_path] : [],
      apiEndpoints: [],
    });
  });

  if (fileWarnings.length > 0) {
    const warnId = `WARN::${targetFile.id}`;
    nodes.push({
      id: warnId,
      code: 'E?',
      label: `Unresolved / External (${fileWarnings.length})`,
      kind: 'external_entity',
      confidence: 'unresolved',
      description: fileWarnings.map((w) => `[${w.category}] L${w.line ?? '?'}: ${w.message}`).join(' | '),
      x: 870,
      y: 95 + uniqueTargets.length * 115,
      sourceFiles: [targetFile.file_path ?? targetFile.id],
      apiEndpoints: [],
    });
    flows.push({
      id: 'rl2-warn',
      source: centerItems[0].id,
      target: warnId,
      label: `${fileWarnings.length} unresolved/external ref(s)`,
      dataPayload: fileWarnings.slice(0, 2).map((w) => w.message).join('; '),
      confidence: 'unresolved',
      description: 'Parser warnings where target resolution lies outside static repository certainty.',
      evidence: fileWarnings.map((w) => `${w.file_path}:L${w.line ?? '?'}`).join(', '),
    });
  }

  const addFlowIfVisible = (edge: GraphEdge, prefix: string, idx: number) => {
    const src = renderedIds.has(edge.source)
      ? edge.source
      : symbolSet.has(edge.source)
        ? centerItems[0]?.id
        : undefined;
    const tgt = renderedIds.has(edge.target)
      ? edge.target
      : symbolSet.has(edge.target)
        ? centerItems[0]?.id
        : undefined;
    if (!src || !tgt || src === tgt) return;
    const meta = summarizeEdgeKindPayload(edge);
    flows.push({
      id: `${prefix}-${idx}`,
      source: src,
      target: tgt,
      label: meta.label,
      dataPayload: `${edge.kind} (${edge.confidence})`,
      confidence: meta.confidence,
      description: meta.description,
      evidence:
        edge.evidence_file && edge.evidence_line
          ? `${edge.evidence_file}:L${edge.evidence_line}`
          : edge.evidence_file ?? undefined,
    });
  };

  incomingEdges.slice(0, 16).forEach((e, i) => addFlowIfVisible(e, 'rl2-in', i));
  internalEdges.slice(0, 16).forEach((e, i) => addFlowIfVisible(e, 'rl2-int', i));
  outgoingEdges.slice(0, 16).forEach((e, i) => addFlowIfVisible(e, 'rl2-out', i));

  return {
    title: `Level 2 — Component Drill-Down: ${targetFile.name}`,
    subtitle: `Internal classes/methods, incoming callers, outgoing targets, and unresolved static boundaries in ${targetFile.file_path ?? targetFile.id}.`,
    level: 2,
    scopeId: targetFile.id,
    nodes,
    flows,
    groups: [],
    caveat:
      'Shows only symbols and edges verified in GraphNode/GraphEdge persistence and ParseDiagnostics. Empty call paths or dynamic receivers remain unresolved rather than guessed.',
  };
}
