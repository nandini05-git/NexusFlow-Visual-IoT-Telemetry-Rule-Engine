import { describe, it, expect } from 'vitest';
import {
  MAX_WINDOW_POINTS,
  appendTelemetryPoint,
  appendTelemetryBatch,
  computeWindowStats,
  recordAlertMarker,
} from './telemetryWindow.js';

describe('Telemetry Rolling Window Helpers', () => {
  it('1. Appends matching readings and maintains fixed rolling window capacity (<= 100 points)', () => {
    let points = [];
    for (let i = 1; i <= 125; i++) {
      points = appendTelemetryPoint(
        points,
        {
          deviceId: 'turbine-01',
          sensorType: 'temperature',
          unit: '°C',
          value: 70 + i * 0.1,
          timestamp: new Date(1700000000000 + i * 1000).toISOString(),
        },
        { deviceId: 'turbine-01', sensorType: 'temperature' }
      );
    }

    expect(points).toHaveLength(MAX_WINDOW_POINTS);
    expect(points[0].value).toBeCloseTo(72.6, 2); // first 25 trimmed
    expect(points[99].value).toBeCloseTo(82.5, 2);
  });

  it('2. Filters out mismatched deviceId/sensorType and invalid numeric values', () => {
    let points = [];
    points = appendTelemetryPoint(
      points,
      { deviceId: 'turbine-02', sensorType: 'temperature', value: 88 },
      { deviceId: 'turbine-01', sensorType: 'temperature' }
    );
    points = appendTelemetryPoint(
      points,
      { metadata: { deviceId: 'turbine-01', sensorType: 'vibration' }, value: 3.1 },
      { deviceId: 'turbine-01', sensorType: 'temperature' }
    );
    points = appendTelemetryPoint(
      points,
      { metadata: { deviceId: 'turbine-01', sensorType: 'temperature' }, value: 'not-a-number' },
      { deviceId: 'turbine-01', sensorType: 'temperature' }
    );

    expect(points).toHaveLength(0);
  });

  it('3. Handles batch appends and computes latest, min, max, avg accurately', () => {
    const emptyStats = computeWindowStats([]);
    expect(emptyStats.count).toBe(0);
    expect(emptyStats.latest).toBeNull();
    expect(emptyStats.avg).toBeNull();

    const batch = [
      { metadata: { deviceId: 'turbine-01', sensorType: 'temperature', unit: '°C' }, value: 72 },
      { metadata: { deviceId: 'turbine-01', sensorType: 'temperature', unit: '°C' }, value: 90 },
      { metadata: { deviceId: 'turbine-01', sensorType: 'temperature', unit: '°C' }, value: 81 },
    ];
    const points = appendTelemetryBatch([], batch, {
      deviceId: 'turbine-01',
      sensorType: 'temperature',
    });

    const stats = computeWindowStats(points);
    expect(stats.count).toBe(3);
    expect(stats.latest).toBe(81);
    expect(stats.min).toBe(72);
    expect(stats.max).toBe(90);
    expect(stats.avg).toBe(81);
    expect(stats.unit).toBe('°C');
  });

  it('4. Records alert markers filtered by device/sensor and caps length', () => {
    let markers = [];
    markers = recordAlertMarker(
      markers,
      {
        _id: 'a-other',
        ruleName: 'Pump Alert',
        reading: { metadata: { deviceId: 'pump-05', sensorType: 'pressure' }, value: 2 },
      },
      { deviceId: 'turbine-01', sensorType: 'temperature' }
    );
    expect(markers).toHaveLength(0);

    for (let i = 0; i < 30; i++) {
      markers = recordAlertMarker(
        markers,
        {
          _id: `a-${i}`,
          ruleName: 'Overheat Sentinel',
          reading: { metadata: { deviceId: 'turbine-01', sensorType: 'temperature' }, value: 91 },
          triggeredAt: new Date(1700000000000 + i * 1000).toISOString(),
        },
        { deviceId: 'turbine-01', sensorType: 'temperature' }
      );
    }

    expect(markers).toHaveLength(25);
    expect(markers[0].id).toBe('a-5');
  });
});
