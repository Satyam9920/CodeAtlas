# CodeAtlas — Usability Session Facilitator Checklist

> **Protocol Reference:** [`docs/usability-test-protocol.md`](./usability-test-protocol.md)  
> **Response Sheet:** [`docs/usability-participant-response-template.md`](./usability-participant-response-template.md)

Use this checklist before, during, and after each live moderated usability session (`N = 3–5`).

---

## 1. Pre-Session Environment Setup (10 Minutes Before Arrival)

- [ ] Confirm Python analysis service (`http://127.0.0.1:8001/health`) returns `status: "UP"`.
- [ ] Confirm Spring Boot gateway (`http://localhost:8080/health`) returns `UP` for `database` and `python_service`.
- [ ] Open CodeAtlas in Chrome/Edge (`http://127.0.0.1:5173` or `127.0.0.1:4173`) and confirm `/settings` shows green service readiness.
- [ ] Clear leftover test projects from prior participant runs via `/projects` delete actions so the new participant begins with a clean directory.
- [ ] Clear browser `Downloads` folder of prior `*-report.json` / `*-report.csv` files so Task `U6` downloads can be verified unambiguously.
- [ ] Place sample archives in an easily accessible desktop or staging folder:
  - [`sample-repositories/zips/mixed-polyglot-mini.zip`](../sample-repositories/zips/mixed-polyglot-mini.zip)
  - [`sample-repositories/zips/java-sample-mini.zip`](../sample-repositories/zips/java-sample-mini.zip)
- [ ] Prepare stopwatch/timer and a fresh copy of [`docs/usability-participant-response-template.md`](./usability-participant-response-template.md) labeled only with `P-01..P-05`.
- [ ] Close IDE/source-code tabs so the UI is not obscured and developer answers are not visible on screen.

---

## 2. Consent & Think-Aloud Briefing (2–3 Minutes)

- [ ] Read Section 2 (Consent & Privacy) and Section 4 (Instructions) of [`docs/usability-test-protocol.md`](./usability-test-protocol.md).
- [ ] Confirm the participant consents voluntarily before starting any timer.
- [ ] Remind the participant to think aloud and reiterate that software issues—not user performance—are under test.

---

## 3. Moderation Rules During Tasks `U1–U6`

- [ ] Read each task prompt verbatim without pointing with the mouse or naming sidebar routes unless reading a task that names the page (e.g., *"Open Code Metrics"*).
- [ ] Start timer immediately when the participant begins interacting; stop when completion criteria are satisfied.
- [ ] Do **not** interrupt self-corrections; count recoverable navigation detours as self-corrections/errors while allowing the participant to recover independently.
- [ ] Offer a scripted hint **only** if the participant requests help or remains deadlocked for `>= 30 s` without forward exploration, and log both `Facilitator Hints` count and exact hint text.
- [ ] During **U4 (Change Impact)**, specifically observe whether the participant notices and understands the *"Potential Impact Set"* warning without prompting.

---

## 4. Post-Task SUS & Debrief (5 Minutes)

- [ ] Administer the 10-item SUS questionnaire immediately after **U6** while impressions are fresh, before discussing system internals.
- [ ] Ask the 4 qualitative debrief questions without leading the participant toward positive answers.
- [ ] Thank the participant and verify no personal identifying information was written into the response sheet.

---

## 5. Post-Session Cleanup & Aggregation

- [ ] Delete the uploaded session projects cleanly (or reset isolated evaluation SQLite DB) before the next session.
- [ ] Compute SUS score using $2.5 \times \sum (\text{odd} - 1,\; 5 - \text{even})$ and verify arithmetic twice.
- [ ] Transcribe verified anonymized records into [`docs/usability-results.md`](./usability-results.md) only after real sessions have occurred.
