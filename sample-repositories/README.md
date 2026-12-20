# CodeAtlas Sample Repositories

Small, safe, manually labeled source repositories used to validate schema compliance, parser extraction precision/recall, circular dependency detection, and change-impact analysis.

| Repository | Languages | Files | Key Architectural Features | Expected Fixtures |
| :--- | :--- | :---: | :--- | :--- |
| `java-sample-mini/` | Java | 5 | Packages, interface (`Identifiable`), inheritance (`OrderService -> BaseEntity`), intra-repo calls, intentional cycle (`OrderService.java <-> BillingService.java`) | [Graph](../shared/graph-schema/fixtures/java-sample-mini.expected-graph.json) / [Analysis](../shared/graph-schema/fixtures/java-sample-mini.expected-analysis.json) |
| `python-sample-mini/` | Python | 5 | Package (`app`), modules, inheritance (`User(BaseRecord)`), functions & methods, relative import (`.auth`), intentional cycle (`auth.py <-> audit.py`) | [Graph](../shared/graph-schema/fixtures/python-sample-mini.expected-graph.json) / [Analysis](../shared/graph-schema/fixtures/python-sample-mini.expected-analysis.json) |
| `mixed-polyglot-mini/` | Java + Python | 7 | Combined Java gateway + Python worker trees, inheritance in both languages, one intentional cycle per language (`TaskRouter.java <-> MetricsHelper.java`, `task_runner.py <-> notifier.py`) | [Graph](../shared/graph-schema/fixtures/mixed-polyglot-mini.expected-graph.json) / [Analysis](../shared/graph-schema/fixtures/mixed-polyglot-mini.expected-analysis.json) |
