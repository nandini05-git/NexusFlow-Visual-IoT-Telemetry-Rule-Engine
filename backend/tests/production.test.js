import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import express from 'express';
import { WebSocket } from 'ws';
import { validateEnv } from '../src/config/env.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { isWebhookAllowedInDemo, testAction } from '../src/services/actionDispatcher.js';
import sensorSimulator from '../src/services/sensorSimulator.js';
import app from '../src/app.js';
import { server as wsHttpServer } from '../server.js';

describe('NexusFlow Deployment & Production Readiness Test Suite', () => {
  const originalEnv = { ...process.env };

  after(() => {
    Object.assign(process.env, originalEnv);
    sensorSimulator.stopAllSimulations();
  });

  describe('1. Startup Configuration Validation (validateEnv)', () => {
    it('passes when NODE_ENV is not production', () => {
      const res = validateEnv({ NODE_ENV: 'development' });
      assert.equal(res.valid, true);
    });

    it('fails fast in production when JWT_SECRET, MONGO_URI, or CLIENT_ORIGIN is missing or placeholder', () => {
      assert.throws(
        () =>
          validateEnv({
            NODE_ENV: 'production',
            JWT_SECRET: 'short',
            MONGO_URI: 'mongodb+srv://<username>:<password>@cluster.mongodb.net/nexusflow',
            CLIENT_ORIGIN: '*',
          }),
        (err) => {
          assert.match(err.message, /JWT_SECRET must be at least 32 characters/);
          assert.match(err.message, /MONGO_URI still contains a template placeholder/);
          assert.match(err.message, /CLIENT_ORIGIN cannot be wildcard/);
          return true;
        }
      );

      assert.throws(
        () =>
          validateEnv({
            NODE_ENV: 'production',
            JWT_SECRET: 'your_jwt_secret_here_change_me_at_least_32_chars',
            MONGO_URI: '',
            CLIENT_ORIGIN: '',
          }),
        (err) => {
          assert.match(err.message, /JWT_SECRET still contains a template placeholder/);
          assert.match(err.message, /MONGO_URI .* is missing/);
          assert.match(err.message, /CLIENT_ORIGIN is missing/);
          return true;
        }
      );
    });

    it('passes in production when valid non-placeholder values are configured', () => {
      const res = validateEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'a_very_strong_random_secret_token_with_more_than_32_chars_12345',
        MONGO_URI: 'mongodb+srv://appuser:realpass@prod0.mongodb.net/nexusflow',
        CLIENT_ORIGIN: 'https://nexusflow-ui.onrender.com',
      });
      assert.equal(res.valid, true);
    });
  });

  describe('2. Production Error Format (No Stack Traces or Internal Leaks)', () => {
    it('hides stack traces and internal exception details for 500 errors in production', async () => {
      const prevNodeEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const testApp = express();
      testApp.get('/boom', () => {
        throw new Error('Sensitive database connection string mongodb://secret leaked');
      });
      testApp.use(errorHandler);

      const srv = http.createServer(testApp);
      const port = await new Promise((resolve) => srv.listen(0, () => resolve(srv.address().port)));

      try {
        const res = await fetch(`http://127.0.0.1:${port}/boom`);
        assert.equal(res.status, 500);
        const body = await res.json();
        assert.equal(body.success, false);
        assert.equal(body.error, 'Internal Server Error');
        assert.equal(body.stack, undefined, 'Stack trace must not be exposed in production');
        assert.equal(body.details, null, 'Internal details must not leak on 500 in production');
        assert.doesNotMatch(JSON.stringify(body), /mongodb:\/\/secret/);
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        srv.close();
      }
    });
  });

  describe('3. CORS Origin Policy', () => {
    it('rejects requests from an unauthorized Origin and allows configured CLIENT_ORIGIN', async () => {
      const prevOrigin = process.env.CLIENT_ORIGIN;
      process.env.CLIENT_ORIGIN = 'https://app.nexusflow.example';

      const srv = http.createServer(app);
      const port = await new Promise((resolve) => srv.listen(0, () => resolve(srv.address().port)));

      try {
        const badRes = await fetch(`http://127.0.0.1:${port}/api/health`, {
          headers: { Origin: 'https://evil.example.com' },
        });
        assert.equal(badRes.status, 403);
        assert.equal(badRes.headers.get('access-control-allow-origin'), null);

        const goodRes = await fetch(`http://127.0.0.1:${port}/api/health`, {
          headers: { Origin: 'https://app.nexusflow.example' },
        });
        assert.equal(goodRes.status, 200);
        assert.equal(
          goodRes.headers.get('access-control-allow-origin'),
          'https://app.nexusflow.example'
        );
      } finally {
        process.env.CLIENT_ORIGIN = prevOrigin;
        srv.close();
      }
    });
  });

  describe('4. WebSocket Origin Enforcement', () => {
    it('rejects WebSocket handshake from unauthorized Origin and accepts matching CLIENT_ORIGIN', async () => {
      const prevOrigin = process.env.CLIENT_ORIGIN;
      process.env.CLIENT_ORIGIN = 'https://app.nexusflow.example';

      const port = await new Promise((resolve) =>
        wsHttpServer.listen(0, () => resolve(wsHttpServer.address().port))
      );

      try {
        // Attempt connection with disallowed origin
        const rejected = await new Promise((resolve) => {
          const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
            headers: { Origin: 'https://evil.example.com' },
          });
          ws.on('unexpected-response', (_req, res) => {
            resolve({ rejected: true, statusCode: res.statusCode });
          });
          ws.on('open', () => {
            ws.close();
            resolve({ rejected: false });
          });
          ws.on('error', () => {
            resolve({ rejected: true });
          });
        });

        assert.equal(rejected.rejected, true, 'Disallowed WS Origin must be rejected');
        if (rejected.statusCode) {
          assert.equal(rejected.statusCode, 403);
        }

        // Attempt connection with allowed origin
        const acceptedMsg = await new Promise((resolve, reject) => {
          const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
            headers: { Origin: 'https://app.nexusflow.example' },
          });
          ws.on('message', (raw) => {
            const parsed = JSON.parse(raw.toString());
            ws.close();
            resolve(parsed);
          });
          ws.on('error', reject);
        });

        assert.equal(acceptedMsg.type, 'CONNECTION_ESTABLISHED');
      } finally {
        process.env.CLIENT_ORIGIN = prevOrigin;
        await new Promise((resolve) => wsHttpServer.close(resolve));
      }
    });
  });

  describe('5. Sensor Simulator Limits & Cleanup', () => {
    it('allows 1 simulation per user at a time, enforces auth on HTTP endpoint, and cleans up', async () => {
      const userId = 'sim-test-user-1';
      sensorSimulator.stopAllSimulations();

      // First simulation starts cleanly
      const first = sensorSimulator.startSimulation(userId, { durationMs: 5000, intervalMs: 500 });
      assert.equal(first.started, true);
      assert.equal(first.status.running, true);

      // Second concurrent simulation for the same user is rejected
      const second = sensorSimulator.startSimulation(userId, { durationMs: 5000 });
      assert.equal(second.started, false);
      assert.equal(second.alreadyRunning, true);

      // Stop and verify cleanup
      const stopped = sensorSimulator.stopSimulation(userId);
      assert.equal(stopped.stopped, true);
      assert.equal(sensorSimulator.getStatus(userId).running, false);

      // HTTP /api/simulate/start requires authentication
      const srv = http.createServer(app);
      const port = await new Promise((resolve) => srv.listen(0, () => resolve(srv.address().port)));
      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/simulate/start`, {
          method: 'POST',
        });
        assert.equal(res.status, 401);
      } finally {
        srv.close();
      }
    });
  });

  describe('6. Demo Mode Webhook Allow-List & SSRF Protection', () => {
    it('blocks non-allowlisted outbound webhooks in DEMO_MODE while preserving SSRF rules', async () => {
      const prevDemo = process.env.DEMO_MODE;
      const prevHosts = process.env.WEBHOOK_ALLOWED_HOSTS;
      const prevPrivate = process.env.ALLOW_PRIVATE_WEBHOOKS;

      process.env.DEMO_MODE = 'true';
      process.env.ALLOW_PRIVATE_WEBHOOKS = 'false';
      process.env.WEBHOOK_ALLOWED_HOSTS = 'webhook.site, httpbin.org';

      try {
        // Allowed host passes allow-list check
        const okCheck = isWebhookAllowedInDemo('https://httpbin.org/post');
        assert.equal(okCheck.allowed, true);

        // Subdomain of allowed host passes
        const subCheck = isWebhookAllowedInDemo('https://sub.webhook.site/abc');
        assert.equal(subCheck.allowed, true);

        // Unlisted public domain is blocked by Demo Mode allow-list
        const blockedRes = await testAction({
          actionType: 'webhook',
          target: 'https://arbitrary-external-target.example.com/hook',
        });
        assert.equal(blockedRes.success, false);
        assert.equal(blockedRes.status, 'blocked');
        assert.match(blockedRes.error, /WEBHOOK_ALLOWED_HOSTS/);

        // SSRF private IP is still strictly blocked first
        const ssrfRes = await testAction({
          actionType: 'webhook',
          target: 'http://127.0.0.1:5000/api/health',
        });
        assert.equal(ssrfRes.success, false);
        assert.equal(ssrfRes.status, 'blocked');
        assert.match(ssrfRes.error, /SSRF Blocked/);

        // Empty allow-list in DEMO_MODE blocks all external webhooks
        process.env.WEBHOOK_ALLOWED_HOSTS = '';
        const emptyCheck = isWebhookAllowedInDemo('https://httpbin.org/post');
        assert.equal(emptyCheck.allowed, false);
      } finally {
        process.env.DEMO_MODE = prevDemo;
        process.env.WEBHOOK_ALLOWED_HOSTS = prevHosts;
        process.env.ALLOW_PRIVATE_WEBHOOKS = prevPrivate;
      }
    });
  });
});
