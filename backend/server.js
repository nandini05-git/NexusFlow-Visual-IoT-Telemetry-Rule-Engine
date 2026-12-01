import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from './src/app.js';
import { connectDB } from './src/config/db.js';
import {
  validateEnv,
  getJwtSecret,
  isOriginAllowed,
  isProduction,
  isDemoMode,
} from './src/config/env.js';
import ruleRunner from './src/compiler/ruleRunner.js';
import activityTracker from './src/services/activityTracker.js';
import sensorSimulator from './src/services/sensorSimulator.js';
import { ensureDemoSeeded } from './src/services/demoSeeder.js';

const PORT = process.env.PORT || 5000;
const WS_HEARTBEAT_MS = parseInt(process.env.WS_HEARTBEAT_MS, 10) || 30000;

// Create HTTP server
export const server = http.createServer(app);

// Setup WebSocket server with strict origin enforcement & reverse-proxy support
export const wss = new WebSocketServer({
  server,
  verifyClient: ({ req }, done) => {
    const origin = req.headers.origin;
    if (origin) {
      if (!isOriginAllowed(origin)) {
        return done(false, 403, 'WebSocket origin not allowed');
      }
      return done(true);
    }

    // In production, require an Origin header on WebSocket handshakes unless explicitly allowed
    if (isProduction() && process.env.ALLOW_WS_NO_ORIGIN !== 'true') {
      return done(false, 403, 'Origin header required for WebSocket connections in production');
    }
    return done(true);
  },
});

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  let secret;
  try {
    secret = getJwtSecret();
  } catch {
    ws.close(1011, 'Server configuration error');
    return;
  }

  // Parse URL query parameters if present (?token=...&graphId=...)
  try {
    const hostHeader = req.headers.host || '127.0.0.1';
    const urlObj = new URL(req.url, `http://${hostHeader}`);
    const token = urlObj.searchParams.get('token');
    const graphId = urlObj.searchParams.get('graphId');
    if (token) {
      try {
        const decoded = jwt.verify(token, secret);
        const userId = decoded.id || decoded.userId;
        if (userId) {
          activityTracker.registerSocket(ws, userId, graphId);
        }
      } catch {
        // Token invalid, proceed as unsubscribed connection
      }
    }
  } catch {
    // Malformed request URL
  }

  ws.send(
    JSON.stringify({
      type: 'CONNECTION_ESTABLISHED',
      message: 'Connected to NexusFlow telemetry stream',
      timestamp: new Date().toISOString(),
    })
  );

  // Handle graph subscription & heartbeat messages from browser client
  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw);

      if (msg.type === 'ping') {
        ws.isAlive = true;
        ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
        return;
      }

      if (msg.type === 'subscribeGraph' || msg.type === 'auth') {
        const token = msg.token;
        if (token) {
          try {
            const decoded = jwt.verify(token, secret);
            const userId = decoded.id || decoded.userId;
            if (userId) {
              activityTracker.registerSocket(ws, userId, msg.graphId);
              ws.send(
                JSON.stringify({
                  type: 'GRAPH_SUBSCRIBED',
                  graphId: msg.graphId,
                  timestamp: new Date().toISOString(),
                })
              );
            }
          } catch {
            ws.send(JSON.stringify({ type: 'ERROR', message: 'Invalid token for graph subscription' }));
          }
        } else if (msg.graphId && ws.ownerId) {
          activityTracker.subscribeGraph(ws, msg.graphId);
        }
      }
    } catch {
      // Ignored non-JSON messages
    }
  });

  ws.on('close', () => {
    activityTracker.unregisterSocket(ws);
  });

  ws.on('error', (err) => {
    console.error(`[WebSocket] Client error: ${err.message}`);
  });
});

// Keep idle hosted WebSocket connections alive behind reverse proxies (Render, Cloudflare, Nginx)
const heartbeatInterval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) {
      return ws.terminate();
    }
    ws.isAlive = false;
    ws.ping();
  });
}, WS_HEARTBEAT_MS);
if (heartbeatInterval.unref) heartbeatInterval.unref();

wss.on('close', () => {
  clearInterval(heartbeatInterval);
});

// Broadcast helper for controllers
export const broadcastTelemetry = (payload) => {
  const data = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  });
};

app.set('broadcastTelemetry', broadcastTelemetry);

// Start server
export const startServer = async () => {
  // Fail fast if production environment secrets/origins are missing or placeholders
  validateEnv();

  const conn = await connectDB();

  // Auto-seed demo user and starter templates when running in DEMO_MODE=true
  if (isDemoMode() && conn) {
    try {
      const seedRes = await ensureDemoSeeded({ replaceExistingGraphs: false });
      console.log(
        `[Demo Mode] Verified demo sandbox (${seedRes.email}, userCreated=${seedRes.userCreated}, templatesSeeded=${seedRes.templatesSeeded})`
      );
    } catch (seedErr) {
      console.warn('[Demo Mode] Auto-seed notice:', seedErr.message);
    }
  }

  return new Promise((resolve) => {
    server.listen(PORT, () => {
      console.log(`===============================================`);
      console.log(`  NexusFlow Backend running on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
      console.log(`  Health Endpoint: /api/health`);
      console.log(`  Telemetry Ingest: /api/ingest`);
      console.log(`  WebSocket Telemetry Stream: active (heartbeat ${WS_HEARTBEAT_MS}ms)`);
      if (isDemoMode()) {
        console.log(`  DEMO_MODE: ENABLED (Public Sandbox Protections Active)`);
      }
      console.log(`===============================================`);
      resolve(server);
    });
  });
};

// Graceful shutdown handler
export const gracefulShutdown = async (signal = 'SIGINT') => {
  console.log(`\n[Shutdown] ${signal} signal received: initiating graceful shutdown...`);

  try {
    // 1. Stop all active sensor simulations and rule runner pipelines
    sensorSimulator.stopAllSimulations();
    ruleRunner.stopAll();
    console.log('[Shutdown] Active simulations and rule pipelines stopped.');

    // 2. Stop heartbeat and disconnect WebSocket clients
    clearInterval(heartbeatInterval);
    if (wss) {
      wss.clients.forEach((client) => {
        client.close(1001, 'Server shutting down');
      });
      wss.close();
      console.log('[Shutdown] WebSocket server closed.');
    }

    // 3. Close HTTP server
    await new Promise((resolve) => {
      server.close(() => {
        console.log('[Shutdown] HTTP server closed.');
        resolve();
      });
    });

    // 4. Close MongoDB connection
    if (mongoose.connection && mongoose.connection.readyState !== 0) {
      await mongoose.connection.close(false);
      console.log('[Shutdown] MongoDB connection closed.');
    }

    console.log('[Shutdown] Graceful shutdown complete.');
  } catch (err) {
    console.error('[Shutdown Error]:', err.message);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM').then(() => process.exit(0)));
process.on('SIGINT', () => gracefulShutdown('SIGINT').then(() => process.exit(0)));

// If executed directly, start the server
if (process.argv[1] && process.argv[1].endsWith('server.js')) {
  startServer().catch((err) => {
    console.error(`\n[FATAL STARTUP ERROR]\n${err.message}\n`);
    process.exit(1);
  });
}
