# Security Policy

## Supported Versions

Only the current release branch receives security documentation and fixes:

| Version | Supported |
| :--- | :---: |
| `v1.0.0` | Yes |
| Pre-`v1.0.0` milestone tags (`week1-2-final`, `week4-final`) | No |

---

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for suspected security vulnerabilities.

- **Security Contact**: `[REPLACE_WITH_SECURITY_CONTACT_EMAIL]` *(Project owner: replace with your preferred private contact email or GitHub Private Vulnerability Reporting link)*
- **What to include**:
  1. Affected endpoint, component, or file path.
  2. Steps to reproduce cleanly (redacting any private keys or tokens).
  3. Impact assessment (e.g., SSRF, cross-user data access, authentication bypass).

---

## Verified Security Controls (`v1.0.0` Audit — 6 Dec 2026)

Based on code and automated test verification in this repository:

- **Password Storage**: Passwords are hashed with `bcryptjs` (`10` salt rounds) in `User.js`, marked `select: false`, stripped in `User.methods.toJSON`, and excluded from `register`, `login`, and `me` responses (verified by `testAuth.js`).
- **Authentication & Production Startup Checks**: `env.js` fails fast when `NODE_ENV=production` if `JWT_SECRET` (`>= 32` chars, non-placeholder), `MONGO_URI`, or strict `CLIENT_ORIGIN` (no `*`) is missing. JWT expiration is enforced in `auth.js` (`TokenExpiredError` -> `401`, tested in `production.test.js` and `coverageAdditions.test.js`).
- **Resource & WebSocket Ownership Scoping**: Rule graphs (`graph.controller.js`), alert events (`alert.controller.js`), delivery logs (`delivery.controller.js`), simulations (`simulate.controller.js`), and WebSocket streams (`TELEMETRY_INGEST`, `nodeActivity`, `ruleFired`, `alertTriggered`, `deliveryLogged`) enforce JWT identity and matching user ownership/subscriptions (`activityTracker.js`, `server.js`); unauthenticated sockets and cross-user sockets receive zero data (`tests/wsIsolation.test.js`). *(Note: REST `GET /api/telemetry` queries remain device-scoped by `deviceId`/`sensorType`; see [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).)*
- **HTTP Transport, Rate Limiting & Payload Controls**: Express configures `helmet()`, strict `CLIENT_ORIGIN` CORS checks, `trust proxy`, `express.json({ limit: '10mb' })` with HTTP `413` handling, masked 5xx errors in production (`errorHandler.js`), `authLimiter` (`30` req / `15` min) on `/api/auth`, and `apiLimiter` (`1,000` req / `15` min) on protected API routes.
- **Input Validation**: `express-validator` validates signup/login payloads; `ingest.controller.js` enforces required device/sensor/numeric fields and caps batches at `10,000` documents; `graphParser.js` enforces acyclic DAG topology before saving/compiling/activating rules.
- **Webhook SSRF Controls (Hostname/IP & Redirects)**: Both client validation (`serializeGraph.js`) and server dispatch (`actionDispatcher.js`) block `http`/`https`-only violations, `localhost`, loopback (`127.0.0.0/8`, `::1`), `.local`/`.internal`, RFC 1918 subnets (`10/8`, `172.16/12`, `192.168/16`), cloud metadata (`169.254.0.0/16`), and HTTP 3xx redirects (`redirect: 'error'`), provided `ALLOW_PRIVATE_WEBHOOKS` remains `false`.
- **Demo Mode Containment**: `DEMO_MODE=true` caps graphs (`5`/user) and webhook nodes (`2`/graph) and blocks outbound webhook domains not explicitly allow-listed in `WEBHOOK_ALLOWED_HOSTS`.

### Known Limitations & Security Backlog

Several items were verified as **partial** in [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) and tracked in [docs/backlog.md](docs/backlog.md#8-security-audit-follow-ups-6-dec-2026):

- `isSafeUrl()` does not re-check resolved DNS IPs before connecting (`SEC-02` — DNS rebinding risk).
- Query parameters or credentials embedded inside webhook `target` URLs are stored/returned unmasked in `DeliveryLog` and `RuleGraph` (`SEC-03`).
- In non-production (`NODE_ENV !== 'production'`), `env.js` falls back to a deterministic `DEV_JWT_FALLBACK` secret if `JWT_SECRET` is omitted; always set `NODE_ENV=production` and a random `JWT_SECRET` when deploying.
