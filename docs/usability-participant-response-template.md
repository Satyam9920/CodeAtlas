# CodeAtlas — Participant Usability Response Template

> **Protocol Reference:** [`docs/usability-test-protocol.md`](./usability-test-protocol.md)  
> **Usage:** Duplicate this sheet once per anonymized live participant (`P-01`, `P-02`, ...). Do **not** store real participant names or personal identifiers inside committed files.

---

## 1. Session & Consent Record

| Field | Entry |
| :--- | :--- |
| **Anonymized Participant ID** | `P-__` |
| **Session Date (UTC / Local)** | `YYYY-MM-DD HH:MM` |
| **Participant Role / Experience Level** | *(e.g., Final-year CS student / Java & Python developer / QA engineer)* |
| **Browser & Viewport Used** | *(e.g., Google Chrome 13x / Microsoft Edge, `1440x900`)* |
| **Voluntary Consent Acknowledged** | `[ ] Yes` / `[ ] Declined (do not proceed)` |
| **CodeAtlas Stack Commit / Version** | *(Record `harness_version` / build tag or `"local dev"`)* |

---

## 2. Task Execution Record (`U1–U6`)

Record **Outcome** as one of: `Success (Unassisted)`, `Success (With Hint)`, or `Failed / Abandoned`.

| Task ID | Task Summary | Outcome | Time-on-Task (`s`) | Self-Corrections / Errors | Facilitator Hints (`count`) | Exact Hint Given & Verbatim Participant Comments |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **U1** | Upload `mixed-polyglot-mini.zip` & view project details | | | | | |
| **U2** | Architecture Map `Java Only` / `All` filters, search & inspector | | | | | |
| **U3** | Dependency Analysis cycle identification & **Open in Map** | | | | | |
| **U4** | Change Impact trace (`Max Hops = 2`), evidence & disclaimer | | | | | |
| **U5** | Code Metrics `Edge Basis` switch (`calls`/`implements`) & top degree | | | | | |
| **U6** | Reports preview & `.json` / `.csv` local download | | | | | |

---

## 3. System Usability Scale (SUS) Questionnaire

Please rate each statement from **1 (Strongly Disagree)** to **5 (Strongly Agree)** based on your experience today.

| Item | Statement | Rating (`1..5`) | Facilitator Scoring Note |
| :--- | :--- | :---: | :--- |
| **Q1** | I think that I would like to use CodeAtlas frequently when inspecting unfamiliar repositories. | `___` | `score - 1` = `___` |
| **Q2** | I found CodeAtlas unnecessarily complex. | `___` | `5 - score` = `___` |
| **Q3** | I thought CodeAtlas was easy to use. | `___` | `score - 1` = `___` |
| **Q4** | I think that I would need the support of a technical person to be able to use CodeAtlas effectively. | `___` | `5 - score` = `___` |
| **Q5** | I found the various functions in CodeAtlas were well integrated. | `___` | `score - 1` = `___` |
| **Q6** | I thought there was too much inconsistency in CodeAtlas. | `___` | `5 - score` = `___` |
| **Q7** | I would imagine that most software engineers would learn to use CodeAtlas very quickly. | `___` | `score - 1` = `___` |
| **Q8** | I found CodeAtlas very awkward to use. | `___` | `5 - score` = `___` |
| **Q9** | I felt very confident using CodeAtlas during the dependency & impact tasks. | `___` | `score - 1` = `___` |
| **Q10** | I needed to learn a lot of things before I could get going with CodeAtlas. | `___` | `5 - score` = `___` |
| **Total** | **Sum of item contributions (`0..40`) $\times 2.5$ = SUS Score (`0..100`)** | **—** | **`___ * 2.5 = ___`** |

---

## 4. Post-Session Qualitative Debrief

1. **What worked best or felt clearest during the session?**  
   *(Record verbatim notes)*

2. **Which screen, label, or workflow felt confusing, slow, or surprising?**  
   *(Record verbatim notes)*

3. **Did the "Potential Impact Set" warning and dependency evidence paths make sense?**  
   *(Record verbatim notes)*

4. **Top 1–2 concrete improvements the participant would want next:**  
   *(Record verbatim notes)*
