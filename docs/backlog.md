# NexusFlow: Technical Backlog & Feature Roadmap

> **Document**: Technical Backlog & Enhancement Tracking  
> **Project**: NexusFlow — Visual IoT Telemetry & Rule Engine  
> **Maintained By**: Nandini V  
> **Milestone Base**: `v1.0.1` Final Release (`7 Dec 2026`)  

---

## 1. Overview & Sizing Legend

This backlog tracks architectural improvements, technical enhancements, and deferred capabilities across project weeks and post-MVP milestones.

- **S (Small)**: Under 2 hours of focused work; minimal architectural changes.
- **M (Medium)**: 2–6 hours of work; requires cross-cutting component updates or new controllers.
- **L (Large)**: 6+ hours of work; requires architectural refactoring, new database indexes, or significant protocol updates.

---

## 2. Priority Backlog Matrix

| ID | Feature / Enhancement Description | Architectural Area | Size | Target Phase | Priority | Status |
| :-: | :--- | :--- | :---: | :---: | :---: | :---: |
| **B-01** | **WebSocket Telemetry Stream**<br>Bi-directional real-time telemetry streaming over WebSocket (`ws`) on port 5000 with JWT handshake authentication. | Backend / WebSocket | **M** | Week 3 | High | **Delivered** |
| **B-02** | **In-Memory Live Stream Execution**<br>Route live incoming telemetry directly through active RxJS compiled pipelines in memory via `telemetryBus`. | Compiler / Runtime | **M** | Week 3 | High | **Delivered** |
| **B-03** | **Canvas Edge Wire Glow & Particle Animation**<br>Visual pulsing packets and animated glowing wires (`GlowEdge`) when telemetry traverses DAG nodes. | Frontend / Canvas | **S** | Week 4 | High | **Delivered** |
| **B-04** | **Live Node Value Badges & Pulse Feedback**<br>Dynamic metric badges on canvas nodes rendering latest evaluated values and live operational state. | Frontend / Canvas | **S** | Week 4 | High | **Delivered** |
| **B-05** | **Live Telemetry & Activity Store**<br>Client-side decoupled state store (`graphActivityStore`) managing live edge and node subscriptions. | Frontend / Store | **M** | Week 3 / 4 | High | **Delivered** |
| **B-06** | **Backend Throttled Activity Tracking**<br>Non-blocking activity taps aggregated and flushed at 5 Hz (200 ms) via `activityTracker` to prevent client saturation. | Backend / Service | **S** | Week 4 | High | **Delivered** |
| **B-07** | **Outbound Action Dispatcher (Mock SMS & Logging)**<br>Production-grade action dispatcher with phone normalization, template rendering, and delivery logging. | Backend / Actions | **S** | Week 4 | High | **Delivered** |
| **B-08** | **Authenticated REST Webhook Dispatcher & SSRF Firewall**<br>HTTP webhook dispatcher with exponential backoff retries, SSRF firewall blocking private ranges, and DeliveryLog audit trail. | Backend / Actions | **M** | Week 4 | High | **Delivered** |
| **B-10** | **Docker & Production Containerization**<br>Multi-stage `Dockerfile` (non-root user, nginx reverse proxy) and `docker-compose.yml` with MongoDB 7.0 health checks. | DevOps / Deployment | **S** | Post-Review Hardening | High | **Delivered** |
| **B-16** | **Continuous Integration (GitHub Actions CI)**<br>Automated workflow running backend linter, unit tests, MongoDB service container, and frontend build. | DevOps / CI | **S** | Post-Review Hardening | High | **Delivered** |
| **B-17** | **Developer Documentation & Extension Guide**<br>`docs/DEVELOPMENT.md` covering architecture, test execution, and end-to-end node/action addition. | Documentation | **S** | Post-Review Hardening | Medium | **Delivered** |
| **B-09** | **Physical Actuator Reverse Control Channel**<br>Bi-directional control channel allowing rules to emit reverse hardware actuation commands (e.g., valve shutoff, fan activation). | Backend / IoT | **M** | Post-MVP | Medium | Deferred |
| **B-11** | **Cluster Mode / Multi-Worker Ingestion**<br>PM2 or Node cluster mode scaling Express across multi-core processors with Redis pub/sub to exceed 50,000 writes/sec locally. | Infrastructure | **L** | Post-MVP | Low | Deferred |
| **B-12** | **Refresh Token Rotation & Remember Me**<br>Sliding refresh token cookie flow complementing access JWTs for seamless multi-day industrial sessions. | Security / Auth | **S** | Post-MVP | Medium | Deferred |
| **B-13** | **Multi-Tenant Organization RBAC**<br>Organization tenancy allowing team members to share, fork, and manage collaborative rule graphs with role-based permissions. | Backend / Models | **L** | Post-MVP | Low | Deferred |
| **B-14** | **Custom Sensor Unit Conversion Node**<br>Pre-processing canvas node providing mathematical unit conversion (e.g. Celsius $\leftrightarrow$ Fahrenheit, Bar $\leftrightarrow$ PSI). | Frontend / Nodes | **S** | Post-MVP | Low | Deferred |
| **B-15** | **Live Recharts Telemetry Dashboard**<br>Code-split `LiveLineChart` + `LiveStatCards` panel fed by authenticated 100-pt WebSocket streams with rAF throttling, alert markers, pause/resume, and offline HTTP polling fallback. | Frontend / UI | **M** | Post-MVP | Medium | **Delivered** |

---

## 3. Post-Review Triage Decision Summary (30 Nov 2026)

| Backlog Item | Size | Decision | Rationale |
| :--- | :---: | :---: | :--- |
| **B-10: Docker Containerization** | **S** | **Do Now** | Required hardening milestone: multi-stage Dockerfiles, docker-compose with MongoDB 7+, non-root execution. |
| **B-16: Automated CI Workflow** | **S** | **Do Now** | Required hardening milestone: GitHub Actions CI with linting, unit tests, E2E smoke tests, and build. |
| **B-17: Developer Guide (`DEVELOPMENT.md`)** | **S** | **Do Now** | Small quality deliverable providing repository navigation, test procedures, and extension guides for new nodes/actions. |
| **B-09: Actuator Command Dispatch** | **M** | **Defer** | Medium scope (> 2h); requires physical hardware reverse protocol and bi-directional IoT gateway. |
| **B-11: Node Cluster / Multi-Worker Mode** | **L** | **Defer** | Large scope (> 6h); requires distributed RxJS pub/sub or Redis state synchronization across Node workers. |
| **B-12: Refresh Token Rotation** | **S** | **Defer** | Touches authentication schema and cookie contracts; deferred to post-MVP to maintain current frozen client contract. |
| **B-13: Multi-Tenant RBAC** | **L** | **Defer** | Large scope (> 6h); requires enterprise organization entities, membership permissions, and graph ACLs. |
| **B-14: Unit Conversion Node** | **S** | **Defer** | Product feature; frozen per post-review hardening guidelines (zero new product features). |
| **B-15: Recharts Live Dashboard** | **M** | **Delivered** | Implemented lazy-loaded `LiveLineChart` + `LiveStatCards` fed by WebSocket telemetry with offline polling fallback (`telemetryWindow.test.js` + Playwright Journey 6). |

---

## 4. Test Coverage Gaps (Post-v1.0.0)

The following files/branches remain partially covered or excluded from unit coverage thresholds and are verified primarily via integration/E2E runs or deferred for expanded unit mocking:

- **Backend Controllers (`auth.controller.js`, `graph.controller.js`, `ingest.controller.js`, `alert.controller.js`, `delivery.controller.js`, `simulate.controller.js`)**: Unit coverage averages ~16% because controllers rely on Mongoose models; these paths are exercised end-to-end by `testAuth.js`, `testIngest.js`, `testWeek2Compiler.js`, `e2eSmoke.js`, and the Playwright E2E suite.
- **Database Bootstrap (`src/config/db.js`)**: Time-Series collection creation and `collMod` TTL failure branches (`code 13` `Unauthorized` privilege handling) are exercised against live Atlas/MongoDB instances rather than unit mocks.
- **Frontend React UI Components (`Canvas.jsx`, `Dashboard.jsx`, `DeliveriesPanel.jsx`, custom React Flow nodes)**: Covered by Playwright browser tests and `@axe-core/playwright` accessibility checks rather than component-level Vitest/JSDOM unit tests (`vitest --coverage` instruments unit-tested `src/utils/` files).
- **`graphActivityStore.js` Browser Listeners (`Resolved — 5 Dec 2026`)**: Added Vitest tests (`graphActivityStore.test.js` Tests 7–8) exercising `subscribeStore()`, `clearActivity()`, `prefersReducedMotion` `matchMedia` change events, decay/metrics intervals, and `destroy()` cleanup—raising `graphActivityStore.js` coverage from `63.71%` lines (`59.09%` funcs) to `97.34%` lines (`100%` funcs).

---

## 5. Deferred Major Dependency Upgrades (4 Dec 2026)

Minor and patch updates (plus non-breaking `npm audit fix` resolutions) were applied safely without code modifications. The following **major-version** upgrades (and one breaking devDependency audit path) are intentionally deferred here so they can be evaluated and tested deliberately:

### Backend (`/backend`)
| Package | Installed Version | Available Major / Breaking | Reason Deferred |
| :--- | :---: | :---: | :--- |
| `express` | `4.22.3` | `5.3.0` | Major Express 5 upgrade; requires auditing middleware error forwarding, path matching, and router semantics. |
| `mongoose` | `8.24.12` | `9.13.2` | Major Mongoose 9 upgrade; minor security updates already applied within `8.x` (`8.24.8` -> `8.24.12`). |
| `dotenv` | `16.6.1` | `18.0.10` | Major version bump; existing `16.x` behavior is stable with `env.js`. |
| `c8` (`glob`/`minimatch`) | `12.0.0` | `npm audit fix --force` proposes `c8@10.1.3` downgrade | Dev-only coverage CLI; transitive `glob`/`minimatch` moderate advisories are not reachable in production runtime, and `--force` downgrades `c8`. |

### Frontend (`/frontend`)
| Package | Installed Version | Available Major Version | Reason Deferred |
| :--- | :---: | :---: | :--- |
| `react` & `react-dom` | `18.3.1` | `19.3.1` | Major React 19 migration; verify compatibility with `@xyflow/react` and custom hooks first. |
| `@xyflow/react` | `12.12.1` | `13.0.3` | Major React Flow 13 upgrade; requires checking handle/edge/hook API changes. |
| `vite` | `6.4.6` | `8.4.1` | Major Vite build toolchain upgrade across two major versions. |
| `@vitejs/plugin-react` | `4.7.0` | `6.3.1` | Paired with major `vite` upgrade. |
| `lucide-react` | `0.475.0` | `1.87.0` | Major icon library release; verify all imported icon names cleanly. |

---

## 6. Pending Project Decision: Repository LICENSE

- **Action Needed from Project Owner**: No `LICENSE` file has been added yet. Please confirm which open-source or proprietary license you would like to apply to **NexusFlow** (for example: **MIT**, **Apache-2.0**, or retaining private ownership / copyright notice) so a matching root `LICENSE` file can be created.

---

## 7. Next Steps If the Project Continues

1. **Cluster-Ready Rule State (`B-11` — Redis Pub/Sub & Horizontal Scaling)**: Moving `telemetryBus` and `ruleRunner` subscriptions out of single-process memory enables multi-worker Express scaling and eliminates single-instance downtime during restarts.
2. **HttpOnly Refresh Token Rotation (`B-12`)**: Replacing `localStorage` JWT persistence with rotating HttpOnly refresh cookies hardens session security against XSS while supporting longer operator sessions.
3. **Interactive Historical Time-Series Queries (`B-15` Extension)**: Live Recharts rolling charts (`LiveLineChart` + `LiveStatCards`, `100`-point window) shipped in `v1.0.1`; extending them with multi-day historical date-range queries backed by `GET /api/telemetry/stats` would add long-term analytics.
4. **Live Telecom SMS & Multi-Channel Dispatchers (`B-07` Extension / `B-09`)**: Replacing mock SMS transport with Twilio/Slack/PagerDuty connectors and an MQTT reverse-actuation channel unlocks real factory hardware closed-loop control.
5. **Multi-Tenant Organization RBAC (`B-13`) & Major Framework Upgrades**: Introducing team workspaces with role-based permissions alongside planned major upgrades (`express@5`, `react@19`, `@xyflow/react@13`) prepares the platform for shared enterprise deployments.

---

## 8. Security Audit Follow-Ups (Resolved in `v1.0.1` — 7 Dec 2026)

Security verification against `v1.0.0` surfaced `SEC-01` through `SEC-04`. All four items are now implemented and verified in `v1.0.1`:

| ID | Gap / Enhancement | Code Reference | Size | Rationale / Risk |
| :-: | :--- | :--- | :---: | :--- |
| **SEC-01** | **Scoped & Authenticated WebSocket Telemetry Broadcast** | `backend/server.js`, `activityTracker.js`, `Telemetry.js`, `tests/wsIsolation.test.js` | **M** | **Delivered** — WebSocket broadcasts enforce JWT `ws.ownerId`, `subscribeTelemetry`/`subscribeAlerts`/`subscribeDeliveries`/`subscribeGraph` subscriptions, and `RuleGraph` ownership; verified unauthenticated and cross-user sockets receive nothing (`wsIsolation.test.js`). |
| **SEC-02** | **Post-DNS SSRF IP Re-Check & Redirect Re-Validation** | `backend/src/services/actionDispatcher.js` (`isSafeIpAddress`, `resolveAndValidateUrl`, `dispatchWebhookWithRetries`), `tests/securityV101.test.js` | **M** | **Delivered** — Resolves target hostnames via `dns.promises.lookup({ all: true })` at send time, blocks private/loopback/link-local/metadata/IPv4-mapped IPv6 addresses on resolved IPs (`127.0.0.1`, `10.x`, `169.254.169.254`, `::1`), and manually re-validates every HTTP `3xx` `Location` target before following. |
| **SEC-03** | **Mask Webhook URL Query Params & Userinfo in Logs/Responses** | `backend/src/utils/maskSecrets.js`, `actionDispatcher.js`, `nodeFactories.js`, `ruleRunner.js`, `delivery.controller.js`, `alert.controller.js`, `graph.controller.js` | **S** | **Delivered** — Masks query-string parameter values (`?token=***`) and embedded `user:pass@` URL credentials in console logs, `DeliveryLog`, `AlertEvent`, and REST API responses while preserving stored URL tokens internally on graph updates (`tests/securityV101.test.js`). |
| **SEC-04** | **Cross-User `GET /api/deliveries` Ownership Integration Test** | `tests/securityV101.test.js`, `e2e/tests/user-journeys.spec.js` (Journey 9) | **S** | **Delivered** — Added direct cross-user `GET /api/deliveries` isolation test (`User A` vs `User B`) and extended Playwright Journey 9 to verify empty deliveries for User B in Chromium. |
