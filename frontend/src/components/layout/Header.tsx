import { Link } from 'react-router-dom';
import { ChevronRight, FolderGit2, Menu, RefreshCw } from 'lucide-react';
import { StatusIndicator, Tooltip } from '@/components/ui';
import { useWorkspace } from '@/context/WorkspaceContext';
import type { HealthResponse } from '@/types/api';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export interface HeaderProps {
  breadcrumbs: BreadcrumbItem[];
  onOpenMobileNav: () => void;
  health: HealthResponse | null;
  healthChecking: boolean;
  onRefreshHealth: () => void;
}

export function Header({
  breadcrumbs,
  onOpenMobileNav,
  health,
  healthChecking,
  onRefreshHealth,
}: HeaderProps) {
  const { projects, activeProjectId, selectProject, runs, activeRunId, setActiveRunId } =
    useWorkspace();

  const statusValue = healthChecking
    ? 'RUNNING'
    : health?.status === 'UP'
      ? 'UP'
      : health?.status === 'DEGRADED'
        ? 'DEGRADED'
        : 'DOWN';

  const statusLabel = healthChecking
    ? 'PROBING API'
    : health
      ? `API ${health.status}`
      : 'API OFFLINE';

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#29364B] bg-[#192235]/95 px-4 backdrop-blur-sm sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="inline-flex rounded-md border border-[#29364B] bg-[#101522] p-1.5 text-[#8793A8] hover:text-[#E9EDF5] lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-1.5 min-w-0">
                {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#8793A8]/70" />}
                {crumb.to && !isLast ? (
                  <Link
                    to={crumb.to}
                    className="truncate text-[#8793A8] transition-colors hover:text-[#E9EDF5]"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span
                    className={
                      isLast
                        ? 'truncate font-medium text-[#E9EDF5]'
                        : 'truncate text-[#8793A8]'
                    }
                    aria-current={isLast ? 'page' : undefined}
                  >
                    {crumb.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {projects.length > 0 && (
          <div className="flex items-center gap-1.5">
            <div className="relative flex items-center">
              <FolderGit2
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#528BFF]"
                aria-hidden="true"
              />
              <select
                aria-label="Active project"
                value={activeProjectId ?? ''}
                onChange={(e) => selectProject(e.target.value || null)}
                className="h-7 max-w-[7.5rem] sm:max-w-[11rem] rounded-md border border-[#29364B] bg-[#101522] pl-7 pr-2 text-xs text-[#E9EDF5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#528BFF]"
              >
                {projects.map((p) => (
                  <option key={p.project_id} value={p.project_id} className="bg-[#192235]">
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {runs.length > 1 && (
              <select
                aria-label="Active analysis run"
                value={activeRunId ?? ''}
                onChange={(e) => setActiveRunId(e.target.value || null)}
                className="hidden sm:block h-7 max-w-[8.5rem] rounded-md border border-[#29364B] bg-[#101522] px-2 font-mono text-[11px] text-[#8793A8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#528BFF]"
              >
                {runs.map((r) => (
                  <option key={r.run_id} value={r.run_id} className="bg-[#192235]">
                    {r.run_id} ({r.status})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        <Tooltip
          side="bottom"
          content={
            health
              ? `DB: ${health.database} · Python Engine: ${health.python_service}`
              : 'Spring Boot gateway health check'
          }
        >
          <StatusIndicator status={statusValue} label={statusLabel} />
        </Tooltip>

        <button
          type="button"
          onClick={onRefreshHealth}
          disabled={healthChecking}
          aria-label="Refresh backend status"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#29364B] bg-[#101522] text-[#8793A8] transition-colors hover:border-[#3A4C69] hover:text-[#E9EDF5] disabled:opacity-50"
        >
          <RefreshCw className={healthChecking ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
        </button>
      </div>
    </header>
  );
}
