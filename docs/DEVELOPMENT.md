# NexusFlow: Developer Guide & Extension Manual

> **Document**: Developer Onboarding & Architecture Manual  
> **Project**: NexusFlow — Visual IoT Telemetry & Rule Engine  
> **Audience**: Contributors, New Engineers, and Maintainers  
> **Last Updated**: 30 November 2026 (Post-Review Hardening)

---

## 1. Repository Structure & Folder Map

```
NexusFlow/
├── .github/
│   └── workflows/
│       └── ci.yml               # GitHub Actions CI (lint, unit tests, MongoDB service, build)
├── backend/
│   ├── Dockerfile               # Hardened multi-stage Node 20 Alpine container (non-root)
│   ├── .dockerignore            # Build context exclusions
│   ├── .env.example             # Template for local environment variables
│   ├── package.json             # Backend dependencies, test runners, and dev scripts
│   ├── server.js                # Express app entry, HTTP server, and WebSocket server setup
│   ├── src/
│   │   ├── app.js               # Express application initialization & middleware stack
│   │   ├── compiler/            # Visual DAG logic compiler & reactive runtime
│   │   │   ├── compileGraph.js  # Compiles React Flow DAG into live RxJS streams
│   │   │   ├── graphParser.js   # Kahn's algorithm topological sort & cycle detection
│   │   │   ├── nodeFactories.js # RxJS operator factories (filter, scan, moving average)
│   │   │   ├── ruleRunner.js    # In-memory execution manager (activate, deactivate, stopAll)
│   │   │   └── telemetryBus.js  # Singleton RxJS Subject multicasting incoming telemetry
│   │   ├── config/              # MongoDB connection & index bootstrapping
│   │   ├── controllers/         # Ingest, auth, graph CRUD, alerts, and delivery controllers
│   │   ├── middleware/          # JWT auth, API key verification, rate limiters, request ID
│   │   ├── models/              # Mongoose schemas: User, RuleGraph, AlertEvent, DeliveryLog, Telemetry
│   │   ├── routes/              # Express API route declarations
│   │   └── services/
│   │       ├── actionDispatcher.js # Webhook dispatcher, SSRF firewall, retries, and SMS
│   │       └── activityTracker.js  # Throttled 5Hz node execution metrics broadcaster
│   ├── tests/                   # Pure unit test suites (node --test)
│   └── scripts/                 # Standalone utilities: seedDemo, loadTest, wsLoadTest, e2eSmoke
├── frontend/
│   ├── Dockerfile               # Multi-stage Vite build -> Nginx unprivileged container
│   ├── nginx.conf               # Reverse proxy routing /api and /ws to backend container
│   ├── .dockerignore            # Build context exclusions
│   ├── .env.example             # Frontend environment template
│   ├── package.json             # Frontend dependencies, Vite, React Flow, and Vitest
│   ├── vite.config.js           # Vite bundler configuration
│   └── src/
│       ├── api/                 # Axios HTTP client configured with auth interceptors
│       ├── components/          # Canvas, Navbar, Footer, Sidebar, DeliveriesPanel, ErrorBoundary
│       │   ├── edges/           # Custom React Flow GlowEdge with animated dash flow
│       │   └── nodes/           # Custom React Flow UI nodes & nodeRegistry
│       ├── context/             # AuthContext managing user sessions and JWT persistence
│       ├── hooks/               # useGraphActivity custom hook for live WebSocket streaming
│       ├── pages/               # Landing, Login, Register, Dashboard, and NotFound pages
│       └── utils/               # Serialization, JSON Schema validation, and graph templates
├── docs/                        # Architecture guides, audit reports, and benchmarks
├── docker-compose.yml           # Production-ready composition (mongo 7, backend, frontend)
├── .env.docker.example          # Environment template for docker compose
├── CHANGELOG.md                 # Complete release history across Weeks 1-4 and hardening
└── README.md                    # Project overview, architecture diagrams, and quickstart
```

---

## 2. Local Development Setup

### Prerequisites
- **Node.js**: Version 20 LTS (`v20.x`) or newer
- **npm**: Version 10 or newer
- **MongoDB**: Version 6.0+ (requires native Time-Series collection support) or MongoDB Atlas URI

### Quickstart Steps
1. **Clone and Configure**:
   ```bash
   git clone https://github.com/nandini05-git/NexusFlow-Visual-IoT-Telemetry-Rule-Engine.git
   cd NexusFlow
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```

2. **Install Dependencies**:
   ```bash
   cd backend && npm install
   cd ../frontend && npm install
   ```

3. **Seed Demonstration Data**:
   ```bash
   cd backend
   node scripts/seedDemo.js
   ```
   *Creates demo user (`demo@nexusflow.io` / `DemoUser2026!`) and provisions 3 industrial templates.*

4. **Start Development Servers**:
   - Backend terminal: `cd backend && npm run dev` (Runs on `http://localhost:5000`)
   - Frontend terminal: `cd frontend && npm run dev` (Runs on `http://localhost:3000`)

---

## 3. Testing Commands & CI Strategy

| Test Suite | Scope | Command |
| :--- | :--- | :--- |
| **Backend Unit Tests** | Pure unit tests (compiler, runner, hardening, SSRF, activity) | `cd backend && npm run test:unit` |
| **Backend Route Tests** | Integration tests against running server (auth, ingest, graph) | `cd backend && npm test` |
| **E2E Smoke Test** | Full 11-step lifecycle verification against running server | `cd backend && npm run smoke` |
| **Frontend Tests** | Vitest unit tests (serialization, schema compliance, activity store) | `cd frontend && npm test` |
| **Frontend Build** | Production Vite bundle compilation | `cd frontend && npm run build` |
| **Code Linting** | ESLint check across all code and scripts | `npm run lint` (in backend & frontend) |
| **Code Formatting** | Prettier auto-formatting | `npm run format` (in backend & frontend) |
| **Ingestion Load Test** | Multi-threaded HTTP load benchmark | `cd backend && npm run loadtest` |
| **Storage Audit** | Analyzes MongoDB columnar time-series compaction | `cd backend && npm run storage:stats` |

---

## 4. How to Add a New Node Type (End-to-End)

Adding a new processing node to NexusFlow requires updating both the visual frontend canvas and the backend reactive compiler. Follow these 6 steps:

### Step 1: Create the Frontend React Component
Create `frontend/src/components/nodes/MyNewNode.jsx`. Follow the pattern established in `MathOperationNode.jsx`:
```jsx
import React, { useState } from 'react';
import { Handle, Position, useReactFlow } from '@xyflow/react';
import { Zap } from 'lucide-react';

export default function MyNewNode({ id, data, isConnectable }) {
  const { updateNodeData } = useReactFlow();
  const [param, setParam] = useState(data.param || 10);

  const handleChange = (e) => {
    const val = Number(e.target.value);
    setParam(val);
    updateNodeData(id, { param: val });
  };

  return (
    <div className="bg-slate-900 border border-amber-500/50 rounded-lg p-3 w-52 shadow-lg">
      <Handle type="target" position={Position.Left} isConnectable={isConnectable} />
      <div className="flex items-center gap-2 mb-2 text-amber-400 font-semibold text-xs">
        <Zap size={14} />
        <span>{data.label || 'My Processor'}</span>
      </div>
      <input
        type="number"
        value={param}
        onChange={handleChange}
        className="w-full bg-slate-800 text-xs text-white px-2 py-1 rounded border border-slate-700"
      />
      <Handle type="source" position={Position.Right} isConnectable={isConnectable} />
    </div>
  );
}
```

### Step 2: Register the Node in the Frontend Registry
In `frontend/src/components/nodes/nodeRegistry.js`:
```javascript
import MyNewNode from './MyNewNode';

export const nodeTypes = {
  dataSource: DataSourceNode,
  mathOperation: MathOperationNode,
  actionTrigger: ActionTriggerNode,
  myNewNode: MyNewNode, // <-- Register custom type
};

export const availableNodes = [
  // ... existing nodes
  {
    type: 'myNewNode',
    category: 'Processors',
    label: 'My New Processor',
    defaultData: { label: 'Custom Scaler', param: 10 },
  },
];
```

### Step 3: Add Serialization & Validation Rules
In `frontend/src/utils/serializeGraph.js`:
Update `validateNodeConfig`:
```javascript
case 'myNewNode':
  if (data.param === undefined || isNaN(Number(data.param))) {
    errors.push(`[${node.id}] Node parameter must be a valid number.`);
  }
  break;
```

### Step 4: Implement the Backend RxJS Compiler Factory
In `backend/src/compiler/nodeFactories.js`:
1. Define the RxJS operator function:
   ```javascript
   export const createMyNewNodeOperator = (config) => {
     const param = Number(config.param) || 10;
     return (source$) =>
       source$.pipe(
         map((reading) => ({
           ...reading,
           value: reading.value * param,
         }))
       );
   };
   ```
2. Add it to `factoryMap`:
   ```javascript
   export const factoryMap = {
     dataSource: createDataSourceOperator,
     threshold: createThresholdOperator,
     moving_average: createMovingAverageOperator,
     myNewNode: createMyNewNodeOperator, // <-- Register operator factory
     // ...
   };
   ```

### Step 5: Update the Backend DAG Parser Validation
In `backend/src/compiler/graphParser.js`:
Add `'myNewNode'` to the list of permitted node types in schema validation.

### Step 6: Add Automated Tests
1. **Frontend Serialization Test**: In `frontend/src/utils/serializeGraph.test.js`, add a test case verifying that a graph containing `myNewNode` serializes with all parameters intact.
2. **Backend Compiler Test**: In `backend/tests/compiler.test.js`, add a test case verifying that simulated telemetry passing through `myNewNode` produces expected mathematical transformations.

---

## 5. How to Add a New Action Type (End-to-End)

To add a new outbound notification or actuation channel (e.g., Slack, PagerDuty, MQTT):

### Step 1: Implement the Dispatcher Handler
In `backend/src/services/actionDispatcher.js`:
1. Create the dispatch function with timeout and error handling:
   ```javascript
   export const dispatchSlackAlert = async (webhookUrl, payload) => {
     const safeCheck = isSafeUrl(webhookUrl);
     if (!safeCheck.safe) return { success: false, error: safeCheck.reason };

     const response = await fetch(webhookUrl, {
       method: 'POST',
       headers: { 'Content-Type': 'application/json' },
       body: JSON.stringify({ text: `[NexusFlow Alert] ${payload.ruleName}: ${payload.value}` }),
     });
     return { success: response.ok, responseStatus: response.status };
   };
   ```
2. Wire it into the central `dispatchAction()` switch:
   ```javascript
   case 'SLACK_ALERT':
     result = await dispatchSlackAlert(target, payload);
     break;
   ```

### Step 2: Connect Operator in Compiler Factories
In `backend/src/compiler/nodeFactories.js`:
Update `createActionTriggerOperator` to handle the new action type string (`SLACK_ALERT`).

### Step 3: Update Frontend Action Trigger Node
In `frontend/src/components/nodes/ActionTriggerNode.jsx`:
Add `'SLACK_ALERT'` to the action type `<select>` dropdown.

### Step 4: Add Unit Tests
In `backend/tests/actionDispatcher.test.js`:
Add test verifying that target validation, payload formatting, and SSRF restrictions enforce security policies for the new action.

---

## 6. Code Style & Quality Standards

- **Linting**: Both projects use ESLint flat configs (`eslint.config.js`). All commits must pass with 0 errors and 0 warnings:
  ```bash
  cd backend && npm run lint
  cd ../frontend && npm run lint
  ```
- **Formatting**: Prettier is configured for 2-space indentation, single quotes, and trailing commas:
  ```bash
  cd backend && npm run format
  cd ../frontend && npm run format
  ```
- **Security Policy**:
  - Never disable `ALLOW_PRIVATE_WEBHOOKS=false` in production.
  - Never commit credentials, JWT secrets, or production connection URIs.
  - Always validate incoming payloads at controllers before database insertion.
