import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, LocateFixed, ZoomIn, ZoomOut } from 'lucide-react';
import { Button, Tooltip } from '@/components/ui';
import type { DfdDiagramDefinition, DfdFlow, DfdNode } from '@/data/codeatlasDfdModel';

export interface DfdCanvasProps {
  diagram: DfdDiagramDefinition;
  selectedNodeId: string | null;
  selectedFlowId: string | null;
  searchQuery: string;
  collapsedGroupIds: Set<string>;
  onSelectNode: (nodeId: string) => void;
  onSelectFlow: (flowId: string) => void;
  onClearSelection: () => void;
  onDrillDownProcess?: (processId: string) => void;
  onToggleGroupCollapse?: (groupId: string) => void;
}

const DEFAULT_W = 216;
const DEFAULT_H = 74;

function nodeDimensions(node: DfdNode): { w: number; h: number } {
  return {
    w: node.width ?? (node.kind === 'data_store' ? 216 : DEFAULT_W),
    h: node.height ?? (node.kind === 'data_store' ? 62 : DEFAULT_H),
  };
}

function clampLabel(text: string, max = 30): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

interface PositionedEdge {
  flow: DfdFlow;
  pathD: string;
  labelX: number;
  labelY: number;
}

function computeAnchorPoint(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  w: number,
  h: number,
): { x: number; y: number } {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (dx === 0 && dy === 0) return { x: fromX, y: fromY };
  const halfW = w / 2 + 4;
  const halfH = h / 2 + 4;
  const scaleX = dx !== 0 ? Math.abs(halfW / dx) : Infinity;
  const scaleY = dy !== 0 ? Math.abs(halfH / dy) : Infinity;
  const t = Math.min(scaleX, scaleY);
  return {
    x: fromX + dx * t,
    y: fromY + dy * t,
  };
}

export function DfdCanvas({
  diagram,
  selectedNodeId,
  selectedFlowId,
  searchQuery,
  collapsedGroupIds,
  onSelectNode,
  onSelectFlow,
  onClearSelection,
  onDrillDownProcess,
}: DfdCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState(0.92);
  const [pan, setPan] = useState({ x: 30, y: 24 });
  const [dragging, setDragging] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  // Resolve collapsed tier groups cleanly
  const { visibleNodes, visibleFlows } = useMemo(() => {
    const collapsedByNode = new Map<string, string>();
    const groupNodes: DfdNode[] = [];
    const hiddenNodeIds = new Set<string>();

    for (const grp of diagram.groups) {
      if (!collapsedGroupIds.has(grp.id)) continue;
      const members = diagram.nodes.filter((n) => grp.nodeIds.includes(n.id));
      if (members.length === 0) continue;
      const avgX = Math.round(members.reduce((s, m) => s + m.x, 0) / members.length);
      const avgY = Math.round(members.reduce((s, m) => s + m.y, 0) / members.length);
      members.forEach((m) => {
        hiddenNodeIds.add(m.id);
        collapsedByNode.set(m.id, grp.id);
      });
      groupNodes.push({
        id: grp.id,
        code: `${members.length}×`,
        label: grp.label,
        kind: 'process',
        description: `Collapsed tier containing: ${members.map((m) => `${m.code} ${m.label}`).join(', ')}`,
        x: avgX,
        y: avgY,
        width: 210,
        height: 70,
        runtimeBadge: 'Collapsed',
        sourceFiles: members.flatMap((m) => m.sourceFiles),
        apiEndpoints: members.flatMap((m) => m.apiEndpoints),
      });
    }

    const baseNodes = diagram.nodes.filter((n) => !hiddenNodeIds.has(n.id));
    const finalNodes = [...baseNodes, ...groupNodes];
    const finalNodeIds = new Set(finalNodes.map((n) => n.id));

    const flows: DfdFlow[] = [];
    const seenAgg = new Set<string>();
    for (const f of diagram.flows) {
      const s = collapsedByNode.get(f.source) ?? f.source;
      const t = collapsedByNode.get(f.target) ?? f.target;
      if (s === t || !finalNodeIds.has(s) || !finalNodeIds.has(t)) continue;
      if (s === f.source && t === f.target) {
        flows.push(f);
      } else {
        const key = `${s}=>${t}:${f.confidence}`;
        if (seenAgg.has(key)) continue;
        seenAgg.add(key);
        flows.push({
          ...f,
          id: `agg-${s}-${t}-${flows.length}`,
          source: s,
          target: t,
          label: `${f.label} (grouped)`,
        });
      }
    }

    return { visibleNodes: finalNodes, visibleFlows: flows };
  }, [diagram, collapsedGroupIds]);

  const computeBounds = useCallback(() => {
    if (visibleNodes.length === 0) {
      return { minX: 0, minY: 0, width: 1000, height: 540 };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of visibleNodes) {
      const { w, h } = nodeDimensions(n);
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + w);
      maxY = Math.max(maxY, n.y + h);
    }
    return {
      minX: minX - 28,
      minY: minY - 64,
      width: Math.max(400, maxX - minX + 56),
      height: Math.max(280, maxY - minY + 100),
    };
  }, [visibleNodes]);

  const fitToScreen = useCallback(() => {
    const container = containerRef.current;
    const bounds = computeBounds();
    if (!container) {
      setZoom(0.88);
      setPan({ x: 30, y: 24 });
      return;
    }
    const cw = Math.max(320, container.clientWidth);
    const ch = Math.max(320, container.clientHeight);
    // Account for top-right toolbar and bottom legend bar (~72px combined reserved height)
    const usableH = Math.max(240, ch - 76);
    const scale = Math.max(0.55, Math.min(1.2, Math.min((cw - 48) / bounds.width, usableH / bounds.height)));
    const offsetX = (cw - bounds.width * scale) / 2 - bounds.minX * scale;
    const offsetY = 34 + (usableH - bounds.height * scale) / 2 - bounds.minY * scale;
    setZoom(scale);
    setPan({ x: Math.round(offsetX), y: Math.round(offsetY) });
  }, [computeBounds]);

  useEffect(() => {
    fitToScreen();
  }, [diagram.scopeId, diagram.level, fitToScreen]);

  // Precompute non-overlapping curved data-flow geometry
  const positionedEdges = useMemo<PositionedEdge[]>(() => {
    const nodeMap = new Map(visibleNodes.map((n) => [n.id, n]));
    const pairCounts = new Map<string, number>();
    const pairIndex = new Map<string, number>();

    for (const flow of visibleFlows) {
      const key = [flow.source, flow.target].sort().join('<->');
      pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
    }

    const result: PositionedEdge[] = [];
    for (const flow of visibleFlows) {
      const srcNode = nodeMap.get(flow.source);
      const tgtNode = nodeMap.get(flow.target);
      if (!srcNode || !tgtNode) continue;

      const sDim = nodeDimensions(srcNode);
      const tDim = nodeDimensions(tgtNode);
      const scx = srcNode.x + sDim.w / 2;
      const scy = srcNode.y + sDim.h / 2;
      const tcx = tgtNode.x + tDim.w / 2;
      const tcy = tgtNode.y + tDim.h / 2;

      const start = computeAnchorPoint(scx, scy, tcx, tcy, sDim.w, sDim.h);
      const end = computeAnchorPoint(tcx, tcy, scx, scy, tDim.w, tDim.h);

      const pairKey = [flow.source, flow.target].sort().join('<->');
      const totalForPair = pairCounts.get(pairKey) ?? 1;
      const idx = pairIndex.get(pairKey) ?? 0;
      pairIndex.set(pairKey, idx + 1);

      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;

      const spanX = Math.abs(end.x - start.x);
      const isLongSkip = spanX > 460 && Math.abs(end.y - start.y) < 120;
      const curveDirection = isLongSkip ? -1 : flow.source < flow.target ? 1 : -1;
      const offsetMagnitude =
        totalForPair > 1
          ? (idx - (totalForPair - 1) / 2) * 48 * curveDirection
          : isLongSkip
            ? -86
            : 20 * curveDirection;

      const ctrlX = (start.x + end.x) / 2 + nx * offsetMagnitude;
      const ctrlY = (start.y + end.y) / 2 + ny * offsetMagnitude;

      // Quadratic Bezier midpoint at t=0.5
      const labelX = 0.25 * start.x + 0.5 * ctrlX + 0.25 * end.x;
      const labelY = 0.25 * start.y + 0.5 * ctrlY + 0.25 * end.y;

      result.push({
        flow,
        pathD: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
        labelX,
        labelY,
      });
    }
    return result;
  }, [visibleFlows, visibleNodes]);

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const isNodeMatched = (n: DfdNode) =>
    !normalizedSearch ||
    `${n.code} ${n.label} ${n.description} ${n.sourceFiles.join(' ')}`
      .toLowerCase()
      .includes(normalizedSearch);

  const isFlowMatched = (f: DfdFlow) =>
    !normalizedSearch ||
    `${f.label} ${f.dataPayload} ${f.description} ${f.evidence ?? ''}`
      .toLowerCase()
      .includes(normalizedSearch);

  const exportSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codeatlas-dfd-L${diagram.level}-${diagram.scopeId.replace(/[^a-zA-Z0-9_-]/g, '_')}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      ref={containerRef}
      data-testid="dfd-canvas"
      data-node-count={visibleNodes.length}
      data-flow-count={visibleFlows.length}
      className="relative h-[400px] sm:h-[420px] lg:h-[430px] w-full overflow-hidden rounded-lg border border-[#29364B] bg-[#101522] select-none"
      onPointerMove={(e) => {
        if (!dragging) return;
        setPan({
          x: dragging.origX + (e.clientX - dragging.startX),
          y: dragging.origY + (e.clientY - dragging.startY),
        });
      }}
      onPointerUp={() => setDragging(null)}
      onPointerLeave={() => setDragging(null)}
    >
      <svg
        ref={svgRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        aria-label={diagram.title}
        onPointerDown={(e) => {
          if (e.target === svgRef.current || (e.target as Element).getAttribute('data-bg') === '1') {
            setDragging({
              startX: e.clientX,
              startY: e.clientY,
              origX: pan.x,
              origY: pan.y,
            });
          }
        }}
        onClick={(e) => {
          if (e.target === svgRef.current || (e.target as Element).getAttribute('data-bg') === '1') {
            onClearSelection();
          }
        }}
        onWheel={(e) => {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.1 : 0.9;
          setZoom((z) => Math.max(0.35, Math.min(2.2, Number((z * factor).toFixed(2)))));
        }}
      >
        <defs>
          <filter id="dfd-node-shadow" x="-10%" y="-10%" width="120%" height="130%">
            <feDropShadow dx="0" dy="4" stdDeviation="6" floodColor="#070B14" floodOpacity="0.45" />
          </filter>
          <pattern id="dfd-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#182236" strokeWidth="1" />
          </pattern>
          <marker id="arrow-confirmed" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
            <path d="M 0 1 L 8 4.5 L 0 8 z" fill="#54D6D0" />
          </marker>
          <marker id="arrow-inferred" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
            <path d="M 0 1 L 8 4.5 L 0 8 z" fill="#9878FF" />
          </marker>
          <marker id="arrow-unresolved" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
            <path d="M 0 1 L 8 4.5 L 0 8 z" fill="#F2B45C" />
          </marker>
          <marker id="arrow-selected" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
            <path d="M 0 1 L 8 4.5 L 0 8 z" fill="#E9EDF5" />
          </marker>
        </defs>

        <rect data-bg="1" width="100%" height="100%" fill="url(#dfd-grid)" />

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Tier group zone backdrops */}
          {diagram.groups
            .filter((g) => !collapsedGroupIds.has(g.id))
            .map((grp) => {
              const members = visibleNodes.filter((n) => grp.nodeIds.includes(n.id));
              if (members.length === 0) return null;
              let gx1 = Infinity;
              let gy1 = Infinity;
              let gx2 = -Infinity;
              let gy2 = -Infinity;
              for (const m of members) {
                const { w, h } = nodeDimensions(m);
                gx1 = Math.min(gx1, m.x);
                gy1 = Math.min(gy1, m.y);
                gx2 = Math.max(gx2, m.x + w);
                gy2 = Math.max(gy2, m.y + h);
              }
              return (
                <g key={grp.id}>
                  <rect
                    x={gx1 - 18}
                    y={gy1 - 28}
                    width={gx2 - gx1 + 36}
                    height={gy2 - gy1 + 44}
                    rx={10}
                    fill="#141C2E"
                    fillOpacity={0.42}
                    stroke="#29364B"
                    strokeDasharray="6 4"
                  />
                  <text
                    x={gx1 - 8}
                    y={gy1 - 10}
                    fill="#8793A8"
                    fontSize={10}
                    fontWeight={600}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {grp.label.toUpperCase()}
                  </text>
                </g>
              );
            })}

          {/* Data Flows (Directional labelled arrows) */}
          {positionedEdges.map(({ flow, pathD, labelX, labelY }) => {
            const isSelected = selectedFlowId === flow.id;
            const connectedToSelectedNode =
              selectedNodeId !== null &&
              (flow.source === selectedNodeId || flow.target === selectedNodeId);
            const matched = isFlowMatched(flow);
            const dimmed =
              (!matched && normalizedSearch.length > 0) ||
              (selectedNodeId !== null && !connectedToSelectedNode && !isSelected);

            const stroke = isSelected
              ? '#E9EDF5'
              : flow.confidence === 'confirmed'
                ? '#54D6D0'
                : flow.confidence === 'inferred'
                  ? '#9878FF'
                  : '#F2B45C';
            const markerId = isSelected
              ? 'url(#arrow-selected)'
              : flow.confidence === 'confirmed'
                ? 'url(#arrow-confirmed)'
                : flow.confidence === 'inferred'
                  ? 'url(#arrow-inferred)'
                  : 'url(#arrow-unresolved)';
            const dash =
              flow.confidence === 'inferred'
                ? '6 4'
                : flow.confidence === 'unresolved'
                  ? '3 3'
                  : undefined;

            const shortText = clampLabel(flow.label, 28);
            const pillW = Math.max(88, shortText.length * 6.2 + 14);

            return (
              <g
                key={flow.id}
                className="cursor-pointer"
                opacity={dimmed ? 0.2 : 1}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectFlow(flow.id);
                }}
              >
                <path d={pathD} fill="none" stroke="transparent" strokeWidth={14} />
                <path
                  d={pathD}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isSelected || connectedToSelectedNode ? 2.6 : 1.9}
                  strokeDasharray={dash}
                  markerEnd={markerId}
                />
                <rect
                  x={labelX - pillW / 2}
                  y={labelY - 10}
                  width={pillW}
                  height={20}
                  rx={4}
                  fill="#101522"
                  fillOpacity={0.94}
                  stroke={isSelected ? '#E9EDF5' : '#29364B'}
                  strokeWidth={1}
                />
                <text
                  x={labelX}
                  y={labelY + 3}
                  textAnchor="middle"
                  fill={isSelected ? '#E9EDF5' : stroke}
                  fontSize={10}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {shortText}
                </text>
              </g>
            );
          })}

          {/* Standard DFD Symbols: External Entity, Process, Data Store */}
          {visibleNodes.map((node) => {
            const { w, h } = nodeDimensions(node);
            const isSelected = selectedNodeId === node.id;
            const matched = isNodeMatched(node);
            const hasActiveFlowSelection =
              selectedFlowId !== null &&
              visibleFlows.some(
                (f) => f.id === selectedFlowId && (f.source === node.id || f.target === node.id),
              );
            const dimmed = !matched && normalizedSearch.length > 0;
            const isUnresolved = node.confidence === 'unresolved';

            const handleClick = (e: React.MouseEvent) => {
              e.stopPropagation();
              onSelectNode(node.id);
            };
            const handleDoubleClick = (e: React.MouseEvent) => {
              e.stopPropagation();
              if (node.drilldownLevel2Id && onDrillDownProcess) {
                onDrillDownProcess(node.drilldownLevel2Id);
              }
            };

            if (node.kind === 'external_entity') {
              // Standard Rectangle (sharp corners, left accent strip)
              const border = isSelected
                ? '#E9EDF5'
                : isUnresolved
                  ? '#F2B45C'
                  : hasActiveFlowSelection
                    ? '#54D6D0'
                    : '#528BFF';
              return (
                <g
                  key={node.id}
                  data-testid={`dfd-node-${node.id}`}
                  filter="url(#dfd-node-shadow)"
                  className="cursor-pointer"
                  opacity={dimmed ? 0.22 : 1}
                  onClick={handleClick}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={w}
                    height={h}
                    rx={2}
                    fill={isUnresolved ? '#2A2016' : '#162138'}
                    stroke={border}
                    strokeWidth={isSelected ? 2.8 : 2}
                    strokeDasharray={isUnresolved ? '5 3' : undefined}
                  />
                  <rect x={node.x} y={node.y} width={w} height={5} fill={border} />
                  <text
                    x={node.x + 10}
                    y={node.y + 22}
                    fill={border}
                    fontSize={10}
                    fontWeight={700}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.code} · EXTERNAL
                  </text>
                  <text
                    x={node.x + w / 2}
                    y={node.y + 47}
                    textAnchor="middle"
                    fill="#E9EDF5"
                    fontSize={12}
                    fontWeight={600}
                    fontFamily="Inter, system-ui, sans-serif"
                  >
                    {clampLabel(node.label, 29)}
                  </text>
                </g>
              );
            }

            if (node.kind === 'data_store') {
              // Standard Open-Ended Parallel-Line Data Store Symbol (open right side)
              const stroke = isSelected
                ? '#E9EDF5'
                : node.confidence === 'inferred'
                  ? '#9878FF'
                  : '#54D6D0';
              return (
                <g
                  key={node.id}
                  data-testid={`dfd-node-${node.id}`}
                  filter="url(#dfd-node-shadow)"
                  className="cursor-pointer"
                  opacity={dimmed ? 0.22 : 1}
                  onClick={handleClick}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={w}
                    height={h}
                    fill="#12212C"
                    fillOpacity={0.94}
                  />
                  {/* Top, bottom, and left walls — right side intentionally open per Yourdon/Gane-Sarson DFD */}
                  <path
                    d={`M ${node.x + w} ${node.y} L ${node.x} ${node.y} L ${node.x} ${node.y + h} L ${node.x + w} ${node.y + h}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isSelected ? 2.8 : 2.2}
                    strokeDasharray={node.confidence === 'inferred' ? '6 3' : undefined}
                  />
                  {/* ID divider */}
                  <line
                    x1={node.x + 42}
                    y1={node.y}
                    x2={node.x + 42}
                    y2={node.y + h}
                    stroke={stroke}
                    strokeWidth={1.6}
                  />
                  <text
                    x={node.x + 21}
                    y={node.y + h / 2 + 4}
                    textAnchor="middle"
                    fill={stroke}
                    fontSize={11}
                    fontWeight={700}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.code}
                  </text>
                  <text
                    x={node.x + 54}
                    y={node.y + h / 2 - 2}
                    fill="#E9EDF5"
                    fontSize={11.5}
                    fontWeight={600}
                    fontFamily="Inter, system-ui, sans-serif"
                  >
                    {clampLabel(node.label, 20)}
                  </text>
                  <text
                    x={node.x + 54}
                    y={node.y + h / 2 + 14}
                    fill="#8793A8"
                    fontSize={9.5}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.runtimeBadge ?? (node.confidence === 'inferred' ? 'INFERRED STORE' : 'DATA STORE')}
                  </text>
                </g>
              );
            }

            // Standard Process (Gane-Sarson numbered rounded rectangle with top ID bar)
            const stroke = isSelected
              ? '#E9EDF5'
              : hasActiveFlowSelection
                ? '#54D6D0'
                : node.drilldownLevel2Id
                  ? '#9878FF'
                  : '#528BFF';
            return (
              <g
                key={node.id}
                data-testid={`dfd-node-${node.id}`}
                filter="url(#dfd-node-shadow)"
                className="cursor-pointer"
                opacity={dimmed ? 0.22 : 1}
                onClick={handleClick}
                onDoubleClick={handleDoubleClick}
              >
                <rect
                  x={node.x}
                  y={node.y}
                  width={w}
                  height={h}
                  rx={12}
                  fill="#192235"
                  stroke={stroke}
                  strokeWidth={isSelected ? 3 : 2}
                />
                {/* Process number header band */}
                <path
                  d={`M ${node.x + 12} ${node.y} H ${node.x + w - 12} Q ${node.x + w} ${node.y} ${node.x + w} ${node.y + 12} V ${node.y + 24} H ${node.x} V ${node.y + 12} Q ${node.x} ${node.y} ${node.x + 12} ${node.y} Z`}
                  fill="#1E2B45"
                />
                <line
                  x1={node.x}
                  y1={node.y + 24}
                  x2={node.x + w}
                  y2={node.y + 24}
                  stroke="#29364B"
                  strokeWidth={1}
                />
                <text
                  x={node.x + 12}
                  y={node.y + 16}
                  fill={stroke}
                  fontSize={10.5}
                  fontWeight={700}
                  fontFamily="JetBrains Mono, monospace"
                >
                  P{node.code}
                </text>
                {(node.runtimeBadge || node.drilldownLevel2Id) && (
                  <text
                    x={node.x + w - 10}
                    y={node.y + 16}
                    textAnchor="end"
                    fill="#54D6D0"
                    fontSize={9.5}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.runtimeBadge ?? (node.drilldownLevel2Id ? 'L2 ↘' : '')}
                  </text>
                )}
                <text
                  x={node.x + w / 2}
                  y={node.y + h / 2 + 14}
                  textAnchor="middle"
                  fill="#E9EDF5"
                  fontSize={12}
                  fontWeight={600}
                  fontFamily="Inter, system-ui, sans-serif"
                >
                  {clampLabel(node.label, 29)}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Canvas zoom, fit & SVG export controls */}
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-md border border-[#29364B] bg-[#192235]/95 p-1 shadow-panel">
        <span className="px-1.5 font-mono text-[10px] text-[#8793A8]">
          {Math.round(zoom * 100)}%
        </span>
        <Tooltip content="Zoom in" side="bottom">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Zoom in DFD"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z * 1.15).toFixed(2))))}
            className="h-7 w-7 p-0 text-[#CBD5E1] hover:text-[#FFFFFF]"
          >
            <ZoomIn className="h-4 w-4 shrink-0" />
          </Button>
        </Tooltip>
        <Tooltip content="Zoom out" side="bottom">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Zoom out DFD"
            onClick={() => setZoom((z) => Math.max(0.35, Number((z * 0.85).toFixed(2))))}
            className="h-7 w-7 p-0 text-[#CBD5E1] hover:text-[#FFFFFF]"
          >
            <ZoomOut className="h-4 w-4 shrink-0" />
          </Button>
        </Tooltip>
        <Tooltip content="Fit diagram to screen" side="bottom">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Fit DFD to screen"
            onClick={fitToScreen}
            className="h-7 w-7 p-0 text-[#CBD5E1] hover:text-[#FFFFFF]"
          >
            <LocateFixed className="h-4 w-4 shrink-0" />
          </Button>
        </Tooltip>
        <Tooltip content="Export SVG diagram" side="bottom">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Export SVG"
            onClick={exportSvg}
            className="h-7 px-2 text-xs text-[#CBD5E1] hover:text-[#FFFFFF]"
          >
            <Download className="h-3.5 w-3.5 shrink-0 mr-1" />
            SVG
          </Button>
        </Tooltip>
      </div>

      {/* Standard DFD Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#29364B] bg-[#192235]/92 px-3 py-1.5 text-[11px] text-[#8793A8]">
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-3.5 border border-[#528BFF] bg-[#162138]" /> External Entity
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-3.5 rounded border border-[#9878FF] bg-[#192235]" /> Process
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-3.5 border-y border-l border-[#54D6D0] bg-[#12212C]" /> Data Store
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 bg-[#54D6D0]" /> Confirmed Flow
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 border-t border-dashed border-[#9878FF]" /> Inferred Flow
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 border-t border-dashed border-[#F2B45C]" /> Unresolved
          </span>
        </div>
        <span className="hidden md:inline font-mono text-[10px] text-[#8793A8]">
          Drag to pan · Wheel to zoom · Double-click L1 process to drill into L2
        </span>
      </div>
    </div>
  );
}
