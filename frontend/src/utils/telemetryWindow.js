/**
 * Rolling-window telemetry helpers for live Recharts visualization.
 */

export const MAX_WINDOW_POINTS = 100;
export const MAX_ALERT_MARKERS = 25;

export const extractReadingParts = (reading) => {
  if (!reading || typeof reading !== 'object') return null;
  const meta = reading.metadata || {};
  const deviceId = String(reading.deviceId || meta.deviceId || '').trim();
  const sensorType = String(reading.sensorType || meta.sensorType || '').trim();
  const unit = String(reading.unit ?? meta.unit ?? '').trim();
  const numericValue = Number(reading.value);
  if (!deviceId || !sensorType || Number.isNaN(numericValue)) return null;

  const tsMs = reading.timestamp ? new Date(reading.timestamp).getTime() : Date.now();
  const safeTs = Number.isNaN(tsMs) ? Date.now() : tsMs;
  const iso = new Date(safeTs).toISOString();
  const timeLabel = new Date(safeTs).toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return {
    id: reading._id || `${safeTs}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: iso,
    tsMs: safeTs,
    timeLabel,
    deviceId,
    sensorType,
    unit,
    value: numericValue,
  };
};

export const appendTelemetryPoint = (
  windowPoints = [],
  reading,
  { deviceId = '', sensorType = '', maxPoints = MAX_WINDOW_POINTS } = {}
) => {
  const part = extractReadingParts(reading);
  if (!part) return windowPoints;

  if (deviceId && part.deviceId !== deviceId) return windowPoints;
  if (sensorType && part.sensorType !== sensorType) return windowPoints;

  const next = [...windowPoints, part];
  if (next.length > maxPoints) {
    return next.slice(next.length - maxPoints);
  }
  return next;
};

export const appendTelemetryBatch = (windowPoints = [], readings = [], options = {}) => {
  if (!Array.isArray(readings) || readings.length === 0) return windowPoints;
  let current = windowPoints;
  for (const reading of readings) {
    current = appendTelemetryPoint(current, reading, options);
  }
  return current;
};

export const computeWindowStats = (windowPoints = []) => {
  if (!Array.isArray(windowPoints) || windowPoints.length === 0) {
    return { count: 0, latest: null, min: null, max: null, avg: null, unit: '' };
  }

  let min = Infinity;
  let max = -Infinity;
  let sum = 0;

  for (const pt of windowPoints) {
    const v = Number(pt.value);
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }

  const latestPt = windowPoints[windowPoints.length - 1];
  return {
    count: windowPoints.length,
    latest: Number(latestPt.value.toFixed(2)),
    min: Number(min.toFixed(2)),
    max: Number(max.toFixed(2)),
    avg: Number((sum / windowPoints.length).toFixed(2)),
    unit: latestPt.unit || '',
  };
};

export const recordAlertMarker = (
  markers = [],
  alertEvent,
  { deviceId = '', sensorType = '', maxMarkers = MAX_ALERT_MARKERS } = {}
) => {
  if (!alertEvent || typeof alertEvent !== 'object') return markers;
  const reading = alertEvent.reading || {};
  const meta = reading.metadata || {};
  const rDevice = String(reading.deviceId || meta.deviceId || '').trim();
  const rSensor = String(reading.sensorType || meta.sensorType || '').trim();

  if (deviceId && rDevice && rDevice !== deviceId) return markers;
  if (sensorType && rSensor && rSensor !== sensorType) return markers;

  const tsMs = alertEvent.triggeredAt ? new Date(alertEvent.triggeredAt).getTime() : Date.now();
  const safeTs = Number.isNaN(tsMs) ? Date.now() : tsMs;
  const timeLabel = new Date(safeTs).toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const next = [
    ...markers,
    {
      id: alertEvent._id || `alert-${safeTs}-${Math.random().toString(36).slice(2, 6)}`,
      tsMs: safeTs,
      timeLabel,
      ruleName: alertEvent.ruleName || 'Alert',
    },
  ];

  return next.length > maxMarkers ? next.slice(next.length - maxMarkers) : next;
};
