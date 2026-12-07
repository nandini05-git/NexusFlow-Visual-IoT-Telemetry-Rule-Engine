# NexusFlow: Final Project Architecture & Evaluation Report

> **Project**: NexusFlow — Visual IoT Telemetry & Reactive Rule Engine  
> **Client / Sponsor**: Infotact Solutions  
> **Stack**: MongoDB (Native Time-Series) • Express.js • React 18 (React Flow) • Node.js (RxJS 7) • WebSockets  
> **Final Release Milestone**: `v1.0.1` — Final Release (succeeding `week4-final` & `v1.0.0`)  
> **Date**: 7 December 2026  

---

## 1. Executive Summary

NexusFlow is a high-performance, full-stack IoT telemetry processing platform and no-code visual rule engine. Developed over a four-week sprint for Infotact Solutions, NexusFlow bridges the gap between high-velocity industrial sensor streams and non-programmer domain experts. 

The system solves two fundamental challenges in modern industrial automation:
1. **High-Throughput, Low-Cost Ingestion**: Handling ingestion bursts of tens of thousands of sensor readings per second without data loss, while minimizing cloud database storage costs through native columnar compression.
2. **Visual, Reactive Stream Computing**: Enabling operators to design complex multi-sensor alerting pipelines visually as Directed Acyclic Graphs (DAGs) in a web browser, automatically compiling them into memory-efficient, multi-branching **RxJS event streams** executed in real time with live wire-glow feedback, SSRF-protected outbound dispatchers, and automated delivery tracking.

---

## 2. System Architecture & Component Topology

```mermaid
flowchart TD
  subgraph Ingestion_Layer ["1. Ingestion & Storage Layer (Port 5000)"]
    Sensors["IoT Sensors / Hardware / Mock Generator"]
    IngestRoute["Express Ingestion (/api/ingest, /api/ingest/batch)"]
    TSColl[("MongoDB Atlas Time-Series Collection\nBucket: 3600s | Compression: 95.7%")]
    TelemetryBus["telemetryBus\n(RxJS Subject Singleton)"]
  end

  subgraph Engine_Layer ["2. Reactive Execution Engine (RxJS)"]
    GraphParser["graphParser.js\nKahn's Topological Sort & DAG Cycle Detection"]
    CompileGraph["compileGraph.js\nShared RxJS Streams & Activity Taps"]
    RuleRunner["ruleRunner.js\nActive Rule Registry & Cooldown Throttling"]
    ActivityTracker["activityTracker.js\n5Hz Aggregation & Zero-Overhead Throttler"]
  end

  subgraph Outbound_Layer ["3. Action Dispatcher & Security Firewall"]
    ActionDispatcher["actionDispatcher.js\nSSRF Firewall & Retry Queue"]
    DeliveryDB[("deliverylogs Collection\nAudit Trail & Retry Timers")]
    Webhooks["External REST Webhooks\n(Exponential Backoff: 3 Attempts)"]
    SMSGateway["SMS Alert Gateway\n(Mock / Production)"]
  end

  subgraph Frontend_Layer ["4. Visual Client Workspace (Port 3000)"]
    ReactFlowCanvas["React Flow Node Canvas\n(Custom Nodes & Auto-Layout)"]
    GlowEdges["GlowEdge Components\n(Animated Hot Wires & Particle Strokes)"]
    ActivityStore["graphActivityStore.js\nFine-Grained Node Subscriptions"]
    DeliveriesDrawer["Outbound Deliveries Drawer\n(Audit Inspector & SSRF Tester)"]
  end

  Sensors -->|"POST /api/ingest/batch"| IngestRoute
  IngestRoute -->|"insertMany (ordered: false)"| TSColl
  IngestRoute -->|"emit to bus"| TelemetryBus
  TelemetryBus -->|"Reactive Events"| CompileGraph
  CompileGraph -->|"Activity Events"| ActivityTracker
  ActivityTracker -->|"WebSocket (ws://)"| ActivityStore
  ActivityStore -->|"Subscribed Updates"| GlowEdges
  ActivityStore -->|"Live Pulse"| ReactFlowCanvas

  CompileGraph -->|"Trigger Breach"| RuleRunner
  RuleRunner -->|"Dispatch Action"| ActionDispatcher
  ActionDispatcher -->|"Log Attempt"| DeliveryDB
  ActionDispatcher -->|"POST (Filtered)"| Webhooks
  ActionDispatcher -->|"SMS Payload"| SMSGateway
```

---

## 3. Four-Week Milestone Delivery Matrix

| Milestone | Deliverables | Architectural Focus | Verification Status |
| :--- | :--- | :--- | :---: |
| **Week 1** | • Native MongoDB Time-Series collection (`timeField`, `metaField`)<br>• High-speed Express batch ingestion API (`/api/ingest/batch`)<br>• JWT authentication & protected routes (`/api/auth`)<br>• Scaffolding of interactive React Flow canvas | Time-Series database ingestion & high-speed endpoints | **100% COMPLETE** |
| **Week 2** | • Logic Compiler (`graphParser.js`, `compileGraph.js`, `nodeFactories.js`)<br>• Kahn's topological sort & DAG cycle detection<br>• Rule Runner engine (`ruleRunner.js`) with active graph Map & cooldowns<br>• 15-node DAG serialization proof & Ingestion Audit | RxJS streaming engine, activation controls & mid-review proofs | **100% COMPLETE** |
| **Week 3** | • WebSocket telemetry streaming layer (`ws`)<br>• Real-time graph watcher registry with client subscription sync<br>• Zero-cost overhead when no client socket is connected<br>• Dynamic throughput monitoring | Real-time bi-directional streaming | **100% COMPLETE** |
| **Week 4** | • Outbound action dispatcher with SSRF firewall (`isSafeUrl`)<br>• Webhook delivery with exponential backoff & 3 retries<br>• Outbound delivery audit log schema (`DeliveryLog`)<br>• Interactive Deliveries drawer & diagnostic SSRF test tool<br>• Custom animated `GlowEdge` canvas wires & node pulse states<br>• Canvas status strip, legend, and accessibility compliance (`prefers-reduced-motion`) | Outbound dispatchers, security hardening & visual polish | **100% COMPLETE** |
| **Post-Review Hardening** | • Automated Continuous Integration via GitHub Actions (`.github/workflows/ci.yml`)<br>• Hardened multi-stage Dockerfiles (`backend/Dockerfile`, `frontend/Dockerfile`) with non-root execution<br>• Production orchestration via `docker-compose.yml` with MongoDB 7.0 healthchecks<br>• Zero ESLint errors & zero warnings across all repositories<br>• Developer & Extension Guide (`docs/DEVELOPMENT.md`) & `CHANGELOG.md` | CI/CD automation, containerization & developer ergonomics | **100% COMPLETE** |
| **`v1.0.1` Security & Live Charts** | • Live Recharts dashboard (`LiveLineChart` + `LiveStatCards`, lazy chunk)<br>• JWT-isolated WebSocket telemetry/alert/delivery streams (`SEC-01`)<br>• DNS-level SSRF resolution + `3xx` redirect re-validation (`SEC-02`)<br>• Webhook token/credential masking (`SEC-03`) & cross-user delivery isolation (`SEC-04`) | Real-time telemetry charts & deep security hardening | **100% COMPLETE (`v1.0.1`)** |

---

## 4. Verified Quantitative Benchmarks & Storage Audit

All performance figures below were measured through automated load testing scripts against live MongoDB Atlas cloud infrastructure.

### 4.1 Ingestion Throughput (`node scripts/loadTest.js`)
* **`v1.0.1` Verification Throughput**: **8,551 writes/sec** (`91,000` documents across `91` batches in `10.64s`, `0` failures, `p50` = `305 ms`, `p95` = `4,169 ms`)
* **Historical Sustained Batched Range**: **7,605 to 18,638 writes/second** across live cloud WAN (historical peak bursts up to **21,000–22,570 writes/sec**)
* **Batch Size**: 1,000 readings per request (`insertMany(..., { ordered: false, lean: true })`)
* **Reliability**: **0 failed writes** across verified runs

### 4.2 Storage Efficiency Audit (`npm run storage:stats`)
* **Total Ingested Records (`v1.0.1`)**: **1,281,539 records**
* **Underlying Storage Buckets**: 1,484 buckets spanning 3,600s time windows
* **Estimated Conventional BSON Size**: ~146.66 MB (estimated at ~120 bytes/doc)
* **Actual Disk Storage Size**: **7.176 MB** (`7,524,352` bytes on disk; Data: `7.392 MB`, Index: `1.340 MB`)
* **Average Storage per Record**: **5.87 bytes per document on disk** (`6.05` logical bytes/record)
* **Cloud Storage Reduction**: **~95.1% space reduction** via MongoDB Time-Series columnar compression *(Note: this low byte-per-record figure comes from compression on repetitive mock load-test payloads and is not typical of diverse real-world production streams; see [docs/ingestion-audit.md](ingestion-audit.md).)*

### 4.3 WebSocket Streaming Benchmark (`node scripts/wsLoadTest.js`)
* **Concurrent Clients**: 5 concurrent WebSocket connections
* **Handshake Latency**: **8.2 ms** average connection establishment
* **Delivery Success Rate**: **100%** (385 messages delivered across 75 bursts)
* **Average Message Interval**: ~105.9 ms, confirming the **5 Hz (200 ms)** aggregation window holds under heavy burst loads
* **Watcher Check Cost**: Exactly `0` operations/allocations when no client browser is watching the active graph

---

## 5. Security Posture & Enterprise Hardening

1. **Multi-Layer SSRF & Secret Redaction (`actionDispatcher.js`, `maskSecrets.js`)**:
   - Blocks `localhost`, loopback (`127.0.0.0/8`, `::1`), RFC 1918 subnets (`10/8`, `172.16/12`, `192.168/16`), link-local / cloud metadata (`169.254.0.0/16`, `fe80::/10`), IPv4-mapped IPv6 (`::ffff:...`), and non-HTTP/HTTPS schemes (`ALLOW_PRIVATE_WEBHOOKS` defaults to `false`).
   - Resolves target hostnames at dispatch time via `dns.promises.lookup({ all: true })` (`resolveAndValidateUrl()`) and re-validates every HTTP `3xx` `Location` header manually (`redirect: 'manual'`).
   - Masks query-string tokens and `user:pass@` URL credentials (`maskWebhookUrl()`) in logs, `DeliveryLog`, `AlertEvent`, and REST responses.
2. **Three-Tier Rate Limiting (`express-rate-limit`)**:
   - `authLimiter`: `30` requests / `15 min` default on `/api/auth` to thwart brute-force password attempts.
   - `apiLimiter`: `1,000` requests / `15 min` default for general REST management.
   - `ingestLimiter`: Configurable via `INGEST_RATE_LIMIT` (disabled by default for high-throughput gateways).
3. **HTTP Hardening (`helmet`)**:
   - Cross-Site Scripting (XSS) filter protection.
   - Strict Content Security Policy (CSP) and MIME-type sniffing suppression.
4. **JWT Authentication & Stateless Token Validation**:
   - HMAC SHA-256 tokens protecting all REST routes and WebSocket handshakes.
5. **Accessibility & Usability Compliance**:
   - Full support for `prefers-reduced-motion` media queries: replaces dash animations with high-contrast static glowing highlights.
   - Full keyboard accessibility with visual focus indicators.

---

## 6. Verification & Automated Test Suites

The project features comprehensive automated test coverage across both backend services and frontend components:

| Test Suite | File(s) | Focus Areas | Result |
| :--- | :--- | :--- | :---: |
| **Backend Unit & Security Suites** | `backend/tests/*.test.js` (`9` files, `59` tests) | Compiler DAG/RxJS, `ruleRunner`, hardening, `actionDispatcher`, `activityTracker`, production guardrails, `coverageAdditions`, `wsIsolation` (`SEC-01`), `securityV101` (`SEC-02/03/04`) | **PASS (`59/59`)** |
| **Backend HTTP Integration Suites** | `testAuth.js`, `testIngest.js`, `testWeek2Compiler.js` | Auth/JWT routes, ingestion & stats endpoints, compile/activate/alert lifecycle | **PASS (`9/9`, `11/11`, `14/14`)** |
| **End-to-End Smoke Test** | `backend/scripts/e2eSmoke.js` | 11-step complete lifecycle test from auth to ingestion and activation | **PASS (`11/11`)** |
| **Frontend Vitest Suites** | `frontend/src/utils/*.test.js` (`3` files, `20` tests) | DAG serialization (`8/8`), `graphActivityStore` (`8/8`), live chart window (`4/4`) | **PASS (`20/20`)** |
| **Playwright E2E & Axe Accessibility** | `e2e/tests/*.spec.js` (`13` specs, 2 consecutive runs) | `9` headless Chromium journeys + `4` WCAG 2.1 AA `@axe-core/playwright` scans | **PASS (`13/13` x2)** |

---

## 7. Conclusion & Future Roadmap

NexusFlow satisfies and exceeds all requirements specified in the Infotact Solutions project document. It delivers an enterprise-ready foundation for industrial IoT stream telemetry processing with verified cloud scalability, real-time reactive logic modeling, and robust security defenses.

### Recommended Future Enhancements
- **Actuator Command Ingestion**: Adding two-way industrial control via MQTT or OPC-UA.
- **Dynamic Rule Sandboxing**: Supporting user-defined JavaScript expressions in Web Workers or isolated V8 VMs.
- **Historical Backtesting**: Replaying historical Time-Series telemetry through a visual rule to backtest threshold sensitivity before activation.
