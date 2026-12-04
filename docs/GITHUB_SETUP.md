# GitHub Repository Setup & Metadata Guide

Use this guide to configure repository metadata in the GitHub web UI (`Settings -> General` / `About` gear icon).

---

## Suggested Short Repository Description

> Visual no-code IoT telemetry rule engine (MERN + React Flow + RxJS + MongoDB Time-Series) with real-time WebSocket canvas glow and SSRF-protected webhooks.

*(Alternative 140-character version)*:
> Visual IoT telemetry & reactive rule engine built with MongoDB Time-Series, Express, React Flow, RxJS, WebSockets, and Playwright E2E checks.

---

## Recommended GitHub Topics

Paste these comma-separated topics into the **About -> Topics** editor on GitHub:

```text
iot
rule-engine
react-flow
rxjs
mongodb-time-series
mern-stack
websocket
telemetry
no-code
ssrf-protection
playwright
docker
```

---

## Recommended GitHub Settings

1. **Default Branch**: Keep your integration/default branch protected once team PRs begin (`Require status checks to pass before merging` -> select `Backend Lint, Coverage & Integration Tests`, `Frontend Lint, Coverage & Production Build`, and `Playwright E2E & Accessibility Suite`).
2. **Release Tag**: `v1.0.0` is published with release notes in [docs/RELEASE_NOTES_v1.0.0.md](RELEASE_NOTES_v1.0.0.md) and quality verification results in [docs/quality-report.md](quality-report.md).
3. **License Decision**: Review the open `LICENSE` question in [docs/backlog.md](backlog.md) and use GitHub's *Add file -> Create new file -> `LICENSE`* template picker once confirmed.
