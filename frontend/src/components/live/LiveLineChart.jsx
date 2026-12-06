import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { Activity, Pause, Play, Wifi, WifiOff, AlertCircle, Bell } from 'lucide-react';

const DEVICE_OPTIONS = [
  'turbine-01',
  'turbine-02',
  'compressor-03',
  'generator-04',
  'pump-05',
];

const SENSOR_OPTIONS = ['temperature', 'vibration', 'pressure', 'power'];

/**
 * LiveLineChart
 * Lazy-loaded Recharts rolling-window line chart fed by WebSocket streams.
 */
export default function LiveLineChart({
  points = [],
  alertMarkers = [],
  deviceId = 'turbine-01',
  sensorType = 'temperature',
  onDeviceChange,
  onSensorChange,
  paused = false,
  onTogglePause,
  wsStatus = 'connecting',
  wsError = null,
}) {
  const statusMeta =
    wsStatus === 'connected'
      ? {
          label: 'WebSocket Live',
          bg: 'rgba(16, 185, 129, 0.2)',
          color: '#6ee7b7',
          border: 'rgba(16, 185, 129, 0.45)',
          icon: Wifi,
        }
      : wsStatus === 'error'
        ? {
            label: 'Socket Error',
            bg: 'rgba(239, 68, 68, 0.2)',
            color: '#fca5a5',
            border: 'rgba(239, 68, 68, 0.45)',
            icon: AlertCircle,
          }
        : wsStatus === 'offline'
          ? {
              label: 'Socket Offline',
              bg: 'rgba(245, 158, 11, 0.2)',
              color: '#fcd34d',
              border: 'rgba(245, 158, 11, 0.45)',
              icon: WifiOff,
            }
          : {
              label: 'Connecting...',
              bg: 'rgba(56, 189, 248, 0.2)',
              color: '#7dd3fc',
              border: 'rgba(56, 189, 248, 0.45)',
              icon: Activity,
            };

  const StatusIcon = statusMeta.icon;
  const visibleMarkers = alertMarkers.filter((m) =>
    points.some((p) => p.timeLabel === m.timeLabel)
  );

  return (
    <section
      aria-label="Live Telemetry Stream Chart"
      data-testid="live-chart-panel"
      style={{
        background: 'rgba(15, 23, 42, 0.72)',
        border: '1px solid rgba(148, 163, 184, 0.2)',
        borderRadius: '10px',
        padding: '14px',
        marginBottom: '16px',
      }}
    >
      {/* Controls & Connection Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          marginBottom: '12px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <label
              htmlFor="live-chart-device"
              style={{ fontSize: '0.78rem', color: '#cbd5e1', fontWeight: 600 }}
            >
              Device:
            </label>
            <select
              id="live-chart-device"
              value={deviceId}
              onChange={(e) => onDeviceChange?.(e.target.value)}
              className="filter-select"
            >
              {DEVICE_OPTIONS.map((dev) => (
                <option key={dev} value={dev}>
                  {dev}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <label
              htmlFor="live-chart-sensor"
              style={{ fontSize: '0.78rem', color: '#cbd5e1', fontWeight: 600 }}
            >
              Sensor:
            </label>
            <select
              id="live-chart-sensor"
              value={sensorType}
              onChange={(e) => onSensorChange?.(e.target.value)}
              className="filter-select"
            >
              {SENSOR_OPTIONS.map((sensor) => (
                <option key={sensor} value={sensor}>
                  {sensor}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            data-testid="ws-connection-badge"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '4px 10px',
              borderRadius: '999px',
              fontSize: '0.74rem',
              fontWeight: 600,
              background: statusMeta.bg,
              color: statusMeta.color,
              border: `1px solid ${statusMeta.border}`,
            }}
          >
            <StatusIcon size={13} />
            <span>{statusMeta.label}</span>
          </span>

          <button
            type="button"
            onClick={onTogglePause}
            aria-pressed={paused}
            data-testid="live-chart-pause-btn"
            className="btn-refresh-telemetry"
            style={{
              background: paused ? 'rgba(245, 158, 11, 0.22)' : 'rgba(15, 23, 42, 0.85)',
              color: paused ? '#fcd34d' : '#e2e8f0',
              borderColor: paused ? 'rgba(245, 158, 11, 0.45)' : 'rgba(148, 163, 184, 0.35)',
            }}
          >
            {paused ? <Play size={13} /> : <Pause size={13} />}
            <span>{paused ? 'Resume' : 'Pause'}</span>
          </button>
        </div>
      </div>

      {/* Error State */}
      {wsError && (
        <div className="telemetry-error-box" role="alert" style={{ marginBottom: '10px' }}>
          <AlertCircle size={15} />
          <span>{wsError}</span>
        </div>
      )}

      {/* Alert Marker Legend */}
      {alertMarkers.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.74rem',
            color: '#fdba74',
            marginBottom: '8px',
          }}
        >
          <Bell size={13} />
          <span>
            {alertMarkers.length} rule alert marker{alertMarkers.length > 1 ? 's' : ''} recorded in
            window
          </span>
        </div>
      )}

      {/* Empty State or Recharts Live Chart */}
      {points.length === 0 ? (
        <div className="empty-telemetry" data-testid="live-chart-empty" style={{ minHeight: '220px' }}>
          <Activity size={26} className="text-cyan" />
          <p>
            Waiting for live WebSocket readings for <code>{deviceId}</code> ({sensorType})...
          </p>
          <p className="subtext">
            {paused
              ? 'Stream updates are paused. Click Resume to resume plotting live data.'
              : 'Click Simulate Sensor in the top toolbar or send authenticated readings to /api/ingest.'}
          </p>
        </div>
      ) : (
        <div
          data-testid="live-telemetry-chart"
          style={{ width: '100%', height: '240px', minWidth: '280px' }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.16)" />
              <XAxis
                dataKey="timeLabel"
                stroke="#94a3b8"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                minTickGap={24}
              />
              <YAxis
                stroke="#94a3b8"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                domain={['auto', 'auto']}
                width={44}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: 'rgba(56, 189, 248, 0.45)',
                  borderRadius: '8px',
                  color: '#f8fafc',
                  fontSize: '0.78rem',
                }}
                formatter={(val) => [`${val}${points[0]?.unit ? ` ${points[0].unit}` : ''}`, sensorType]}
              />
              {visibleMarkers.map((marker) => (
                <ReferenceLine
                  key={marker.id}
                  x={marker.timeLabel}
                  stroke="#f97316"
                  strokeDasharray="4 4"
                  label={{ value: 'ALERT', position: 'top', fill: '#fdba74', fontSize: 10 }}
                />
              ))}
              <Line
                type="monotone"
                dataKey="value"
                stroke="#38bdf8"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
