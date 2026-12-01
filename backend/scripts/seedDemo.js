#!/usr/bin/env node

/**
 * NexusFlow Idempotent Demo Seeder
 *
 * Provisions the demonstration user and 3 industrial rule templates
 * using shared ensureDemoSeeded helper.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { getMongoUri } from '../src/config/env.js';
import { ensureDemoSeeded, DEMO_USER } from '../src/services/demoSeeder.js';

dotenv.config();

const MONGO_URI = getMongoUri();

async function seedDemo() {
  console.log('================================================================');
  console.log('           NexusFlow Demo Data Seeding Utility');
  console.log('================================================================');

  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log('[MongoDB] Connected to database...');

    const result = await ensureDemoSeeded({ replaceExistingGraphs: true });
    console.log(
      `[Demo User] ${result.userCreated ? 'Created' : 'Verified'} user: ${result.email} (id: ${result.userId})`
    );
    console.log(`[Demo Templates] Provisioned ${result.templatesSeeded} starter rule graphs.`);

    console.log('\n================================================================');
    console.log(' DEMO SEEDING COMPLETE!');
    console.log(` Login Email:    ${DEMO_USER.email}`);
    console.log(` Login Password: ${DEMO_USER.password}`);
    console.log('================================================================\n');
  } catch (err) {
    console.error('[Seed Error]:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
}

seedDemo();
