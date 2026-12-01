import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.routes.js';
import ingestRoutes from './routes/ingest.routes.js';
import graphRoutes from './routes/graph.routes.js';
import alertRoutes from './routes/alert.routes.js';
import deliveryRoutes from './routes/delivery.routes.js';
import simulateRoutes from './routes/simulate.routes.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { authLimiter, apiLimiter, ingestLimiter } from './middleware/rateLimiters.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { isOriginAllowed } from './config/env.js';

dotenv.config();

const app = express();

// Trust first reverse-proxy hop (Render, Railway, Nginx, Cloudflare) for accurate rate-limiting & IP logging
app.set('trust proxy', process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || 1 : 1);

// Security headers with Helmet
app.use(helmet());

// Unique Request ID & structured request duration logger
app.use(requestIdMiddleware);

// Strict origin CORS policy (uses CLIENT_ORIGIN; rejects unauthorized origins)
app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      const corsErr = new Error(`CORS policy: Origin "${origin}" is not permitted.`);
      corsErr.statusCode = 403;
      corsErr.isOperational = true;
      return callback(corsErr, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key', 'X-Request-Id'],
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Root route
app.get('/', (req, res) => {
  res.json({
    name: 'NexusFlow API',
    version: '1.0.0',
    description: 'Visual IoT Telemetry & Rule Engine API',
    endpoints: {
      health: 'GET /api/health',
      authRegister: 'POST /api/auth/register',
      authLogin: 'POST /api/auth/login',
      authMe: 'GET /api/auth/me',
      ingest: 'POST /api/ingest',
      ingestBatch: 'POST /api/ingest/batch',
      telemetry: 'GET /api/telemetry?deviceId=&sensorType=&from=&to=&limit= (Protected)',
      telemetryStats: 'GET /api/telemetry/stats?deviceId=&minutes= (Protected)',
      graphs: 'GET,POST /api/graphs (Protected)',
      graphDetail: 'GET,PUT,DELETE /api/graphs/:id (Protected)',
      graphCompile: 'POST /api/graphs/:id/compile (Protected)',
      graphActivate: 'POST /api/graphs/:id/activate (Protected)',
      graphDeactivate: 'POST /api/graphs/:id/deactivate (Protected)',
      graphsActive: 'GET /api/graphs/active (Protected)',
      alerts: 'GET /api/alerts?graphId=&limit= (Protected)',
      deliveries: 'GET /api/deliveries?graphId=&status=&limit= (Protected)',
      testAction: 'POST /api/actions/test (Protected)',
      simulateStart: 'POST /api/simulate/start (Protected)',
      simulateStop: 'POST /api/simulate/stop (Protected)',
      simulateStatus: 'GET /api/simulate/status (Protected)',
    },
  });
});

// Auth, Ingestion, Rule Graph, Alert, Delivery & Simulator routes with targeted rate limiters
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api', ingestLimiter, ingestRoutes);
app.use('/api', apiLimiter, deliveryRoutes);
app.use('/api/simulate', apiLimiter, simulateRoutes);
app.use('/api/graphs', apiLimiter, graphRoutes);
app.use('/api/alerts', apiLimiter, alertRoutes);

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
