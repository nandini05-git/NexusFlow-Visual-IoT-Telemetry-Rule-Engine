# NexusFlow — Visual IoT Telemetry & Rule Engine

[![CI](https://github.com/nandini05-git/NexusFlow-Visual-IoT-Telemetry-Rule-Engine/actions/workflows/ci.yml/badge.svg)](https://github.com/nandini05-git/NexusFlow-Visual-IoT-Telemetry-Rule-Engine/actions/workflows/ci.yml)

**NexusFlow** is a visual, zero-code IoT telemetry platform and reactive rule engine built on the MERN stack (**MongoDB Time-Series**, **Express**, **React + React Flow**, **Node.js + RxJS**). Operations and reliability engineers can ingest high-frequency device readings into compressed MongoDB Time-Series collections, visually wire event-driven monitoring pipelines on an interactive browser canvas, compile directed acyclic graphs (DAGs) into live RxJS streams without server restarts, watch telemetry traverse edges in real time over WebSockets, and trigger SSRF-protected webhooks or SMS alerts with full audit logs.

> Documentation Hub: [**`docs/README.md`**](docs/README.md) · Architecture Guide: [**`docs/PROJECT_EXPLAINED.md`**](docs/PROJECT_EXPLAINED.md) · Developer Guide: [**`docs/DEVELOPMENT.md`**](docs/DEVELOPMENT.md) · Deployment: [**`docs/DEPLOYMENT.md`**](docs/DEPLOYMENT.md) · Quality Report (`v1.0.0`): [**`docs/quality-report.md`**](docs/quality-report.md) · Changelog: [**`CHANGELOG.md`**](CHANGELOG.md)

---

## ✨ Features

- **High-Throughput Time-Series Ingestion**: Single (`POST /api/ingest`) and unordered batched (`POST /api/ingest/batch`, up to 10,000 points/request) endpoints writing to native MongoDB Time-Series collections (`~6.89 bytes/doc` compressed on disk).
- **No-Code React Flow Rule Canvas**: Drag-and-drop custom nodes for **Data Sources** (Turbine, Temperature, Custom Device), **Math Operations** (Threshold, Moving Average, Sum, Min, Max), and **Action Triggers** (SMS Alert, REST Webhook) with Undo/Redo, Auto-Layout, Draft-07 JSON Schema export, and pre-built templates.
- **Dynamic Server-Side RxJS Compiler**: Validates DAGs using Kahn's topological sort (`graphParser.js`), rejects cycles and orphan nodes cleanly, compiles shared multi-branch RxJS streams (`compileGraph.js`), and hot-activates/deactivates rules in memory (`ruleRunner.js`) with alert cooldown suppression.
- **Real-Time Wire Glow & Live Recharts Dashboard**: Authenticated, per-owner isolated WebSockets (`ws`) animate active `GlowEdge` connectors at 5 Hz (200 ms) and stream a 100-point rolling Recharts time-series chart (`LiveLineChart`, code-split via `React.lazy`) + `LiveStatCards` (`latest`/`min`/`max`/`avg`), with alert reference markers, pause/resume controls, and automatic HTTP polling fallback when offline.
- **SSRF Firewall & Delivery Audit Trail**: Blocks loopback, RFC 1918 private subnets, non-HTTP protocols, and cloud metadata endpoints (`169.254.169.254`) on both frontend validation and backend dispatch, recording 3-attempt exponential backoff retries in `DeliveryLog`.
- **CI, Docker & Cloud Ready**: Multi-stage non-root Docker Compose stack, fail-fast production startup checks, GitHub Actions CI (`backend`, `frontend`, `e2e`), `c8`/`vitest` coverage thresholds, and WCAG 2.1 AA Playwright + Axe browser verification.

---

## 🔄 How It Works

1. **Ingest Telemetry**: Devices, HTTP clients, or the built-in **Simulate Sensor** runner push timestamped readings (`deviceId`, `metric`, `value`) via `/api/ingest`, writing to MongoDB Time-Series storage and emitting each reading onto the in-memory RxJS `telemetryBus`.
2. **Design Visual Pipelines**: Engineers assemble rules on the React Flow canvas by wiring Data Source nodes into sliding-window Math Operations and Action Trigger nodes, with instant client-side validation in the Problems panel.
3. **Compile & Validate DAGs**: Clicking **Compile Check** or **Activate** posts the graph to Express, where Kahn's topological sort verifies acyclicity and compiles each branch into a shared `.pipe(share())` RxJS subscription.
4. **Stream Live Wire Glow**: While telemetry flows through active rules, `activityTracker` aggregates events at 5 Hz over WebSockets so the canvas animates active wires (`.glow-edge-hot`) and updates live metric badges on nodes.
5. **Dispatch Protected Alerts**: Threshold breaches record deduplicated `AlertEvent` records (respecting node cooldown windows) and execute mock SMS notifications or SSRF-verified webhook HTTP requests with retry telemetry logged to `DeliveryLog`.

---

## 📸 Screenshots

> [!NOTE]
> Placeholders below point to `docs/images/`. Capture and drop the matching PNG files into `docs/images/` (see [docs/screenshots-checklist.md](docs/screenshots-checklist.md) for capture steps) to render previews directly in GitHub.

| Preview | Target Path | Expected Visual Content |
| :--- | :--- | :--- |
| ![NexusFlow Landing Page hero and workflow overview](docs/images/01-landing-page.png) | `docs/images/01-landing-page.png` | Hero section, stack highlights, and navigation CTAs (`/`) |
| ![NexusFlow Visual Rule Canvas with Turbine Overheat Sentinel template loaded](docs/images/02-visual-rule-canvas.png) | `docs/images/02-visual-rule-canvas.png` | React Flow canvas, node palette, custom config nodes, and top toolbar (`/dashboard`) |
| ![NexusFlow Active Canvas showing live GlowEdge animation and LIVE node badges](docs/images/03-live-wire-glow.png) | `docs/images/03-live-wire-glow.png` | Active rule (`ACTIVE` badge) with animated cyan wires during live sensor streaming |
| ![NexusFlow Triggered Alerts and Webhook Deliveries drawers](docs/images/04-alerts-and-deliveries.png) | `docs/images/04-alerts-and-deliveries.png` | Alert history cards, cooldown status, and webhook retry/HTTP status `DeliveryLog` inspector |
| ![NexusFlow Compile Check success and cycle/SSRF validation diagnostics](docs/images/05-compile-validation.png) | `docs/images/05-compile-validation.png` | Problems panel and topological Compile Check output / blocked `169.254.169.254` validation state |

**Screenshots needed in `docs/images/`**:
- `docs/images/01-landing-page.png` — Landing page (`/`)
- `docs/images/02-visual-rule-canvas.png` — Dashboard with Turbine Overheat Sentinel template loaded (`/dashboard`)
- `docs/images/03-live-wire-glow.png` — Active graph with live glowing wires and updated metric values
- `docs/images/04-alerts-and-deliveries.png` — Triggered Alerts drawer and Outbound Deliveries inspector
- `docs/images/05-compile-validation.png` — Compile Check modal / Problems panel showing cycle & SSRF diagnostics

---

## 🌐 Live Demo & Cloud Deployment

> **Public Demo Sandbox (Deployable via [`render.yaml`](render.yaml))**:
> - **Frontend Workspace URL**: `<DEPLOYED_FRONTEND_URL>` *(set `VITE_API_URL` and `VITE_WS_URL` in host dashboard)*
> - **Backend API & Health Check**: `<DEPLOYED_BACKEND_URL>/api/health`
> - **Demo Credentials** (when `DEMO_MODE=true`): `demo@nexusflow.io` / `DemoUser2026!`
> - **Built-in Simulator**: Log in to `/dashboard` and click **Simulate Sensor** in the top bar to stream 60 seconds of live Turbine-01 telemetry, glowing wires, and alerts directly in the browser without CLI scripts.

See [**`docs/DEPLOYMENT.md`**](docs/DEPLOYMENT.md) for the step-by-step free-tier deployment walkthrough (MongoDB Atlas M0 + Render Web Service + Static Site) and [**`docs/ENVIRONMENT.md`**](docs/ENVIRONMENT.md) for the complete environment variable matrix.

---

## 🐳 One-Command Docker Quickstart

NexusFlow provides a fully containerized, production-hardened multi-container stack orchestrated via Docker Compose:
- **`mongo`**: Official MongoDB 7.0 with native Time-Series support and persistent volume.
- **`backend`**: Hardened Alpine multi-stage Node.js 20 container running as an unprivileged non-root user (`nexususer`).
- **`frontend`**: Multi-stage static Vite build served via an unprivileged Nginx reverse proxy routing `/api` and `/ws` to the backend.

### 1. Start the Complete Stack
```bash
cp .env.docker.example .env
docker compose up --build -d
```
- **Web UI**: Access the visual canvas at `http://localhost:3000` (served via Nginx port 8080).
- **Backend API**: Running at `http://localhost:5000` (Healthcheck: `http://localhost:5000/api/health`).
- **MongoDB**: Native Time-Series database accessible on `localhost:27017`.

### 2. Seed Demo Data & Execute Tests Inside Containers
```bash
# Seed the demo user (demo@nexusflow.io / DemoUser2026!) and 3 industrial templates:
docker compose exec backend node scripts/seedDemo.js

# Run the 11-step E2E smoke test inside the container:
docker compose exec backend npm run smoke

# Stream simulated turbine telemetry to observe live wire glow on canvas:
docker compose exec backend npm run mock
```

### 3. Stop the Stack
```bash
docker compose down
```

> [!NOTE]
> If running on Windows without Docker Desktop running, use the standard local development setup below or start the Docker Desktop service.

---

## ⚡ Architecture & Tech Stack

```mermaid
flowchart TD
  subgraph IoT_Layer ["IoT & Hardware Simulation Layer"]
    MockSensor["Mock Sensor (mockSensor.js)"]
    LoadTester["Load Test Runner (loadTest.js)"]
    Hardware["Hardware / Industrial Sensors"]
  end

  subgraph Ingestion_Layer ["Ingestion & Event Bus Layer (Port 5000)"]
    IngestAPI["Ingestion API (/api/ingest, /api/ingest/batch)"]
    AuthMW["JWT Auth & Security (apiKeyAuth)"]
    TelemetryBus["telemetryBus (RxJS Subject Singleton)"]
    QueryAPI["Telemetry Query & Stats (/api/telemetry, /stats)"]
  end

  subgraph Database_Layer ["MongoDB Atlas (Native Time-Series)"]
    TSColl[("telemetries (Time-Series Collection)\nBucket Span: 3600s | Granularity: seconds")]
    UserColl[("users (User Accounts)")]
    GraphColl[("rulegraphs (User Rule DAGs)")]
    AlertColl[("alertevents (Triggered Alert Log)")]
  end

  subgraph Compiler_Layer ["Logic Compiler & Rule Runner Engine (RxJS)"]
    GraphParser["graphParser.js\nDAG Validation & Kahn's Topological Sort"]
    NodeFactories["nodeFactories.js\nRxJS Operators (Filter, Scan, Share, Actions)"]
    PipelineAssembler["compileGraph.js\nMulti-Branch Stream Execution"]
    RuleRunner["ruleRunner.js\nActive Graph Registry & Cooldown Throttling"]
  end

  subgraph Frontend_Layer ["React 18 + Vite Frontend Application (Port 3000)"]
    Canvas["Visual React Flow Canvas (DAG Pipeline Builder)"]
    NodePalette["Node Library (Data Sources, Math Ops, Actions)"]
    PersistenceUI["Toolbar (Save to Server, Load Graph, Compile Check)"]
    AuthContext["Auth Context (JWT State & Session)"]
    TelemetryPanel["Live Telemetry & Ingestion Stats Panel"]
  end

  MockSensor -->|"POST /api/ingest"| IngestAPI
  LoadTester -->|"POST /api/ingest/batch (10k/batch)"| IngestAPI
  Hardware -.->|"HTTP REST / x-api-key"| IngestAPI

  IngestAPI -->|"insertMany (ordered: false)"| TSColl
  IngestAPI -->|"next(saved)"| TelemetryBus
  TelemetryBus -->|"Live Telemetry Stream"| Compiler_Layer

  Canvas -->|"Save / Update Graph"| GraphColl
  Canvas -->|"POST /api/graphs/:id/compile"| Compiler_Layer
  Compiler_Layer -->|"Topological Order & Validation"| Canvas
  AuthContext -->|"Bearer Token"| AuthMW
  AuthMW --> QueryAPI
  QueryAPI -->|"Aggregation Pipeline"| TSColl
  QueryAPI -->|"Auto-Refresh 5s"| TelemetryPanel
```

- **Backend**:
  - **Runtime**: Node.js (ES Modules)
  - **Framework**: Express.js
  - **Database**: MongoDB with verified native **Time-Series Collections** (`timeseries: { timeField: "timestamp", metaField: "metadata", granularity: "seconds" }`)
  - **ODM & Indexing**: Mongoose with compound indexing on `metadata.deviceId` and `timestamp`
  - **Reactive Stream Engine**: RxJS (`rxjs`) for DAG compilation, branching via `share()`, and pipeline operators (`filter`, `scan`, `map`, `tap`)
  - **Rule Runner**: In-memory active graph manager (`ruleRunner.js`) subscribing to `telemetryBus` with dynamic activation/deactivation and cooldown suppression
  - **Alert Logging**: Persistent alert event history (`AlertEvent.js`) with indexed queries and per-rule cooldown throttling
  - **Authentication**: JWT (`jsonwebtoken`) & password hashing with `bcryptjs`
  - **Validation**: Server-side DAG validation (Kahn's topological sort, cycle detection, orphan detection)
  - **Security**: Optional `x-api-key` ingestion gate via `INGEST_API_KEY`
  - **Real-Time Communication**: WebSockets (`ws`) with JWT authentication, origin checks, and per-owner/subscription isolation across telemetry, node activity, alerts, and deliveries
- **Frontend**:
  - **Framework**: React 18 + Vite
  - **Routing**: `react-router-dom` v7
  - **State & Auth**: React Context API (`AuthContext`) with persistent JWT sessions in `localStorage`
  - **Canvas & Flow Builder**: `@xyflow/react` (React Flow) with custom nodes, interactive controls, and DAG connection validation
  - **Live Charts & Telemetry**: Code-split Recharts (`LiveLineChart.jsx`, `LiveStatCards.jsx`) displaying a 100-point WebSocket window with rAF throttling and HTTP polling fallback
  - **Node Library**: Categorized palette (Data Sources, Math Operations, Action Triggers) with inline configuration editing
  - **Graph Persistence & Execution**: Graph Name toolbar, Save/Update to Server, Load Graph dropdown, Compile Check modal, Activate/Deactivate controls, and Status Badge (`draft` / `active`)
  - **Alerts, Deliveries & Graphs Drawers**: Live Alert Log drawer, Deliveries drawer, and "My Graphs" manager drawer (open, rename, delete)
  - **Testing**: Vitest for graph serialization, activity store, and telemetry window helpers (`serializeGraph.test.js`, `graphActivityStore.test.js`, `telemetryWindow.test.js`)
  - **HTTP Client**: Axios with automatic Bearer token interceptor
  - **Icons & Styling**: Lucide React + Cyberpunk/Industrial IoT Dark Navy Aesthetic

---

## 📁 Repository Structure

```
NexusFlow/
├── .gitignore                      # Git ignore rules for Node, Vite, logs & env
├── README.md                       # Comprehensive documentation & roadmap
├── docs/                           # Project documentation & audit reports
│   ├── SUBMISSION_WEEK1-2.md       # Official Weeks 1 & 2 milestone submission package
│   ├── PR_DESCRIPTION.md           # Comprehensive ready-to-paste Pull Request description
│   ├── PROJECT_EXPLAINED.md        # Beginner guide, architecture, data flow & 20 review Q&As
│   ├── graph.schema.json           # JSON Schema (Draft-07) for React Flow DAG serialization
│   ├── graph-serialization-proof.md# Topology & serialization verification report
│   ├── ingestion-audit.md          # Ingestion velocity & Time-Series storage compression audit
│   ├── mid-project-review-checklist.md # 10-point deliverables verification & defense guide
│   ├── screenshots-checklist.md    # 12-item presentation screenshot checklist
│   ├── mid-review-feedback.md      # Review feedback log & action items
│   ├── backlog.md                  # Prioritized post-review technical backlog
│   ├── week3-plan.md               # Week 3 WebSocket & live canvas architecture plan
│   ├── week1-ingestion-report.md   # Benchmarks (10k+ writes/sec, 7 bytes/doc audit)
│   └── week1-summary.md            # Week 1 summary, screenshot checklist & transition
├── backend/                        # Node.js + Express backend service
│   ├── .env.example                # Example environment configuration (PORT, MONGO_URI, JWT, INGEST_API_KEY)
│   ├── package.json                # Backend dependencies and scripts
│   ├── server.js                   # Server bootstrap with HTTP, WebSocket & graceful shutdown
│   ├── tests/
│   │   ├── compiler.test.js        # Unit test suite for RxJS logic compiler (6/6 passing)
│   │   └── ruleRunner.test.js      # Unit test suite for active rule execution & cooldowns (6/6 passing)
│   ├── scripts/
│   │   ├── auditIngestionWithRule.js# Comparative ingestion benchmark with active rule evaluation
│   │   ├── loadTest.js             # High-throughput batched ingestion load test runner
│   │   ├── mockSensor.js           # Simulated IoT turbine sensor generator
│   │   ├── storageStats.js         # Time-series storage footprint inspector ($collStats)
│   │   ├── testAuth.js             # Automated auth test suite
│   │   ├── testIngest.js           # Automated ingestion and query test suite
│   │   ├── testWeek2Compiler.js    # Automated graph persistence & compiler integration suite (14/14 passing)
│   │   └── validateGraphProof.js   # Script verifying schema & topological compile of complex proof DAG
│   └── src/
│       ├── app.js                  # Express application setup and routing
│       ├── compiler/               # RxJS Logic Compiler & Rule Runner Engine
│       │   ├── telemetryBus.js      # Singleton RxJS Subject event highway
│       │   ├── graphParser.js       # DAG validator, cycle detector & Kahn's topological sort
│       │   ├── nodeFactories.js     # RxJS operators (Filter, Scan, Share, Actions with Cooldown)
│       │   ├── compileGraph.js      # Pipeline wiring with multi-branching (.pipe(share()))
│       │   └── ruleRunner.js        # Active graph manager (activate, deactivate, stopAll, cooldown)
│       ├── config/
│       │   └── db.js               # MongoDB connection lifecycle & time-series startup verification
│       ├── controllers/
│       │   ├── alert.controller.js # Alert event query handler (/api/alerts)
│       │   ├── auth.controller.js  # Register, Login, and Me profile handlers
│       │   ├── ingest.controller.js# Ingest, query & stats aggregation handlers (non-blocking bus push)
│       │   └── graph.controller.js # Protected graph CRUD, compile, activate & deactivate handlers
│       ├── middleware/
│       │   ├── apiKeyAuth.js       # Optional x-api-key header ingestion verification
│       │   ├── auth.js             # JWT verification & req.user attachment
│       │   └── errorHandler.js     # Centralized error handler & 404 handler
│       ├── models/
│       │   ├── AlertEvent.js       # Triggered rule alert event schema with indexes
│       │   ├── Telemetry.js        # MongoDB Time-Series Mongoose schema with compound indexes
│       │   ├── User.js             # User account schema with password hashing
│       │   └── RuleGraph.js        # Rule graph schema for React Flow DAG persistence
│       └── routes/
│           ├── alert.routes.js     # Protected alert query routes (/api/alerts)
│           ├── auth.routes.js      # Auth endpoints (/register, /login, /me)
│           ├── ingest.routes.js    # Ingestion & protected telemetry endpoints
│           └── graph.routes.js     # Protected rule graph CRUD, compile, activate & deactivate endpoints
└── frontend/                       # React + Vite frontend client
    ├── .env.example                # Example frontend environment variables
    ├── index.html                  # HTML entry point
    ├── package.json                # Frontend dependencies and scripts (vitest)
    ├── vite.config.js              # Vite bundler configuration & backend proxy
    └── src/
        ├── main.jsx                # React DOM mount point
        ├── App.jsx                 # App router with protected & public routes
        ├── index.css               # Styling for landing, auth, canvas toolbar, nodes, drawers & dashboard
        ├── api/
        │   ├── client.js           # Axios client with Bearer token interceptor
        │   └── graphs.js           # Graph CRUD, activation, deactivation & alert fetching service
        ├── context/
        │   └── AuthContext.jsx     # Global authentication provider & hook
        ├── utils/
        │   ├── serializeGraph.js   # Graph JSON serializer and topology validator (DAG / orphans)
        │   └── serializeGraph.test.js # Vitest test suite for 15-node DAG serialization & validation
        ├── components/
        │   ├── Navbar.jsx          # Public navigation bar with auth CTA
        │   ├── Footer.jsx          # Platform footer with links & status
        │   ├── ProtectedRoute.jsx  # Route guard redirecting to /login
        │   ├── Canvas.jsx          # Interactive React Flow workspace with status badge & activate controls
        │   ├── Sidebar.jsx         # Draggable categorized node palette (Data Sources, Math, Actions)
        │   └── nodes/
        │       ├── nodeRegistry.js       # Central node type map, categories & default configs
        │       ├── DataSourceNode.jsx    # Custom node (Turbine, Temperature, Custom Device)
        │       ├── MathOperationNode.jsx # Custom node (Threshold, Moving Average, Sum, Min, Max)
        │       └── ActionTriggerNode.jsx # Custom node (SMS Alert, REST Webhook)
        └── pages/
            ├── Landing.jsx         # Marketing landing page (Hero, Features, Steps)
            ├── Register.jsx        # Engineer signup page with form validation
            ├── Login.jsx           # Engineer signin page with JWT authentication
            └── Dashboard.jsx       # Protected IoT rule canvas, live alerts drawer & graph manager drawer
```

---

## 🔐 Environment Variables

### Backend (`/backend/.env`)
```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/nexusflow # or MongoDB Atlas Replica Set URI
JWT_SECRET=your_jwt_secret_key_production_random_string_2026
JWT_EXPIRES_IN=7d

# Optional: Data retention TTL in days for native Time-Series collection (default unset / 0 = disabled)
TELEMETRY_RETENTION_DAYS=

# Optional: Rate limiting controls (defaults: auth 30/15m, api 1000/15m, ingest unlimited)
AUTH_RATE_LIMIT=30
API_RATE_LIMIT=1000
INGEST_RATE_LIMIT=

# Optional: Set INGEST_API_KEY to enforce x-api-key header on /api/ingest routes. Leave blank for open IoT ingest.
INGEST_API_KEY=
```

### Frontend (`/frontend/.env`)
```env
VITE_API_URL=http://localhost:5000
```

---

## 🚀 Setup & Execution Guide (2 Terminals)

### 1. Initial Setup & Dependencies
```powershell
# In backend:
cd backend
copy .env.example .env
# Set MONGO_URI in backend/.env to your MongoDB Atlas connection string or local MongoDB instance
npm install
node scripts/seedDemo.js

# In frontend:
cd ../frontend
copy .env.example .env
npm install
```

### 2. Start Services
**Terminal 1 — Start Backend Server**:
```powershell
cd backend
npm run dev
```
*(Runs on `http://localhost:5000`)*

**Terminal 2 — Start Frontend Application**:
```powershell
cd frontend
npm run dev
```
*(Runs on `http://localhost:3000`)*

### 3. Quick Verification Suite
```powershell
cd backend; npm test       # 41 backend tests (100% pass)
cd backend; npm run smoke  # 11-step E2E smoke test (100% pass)
cd frontend; npm test      # 7 Vitest serialization tests (100% pass)
cd frontend; npm run build # Production asset bundle check
```

---

## 🛠️ NPM Scripts Reference

### Root Workspace Scripts (`/`)
| Script | Command | Purpose |
| :--- | :--- | :--- |
| `npm run e2e` | `npm --prefix e2e test` | Runs full headless Chromium Playwright E2E + Axe accessibility suite |
| `npm run docker:up` | `docker compose up --build -d` | Builds and starts MongoDB, backend, and Nginx frontend containers |
| `npm run docker:down` | `docker compose down` | Stops Docker Compose services |
| `npm run docker:logs` | `docker compose logs -f` | Streams live container logs |
| `npm run docker:seed` | `docker compose exec backend node scripts/seedDemo.js` | Seeds demo user & templates inside running backend container |
| `npm run docker:smoke` | `docker compose exec backend npm run smoke` | Runs smoke test inside running backend container |
| `npm run docker:mock` | `docker compose exec backend npm run mock` | Runs mock telemetry generator inside running backend container |

### Backend Scripts (`/backend`)
| Script | Command | Purpose |
| :--- | :--- | :--- |
| `npm run dev` | `nodemon server.js` | Starts backend development server with auto-reload |
| `npm start` | `node server.js` | Starts backend production server |
| `npm run seed:demo` | `node scripts/seedDemo.js` | Idempotently provisions `demo@nexusflow.io` and 3 pre-built industrial templates |
| `npm run reset:demo` | `node scripts/resetDemo.js` | Resets/cleans demo sandbox data |
| `npm test` | Integration + unit test chain | Runs auth/ingest/graph integration suites + all Node built-in unit test files |
| `npm run test:unit` | `node --test tests/*.test.js` | Runs pure backend unit tests without requiring a running HTTP server |
| `npm run test:coverage` | `c8 --include="src/**" ... npm run test:unit` | Enforces backend unit coverage thresholds (`lines >= 65%`, `functions >= 60%`, `branches >= 60%`) |
| `npm run test:production` | `node --test tests/production.test.js` | Verifies production env validation, CORS/WS origin checks & error masking |
| `npm run test:compiler` | `node --test tests/compiler.test.js` | Unit tests for RxJS logic compiler (valid, cycles, orphans, thresholds, MA, branches) |
| `npm run test:runner` | `node --test tests/ruleRunner.test.js` | Unit tests for active rule execution, alert creation, cooldown suppression & error isolation |
| `npm run test:hardening` | `node --test tests/hardening.test.js` | Unit tests for rate limiting, malformed JSON format `{ error, details }`, request ID & graceful `stopAll` |
| `npm run test:actions` | `node --test tests/actionDispatcher.test.js` | Unit tests for SSRF URL blocker, webhook retries & mock SMS dispatcher |
| `npm run test:activity` | `node --test tests/activityTracker.test.js` | Unit tests for 5 Hz throttled node/edge WebSocket telemetry broadcasting |
| `npm run test:auth` | `node scripts/testAuth.js` | Validates registration, login, JWT token, and profile routes against running server |
| `npm run test:ingest` | `node scripts/testIngest.js` | Validates single/batch ingestion, caps, error handling & stats against running server |
| `npm run test:graph` | `node scripts/testWeek2Compiler.js` | Full integration test for graph CRUD, cycle rejection, compilation, activation, alert logging & deactivation |
| `npm run smoke` | `node scripts/e2eSmoke.js` | End-to-end automated smoke test against running server (11/11 checks) |
| `npm run lint` | `eslint src/ tests/ scripts/` | Code quality linter checking for unused vars and syntax issues |
| `npm run format` | `prettier --write ...` | Automatic code formatter across backend JavaScript files |
| `npm run mock` | `node scripts/mockSensor.js` | Generates simulated turbine temperature telemetry every 1,000ms |
| `npm run loadtest` | `node scripts/loadTest.js` | Stress tests ingestion velocity (supports `--duration`, `--batch-size`, `--warmup`) |
| `npm run storage:stats` | `node scripts/storageStats.js` | Inspects MongoDB Time-Series storage size and bytes/record |

### Frontend Scripts (`/frontend`)
| Script | Command | Purpose |
| :--- | :--- | :--- |
| `npm run dev` | `vite` | Starts Vite React development server on port 3000 |
| `npm run build` | `vite build` | Compiles production assets into `dist/` with `React.lazy` chunk splitting |
| `npm run preview` | `vite preview` | Previews production build locally |
| `npm run lint` | `eslint src/` | Code quality linter for React and JSX files |
| `npm run format` | `prettier --write ...` | Automatic code formatter for frontend React and CSS assets |
| `npm test` | `vitest run` | Runs Vitest unit test suite for graph serialization, SSRF validation & schema compliance |
| `npm run test:coverage` | `vitest run --coverage` | Runs Vitest with V8 coverage thresholds (`lines/statements/functions/branches >= 70%`) |

### End-to-End Browser Suite (`/e2e`)
| Script | Command | Purpose |
| :--- | :--- | :--- |
| `npm test` | `playwright test` | Runs 9 E2E user journeys + 4 WCAG 2.1 AA `@axe-core/playwright` audits in headless Chromium |
| `npm run test:headed` | `playwright test --headed` | Runs Playwright tests in a visible Chromium window |
| `npm run report` | `playwright show-report` | Opens the generated Playwright HTML report |

---

## 🧪 Testing, Coverage & Accessibility

NexusFlow validates quality across four automated layers in CI (`.github/workflows/ci.yml`):

1. **Backend Unit & Coverage (`backend/`)**:
   - `npm run test:coverage` runs `c8` over `npm run test:unit` (53 tests across 8 test files, including `tests/wsIsolation.test.js`) with minimum thresholds (`65%` lines, `60%` functions, `60%` branches).
2. **Backend HTTP Integration & Smoke (`backend/`)**:
   - With MongoDB and `npm start` running, `npm test` executes `testAuth.js`, `testIngest.js`, and `testWeek2Compiler.js` alongside unit suites; `npm run smoke` verifies 11 core end-to-end API & WS paths.
3. **Frontend Unit, Coverage & Build (`frontend/`)**:
   - `npm run test:coverage` runs Vitest with `@vitest/coverage-v8` (`20` tests across 3 files: serialization, activity store, and rolling telemetry window) enforcing `>= 70%` lines, statements, functions, and branches; `npm run build` verifies route and chart (`LiveLineChart`) `React.lazy` production chunking.
4. **Browser E2E & WCAG 2.1 AA Accessibility (`e2e/`)**:
   - `npm run e2e` from the repository root launches the backend and Vite preview/dev servers against test configuration, seeds demo data via `backend/scripts/seedDemo.js`, and executes 9 Playwright user journeys plus 4 `@axe-core/playwright` audits (`/`, `/login`, `/register`, `/dashboard`) checking zero `serious` or `critical` violations.
   - See [docs/quality-report.md](docs/quality-report.md) for measured `v1.0.0` coverage, accessibility fixes, bundle-splitting metrics, and CI notes.

---

## 📡 REST API & WebSocket Reference

### Authentication Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register new user account (hashes password, rejects duplicate email with 409) |
| `POST` | `/api/auth/login` | Public | Authenticate user credentials & issue JWT token |
| `GET` | `/api/auth/me` | **Bearer Token** | Retrieve currently authenticated user profile |

### Telemetry & Ingestion Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Service health status & DB connectivity |
| `POST` | `/api/ingest` | Public (IoT) | Ingest single telemetry reading, save to Time-Series & non-blocking push to `telemetryBus` |
| `POST` | `/api/ingest/batch` | Public (IoT) | High-throughput batch ingestion (`ordered: false`, max 10,000) & non-blocking push to `telemetryBus` |
| `GET` | `/api/telemetry` | **Bearer Token** | Query recent readings (deviceId, sensorType, from, to, limit 1-1000) |
| `GET` | `/api/telemetry/stats` | **Bearer Token** | Aggregation pipeline returning count, min, max, avg over N minutes |
| `WS` | `ws://localhost:5000` | Public | Real-time WebSocket event stream |

### Rule Graph Persistence & Activation Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/graphs` | **Bearer Token** | Save new rule graph (validates DAG, rejects cycles/orphans) |
| `GET` | `/api/graphs` | **Bearer Token** | List all rule graphs owned by the authenticated user |
| `GET` | `/api/graphs/active` | **Bearer Token** | List all currently executing rule graphs for the authenticated user |
| `GET` | `/api/graphs/:id` | **Bearer Token** | Retrieve a specific rule graph by ID |
| `PUT` | `/api/graphs/:id` | **Bearer Token** | Update rule graph name, description, or JSON topology |
| `DELETE` | `/api/graphs/:id` | **Bearer Token** | Delete a saved rule graph (automatically stops active subscription if running) |
| `POST` | `/api/graphs/:id/compile`| **Bearer Token** | Dry-run compile saved graph into executable RxJS streams |
| `POST` | `/api/graphs/compile` | **Bearer Token** | Dry-run compile current unsaved canvas graph payload |
| `POST` | `/api/graphs/:id/activate` | **Bearer Token** | Compile and execute graph against `telemetryBus`, set status `"active"` |
| `POST` | `/api/graphs/:id/deactivate` | **Bearer Token** | Unsubscribe and stop active rule graph, set status `"draft"` |

### Alert Event & Delivery Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/alerts` | **Bearer Token** | Retrieve triggered alert event history (supports `?graphId=<id>&limit=<n>`, default limit 50, max 200) |
| `GET` | `/api/deliveries` | **Bearer Token** | Retrieve outbound action delivery audit logs with retry attempts and status |
| `POST` | `/api/actions/test` | **Bearer Token** | Diagnostic action dispatch tester with instant SSRF protection rejection |

> [!NOTE]
> **Server Startup Behavior**: On server startup, graphs are preserved in MongoDB with their status (`draft` or `active`), but they are **not auto-activated** into memory automatically. They can be dynamically activated on-demand via the canvas UI or the `POST /api/graphs/:id/activate` endpoint.
>
> **Alert Cooldown Throttling**: Action Trigger nodes support configurable `cooldownSeconds` (default: 10s). When a sensor reading continuously breaches a threshold, an alert is persisted immediately upon the initial breach, but subsequent alerts are throttled until the cooldown window expires to prevent alert fatigue.

---

## 🎬 Demo Account & Mid-Project Review Walkthrough

For evaluating NexusFlow or presenting the live system, use the pre-built idempotent seeder:

```powershell
# 1. Seed demo user & 3 industrial rule templates into MongoDB Atlas
cd backend
node scripts/seedDemo.js

# 2. Start services (2 terminals)
# Terminal 1: cd backend; npm run dev
# Terminal 2: cd frontend; npm run dev
```

### Review Demo Credentials:
| Field | Value |
| :--- | :--- |
| **Login URL** | `http://localhost:3000/login` |
| **Email** | `demo@nexusflow.io` |
| **Password** | `DemoUser2026!` |
| **Security Scope** | *Demo Account — Non-Production* |

- 📄 **8-Minute Demo Script**: See [**`scripts/demo.md`**](scripts/demo.md) for step-by-step presentation actions.
- 📋 **Evaluation Checklist**: See [**`docs/mid-project-review-checklist.md`**](docs/mid-project-review-checklist.md) for criteria mapping and defense Q&A.

---

## 🗺️ 4-Week Implementation Roadmap

### **Week 1: Core Foundation & Telemetry Ingestion**
- [x] **Time-Series Ingestion Architecture (Complete & Audited)**
  - Native MongoDB Time-Series collection verified on startup (`timeField: "timestamp"`, `metaField: "metadata"`, `granularity: "seconds"`).
  - High-performance compound indexes on `{ 'metadata.deviceId': 1, timestamp: -1 }`.
  - Express ingestion REST APIs (`/api/health`, `/api/ingest`, `/api/ingest/batch`, `/api/telemetry`, `/api/telemetry/stats`).
  - Cap batch ingestion at 10,000 documents with un-ordered bulk writes.
  - JWT authentication flow (`/register`, `/login`, `/me`) and protected query endpoints.
  - Load test runner achieving **10,172 writes/sec** (`scripts/loadTest.js`).
  - Storage footprint inspector demonstrating **7.05 bytes/doc** (`scripts/storageStats.js`).
  - Interactive React Flow canvas with custom nodes, toolbar, and portable graph JSON serialization.

### **Week 2: Logic Compiler, Rule Runner & Mid-Project Review**
- [x] **Logic Compiler Foundation (RxJS)**:
  - Installed `rxjs` and built `backend/src/compiler/`.
  - `telemetryBus.js`: Singleton RxJS `Subject` receiving every ingested reading.
  - `graphParser.js`: Server-side DAG validation, cycle detection, orphan detection, and Kahn's topological sort.
  - `nodeFactories.js`: Stream operators for Data Sources, Math Operations (Threshold, Moving Average, Sum, Min, Max), and Action Trigger sinks.
  - `compileGraph.js`: Pipeline assembler supporting branching via `.pipe(share())` with lifecycle controller (`start`, `stop`, `metadata`).
  - Unit test suite (`tests/compiler.test.js`) verifying valid compilation, cycle rejection, orphan rejection, threshold triggers, moving averages, and independent branching (6/6 passing).
- [x] **Graph Persistence & Dry-Run Compiler API**:
  - `RuleGraph` Mongoose model scoped to authenticated user with status (`draft` \| `active`).
  - Scoped CRUD routes (`POST /api/graphs`, `GET /api/graphs`, `GET /api/graphs/:id`, `PUT /api/graphs/:id`, `DELETE /api/graphs/:id`).
  - Dry-run compilation endpoints (`POST /api/graphs/:id/compile` and `POST /api/graphs/compile`).
  - Integration test suite (`scripts/testWeek2Compiler.js`) passing all 14 tests.
- [x] **Rule Runner Engine & Dynamic Activation**:
  - `ruleRunner.js`: In-memory active graph manager (`activate`, `deactivate`, `listActive`, `stopAll`).
  - Subscribes dynamically to `telemetryBus` with non-blocking error isolation during ingestion.
  - Endpoints: `POST /api/graphs/:id/activate`, `POST /api/graphs/:id/deactivate`, `GET /api/graphs/active`.
  - Auto-deactivation on graph deletion and graceful shutdown hook on `SIGTERM` / `SIGINT`.
  - Unit test suite (`tests/ruleRunner.test.js`) passing all 6 tests.
- [x] **Alert Event Persistence & Cooldown Suppression**:
  - `AlertEvent` Mongoose model (`graphId`, `owner`, `ruleName`, `actionType`, `target`, `reading`, `message`, `triggeredAt`) with compound index on `{ owner: 1, triggeredAt: -1 }`.
  - Configurable `cooldownSeconds` (default: 10s) to suppress duplicate alert floods during sustained breaches.
  - Protected API: `GET /api/alerts?graphId=&limit=`.
- [x] **Node Library & Interactive Canvas Controls**:
  - Categorized palette (Data Sources, Math Operations, Action Triggers) with inline configuration editing.
  - Canvas toolbar: Status badge (`draft` / `active`), dynamic **Activate / Deactivate** button, Save to Server, Load Graph, and Compile Check modal.
  - Dashboard Drawers: **Live Alerts Drawer** (polling `/api/alerts` every 5s with loading, empty, and alert state chips) and **My Graphs Drawer** (open, rename, delete with confirmation).
- [x] **Mid-Project Review Evidence & Performance Audit**:
  - **Graph Serialization Proof**: Draft-07 JSON Schema (`docs/graph.schema.json`), 7-test Vitest suite (`frontend/src/utils/serializeGraph.test.js`) verifying 15-node DAG serialization, and verification report (`docs/graph-serialization-proof.md`).
  - **Ingestion Audit**: Storage stats (323k+ docs, 6.56 bytes/doc, ~94.5% compression) and comparative benchmark with active rule (`backend/scripts/auditIngestionWithRule.js`, `docs/ingestion-audit.md`).
- [x] **Ingestion Performance & Storage Efficiency**:
  - Compound index streamlining: removed redundant single-field indexes, cutting index write amplification in half.
  - Lean batch insert path with `ordered: false` and `lean: true`.
  - Added warmup phase and `p50`/`p95` latency calculation to `loadTest.js`.
  - Storage stats: **913,874 documents** stored in **5.19 bytes/doc on disk** (**95.7% storage space reduction**).
  - High-throughput concurrent load test throughput: **18,638 writes/sec** (peak **22,570 writes/sec**, 0 failures).
  - Optional data retention setting: `TELEMETRY_RETENTION_DAYS` (TTL).
- [x] **Backend Hardening & Security**:
  - Helmet security headers, rate limiting (`authLimiter`, `apiLimiter`, `ingestLimiter`), 10MB payload size limits.
  - Request ID tracing middleware (`X-Request-Id` and duration logging).
  - Consistent JSON error response format `{ error, details }`.
  - Graceful shutdown handling `SIGTERM`/`SIGINT` closing active rules, WebSockets, HTTP, and MongoDB cleanly.
  - Test suite (`tests/hardening.test.js`) passing 5/5 tests.
- [x] **Canvas Usability & Live Problem Detection**:
  - Undo/Redo (`Ctrl+Z`, `Ctrl+Y`) with 25-step history stack.
  - Node duplication (`Ctrl+D`), multi-select delete (`Delete`/`Backspace`).
  - Topological auto-layout arranging nodes left-to-right by dependency depth.
  - 3 pre-built industrial templates (Turbine Overheat, Two-Sensor Branching, 15-node Complex DAG).
  - Live collapsible Problems drawer and red outline/badge highlights on incomplete nodes.
  - Keyboard shortcuts cheat sheet popover (`?`).
- [x] **Day 4 Stabilization & Review Package**:
  - Automated E2E smoke test script (`backend/scripts/e2eSmoke.js`, `npm run smoke`) verifying 11 execution steps.
  - ESLint and Prettier configurations for backend and frontend (`npm run lint`, `npm run format`).
  - Frontend chunk splitting in `vite.config.js` eliminating bundle warnings.
  - Mobile/laptop responsive layout and focus-visible keyboard accessibility styling in `index.css`.
  - Axios 401 session expiration interceptor with automatic redirect and user feedback.
  - Presentation screenshots checklist (`docs/screenshots-checklist.md`).
  - Release tag marker: `week2-mid-review`.
  - Official Weeks 1 & 2 Submission Package: [**`docs/SUBMISSION_WEEK1-2.md`**](docs/SUBMISSION_WEEK1-2.md).

---

## 📊 Milestone Status Table

| Milestone | Deliverables | Status |
| :--- | :--- | :---: |
| **Week 1** | Native MongoDB Time-Series ingestion, REST APIs, React Flow canvas scaffolding, JWT auth, load test | **DONE** |
| **Week 2** | RxJS Logic Compiler, Rule Runner engine, alert cooldowns, canvas UX, demo seeder, audit evidence, E2E smoke test | **DONE (SUBMITTED: [Package](docs/SUBMISSION_WEEK1-2.md), TAG: `week2-mid-review`)** |
| **Week 3** | WebSocket live telemetry streaming, zero-cost watcher check, dynamic throughput monitoring | **DONE** |
| **Week 4** | SSRF firewall protection, outbound webhook retries with backoff, delivery audit logs, live wire glow (`GlowEdge`), node activity feedback, and final evaluation package | **DONE (FINAL REPORT: [Report](docs/FINAL_REPORT.md), TAG: `week4-final`)** |
| **`v1.0.1` Final** | Live Recharts dashboard (`LiveLineChart` + `LiveStatCards`), authenticated per-user WebSocket isolation (`SEC-01`), DNS-level + redirect SSRF re-checks (`SEC-02`), webhook URL secret masking (`SEC-03`), cross-user `/api/deliveries` isolation (`SEC-04`), clean `npm ci` + dual E2E verification | **DONE (TAG: `v1.0.1`)** |

---

### **Week 3: Live Telemetry Streaming & Real-Time Canvas Feedback (Complete)**
- [x] **WebSocket Telemetry Stream**: Connect incoming sensor telemetry to active browser WebSockets with JWT token auth.
- [x] **Real-Time Watcher Registry**: Subscriptions tracked per user and graph; zero-cost short-circuit when no client is watching.
- [x] **Activity Throttler**: Aggregated 5Hz (200ms) event tap preventing socket flood.

### **Week 4: Webhooks, Wire Glow & Production Polish (Complete)**
- [x] **SSRF Firewall Protection**: `actionDispatcher.isSafeUrl()` blocks loopback, private RFC 1918 subnets, and cloud metadata (169.254.169.254).
- [x] **Outbound Action Webhooks & Retries**: Automated dispatch with exponential backoff (3 attempts) and mock SMS gateway.
- [x] **Delivery Audit Trail**: `DeliveryLog` schema recording execution times, HTTP status, and attempt breakdowns.
- [x] **Interactive Deliveries Drawer**: Slide-out drawer with status filters, payload inspector, and SSRF diagnostic tool.
- [x] **Visual Canvas Wire Glow**: Custom `GlowEdge` with particle overlay, glowing animated strokes, and throughput thickness.
- [x] **Node Activity & Feedback**: Pulsing LIVE dots on data sources, live computed values on math nodes, and flashing rose rings on fired actions.
- [x] **Accessibility & Usability**: Full support for `prefers-reduced-motion`, status strip with live throughput & legend, and dismissible onboarding hints.
- [x] **Comprehensive Test Suites**: Vitest and Node test suites covering action dispatchers, activity trackers, and client activity stores.
