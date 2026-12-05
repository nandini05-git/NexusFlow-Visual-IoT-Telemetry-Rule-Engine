# NexusFlow Engineering Retrospective

> **Project**: NexusFlow — Visual IoT Telemetry & Rule Engine (Infotact Solutions)  
> **Branch**: `nandini` | **Release**: `v1.0.0`  
> **Prepared**: 5 December 2026 *(derived strictly from repository git history, `CHANGELOG.md`, and `docs/`)*

---

## 1. Project Timeline (Commits & Tags)

| Phase / Date | Key Commits & Tags | Deliverables Built |
| :--- | :--- | :--- |
| **Week 1** (`10–16 Nov 2026`) | `a78657f`, `d35cfe6`, `03397e4`, `b7e54d2`, `210e286` | Repository setup, MongoDB native Time-Series ingestion (`/api/ingest`, `/api/ingest/batch`), JWT auth (`/register`, `/login`, `/me`), React Flow drag-and-drop canvas, load testing (`loadTest.js`), storage audit (`storageStats.js`), Week 1 ingestion report. |
| **Week 2** (`17–23 Nov 2026`) | `2c965a0`, `6406f70`, `bd3c941`, `439a207` (`week2-mid-review`), `a640e42`, `1a4e969`, `6bf27d9` (`week1-2-final`, `week1-2-submission`) | RxJS logic compiler (`graphParser.js` Kahn's sort + cycle/orphan checks, `compileGraph.js`, `nodeFactories.js`), `ruleRunner.js` activation & cooldown suppression, custom node library (`DataSourceNode`, `MathOperationNode`, `ActionTriggerNode`), Undo/Redo/Auto-Layout/Templates/Problems UI, Draft-07 graph proof (`validateGraphProof.js`), ingestion tuning (`insertMany` lean/index cleanup), `e2eSmoke.js`, hardening middleware, Weeks 1–2 submission freeze. |
| **Week 3** (`26 Nov 2026`) | `7ca8da3` (Week 3 integrated) | `ws` WebSocket gateway with JWT graph subscriptions (`subscribeGraph`), `telemetryBus` real-time stream piping, `activityTracker.js` zero-watcher short-circuit and 5 Hz (200 ms) throttled broadcasts, `wsLoadTest.js`, live status strip. |
| **Week 4** (`26–27 Nov 2026`) | `7ca8da3`, `1428cf8` (`week4-final`) | Outbound `WEBHOOK` & `SMS_ALERT` dispatchers (`actionDispatcher.js`), SSRF firewall (`isSafeUrl`), 3-attempt exponential backoff retries, `DeliveryLog` model & `DeliveriesPanel`, animated `GlowEdge` wires, `graphActivityStore.js`, `prefers-reduced-motion` support, final review package (`FINAL_REPORT.md`). |
| **Post-Review Hardening** (`30 Nov 2026`) | `2b911f3` | GitHub Actions CI (`.github/workflows/ci.yml`), multi-stage non-root Dockerfiles + `docker-compose.yml` + Nginx `/api` & `/ws` proxy, `docs/DEVELOPMENT.md`, ESLint cleanup, backlog triage (`docs/backlog.md`). |
| **Deployment Readiness** (`1 Dec 2026`) | `250692e` | Fail-fast `NODE_ENV=production` config checks (`env.js`), strict `CLIENT_ORIGIN` CORS & WS origin enforcement, `trust proxy`, `WS_HEARTBEAT_MS` keep-alive, dynamic frontend env URLs (`VITE_API_URL`, `VITE_WS_URL`), Atlas `createCollection` privilege handling, Public Demo Mode (`DEMO_MODE=true`), bounded server-side **Simulate Sensor** runner (`sensorSimulator.js`), `docs/DEPLOYMENT.md`, `render.yaml`. |
| **Quality & `v1.0.0` Release** (`2–4 Dec 2026`) | `3e37571` (`v1.0.0`) | Playwright E2E suite (9 journeys) + `@axe-core/playwright` WCAG 2.1 AA audits (4 pages), `c8` & `@vitest/coverage-v8` thresholds, client-side webhook SSRF validation, `React.lazy` route splitting, accessibility & toolbar layout fixes, `docs/quality-report.md`, `docs/RELEASE_NOTES_v1.0.0.md`. |
| **Maintenance & Retrospective** (`4–5 Dec 2026`) | `0b79479`, current commit | Safe patch/minor dependency updates (`eslint`, `mongoose`, `prettier`, `ws`, `axios`, `react-router-dom`, `cross-spawn`), README visual polish, GitHub templates & docs index (`docs/README.md`), extra `graphActivityStore` unit coverage tests, retrospective & report notes. |

---

## 2. Key Technical Decisions & Trade-Offs

1. **Native MongoDB Time-Series Collections (`backend/src/models/Telemetry.js`, `backend/src/config/db.js`)**
   - **Why chosen**: Telemetry payloads repeat `deviceId`, `sensorType`, and `unit` metadata on every reading. MongoDB Time-Series (`timeField: "timestamp"`, `metaField: "metadata"`, `granularity: "seconds"`, `bucketMaxSpanSeconds: 3600`) deduplicates metadata per bucket and compresses numerical sequences natively.
   - **Alternative not chosen**: Standard MongoDB BSON collection storing one document + `_id` + indexes per reading (or provisioning a separate TSDB such as InfluxDB/TimescaleDB alongside MongoDB).
   - **Trade-off**: Achieved ~**94.3%** storage savings (`6.89 bytes/doc` on disk), but time-series collections enforce restrictions on certain updates/deletes, cannot use arbitrary secondary indexes efficiently, and require `createCollection` privileges (`dbAdmin` or pre-created collection) rather than standard `readWrite`-only auto-creation.

2. **Dynamic RxJS Observable Pipelines (`backend/src/compiler/`)**
   - **Why chosen**: Visual DAGs model streaming flows naturally—`telemetryBus` (`Subject`) feeds `filter` (device/metric matching), sliding-window `scan` (`moving_average`, `sum`, `min`, `max`), `.pipe(share())` for multi-branch fan-out, and `tap`/action handlers without polling the database.
   - **Alternative not chosen**: Storing user rules as database queries/cron jobs that re-scan MongoDB every few seconds, or writing a custom imperative event-dispatch interpreter (`eval`/custom AST walker).
   - **Trade-off**: Sub-millisecond in-memory evaluation (`< 1 ms` per batch impact) and clean graph composability, at the cost of active rule state (`ruleRunner.activeRules`) living inside single Node process memory (scaling horizontally across multiple API workers later requires Redis pub/sub).

3. **Unordered Lean Batch Writes (`POST /api/ingest/batch` in `backend/src/controllers/ingest.controller.js`)**
   - **Why chosen**: High-rate IoT bursts over WAN hit TCP/TLS round-trip limits (`50–90 ms`/request) if sent one reading at a time. Capping batch HTTP payloads at `10,000` items and executing `Telemetry.insertMany(docs, { ordered: false, lean: true })` amortizes network latency and skips Mongoose document hydration before pushing saved readings to `telemetryBus`.
   - **Alternative not chosen**: Buffering incoming `/api/ingest` requests inside an unacknowledged Node memory queue and flushing to MongoDB asynchronously in the background.
   - **Trade-off**: Preserves durability guarantees and per-item `partialErrors` HTTP reporting (no silent data loss if the backend restarts mid-buffer), while requiring high-rate producers to batch payloads on the client/gateway side (`/api/ingest/batch`).

4. **WebSocket 5 Hz Fan-Out Throttling & Zero-Watcher Short-Circuit (`backend/src/services/activityTracker.js`, `frontend/src/utils/graphActivityStore.js`)**
   - **Why chosen**: Emitting a WebSocket message and triggering a top-level React state update on every ingested telemetry packet would block the event loop and freeze React Flow canvas rendering under load. `activityTracker.hasWatchers()` returns immediately (`0` allocations) when no authorized owner socket subscribes, flushes aggregated node counts at `200 ms` (`5 Hz`), and pushes updates directly to subscribed SVG edges/nodes via `graphActivityStore`.
   - **Alternative not chosen**: Streaming raw `TELEMETRY_INGEST` payloads unthrottled to every socket or relying on HTTP polling for wire glow animations.
   - **Trade-off**: Keeps browser frame rates smooth and incurs zero overhead without open UI tabs, in exchange for up to `200 ms` display batching latency on visual wire glow (while critical `ruleFired` triggers bypass throttling immediately).

5. **Dual-Layer SSRF Firewall (`backend/src/services/actionDispatcher.js`, `frontend/src/utils/serializeGraph.js`)**
   - **Why chosen**: Allowing user-defined `webhook` URLs creates Server-Side Request Forgery risk against cloud metadata (`169.254.169.254`), `localhost`, and RFC 1918 subnets (`10.x`, `172.16-31.x`, `192.168.x`). Enforcing `isSafeUrl()` in backend dispatch *before* opening sockets plus mirror URL checks in frontend `validateNodeConfig()` gives immediate UX feedback and defense-in-depth.
   - **Alternative not chosen**: Allowing unrestricted outbound HTTP calls from action nodes or checking URLs only in the browser UI.
   - **Trade-off**: Safely supports custom external integrations (with `ALLOW_PRIVATE_WEBHOOKS=true` opt-in for local Docker sandboxes), though hostname-based static checks cannot catch every DNS-rebinding attack without resolving IPs at socket level.

6. **Public Demo Mode & Bounded In-App Simulator (`backend/src/config/env.js`, `backend/src/services/sensorSimulator.js`)**
   - **Why chosen**: Reviewers inspecting a hosted deployment cannot safely run CLI load scripts or trigger arbitrary webhooks from a shared sandbox. `DEMO_MODE=true` seeds `demo@nexusflow.io`, caps graphs/webhooks per user (`5` / `2`), allow-lists webhook domains (`WEBHOOK_ALLOWED_HOSTS`), and exposes a 60-second **Simulate Sensor** endpoint.
   - **Alternative not chosen**: Requiring reviewers to clone locally before trying the app, or exposing an unrestricted open demo instance.
   - **Trade-off**: Safe zero-CLI onboarding in shared cloud demos, with extra config flags to keep synchronized between `backend` and `render.yaml` / `ENVIRONMENT.md`.

---

## 3. Challenges & How They Were Solved

- **WAN Ingestion Bottleneck & Index Write Amplification (`docs/ingestion-audit.md`, commit `bd3c941`)**:
  - *Issue*: Cloud WAN round-trips to MongoDB Atlas and redundant single-field secondary indexes created avoidable write overhead.
  - *Resolution*: Pruned redundant indexes down to two compound indexes on `Telemetry.js`, enabled `insertMany(..., { ordered: false, lean: true })`, and added warmup + percentile metrics (`p50`/`p95`) to `loadTest.js`.
- **Client Validation & SSRF Propagation Bug (`CHANGELOG.md`, commit `3e37571`)**:
  - *Issue*: `validateGraph()` in `frontend/src/utils/serializeGraph.js` computed `nodeIssues` internally but omitted them from its return object, and lacked client-side webhook URL SSRF checks (so blocked URLs like `http://169.254.169.254` were rejected on dispatch rather than immediately on the canvas).
  - *Resolution*: Returned `nodeIssues` cleanly, added browser-side URL protocol/private-host checks matching `actionDispatcher.js`, and added Vitest + Playwright E2E regression tests (Journey 8).
- **Toolbar Overlap, Accessibility Contrast & Sticky Glow State (Playwright/Axe runs, commit `3e37571`, `docs/quality-report.md`)**:
  - *Issue*: `.canvas-toolbar` (`position: absolute`) overlapped `.canvas-onboarding-hint` and `.canvas-activity-strip`, blocking button clicks; Axe flagged dark-surface color contrast failures and missing `aria-label` / `tabIndex` attributes; and deactivating a graph left edge glow visible until the 1,200 ms decay timer elapsed.
  - *Resolution*: Refactored `.canvas-wrapper` to a flex column with relative toolbar positioning, adjusted button/badge contrast colors to WCAG AA `>= 4.5:1`, added semantic ARIA attributes, and called `graphActivityStore.clearActivity()` in `Canvas.jsx` `deactivateGraph`.
- **Cloud Proxy WebSockets & Managed DB Privileges (`docs/DEPLOYMENT.md`, commit `250692e`)**:
  - *Issue*: Hardcoded `localhost` URLs fail behind hosted domains, reverse proxies drop idle `wss://` sockets without heartbeats, `express-rate-limit` requires `trust proxy`, and `readWrite`-only Atlas users lack `createCollection`.
  - *Resolution*: Derived API/WS origins dynamically in `client.js`/`useGraphActivity.js`, added `WS_HEARTBEAT_MS` (`30s`) ping/pong frames, enabled `trust proxy`, and handled `createCollection` authorization errors with actionable setup instructions in `db.js`.
- **Additional Debugging / Mid-Review Notes**:
  - `[fill in]` — Add any specific local debugging issues, mid-project mentor Q&A from `docs/mid-review-feedback.md` (currently placeholder-only in the repo), or personal roadblocks you resolved outside commit logs.

---

## 4. Measured Results (From Repository Evidence)

| Metric | Measured Result | Source Evidence |
| :--- | :--- | :--- |
| **Batched Ingestion Throughput (Cloud WAN)** | **7,605 writes/sec** sustained (`114,000` docs, `14.99s`, `0` failures, `p50=408ms`, `p95=1,772ms`); bursts up to **21,000–22,570 writes/sec** | [docs/ingestion-audit.md](ingestion-audit.md), [docs/FINAL_REPORT.md](FINAL_REPORT.md) |
| **Time-Series Storage Compression** | **6.89 bytes/doc** on disk (`1,034,360` records in `1,170` buckets -> `6.801 MB` vs `~118.37 MB` BSON; **~94.3% reduction**) | [docs/ingestion-audit.md](ingestion-audit.md), [docs/FINAL_REPORT.md](FINAL_REPORT.md) |
| **Rule Evaluation Overhead** | `< 1 ms` added per batch; `0` failures across `10,000` active-rule readings (`cooldown` throttled repeat alerts) | [docs/ingestion-audit.md](ingestion-audit.md) |
| **WebSocket Streaming (`wsLoadTest.js`)** | `5` concurrent clients, **8.2 ms** avg handshake, **100%** delivery (`385/385` msgs), **105.9 ms** avg interval (`5 Hz` cap held) | [docs/week3-live-execution.md](week3-live-execution.md) |
| **Unit Coverage (`v1.0.0` + 5 Dec Fix)** | Backend: `49/49` unit (`c8`: **70.52%** Lines / **66.66%** Branches / **64.07%** Funcs); Frontend: `16/16` Vitest (**92.10%** Lines / **84.49%** Branches / **97.50%** Funcs after 5 Dec `graphActivityStore` tests) | [docs/quality-report.md](quality-report.md), [docs/backlog.md](backlog.md) |
| **Integration, Smoke & Browser E2E** | `9/9` Auth, `11/11` Ingest, `14/14` Compiler/Graph, `11/11` Smoke, `13/13` Playwright E2E + Axe (`0` serious/critical WCAG 2.1 AA violations) | [docs/quality-report.md](quality-report.md) |
| **Frontend Entry Bundle Optimization** | Main entry JS chunk reduced **-54.4%**: `172.08 kB` (`51.28 kB` gzip) -> **`78.50 kB`** (`28.43 kB` gzip) at `v1.0.0` via `React.lazy` | [docs/quality-report.md](quality-report.md) |

---

## 5. What I Would Do Differently (Self-Reflection Prompts)

- `[fill in]` Looking back at Weeks 1–4, which design decision (e.g., in-memory `ruleRunner` vs Redis, or client batching vs server queueing) would you revisit first if starting v2?
- `[fill in]` Which bug or integration surprise took the longest to diagnose (e.g., React Flow handle positioning, Atlas TLS latency, WebSocket auth timing, or CSS toolbar overlap), and what diagnostic habit would you adopt earlier?
- `[fill in]` How would you structure Playwright E2E tests and component tests earlier alongside Week 1–2 feature commits rather than consolidating them at release?
- `[fill in]` What feedback from mentors or live demo walkthroughs most changed how you communicated or tested the system?

---

## 6. Skills Practiced (Tied to Repository Artifacts)

- **RxJS Reactive Stream Architecture**: `Subject` event bus, `filter`, sliding-window `scan`, multi-branch `share()`, and `tap` activity hooks (`backend/src/compiler/telemetryBus.js`, `compileGraph.js`, `nodeFactories.js`, `ruleRunner.js`).
- **Graph Theory & Schema Validation**: Kahn's topological sort, cycle/orphan DAG detection, and Draft-07 JSON Schema validation (`backend/src/compiler/graphParser.js`, `docs/graph.schema.json`, `frontend/src/utils/serializeGraph.js`).
- **MongoDB Time-Series & High-Throughput Ingestion**: Time-Series bucket configuration, compound indexing, un-ordered lean `insertMany`, and `$collStats` auditing (`backend/src/models/Telemetry.js`, `ingest.controller.js`, `scripts/loadTest.js`, `scripts/storageStats.js`).
- **WebSockets & Fine-Grained UI State**: Native `ws` server with origin verification, `ping`/`pong` heartbeats, JWT graph subscriptions, 5 Hz server aggregation, and subscriber-based `graphActivityStore` (`backend/server.js`, `activityTracker.js`, `frontend/src/hooks/useGraphActivity.js`, `frontend/src/utils/graphActivityStore.js`).
- **React Flow Visual Programming UI**: Custom typed nodes, animated `GlowEdge` SVGs, `prefers-reduced-motion`, Undo/Redo history, and `React.lazy` code splitting (`frontend/src/components/Canvas.jsx`, `edges/GlowEdge.jsx`, `nodes/*.jsx`, `App.jsx`).
- **Application Security & Cloud Readiness**: SSRF IP/protocol filtering, exponential webhook retries, 3-tier rate limiting, Helmet, fail-fast production env checks, and Public Demo sandbox controls (`actionDispatcher.js`, `rateLimiters.js`, `config/env.js`, `render.yaml`).
- **Automated Testing, CI/CD & Containerization**: Node `node --test` + `c8`, Vitest + V8 coverage, Playwright E2E + `@axe-core/playwright` accessibility checks, multi-stage non-root Dockerfiles + Nginx reverse proxy, and GitHub Actions CI (`e2e/`, `docker-compose.yml`, `.github/workflows/ci.yml`).
