#!/usr/bin/env node

/**
 * NexusFlow Nightly / Scheduled Demo Cleanup Script
 *
 * Safely clears accumulated telemetry, alert events, delivery logs, and
 * optionally non-demo user accounts, then restores clean starter templates
 * for the public demonstration account.
 *
 * Usage:
 *   node scripts/resetDemo.js
 *   RESET_ALL_USERS=true node scripts/resetDemo.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../src/models/User.js';
import RuleGraph from '../src/models/RuleGraph.js';
import AlertEvent from '../src/models/AlertEvent.js';
import DeliveryLog from '../src/models/DeliveryLog.js';
import { verifyTimeSeriesCollection } from '../src/config/db.js';
import { getMongoUri } from '../src/config/env.js';
import { ensureDemoSeeded, DEMO_USER } from '../src/services/demoSeeder.js';

dotenv.config();

const MONGO_URI = getMongoUri();

async function resetDemo() {
  console.log('================================================================');
  console.log('           NexusFlow Demo Environment Cleanup Utility');
  console.log(`           Timestamp: ${new Date().toISOString()}`);
  console.log('================================================================');

  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    const db = mongoose.connection.db;
    console.log(`[MongoDB] Connected to database "${db.databaseName}"`);

    // 1. Clear accumulated telemetry safely
    try {
      const telResult = await db.collection('telemetries').deleteMany({});
      console.log(`[Cleanup] Removed ${telResult.deletedCount ?? 0} telemetry readings.`);
    } catch (tsErr) {
      console.warn(
        `[Cleanup] deleteMany on telemetries failed (${tsErr.message}); attempting drop & recreate...`
      );
      try {
        await db.collection('telemetries').drop();
        await verifyTimeSeriesCollection(mongoose.connection);
        console.log('[Cleanup] Dropped and recreated native Time-Series collection "telemetries".');
      } catch (dropErr) {
        console.warn('[Cleanup] Could not drop telemetries collection:', dropErr.message);
      }
    }

    // 2. Clear alert logs & outbound delivery logs
    const alertRes = await AlertEvent.deleteMany({});
    console.log(`[Cleanup] Removed ${alertRes.deletedCount} AlertEvent documents.`);

    const deliveryRes = await DeliveryLog.deleteMany({});
    console.log(`[Cleanup] Removed ${deliveryRes.deletedCount} DeliveryLog documents.`);

    // 3. Optionally purge non-demo user accounts & their graphs
    if (process.env.RESET_ALL_USERS === 'true') {
      const nonDemoUsers = await User.find({ email: { $ne: DEMO_USER.email } }).select('_id');
      const nonDemoIds = nonDemoUsers.map((u) => u._id);

      if (nonDemoIds.length > 0) {
        const graphRes = await RuleGraph.deleteMany({ owner: { $in: nonDemoIds } });
        const userRes = await User.deleteMany({ _id: { $in: nonDemoIds } });
        console.log(
          `[Cleanup] Removed ${userRes.deletedCount} transient users and ${graphRes.deletedCount} user graphs.`
        );
      }
    }

    // 4. Restore clean demo user and 3 draft templates
    const seedRes = await ensureDemoSeeded({ replaceExistingGraphs: true });
    console.log(
      `[Restore] Demo account "${seedRes.email}" reset with ${seedRes.templatesSeeded} clean draft templates.`
    );

    console.log('================================================================');
    console.log(' DEMO CLEANUP COMPLETE!');
    console.log('================================================================');
  } catch (err) {
    console.error('[Reset Error]:', err.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection && mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
  }
}

resetDemo();
