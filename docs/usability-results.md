# CodeAtlas — Human Usability Evaluation Results

> **Execution Status:** **PENDING (`0` live participant sessions conducted)**  
> **Protocol:** [`docs/usability-test-protocol.md`](./usability-test-protocol.md) · **Response Sheet:** [`docs/usability-participant-response-template.md`](./usability-participant-response-template.md) · **Facilitator Checklist:** [`docs/usability-facilitator-checklist.md`](./usability-facilitator-checklist.md)

---

## 1. Evidence & Integrity Statement

1. **Human Usability Status (`PENDING`):** No live human participant usability sessions have been conducted in this workspace environment to date (`0 / 3–5` target participants).
2. **Zero Fabricated Metrics:** In strict compliance with `TESTING_STRATEGY.md`, `docs/evaluation-plan.md`, and final-year academic reporting rules, **no synthetic participant IDs, task completion times, error counts, qualitative quotes, or System Usability Scale (SUS) scores have been fabricated**.
3. **Clear Distinction from Automated E2E Testing:** Automated Playwright browser journeys (`tests/e2e/codeatlas.e2e.spec.ts`) verify functional UI correctness, state management, backend integration, and error recovery in Chrome. Those automated checks remain strictly separate from human usability evaluation and are **not** counted as participant data here.

---

## 2. Ready-to-Populate Participant Summary Table (`N = 3–5` Planned)

| Participant ID | Role / Background | Browser & Viewport | Tasks Unassisted (`0..6`) | Tasks With Hint (`0..6`) | Tasks Failed (`0..6`) | Total Time-on-Task (`s`) | Total Errors | SUS Score (`0..100`) | Status |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `P-01` | *Pending live session* | `—` | `—` | `—` | `—` | `—` | `—` | `—` | **Pending** |
| `P-02` | *Pending live session* | `—` | `—` | `—` | `—` | `—` | `—` | `—` | **Pending** |
| `P-03` | *Pending live session* | `—` | `—` | `—` | `—` | `—` | `—` | `—` | **Pending** |
| `P-04` *(optional)* | *Pending live session* | `—` | `—` | `—` | `—` | `—` | `—` | `—` | **Pending** |
| `P-05` *(optional)* | *Pending live session* | `—` | `—` | `—` | `—` | `—` | `—` | `—` | **Pending** |

---

## 3. Ready-to-Populate Per-Task Aggregation Table (`U1–U6`)

| Task ID | Task Name | Completed Unassisted (`n / N`) | Completed Total (`n / N`) | Mean Time (`s`) | Median Time (`s`) | Mean Errors | Mean Hints | Observed UX Friction Themes |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **U1** | Repository Upload (`mixed-polyglot-mini.zip`) | `—` | `—` | `—` | `—` | `—` | `—` | *Pending participant sessions* |
| **U2** | Architecture Map & Filters | `—` | `—` | `—` | `—` | `—` | `—` | *Pending participant sessions* |
| **U3** | Cycle Identification (`Dependency Analysis`) | `—` | `—` | `—` | `—` | `—` | `—` | *Pending participant sessions* |
| **U4** | Change-Impact Trace (`Max Hops = 2`) | `—` | `—` | `—` | `—` | `—` | `—` | *Pending participant sessions* |
| **U5** | Symbol-Level Coupling Metrics (`Edge Basis`) | `—` | `—` | `—` | `—` | `—` | `—` | *Pending participant sessions* |
| **U6** | Portable JSON & CSV Export | `—` | `—` | `—` | `—` | `—` | `—` | *Pending participant sessions* |

---

## 4. Completion Requirements to Transition from `PENDING` to `COMPLETE`

1. Recruit `3–5` volunteer software engineering peers/testers and run moderated sessions using [`docs/usability-test-protocol.md`](./usability-test-protocol.md) and [`docs/usability-facilitator-checklist.md`](./usability-facilitator-checklist.md).
2. Store one completed anonymized [`docs/usability-participant-response-template.md`](./usability-participant-response-template.md) record per participant (`P-01..P-0N`).
3. Compute actual mean/median task times, completion rates, error totals, qualitative UX findings, and SUS scores in this document without altering historical automated metrics.
