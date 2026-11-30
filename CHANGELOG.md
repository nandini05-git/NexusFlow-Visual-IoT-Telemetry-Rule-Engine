# NexusFlow: Changelog & Release History

All notable changes to the **NexusFlow** Visual IoT Telemetry & Rule Engine are documented in this file.

---

## [Post-Review Hardening] - 2026-11-30

### Added
- **Automated Continuous Integration (CI)**:
  - Added `.github/workflows/ci.yml` running on all pushes and pull requests.
  - Backend job: Node.js 20 LTS, npm caching, MongoDB 7.0 container with health checks, ESLint verification, pure unit tests, route integration tests, and E2E smoke tests.
  - Frontend job: Node.js 20 LTS, npm caching, ESLint verification, Vitest suite, and production Vite compilation.
  - Added CI build status badge to `README.md`.
- **Docker Containerization & One-Command Startup**:
  - `backend/Dockerfile`: Multi-stage Alpine container running as unprivileged non-root user (`nexususer`), production dependency isolation, and native HTTP health checks.
  - `frontend/Dockerfile`: Multi-stage build compiling Vite static assets and serving via Nginx (`nginx:alpine`) as non-root user on port 8080.
  - `frontend/nginx.conf`: Nginx configuration providing SPA fallback routing, gzip compression, and reverse proxying `/api` REST requests and `/ws` WebSocket streaming to the backend container.
  - `docker-compose.yml`: Multi-service orchestration configuring `mongo:7.0` (with persistent volume `mongo-data`), `backend` (waiting on MongoDB healthcheck), and `frontend` (waiting on backend healthcheck).
  - `.env.docker.example`: Safe environment configuration template for containerized deployments.
  - Root `package.json` with convenience scripts (`docker:up`, `docker:down`, `docker:seed`, `docker:smoke`, `docker:mock`).
- **Developer & Extension Documentation**:
  - Created `docs/DEVELOPMENT.md`: Repository layout, test execution matrix, step-by-step extension guides for adding new canvas nodes and action trigger dispatchers, and coding standards.
- **Backlog & Review Triage**:
  - Updated `docs/backlog.md` reflecting completed items and documenting explicit triage decisions (size S/M/L) for post-MVP items.

### Fixed & Hardened
- Fixed ESLint configuration in `backend/eslint.config.js` adding missing Node 20 globals (`URL`, `AbortController`).
- Fixed ESLint configuration in `frontend/eslint.config.js` adding missing browser global (`WebSocket`).
- Cleaned up unused imports across React components (`App.jsx`, `DeliveriesPanel.jsx`, `ErrorBoundary.jsx`, `GlowEdge.jsx`, `DataSourceNode.jsx`, `useGraphActivity.js`, `Canvas.jsx`).
- Achieved **0 ESLint errors and 0 warnings** across both backend and frontend repositories.
- Updated frontend Axios client and WebSocket hook to dynamically adapt to Nginx reverse proxy routing when `VITE_API_URL` is empty.

---

## [Week 4 Final] - 2026-11-27
*Tag: `week4-final`*

### Added
- **Outbound Action Dispatcher**:
  - Production-grade dispatcher supporting `WEBHOOK` and `SMS_ALERT` actions.
  - SSRF firewall (`isSafeUrl`) blocking local loopback (`127.0.0.1`), private RFC 1918 subnets, and cloud metadata services (`169.254.169.254`).
  - Exponential backoff retry loop (up to 3 attempts with 5s timeout) for outbound webhooks.
  - Immutable audit logging in MongoDB via `DeliveryLog` schema.
- **Visual Feedback & Live Wire Glow**:
  - Implemented `GlowEdge.jsx` custom React Flow edge component rendering drop-shadow glow and animated moving dashed flows when telemetry passes through nodes.
  - Decoupled `graphActivityStore.js` managing per-node listener subscriptions without whole-canvas React re-renders.
  - Full support for `prefers-reduced-motion` media queries disabling animations for users with vestibular sensitivities.
  - Built-in `DeliveriesPanel` drawer allowing operators to inspect outbound request/response logs and trigger diagnostic test dispatches.
- **Backend Throttled Activity Tracking**:
  - Implemented `activityTracker.js` buffering node execution events and flushing at 5 Hz (200 ms) over WebSocket.
  - Zero-overhead short-circuit when no client is watching a graph.

---

## [Week 3 Final] - 2026-11-26

### Added
- **Real-Time Telemetry Streaming**:
  - Bi-directional WebSocket server mounted on port 5000 with JWT authentication.
  - Client subscription protocol (`subscribeGraph`) streaming telemetry directly to the active canvas.
- **In-Memory Live Stream Execution**:
  - Integrated `telemetryBus` with active RxJS compiled pipelines in memory, eliminating database polling for rule evaluation.
- **Live Canvas Status Strip & Badges**:
  - Added live events-per-second metric counter, last alert timestamp, and pulsing status badges on nodes.

---

## [Week 2 Final] - 2026-11-22
*Tag: `week1-2-final`, `week2-mid-review`*

### Added
- **Logic Compiler**:
  - Declarative React Flow JSON DAG compiler (`compileGraph.js`) compiling visual nodes into RxJS Observable streams.
  - Cycle detection and topological validation using Kahn's algorithm (`graphParser.js`).
  - Hot multicasting via `.pipe(share())` for multi-branch DAGs.
  - Moving average operator (`moving_average`) with sliding window state accumulation.
- **Rule Runner & In-Memory Execution**:
  - Dynamic rule activation and deactivation without server restarts (`ruleRunner.js`).
  - Alert event recording in MongoDB with configurable cooldown suppression to prevent alert storms.
- **Interactive Node Palette & Usability Tools**:
  - Custom UI nodes for Data Sources, Math Operations (Threshold & Moving Average), and Action Triggers.
  - Undo/Redo history stack (25 snapshots), Auto-Layout via topological layering, and live Problems Panel drawer.
- **Formal Verification & Benchmarks**:
  - Draft-07 JSON Schema validation proving lossless graph serialization (`serializeGraph.test.js`).
  - High-throughput load test achieving sustained **7,605 writes/sec over WAN** (bursts up to **22,570 writes/sec**).
  - Time-series storage audit proving **6.89 bytes/doc on disk** (**94.3% storage reduction**).

---

## [Week 1 Final] - 2026-11-15

### Added
- **Time-Series Ingestion Engine**:
  - High-speed Express ingestion endpoints (`POST /api/ingest`, `POST /api/ingest/batch`).
  - MongoDB native Time-Series collection (`telemetry`) with `seconds` granularity.
  - Batch ingestion with un-ordered bulk inserts (`insertMany({ ordered: false })`).
- **Visual Canvas & Authentication**:
  - React Flow drag-and-drop flowchart canvas with custom node components.
  - JWT authentication flow: Landing, Registration, and Login with protected routes.
  - Automated database seeder (`seedDemo.js`) and load testing harness (`loadTest.js`).
