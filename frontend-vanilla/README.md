# CodeAtlas — Vanilla HTML5 / CSS3 / ES6+ Frontend

A zero-dependency, lightweight web frontend for **CodeAtlas**, built purely with HTML5, CSS3, ES6+ JavaScript Modules, native Fetch API (plus XHR upload progress events), and custom interactive SVG graph renderers.

## Folder Structure

```text
frontend-vanilla/
├── index.html
├── README.md
├── css/
│   ├── tokens.css
│   ├── base.css
│   └── components.css
├── js/
│   ├── app.js
│   ├── config.js
│   ├── components/
│   │   ├── archCanvas.js
│   │   ├── dfdCanvas.js
│   │   ├── dfdInspector.js
│   │   ├── layout.js
│   │   ├── nodeInspector.js
│   │   └── ui.js
│   ├── data/
│   │   └── codeatlasDfdModel.js
│   ├── pages/
│   │   ├── architecturePage.js
│   │   ├── dataFlowPage.js
│   │   ├── dependenciesPage.js
│   │   ├── impactPage.js
│   │   ├── metricsPage.js
│   │   ├── notFoundPage.js
│   │   ├── overviewPage.js
│   │   ├── projectsPage.js
│   │   ├── reportsPage.js
│   │   └── settingsPage.js
│   ├── services/
│   │   └── apiClient.js
│   ├── state/
│   │   └── store.js
│   └── utils/
│       ├── architectureGraph.js
│       ├── dom.js
│       ├── formatters.js
│       └── repositoryDfdBuilder.js
└── tests/
    └── vanilla.test.mjs
```

## Running Locally

1. Ensure the Python FastAPI service (`127.0.0.1:8001`) and Java Spring Boot backend (`localhost:8080`) are running.
2. Serve `frontend-vanilla/` on `http://127.0.0.1:5173` (already permitted by Spring Boot CORS configuration) using Python's built-in static server:

```powershell
python -m http.server 5173 --bind 127.0.0.1 --directory C:\Users\satya\OneDrive\Desktop\CodeAtlas\frontend-vanilla
```

Then open `http://127.0.0.1:5173` in your browser.
