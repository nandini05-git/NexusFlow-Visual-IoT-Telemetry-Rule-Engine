import mongoose from 'mongoose';
import { getMongoUri, isProduction } from './env.js';

/**
 * Verifies or provisions the native MongoDB Time-Series collection.
 * Handles managed MongoDB (e.g. Atlas M0) least-privilege errors gracefully.
 */
export const verifyTimeSeriesCollection = async (connection) => {
  if (!connection || !connection.db) return;

  try {
    const db = connection.db;
    const collections = await db.listCollections({ name: 'telemetries' }).toArray();

    // Check optional retention / TTL setting via env
    const retentionDays = parseInt(process.env.TELEMETRY_RETENTION_DAYS, 10);
    const expireAfterSeconds =
      Number.isFinite(retentionDays) && retentionDays > 0 ? retentionDays * 86400 : undefined;

    const timeseriesOptions = {
      timeField: 'timestamp',
      metaField: 'metadata',
      granularity: 'seconds',
    };

    if (collections.length === 0) {
      try {
        await db.createCollection('telemetries', {
          timeseries: timeseriesOptions,
          ...(expireAfterSeconds ? { expireAfterSeconds } : {}),
        });
        console.log(
          `[MongoDB] Created native Time-Series collection: "telemetries" (timeField: timestamp, metaField: metadata, granularity: seconds${
            expireAfterSeconds ? `, TTL: ${retentionDays}d` : ''
          })`
        );
      } catch (createErr) {
        if (createErr.code === 48 || createErr.codeName === 'NamespaceExists') {
          console.log('[MongoDB] Collection "telemetries" already initialized.');
        } else if (
          createErr.code === 13 ||
          createErr.codeName === 'Unauthorized' ||
          /not authorized|requires.*privilege|unauthorized/i.test(createErr.message)
        ) {
          console.error(
            `[MongoDB] Privilege Error: Database user lacks "createCollection" privilege on "${db.databaseName}". ` +
              `Native Time-Series collection "telemetries" requires MongoDB 5.0+ (supported on Atlas M0 Free Tier) and ` +
              `"dbAdmin" role (or pre-creating "telemetries" with timeField="timestamp", metaField="metadata", granularity="seconds" via Atlas UI).`
          );
        } else {
          console.warn('[MongoDB] Notice on creating timeseries collection:', createErr.message);
        }
      }
    } else {
      const coll = collections[0];
      const isTimeSeries = coll.type === 'timeseries' || !!coll.options?.timeseries;
      console.log(
        `[MongoDB] Verified collection "telemetries": type="${coll.type || 'normal'}", isTimeSeries=${isTimeSeries}`,
        coll.options?.timeseries ? JSON.stringify(coll.options.timeseries) : ''
      );

      if (!isTimeSeries) {
        console.warn(
          '[MongoDB] Warning: Existing "telemetries" collection is not a native Time-Series collection.'
        );
      }

      // If retention is configured, apply collMod if needed
      if (expireAfterSeconds) {
        try {
          await db.command({ collMod: 'telemetries', expireAfterSeconds });
          console.log(
            `[MongoDB] Applied TTL retention: ${retentionDays} days (${expireAfterSeconds}s) to "telemetries"`
          );
        } catch (ttlErr) {
          console.warn('[MongoDB] Notice applying TTL retention setting:', ttlErr.message);
        }
      }
    }
  } catch (err) {
    console.warn('[MongoDB] Collection verification check error:', err.message);
  }
};

export const connectDB = async () => {
  const mongoURI = getMongoUri();

  try {
    const conn = await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[MongoDB] Connected successfully: ${conn.connection.host}`);

    // Verify native Time-Series collection on startup
    await verifyTimeSeriesCollection(conn.connection);

    return conn;
  } catch (error) {
    console.error(`[MongoDB] Connection error: ${error.message}`);
    if (isProduction()) {
      throw new Error(`Database connection failed in production: ${error.message}`);
    }
    console.warn(
      `[MongoDB] Running without persistent DB connection. Set valid MONGO_URI in .env to persist telemetry.`
    );
    return null;
  }
};

export const getDBStatus = () => {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
};
