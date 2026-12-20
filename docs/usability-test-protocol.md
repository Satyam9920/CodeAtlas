# CodeAtlas — Human Usability Evaluation Protocol

> **Primary Reference:** [`docs/evaluation-plan.md`](./evaluation-plan.md) (Section 5), [`docs/user-manual.md`](./user-manual.md), and `CodeAtlas_Final_Year_Project_Guide (1).pdf` (Sections 14 & 19)  
> **Companion Templates:** [`usability-participant-response-template.md`](./usability-participant-response-template.md) · [`usability-facilitator-checklist.md`](./usability-facilitator-checklist.md) · [`usability-results.md`](./usability-results.md)

---

## 1. Purpose and Separation from Automated Tests

This protocol governs moderated, task-based human usability evaluation of CodeAtlas (`N = 3–5` peer software engineering students or developers). Its goal is to measure how effectively real users navigate architectural dependency graphs, circular dependency analysis, reverse-BFS change-impact estimation, symbol-level coupling metrics, and portable exports without developer assistance.

> **Evidence Integrity Rule:** Automated Playwright end-to-end tests verify deterministic functional behavior in Chromium, not human comprehension, discoverability, or perceived usability. Automated browser checks must never be presented as human usability evidence, and no participant data or System Usability Scale (SUS) scores may be simulated or fabricated.

---

## 2. Consent, Privacy, and Ethical Guidelines

Before beginning any session, the facilitator must brief the participant on the following points and obtain explicit verbal or written acknowledgment:

1. **Voluntary Participation:** Participation is completely voluntary. The participant may pause, skip any task, or withdraw at any time without penalty.
2. **Evaluating the Software, Not the Participant:** Difficulties encountered during tasks indicate interface or workflow gaps in CodeAtlas, not mistakes by the participant.
3. **Anonymity & Minimal Data Collection:** Participants are assigned anonymized identifiers (`P-01` through `P-05`). Real names, student IDs, email addresses, and raw voice/video recordings must not be stored in the repository. Only anonymized task outcomes, timing, assistance counts, qualitative observations, and SUS item ratings are recorded.
4. **Confidentiality of Feedback:** Feedback is used strictly for academic evaluation and UX improvement reporting.

---

## 3. Standard Test Environment & Browser Setup

All human sessions must run under consistent local conditions and be documented verbatim on the response sheet:

- **Application Stack:** Live local CodeAtlas stack started in clean state (FastAPI on `127.0.0.1:8001`, Spring Boot Gateway on `localhost:8080`, React + Vite UI on `127.0.0.1:5173` or hardened `127.0.0.1:4173` preview).
- **Initial Workspace State:** Empty workspace (no pre-uploaded residual projects unless a multi-project switch is being tested intentionally).
- **Browser:** Desktop Google Chrome or Microsoft Edge at standard `1280x800` or `1440x900` viewport.
- **Test Artifacts Provided on Desktop / Staging Folder (no developer coaching inside the app):**
  - `mixed-polyglot-mini.zip` (located in `sample-repositories/zips/`)
  - `java-sample-mini.zip` (located in `sample-repositories/zips/`)

---

## 4. Participant Instructions (Read Aloud by Facilitator)

> *"Thank you for helping evaluate CodeAtlas. CodeAtlas is a static-analysis architecture tool for Java and Python repositories. Today I will ask you to complete six short tasks (U1 to U6) using the web interface on your own. Please think aloud as you explore—tell me what you expect buttons or numbers to do, or whenever anything looks confusing.*
>
> *Remember, we are testing the tool, not you. I will stay quiet while you try each task so we can see how intuitive the interface is on its own. If you get completely stuck after trying for a while, let me know and I can offer a hint while noting that assistance was needed. When we finish the six tasks, I will ask you to fill out a 10-question usability survey (SUS)."*

---

## 5. Standardized Tasks (U1–U6)

Tasks preserve the specification defined in [`docs/evaluation-plan.md`](./evaluation-plan.md) (Section 5.1) and map directly to CodeAtlas UI routes:

| Task ID | Route(s) | Exact Participant Instruction | Objective Completion Criteria | Max Expected Time |
| :--- | :--- | :--- | :--- | :---: |
| **U1 — Repository Upload** | `/projects` | *"Upload the provided `mixed-polyglot-mini.zip` archive and open the project details."* | Upload reaches `COMPLETED` status, `Selected Project Details` displays Java (`3`) and Python (`4`) file counts, and participant locates the **Open** action. | `90 s` |
| **U2 — Architecture Map & Filters** | `/architecture` | *"Open Architecture Map, filter the graph to `Java Only` and then back to `All`, search for a component, and inspect its incoming and outgoing details."* | Filter transitions cleanly between `Java Only` and `All`, at least one searched node is selected, and `NodeInspectorPanel` reveals file path, line range, and incoming/outgoing coupling counts. | `120 s` |
| **U3 — Cycle Identification** | `/dependencies` → `/architecture` | *"Navigate to Dependency Analysis, locate an intentional circular dependency, and highlight it on the Architecture Map."* | Participant opens `/dependencies`, names both files in at least one detected Tarjan SCC cycle (e.g., `TaskRouter.java <-> MetricsHelper.java` or `notifier.py <-> task_runner.py`), and triggers **Open in Map**. | `120 s` |
| **U4 — Change-Impact Trace** | `/impact` | *"Go to Change Impact, select `BaseTask.java` (or upload/select `java-sample-mini` and choose `Identifiable.java`), set `Max Hops` to `2`, and inspect one dependency evidence path."* | Correct hop depth `2` applied, participant expands at least one **Dependency Path Evidence** chain and explicitly acknowledges the *"Potential Impact Set"* static-analysis disclaimer. | `120 s` |
| **U5 — Symbol-Level Coupling Metrics** | `/metrics` | *"Open Code Metrics and change the `Edge Basis` from `depends_on` to `calls` (or `implements`), then identify the node with the highest degree."* | Participant switches **Edge Basis** selector, notes the node granularity shift (e.g., to `Function & Method nodes` or `Class & Interface nodes`), and correctly reads the highest `total_degree` entry. | `90 s` |
| **U6 — Portable Export** | `/reports` | *"Open Reports and export both a `.json` report and a `.csv` report for the active project."* | Both `.json` and `.csv` report files download locally without developer intervention. | `60 s` |

---

## 6. Timing, Errors, and Assistance Recording Rules

For every task `U1..U6`, the facilitator records:

1. **Outcome Category:**
   - `Success (Unassisted)` — Completed within criteria without hints.
   - `Success (With Hint)` — Completed after 1+ facilitator hints (must state hint count and trigger).
   - `Failed / Abandoned` — Incorrect outcome, participant gave up, or exceeded `2x` expected time ceiling without progress.
2. **Time-on-Task (`seconds`):** Start timing when the facilitator finishes reading the task prompt and says *"You may begin"*; stop when all completion criteria are met or the participant stops.
3. **Errors / Self-Corrections:** Count UI misclicks, wrong-page navigation detours, misinterpreted labels, or invalid form submissions (separate non-blocking self-corrections from fatal blockers).
4. **Assistance Count (`0, 1, 2...`):** Only intervene after `>= 30 s` of clear deadlock or direct request; always record exact hint given.
5. **Verbatim Observations:** Note cognitive friction, terminology confusion (e.g., `depends_on` vs. `imports`, *Potential Impact Set*, SCC cycle badges), visual clutter, or positive discoverability moments.

---

## 7. System Usability Scale (SUS) Administration & Analysis Methodology

Immediately after Task `U6` (before any detailed architectural debrief that might bias perception), the participant completes the standard 10-item Brooke System Usability Scale (1 = *Strongly Disagree*, 5 = *Strongly Agree*) on the participant response sheet.

### Scoring Formula

For each respondent:
- **Odd items (`Q1, Q3, Q5, Q7, Q9`):** contribution = $\text{score}_i - 1$
- **Even items (`Q2, Q4, Q6, Q8, Q10`):** contribution = $5 - \text{score}_i$
- **Respondent SUS (`0..100`):**

$$\text{SUS} = 2.5 \times \sum_{i=1}^{10} \text{contribution}_i$$

### Aggregate Reporting Metrics (`N >= 3` Sessions)
- Task completion rate (`unassisted %` and `overall %`) per task `U1..U6`
- Median and mean time-on-task (`s`) per task
- Mean errors and mean facilitator assists per task
- Mean, median, and range (`min–max`) SUS score across real participants (interpreted alongside qualitative issue themes—never summarized from fewer than the actual recorded respondents)
