## Summary
Briefly explain the change, why it is needed, and link any related issue (e.g., `Closes #12`).

## Type of Change
- [ ] Bug fix (non-breaking fix resolving an issue)
- [ ] New feature / enhancement
- [ ] Maintenance, dependencies, or documentation update
- [ ] Security or reliability hardening

## Verification Checklist
Run all relevant checks locally before requesting review:

### Backend (`/backend`)
- [ ] `npm run lint` passes with zero errors
- [ ] `npm run test:coverage` passes (`49+` unit tests meeting coverage thresholds)
- [ ] `npm test` (route integration + unit suites against running server) passes
- [ ] `npm run smoke` passes (`11/11` end-to-end API checks)

### Frontend (`/frontend`)
- [ ] `npm run lint` passes with zero errors
- [ ] `npm run test:coverage` passes (`14+` Vitest tests meeting coverage thresholds)
- [ ] `npm run build` compiles cleanly with Vite

### End-to-End Browser Suite (`/`)
- [ ] `npm run e2e` passes Playwright user journeys and `@axe-core/playwright` WCAG 2.1 AA checks

## Screenshots / Evidence (if UI changed)
Attach before/after screenshots or updated metrics if applicable.
