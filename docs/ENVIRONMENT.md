# NexusFlow: Environment Variables Reference

> **Last Updated**: 1 December 2026 (Deployment Readiness)

All configuration values are injected via environment variables. **Never commit real `.env` files or production secrets into Git.**

---

## 1. Backend Environment Variables (`backend/.env`)

| Variable | Required | Default (Dev) | Example Value | Description |
| :--- | :---: | :--- | :--- | :--- |
| `PORT` | No | `5000` | `5000` | Port bound by the Express HTTP and WebSocket servers (Render overrides dynamically). |
| `NODE_ENV` | Yes (Prod) | `development` | `production` | Runtime mode (`development` \| `production` \| `test`). Enforces strict validation, disables error stack traces, and restricts CORS/WS origins in `production`. |
| `MONGO_URI` (or `MONGODB_URI`) | **Yes (Prod)** | `mongodb://127.0.0.1:27017/nexusflow` | `mongodb+srv://nexus_rw:pass@cluster0.mongodb.net/nexusflow` | MongoDB connection URI (MongoDB 5.0+ or Atlas M0+ required for Time-Series). Fails fast in production if missing or placeholder. |
| `JWT_SECRET` | **Yes (Prod)** | Dev-only fallback | `9f8e7d6c5b4a3210fedcba9876543210aabbccdd` | HMAC SHA-256 signing secret (**minimum 32 characters** required in production; fails fast if placeholder). |
| `JWT_EXPIRES_IN` | No | `7d` | `7d` | Expiration window for issued JWT authentication tokens. |
| `CLIENT_ORIGIN` | **Yes (Prod)** | Unset (dev permissive) | `https://nexusflow.onrender.com` | Comma-separated list of allowed frontend origins (no trailing slash, no `*` in production). Enforced on HTTP CORS and WebSocket handshakes. |
| `TRUST_PROXY` | No | `1` | `1` | Number of reverse-proxy hops trusted by Express (`app.set('trust proxy', 1)`) for rate-limiting and client IP inspection behind Render/Cloudflare/Nginx. |
| `WS_HEARTBEAT_MS` | No | `30000` | `30000` | Server-to-client WebSocket ping/pong interval (ms) preventing reverse proxies from closing idle connections. |
| `DEMO_MODE` | No | `false` | `true` | Enables Public Demo Sandbox protections: auto-seeds `demo@nexusflow.io`, caps graphs/user and webhooks/graph, restricts outbound webhooks to allow-list, and shows UI banner. |
| `REGISTRATION_ENABLED` | No | `true` | `true` or `false` | Controls whether `POST /api/auth/register` accepts new users. Set to `false` in locked-down demos. |
| `DEMO_MAX_GRAPHS_PER_USER` | No | `5` | `5` | Maximum saved rule graphs allowed per account when `DEMO_MODE=true`. |
| `DEMO_MAX_WEBHOOK_TARGETS` | No | `2` | `2` | Maximum `webhook` action nodes permitted per rule graph when `DEMO_MODE=true`. |
| `WEBHOOK_ALLOWED_HOSTS` | No | `""` (blocks all) | `httpbin.org,webhook.site` | Comma-separated hostnames permitted for real outbound HTTP webhooks when `DEMO_MODE=true`. If empty in demo mode, all external webhooks are blocked. |
| `ALLOW_PRIVATE_WEBHOOKS` | No | `false` | `false` | SSRF protection flag. Must remain `false` in production/demo to block private RFC 1918 subnets, loopback, and cloud metadata IPs (`169.254.169.254`). |
| `INGEST_API_KEY` | No | `""` (open) | `nf_ingest_live_k3y_8821` | Optional shared secret required in `x-api-key` header on `POST /api/ingest` and `/api/ingest/batch`. |
| `INGEST_RATE_LIMIT` | No | `unlimited` | `10000` or `unlimited` | Max ingestion requests per 15 minutes per IP (`unlimited` disables ingestion throttling for load testing). |
| `AUTH_RATE_LIMIT` | No | `30` | `30` | Max auth attempts per 15 minutes per IP on `/api/auth/login` and `/api/auth/register`. |
| `API_RATE_LIMIT` | No | `1000` | `1000` | Max general API requests per 15 minutes per IP. |
| `TELEMETRY_RETENTION_DAYS` | No | Unset | `30` | Optional TTL retention window (in days) applied to the `telemetries` Time-Series collection. |
| `API_URL` | No | `http://localhost:5000` | `http://localhost:5000` | Used exclusively by local CLI test/benchmark scripts (`e2eSmoke.js`, `loadTest.js`, `testAuth.js`). |
| `RESET_ALL_USERS` | No | `false` | `false` | Used by `scripts/resetDemo.js` to optionally purge non-demo user accounts during scheduled cleanup. |

---

## 2. Frontend Environment Variables (`frontend/.env`)

*Note: Vite embeds `VITE_*` variables at build time (`npm run build`). Changes require rebuilding the static bundle.*

| Variable | Required | Default | Example Value | Description |
| :--- | :---: | :--- | :--- | :--- |
| `VITE_API_URL` | Yes (Static Host) | `""` (same-origin/proxy) | `https://nexusflow-backend.onrender.com` | Base URL for Axios REST API requests. Leave empty (`""`) when served behind Nginx reverse proxy (`docker compose`) or Vite dev proxy. |
| `VITE_WS_URL` | No | Derived from `VITE_API_URL` or `window.location` | `wss://nexusflow-backend.onrender.com` | Explicit WebSocket endpoint (`wss://...`). Automatically converts `https://` $\rightarrow$ `wss://` from `VITE_API_URL` if omitted, or uses `wss://<host>/ws` when proxied. |

---

## 3. Docker Compose Variables (Root `.env`)

Copy `.env.docker.example` to `.env` in the repository root before running `docker compose up --build`:

| Variable | Default | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Sets backend container runtime mode. |
| `CLIENT_ORIGIN` | `http://localhost:3000` | Sets allowed browser origin for Docker stack. |
| `JWT_SECRET` | Local Docker dev string | Signing secret for JWT tokens (replace before internet hosting). |
| `DEMO_MODE` | `true` | Enables public demo mode inside Docker containers. |
| `FRONTEND_PORT` | `3000` | Host port mapped to Nginx container port `8080`. |
| `MONGO_PORT` | `27017` | Host port mapped to MongoDB 7.0 container. |
