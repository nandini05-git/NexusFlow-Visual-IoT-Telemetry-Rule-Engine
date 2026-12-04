# NexusFlow v1.0.0 Release Notes

**Release Date:** 2 December 2026  
**Milestone:** Infotact Solutions Project — Production Release `v1.0.0`

---

## What NexusFlow Does

**NexusFlow** is a visual, zero-code IoT telemetry platform and reactive rule engine built on the MERN stack (**MongoDB Time-Series**, **Express**, **React + React Flow**, **Node.js + RxJS**).

Instead of asking developers to write, test, and redeploy backend code every time an industrial sensor alert condition changes, operations engineers can build flowcharts directly in the browser:

1. **Connect Data Sources**: Choose a machine (`turbine-01`) and metric (`temperature`, `vibration`, `pressure`).
2. **Add Processing Logic**: Chain sliding-window math operations (`moving_average`, `sum`, `min`, `max`) and `threshold` filters.
3. **Trigger Alerts**: Wire breaches to simulated SMS notifications or SSRF-protected REST Webhooks.
4. **Execute Live**: Activate any saved graph without restarting the server—incoming telemetry streams through compiled RxJS pipelines in memory, lights up canvas wires in real time over WebSockets, and logs alerts and deliveries.

---

## Key Features by Week

- **Week 1 — High-Speed Ingestion & Visual Canvas**
  - Native MongoDB Time-Series `telemetries` collection (`seconds` granularity, ~6.89 bytes/doc on disk, ~94.3% storage savings vs standard BSON documents).
  - Unordered batch ingestion endpoint (`POST /api/ingest/batch`, up to 10,000 readings/request) achieving sustained **7,605 writes/sec over WAN to MongoDB Atlas** (bursts up to **21,000–22,570 writes/sec**).
  - React Flow drag-and-drop canvas, JWT authentication (`/register`, `/login`), and landing page.
- **Week 2 — Logic Compiler & Rule Runner**
  - Server-side DAG validation and Kahn's topological sort (`graphParser.js`) rejecting cycles and orphan nodes.
  - Dynamic RxJS stream compiler (`compileGraph.js`) supporting multi-branch `.pipe(share())` pipelines and sliding windows.
  - In-memory `ruleRunner.js` for zero-downtime `activate` / `deactivate` lifecycle with per-node alert cooldown suppression.
  - Undo/Redo history, Auto-Layout, Fit View, Templates, Problems panel, and JSON Schema export.
- **Week 3 — Live Telemetry & WebSocket Streaming**
  - Bidirectional WebSocket stream (`ws`) with JWT graph subscriptions (`activityTracker.js`).
  - Throttled 5 Hz (200 ms) node activity aggregation with zero overhead when no client is watching.
- **Week 4 — Action Dispatching, SSRF Firewall & Wire Glow**
  - Outbound webhook dispatcher with 3-attempt exponential backoff retries, mock SMS gateway, and immutable `DeliveryLog` audit trail.
  - Built-in SSRF firewall blocking `localhost`, loopback, RFC 1918 private subnets, and cloud metadata endpoints (`169.254.169.254`) before sockets open.
  - Real-time animated `GlowEdge` canvas wires, node `LIVE` / `FIRED!` badges, `prefers-reduced-motion` accessibility support, and interactive Deliveries drawer.
- **Post-Review Hardening, Deployment & v1.0.0 Quality Release**
  - Multi-stage non-root Docker setup (`docker-compose.yml` with MongoDB 7.0, backend, and Nginx frontend).
  - Fail-fast production config validation (`NODE_ENV=production`), strict `CLIENT_ORIGIN` CORS/WebSocket origin enforcement, reverse-proxy `trust proxy`, and 30s WebSocket keep-alive heartbeat.
  - Public `DEMO_MODE=true` protections (user graph caps, webhook allow-list, UI sandbox banner, and built-in 60s **Simulate Sensor** button).
  - GitHub Actions CI, `c8`/`vitest` coverage thresholds, `@axe-core/playwright` WCAG 2.1 AA checks, and full Playwright E2E test suite.

---

## How to Run NexusFlow

### Local Development
1. Configure environment variables:
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```
2. Install & seed demo data:
   ```bash
   cd backend && npm install && npm run seed:demo
   cd ../frontend && npm install
   ```
3. Run backend and frontend in separate terminals:
   ```bash
   cd backend && npm run dev     # Port 5000
   cd frontend && npm run dev    # Port 3000
   ```
4. Sign in at `http://localhost:3000/login` using `demo@nexusflow.io` / `DemoUser2026!` and click **Simulate Sensor** on the Dashboard.

### Docker Compose
```bash
cp .env.docker.example .env
docker compose up --build -d
docker compose exec backend node scripts/seedDemo.js
```

---

## Security Measures

- **SSRF Protection**: `ALLOW_PRIVATE_WEBHOOKS=false` enforced across both client-side node validation and backend dispatchers; blocks internal networks and cloud metadata services (`169.254.169.254`).
- **Demo Mode Containment**: `WEBHOOK_ALLOWED_HOSTS` restricts external HTTP requests in public sandboxes; `DEMO_MAX_GRAPHS_PER_USER` and `REGISTRATION_ENABLED` prevent abuse.
- **Transport & Origin Hardening**: Helmet HTTP headers, three-tier `express-rate-limit` protection, strict `CLIENT_ORIGIN` CORS and WebSocket origin checks, and masked 5xx errors in production.
- **Stateless JWT & Password Hashing**: Passwords hashed via `bcryptjs`; protected REST and WebSocket endpoints validate HMAC SHA-256 tokens and enforce strict per-owner resource scoping.

---

## Known Limitations

- **Single-Node In-Memory Rule State**: Active RxJS rule subscriptions and sensor simulations live in Node.js process memory; horizontal multi-worker scaling requires external pub/sub (e.g., Redis), currently deferred in `docs/backlog.md`.
- **Free-Tier Sleep Behavior**: On free PaaS hosts (e.g., Render Free Tier), backend processes spin down after ~15 minutes of inactivity, pausing in-memory rule evaluation until woken.
- **Mock SMS Transport**: SMS notifications (`sms_alert`) execute against an internal mock provider (`dispatchMockSms`) rather than a paid live telecom gateway (Twilio).
- **Docker Runtime & Lighthouse**: Docker Compose containers and Lighthouse audits were not executed locally in this environment because Docker Desktop daemon and Lighthouse CLI were unavailable on the host machine.
