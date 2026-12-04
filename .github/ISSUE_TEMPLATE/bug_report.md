---
name: Bug Report
about: Report a reproducible bug in NexusFlow
title: "[Bug]: "
labels: bug
assignees: ""
---

## Describe the Bug
A clear and concise description of what happened vs. what you expected.

## Steps to Reproduce
1. Go to `...` (e.g., `/dashboard`, `/login`, or API endpoint)
2. Perform action `...`
3. Observe error or unexpected behavior

## Environment
- **OS / Browser:** (e.g., Windows 11 / Chromium, macOS / Firefox, Docker)
- **Node.js Version:** (e.g., Node 20 LTS)
- **MongoDB Target:** (Local MongoDB 7.0 / Atlas M0 Free Tier)
- **NexusFlow Release / Commit:** (e.g., `v1.0.0`)

## Logs / Screenshots
Attach any console output, API response payload (redact secrets/tokens), or Playwright trace/screenshot.

## Local Checks
If reporting against a local branch, please run and note results:
- Backend: `cd backend && npm run lint && npm run test:coverage && npm test && npm run smoke`
- Frontend: `cd frontend && npm run lint && npm run test:coverage && npm run build`
- E2E (optional): `npm run e2e`
