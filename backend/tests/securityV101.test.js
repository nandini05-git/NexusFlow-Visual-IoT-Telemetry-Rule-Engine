import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import jwt from 'jsonwebtoken';
import { Subject } from 'rxjs';
import app from '../src/app.js';
import User from '../src/models/User.js';
import DeliveryLog from '../src/models/DeliveryLog.js';
import { getJwtSecret } from '../src/config/env.js';
import {
  isSafeIpAddress,
  resolveAndValidateUrl,
  dispatchWebhookWithRetries,
  dispatchAction,
  testAction,
} from '../src/services/actionDispatcher.js';
import {
  maskWebhookUrl,
  maskGraphWebhookTargets,
  mergePreservedWebhookTargets,
} from '../src/utils/maskSecrets.js';
import { createActionTriggerOperators } from '../src/compiler/nodeFactories.js';

describe('NexusFlow v1.0.1 Security Hardening (SEC-02, SEC-03, SEC-04)', () => {
  describe('SEC-02: DNS-Level SSRF Validation & Redirect Re-Check', () => {
    it('blocks private, loopback, link-local, metadata, and IPv4-mapped IPv6 addresses', () => {
      const blocked = [
        '127.0.0.1',
        '10.0.0.5',
        '172.16.0.10',
        '192.168.1.20',
        '169.254.169.254',
        '0.0.0.0',
        '::1',
        '::',
        'fe80::1',
        'fd00::1',
        'fc00::1',
        '::ffff:127.0.0.1',
        '::ffff:10.0.0.1',
        '::ffff:a9fe:a9fe',
      ];
      for (const ip of blocked) {
        const res = isSafeIpAddress(ip);
        assert.equal(res.safe, false, `Expected IP to be blocked: ${ip}`);
      }

      assert.equal(isSafeIpAddress('93.184.216.34').safe, true);
      assert.equal(isSafeIpAddress('2606:4700:4700::1111').safe, true);
    });

    it('blocks hostnames resolving via mocked DNS to 127.0.0.1, 10.x, 169.254.169.254, and ::1', async () => {
      const prevPrivate = process.env.ALLOW_PRIVATE_WEBHOOKS;
      delete process.env.ALLOW_PRIVATE_WEBHOOKS;

      const cases = [
        { host: 'loopback-dns.example.com', addr: '127.0.0.1' },
        { host: 'internal-dns.example.com', addr: '10.24.0.9' },
        { host: 'metadata-dns.example.com', addr: '169.254.169.254' },
        { host: 'v6loop-dns.example.com', addr: '::1' },
      ];

      try {
        for (const { host, addr } of cases) {
          const mockDns = async () => [{ address: addr, family: addr.includes(':') ? 6 : 4 }];
          const check = await resolveAndValidateUrl(`https://${host}/webhook`, {
            dnsLookup: mockDns,
          });
          assert.equal(check.safe, false, `${host} -> ${addr} must be blocked`);
          assert.match(check.reason, /SSRF Blocked/);

          const actRes = await dispatchAction({
            ownerId: 'u1',
            nodeId: 'n1',
            actionType: 'webhook',
            target: `https://${host}/webhook?token=supersecret`,
            dnsLookup: mockDns,
          });
          assert.equal(actRes.success, false);
          assert.equal(actRes.status, 'blocked');
          assert.doesNotMatch(actRes.error, /supersecret/);

          const testRes = await testAction({
            actionType: 'webhook',
            target: `https://${host}/webhook`,
            dnsLookup: mockDns,
          });
          assert.equal(testRes.success, false);
          assert.equal(testRes.status, 'blocked');
        }
      } finally {
        if (prevPrivate !== undefined) process.env.ALLOW_PRIVATE_WEBHOOKS = prevPrivate;
      }
    });

    it('re-validates redirect targets and blocks redirects resolving to restricted IPs', async () => {
      const prevPrivate = process.env.ALLOW_PRIVATE_WEBHOOKS;
      delete process.env.ALLOW_PRIVATE_WEBHOOKS;

      let sensitiveHits = 0;
      const srv = http.createServer((req, res) => {
        if (req.url === '/start') {
          res.statusCode = 302;
          res.setHeader('Location', 'https://rebind-target.example.com/latest/meta-data');
          res.end();
          return;
        }
        sensitiveHits++;
        res.statusCode = 200;
        res.end('ok');
      });

      const port = await new Promise((resolve) =>
        srv.listen(0, '127.0.0.1', () => resolve(srv.address().port))
      );

      try {
        const mockDns = async (hostname) => {
          if (hostname === 'rebind-target.example.com') {
            return [{ address: '169.254.169.254', family: 4 }];
          }
          return [{ address: '93.184.216.34', family: 4 }];
        };

        const res = await dispatchWebhookWithRetries(
          `http://127.0.0.1:${port}/start`,
          { event: 'test' },
          1,
          2000,
          { dnsLookup: mockDns }
        );
        assert.equal(res.success, false);
        assert.equal(res.blocked, true);
        assert.match(res.error, /SSRF Blocked \(Redirect\)/);
        assert.equal(sensitiveHits, 0);
      } finally {
        if (prevPrivate !== undefined) process.env.ALLOW_PRIVATE_WEBHOOKS = prevPrivate;
        await new Promise((resolve) => srv.close(resolve));
      }
    });
  });

  describe('SEC-03: Webhook URL Secret Masking in Logs, DeliveryLog & API', () => {
    it('masks query-string tokens and URL credentials while preserving SMS targets', () => {
      assert.equal(maskWebhookUrl('+1 (555) 019-2834'), '+1 (555) 019-2834');
      assert.equal(
        maskWebhookUrl('https://user:s3cr3t@hooks.example.com/ingest?token=abc123&sig=xyz'),
        'https://***:***@hooks.example.com/ingest?token=***&sig=***'
      );

      const rawGraph = {
        name: 'Secret Hook Rule',
        graph: {
          nodes: [
            {
              id: 'act-1',
              type: 'actionTrigger',
              data: { actionType: 'webhook', target: 'https://hooks.example.com/cb?key=topsecret' },
            },
          ],
          edges: [],
        },
      };
      const masked = maskGraphWebhookTargets(rawGraph);
      assert.equal(
        masked.graph.nodes[0].data.target,
        'https://hooks.example.com/cb?key=***'
      );

      // Merging masked response preserves stored secret query token on update
      const merged = mergePreservedWebhookTargets(masked.graph, rawGraph.graph);
      assert.equal(
        merged.nodes[0].data.target,
        'https://hooks.example.com/cb?key=topsecret'
      );
    });

    it('redacts webhook URL tokens in console action logs and testAction responses', async () => {
      const capturedLogs = [];
      const origLog = console.log;
      console.log = (...args) => capturedLogs.push(args.join(' '));

      try {
        const bus$ = new Subject();
        const ops = createActionTriggerOperators(
          {
            id: 'act-log',
            data: {
              actionType: 'webhook',
              target: 'https://admin:pass99@hooks.example.com/notify?token=secretValue42',
            },
          },
          'Mask Rule',
          () => {}
        );
        const sub = bus$.pipe(...ops).subscribe();
        bus$.next({ deviceId: 'turbine-01', sensorType: 'temperature', value: 92 });
        sub.unsubscribe();

        const joined = capturedLogs.join('\n');
        assert.match(joined, /https:\/\/\*\*\*:\*\*\*@hooks\.example\.com\/notify\?token=\*\*\*/);
        assert.doesNotMatch(joined, /secretValue42/);
        assert.doesNotMatch(joined, /pass99/);

        const blockedTest = await testAction({
          actionType: 'webhook',
          target: 'https://hooks.example.com/notify?token=leakMeNot',
          dnsLookup: async () => [{ address: '10.0.0.1', family: 4 }],
        });
        assert.equal(blockedTest.status, 'blocked');
        assert.equal(blockedTest.target, 'https://hooks.example.com/notify?token=***');
        assert.doesNotMatch(JSON.stringify(blockedTest), /leakMeNot/);
      } finally {
        console.log = origLog;
      }
    });
  });

  describe('SEC-04: Cross-User Isolation & Masking on GET /api/deliveries', () => {
    it('prevents User A from seeing User B deliveries and masks webhook targets in API responses', async () => {
      const secret = getJwtSecret();
      const userAId = 'user-a-0001';
      const userBId = 'user-b-0002';
      const tokenA = jwt.sign({ id: userAId }, secret, { expiresIn: '1h' });
      const tokenB = jwt.sign({ id: userBId }, secret, { expiresIn: '1h' });

      const storedLogs = [
        {
          _id: 'del-1',
          owner: userAId,
          actionType: 'webhook',
          target: 'https://hooks.example.com/a?token=alphaSecret',
          status: 'success',
          sentAt: new Date(),
        },
        {
          _id: 'del-2',
          owner: userBId,
          actionType: 'webhook',
          target: 'https://hooks.example.com/b?token=betaSecret',
          status: 'success',
          sentAt: new Date(),
        },
      ];

      const origFindById = User.findById;
      const origFind = DeliveryLog.find;
      const origCount = DeliveryLog.countDocuments;

      User.findById = (id) => ({
        select: async () => ({ _id: id, email: `${id}@nexusflow.io`, role: 'user' }),
      });
      DeliveryLog.find = (query) => {
        const filtered = storedLogs.filter((d) => String(d.owner) === String(query.owner));
        return {
          sort: () => ({
            skip: () => ({
              limit: () => ({
                lean: async () => filtered,
              }),
            }),
          }),
        };
      };
      DeliveryLog.countDocuments = async (query) =>
        storedLogs.filter((d) => String(d.owner) === String(query.owner)).length;

      const srv = http.createServer(app);
      const port = await new Promise((resolve) =>
        srv.listen(0, '127.0.0.1', () => resolve(srv.address().port))
      );

      try {
        const resA = await fetch(`http://127.0.0.1:${port}/api/deliveries`, {
          headers: { Authorization: `Bearer ${tokenA}` },
        });
        assert.equal(resA.status, 200);
        const jsonA = await resA.json();
        assert.equal(jsonA.deliveries.length, 1);
        assert.equal(jsonA.deliveries[0]._id, 'del-1');
        assert.equal(jsonA.deliveries[0].target, 'https://hooks.example.com/a?token=***');
        assert.doesNotMatch(JSON.stringify(jsonA), /alphaSecret|betaSecret|del-2/);

        const resB = await fetch(`http://127.0.0.1:${port}/api/deliveries`, {
          headers: { Authorization: `Bearer ${tokenB}` },
        });
        assert.equal(resB.status, 200);
        const jsonB = await resB.json();
        assert.equal(jsonB.deliveries.length, 1);
        assert.equal(jsonB.deliveries[0]._id, 'del-2');
        assert.equal(jsonB.deliveries[0].target, 'https://hooks.example.com/b?token=***');
        assert.doesNotMatch(JSON.stringify(jsonB), /betaSecret|alphaSecret|del-1/);
      } finally {
        User.findById = origFindById;
        DeliveryLog.find = origFind;
        DeliveryLog.countDocuments = origCount;
        await new Promise((resolve) => srv.close(resolve));
      }
    });
  });
});
