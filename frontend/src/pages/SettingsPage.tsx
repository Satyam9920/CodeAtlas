import { RefreshCw } from 'lucide-react';
import { PageContainer } from '@/components/layout';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  StatusIndicator,
} from '@/components/ui';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useBackendHealth } from '@/hooks/useBackendHealth';
import { API_CONFIG } from '@/services/apiConfig';
import { formatTimestamp } from '@/utils/formatters';

const PALETTE_SWATCHES = [
  { name: 'Midnight', hex: '#101522' },
  { name: 'Deep Navy', hex: '#192235' },
  { name: 'Slate', hex: '#29364B' },
  { name: 'Electric Blue', hex: '#528BFF' },
  { name: 'Soft Violet', hex: '#9878FF' },
  { name: 'Cyan', hex: '#54D6D0' },
  { name: 'Off White', hex: '#E9EDF5' },
  { name: 'Muted Grey', hex: '#8793A8' },
  { name: 'Warning Amber', hex: '#F2B45C' },
];

export function SettingsPage() {
  const { health, checking, unreachable, refresh } = useBackendHealth();
  const { activeProject, activeRunId, totalProjects } = useWorkspace();

  return (
    <PageContainer
      title="Settings"
      description="Backend connection telemetry, API gateway configuration, design tokens, and application metadata."
      badge={
        <Badge variant="default" mono>
          v0.1.0 · SCHEMA 1.0.0
        </Badge>
      }
      actions={
        <Button
          variant="secondary"
          size="sm"
          loading={checking}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => {
            void refresh();
          }}
        >
          Probe Backend
        </Button>
      }
    >
      {unreachable && !checking && (
        <ErrorState
          title="Backend Gateway Offline"
          code="BACKEND_UNREACHABLE"
          message={`Could not connect to Spring Boot at ${API_CONFIG.baseUrl}/health.`}
          onRetry={() => {
            void refresh();
          }}
        />
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Backend Connection & Environment</CardTitle>
            <CardDescription>Configured via VITE_API_BASE_URL in environment settings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-[#29364B] pb-2.5">
              <span className="text-[#8793A8]">API Base URL</span>
              <code className="font-mono text-xs text-[#E9EDF5]">{API_CONFIG.baseUrl}</code>
            </div>
            <div className="flex items-center justify-between border-b border-[#29364B] pb-2.5">
              <span className="text-[#8793A8]">Request Timeout</span>
              <code className="font-mono text-xs text-[#E9EDF5]">
                {API_CONFIG.requestTimeoutMs} ms
              </code>
            </div>
            <div className="flex items-center justify-between border-b border-[#29364B] pb-2.5">
              <span className="text-[#8793A8]">ZIP Upload Timeout</span>
              <code className="font-mono text-xs text-[#E9EDF5]">
                {API_CONFIG.uploadTimeoutMs} ms
              </code>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#8793A8]">Active Context</span>
              <code className="font-mono text-xs text-[#E9EDF5]">
                {activeProject ? `${activeProject.name} (${activeRunId ?? '—'})` : `${totalProjects} project(s)`}
              </code>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Service Health Telemetry</CardTitle>
            <CardDescription>Live readiness reported by Spring Boot GET /health</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-[#29364B] pb-2.5">
              <span className="text-[#8793A8]">Spring Boot Gateway</span>
              <StatusIndicator status={checking ? 'RUNNING' : health?.status ?? 'DOWN'} />
            </div>
            <div className="flex items-center justify-between border-b border-[#29364B] pb-2.5">
              <span className="text-[#8793A8]">SQLite Persistence</span>
              <StatusIndicator status={checking ? 'RUNNING' : health?.database ?? 'DOWN'} />
            </div>
            <div className="flex items-center justify-between border-b border-[#29364B] pb-2.5">
              <span className="text-[#8793A8]">Python FastAPI Engine</span>
              <StatusIndicator status={checking ? 'RUNNING' : health?.python_service ?? 'DOWN'} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#8793A8]">Last Checked</span>
              <span className="font-mono text-xs text-[#8793A8]">
                {formatTimestamp(health?.timestamp)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Design Identity & Application Metadata</CardTitle>
          <CardDescription>
            CODEATLAS — Dark Editorial Tech × Intelligent Visualization
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-md border border-[#29364B] bg-[#101522] p-3">
              <p className="text-xs text-[#8793A8]">Display Font</p>
              <p className="mt-1 font-display text-sm font-semibold text-[#E9EDF5]">Space Grotesk</p>
            </div>
            <div className="rounded-md border border-[#29364B] bg-[#101522] p-3">
              <p className="text-xs text-[#8793A8]">UI & Body Font</p>
              <p className="mt-1 font-sans text-sm font-semibold text-[#E9EDF5]">Inter</p>
            </div>
            <div className="rounded-md border border-[#29364B] bg-[#101522] p-3">
              <p className="text-xs text-[#8793A8]">Technical & Code Font</p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#E9EDF5]">JetBrains Mono</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 lg:grid-cols-9">
            {PALETTE_SWATCHES.map((swatch) => (
              <div
                key={swatch.hex}
                className="rounded-md border border-[#29364B] bg-[#101522] p-2"
              >
                <div
                  className="h-7 w-full rounded border border-[#29364B]"
                  style={{ backgroundColor: swatch.hex }}
                />
                <p className="mt-1.5 text-[11px] font-medium text-[#E9EDF5]">{swatch.name}</p>
                <p className="font-mono text-[10px] text-[#8793A8]">{swatch.hex}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </PageContainer>
  );
}
