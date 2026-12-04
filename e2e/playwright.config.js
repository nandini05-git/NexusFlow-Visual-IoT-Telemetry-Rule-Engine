import { defineConfig, devices } from '@playwright/test';

const BACKEND_PORT = process.env.E2E_BACKEND_PORT || '5000';
const FRONTEND_PORT = process.env.E2E_FRONTEND_PORT || '3000';
const BACKEND_URL = `http://localhost:${BACKEND_PORT}`;
const FRONTEND_URL = process.env.E2E_BASE_URL || `http://localhost:${FRONTEND_PORT}`;

export default defineConfig({
  testDir: './tests',
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  outputDir: 'test-results',
  use: {
    baseURL: FRONTEND_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'node server.js',
      cwd: '../backend',
      url: `${BACKEND_URL}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...process.env,
        PORT: BACKEND_PORT,
        NODE_ENV: 'test',
        JWT_SECRET:
          process.env.JWT_SECRET || 'e2e_playwright_test_jwt_secret_key_not_for_production_2026',
        CLIENT_ORIGIN: FRONTEND_URL,
        DEMO_MODE: 'true',
        REGISTRATION_ENABLED: 'true',
        ALLOW_PRIVATE_WEBHOOKS: 'false',
        WEBHOOK_ALLOWED_HOSTS: '',
        INGEST_RATE_LIMIT: 'unlimited',
        AUTH_RATE_LIMIT: '1000',
        API_RATE_LIMIT: '5000',
      },
    },
    {
      command: `npx vite --port ${FRONTEND_PORT} --strictPort`,
      cwd: '../frontend',
      url: FRONTEND_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...process.env,
        VITE_API_URL: '',
        VITE_WS_URL: '',
      },
    },
  ],
});
