# NexusFlow: Changelog & Release History

All notable changes to the **NexusFlow** Visual IoT Telemetry & Rule Engine are documented in this file.

---

## [1.0.1] - 2026-12-07

### Added
- **Live Recharts Telemetry Dashboard (`B-15`)**:
  - Added lazy-loaded `LiveLineChart.jsx` (`recharts`, 100-point rolling window, device/sensor selectors, pause/resume toggle, alert threshold reference markers, WS status indicator, and empty/error states) and `LiveStatCards.jsx` (latest/min/max/avg + trend) backed by `frontend/src/utils/telemetryWindow.js` and offline polling fallback.
- **WebSocket Per-User Isolation (`SEC-01`)**:
  - Enforced JWT authentication (`ws.ownerId`) and ownership checks across `TELEMETRY_INGEST`, `nodeActivity`, `ruleFired`, `alertTriggered`, and `deliveryLogged` streams (`backend/tests/wsIsolation.test.js`).
- **DNS-Level SSRF & Redirect Re-Validation (`SEC-02`)**:
  - Added `isSafeIpAddress()` and `resolveAndValidateUrl()` (`dns.promises.lookup({ all: true })`) in `backend/src/services/actionDispatcher.js`, blocking resolved IPv4 and IPv6 loopback, RFC 1918, link-local, metadata, and IPv4-mapped IPv6 targets, plus manual `3xx` redirect hop re-validation (`backend/tests/securityV101.test.js`).
- **Webhook Credential Masking & Delivery Isolation Tests (`SEC-03`, `SEC-04`)**:
  - Added `backend/src/utils/maskSecrets.js` (`maskWebhookUrl`, `maskGraphWebhookTargets`, `mergePreservedWebhookTargets`) to mask query-string tokens and `user:pass@` credentials across console logs, `DeliveryLog`, `AlertEvent`, and REST API responses.
  - Added cross-user `GET /api/deliveries` isolation tests in `backend/tests/securityV101.test.js` and Playwright Journey 9 (`e2e/tests/user-journeys.spec.js`).

### Changed
- Bumped workspace, backend, frontend, and e2e versions to `1.0.1` and updated `docs/ingestion-audit.md` (including repetitive mock data compression caveat), `SECURITY.md`, `docs/THREAT_MODEL.md`, `docs/backlog.md`, `docs/quality-report.md`, `docs/FINAL_REPORT.md`, `docs/INTERNSHIP_REPORT_NOTES.md`, and `README.md`.

---

## [1.0.0] - 2026-12-02

### Added
- **End-to-End Browser & Accessibility Suite (`e2e/`)**:
  - Added standalone Playwright E2E package (`e2e/`) verifying 9 complete user journeys (landing navigation, registration validation, auth login/logout/redirect, turbine template compilation & cycle detection, graph save/reload persistence, live Simulate Sensor alerts, live wire glow activation/deactivation, SSRF webhook URL validation error, and multi-user graph/alert isolation).
  - Added `@axe-core/playwright` WCAG 2.1 Level AA automated accessibility checks covering `/`, `/login`, `/register`, and `/dashboard`.
  - Added `e2e` job in `.github/workflows/ci.yml` running headless Chromium with HTML report/trace artifact upload on failure.
- **Code Coverage & Threshold Enforcement**:
  - Added `c8` coverage reporting and threshold enforcement (`npm run test:coverage`) to `backend/`.
  - Added `@vitest/coverage-v8` coverage reporting and threshold enforcement (`npm run test:coverage`) to `frontend/`.
  - Added `backend/tests/coverageAdditions.test.js` covering `requireAuth` edge cases, `apiKeyAuth`, RxJS rolling `sum`/`min`/`max`/`<=`/`>=` operators, webhook 5xx retries vs 4xx non-retries, and WebSocket `ping`/`pong` + JWT subscription validation.
- **Performance & Accessibility Polish**:
  - Added route-level code splitting with `React.lazy` and `Suspense` in `frontend/src/App.jsx`, cutting the main entry JS bundle size by 54% (`172.08 kB` -> `78.50 kB`).
  - Added client-side webhook SSRF validation to `serializeGraph.js` and fixed missing `nodeIssues` propagation so blocked URLs (`169.254.169.254`, `localhost`, RFC 1918) immediately surface node and Problems-panel errors.
  - Added accessible `aria-label`, `aria-expanded`, and explicit label associations across custom node inputs, toolbar controls, and drawers.
  - Added `.glow-edge-hot` / `.glow-edge-idle` classes on `GlowEdge.jsx` and immediate `clearActivity()` cleanup when rules are deactivated.
- **Release Documentation**:
  - Created `docs/quality-report.md` and `docs/RELEASE_NOTES_v1.0.0.md`.

---

## [Deployment Readiness] - 2026-12-01

### Added
- **Production Configuration & Startup Validation (`backend/src/config/env.js`)**:
  - Added fail-fast `validateEnv()` check verifying `JWT_SECRET` (minimum 32 chars, no placeholders), `MONGO_URI`, and `CLIENT_ORIGIN` (no wildcard `*`) when `NODE_ENV=production`.
  - Added `trust proxy` (`app.set('trust proxy', 1)`) for hosted reverse-proxy environments.
  - Enhanced `GET /api/health` with `version`, `uptime`, `database`, `demoMode`, and `registrationEnabled` (no secrets exposed).
- **WebSocket Proxy & Origin Hardening (`backend/server.js`)**:
  - Enforced strict origin checking on WebSocket upgrades using `CLIENT_ORIGIN`.
  - Added bidirectional ping/pong heartbeat (`WS_HEARTBEAT_MS`, default 30s) to keep idle `wss://` proxy connections alive.
  - Added graceful handling and actionable diagnostic logs in `db.js` when managed MongoDB users lack `createCollection` privileges.
- **Public Demo Mode & Built-in Sensor Simulator**:
  - Added `DEMO_MODE=true` support: auto-seeds `demo@nexusflow.io` + 3 templates on startup (`demoSeeder.js`), enforces `REGISTRATION_ENABLED`, caps rule graphs per user (`DEMO_MAX_GRAPHS_PER_USER=5`), caps webhook nodes per graph (`DEMO_MAX_WEBHOOK_TARGETS=2`), restricts outbound webhooks to `WEBHOOK_ALLOWED_HOSTS` while preserving SSRF protection (`ALLOW_PRIVATE_WEBHOOKS=false`), and displays a public sandbox banner on `/dashboard` and `/login`.
  - Added bounded server-side simulator (`sensorSimulator.js` + `/api/simulate/start`, `/stop`, `/status`) triggered via the **Simulate Sensor** button in the Dashboard header (1 simulation per user, ~60s bounded duration, cleaned up on shutdown).
  - Added nightly demo cleanup utility (`backend/scripts/resetDemo.js`).
- **Deployment Guide, Blueprints & Tests**:
  - Added `docs/DEPLOYMENT.md` (Atlas M0 Free Tier + Render Web Service + Static Site + troubleshooting).
  - Added `docs/ENVIRONMENT.md` detailing every backend, frontend, and Docker variable.
  - Added `render.yaml` and `frontend/public/_redirects` for zero-secret blueprint deployments and SPA fallback routing.
  - Added `backend/tests/production.test.js` covering startup env validation, production error masking, CORS rejection, WS origin rejection, simulator limits, and demo webhook allow-listing.

### Changed
- **Zero Hardcoded Localhost URLs in Frontend**:
  - Updated `frontend/src/api/client.js` and `frontend/src/hooks/useGraphActivity.js` to derive API and WebSocket URLs (`VITE_API_URL`, `VITE_WS_URL`) dynamically from environment or `window.location`.
- **Production Error Handling (`errorHandler.js`)**:
  - Ensured `NODE_ENV=production` suppresses stack traces and internal exception details on unhandled 500 responses.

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
