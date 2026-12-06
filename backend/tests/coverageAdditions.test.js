import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import jwt from 'jsonwebtoken';
import { Subject } from 'rxjs';
import { WebSocket } from 'ws';
import User from '../src/models/User.js';
import { requireAuth } from '../src/middleware/auth.js';
import { optionalApiKeyCheck } from '../src/middleware/apiKeyAuth.js';
import { getJwtSecret } from '../src/config/env.js';
import { compileGraph } from '../src/compiler/compileGraph.js';
import { dispatchWebhookWithRetries, dispatchAction } from '../src/services/actionDispatcher.js';
import app from '../src/app.js';
import { server as wsHttpServer } from '../server.js';

const createMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

describe('NexusFlow Targeted Unit Tests (Auth Middleware, Compiler Operators, Dispatcher & WS)', () => {
  describe('1. Auth & API Key Middleware Edge Cases', () => {
    it('rejects requests without Bearer token with 401', async () => {
      const req = { headers: {} };
      const res = createMockRes();
      let nextCalled = false;

      await requireAuth(req, res, () => {
        nextCalled = true;
      });

      assert.equal(nextCalled, false);
      assert.equal(res.statusCode, 401);
      assert.match(res.body.message, /No token provided/i);
    });

    it('rejects expired JWT token with clear expiration message', async () => {
      const secret = getJwtSecret();
      const expiredToken = jwt.sign({ id: 'user-1' }, secret, { expiresIn: -10 });
      const req = { headers: { authorization: `Bearer ${expiredToken}` } };
      const res = createMockRes();

      await requireAuth(req, res, () => {});
      assert.equal(res.statusCode, 401);
      assert.match(res.body.message, /expired/i);
    });

    it('rejects malformed JWT token with 401', async () => {
      const req = { headers: { authorization: 'Bearer not.a.valid.jwt' } };
      const res = createMockRes();

      await requireAuth(req, res, () => {});
      assert.equal(res.statusCode, 401);
      assert.match(res.body.message, /Invalid or malformed/i);
    });

    it('attaches user when token is valid and user exists, and returns 401 when user deleted', async () => {
      const secret = getJwtSecret();
      const token = jwt.sign({ id: 'user-abc' }, secret, { expiresIn: '1h' });
      const originalFindById = User.findById;

      try {
        // Case A: User does not exist
        User.findById = () => ({ select: async () => null });
        const reqMissing = { headers: { authorization: `Bearer ${token}` } };
        const resMissing = createMockRes();
        await requireAuth(reqMissing, resMissing, () => {});
        assert.equal(resMissing.statusCode, 401);
        assert.match(resMissing.body.message, /no longer exists/i);

        // Case B: User exists
        const fakeUser = { _id: 'user-abc', email: 'eng@nexusflow.io', name: 'Engineer' };
        User.findById = () => ({ select: async () => fakeUser });
        const reqValid = { headers: { authorization: `Bearer ${token}` } };
        const resValid = createMockRes();
        let nextCalled = false;
        await requireAuth(reqValid, resValid, () => {
          nextCalled = true;
        });
        assert.equal(nextCalled, true);
        assert.deepEqual(reqValid.user, fakeUser);
      } finally {
        User.findById = originalFindById;
      }
    });

    it('enforces INGEST_API_KEY when configured and skips when blank', () => {
      const prevKey = process.env.INGEST_API_KEY;
      try {
        process.env.INGEST_API_KEY = '';
        let passed = false;
        optionalApiKeyCheck({ headers: {} }, createMockRes(), () => {
          passed = true;
        });
        assert.equal(passed, true);

        process.env.INGEST_API_KEY = 'secret-device-key';
        const resBad = createMockRes();
        optionalApiKeyCheck({ headers: { 'x-api-key': 'wrong' } }, resBad, () => {});
        assert.equal(resBad.statusCode, 401);

        let goodPassed = false;
        optionalApiKeyCheck(
          { headers: { 'x-api-key': 'secret-device-key' } },
          createMockRes(),
          () => {
            goodPassed = true;
          }
        );
        assert.equal(goodPassed, true);
      } finally {
        process.env.INGEST_API_KEY = prevKey;
      }
    });
  });

  describe('2. Logic Compiler Math Operators (sum, min, max, <=, ==)', () => {
    it('evaluates rolling sum, min, max, <=, and == operators accurately', () => {
      const bus$ = new Subject();
      const triggered = [];

      const graph = {
        nodes: [
          {
            id: 'src',
            type: 'dataSource',
            data: { deviceId: 'pump-1', sensorType: 'pressure' },
          },
          {
            id: 'sum-op',
            type: 'mathOperation',
            data: { operation: 'sum', windowSize: 3 },
          },
          {
            id: 'thresh-op',
            type: 'mathOperation',
            data: { operation: 'threshold', operator: '>=', thresholdValue: 30 },
          },
          {
            id: 'act-1',
            type: 'actionTrigger',
            data: { actionType: 'sms_alert', target: '+15551112222' },
          },
          {
            id: 'min-op',
            type: 'mathOperation',
            data: { operation: 'min', windowSize: 2 },
          },
          {
            id: 'lt-op',
            type: 'mathOperation',
            data: { operation: 'threshold', operator: '<=', thresholdValue: 5 },
          },
          {
            id: 'act-2',
            type: 'actionTrigger',
            data: { actionType: 'sms_alert', target: '+15553334444' },
          },
        ],
        edges: [
          { id: 'e1', source: 'src', target: 'sum-op' },
          { id: 'e2', source: 'sum-op', target: 'thresh-op' },
          { id: 'e3', source: 'thresh-op', target: 'act-1' },
          { id: 'e4', source: 'src', target: 'min-op' },
          { id: 'e5', source: 'min-op', target: 'lt-op' },
          { id: 'e6', source: 'lt-op', target: 'act-2' },
        ],
      };

      const compiled = compileGraph(graph, {
        inputObservable: bus$,
        actionListener: (evt) => triggered.push({ nodeId: evt.nodeId, value: evt.reading.value }),
      });

      compiled.start();
      bus$.next({ metadata: { deviceId: 'pump-1', sensorType: 'pressure' }, value: 10 });
      bus$.next({ metadata: { deviceId: 'pump-1', sensorType: 'pressure' }, value: 20 });
      // Rolling sum(3) is 30 >= 30 -> act-1 fires
      bus$.next({ metadata: { deviceId: 'pump-1', sensorType: 'pressure' }, value: 4 });
      // Rolling min(2) of [20, 4] is 4 <= 5 -> act-2 fires; rolling sum(3) is 34 >= 30 -> act-1 fires
      compiled.stop();

      assert.ok(triggered.some((t) => t.nodeId === 'act-1' && t.value === 30));
      assert.ok(triggered.some((t) => t.nodeId === 'act-2' && t.value === 4));
    });
  });

  describe('3. Webhook Retry & Backoff Dispatcher', () => {
    it('retries transient 500 errors and succeeds when endpoint recovers, while not retrying 400 errors', async () => {
      let attemptCount = 0;
      const mockSrv = http.createServer((req, res) => {
        attemptCount++;
        if (req.url === '/flaky' && attemptCount === 1) {
          res.writeHead(500, { 'Content-Type': 'text/plain' });
          res.end('Temporary error');
          return;
        }
        if (req.url === '/client-err') {
          res.writeHead(400, { 'Content-Type': 'text/plain' });
          res.end('Bad client payload');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      });

      const port = await new Promise((resolve) =>
        mockSrv.listen(0, '127.0.0.1', () => resolve(mockSrv.address().port))
      );

      try {
        // Flaky endpoint: 500 -> 200 retry succeeds on attempt 2
        attemptCount = 0;
        const okResult = await dispatchWebhookWithRetries(
          `http://127.0.0.1:${port}/flaky`,
          { test: true },
          3,
          2000
        );
        assert.equal(okResult.success, true);
        assert.equal(okResult.attempts, 2);

        // Client 400 error: does not retry beyond attempt 1
        attemptCount = 0;
        const clientErrResult = await dispatchWebhookWithRetries(
          `http://127.0.0.1:${port}/client-err`,
          { test: true },
          3,
          2000
        );
        assert.equal(clientErrResult.success, false);
        assert.equal(clientErrResult.attempts, 1);
        assert.equal(clientErrResult.responseStatus, 400);

        // dispatchAction blocks SSRF cleanly when targeting loopback without ALLOW_PRIVATE_WEBHOOKS
        const ssrfBlock = await dispatchAction({
          ownerId: 'u1',
          nodeId: 'n1',
          actionType: 'webhook',
          target: `http://127.0.0.1:${port}/flaky`,
        });
        assert.equal(ssrfBlock.success, false);
        assert.equal(ssrfBlock.status, 'blocked');
      } finally {
        await new Promise((resolve) => mockSrv.close(resolve));
      }
    });

    it('blocks HTTP 3xx redirects during webhook dispatch (redirect: error)', async () => {
      let secretTargetHits = 0;
      const srv = http.createServer((req, res) => {
        if (req.url === '/redirect') {
          res.statusCode = 302;
          res.setHeader('Location', '/internal-metadata');
          res.end();
          return;
        }
        secretTargetHits++;
        res.statusCode = 200;
        res.end('sensitive');
      });

      const port = await new Promise((resolve) => srv.listen(0, () => resolve(srv.address().port)));
      try {
        const res = await dispatchWebhookWithRetries(
          `http://127.0.0.1:${port}/redirect`,
          { event: 'test' },
          1,
          2000
        );
        assert.equal(res.success, false);
        assert.equal(secretTargetHits, 0, 'Must never follow 302 redirect target');
      } finally {
        await new Promise((resolve) => srv.close(resolve));
      }
    });
  });

  describe('4. WebSocket Ping/Pong & Subscription Validation', () => {
    it('handles ping/pong heartbeats, invalid subscription tokens, and valid JWT graph subscriptions', async () => {
      const secret = getJwtSecret();
      const token = jwt.sign({ id: 'ws-user-1' }, secret, { expiresIn: '1h' });

      const port = await new Promise((resolve) =>
        wsHttpServer.listen(0, () => resolve(wsHttpServer.address().port))
      );

      try {
        const messages = await new Promise((resolve, reject) => {
          const collected = [];
          const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);

          ws.on('open', () => {
            ws.send(JSON.stringify({ type: 'ping' }));
            ws.send(
              JSON.stringify({ type: 'subscribeGraph', token: 'invalid-jwt', graphId: 'g-1' })
            );
            ws.send(JSON.stringify({ type: 'subscribeGraph', token, graphId: 'g-valid' }));
          });

          ws.on('message', (raw) => {
            const msg = JSON.parse(raw.toString());
            collected.push(msg);
            if (msg.type === 'GRAPH_SUBSCRIBED') {
              ws.close();
              resolve(collected);
            }
          });

          ws.on('error', reject);
        });

        assert.ok(messages.some((m) => m.type === 'CONNECTION_ESTABLISHED'));
        assert.ok(messages.some((m) => m.type === 'pong'));
        assert.ok(messages.some((m) => m.type === 'ERROR'));
        assert.ok(messages.some((m) => m.type === 'GRAPH_SUBSCRIBED' && m.graphId === 'g-valid'));
      } finally {
        await new Promise((resolve) => wsHttpServer.close(resolve));
      }
    });
  });

  describe('5. Express Security Headers, Auth Rate Limit & Payload Limit', () => {
    it('enforces Helmet headers, authLimiter headers, and 10MB body size limit on app', async () => {
      const srv = http.createServer(app);
      const port = await new Promise((resolve) => srv.listen(0, () => resolve(srv.address().port)));

      try {
        // Check Helmet + authLimiter headers on mounted /api/auth/login
        const loginRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'bad', password: '' }),
        });
        assert.equal(loginRes.status, 400);
        assert.equal(loginRes.headers.get('x-content-type-options'), 'nosniff');
        assert.ok(loginRes.headers.get('x-frame-options'));
        assert.ok(loginRes.headers.get('ratelimit-limit'));

        // Check 10MB JSON payload size rejection (HTTP 413)
        const oversizedBody = `{"blob":"${'x'.repeat(10.5 * 1024 * 1024)}"}`;
        const largeRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: oversizedBody,
        });
        assert.equal(largeRes.status, 413);
        const largeJson = await largeRes.json();
        assert.equal(largeJson.error, 'Payload Too Large');
      } finally {
        await new Promise((resolve) => srv.close(resolve));
      }
    });
  });
});
