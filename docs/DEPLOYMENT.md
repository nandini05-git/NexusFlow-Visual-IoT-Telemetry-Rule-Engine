# NexusFlow: Free-Tier Cloud Deployment Guide

> **Target Architecture**: MongoDB Atlas (M0 Free Tier) + Render Web Service (Backend + WebSockets) + Render Static Site / Cloudflare Pages (Frontend)  
> **Last Verified**: 1 December 2026

This guide walks through deploying **NexusFlow** end-to-end on free cloud tiers with TLS/HTTPS (`wss://`), least-privilege database access, and Public Demo Mode protections.

---

## 1. Prerequisites & Atlas Free-Tier Verification

Before provisioning, verify database compatibility:
- **MongoDB Atlas M0 Free Tier**: Official MongoDB documentation confirms that **M0 Free clusters fully support native Time-Series collections** (introduced in MongoDB 5.0; Atlas M0 currently provisions MongoDB 7.0/8.0+).
- **M0 Resource Ceilings**: 512 MB storage (well suited for NexusFlow's ~6.89 bytes/doc columnar compression), 10 GB/week rolling bandwidth, and ~100 CRUD ops/sec. Use batched ingestion (`/api/ingest/batch`) for load tests.
- **Required Privileges**:
  - Creating the `telemetries` Time-Series collection programmatically requires the `createCollection` action privilege (included in `dbAdmin` / `readWriteAnyDatabase`).
  - Standard `readWrite` users **cannot** execute `createCollection`. If you run the runtime app with a least-privilege `readWrite` database user, create the `telemetries` collection once beforehand (using Atlas UI or a temporary `dbAdmin` role). NexusFlow handles missing `createCollection` privileges gracefully and logs exact instructions.

---

## 2. Step 1: Provision MongoDB Atlas (M0 Free Cluster)

1. Sign in to [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) and create an **M0 Free** cluster.
2. **Network Access**:
   - Navigate to **Security → Network Access → Add IP Address**.
   - Free-tier PaaS hosts (Render, Railway, Fly) use dynamic shared outbound IPs, so select **Allow Access from Anywhere (`0.0.0.0/0`)** (or configure VPC peering on paid tiers).
3. **Database User (Least Privilege)**:
   - Navigate to **Security → Database Access → Add New Database User**.
   - **Recommended Production Setup**:
     - Create user `nexusflow_app` with **Built-in Role**: `Read and write to any database` (or Specific Privilege `readWrite` on database `nexusflow`).
     - Either temporarily attach `dbAdmin` on `nexusflow` during initial boot so NexusFlow auto-creates `telemetries` with `{ timeField: 'timestamp', metaField: 'metadata', granularity: 'seconds' }` (then revoke `dbAdmin`), **OR** create the `telemetries` Time-Series collection manually in Atlas UI (**Collections → Create Database `nexusflow` → Create Collection `telemetries` → Enable Time-Series** with `timeField: timestamp`, `metaField: metadata`, `granularity: seconds`).
4. **Connection String**:
   - Click **Connect → Drivers → Node.js** and copy your SRV connection string:
     `mongodb+srv://nexusflow_app:<PASSWORD>@cluster0.xxxxx.mongodb.net/nexusflow?retryWrites=true&w=majority`

---

## 3. Step 2: Deploy Backend (Web Service with WebSockets)

> [!IMPORTANT]
> Do **not** deploy the backend to stateless serverless platforms (e.g., Vercel Functions or AWS Lambda). NexusFlow's `ruleRunner` maintains persistent in-memory RxJS Observable subscriptions and a long-lived `ws` WebSocket server requiring a persistent Node.js container/process.

You can use **Render Web Service (Free Tier)** directly via the committed [`render.yaml`](file:///c:/NexusFlow/render.yaml) blueprint or manually:

1. Create a new **Web Service** on [Render](https://render.com) connected to your GitHub repository (`nandini` / `main` branch).
2. Configure Build & Runtime:
   - **Root Directory**: `backend`
   - **Runtime**: `Node`
   - **Build Command**: `npm ci`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
3. Set the following **Environment Variables** in the Render Dashboard (**never** commit secrets to Git):

| Variable | Value / Source |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `MONGO_URI` | Your MongoDB Atlas connection string (`mongodb+srv://...`) |
| `JWT_SECRET` | Generate a cryptographically random 32+ character string (e.g. `openssl rand -hex 32`) |
| `CLIENT_ORIGIN` | Your exact frontend URL, e.g. `https://nexusflow-ui.onrender.com` (comma-separated if multiple, **no trailing slash**, **no `*`**) |
| `TRUST_PROXY` | `1` |
| `WS_HEARTBEAT_MS` | `30000` |
| `ALLOW_PRIVATE_WEBHOOKS` | `false` |
| `DEMO_MODE` | `true` (for public reviewer sandbox) or `false` (for private use) |
| `REGISTRATION_ENABLED` | `true` (or `false` to restrict access strictly to seeded demo credentials) |
| `WEBHOOK_ALLOWED_HOSTS` | `httpbin.org` (comma-separated safe external hosts allowed in Demo Mode) |
| `INGEST_RATE_LIMIT` | `10000` |
| `TELEMETRY_RETENTION_DAYS` | `30` (keeps M0 storage well under 512 MB) |

4. Deploy and verify `https://<your-backend>.onrender.com/api/health` returns HTTP `200` with `"database": "connected"`.

---

## 4. Step 3: Deploy Frontend (Static Site + SPA Fallback)

You can deploy on **Render Static Site**, **Cloudflare Pages**, or **Netlify**:

1. Create a new **Static Site** pointing to the same repository:
   - **Root Directory**: `frontend`
   - **Build Command**: `npm ci && npm run build`
   - **Publish / Output Directory**: `dist`
2. **SPA Fallback Routing**:
   - Already configured via [`frontend/public/_redirects`](file:///c:/NexusFlow/frontend/public/_redirects) (`/* /index.html 200`) and [`render.yaml`](file:///c:/NexusFlow/render.yaml) (`routes: /* -> /index.html`).
   - This guarantees direct page reloads on `/login`, `/register`, and `/dashboard` never return 404.
3. Set **Build Environment Variables** in your static host dashboard:
   - `VITE_API_URL`: `https://<your-backend>.onrender.com` (no trailing slash)
   - `VITE_WS_URL`: `wss://<your-backend>.onrender.com` (optional; automatically derived from `VITE_API_URL` if omitted)
4. Trigger build and update `CLIENT_ORIGIN` on the **backend** if your frontend domain was newly assigned, then restart the backend service.

---

## 5. Custom Domains & HTTPS / WSS Notes

- Always serve both frontend and backend over **HTTPS**.
- Render, Cloudflare Pages, and Netlify provision automatic Let's Encrypt TLS certificates for both default subdomains and custom CNAME domains.
- Browsers **forbid** insecure `ws://` connections from `https://` pages (Mixed Content Policy). Because NexusFlow derives `wss://` automatically from `https://` (or `VITE_WS_URL=wss://...`), TLS termination at the host proxy seamlessly upgrades WebSocket handshakes to `wss://`.
- Whenever you attach a custom domain (e.g., `https://nexusflow.yourdomain.com`), add it to `CLIENT_ORIGIN` on the backend (`https://nexusflow.yourdomain.com`).

---

## 6. Automated Nightly Demo Reset (Optional)

When hosting with `DEMO_MODE=true`, you can schedule a nightly Cron Job (Render Cron Job or GitHub Actions schedule) running inside `backend/`:
```bash
npm run reset:demo
```
Optionally set `RESET_ALL_USERS=true` to purge transient reviewer signups while preserving `demo@nexusflow.io` and restoring the 3 starter templates to `draft`.

---

## 7. Post-Deploy Verification Checklist

Execute these checks after deployment goes live:

- [ ] **Health Check**: Open `https://<backend-host>/api/health` $\rightarrow$ returns HTTP `200`, `"status": "ok"`, `"database": "connected"`, `"version": "1.0.0"`, and no secrets.
- [ ] **CORS Verification**: Open browser DevTools Console on `https://<frontend-host>` $\rightarrow$ zero CORS errors when loading `/login`.
- [ ] **SPA Refresh Check**: Navigate directly to `/login` and `/dashboard`, press `F5` $\rightarrow$ renders cleanly without HTTP 404.
- [ ] **Auth & Demo Mode Banner**: Log in (or use Demo Mode quick-fill if `DEMO_MODE=true`) $\rightarrow$ Public Demo Mode banner is visible at top of Dashboard.
- [ ] **Template Load & Activation**: Select `Turbine Overheat Sentinel` $\rightarrow$ click **Compile Check** (passes) $\rightarrow$ click **Save** & **Activate**.
- [ ] **Built-in Sensor Simulator & WSS**:
  - Open DevTools **Network → WS** $\rightarrow$ confirm `101 Switching Protocols` connection over `wss://...`.
  - Click **Simulate Sensor** in the Dashboard header $\rightarrow$ observe ~60s countdown, glowing cyan wires on canvas, live value badges, and `AlertEvent` notifications appearing in **Alerts** drawer.
- [ ] **SSRF Firewall Check**: Open **Deliveries** drawer $\rightarrow$ test `http://127.0.0.1:27017` $\rightarrow$ immediately blocked (`SSRF Blocked`).

---

## 8. Troubleshooting

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| **CORS Error in Browser Console** (`Origin not permitted`) | `CLIENT_ORIGIN` on backend doesn't match exact frontend URL or includes a trailing slash (`/`). | Set `CLIENT_ORIGIN=https://your-frontend.onrender.com` (exact scheme + host, no trailing slash) and restart backend. |
| **WebSocket fails to connect / immediately closes (403)** | `CLIENT_ORIGIN` mismatch during WS upgrade, or proxy stripping `Upgrade` headers, or `ws://` used on `https://` page. | Ensure `VITE_WS_URL` uses `wss://`, check `CLIENT_ORIGIN` matches browser URL, and verify reverse proxy forwards `Upgrade`/`Connection` headers. |
| **WebSocket drops after ~60 seconds idle** | Hosted proxy idle socket timeout triggered. | Verify `WS_HEARTBEAT_MS=30000` is set; both server (30s ping/pong) and client hook (25s ping) keep hosted sockets alive. |
| **First request takes 30–50 seconds** | Free-tier cold start after 15 minutes of inactivity (Render Free spins down). | Expected on free tier; note that active in-memory `ruleRunner` subscriptions are cleared on spin-down. Upgrade to an always-on instance for 24/7 production rules. |
| **Startup fails with `Privilege Error: lacks createCollection`** | MongoDB Atlas user has `readWrite` only and `telemetries` collection hasn't been created yet. | Grant `dbAdmin` temporarily on startup or manually create Time-Series collection `telemetries` in Atlas UI. |
