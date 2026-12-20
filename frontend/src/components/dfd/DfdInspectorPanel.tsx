import { ArrowDownLeft, ArrowUpRight, FileCode2, GitFork, X } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui';
import type { DfdDiagramDefinition, DfdFlow, DfdNode } from '@/data/codeatlasDfdModel';

export interface DfdInspectorPanelProps {
  diagram: DfdDiagramDefinition;
  selectedNode: DfdNode | null;
  selectedFlow: DfdFlow | null;
  onSelectNode: (nodeId: string) => void;
  onSelectFlow: (flowId: string) => void;
  onDrillDownProcess: (processId: string) => void;
  onClose: () => void;
}

export function DfdInspectorPanel({
  diagram,
  selectedNode,
  selectedFlow,
  onSelectNode,
  onSelectFlow,
  onDrillDownProcess,
  onClose,
}: DfdInspectorPanelProps) {
  if (selectedFlow) {
    const srcNode = diagram.nodes.find((n) => n.id === selectedFlow.source);
    const tgtNode = diagram.nodes.find((n) => n.id === selectedFlow.target);
    const confVariant =
      selectedFlow.confidence === 'confirmed'
        ? 'cyan'
        : selectedFlow.confidence === 'inferred'
          ? 'violet'
          : 'amber';

    return (
      <Card>
        <CardHeader
          action={
            <button
              type="button"
              onClick={onClose}
              aria-label="Close flow inspector"
              className="rounded p-1 text-[#8793A8] hover:bg-[#29364B]/60 hover:text-[#E9EDF5]"
            >
              <X className="h-4 w-4" />
            </button>
          }
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={confVariant} mono>
              DATA FLOW · {selectedFlow.confidence.toUpperCase()}
            </Badge>
          </div>
          <CardTitle className="mt-2 text-sm">{selectedFlow.label}</CardTitle>
          <CardDescription>{selectedFlow.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="rounded-md border border-[#29364B] bg-[#101522] p-3 space-y-2">
            <div>
              <span className="text-[#8793A8]">Source</span>
              <button
                type="button"
                onClick={() => onSelectNode(selectedFlow.source)}
                className="mt-0.5 block text-left font-mono text-[#528BFF] hover:underline"
              >
                {srcNode ? `${srcNode.code} · ${srcNode.label}` : selectedFlow.source}
              </button>
            </div>
            <div>
              <span className="text-[#8793A8]">Target</span>
              <button
                type="button"
                onClick={() => onSelectNode(selectedFlow.target)}
                className="mt-0.5 block text-left font-mono text-[#54D6D0] hover:underline"
              >
                {tgtNode ? `${tgtNode.code} · ${tgtNode.label}` : selectedFlow.target}
              </button>
            </div>
            <div className="border-t border-[#29364B] pt-2">
              <span className="text-[#8793A8]">Data Payload</span>
              <p className="mt-0.5 font-mono text-[#E9EDF5] break-words">
                {selectedFlow.dataPayload}
              </p>
            </div>
            {selectedFlow.evidence && (
              <div className="border-t border-[#29364B] pt-2">
                <span className="text-[#8793A8]">Verified Evidence</span>
                <p className="mt-0.5 font-mono text-[#E9EDF5] break-all">
                  {selectedFlow.evidence}
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!selectedNode) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">DFD Inspector</CardTitle>
          <CardDescription>
            Select any External Entity, Process, Data Store, or Data Flow arrow to inspect inputs, outputs, connected symbols, and source evidence.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-[#8793A8]">
          <div className="rounded-md border border-[#29364B] bg-[#101522] p-3 space-y-1">
            <p className="font-medium text-[#E9EDF5]">{diagram.title}</p>
            <p>
              Elements: <span className="font-mono text-[#54D6D0]">{diagram.nodes.length}</span> ·
              Data Flows: <span className="font-mono text-[#54D6D0]">{diagram.flows.length}</span>
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const incoming = diagram.flows.filter((f) => f.target === selectedNode.id);
  const outgoing = diagram.flows.filter((f) => f.source === selectedNode.id);
  const connectedIds = Array.from(
    new Set([...incoming.map((f) => f.source), ...outgoing.map((f) => f.target)]),
  );
  const connectedNodes = connectedIds
    .map((id) => diagram.nodes.find((n) => n.id === id))
    .filter((n): n is DfdNode => Boolean(n));

  const kindBadgeVariant =
    selectedNode.confidence === 'unresolved'
      ? 'amber'
      : selectedNode.kind === 'data_store'
        ? 'cyan'
        : selectedNode.kind === 'process'
          ? 'violet'
          : 'blue';

  return (
    <Card>
      <CardHeader
        action={
          <button
            type="button"
            onClick={onClose}
            aria-label="Close DFD inspector"
            className="rounded p-1 text-[#8793A8] hover:bg-[#29364B]/60 hover:text-[#E9EDF5]"
          >
            <X className="h-4 w-4" />
          </button>
        }
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={kindBadgeVariant} mono>
            {selectedNode.kind === 'process'
              ? `P${selectedNode.code}`
              : selectedNode.code}{' '}
            · {selectedNode.kind.replace('_', ' ').toUpperCase()}
          </Badge>
          {selectedNode.confidence && (
            <Badge
              variant={
                selectedNode.confidence === 'confirmed'
                  ? 'cyan'
                  : selectedNode.confidence === 'inferred'
                    ? 'violet'
                    : 'amber'
              }
              mono
            >
              {selectedNode.confidence}
            </Badge>
          )}
        </div>
        <CardTitle className="mt-2 break-words">{selectedNode.label}</CardTitle>
        <CardDescription className="break-all">{selectedNode.description}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        {selectedNode.drilldownLevel2Id && (
          <Button
            size="sm"
            variant="primary"
            className="w-full"
            leftIcon={<GitFork className="h-3.5 w-3.5" />}
            onClick={() => onDrillDownProcess(selectedNode.drilldownLevel2Id!)}
          >
            Drill Down to Level 2 (Internal Operations)
          </Button>
        )}

        {/* Input Data Flows */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 font-medium text-[#E9EDF5]">
            <ArrowDownLeft className="h-3.5 w-3.5 text-[#54D6D0]" />
            <span>Input Data Flows ({incoming.length})</span>
          </div>
          {incoming.length === 0 ? (
            <p className="text-[#8793A8]">No inbound flows at this DFD level.</p>
          ) : (
            <ul className="max-h-32 overflow-y-auto space-y-1.5">
              {incoming.map((flow) => (
                <li
                  key={flow.id}
                  className="rounded border border-[#29364B] bg-[#101522] p-2"
                >
                  <button
                    type="button"
                    onClick={() => onSelectFlow(flow.id)}
                    className="font-medium text-left text-[#54D6D0] hover:underline"
                  >
                    {flow.label}
                  </button>
                  <p className="mt-0.5 font-mono text-[10px] text-[#8793A8]">
                    From: {flow.source} · {flow.dataPayload}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Output Data Flows */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 font-medium text-[#E9EDF5]">
            <ArrowUpRight className="h-3.5 w-3.5 text-[#9878FF]" />
            <span>Output Data Flows ({outgoing.length})</span>
          </div>
          {outgoing.length === 0 ? (
            <p className="text-[#8793A8]">No outbound flows at this DFD level.</p>
          ) : (
            <ul className="max-h-32 overflow-y-auto space-y-1.5">
              {outgoing.map((flow) => (
                <li
                  key={flow.id}
                  className="rounded border border-[#29364B] bg-[#101522] p-2"
                >
                  <button
                    type="button"
                    onClick={() => onSelectFlow(flow.id)}
                    className="font-medium text-left text-[#9878FF] hover:underline"
                  >
                    {flow.label}
                  </button>
                  <p className="mt-0.5 font-mono text-[10px] text-[#8793A8]">
                    To: {flow.target} · {flow.dataPayload}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Connected Processes / Entities / Stores */}
        <div className="space-y-1.5">
          <p className="font-medium text-[#E9EDF5]">
            Connected Elements ({connectedNodes.length})
          </p>
          {connectedNodes.length === 0 ? (
            <p className="text-[#8793A8]">Isolated element at this level.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {connectedNodes.map((cn) => (
                <button
                  key={cn.id}
                  type="button"
                  onClick={() => onSelectNode(cn.id)}
                  className="rounded border border-[#29364B] bg-[#101522] px-2 py-1 font-mono text-[11px] text-[#E9EDF5] hover:border-[#528BFF]"
                >
                  {cn.kind === 'process' ? `P${cn.code}` : cn.code} · {cn.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Source Files & API Endpoints */}
        {(selectedNode.sourceFiles.length > 0 || selectedNode.apiEndpoints.length > 0) && (
          <div className="rounded-md border border-[#29364B] bg-[#101522] p-3 space-y-2">
            {selectedNode.apiEndpoints.length > 0 && (
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#8793A8]">
                  API Endpoints
                </p>
                <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-[#54D6D0]">
                  {selectedNode.apiEndpoints.map((ep) => (
                    <li key={ep} className="break-all">
                      {ep}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {selectedNode.sourceFiles.length > 0 && (
              <div>
                <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#8793A8]">
                  <FileCode2 className="h-3 w-3" />
                  <span>Related Source Files</span>
                </div>
                <ul className="mt-1 max-h-28 overflow-y-auto space-y-0.5 font-mono text-[11px] text-[#E9EDF5]">
                  {selectedNode.sourceFiles.map((sf) => (
                    <li key={sf} className="break-all">
                      {sf}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
