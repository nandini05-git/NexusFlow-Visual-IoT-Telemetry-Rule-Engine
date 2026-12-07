# NexusFlow: Internship Report Outline & Reference Notes

> Use these structured notes to draft your internship project report in your own words. Every bullet points directly to verified source files and evidence documents inside the repository.

---

## 1. Introduction
- **Project Title & Sponsor**: *NexusFlow — Visual IoT Telemetry & Rule Engine* (built for **Infotact Solutions** over Weeks 1–4 plus hardening/release `v1.0.1`).
- **Problem Statement**:
  - High-frequency IoT telemetry stresses conventional row/document databases (storage bloat and slow ingestion round-trips).
  - Hardcoding alerting rules in backend code forces developer involvement and server redeploys whenever operational thresholds change.
- **Project Objectives (from project brief)**:
  - **Backend**: High-velocity telemetry ingestion + dynamic rule engine executing user-defined DAG logic in memory against live streams ([docs/FINAL_REPORT.md](FINAL_REPORT.md)).
  - **Frontend**: No-code visual flowchart programming interface built entirely in the browser with real-time execution feedback ([README.md](../README.md)).
- **Executive Summary References**: [README.md](../README.md), [docs/PROJECT_EXPLAINED.md](PROJECT_EXPLAINED.md), [docs/RELEASE_NOTES_v1.0.0.md](RELEASE_NOTES_v1.0.0.md).

---

## 2. Technologies Used
- **Backend Runtime & Framework**: Node.js (ES Modules), Express `4.22.3` ([backend/package.json](../backend/package.json)).
- **Database & Time-Series Storage**: MongoDB 7.0 / Atlas 8.0 native Time-Series collections + Mongoose `8.24.12` (`backend/src/models/Telemetry.js`, `RuleGraph.js`, `AlertEvent.js`, `DeliveryLog.js`, `User.js`).
- **Reactive Stream Engine**: RxJS `7.8.2` (`compileGraph.js`, `nodeFactories.js`, `telemetryBus.js`, `ruleRunner.js`).
- **Real-Time Transport**: WebSockets via `ws` `8.23.1` ([backend/server.js](../backend/server.js)).
- **Frontend UI & Graph Canvas**: React `18.3.1`, Vite `6.4.6`, React Router `7.18.7`, `@xyflow/react` `12.12.1`, Axios `1.22.0`, Lucide React ([frontend/package.json](../frontend/package.json)).
- **Security Middleware**: `helmet`, `express-rate-limit`, `express-validator`, `jsonwebtoken`, `bcryptjs` ([backend/src/middleware/](../backend/src/middleware/)).
- **Testing, DevOps & Quality**: Node native test runner + `c8`, Vitest + V8 coverage, Playwright + `@axe-core/playwright`, ESLint, Prettier, Docker + Nginx, GitHub Actions ([.github/workflows/ci.yml](../.github/workflows/ci.yml), [docker-compose.yml](../docker-compose.yml)).

---

## 3. System Modules
- **Module 1 — Telemetry Ingestion & Time-Series Storage**:
  - Schema & collection verification: `backend/src/models/Telemetry.js`, `backend/src/config/db.js`.
  - Ingestion REST handlers & `/api/health`: `backend/src/controllers/ingest.controller.js`, `backend/src/routes/ingest.routes.js`.
  - Optional sensor API key guard: `backend/src/middleware/apiKeyAuth.js`.
- **Module 2 — Authentication, Authorization & Demo Sandbox**:
  - Password hashing & JWT auth: `backend/src/models/User.js`, `auth.controller.js`, `middleware/auth.js`, `middleware/rateLimiters.js`.
  - Startup env guard, demo auto-seeding, and built-in simulator: `backend/src/config/env.js`, `services/demoSeeder.js`, `services/sensorSimulator.js`, `controllers/simulate.controller.js`.
- **Module 3 — RxJS Logic Compiler & Rule Runner**:
  - DAG parser & Kahn's topological sort: `backend/src/compiler/graphParser.js`.
  - Reactive operators & pipeline compiler: `backend/src/compiler/nodeFactories.js`, `compileGraph.js`, `telemetryBus.js`.
  - Active rule registry & cooldown suppression: `backend/src/compiler/ruleRunner.js`, `controllers/graph.controller.js`, `controllers/alert.controller.js`.
- **Module 4 — Real-Time WebSocket & Outbound Action Dispatcher**:
  - 5 Hz throttled WS broadcaster & origin/heartbeat checks: `backend/src/services/activityTracker.js`, `backend/server.js`.
  - SSRF firewall, exponential retries, mock SMS & delivery logs: `backend/src/services/actionDispatcher.js`, `models/DeliveryLog.js`, `controllers/delivery.controller.js`.
- **Module 5 — Visual React Flow Canvas & Client Dashboard**:
  - Public/protected routing with lazy loading: `frontend/src/App.jsx`, `context/AuthContext.jsx`, `components/ProtectedRoute.jsx`.
  - Canvas workspace, palette, custom nodes, templates & serializer: `frontend/src/components/Canvas.jsx`, `Sidebar.jsx`, `nodes/*.jsx`, `utils/serializeGraph.js`, `utils/graphTemplates.js`.
  - Live glow UI, WS hook & drawers: `frontend/src/components/edges/GlowEdge.jsx`, `hooks/useGraphActivity.js`, `utils/graphActivityStore.js`, `components/DeliveriesPanel.jsx`, `pages/Dashboard.jsx`.

---

## 4. Implementation Highlights (Architecture & Flows)
- **Architecture Diagrams**: Reuse/adapt Mermaid flows in [README.md](../README.md) and [docs/FINAL_REPORT.md](FINAL_REPORT.md).
- **Pipeline Lifecycle (5 Steps)**:
  1. Sensor payload normalized & batch-written via `Telemetry.insertMany(..., { ordered: false, lean: true })`, then pushed asynchronously to `telemetryBus`.
  2. Visual graph serialized against Draft-07 JSON Schema ([docs/graph.schema.json](graph.schema.json), [docs/graph-serialization-proof.md](graph-serialization-proof.md)) and checked for client SSRF/orphan errors.
  3. Server parses DAG via Kahn's algorithm, wires shared RxJS pipelines (`.pipe(share())`), and activates subscriptions without restarting Express.
  4. Active rule taps feed `activityTracker` (only when owner sockets watch) -> `5 Hz` WS updates -> fine-grained `graphActivityStore` -> animated `.glow-edge-hot` wires.
  5. Breaches respecting cooldown windows save `AlertEvent` and invoke SSRF-validated webhook/SMS dispatchers logging attempts to `DeliveryLog`.
- **Containerization & Deployment Blueprint**: Non-root Alpine Dockerfiles (`backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`), plus Render + Atlas M0 setup ([docs/DEPLOYMENT.md](DEPLOYMENT.md), [docs/ENVIRONMENT.md](ENVIRONMENT.md), [render.yaml](../render.yaml)).

---

## 5. Testing & Verification Strategy
- **Unit & Coverage Suites**:
  - Backend (`backend/npm run test:coverage` via `c8`): `59` tests (`72.63%` lines) across `compiler.test.js`, `ruleRunner.test.js`, `hardening.test.js`, `actionDispatcher.test.js`, `activityTracker.test.js`, `production.test.js`, `coverageAdditions.test.js`, `wsIsolation.test.js`, and `securityV101.test.js`.
  - Frontend (`frontend/npm run test:coverage` via Vitest): `20` tests (`87.02%` lines) across `serializeGraph.test.js` (`8` tests), `graphActivityStore.test.js` (`8` tests), and `telemetryWindow.test.js` (`4` tests).
- **HTTP Integration & Smoke Suites**:
  - `testAuth.js` (`9/9`), `testIngest.js` (`11/11`), `testWeek2Compiler.js` (`14/14`), and `e2eSmoke.js` (`11/11`).
- **Load, Storage & WebSocket Benchmarks**:
  - `backend/scripts/loadTest.js`, `auditIngestionWithRule.js`, `storageStats.js`, `wsLoadTest.js`.
- **Browser E2E & Accessibility (`e2e/`)**:
  - Playwright (`e2e/tests/user-journeys.spec.js`: `9` journeys) + `@axe-core/playwright` (`e2e/tests/accessibility.spec.js`: `4` pages WCAG 2.1 AA), automated in `.github/workflows/ci.yml`.
- **Detailed Quality Metrics Reference**: [docs/quality-report.md](quality-report.md).

---

## 6. Results
- **Ingestion Performance**: Sustained **8,551 writes/sec** (`v1.0.1`, `91,000` docs, `p50=305 ms`, `p95=4,169 ms`; Week 4 freeze `7,605 writes/sec`, peak `22,570 writes/sec`) over live MongoDB Atlas WAN with `0` failures, beating the `5,000 writes/sec` target ([docs/ingestion-audit.md](ingestion-audit.md)).
- **Storage Compression**: **5.87 bytes/doc on disk** across **1,281,539** mock telemetry documents (**~95.1% storage reduction** vs ~120 BSON bytes/doc; see repetitive mock caveat in [docs/ingestion-audit.md](ingestion-audit.md)).
- **WebSocket Throttling**: `5` concurrent sockets, **8.2 ms** handshake latency, **100%** delivery across `385` messages, `105.9 ms` avg interval confirming 5 Hz rate cap ([docs/week3-live-execution.md](week3-live-execution.md)).
- **Quality & Bundle Metrics**: Backend `72.63%` line coverage (`59/59` unit + integration/smoke); Frontend utils `87.02%` line coverage (`20/20`); Vite entry bundle `79.45 kB` (`28.77 kB` gzip) with lazy-loaded `LiveLineChart` chunk (`397.93 kB`); `13/13` Playwright/Axe tests passing cleanly across 2 consecutive runs ([docs/quality-report.md](quality-report.md), [docs/backlog.md](backlog.md)).

---

## 7. Conclusion & Future Scope
- **Summary**: NexusFlow demonstrates end-to-end no-code reactive rule authoring backed by compressed MongoDB Time-Series storage, sub-millisecond RxJS stream execution, real-time WebSocket visual telemetry, and production security/CI/Docker hardening.
- **Limitations to Acknowledge Honestly**:
  - Active RxJS subscriptions run in single-process memory (`B-11` Redis cluster sync needed for multi-worker scaling).
  - SMS alerts execute via mock transport rather than paid carrier APIs.
  - Docker Compose runtime and Lighthouse CLI were not executed on the Windows verification host (verified configs/CI instead).
- **Future Work (Next 5 Items)**: Summarize from [docs/backlog.md](backlog.md#7-next-steps-if-the-project-continues) (Redis pub/sub cluster sync, HttpOnly refresh token rotation, historical Recharts dashboards, live telecom/MQTT actuators, multi-tenant RBAC & major framework upgrades).
- **Personal Takeaways**: `[fill in]` — Add your own closing reflection on working on NexusFlow at Infotact Solutions.
