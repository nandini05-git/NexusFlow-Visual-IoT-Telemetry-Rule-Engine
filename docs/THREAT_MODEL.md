# NexusFlow Threat Model

> **Baseline Version**: `v1.0.1` | **Audit Date**: 7 December 2026  
> **Scope**: Backend API (`backend/src/`), WebSocket Gateway (`backend/server.js`), Outbound Action Dispatcher, and Browser Client (`frontend/src/`)

---

## 1. System Assets

| Asset | Sensitivity | Storage / Location |
| :--- | :---: | :--- |
| **User Accounts & Credentials** | High | MongoDB `users` (`User.js`) + signed JWTs in browser `localStorage` |
| **Rule Graphs (`RuleGraph`)** | Medium–High | MongoDB `rulegraphs` (`RuleGraph.js`) + active RxJS streams in `ruleRunner.js` memory |
| **Telemetry Readings (`Telemetry`)** | Medium | MongoDB native Time-Series `telemetries` (`Telemetry.js`) + `telemetryBus` in memory |
| **Alerts & Delivery Audit Logs** | Medium | MongoDB `alertevents` (`AlertEvent.js`) & `deliverylogs` (`DeliveryLog.js`) |
| **Webhook Targets & Internal Network** | High | Configured `actionTrigger.target` URLs executed from the backend host |
| **Runtime Secrets (`JWT_SECRET`, `MONGO_URI`, `INGEST_API_KEY`)** | Critical | Host environment variables / untracked `.env` (never in git) |

---

## 2. Entry Points & Trust Boundaries

1. **Public Auth & Health HTTP Endpoints (`/api/auth/register`, `/api/auth/login`, `/api/health`)** — Untrusted internet/LAN clients.
2. **Protected REST Endpoints (`/api/auth/me`, `/api/graphs/*`, `/api/alerts`, `/api/deliveries`, `/api/actions/test`, `/api/simulate/*`, `/api/telemetry*`)** — JWT Bearer authenticated HTTP requests.
3. **Telemetry Ingestion Endpoints (`/api/ingest`, `/api/ingest/batch`)** — IoT hardware/simulators; gated by optional `x-api-key` (`optionalApiKeyCheck`).
4. **WebSocket Gateway (`/ws` or port `5000` upgrade)** — Browser sessions governed by `verifyClient` (`CLIENT_ORIGIN`) and `subscribeGraph` JWT messages.
5. **Outbound Webhook Egress (`dispatchWebhookWithRetries`)** — Server-initiated HTTP `POST` connections to user-supplied `target` URLs.

---

## 3. Threat Analysis, Mitigations & Residual Risks

### A. Account Takeover & Session Theft
- **Threats**: Password database leak, credential brute-forcing, forged/expired JWTs, weak default secrets in production, XSS exfiltrating tokens.
- **Code Mitigations**:
  - `bcryptjs` hashing (salt rounds `10`), `select: false`, and `toJSON` deletion (`backend/src/models/User.js`); explicit response projection (`auth.controller.js`).
  - `authLimiter` (`30` requests / `15` minutes) on `/api/auth` (`backend/src/middleware/rateLimiters.js`, `app.js`).
  - `validateEnv()` fails fast on startup in `NODE_ENV=production` if `JWT_SECRET` is `< 32` chars or matches placeholders (`backend/src/config/env.js`).
  - `requireAuth` validates JWT signatures and rejects expired tokens with `401` (`backend/src/middleware/auth.js`).
- **Residual Risks / Gaps**:
  - Frontend stores the JWT in browser `localStorage` (`frontend/src/context/AuthContext.jsx`), making it readable if an XSS flaw occurs; HttpOnly cookie refresh rotation (`B-12`) is deferred in [backlog.md](backlog.md).
  - Outside `NODE_ENV=production`, `getJwtSecret()` falls back to `DEV_JWT_FALLBACK` (`env.js:20`) if `JWT_SECRET` is unset.

### B. Cross-User & Unauthorized Data Access
- **Threats**: IDOR on `/api/graphs/:id`, reading another user's alerts/delivery logs, subscribing a WebSocket to another engineer's active rule triggers.
- **Code Mitigations**:
  - Every `RuleGraph`, `AlertEvent`, `DeliveryLog`, and `sensorSimulator` read/write filters by `{ owner: req.user._id }` (`graph.controller.js`, `alert.controller.js`, `delivery.controller.js`, `simulate.controller.js`).
  - Telemetry readings created via `sensorSimulator` or JWT-authenticated `POST /api/ingest` tag `metadata.owner` (`Telemetry.js`, `ingest.controller.js`). WebSocket `broadcastTelemetry()`, `activityTracker.emitTelemetry()`, `recordAlert()`, `recordDelivery()`, `recordNodeActivity()`, and `recordRuleFired()` deliver strictly to JWT-authenticated sockets whose `ws.ownerId === ownerId` and active subscription (`subscribeTelemetry`, `subscribeGraph`, `subscribeAlerts`, `subscribeDeliveries`), returning errors and emitting nothing to unauthenticated or cross-user sockets (`backend/tests/wsIsolation.test.js`, `activityTracker.test.js`). When MongoDB is connected, `subscribeGraph` also verifies `RuleGraph` ownership in MongoDB.
  - Browser E2E Journey 9 confirms cross-user isolation for saved graphs, alerts, and delivery logs (`e2e/tests/user-journeys.spec.js`), paired with API-level cross-user `GET /api/deliveries` isolation tests (`backend/tests/securityV101.test.js`).
- **Residual Risks / Gaps**:
  - **Device-Scoped REST Telemetry & Unowned Hardware Ingest**: `GET /api/telemetry` and `GET /api/telemetry/stats` remain device-scoped (`deviceId`/`sensorType`) across persisted telemetry, while unowned hardware readings without an `ownerId` are never broadcast globally over WebSockets.

### C. Server-Side Request Forgery (SSRF) via Webhook Nodes
- **Threats**: Attackers configuring `actionTrigger` webhooks targeting `http://169.254.169.254` (cloud metadata), `http://127.0.0.1:27017` (MongoDB), RFC 1918 LAN IPs, `file://` URIs, HTTP 302 open redirects, or malicious DNS records pointing to `127.0.0.1`.
- **Code Mitigations**:
  - `isSafeUrl()` and `isSafeIpAddress()` (`backend/src/services/actionDispatcher.js`) restrict schemes to `http:`/`https:`, block `localhost`, `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `0.0.0.0/8`, IPv6 `::1`/`::`/`fe80::/10`/`fc00::/7`, IPv4-mapped IPv6 (`::ffff:...`), and `.local`/`.internal` when `ALLOW_PRIVATE_WEBHOOKS` is `false` (default).
  - `resolveAndValidateUrl()` resolves target hostnames via `dns.promises.lookup({ all: true })` at send time (`dispatchAction` / `testAction`) and rejects any hostname resolving to restricted IPv4 or IPv6 addresses (`tests/securityV101.test.js`).
  - `validateNodeConfig()` mirrors static SSRF checks immediately in the React canvas (`frontend/src/utils/serializeGraph.js`).
  - `dispatchWebhookWithRetries()` runs `fetch(..., { redirect: 'manual' })` and manually re-validates every HTTP `3xx` `Location` header through static checks, Demo host allow-listing, and DNS IP resolution before following up to `3` hops (`tests/coverageAdditions.test.js`, `tests/securityV101.test.js`).
  - `maskWebhookUrl()` (`backend/src/utils/maskSecrets.js`) redacts query-string secrets and `user:pass@` credentials in console logs (`nodeFactories.js`), `DeliveryLog` records, `AlertEvent` targets (`ruleRunner.js`), and REST responses (`delivery.controller.js`, `alert.controller.js`, `graph.controller.js`).
  - In `DEMO_MODE=true`, `isWebhookAllowedInDemo()` enforces `WEBHOOK_ALLOWED_HOSTS` before executing DNS lookups (`tests/production.test.js`).
- **Residual Risks / Gaps**:
  - **Socket-Pinning TOCTOU Window**: `resolveAndValidateUrl()` validates DNS resolution immediately prior to calling `fetch()`, rather than binding a custom HTTP/HTTPS `Agent` socket to the pinned IP; a sub-millisecond DNS rebinding attack between lookup and TCP connect remains theoretically possible against malicious DNS servers.

### D. Ingestion Flooding, Graph DoS & Malicious Payloads
- **Threats**: Unauthenticated ingestion spam filling disk, oversized JSON payloads (`> 10MB`), cyclic rule graphs causing infinite execution loops, alert storms triggering unbounded outbound webhooks.
- **Code Mitigations**:
  - Single ingestion enforces `deviceId`, `sensorType`, finite numeric `value`; batch ingestion caps arrays at `10,000` readings (`ingest.controller.js`); `express.json({ limit: '10mb' })` rejects larger bodies with HTTP `413` (`app.js`, `errorHandler.js`).
  - `graphParser.js` runs Kahn's topological sort to reject cyclic graphs and orphan nodes before compile/save/activate.
  - `ruleRunner.js` enforces per-node `cooldownSeconds` to throttle repeated alert firing; `activityTracker.js` aggregates WS node updates at `5 Hz` (`200 ms`) and short-circuits when no owner watches.
  - **Public Demo Caps**: `DEMO_MODE=true` bounds graphs (`5`/user), webhook targets (`2`/graph), and server sensor simulations (`1` active `60s` job per user).
- **Residual Risks / Gaps**:
  - **Ingest Endpoint Authentication & Rate Limit**: `/api/ingest` and `/api/ingest/batch` rely on optional `x-api-key` (`INGEST_API_KEY` blank by default) and `ingestLimiter` is **disabled** unless `INGEST_RATE_LIMIT` is set (`rateLimiters.js:36-51`). Public deployments should set both `INGEST_API_KEY` and `INGEST_RATE_LIMIT` (and `TELEMETRY_RETENTION_DAYS`), or keep `DEMO_MODE` caps enabled.
  - **`REGISTRATION_ENABLED` & `ALLOW_PRIVATE_WEBHOOKS` in Demo**: Public shared instances must keep `ALLOW_PRIVATE_WEBHOOKS=false`, set `WEBHOOK_ALLOWED_HOSTS` explicitly (or leave blank to disable external webhooks), and set `REGISTRATION_ENABLED=false` if open signups are unwanted.

### E. Error Leakage & Misconfigured CORS
- **Threats**: Stack traces exposing database URIs/file paths in 500 responses, permissive CORS `Origin: *` allowing untrusted sites with credentials.
- **Code Mitigations**:
  - `errorHandler.js` omits `stack` and masks non-operational 5xx `message`/`details` when `NODE_ENV=production`.
  - `validateEnv()` rejects wildcard `*` and missing/placeholder `CLIENT_ORIGIN` in production; `app.js` and `server.js` `verifyClient` enforce `isOriginAllowed(origin)` (tested in `production.test.js`).
  - `helmet()` security headers applied globally (`app.js:24`).
- **Residual Risks / Gaps**:
  - Custom `Origin` absence (`!origin`) is permitted on HTTP REST routes (`isOriginAllowed` returns `true` for CLI/non-browser HTTP clients like hardware ingest gateways), while WebSocket upgrades without `Origin` are blocked in production unless `ALLOW_WS_NO_ORIGIN=true` (`server.js:38`).
