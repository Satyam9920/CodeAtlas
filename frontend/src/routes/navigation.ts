import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  FileSpreadsheet,
  FolderGit2,
  GitCompareArrows,
  LayoutDashboard,
  Network,
  Radar,
  Settings,
  Workflow,
} from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  description: string;
  section: 'workspace' | 'analysis' | 'system';
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    path: '/',
    icon: LayoutDashboard,
    description: 'Platform summary, active project context, and system readiness.',
    section: 'workspace',
  },
  {
    id: 'projects',
    label: 'Projects',
    path: '/projects',
    icon: FolderGit2,
    description: 'Upload repository archives, inspect analysis runs, and manage workspaces.',
    section: 'workspace',
  },
  {
    id: 'architecture',
    label: 'Architecture Map',
    path: '/architecture',
    icon: Network,
    description: 'Interactive cross-language Cytoscape.js dependency graph explorer.',
    section: 'analysis',
  },
  {
    id: 'data-flow',
    label: 'Data Flow Diagram',
    path: '/data-flow',
    icon: Workflow,
    description: 'Level 0, Level 1, and Level 2 system and static repository data flow diagrams.',
    section: 'analysis',
  },
  {
    id: 'dependencies',
    label: 'Dependency Analysis',
    path: '/dependencies',
    icon: GitCompareArrows,
    description: 'Strongly connected components, circular dependency paths, and edge evidence.',
    section: 'analysis',
  },
  {
    id: 'impact',
    label: 'Change Impact',
    path: '/impact',
    icon: Radar,
    description: 'Reverse-BFS potential impact set estimation and hop-distance tracing.',
    section: 'analysis',
  },
  {
    id: 'metrics',
    label: 'Code Metrics',
    path: '/metrics',
    icon: BarChart3,
    description: 'Coupling indicators, fan-in/fan-out rankings, and language distributions.',
    section: 'analysis',
  },
  {
    id: 'reports',
    label: 'Reports',
    path: '/reports',
    icon: FileSpreadsheet,
    description: 'Downloadable JSON and CSV architecture audit exports.',
    section: 'analysis',
  },
  {
    id: 'settings',
    label: 'Settings',
    path: '/settings',
    icon: Settings,
    description: 'API endpoint configuration, service health diagnostics, and schema info.',
    section: 'system',
  },
];

export function findNavItemByPath(pathname: string): NavItem {
  if (pathname === '/') {
    return NAV_ITEMS[0];
  }
  return (
    NAV_ITEMS.find((item) => item.path !== '/' && pathname.startsWith(item.path)) ?? NAV_ITEMS[0]
  );
}
