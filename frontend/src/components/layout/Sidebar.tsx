import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { CodeAtlasLogo } from '@/assets/CodeAtlasLogo';
import { NAV_ITEMS, type NavItem } from '@/routes/navigation';
import { cn } from '@/utils/cn';
import type { HealthResponse } from '@/types/api';

export interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  health: HealthResponse | null;
  healthChecking: boolean;
}

const SECTION_LABELS: Record<NavItem['section'], string> = {
  workspace: 'Workspace',
  analysis: 'Intelligence',
  system: 'System',
};

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  health,
  healthChecking,
}: SidebarProps) {
  const sections: NavItem['section'][] = ['workspace', 'analysis', 'system'];

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const navContent = (isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col bg-[#192235] border-r border-[#29364B]">
      {/* Brand header */}
      <div
        className={cn(
          'flex h-14 items-center border-b border-[#29364B] px-3.5',
          collapsed && !isMobileDrawer ? 'justify-center' : 'justify-between',
        )}
      >
        <NavLink
          to="/"
          onClick={onCloseMobile}
          className="rounded-md focus-visible:outline-none"
          aria-label="CodeAtlas Home"
        >
          <CodeAtlasLogo compact={collapsed && !isMobileDrawer} size="sm" />
        </NavLink>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-[#8793A8] hover:bg-[#29364B]/60 hover:text-[#E9EDF5]"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex rounded-md p-1 text-[#8793A8] transition-colors hover:bg-[#29364B]/60 hover:text-[#E9EDF5]"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Navigation sections */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5" aria-label="Main navigation">
        {sections.map((section) => {
          const items = NAV_ITEMS.filter((item) => item.section === section);
          return (
            <div key={section}>
              {(!collapsed || isMobileDrawer) && (
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8793A8]/80">
                  {SECTION_LABELS[section]}
                </p>
              )}
              <ul className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.id}>
                      <NavLink
                        to={item.path}
                        end={item.path === '/'}
                        onClick={onCloseMobile}
                        title={collapsed && !isMobileDrawer ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'group relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors duration-150',
                            collapsed && !isMobileDrawer && 'justify-center px-2',
                            isActive
                              ? 'bg-[#528BFF]/15 text-[#E9EDF5]'
                              : 'text-[#8793A8] hover:bg-[#29364B]/45 hover:text-[#E9EDF5]',
                          )
                        }
                      >
                        {({ isActive }) => (
                          <>
                            {isActive && (
                              <span
                                aria-hidden="true"
                                className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-[#528BFF]"
                              />
                            )}
                            <Icon
                              className={cn(
                                'h-4 w-4 shrink-0 transition-colors',
                                isActive
                                  ? 'text-[#528BFF]'
                                  : 'text-[#8793A8] group-hover:text-[#E9EDF5]',
                              )}
                              aria-hidden="true"
                            />
                            {(!collapsed || isMobileDrawer) && (
                              <span className="truncate">{item.label}</span>
                            )}
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Bottom environment / telemetry footer */}
      <div className="border-t border-[#29364B] p-3">
        {collapsed && !isMobileDrawer ? (
          <div className="flex justify-center" title="Backend connection status">
            <span
              className={cn(
                'h-2.5 w-2.5 rounded-full',
                healthChecking
                  ? 'bg-[#528BFF] animate-pulse'
                  : health?.status === 'UP'
                    ? 'bg-[#54D6D0]'
                    : health?.status === 'DEGRADED'
                      ? 'bg-[#F2B45C]'
                      : 'bg-[#8793A8]',
              )}
            />
          </div>
        ) : (
          <div className="rounded-md border border-[#29364B] bg-[#101522] px-3 py-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-[11px] text-[#8793A8]">ENGINE</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#E9EDF5]">
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    healthChecking
                      ? 'bg-[#528BFF] animate-pulse'
                      : health?.status === 'UP'
                        ? 'bg-[#54D6D0]'
                        : health?.status === 'DEGRADED'
                          ? 'bg-[#F2B45C]'
                          : 'bg-[#8793A8]',
                  )}
                />
                {healthChecking ? 'CHECKING' : health?.status ?? 'STANDBY'}
              </span>
            </div>
            <p className="mt-1 truncate font-mono text-[10px] text-[#8793A8]">
              Schema v1.0.0 · Ready
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-[width] duration-200',
          collapsed ? 'w-[4.5rem]' : 'w-[15.5rem]',
        )}
      >
        {navContent(false)}
      </aside>

      {/* Mobile drawer sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-[#101522]/80 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[16rem] max-w-[85vw]">{navContent(true)}</aside>
        </div>
      )}
    </>
  );
}
