import { useEffect, useMemo, useRef, useState } from 'react';
import cytoscape, { type Core, type ElementDefinition, type StylesheetStyle } from 'cytoscape';
import { LocateFixed, RefreshCw, ZoomIn, ZoomOut } from 'lucide-react';
import { Button, Tooltip } from '@/components/ui';
import type { CycleInfo, GraphEdge, GraphNode, NodeMetric } from '@/types/api';
import {
  buildVisualArchitectureGraph,
  computeNodeBoxSize,
  formatShortLabel,
  type GraphGroupMode,
  type GraphLayoutName,
} from '@/utils/architectureGraph';

export type { GraphGroupMode, GraphLayoutName } from '@/utils/architectureGraph';

export interface CytoscapeGraphCanvasProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  metrics?: NodeMetric[];
  selectedNodeId: string | null;
  selectedEdgeKey: string | null;
  highlightCycles: boolean;
  cycles: CycleInfo[];
  impactedHopsById?: Map<string, number>;
  impactTargetId?: string | null;
  layoutName: GraphLayoutName;
  groupMode?: GraphGroupMode;
  collapsedGroupIds?: Set<string>;
  onToggleGroupCollapse?: (groupId: string) => void;
  onSelectNode: (nodeId: string) => void;
  onSelectEdge: (edge: GraphEdge) => void;
  onClearSelection: () => void;
}

interface HoverInfo {
  title: string;
  subtitle: string;
  meta: string;
  badge: string;
  x: number;
  y: number;
}

const CYTOSCAPE_STYLESHEET: StylesheetStyle[] = [
  {
    selector: 'node',
    style: {
      label: 'data(label)',
      'font-family': '"Inter", system-ui, sans-serif',
      'font-size': 11,
      'font-weight': 500,
      color: '#E9EDF5',
      'text-valign': 'center',
      'text-halign': 'center',
      'text-wrap': 'ellipsis',
      'text-max-width': '160px',
      'background-color': '#182236',
      'border-width': 2,
      'border-color': '#2F405E',
      width: 'data(boxWidth)',
      height: 'data(boxHeight)',
      padding: '8px',
      'overlay-opacity': 0,
      'transition-property': 'opacity, border-color, background-color',
      'transition-duration': 150,
    },
  },
  {
    selector: 'node.arch-group',
    style: {
      label: 'data(label)',
      'font-family': '"JetBrains Mono", monospace',
      'font-size': 11,
      'font-weight': 600,
      color: '#B5C2D9',
      'text-valign': 'top',
      'text-halign': 'left',
      'text-margin-x': 12,
      'text-margin-y': -8,
      'text-wrap': 'none',
      shape: 'round-rectangle',
      'background-color': '#131A2C',
      'background-opacity': 0.72,
      'border-width': 1.5,
      'border-style': 'dashed',
      'border-color': '#324566',
      padding: '28px',
    },
  },
  {
    selector: 'node.arch-group[language = "java"]',
    style: {
      'border-color': '#3A66BD',
      'background-color': '#121D34',
      color: '#93B6FF',
    },
  },
  {
    selector: 'node.arch-group[language = "python"]',
    style: {
      'border-color': '#6F55C9',
      'background-color': '#191730',
      color: '#C2B0FF',
    },
  },
  {
    selector: 'node.arch-group[language = "system"]',
    style: {
      'border-color': '#34918F',
      'background-color': '#11222A',
      color: '#7CE4DF',
    },
  },
  {
    selector: 'node.collapsed-group',
    style: {
      shape: 'round-rectangle',
      'border-style': 'dashed',
      'border-width': 2.5,
      'background-color': '#1D2942',
      'font-family': '"JetBrains Mono", monospace',
      'font-size': 11,
      width: 185,
      height: 48,
      color: '#E9EDF5',
    },
  },
  {
    selector: 'node[language = "java"]',
    style: {
      'border-color': '#528BFF',
      'background-color': '#16223B',
    },
  },
  {
    selector: 'node[language = "python"]',
    style: {
      'border-color': '#9878FF',
      'background-color': '#201B3A',
    },
  },
  {
    selector: 'node[language = "system"]',
    style: {
      'border-color': '#54D6D0',
      'background-color': '#132732',
    },
  },
  {
    selector: 'node[kind = "file"]',
    style: {
      shape: 'round-rectangle',
      'border-width': 2,
      'font-family': '"JetBrains Mono", monospace',
      'font-size': 11,
    },
  },
  {
    selector: 'node[kind = "class"]',
    style: {
      shape: 'rectangle',
      'border-width': 2.4,
      'font-weight': 600,
    },
  },
  {
    selector: 'node[kind = "interface"]',
    style: {
      shape: 'cut-rectangle',
      'border-style': 'dashed',
      'border-width': 2.2,
      'border-color': '#54D6D0',
      'text-wrap': 'wrap',
      'font-size': 10,
    },
  },
  {
    selector: 'node[kind = "package"], node[kind = "module"]',
    style: {
      shape: 'hexagon',
      'border-width': 2,
      'font-family': '"JetBrains Mono", monospace',
      'font-size': 10,
    },
  },
  {
    selector: 'node[kind = "function"], node[kind = "method"]',
    style: {
      shape: 'round-rectangle',
      'border-width': 1.5,
      'font-family': '"JetBrains Mono", monospace',
      'font-size': 10,
    },
  },
  {
    selector: 'node[kind = "project"]',
    style: {
      shape: 'octagon',
      'border-width': 2.5,
      'border-color': '#54D6D0',
      'font-weight': 700,
    },
  },
  {
    selector: 'edge',
    style: {
      width: 1.7,
      'line-color': '#425575',
      'target-arrow-color': '#425575',
      'target-arrow-shape': 'triangle',
      'curve-style': 'bezier',
      'control-point-step-size': 36,
      'arrow-scale': 0.9,
      opacity: 0.85,
      'overlay-opacity': 0,
      'font-family': '"JetBrains Mono", monospace',
      'font-size': 9,
      color: '#E9EDF5',
      'text-background-color': '#101522',
      'text-background-opacity': 0.88,
      'text-background-padding': '2px',
      'transition-property': 'opacity, width, line-color',
      'transition-duration': 150,
    },
  },
  {
    selector: 'edge[kind = "depends_on"]',
    style: {
      width: 2.3,
      'line-color': '#54D6D0',
      'target-arrow-color': '#54D6D0',
      'target-arrow-shape': 'triangle',
    },
  },
  {
    selector: 'edge[kind = "imports"]',
    style: {
      width: 1.7,
      'line-color': '#528BFF',
      'target-arrow-color': '#528BFF',
      'target-arrow-shape': 'vee',
    },
  },
  {
    selector: 'edge[kind = "inherits"]',
    style: {
      width: 2,
      'line-style': 'dashed',
      'line-color': '#9878FF',
      'target-arrow-color': '#9878FF',
      'target-arrow-shape': 'triangle',
    },
  },
  {
    selector: 'edge[kind = "implements"]',
    style: {
      width: 1.8,
      'line-style': 'dashed',
      'line-color': '#38BDF8',
      'target-arrow-color': '#38BDF8',
      'target-arrow-shape': 'triangle-backcurve',
    },
  },
  {
    selector: 'edge[kind = "calls"]',
    style: {
      width: 1.5,
      'line-style': 'dotted',
      'line-color': '#A5B4FC',
      'target-arrow-color': '#A5B4FC',
      'target-arrow-shape': 'vee',
    },
  },
  {
    selector: 'edge[kind = "contains"]',
    style: {
      width: 1,
      'line-color': '#2E3D57',
      'target-arrow-color': '#2E3D57',
      'target-arrow-shape': 'none',
      opacity: 0.35,
    },
  },
  {
    selector: 'edge.aggregated-edge',
    style: {
      label: 'data(label)',
      width: 2.6,
      'line-style': 'solid',
    },
  },
  {
    selector: 'node.dimmed, edge.dimmed',
    style: {
      opacity: 0.18,
    },
  },
  {
    selector: 'node.neighbor-incoming',
    style: {
      'border-color': '#54D6D0',
      'border-width': 2.8,
      opacity: 1,
    },
  },
  {
    selector: 'node.neighbor-outgoing',
    style: {
      'border-color': '#9878FF',
      'border-width': 2.8,
      opacity: 1,
    },
  },
  {
    selector: 'edge.edge-incoming',
    style: {
      'line-color': '#54D6D0',
      'target-arrow-color': '#54D6D0',
      width: 2.8,
      opacity: 1,
    },
  },
  {
    selector: 'edge.edge-outgoing',
    style: {
      'line-color': '#9878FF',
      'target-arrow-color': '#9878FF',
      width: 2.8,
      opacity: 1,
    },
  },
  {
    selector: 'node.cycle-highlight',
    style: {
      'border-color': '#F2B45C',
      'border-width': 3.2,
      'background-color': '#2D2316',
      opacity: 1,
    },
  },
  {
    selector: 'edge.cycle-highlight',
    style: {
      'line-color': '#F2B45C',
      'target-arrow-color': '#F2B45C',
      width: 3,
      opacity: 1,
    },
  },
  {
    selector: 'node.impact-target',
    style: {
      'border-color': '#54D6D0',
      'border-width': 3.5,
      'background-color': '#132B34',
      opacity: 1,
    },
  },
  {
    selector: 'node.impact-direct',
    style: {
      'border-color': '#F2B45C',
      'border-width': 3,
      'background-color': '#2C2318',
      opacity: 1,
    },
  },
  {
    selector: 'node.impact-indirect',
    style: {
      'border-color': '#9878FF',
      'border-width': 2.5,
      'background-color': '#221C38',
      opacity: 1,
    },
  },
  {
    selector: 'node.selected-node',
    style: {
      'border-color': '#E9EDF5',
      'border-width': 3.5,
      'background-color': '#243558',
      opacity: 1,
    },
  },
  {
    selector: 'edge.selected-edge',
    style: {
      'line-color': '#E9EDF5',
      'target-arrow-color': '#E9EDF5',
      width: 3.2,
      opacity: 1,
    },
  },
];

function buildLayoutOptions(
  layoutName: GraphLayoutName,
  nodeCount: number,
  positions: Record<string, { x: number; y: number }>,
) {
  if (layoutName === 'cose') {
    return {
      name: 'cose',
      animate: false,
      padding: 40,
      fit: true,
      nodeRepulsion: () => (nodeCount > 80 ? 12000 : 18000),
      idealEdgeLength: () => 155,
      edgeElasticity: () => 110,
      nestingFactor: 1.35,
      componentSpacing: 95,
      nodeOverlap: 36,
      gravity: 0.25,
      numIter: nodeCount > 120 ? 450 : 850,
    };
  }
  if (Object.keys(positions).length > 0) {
    return {
      name: 'preset',
      positions: (node: { id: () => string }) => positions[node.id()],
      padding: 42,
      fit: true,
      animate: false,
    };
  }
  return {
    name: layoutName === 'circle' ? 'circle' : 'breadthfirst',
    directed: true,
    padding: 36,
    spacingFactor: 1.45,
    animate: false,
  };
}

export function edgeIdentity(edge: GraphEdge): string {
  return `${edge.source}|${edge.target}|${edge.kind}|${edge.evidence_line ?? 0}`;
}

export function CytoscapeGraphCanvas({
  nodes,
  edges,
  metrics = [],
  selectedNodeId,
  selectedEdgeKey,
  highlightCycles,
  cycles,
  impactedHopsById,
  impactTargetId,
  layoutName,
  groupMode = 'auto',
  collapsedGroupIds,
  onToggleGroupCollapse,
  onSelectNode,
  onSelectEdge,
  onClearSelection,
}: CytoscapeGraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [zoomPercent, setZoomPercent] = useState<number>(100);

  const stableCollapsed = useMemo(
    () => collapsedGroupIds ?? new Set<string>(),
    [collapsedGroupIds],
  );

  const visualGraph = useMemo(
    () =>
      buildVisualArchitectureGraph(
        nodes,
        edges,
        metrics,
        cycles,
        groupMode,
        stableCollapsed,
        layoutName,
      ),
    [nodes, edges, metrics, cycles, groupMode, stableCollapsed, layoutName],
  );

  const cycleMemberSet = useMemo(() => {
    const members = new Set<string>();
    if (!highlightCycles) return members;
    for (const c of cycles) {
      for (const m of c.members) {
        members.add(m);
      }
    }
    return members;
  }, [highlightCycles, cycles]);

  const elements = useMemo<ElementDefinition[]>(() => {
    const renderCompoundParents = layoutName === 'clustered' || layoutName === 'cose';

    const renderedGroupIds = new Set<string>();
    const promotedRealNodes: ElementDefinition[] = [];
    const groupEls: ElementDefinition[] = [];

    for (const g of visualGraph.groups) {
      if (g.collapsed || renderCompoundParents) {
        renderedGroupIds.add(g.id);
        groupEls.push({
          data: {
            id: g.id,
            label: g.collapsed ? `${g.label} (${g.childCount})` : `${g.label} · ${g.childCount}`,
            fullName: g.fullName,
            kind: g.backingNode?.kind ?? g.groupLevel,
            language: g.language,
            filePath: g.backingNode?.file_path ?? g.fullName,
            parent: g.parentId && renderedGroupIds.has(g.parentId) ? g.parentId : undefined,
            isGroup: !g.collapsed,
            isCollapsedGroup: g.collapsed,
            isSyntheticGroup: !g.backingNode,
            boxWidth: 185,
            boxHeight: 48,
            childCount: g.childCount,
            startLine: g.backingNode?.start_line ?? null,
            endLine: g.backingNode?.end_line ?? null,
          },
          classes: g.collapsed ? 'collapsed-group' : 'arch-group',
        });
      } else if (g.backingNode) {
        // Keep real backend container nodes (e.g. file/class) visible as standard nodes in non-compound layouts
        const n = g.backingNode;
        const box = computeNodeBoxSize(n, g.childCount);
        promotedRealNodes.push({
          data: {
            id: n.id,
            label: formatShortLabel(n),
            fullName: n.name,
            kind: n.kind,
            language: n.language,
            filePath: n.file_path ?? '',
            boxWidth: box.width,
            boxHeight: box.height,
            startLine: n.start_line ?? null,
            endLine: n.end_line ?? null,
            isGroup: false,
            isCollapsedGroup: false,
            isSyntheticGroup: false,
            canCollapse: true,
          },
        });
      }
    }

    const leafEls: ElementDefinition[] = visualGraph.leaves.map((leaf) => {
      const n = leaf.node;
      const box = computeNodeBoxSize(n, leaf.degree);
      const validParent = leaf.parentId && renderedGroupIds.has(leaf.parentId) ? leaf.parentId : undefined;
      return {
        data: {
          id: n.id,
          label: formatShortLabel(n),
          fullName: n.name,
          kind: n.kind,
          language: n.language,
          filePath: n.file_path ?? '',
          parent: validParent,
          boxWidth: box.width,
          boxHeight: box.height,
          inDegree: leaf.inDegree,
          outDegree: leaf.outDegree,
          startLine: n.start_line ?? null,
          endLine: n.end_line ?? null,
          isGroup: false,
          isCollapsedGroup: false,
          isSyntheticGroup: false,
          canCollapse: Boolean(leaf.canCollapse),
        },
      };
    });

    const allNodes = [...groupEls, ...promotedRealNodes, ...leafEls];
    const visibleNodeSet = new Set<string>(allNodes.map((n) => String(n.data.id)));

    const edgeEls: ElementDefinition[] = visualGraph.edges
      .filter((e) => visibleNodeSet.has(e.source) && visibleNodeSet.has(e.target))
      .map((e) => ({
        data: {
          id: e.id,
          source: e.source,
          target: e.target,
          kind: e.kind,
          label: e.isAggregated ? `${e.aggregatedCount}×` : '',
          rawEdge: e.rawEdge,
          isAggregated: e.isAggregated,
          aggregatedCount: e.aggregatedCount,
          aggregatedKinds: e.aggregatedKinds.join(', '),
        },
        classes: e.isAggregated ? 'aggregated-edge' : undefined,
      }));

    return [...allNodes, ...edgeEls];
  }, [layoutName, visualGraph]);

  useEffect(() => {
    if (!containerRef.current) return;

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      style: CYTOSCAPE_STYLESHEET,
      layout: buildLayoutOptions(layoutName, nodes.length, visualGraph.positions),
      minZoom: 0.15,
      maxZoom: 3,
      wheelSensitivity: 0.25,
    });

    cy.on('tap', 'node', (evt) => {
      const target = evt.target;
      const isSynthetic = Boolean(target.data('isSyntheticGroup'));
      const isCollapsed = Boolean(target.data('isCollapsedGroup'));
      if ((isSynthetic || isCollapsed) && onToggleGroupCollapse) {
        onToggleGroupCollapse(target.id());
        return;
      }
      onSelectNode(target.id());
    });

    cy.on('dbltap', 'node', (evt) => {
      const target = evt.target;
      const isGroup = Boolean(target.data('isGroup')) || Boolean(target.data('canCollapse')) || Boolean(target.data('isCollapsedGroup'));
      if (isGroup && onToggleGroupCollapse) {
        onToggleGroupCollapse(target.id());
      }
    });

    cy.on('tap', 'edge', (evt) => {
      const raw = evt.target.data('rawEdge') as GraphEdge | undefined;
      if (raw) {
        onSelectEdge(raw);
      }
    });

    cy.on('tap', (evt) => {
      if (evt.target === cy) {
        onClearSelection();
      }
    });

    cy.on('mouseover', 'node', (evt) => {
      const d = evt.target.data() as Record<string, unknown>;
      const rp = evt.renderedPosition ?? { x: 24, y: 24 };
      const lineRange =
        d.startLine && d.endLine ? ` · L${String(d.startLine)}–L${String(d.endLine)}` : '';
      const degreeInfo =
        typeof d.inDegree === 'number' && typeof d.outDegree === 'number'
          ? ` · ${d.inDegree} in / ${d.outDegree} out`
          : '';
      const groupHint =
        d.isSyntheticGroup || d.isCollapsedGroup
          ? 'Click to toggle group'
          : d.isGroup
            ? 'Double-click to collapse group'
            : `${String(d.language ?? 'system')}${lineRange}${degreeInfo}`;
      setHoverInfo({
        title: String(d.fullName ?? d.label ?? ''),
        subtitle: String(d.filePath || d.id || ''),
        meta: groupHint,
        badge: String(d.kind ?? 'node'),
        x: Math.max(12, Math.min(rp.x + 14, (containerRef.current?.clientWidth ?? 600) - 270)),
        y: Math.max(12, Math.min(rp.y + 14, (containerRef.current?.clientHeight ?? 480) - 100)),
      });
    });

    cy.on('mouseover', 'edge', (evt) => {
      const d = evt.target.data() as Record<string, unknown>;
      const raw = d.rawEdge as GraphEdge | undefined;
      const rp = evt.renderedPosition ?? { x: 24, y: 24 };
      const evidence =
        raw?.evidence_file && raw?.evidence_line
          ? `${raw.evidence_file}:${raw.evidence_line}`
          : raw?.evidence_file ?? 'Structural relationship';
      setHoverInfo({
        title: `${String(d.source)} → ${String(d.target)}`,
        subtitle: evidence,
        meta: d.isAggregated
          ? `${String(d.aggregatedCount)} relationships (${String(d.aggregatedKinds)})`
          : `Confidence: ${raw?.confidence ?? 'static'}`,
        badge: String(d.kind ?? 'edge'),
        x: Math.max(12, Math.min(rp.x + 14, (containerRef.current?.clientWidth ?? 600) - 270)),
        y: Math.max(12, Math.min(rp.y + 14, (containerRef.current?.clientHeight ?? 480) - 100)),
      });
    });

    cy.on('mouseout', 'node, edge', () => {
      setHoverInfo(null);
    });

    cy.on('zoom', () => {
      if (typeof cy.zoom === 'function') {
        setZoomPercent(Math.round(cy.zoom() * 100));
      }
    });

    if (typeof cy.zoom === 'function') {
      setZoomPercent(Math.round(cy.zoom() * 100));
    }

    cyRef.current = cy;

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      observer = new ResizeObserver(() => {
        if (typeof (cy as { resize?: () => void }).resize === 'function') {
          cy.resize();
        }
      });
      observer.observe(containerRef.current);
    }

    return () => {
      observer?.disconnect();
      setHoverInfo(null);
      cy.destroy();
      cyRef.current = null;
    };
  }, [
    elements,
    layoutName,
    nodes.length,
    onClearSelection,
    onSelectEdge,
    onSelectNode,
    onToggleGroupCollapse,
    visualGraph.positions,
  ]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;

    cy.batch(() => {
      cy.elements().removeClass(
        'cycle-highlight impact-target impact-direct impact-indirect selected-node selected-edge neighbor-incoming neighbor-outgoing edge-incoming edge-outgoing dimmed',
      );

      if (highlightCycles && cycleMemberSet.size > 0) {
        cy.nodes().forEach((n) => {
          if (cycleMemberSet.has(n.id())) {
            n.addClass('cycle-highlight');
          }
        });
        cy.edges().forEach((e) => {
          const src = e.data('source') as string;
          const tgt = e.data('target') as string;
          const kind = e.data('kind') as string;
          if (kind !== 'contains' && cycleMemberSet.has(src) && cycleMemberSet.has(tgt)) {
            e.addClass('cycle-highlight');
          }
        });
      }

      if (impactTargetId) {
        const targetEl = cy.getElementById(impactTargetId);
        if (targetEl.nonempty()) {
          targetEl.addClass('impact-target');
        }
      }

      if (impactedHopsById && impactedHopsById.size > 0) {
        impactedHopsById.forEach((hop, nodeId) => {
          const el = cy.getElementById(nodeId);
          if (el.nonempty()) {
            el.addClass(hop === 1 ? 'impact-direct' : 'impact-indirect');
          }
        });
      }

      if (selectedNodeId) {
        const selected = cy.getElementById(selectedNodeId);
        if (selected.nonempty()) {
          // Highlight selected node, direct incoming & outgoing neighbors/edges, and dim unrelated elements
          const adjacentNodeIds = new Set<string>([selectedNodeId]);
          const adjacentEdgeIds = new Set<string>();

          cy.edges().forEach((e) => {
            const src = e.data('source') as string;
            const tgt = e.data('target') as string;
            if (tgt === selectedNodeId) {
              e.addClass('edge-incoming');
              adjacentEdgeIds.add(e.id());
              adjacentNodeIds.add(src);
              const srcNode = cy.getElementById(src);
              if (srcNode.nonempty()) srcNode.addClass('neighbor-incoming');
            } else if (src === selectedNodeId) {
              e.addClass('edge-outgoing');
              adjacentEdgeIds.add(e.id());
              adjacentNodeIds.add(tgt);
              const tgtNode = cy.getElementById(tgt);
              if (tgtNode.nonempty()) tgtNode.addClass('neighbor-outgoing');
            }
          });

          cy.nodes().forEach((n) => {
            const isContainer = Boolean(n.data('isGroup'));
            if (!isContainer && !adjacentNodeIds.has(n.id())) {
              n.addClass('dimmed');
            }
          });
          cy.edges().forEach((e) => {
            if (!adjacentEdgeIds.has(e.id())) {
              e.addClass('dimmed');
            }
          });

          selected.removeClass('dimmed').addClass('selected-node');
        }
      }

      if (selectedEdgeKey) {
        const edgeEl = cy.getElementById(selectedEdgeKey);
        if (edgeEl.nonempty()) {
          edgeEl.addClass('selected-edge');
        }
      }
    });
  }, [cycleMemberSet, highlightCycles, impactedHopsById, impactTargetId, selectedEdgeKey, selectedNodeId]);

  const zoomBy = (factor: number) => {
    const cy = cyRef.current;
    if (!cy) return;
    const nextLevel = Math.max(0.15, Math.min(3, cy.zoom() * factor));
    cy.zoom({
      level: nextLevel,
      renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
    });
    setZoomPercent(Math.round(nextLevel * 100));
  };

  const fitToScreen = () => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.fit(undefined, 40);
    if (typeof cy.zoom === 'function') {
      setZoomPercent(Math.round(cy.zoom() * 100));
    }
  };

  const rerunLayout = () => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.layout(buildLayoutOptions(layoutName, nodes.length, visualGraph.positions)).run();
    if (typeof cy.zoom === 'function') {
      setZoomPercent(Math.round(cy.zoom() * 100));
    }
  };

  return (
    <div className="relative h-[440px] sm:h-[520px] lg:h-[600px] w-full overflow-hidden rounded-lg border border-[#29364B] bg-[#101522]">
      <div
        ref={containerRef}
        data-testid="cytoscape-canvas"
        data-node-count={nodes.length}
        data-edge-count={edges.length}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            onClearSelection();
          } else if (e.key === '+' || e.key === '=') {
            zoomBy(1.2);
          } else if (e.key === '-') {
            zoomBy(0.82);
          }
        }}
        className="h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#528BFF]/60"
        aria-label="Interactive software architecture graph"
      />

      {/* Full-name hover tooltip */}
      {hoverInfo && (
        <div
          style={{ left: hoverInfo.x, top: hoverInfo.y }}
          className="pointer-events-none absolute z-20 max-w-[260px] rounded-md border border-[#29364B] bg-[#192235]/95 px-3 py-2 shadow-lg backdrop-blur-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#E9EDF5] break-all">
              {hoverInfo.title}
            </span>
            <span className="shrink-0 rounded bg-[#101522] px-1.5 py-0.5 font-mono text-[10px] text-[#54D6D0]">
              {hoverInfo.badge}
            </span>
          </div>
          {hoverInfo.subtitle && (
            <p className="mt-1 font-mono text-[10px] text-[#8793A8] break-all">
              {hoverInfo.subtitle}
            </p>
          )}
          <p className="mt-1 text-[10px] text-[#B5C2D9]">{hoverInfo.meta}</p>
        </div>
      )}

      {/* Canvas zoom & fit toolbar */}
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-md border border-[#29364B] bg-[#192235]/95 p-1 shadow-panel">
        <span className="px-1.5 font-mono text-[10px] text-[#8793A8]">{zoomPercent}%</span>
        <Tooltip content="Zoom in (+)" side="bottom">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Zoom in"
            onClick={() => zoomBy(1.25)}
            className="h-7 w-7 p-0"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
        </Tooltip>
        <Tooltip content="Zoom out (-)" side="bottom">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Zoom out"
            onClick={() => zoomBy(0.8)}
            className="h-7 w-7 p-0"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
        </Tooltip>
        <Tooltip content="Fit graph to screen" side="bottom">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Fit to screen"
            onClick={fitToScreen}
            className="h-7 w-7 p-0"
          >
            <LocateFixed className="h-3.5 w-3.5" />
          </Button>
        </Tooltip>
        <Tooltip content="Re-run graph layout" side="bottom">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Re-run layout"
            onClick={rerunLayout}
            className="h-7 w-7 p-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </Tooltip>
      </div>

      {/* Rich Legend bar */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#29364B] bg-[#192235]/92 px-3 py-1.5 text-[11px] text-[#8793A8]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-[#528BFF] bg-[#16223B]" /> Java
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-[#9878FF] bg-[#201B3A]" /> Python
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 bg-[#54D6D0]" /> depends_on
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 bg-[#528BFF]" /> imports
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 border-t border-dashed border-[#9878FF]" /> inherits / implements
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#F2B45C]" /> Cycle / Direct Impact
          </span>
        </div>
        <span className="hidden sm:inline font-mono text-[10px] text-[#8793A8]">
          Click node/edge to inspect · Click group chip to expand/collapse
        </span>
      </div>
    </div>
  );
}
