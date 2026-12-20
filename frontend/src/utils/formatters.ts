/**
 * Formatting helpers for timestamps, identifiers, and technical metrics.
 */
export function formatTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatCount(value?: number | null): string {
  if (value === undefined || value === null) return '—';
  return new Intl.NumberFormat('en-US').format(value);
}

export function truncateIdentifier(id: string, maxLength = 48): string {
  if (id.length <= maxLength) return id;
  return `${id.slice(0, maxLength - 3)}...`;
}

export interface EdgeKindGranularityMeta {
  entityLabel: string;
  metricCardLabel: string;
  selectOptionLabel: string;
}

const EDGE_KIND_GRANULARITY_MAP: Record<string, EdgeKindGranularityMeta> = {
  depends_on: {
    entityLabel: 'File nodes',
    metricCardLabel: 'File-Level depends_on',
    selectOptionLabel: 'depends_on (Files)',
  },
  imports: {
    entityLabel: 'File, Module, Package, Class, Interface & Function nodes',
    metricCardLabel: 'Import Edges (Files, Modules & Symbols)',
    selectOptionLabel: 'imports (Files, Modules & Symbols)',
  },
  calls: {
    entityLabel: 'Function & Method nodes',
    metricCardLabel: 'Call Edges (Functions & Methods)',
    selectOptionLabel: 'calls (Functions & Methods)',
  },
  inherits: {
    entityLabel: 'Class & Interface nodes',
    metricCardLabel: 'Inheritance Edges (Classes & Interfaces)',
    selectOptionLabel: 'inherits (Classes & Interfaces)',
  },
  implements: {
    entityLabel: 'Class & Interface nodes',
    metricCardLabel: 'Implementation Edges (Classes & Interfaces)',
    selectOptionLabel: 'implements (Classes & Interfaces)',
  },
};

export function getEdgeKindGranularityMeta(edgeKind?: string | null): EdgeKindGranularityMeta {
  if (edgeKind && edgeKind in EDGE_KIND_GRANULARITY_MAP) {
    return EDGE_KIND_GRANULARITY_MAP[edgeKind];
  }
  return {
    entityLabel: 'Graph entities',
    metricCardLabel: 'Dependency Relationships',
    selectOptionLabel: edgeKind || 'depends_on',
  };
}
