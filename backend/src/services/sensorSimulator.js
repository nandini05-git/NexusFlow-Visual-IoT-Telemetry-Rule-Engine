import mongoose from 'mongoose';
import Telemetry from '../models/Telemetry.js';
import { telemetryBus } from '../compiler/telemetryBus.js';

const DEFAULT_DURATION_MS = 60_000;
const MAX_DURATION_MS = 60_000;
const INTERVAL_MS = 1_000;
const MAX_CONCURRENT_SIMULATIONS = 25;

/**
 * Bounded Server-Side Sensor Simulator
 * Allows authenticated users (and reviewers in Public Demo Mode) to stream
 * realistic telemetry directly through MongoDB & telemetryBus for ~60s
 * without running local CLI scripts. Limited to 1 active run per user.
 */
class SensorSimulator {
  constructor() {
    this.activeSimulations = new Map();
  }

  getStatus(userId) {
    const uid = String(userId);
    const entry = this.activeSimulations.get(uid);
    if (!entry) {
      return { running: false, remainingMs: 0, count: 0 };
    }
    const remainingMs = Math.max(0, entry.expiresAt - Date.now());
    return {
      running: true,
      deviceId: entry.deviceId,
      sensorType: entry.sensorType,
      startedAt: entry.startedAt,
      expiresAt: new Date(entry.expiresAt).toISOString(),
      remainingSeconds: Math.ceil(remainingMs / 1000),
      count: entry.count,
    };
  }

  startSimulation(userId, options = {}, broadcastFn = null) {
    const uid = String(userId);

    if (this.activeSimulations.has(uid)) {
      return {
        started: false,
        alreadyRunning: true,
        message: 'A sensor simulation is already active for your account.',
        status: this.getStatus(uid),
      };
    }

    if (this.activeSimulations.size >= MAX_CONCURRENT_SIMULATIONS) {
      return {
        started: false,
        capacityExceeded: true,
        message: 'Server simulation capacity reached. Please try again shortly.',
      };
    }

    const deviceId = (options.deviceId || 'turbine-01').trim();
    const sensorType = (options.sensorType || 'temperature').trim();
    const unit = (options.unit || '°C').trim();
    const durationMs = Math.min(
      MAX_DURATION_MS,
      Math.max(1000, Number(options.durationMs) || DEFAULT_DURATION_MS)
    );
    const intervalMs = Math.max(200, Number(options.intervalMs) || INTERVAL_MS);

    let step = 0;
    let baseVal = 78.0;

    const emitReading = async () => {
      const entry = this.activeSimulations.get(uid);
      if (!entry) return;

      step++;
      // Ramp upward into breach range (>85°C) within first few readings, then oscillate realistically
      const drift = step <= 5 ? 2.4 : (Math.random() - 0.42) * 3.0;
      baseVal = Math.min(Math.max(baseVal + drift, 70.0), 96.0);
      const value = parseFloat(baseVal.toFixed(2));

      const readingDoc = {
        metadata: { deviceId, sensorType, unit, owner: uid },
        value,
        timestamp: new Date(),
      };

      let saved = readingDoc;
      if (mongoose.connection && mongoose.connection.readyState === 1) {
        try {
          const doc = await Telemetry.create(readingDoc);
          saved = doc.toObject ? doc.toObject() : doc;
        } catch (err) {
          console.warn('[SensorSimulator DB Notice]:', err.message);
        }
      }

      entry.count++;

      try {
        telemetryBus.next(saved);
      } catch (busErr) {
        console.error('[SensorSimulator Bus Error]:', busErr.message);
      }

      if (typeof broadcastFn === 'function') {
        broadcastFn({ type: 'TELEMETRY_INGEST', ownerId: uid, data: saved }, uid);
      }
    };

    const expiresAt = Date.now() + durationMs;
    const intervalId = setInterval(() => {
      emitReading();
    }, intervalMs);

    const timeoutId = setTimeout(() => {
      this.stopSimulation(uid);
    }, durationMs);

    if (intervalId.unref) intervalId.unref();
    if (timeoutId.unref) timeoutId.unref();

    this.activeSimulations.set(uid, {
      userId: uid,
      deviceId,
      sensorType,
      unit,
      startedAt: new Date().toISOString(),
      expiresAt,
      intervalId,
      timeoutId,
      count: 0,
    });

    // Emit initial reading immediately so canvas lights up right away
    emitReading();

    return {
      started: true,
      alreadyRunning: false,
      message: `Started bounded ${Math.round(durationMs / 1000)}s simulation for ${deviceId}.`,
      status: this.getStatus(uid),
    };
  }

  stopSimulation(userId) {
    const uid = String(userId);
    const entry = this.activeSimulations.get(uid);
    if (!entry) {
      return { stopped: false, message: 'No active simulation found for user.' };
    }

    clearInterval(entry.intervalId);
    clearTimeout(entry.timeoutId);
    this.activeSimulations.delete(uid);

    return {
      stopped: true,
      message: 'Sensor simulation stopped.',
      emittedCount: entry.count,
    };
  }

  stopAllSimulations() {
    for (const [uid] of this.activeSimulations.entries()) {
      this.stopSimulation(uid);
    }
    this.activeSimulations.clear();
  }
}

export const sensorSimulator = new SensorSimulator();
export default sensorSimulator;
