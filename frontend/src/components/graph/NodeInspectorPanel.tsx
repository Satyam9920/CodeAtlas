import { ArrowDownLeft, ArrowUpRight, Boxes, Crosshair, Radar, X } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  LoadingState,
} from '@/components/ui';
import type { ApiClientError } from '@/services/apiClient';
import type { GraphEdge, NodeDetailResponse, NodeMetric } from '@/types/api';
import type { RelatedSymbolsSummary } from '@/utils/architectureGraph';

export interface NodeInspectorPanelProps {
  nodeDetail: NodeDetailResponse | null;
  nodeMetric?: NodeMetric | null;
  relatedSymbols?: RelatedSymbolsSummary | null;
  selectedEdge: GraphEdge | null;
  loading: boolean;
  error: ApiClientError | null;
  onSelectNode: (nodeId: string) => void;
  onFocusNeighborhood: (nodeId: string) => void;
  onTraceImpact: (nodeId: string) => void;
  onClose: () => void;
}

export function NodeInspectorPanel({
  nodeDetail,
  nodeMetric,
  relatedSymbols,
  selectedEdge,
  loading,
  error,
  onSelectNode,
  onFocusNeighborhood,
  onTraceImpact,
  onClose,
}: NodeInspectorPanelProps) {
  if (loading) {
    return <LoadingState label="Inspecting node relationships..." className="py-10" />;
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to inspect node"
        code={error.code}
        message={error.message}
      />
    );
  }

  if (selectedEdge && !nodeDetail) {
    return (
      <Card>
        <CardHeader
          action={
            <button
              type="button"
              onClick={onClose}
              aria-label="Close edge inspector"
              className="rounded p-1 text-[#8793A8] hover:bg-[#29364B]/60 hover:text-[#E9EDF5]"
            >
              <X className="h-4 w-4" />
            </button>
          }
        >
          <Badge variant="cyan" mono>
            EDGE · {selectedEdge.kind}
          </Badge>
          <CardTitle className="mt-2 text-sm">Relationship Evidence</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div>
            <p className="text-[#8793A8]">Source</p>
            <button
              type="button"
              onClick={() => onSelectNode(selectedEdge.source)}
              className="mt-0.5 text-left font-mono text-[#528BFF] hover:underline break-all"
            >
              {selectedEdge.source}
            </button>
          </div>
          <div>
            <p className="text-[#8793A8]">Target</p>
            <button
              type="button"
              onClick={() => onSelectNode(selectedEdge.target)}
              className="mt-0.5 text-left font-mono text-[#54D6D0] hover:underline break-all"
            >
              {selectedEdge.target}
            </button>
          </div>
          <div className="flex items-center justify-between border-t border-[#29364B] pt-2.5">
            <span className="text-[#8793A8]">Confidence</span>
            <Badge variant="default" mono>
              {selectedEdge.confidence}
            </Badge>
          </div>
          <div>
            <p className="text-[#8793A8]">Source Evidence</p>
            <p className="mt-0.5 font-mono text-[#E9EDF5] break-all">
              {selectedEdge.evidence_file ?? '—'}
              {selectedEdge.evidence_line ? `:${selectedEdge.evidence_line}` : ''}
            </p>
          </div>
          {selectedEdge.derived_from && selectedEdge.derived_from.length > 0 && (
            <div>
              <p className="text-[#8793A8]">Derived From</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {selectedEdge.derived_from.map((k) => (
                  <Badge key={k} variant="violet" mono>
                    {k}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (!nodeDetail) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Architecture Inspector</CardTitle>
          <CardDescription>
            Click any node or dependency edge on the canvas to inspect source coordinates and evidence.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const { node, incoming_edges, outgoing_edges } = nodeDetail;
  const langVariant =
    node.language === 'java' ? 'blue' : node.language === 'python' ? 'violet' : 'cyan';
  const qualifiedName =
    typeof node.metadata?.qualified_name === 'string' && node.metadata.qualified_name.trim()
      ? node.metadata.qualified_name
      : null;
  const fullDisplayName = qualifiedName ?? node.file_path ?? node.id;
  const sourceLocation =
    node.file_path && node.start_line && node.end_line
      ? `${node.file_path}:L${node.start_line}–L${node.end_line}`
      : node.start_line && node.end_line
        ? `L${node.start_line}–L${node.end_line}`
        : '—';

  const hasRelatedSymbols = Boolean(
    relatedSymbols &&
      (relatedSymbols.parentContainer ||
        relatedSymbols.childSymbols.length > 0 ||
        relatedSymbols.siblingSymbols.length > 0),
  );

  return (
    <Card>
      <CardHeader
        action={
          <button
            type="button"
            onClick={onClose}
            aria-label="Close node inspector"
            className="rounded p-1 text-[#8793A8] hover:bg-[#29364B]/60 hover:text-[#E9EDF5]"
          >
            <X className="h-4 w-4" />
          </button>
        }
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={langVariant} mono>
            {node.language}
          </Badge>
          <Badge variant="default" mono>
            {node.kind}
          </Badge>
          {nodeMetric?.in_cycle && (
            <Badge variant="amber" mono>
              IN CYCLE
            </Badge>
          )}
        </div>
        <CardTitle className="mt-2 break-words">{node.name}</CardTitle>
        <CardDescription className="font-mono text-[11px] break-all">
          {qualifiedName && qualifiedName !== node.name ? `${qualifiedName} · ${node.id}` : node.id}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        <div className="rounded-md border border-[#29364B] bg-[#101522] p-3 space-y-1.5">
          <div className="flex justify-between gap-2">
            <span className="text-[#8793A8]">Full Name</span>
            <span className="font-mono text-[#E9EDF5] text-right break-all">
              {fullDisplayName}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#8793A8]">Node Type</span>
            <span className="font-mono text-[#E9EDF5]">{node.kind}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#8793A8]">File Path</span>
            <span className="font-mono text-[#E9EDF5] text-right break-all">
              {node.file_path ?? '—'}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#8793A8]">Source Location</span>
            <span className="font-mono text-[#E9EDF5] text-right break-all">
              {sourceLocation}
            </span>
          </div>
          {nodeMetric && (
            <div className="flex justify-between gap-2 border-t border-[#29364B] pt-1.5">
              <span className="text-[#8793A8]">Coupling (In / Out)</span>
              <span className="font-mono text-[#54D6D0]">
                {nodeMetric.in_degree} in · {nodeMetric.out_degree} out
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<Crosshair className="h-3.5 w-3.5 text-[#528BFF]" />}
            onClick={() => onFocusNeighborhood(node.id)}
          >
            Focus Neighborhood
          </Button>
          <Button
            size="sm"
            variant="outline"
            leftIcon={<Radar className="h-3.5 w-3.5 text-[#F2B45C]" />}
            onClick={() => onTraceImpact(node.id)}
          >
            Trace Change Impact
          </Button>
        </div>

        {/* Related classes & methods from real repository AST */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 font-medium text-[#E9EDF5]">
            <Boxes className="h-3.5 w-3.5 text-[#528BFF]" />
            <span>Related Classes &amp; Methods</span>
          </div>
          {!hasRelatedSymbols ? (
            <p className="text-[#8793A8]">
              No contained or sibling classes/methods in the loaded view.
            </p>
          ) : (
            <div className="space-y-2 rounded-md border border-[#29364B] bg-[#101522] p-2.5">
              {relatedSymbols?.parentContainer && (
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#8793A8]">
                    Contained In ({relatedSymbols.parentContainer.kind})
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectNode(relatedSymbols.parentContainer!.id)}
                    className="mt-0.5 block font-mono text-[11px] text-[#54D6D0] hover:underline break-all text-left"
                  >
                    {relatedSymbols.parentContainer.name}
                  </button>
                </div>
              )}
              {relatedSymbols && relatedSymbols.childSymbols.length > 0 && (
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#8793A8]">
                    Contains ({relatedSymbols.childSymbols.length})
                  </span>
                  <ul className="mt-1 max-h-28 overflow-y-auto space-y-1">
                    {relatedSymbols.childSymbols.map((sym) => (
                      <li key={sym.id} className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectNode(sym.id)}
                          className="font-mono text-[11px] text-[#528BFF] hover:underline truncate text-left"
                        >
                          {sym.name}
                        </button>
                        <span className="shrink-0 font-mono text-[10px] text-[#8793A8]">
                          {sym.kind}
                          {sym.start_line ? `:L${sym.start_line}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {relatedSymbols && relatedSymbols.siblingSymbols.length > 0 && (
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#8793A8]">
                    Same-File Types ({relatedSymbols.siblingSymbols.length})
                  </span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {relatedSymbols.siblingSymbols.map((sym) => (
                      <button
                        key={sym.id}
                        type="button"
                        onClick={() => onSelectNode(sym.id)}
                        className="rounded border border-[#29364B] bg-[#192235] px-2 py-0.5 font-mono text-[10px] text-[#E9EDF5] hover:border-[#528BFF]"
                      >
                        {sym.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Incoming dependencies */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 font-medium text-[#E9EDF5]">
            <ArrowDownLeft className="h-3.5 w-3.5 text-[#54D6D0]" />
            <span>Incoming Dependencies ({incoming_edges.length})</span>
          </div>
          {incoming_edges.length === 0 ? (
            <p className="text-[#8793A8]">No incoming relationships.</p>
          ) : (
            <ul className="max-h-36 overflow-y-auto space-y-1.5">
              {incoming_edges.map((edge, idx) => (
                <li
                  key={`${edge.source}-${edge.kind}-${idx}`}
                  className="rounded border border-[#29364B] bg-[#101522] p-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="default" mono>
                      {edge.kind}
                    </Badge>
                    <span className="font-mono text-[10px] text-[#8793A8]">
                      {edge.evidence_file ?? ''}
                      {edge.evidence_line ? `:L${edge.evidence_line}` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectNode(edge.source)}
                    className="mt-1 text-left font-mono text-[11px] text-[#528BFF] hover:underline break-all"
                  >
                    {edge.source}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Outgoing dependencies */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 font-medium text-[#E9EDF5]">
            <ArrowUpRight className="h-3.5 w-3.5 text-[#9878FF]" />
            <span>Outgoing Dependencies ({outgoing_edges.length})</span>
          </div>
          {outgoing_edges.length === 0 ? (
            <p className="text-[#8793A8]">No outgoing relationships.</p>
          ) : (
            <ul className="max-h-36 overflow-y-auto space-y-1.5">
              {outgoing_edges.map((edge, idx) => (
                <li
                  key={`${edge.target}-${edge.kind}-${idx}`}
                  className="rounded border border-[#29364B] bg-[#101522] p-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="default" mono>
                      {edge.kind}
                    </Badge>
                    <span className="font-mono text-[10px] text-[#8793A8]">
                      {edge.evidence_file ?? ''}
                      {edge.evidence_line ? `:L${edge.evidence_line}` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectNode(edge.target)}
                    className="mt-1 text-left font-mono text-[11px] text-[#9878FF] hover:underline break-all"
                  >
                    {edge.target}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
