import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Canvas from '../components/Canvas';
import Sidebar from '../components/Sidebar';
import DeliveriesPanel from '../components/DeliveriesPanel';
import LiveStatCards from '../components/live/LiveStatCards';
import { graphActivityStore } from '../utils/graphActivityStore';
import {
  MAX_WINDOW_POINTS,
  appendTelemetryPoint,
  appendTelemetryBatch,
  computeWindowStats,
  recordAlertMarker,
} from '../utils/telemetryWindow';
import { checkHealth, getTelemetry, getTelemetryStats } from '../api/client';
import {
  fetchAlerts,
  fetchUserGraphs,
  deleteRuleGraph,
  updateRuleGraph,
  startSensorSimulation,
  stopSensorSimulation,
  getSimulationStatus,
} from '../api/graphs';
import { useAuth } from '../context/AuthContext';
import {
  Activity,
  Database,
  RefreshCw,
  LogOut,
  User as UserIcon,
  Radio,
  AlertCircle,
  X,
  Clock,
  Layers,
  Bell,
  FolderOpen,
  Trash2,
  Edit3,
  Check,
  Zap,
  Send,
  ExternalLink,
  Play,
  Square,
  Info,
} from 'lucide-react';

const LiveLineChart = lazy(() => import('../components/live/LiveLineChart'));

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Health Status
  const [healthStatus, setHealthStatus] = useState({
    status: 'checking',
    database: 'checking',
    service: '',
    demoMode: false,
    registrationEnabled: true,
    error: null,
  });
  const [isRefreshingHealth, setIsRefreshingHealth] = useState(false);

  // Built-in Bounded Sensor Simulation State
  const [simStatus, setSimStatus] = useState({
    running: false,
    remainingSeconds: 0,
    count: 0,
  });
  const [simLoading, setSimLoading] = useState(false);
  const [simNotice, setSimNotice] = useState(null);

  // Telemetry Feed, Live WS Rolling Window & Fallback Stats
  const [recentTelemetry, setRecentTelemetry] = useState([]);
  const [telemetryStats, setTelemetryStats] = useState(null);
  const [telemetryLoading, setTelemetryLoading] = useState(true);
  const [telemetryError, setTelemetryError] = useState(null);
  const [selectedDevice, setSelectedDevice] = useState('');
  const [statsMinutes, setStatsMinutes] = useState(60);
  const [showDataPanel, setShowDataPanel] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  // Live WS Stream State (B-15)
  const [wsStatus, setWsStatus] = useState(() => graphActivityStore.getStoreState().wsStatus);
  const [wsError, setWsError] = useState(() => graphActivityStore.getStoreState().wsError);
  const [liveDevice, setLiveDevice] = useState('turbine-01');
  const [liveSensor, setLiveSensor] = useState('temperature');
  const [livePaused, setLivePaused] = useState(false);
  const [livePoints, setLivePoints] = useState([]);
  const [liveAlertMarkers, setLiveAlertMarkers] = useState([]);
  const pendingWsRef = useRef([]);
  const rafIdRef = useRef(null);
  const livePausedRef = useRef(livePaused);

  useEffect(() => {
    livePausedRef.current = livePaused;
  }, [livePaused]);

  const isSocketOnline = wsStatus === 'connected';
  const liveWindowStats = computeWindowStats(livePoints);

  // Alerts Panel State (Week 2 Day 2)
  const [showAlertsPanel, setShowAlertsPanel] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsError, setAlertsError] = useState(null);

  // My Graphs Panel State (Week 2 Day 2)
  const [showGraphsPanel, setShowGraphsPanel] = useState(false);
  const [userGraphs, setUserGraphs] = useState([]);
  const [graphsLoading, setGraphsLoading] = useState(false);
  const [graphsError, setGraphsError] = useState(null);
  const [editingGraphId, setEditingGraphId] = useState(null);
  const [renamedTitle, setRenamedTitle] = useState('');

  // Deliveries Panel State (Week 4 Day 1)
  const [showDeliveriesPanel, setShowDeliveriesPanel] = useState(false);

  // Fetch Health Check
  const fetchHealth = useCallback(async () => {
    setIsRefreshingHealth(true);
    try {
      const data = await checkHealth();
      setHealthStatus({
        status: data.status === 'ok' ? 'online' : 'degraded',
        database: data.database || 'unknown',
        service: data.service || 'NexusFlow Engine',
        demoMode: Boolean(data.demoMode),
        registrationEnabled: data.registrationEnabled !== false,
        error: null,
      });
    } catch (err) {
      setHealthStatus({
        status: 'offline',
        database: 'unreachable',
        service: 'NexusFlow Engine',
        demoMode: false,
        registrationEnabled: true,
        error: err.message || 'Cannot connect to backend',
      });
    } finally {
      setIsRefreshingHealth(false);
    }
  }, []);

  const refreshSimStatus = useCallback(async () => {
    try {
      const res = await getSimulationStatus();
      if (res?.status) {
        setSimStatus(res.status);
      }
    } catch {
      // Non-critical status poll
    }
  }, []);

  const handleToggleSimulation = async () => {
    setSimLoading(true);
    setSimNotice(null);
    try {
      if (simStatus.running) {
        await stopSensorSimulation();
        setSimStatus({ running: false, remainingSeconds: 0, count: 0 });
      } else {
        const res = await startSensorSimulation({
          deviceId: 'turbine-01',
          sensorType: 'temperature',
          unit: '°C',
        });
        if (res?.status) {
          setSimStatus(res.status);
        }
        fetchTelemetryData();
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Simulation action failed';
      setSimNotice(msg);
      refreshSimStatus();
    } finally {
      setSimLoading(false);
    }
  };

  // Fetch Recent Telemetry & Stats (Refreshes every 5s)
  const fetchTelemetryData = useCallback(async () => {
    try {
      setTelemetryError(null);
      const [telRes, statsRes] = await Promise.all([
        getTelemetry(selectedDevice, 12),
        getTelemetryStats(selectedDevice, statsMinutes),
      ]);

      if (telRes && telRes.data) {
        setRecentTelemetry(telRes.data);
      }
      if (statsRes && statsRes.stats) {
        setTelemetryStats(statsRes.stats);
      }
      setLastUpdated(new Date());
    } catch (err) {
      console.warn('Telemetry fetch notice:', err.response?.data?.message || err.message);
      setTelemetryError(err.response?.data?.message || 'Unable to fetch recent telemetry records.');
    } finally {
      setTelemetryLoading(false);
    }
  }, [selectedDevice, statsMinutes]);

  // Fetch Triggered Alerts (Polls every 5s)
  const loadAlerts = useCallback(async () => {
    try {
      setAlertsError(null);
      const res = await fetchAlerts({ limit: 50 });
      if (res && res.data) {
        setAlerts(res.data);
      }
    } catch (err) {
      console.warn('Alerts fetch notice:', err.response?.data?.message || err.message);
      setAlertsError(err.response?.data?.message || 'Unable to load alerts.');
    } finally {
      setAlertsLoading(false);
    }
  }, []);

  // Fetch User Saved Graphs
  const loadUserGraphs = useCallback(async () => {
    setGraphsLoading(true);
    setGraphsError(null);
    try {
      const res = await fetchUserGraphs();
      if (res && res.data) {
        setUserGraphs(res.data);
      }
    } catch (err) {
      setGraphsError(err.response?.data?.message || err.message || 'Failed to load saved graphs.');
    } finally {
      setGraphsLoading(false);
    }
  }, []);

  // Subscribe to WebSocket status, live telemetry window (rAF throttled) & real-time alerts
  useEffect(() => {
    const unsubStore = graphActivityStore.subscribeStore((state) => {
      setWsStatus(state.wsStatus);
      setWsError(state.wsError);
    });

    const flushPending = () => {
      rafIdRef.current = null;
      if (livePausedRef.current || pendingWsRef.current.length === 0) {
        pendingWsRef.current = [];
        return;
      }
      const events = pendingWsRef.current.splice(0);
      setLivePoints((prev) => {
        let next = prev;
        for (const evt of events) {
          if (evt.kind === 'single') {
            next = appendTelemetryPoint(next, evt.reading, {
              deviceId: liveDevice,
              sensorType: liveSensor,
              maxPoints: MAX_WINDOW_POINTS,
            });
          } else if (evt.kind === 'batch') {
            next = appendTelemetryBatch(next, evt.readings, {
              deviceId: liveDevice,
              sensorType: liveSensor,
              maxPoints: MAX_WINDOW_POINTS,
            });
          }
        }
        return next;
      });
    };

    const unsubTelemetry = graphActivityStore.subscribeTelemetry((evt) => {
      if (livePausedRef.current) return;
      pendingWsRef.current.push(evt);
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(flushPending);
      }
    });

    const unsubAlerts = graphActivityStore.subscribeAlertEvents((alert) => {
      if (alert) {
        setAlerts((prev) => {
          if (alert._id && prev.some((a) => a._id === alert._id)) return prev;
          return [alert, ...prev].slice(0, 50);
        });
        if (!livePausedRef.current) {
          setLiveAlertMarkers((prev) =>
            recordAlertMarker(prev, alert, { deviceId: liveDevice, sensorType: liveSensor })
          );
        }
      }
    });

    return () => {
      unsubStore();
      unsubTelemetry();
      unsubAlerts();
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [liveDevice, liveSensor]);

  const handleLiveDeviceChange = (newDevice) => {
    pendingWsRef.current = [];
    setLivePoints([]);
    setLiveAlertMarkers([]);
    setLiveDevice(newDevice);
    graphActivityStore.setTelemetryFilter({ deviceId: newDevice, sensorType: liveSensor });
  };

  const handleLiveSensorChange = (newSensor) => {
    pendingWsRef.current = [];
    setLivePoints([]);
    setLiveAlertMarkers([]);
    setLiveSensor(newSensor);
    graphActivityStore.setTelemetryFilter({ deviceId: liveDevice, sensorType: newSensor });
  };

  // Initial loads and offline fallback timers
  useEffect(() => {
    fetchHealth();
    loadAlerts();
    loadUserGraphs();
    refreshSimStatus();
    if (!isSocketOnline) {
      fetchTelemetryData();
    } else {
      setTelemetryLoading(false);
    }

    // Telemetry HTTP polling acts ONLY as fallback when WebSocket is offline
    const interval = setInterval(() => {
      if (!isSocketOnline) {
        fetchTelemetryData();
      }
      loadAlerts();
    }, 5000);

    // Health check every 15 seconds
    const healthInterval = setInterval(() => {
      fetchHealth();
    }, 15000);

    return () => {
      clearInterval(interval);
      clearInterval(healthInterval);
    };
  }, [
    isSocketOnline,
    fetchHealth,
    fetchTelemetryData,
    loadAlerts,
    loadUserGraphs,
    refreshSimStatus,
  ]);

  // Countdown tick while built-in simulation is active
  useEffect(() => {
    if (!simStatus.running) return;
    const tick = setInterval(() => {
      refreshSimStatus();
    }, 1000);
    return () => clearInterval(tick);
  }, [simStatus.running, refreshSimStatus]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Delete graph handler
  const handleDeleteGraph = async (id, name) => {
    if (window.confirm(`Are you sure you want to delete rule graph '${name}'?`)) {
      try {
        await deleteRuleGraph(id);
        loadUserGraphs();
      } catch (err) {
        alert(`Delete failed: ${err.message}`);
      }
    }
  };

  // Rename graph handler
  const handleSaveRename = async (id) => {
    if (!renamedTitle.trim()) return;
    try {
      await updateRuleGraph(id, { name: renamedTitle.trim() });
      setEditingGraphId(null);
      setRenamedTitle('');
      loadUserGraphs();
    } catch (err) {
      alert(`Rename failed: ${err.message}`);
    }
  };

  return (
    <div className="nexus-app-container">
      {/* Top Navigation Header for Dashboard */}
      <header className="nexus-header">
        <div className="header-left">
          <Link to="/" className="brand-logo" title="Back to Landing Page">
            <Radio className="brand-icon" size={24} />
          </Link>
          <div>
            <h1 className="brand-title">NexusFlow</h1>
            <p className="brand-tagline">Visual IoT Telemetry & Rule Engine</p>
          </div>
          <span className="version-pill">
            {healthStatus.demoMode ? 'Public Demo Sandbox' : 'v1.0 • Live Engine'}
          </span>
        </div>

        <div className="header-right">
          {/* Built-in Bounded Sensor Simulator Button */}
          <button
            onClick={handleToggleSimulation}
            disabled={simLoading}
            className={`toggle-drawer-btn ${simStatus.running ? 'active' : ''}`}
            style={{
              borderColor: simStatus.running
                ? 'rgba(34, 197, 94, 0.6)'
                : 'rgba(56, 189, 248, 0.35)',
              background: simStatus.running
                ? 'rgba(34, 197, 94, 0.16)'
                : 'rgba(56, 189, 248, 0.12)',
              color: simStatus.running ? '#86efac' : '#7dd3fc',
            }}
            title={
              simNotice ||
              'Stream simulated Turbine-01 telemetry for ~60s directly into the active engine'
            }
          >
            {simStatus.running ? (
              <>
                <Square size={13} />
                <span>Stop Sim ({simStatus.remainingSeconds}s)</span>
              </>
            ) : (
              <>
                <Play size={14} />
                <span>Simulate Sensor</span>
              </>
            )}
          </button>
          {/* Backend Status Badge */}
          <div
            className={`status-badge ${
              healthStatus.status === 'online'
                ? 'status-online'
                : healthStatus.status === 'checking'
                  ? 'status-checking'
                  : 'status-offline'
            }`}
            title={
              healthStatus.error
                ? `Error: ${healthStatus.error}`
                : `Backend: ${healthStatus.status} | DB: ${healthStatus.database}`
            }
          >
            <div className="status-indicator-dot" />
            <div className="status-text-group">
              <span className="status-label">
                {healthStatus.status === 'online' && 'Backend Online'}
                {healthStatus.status === 'checking' && 'Connecting...'}
                {healthStatus.status === 'offline' && 'Backend Offline'}
              </span>
              <span className="db-subtext">
                <Database size={11} className="inline-icon" /> DB: {healthStatus.database}
              </span>
            </div>
            <button
              onClick={fetchHealth}
              disabled={isRefreshingHealth}
              className="refresh-btn"
              title="Refresh backend status"
              aria-label="Refresh backend status"
            >
              <RefreshCw size={13} className={isRefreshingHealth ? 'spin' : ''} />
            </button>
          </div>

          {/* Triggered Alerts Drawer Toggle */}
          <button
            onClick={() => {
              setShowAlertsPanel(!showAlertsPanel);
              if (showDataPanel) setShowDataPanel(false);
              if (showGraphsPanel) setShowGraphsPanel(false);
              if (showDeliveriesPanel) setShowDeliveriesPanel(false);
            }}
            className={`toggle-drawer-btn ${showAlertsPanel ? 'active' : ''}`}
            title="Inspect triggered rule alerts log"
          >
            <Bell size={15} className={alerts.length > 0 ? 'text-orange pulse-icon' : ''} />
            <span>Alerts</span>
            {alerts.length > 0 && (
              <span
                className="telemetry-count-badge"
                style={{ background: 'rgba(194, 65, 12, 0.45)', color: '#fed7aa' }}
              >
                {alerts.length}
              </span>
            )}
          </button>

          {/* Outbound Deliveries Drawer Toggle */}
          <button
            onClick={() => {
              setShowDeliveriesPanel(!showDeliveriesPanel);
              if (showAlertsPanel) setShowAlertsPanel(false);
              if (showDataPanel) setShowDataPanel(false);
              if (showGraphsPanel) setShowGraphsPanel(false);
            }}
            className={`toggle-drawer-btn ${showDeliveriesPanel ? 'active' : ''}`}
            title="Inspect outbound webhook & SMS delivery logs"
          >
            <Send size={15} className="text-cyan" />
            <span>Deliveries</span>
          </button>

          {/* My Graphs Drawer Toggle */}
          <button
            onClick={() => {
              setShowGraphsPanel(!showGraphsPanel);
              if (showDataPanel) setShowDataPanel(false);
              if (showAlertsPanel) setShowAlertsPanel(false);
              loadUserGraphs();
            }}
            className={`toggle-drawer-btn ${showGraphsPanel ? 'active' : ''}`}
            title="Manage saved rule graphs"
          >
            <FolderOpen size={15} className="text-purple" />
            <span>My Graphs</span>
            {userGraphs.length > 0 && (
              <span
                className="telemetry-count-badge"
                style={{ background: 'rgba(168, 85, 247, 0.25)', color: '#c084fc' }}
              >
                {userGraphs.length}
              </span>
            )}
          </button>

          {/* Telemetry Live Feed Toggle */}
          <button
            onClick={() => {
              setShowDataPanel(!showDataPanel);
              if (showAlertsPanel) setShowAlertsPanel(false);
              if (showGraphsPanel) setShowGraphsPanel(false);
            }}
            className={`toggle-drawer-btn ${showDataPanel ? 'active' : ''}`}
            title="Inspect live telemetry & aggregation stats"
          >
            <Activity size={15} className="pulse-icon text-cyan" />
            <span>Telemetry</span>
            {(isSocketOnline ? livePoints.length : telemetryStats?.count) > 0 && (
              <span className="telemetry-count-badge">
                {isSocketOnline ? livePoints.length : telemetryStats.count}
              </span>
            )}
          </button>

          {/* User Profile & Logout */}
          <div className="dashboard-user-menu">
            <div className="user-profile-tag" title={user?.email}>
              <div className="user-avatar-circle">
                <UserIcon size={14} className="text-cyan" />
              </div>
              <span className="user-display-name">{user?.name || 'Engineer'}</span>
            </div>
            <button onClick={handleLogout} className="logout-btn" title="Log out of session">
              <LogOut size={16} />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Public Demo Sandbox Banner */}
      {healthStatus.demoMode && (
        <div
          role="status"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '8px 16px',
            background: 'rgba(245, 158, 11, 0.12)',
            borderBottom: '1px solid rgba(245, 158, 11, 0.35)',
            color: '#fcd34d',
            fontSize: '0.82rem',
            fontWeight: 500,
          }}
        >
          <Info size={15} />
          <span>
            <strong>Public Demo Mode:</strong> Shared sandbox environment. Graphs are capped at 5
            per user, outbound webhooks are restricted to allow-listed hosts, and data may be
            periodically reset.
          </span>
        </div>
      )}

      {simNotice && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '6px 16px',
            background: 'rgba(239, 68, 68, 0.12)',
            borderBottom: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#fca5a5',
            fontSize: '0.8rem',
          }}
        >
          <AlertCircle size={14} />
          <span>{simNotice}</span>
        </div>
      )}

      {/* Main Workspace Layout */}
      <div className="nexus-workspace">
        <Sidebar />
        <main className="nexus-canvas-container">
          <Canvas />
        </main>
      </div>

      {/* Alerts Log Drawer (Week 2 Day 2) */}
      {showAlertsPanel && (
        <div className="alerts-drawer-day2">
          <div className="drawer-header">
            <div className="drawer-title">
              <Bell size={18} className="text-orange" />
              <div>
                <h3>Triggered Rule Alerts</h3>
                <span className="drawer-subtitle">
                  Polling /api/alerts every 5 seconds • {alerts.length} total events
                </span>
              </div>
            </div>
            <button
              onClick={() => setShowAlertsPanel(false)}
              className="drawer-close"
              aria-label="Close alerts drawer"
            >
              <X size={18} />
            </button>
          </div>

          <div className="drawer-content" style={{ padding: '16px', overflowY: 'auto', flex: 1 }}>
            {alertsError && (
              <div className="telemetry-error-box">
                <AlertCircle size={16} />
                <span>{alertsError}</span>
              </div>
            )}

            {alertsLoading && alerts.length === 0 ? (
              <div className="empty-telemetry">
                <RefreshCw size={24} className="spin text-orange" />
                <p>Loading triggered alerts log...</p>
              </div>
            ) : alerts.length === 0 ? (
              <div className="empty-telemetry">
                <Zap size={28} className="text-muted" />
                <p>No alerts triggered yet.</p>
                <p className="subtext">
                  Activate a rule graph and ingest matching telemetry readings (e.g. run{' '}
                  <code>npm run mock</code>).
                </p>
              </div>
            ) : (
              alerts.map((al) => (
                <div
                  key={al._id}
                  className={`alert-item-card ${al.actionType === 'webhook' ? 'webhook' : ''}`}
                >
                  <div className="alert-card-top">
                    <span className="alert-rule-title">{al.ruleName}</span>
                    <span className={`alert-badge ${al.actionType}`}>
                      {al.actionType === 'sms_alert' ? 'SMS Alert' : 'REST Webhook'}
                    </span>
                  </div>
                  <p className="alert-message-text">{al.message}</p>
                  <div className="alert-card-footer">
                    <span>
                      Target: <code>{al.target || 'N/A'}</code>
                    </span>
                    <span>{new Date(al.triggeredAt).toLocaleTimeString()}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* My Graphs Manager Drawer (Week 2 Day 2) */}
      {showGraphsPanel && (
        <div className="graphs-drawer-day2">
          <div className="drawer-header">
            <div className="drawer-title">
              <FolderOpen size={18} className="text-purple" />
              <div>
                <h3>My Rule Graphs</h3>
                <span className="drawer-subtitle">
                  Manage saved React Flow graphs & deployment states
                </span>
              </div>
            </div>
            <button
              onClick={() => setShowGraphsPanel(false)}
              className="drawer-close"
              aria-label="Close saved graphs drawer"
            >
              <X size={18} />
            </button>
          </div>

          <div className="drawer-content" style={{ padding: '16px', overflowY: 'auto', flex: 1 }}>
            {graphsError && (
              <div className="telemetry-error-box">
                <AlertCircle size={16} />
                <span>{graphsError}</span>
              </div>
            )}

            {graphsLoading && userGraphs.length === 0 ? (
              <div className="empty-telemetry">
                <RefreshCw size={24} className="spin text-purple" />
                <p>Loading your saved graphs...</p>
              </div>
            ) : userGraphs.length === 0 ? (
              <div className="empty-telemetry">
                <Layers size={28} className="text-muted" />
                <p>No saved graphs found.</p>
                <p className="subtext">
                  Construct a pipeline on the canvas and click "Save to Server".
                </p>
              </div>
            ) : (
              userGraphs.map((g) => (
                <div key={g._id} className="graph-item-card">
                  <div className="graph-item-header">
                    {editingGraphId === g._id ? (
                      <div style={{ display: 'flex', gap: '6px', flex: 1, marginRight: '8px' }}>
                        <input
                          type="text"
                          value={renamedTitle}
                          onChange={(e) => setRenamedTitle(e.target.value)}
                          className="toolbar-name-input"
                          style={{ flex: 1, padding: '3px 8px' }}
                          autoFocus
                        />
                        <button
                          onClick={() => handleSaveRename(g._id)}
                          className="btn-graph-action"
                          style={{ width: 'auto', padding: '3px 8px' }}
                          title="Save Rename"
                        >
                          <Check size={13} className="text-green" />
                        </button>
                        <button
                          onClick={() => setEditingGraphId(null)}
                          className="btn-graph-action"
                          style={{ width: 'auto', padding: '3px 8px' }}
                          title="Cancel"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ) : (
                      <span className="graph-item-title">{g.name}</span>
                    )}
                    <span className={`toolbar-status-badge ${g.status || 'draft'}`}>
                      <span className="status-dot" />
                      {g.status === 'active' ? 'Active' : 'Draft'}
                    </span>
                  </div>

                  <div className="graph-item-meta">
                    <span>
                      Updated: {new Date(g.updatedAt).toLocaleDateString()}{' '}
                      {new Date(g.updatedAt).toLocaleTimeString()}
                    </span>
                    <span>
                      {' '}
                      • {g.graph?.nodes?.length || 0} nodes, {g.graph?.edges?.length || 0} edges
                    </span>
                  </div>

                  <div className="graph-actions-row">
                    <button
                      onClick={() => {
                        setShowGraphsPanel(false);
                      }}
                      className="btn-graph-action"
                      title="Open on Canvas"
                    >
                      <ExternalLink size={13} />
                      <span>Select on Canvas</span>
                    </button>

                    <button
                      onClick={() => {
                        setEditingGraphId(g._id);
                        setRenamedTitle(g.name);
                      }}
                      className="btn-graph-action"
                      title="Rename graph"
                    >
                      <Edit3 size={13} />
                      <span>Rename</span>
                    </button>

                    <button
                      onClick={() => handleDeleteGraph(g._id, g.name)}
                      className="btn-graph-action delete"
                      title="Delete rule graph"
                    >
                      <Trash2 size={13} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Live Telemetry & Stats Panel Drawer */}
      {showDataPanel && (
        <div className="telemetry-drawer-day3">
          <div className="drawer-header">
            <div className="drawer-title">
              <Activity size={18} className="text-cyan" />
              <div>
                <h3>
                  {isSocketOnline
                    ? 'Live Telemetry Stream & Rolling Stats'
                    : 'Recent Telemetry (Offline Polling Fallback)'}
                </h3>
                <span className="drawer-subtitle">
                  {isSocketOnline
                    ? 'Authenticated WebSocket feed • 100-point rolling window'
                    : `WebSocket offline — HTTP polling fallback every 5s${lastUpdated ? ` (Updated ${lastUpdated.toLocaleTimeString()})` : ''}`}
                </span>
              </div>
            </div>
            <button
              onClick={() => setShowDataPanel(false)}
              className="drawer-close"
              aria-label="Close telemetry drawer"
            >
              <X size={18} />
            </button>
          </div>

          <div className="drawer-content">
            {isSocketOnline ? (
              <>
                <LiveStatCards stats={liveWindowStats} modeLabel="in WS window" />
                <Suspense
                  fallback={
                    <div className="empty-telemetry" style={{ minHeight: '220px' }}>
                      <RefreshCw size={24} className="spin text-cyan" />
                      <p>Loading live chart component...</p>
                    </div>
                  }
                >
                  <LiveLineChart
                    points={livePoints}
                    alertMarkers={liveAlertMarkers}
                    deviceId={liveDevice}
                    sensorType={liveSensor}
                    onDeviceChange={handleLiveDeviceChange}
                    onSensorChange={handleLiveSensorChange}
                    paused={livePaused}
                    onTogglePause={() => setLivePaused((p) => !p)}
                    wsStatus={wsStatus}
                    wsError={wsError}
                  />
                </Suspense>
              </>
            ) : (
              <>
                <div className="drawer-filters-row" style={{ marginBottom: '12px', padding: 0, borderBottom: 'none' }}>
                  <div className="filter-group">
                    <label htmlFor="filter-device-select">Filter Device:</label>
                    <select
                      id="filter-device-select"
                      value={selectedDevice}
                      onChange={(e) => setSelectedDevice(e.target.value)}
                      className="filter-select"
                    >
                      <option value="">All Ingested Devices</option>
                      <option value="turbine-01">turbine-01</option>
                      <option value="turbine-02">turbine-02</option>
                      <option value="compressor-03">compressor-03</option>
                      <option value="generator-04">generator-04</option>
                      <option value="pump-05">pump-05</option>
                    </select>
                  </div>

                  <div className="filter-group">
                    <label htmlFor="filter-window-select">Time Window:</label>
                    <select
                      id="filter-window-select"
                      value={statsMinutes}
                      onChange={(e) => setStatsMinutes(Number(e.target.value))}
                      className="filter-select"
                    >
                      <option value="15">Last 15 minutes</option>
                      <option value="60">Last 1 hour</option>
                      <option value="360">Last 6 hours</option>
                      <option value="1440">Last 24 hours</option>
                    </select>
                  </div>

                  <button
                    onClick={fetchTelemetryData}
                    className="btn-refresh-telemetry"
                    title="Manual refresh"
                  >
                    <RefreshCw size={13} className={telemetryLoading ? 'spin' : ''} />
                    <span>Refresh</span>
                  </button>
                </div>

                <LiveStatCards
                  stats={
                    telemetryStats
                      ? {
                          count: telemetryStats.count,
                          latest: recentTelemetry[0]?.value ?? null,
                          min: telemetryStats.min,
                          max: telemetryStats.max,
                          avg: telemetryStats.avg,
                          unit: recentTelemetry[0]?.metadata?.unit || '',
                        }
                      : null
                  }
                  modeLabel="from HTTP poll"
                />

                {telemetryError && (
                  <div className="telemetry-error-box">
                    <AlertCircle size={16} />
                    <span>{telemetryError}</span>
                  </div>
                )}

                {telemetryLoading && recentTelemetry.length === 0 ? (
                  <div className="empty-telemetry">
                    <RefreshCw size={24} className="spin text-cyan" />
                    <p>Loading fallback telemetry from MongoDB Time-Series collection...</p>
                  </div>
                ) : recentTelemetry.length === 0 ? (
                  <div className="empty-telemetry">
                    <Database size={28} className="text-muted" />
                    <p>No telemetry records found for this filter.</p>
                    <p className="subtext">
                      Run <code>npm run mock</code> in <code>/backend</code> or click{' '}
                      <strong>Simulate Sensor</strong> to stream telemetry.
                    </p>
                  </div>
                ) : (
                  <div className="telemetry-table-wrapper">
                    <table className="telemetry-table">
                      <thead>
                        <tr>
                          <th>Time</th>
                          <th>Device ID</th>
                          <th>Sensor</th>
                          <th>Recorded Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentTelemetry.map((row) => (
                          <tr key={row._id || Math.random()}>
                            <td className="timestamp-cell">
                              <Clock size={12} className="inline-icon" />
                              <span>{new Date(row.timestamp).toLocaleTimeString()}</span>
                            </td>
                            <td>
                              <code className="device-tag">{row.metadata?.deviceId || '-'}</code>
                            </td>
                            <td>
                              <span className="sensor-tag">{row.metadata?.sensorType || '-'}</span>
                            </td>
                            <td className="font-semibold text-cyan">
                              {row.value}{' '}
                              <span className="unit-text">{row.metadata?.unit || ''}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Deliveries Drawer (Week 4 Day 1) */}
      <DeliveriesPanel isOpen={showDeliveriesPanel} onClose={() => setShowDeliveriesPanel(false)} />
    </div>
  );
}
