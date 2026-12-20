export function formatTimestamp(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatCount(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '—';
  }
  return Number(value).toLocaleString();
}

export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) return '—';
  const value = Number(bytes);
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

export function truncateIdentifier(identifier, maxLen = 42) {
  if (!identifier) return '';
  if (identifier.length <= maxLen) return identifier;
  return `…${identifier.slice(-(maxLen - 1))}`;
}

export function getEdgeKindGranularityMeta(edgeKind) {
  switch (edgeKind) {
    case 'depends_on':
      return {
        label: 'Depends On (File)',
        scope: 'File-level normalized dependency',
        tone: 'blue',
      };
    case 'imports':
      return {
        label: 'Imports (File / Module)',
        scope: 'Module/file import edge',
        tone: 'cyan',
      };
    case 'calls':
      return {
        label: 'Calls (Function / Method)',
        scope: 'Symbol call relationship',
        tone: 'violet',
      };
    case 'inherits':
      return {
        label: 'Inherits (Class)',
        scope: 'Class inheritance hierarchy',
        tone: 'warning',
      };
    case 'implements':
      return {
        label: 'Implements (Interface)',
        scope: 'Interface realization',
        tone: 'green',
      };
    default:
      return {
        label: edgeKind || 'Unknown',
        scope: 'Static graph relationship',
        tone: 'neutral',
      };
  }
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
