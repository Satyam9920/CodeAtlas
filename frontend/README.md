# CodeAtlas Frontend

React + TypeScript + Vite + Tailwind CSS + Cytoscape.js frontend application implementing the **CodeAtlas Dark Editorial Tech** platform and integrating directly with the Spring Boot backend REST API (`http://localhost:8080`).

## Tech Stack

- **Framework:** React `18.3.1`, TypeScript `5.7.2`, Vite `6.0.11`
- **Styling:** Tailwind CSS `3.4.17` with Space Grotesk / Inter / JetBrains Mono typography and `#101522` Midnight dark-mode design tokens (`src/styles/tokens.css`)
- **Routing & HTTP:** React Router `6.28.2`, Axios `1.7.9`
- **Graph Visualization:** Cytoscape.js `3.30.2`
- **Icons & Testing:** Lucide React `0.475.0`, Vitest `5.1.2`, React Testing Library (`@testing-library/react`), `jsdom`

## Environment Configuration

Copy `.env.example` in the frontend directory or define `VITE_API_BASE_URL` (defaults to `http://localhost:8080`):

```env
VITE_API_BASE_URL=http://localhost:8080
```

## Development & Verification Commands

> **Windows note:** If portable Node.js (`v24.11.1`) is installed in `../.tools/node-v24.11.1-win-x64`, prepend it to `PATH` before running `npm`.

```bash
cd frontend
npm install
npm run typecheck   # tsc -b --noEmit
npm test            # vitest run
npm run build       # tsc -b && vite build
npm run dev         # Start Vite dev server on http://localhost:5173
```

## Implemented Application Views

| Route | Component | Capabilities |
| :--- | :--- | :--- |
| `/` | `OverviewPage` | Workspace KPI cards, language composition bar, active run telemetry, and recent repositories table |
| `/projects` | `ProjectsPage` | Drag-and-drop / file-picker `.zip` upload (`100 MB` client check), upload progress bar, search/language filters, run history selector, diagnostics list, and project deletion confirmation modal |
| `/architecture` | `ArchitectureMapPage` | Interactive Cytoscape.js graph canvas (`cose`, `breadthfirst`, `grid`, `circle` layouts), zoom/fit/relayout toolbar, search, language/granularity/node-kind/edge-kind filters, neighborhood focus + depth (`0..3`), cycle cluster highlight & quick-jump strip, impact overlay mode, and contextual `NodeInspectorPanel` |
| `/dependencies` | `DependencyAnalysisPage` | Typed dependency edges table (sortable with incoming/outgoing fan counts & source-line evidence) and Tarjan SCC circular dependency panel |
| `/impact` | `ChangeImpactPage` | Target Explorer node picker, configurable hop limit (`1..6`) and traversed edge kinds, explicit *"Potential Impact Set"* disclaimer banner, direct/indirect hop breakdown, expandable path evidence steps, and *"Highlight in Architecture Map"* integration |
| `/metrics` | `CodeMetricsPage` | Summary KPIs, language / node-kind / edge-relationship distribution charts, coupling definitions, cycle filter toggle, and sortable `node_metrics` fan-in / fan-out table |
| `/reports` | `ReportsPage` | Active project/run switcher, JSON report preview tabs (`Summary`, `Nodes & Edges`, `Raw JSON` with clipboard copy), and live **JSON** & **CSV** report downloads |
| `/settings` | `SettingsPage` | Gateway URL/timeout display, live `/health` telemetry for Spring Boot / SQLite / FastAPI, and design token swatches |

## Directory Layout

- `src/assets/`: Geometric `CodeAtlasLogo` SVG component
- `src/components/ui/`: Design primitives (`Button`, `Input`, `SearchInput`, `Select`, `FilterGroup`, `FilterBar`, `Card`, `Badge`, `StatusIndicator`, `Table`, `Tooltip`, `Modal`, `ToastProvider`, `LoadingState`, `EmptyState`, `ErrorState`, `Skeleton`)
- `src/components/layout/`: `AppShell`, `Sidebar`, `Header` (project/run selectors & backend health pill), `PageContainer`
- `src/components/projects/`: `UploadProjectCard`
- `src/components/graph/`: `CytoscapeGraphCanvas`, `NodeInspectorPanel`
- `src/context/`: `WorkspaceContext` (shared active project, run selection, and project list state persisted in `localStorage`)
- `src/services/`: `apiConfig.ts` and `apiClient.ts`
- `src/types/`: Strict TypeScript REST API contracts (`api.ts`)
- `src/test/`: Vitest setup, shared fixtures, and unit/component/integration tests
