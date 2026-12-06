# NexusFlow Documentation Index

Welcome to the documentation directory for **NexusFlow** (Visual IoT Telemetry & Rule Engine). All technical references, operational guides, quality audits, and weekly milestone reports are indexed below.

---

## Core Architecture & Engineering Guides

| Document | Description |
| :--- | :--- |
| [PROJECT_EXPLAINED.md](PROJECT_EXPLAINED.md) | Comprehensive engineering manual explaining system architecture, data flows, RxJS streaming, and defense Q&As. |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Developer onboarding guide, local test matrix, coding conventions, and step-by-step extension instructions for new nodes/actions. |
| [ENVIRONMENT.md](ENVIRONMENT.md) | Complete reference for every backend, frontend, and Docker environment variable and startup security check. |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Step-by-step free-tier cloud deployment guide covering MongoDB Atlas M0, Render Web Service, Render Static Site, and SPA/WebSocket configuration. |
| [GITHUB_SETUP.md](GITHUB_SETUP.md) | Suggested GitHub repository description, discoverability topics, branch protection checks, and license setup notes. |
| [backlog.md](backlog.md) | Prioritized post-MVP backlog matrix, dependency upgrade deferrals, test coverage gaps, and open `LICENSE` confirmation item. |

---

## Release, Quality & Operations Audits

| Document | Description |
| :--- | :--- |
| [RELEASE_NOTES_v1.0.0.md](RELEASE_NOTES_v1.0.0.md) | Feature overview, security hardening summary, quickstart, and known limitations for the `v1.0.0` production release. |
| [quality-report.md](quality-report.md) | Verification report for `v1.0.0` covering Playwright E2E journeys, `@axe-core/playwright` WCAG 2.1 AA audits, `c8`/Vitest coverage metrics, and Vite bundle splitting. |
| [THREAT_MODEL.md](THREAT_MODEL.md) | Asset inventory, trust boundaries, code-backed mitigations, and residual security gaps across REST, WebSockets, and webhook egress. |
| [SECURITY.md](../SECURITY.md) | Root security policy detailing supported release (`v1.0.0`), disclosure process, verified controls, and open security backlog items. |
| [RETROSPECTIVE.md](RETROSPECTIVE.md) | Engineering retrospective detailing weekly timeline, technical trade-offs, bug resolutions, measured results, and practiced skills. |
| [INTERNSHIP_REPORT_NOTES.md](INTERNSHIP_REPORT_NOTES.md) | Structured outline and file/evidence cross-references for writing the final Infotact Solutions internship report. |
| [ingestion-audit.md](ingestion-audit.md) | Ingestion velocity load tests (`loadTest.js`) and MongoDB Time-Series compression inspection (`storageStats.js`). |
| [graph-serialization-proof.md](graph-serialization-proof.md) | Proof of DAG topological validation, coordinate preservation, and Draft-07 schema compliance across complex graphs. |
| [graph.schema.json](graph.schema.json) | Canonical Draft-07 JSON Schema defining valid NexusFlow RuleGraph payloads, node configs, and edge links. |

---

## Weekly Milestone & Review Archive

| Document | Description |
| :--- | :--- |
| [FINAL_REPORT.md](FINAL_REPORT.md) | Final project evaluation report consolidating Weeks 1–4 deliverables, architecture, and empirical benchmarks. |
| [SUBMISSION_WEEK1-2.md](SUBMISSION_WEEK1-2.md) | Official Weeks 1 & 2 milestone submission package covering ingestion, UI canvas, and logic compilation. |
| [PR_DESCRIPTION.md](PR_DESCRIPTION.md) | Pull request summary template and walkthrough notes prepared for the Weeks 1–2 codebase review. |
| [mid-project-review-checklist.md](mid-project-review-checklist.md) | Ten-point deliverables checklist and live demonstration defense guide for mid-project evaluation. |
| [mid-review-feedback.md](mid-review-feedback.md) | Review feedback log tracking review notes and post-review action items. |
| [screenshots-checklist.md](screenshots-checklist.md) | Step-by-step capture checklist mapping 15 UI and benchmark terminal screenshots for presentation decks. |
| [week1-summary.md](week1-summary.md) | Week 1 engineering summary and handoff notes into rule engine compilation. |
| [week1-ingestion-report.md](week1-ingestion-report.md) | Week 1 benchmark analysis for batched REST ingestion and MongoDB Time-Series storage efficiency. |
| [week3-plan.md](week3-plan.md) | Architectural plan and design specification for Week 3 WebSocket streaming and live canvas execution. |
| [week3-live-execution.md](week3-live-execution.md) | Week 3 implementation report documenting live RxJS execution and WebSocket load/latency verification. |
| [week4-alerting.md](week4-alerting.md) | Week 4 report detailing SSRF-protected outbound webhook retries, mock SMS alerting, delivery logs, and UI wire glow. |
