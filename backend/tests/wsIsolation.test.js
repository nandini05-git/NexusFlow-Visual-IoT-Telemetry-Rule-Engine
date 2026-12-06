import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { WebSocket } from 'ws';
import { getJwtSecret } from '../src/config/env.js';
import { activityTracker } from '../src/services/activityTracker.js';
import { server as wsHttpServer, broadcastTelemetry } from '../server.js';

const CONTROL_TYPES = new Set([
  'CONNECTION_ESTABLISHED',
  'AUTHENTICATED',
  'GRAPH_SUBSCRIBED',
  'TELEMETRY_SUBSCRIBED',
  'ALERTS_SUBSCRIBED',
  'DELIVERIES_SUBSCRIBED',
  'pong',
  'ERROR',
]);

describe('SEC-01: WebSocket Authentication & Per-User Data Isolation', () => {
  beforeEach(() => {
    activityTracker.reset();
  });

  const openClient = (port) =>
    new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      const messages = [];
      ws.on('message', (raw) => {
        messages.push(JSON.parse(raw.toString()));
      });
      ws.on('open', () => resolve({ ws, messages }));
      ws.on('error', reject);
    });

  it('1. Unauthenticated sockets receive errors on subscribe attempts and NEVER receive telemetry, alerts, or deliveries', async () => {
    const port = await new Promise((resolve) =>
      wsHttpServer.listen(0, () => resolve(wsHttpServer.address().port))
    );

    try {
      const { ws: anonWs, messages: anonMsgs } = await openClient(port);

      // Attempt privileged subscriptions without a token
      anonWs.send(JSON.stringify({ type: 'subscribeGraph', graphId: 'graph-A' }));
      anonWs.send(JSON.stringify({ type: 'subscribeTelemetry', deviceId: 'turbine-01' }));
      anonWs.send(JSON.stringify({ type: 'subscribeAlerts' }));
      anonWs.send(JSON.stringify({ type: 'subscribeDeliveries' }));
      anonWs.send(JSON.stringify({ type: 'auth', token: 'forged.jwt.token' }));

      await new Promise((r) => setTimeout(r, 80));

      // Attempt to emit telemetry, activity, alerts, and deliveries across server
      broadcastTelemetry(
        {
          type: 'TELEMETRY_INGEST',
          ownerId: 'user-A',
          data: { metadata: { deviceId: 'turbine-01', sensorType: 'temperature', owner: 'user-A' }, value: 94.2 },
        },
        'user-A'
      );
      broadcastTelemetry(
        {
          type: 'TELEMETRY_INGEST',
          data: { metadata: { deviceId: 'turbine-01', sensorType: 'temperature' }, value: 72.1 },
        },
        null
      );
      activityTracker.recordNodeActivity('graph-A', 'user-A', 'src-1', 94.2);
      activityTracker.recordRuleFired('graph-A', 'user-A', 'act-1');
      activityTracker.recordAlert('graph-A', 'user-A', { _id: 'a1', message: 'Secret alert' });
      activityTracker.recordDelivery('graph-A', 'user-A', { _id: 'd1', target: 'https://secret.hook' });

      await new Promise((r) => setTimeout(r, 60));

      const dataMsgs = anonMsgs.filter((m) => !CONTROL_TYPES.has(m.type));
      assert.equal(dataMsgs.length, 0, 'Unauthenticated socket must receive zero data events');

      const errorMsgs = anonMsgs.filter((m) => m.type === 'ERROR');
      assert.ok(errorMsgs.length >= 4, 'Unauthenticated subscribe requests should receive ERROR');

      anonWs.close();
    } finally {
      await new Promise((resolve) => wsHttpServer.close(resolve));
    }
  });

  it('2. User A receives only User A telemetry/alerts/deliveries; User B receives NOTHING even with matching deviceId', async () => {
    const secret = getJwtSecret();
    const tokenA = jwt.sign({ id: 'user-A' }, secret, { expiresIn: '1h' });
    const tokenB = jwt.sign({ id: 'user-B' }, secret, { expiresIn: '1h' });

    const port = await new Promise((resolve) =>
      wsHttpServer.listen(0, () => resolve(wsHttpServer.address().port))
    );

    try {
      const clientA = await openClient(port);
      const clientB = await openClient(port);

      // Both subscribe to SAME deviceId & sensorType, plus alerts/deliveries/graphs
      clientA.ws.send(JSON.stringify({ type: 'subscribeGraph', graphId: 'graph-A', token: tokenA }));
      clientA.ws.send(
        JSON.stringify({
          type: 'subscribeTelemetry',
          deviceId: 'turbine-01',
          sensorType: 'temperature',
        })
      );
      clientA.ws.send(JSON.stringify({ type: 'subscribeAlerts' }));
      clientA.ws.send(JSON.stringify({ type: 'subscribeDeliveries' }));

      clientB.ws.send(JSON.stringify({ type: 'subscribeGraph', graphId: 'graph-B', token: tokenB }));
      clientB.ws.send(
        JSON.stringify({
          type: 'subscribeTelemetry',
          deviceId: 'turbine-01',
          sensorType: 'temperature',
        })
      );
      clientB.ws.send(JSON.stringify({ type: 'subscribeAlerts' }));
      clientB.ws.send(JSON.stringify({ type: 'subscribeDeliveries' }));

      await new Promise((r) => setTimeout(r, 100));

      // Emit telemetry, batch telemetry, alert, ruleFired, and delivery exclusively for User A
      broadcastTelemetry(
        {
          type: 'TELEMETRY_INGEST',
          ownerId: 'user-A',
          data: {
            metadata: { deviceId: 'turbine-01', sensorType: 'temperature', unit: '°C', owner: 'user-A' },
            value: 91.5,
            timestamp: new Date().toISOString(),
          },
        },
        'user-A'
      );
      broadcastTelemetry(
        {
          type: 'TELEMETRY_BATCH_INGEST',
          ownerId: 'user-A',
          count: 1,
          readings: [
            {
              metadata: { deviceId: 'turbine-01', sensorType: 'temperature', owner: 'user-A' },
              value: 93.1,
              timestamp: new Date().toISOString(),
            },
          ],
        },
        'user-A'
      );
      // Telemetry for User A on DIFFERENT device should respect User A's deviceId filter
      broadcastTelemetry(
        {
          type: 'TELEMETRY_INGEST',
          ownerId: 'user-A',
          data: {
            metadata: { deviceId: 'pump-05', sensorType: 'pressure', owner: 'user-A' },
            value: 14.2,
          },
        },
        'user-A'
      );
      // Unowned reading should reach neither User A nor User B
      broadcastTelemetry(
        {
          type: 'TELEMETRY_INGEST',
          data: { metadata: { deviceId: 'turbine-01', sensorType: 'temperature' }, value: 80.0 },
        },
        null
      );

      activityTracker.recordRuleFired('graph-A', 'user-A', 'act-1');
      activityTracker.recordAlert('graph-A', 'user-A', {
        _id: 'alert-user-a',
        ruleName: 'User A Rule',
        message: 'Overheat 91.5C',
      });
      activityTracker.recordDelivery('graph-A', 'user-A', {
        _id: 'del-user-a',
        status: 'success',
        actionType: 'sms',
      });

      await new Promise((r) => setTimeout(r, 100));

      const dataA = clientA.messages.filter((m) => !CONTROL_TYPES.has(m.type));
      const dataB = clientB.messages.filter((m) => !CONTROL_TYPES.has(m.type));

      assert.equal(dataB.length, 0, 'User B must NEVER receive User A telemetry, alerts, or deliveries');

      assert.ok(dataA.some((m) => m.type === 'TELEMETRY_INGEST' && m.data?.value === 91.5));
      assert.ok(dataA.some((m) => m.type === 'TELEMETRY_BATCH_INGEST' && m.count === 1));
      assert.ok(
        !dataA.some((m) => m.data?.metadata?.deviceId === 'pump-05'),
        'Subscription filter should exclude non-matching deviceId pump-05'
      );
      assert.ok(
        !dataA.some((m) => m.data?.value === 80.0),
        'Unowned readings must never be broadcast globally'
      );
      assert.ok(dataA.some((m) => m.type === 'ruleFired' && m.graphId === 'graph-A'));
      assert.ok(dataA.some((m) => m.type === 'alertTriggered' && m.alert?._id === 'alert-user-a'));
      assert.ok(dataA.some((m) => m.type === 'deliveryLogged' && m.delivery?._id === 'del-user-a'));

      clientA.ws.close();
      clientB.ws.close();
    } finally {
      await new Promise((resolve) => wsHttpServer.close(resolve));
    }
  });
});
