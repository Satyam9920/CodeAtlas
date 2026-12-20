import { Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout';
import { ArchitectureMapPage } from '@/pages/ArchitectureMapPage';
import { ChangeImpactPage } from '@/pages/ChangeImpactPage';
import { CodeMetricsPage } from '@/pages/CodeMetricsPage';
import { DataFlowDiagramPage } from '@/pages/DataFlowDiagramPage';
import { DependencyAnalysisPage } from '@/pages/DependencyAnalysisPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { ProjectsPage } from '@/pages/ProjectsPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { SettingsPage } from '@/pages/SettingsPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/architecture" element={<ArchitectureMapPage />} />
        <Route path="/data-flow" element={<DataFlowDiagramPage />} />
        <Route path="/dependencies" element={<DependencyAnalysisPage />} />
        <Route path="/impact" element={<ChangeImpactPage />} />
        <Route path="/metrics" element={<CodeMetricsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
