import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useBackendHealth } from '@/hooks/useBackendHealth';
import { findNavItemByPath } from '@/routes/navigation';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { health, checking, refresh } = useBackendHealth();

  const currentNav = findNavItemByPath(location.pathname);
  const breadcrumbs =
    currentNav.path === '/'
      ? [{ label: 'CodeAtlas', to: '/' }, { label: 'Overview' }]
      : [
          { label: 'CodeAtlas', to: '/' },
          { label: currentNav.label },
        ];

  return (
    <div className="flex min-h-screen bg-[#101522] text-[#E9EDF5]">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        health={health}
        healthChecking={checking}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          breadcrumbs={breadcrumbs}
          onOpenMobileNav={() => setMobileOpen(true)}
          health={health}
          healthChecking={checking}
          onRefreshHealth={() => {
            void refresh();
          }}
        />
        <main className="flex-1 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
