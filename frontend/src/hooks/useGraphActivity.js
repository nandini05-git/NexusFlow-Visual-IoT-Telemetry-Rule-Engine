import { useState, useEffect, useCallback, useRef } from 'react';
import { graphActivityStore } from '../utils/graphActivityStore';
import { useAuth } from '../context/AuthContext';

const resolveWebSocketUrl = () => {
  const explicitWs = import.meta.env.VITE_WS_URL;
  if (explicitWs && explicitWs.trim()) {
    return explicitWs.trim().replace(/\/+$/, '');
  }

  const apiUrl = import.meta.env.VITE_API_URL;
  if (apiUrl && apiUrl.trim()) {
    return apiUrl.trim().replace(/\/+$/, '').replace(/^http/i, 'ws');
  }

  // Fallback: derive wss:// or ws:// from current browser origin via /ws proxy path
  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}/ws`;
};

/**
 * useGraphActivity Hook
 * Connects to the backend WebSocket stream, maintains a proxy-safe heartbeat,
 * routes nodeActivity and ruleFired events to graphActivityStore, and provides
 * real-time metrics for the canvas status strip.
 */
export function useGraphActivity(currentGraphId, _isGraphActive = false) {
  const { token } = useAuth();
  const [storeState, setStoreState] = useState(() => graphActivityStore.getStoreState());
  const socketRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const heartbeatTimerRef = useRef(null);

  // Sync active graph ID with the activity store
  useEffect(() => {
    graphActivityStore.setActiveGraph(currentGraphId);
  }, [currentGraphId]);

  // Subscribe to general store state changes (events/sec, last alert time, toggle)
  useEffect(() => {
    return graphActivityStore.subscribeStore((newState) => {
      setStoreState(newState);
    });
  }, []);

  // Connect & maintain WebSocket connection
  const connectSocket = useCallback(() => {
    if (typeof window === 'undefined') return;

    const wsUrl = resolveWebSocketUrl();
    graphActivityStore.setWsStatus('connecting', null);

    try {
      const socket = new WebSocket(wsUrl);
      socketRef.current = socket;

      socket.onopen = () => {
        graphActivityStore.setWsStatus('connected', null);
        const jwtToken = token || localStorage.getItem('nexusflow_token');
        const filter = graphActivityStore.getStoreState().telemetryFilter || {};

        if (jwtToken) {
          socket.send(JSON.stringify({ type: 'auth', token: jwtToken }));
          socket.send(JSON.stringify({ type: 'subscribeAlerts', token: jwtToken }));
          socket.send(
            JSON.stringify({
              type: 'subscribeTelemetry',
              deviceId: filter.deviceId || null,
              sensorType: filter.sensorType || null,
              token: jwtToken,
            })
          );
        }

        // Subscribe to the currently loaded graph if open
        if (currentGraphId && jwtToken) {
          socket.send(
            JSON.stringify({
              type: 'subscribeGraph',
              graphId: currentGraphId,
              token: jwtToken,
            })
          );
        }

        // Keep connection alive behind hosted reverse proxies (25s ping)
        if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'pong') return;

          if (data.type === 'nodeActivity') {
            graphActivityStore.processNodeActivity(data.graphId, data.nodes);
          } else if (data.type === 'ruleFired') {
            graphActivityStore.processRuleFired(data.graphId, data.nodeId, data.at);
          } else if (data.type === 'TELEMETRY_INGEST' && data.data) {
            graphActivityStore.emitIncomingTelemetry({ kind: 'single', reading: data.data });
          } else if (data.type === 'TELEMETRY_BATCH_INGEST' && Array.isArray(data.readings)) {
            graphActivityStore.emitIncomingTelemetry({ kind: 'batch', readings: data.readings });
          } else if (data.type === 'alertTriggered' && data.alert) {
            graphActivityStore.emitIncomingAlert(data.alert);
          } else if (data.type === 'ERROR') {
            graphActivityStore.setWsStatus(graphActivityStore.wsStatus, data.message || 'WebSocket error');
          }
        } catch {
          // Non-JSON message ignored
        }
      };

      socket.onclose = () => {
        socketRef.current = null;
        graphActivityStore.setWsStatus('offline', null);
        if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
        // Auto-reconnect with 2s backoff
        reconnectTimerRef.current = setTimeout(connectSocket, 2000);
      };

      socket.onerror = () => {
        graphActivityStore.setWsStatus('error', 'WebSocket connection disrupted');
        socket.close();
      };
    } catch (err) {
      graphActivityStore.setWsStatus('error', err.message || 'Failed to open WebSocket');
      console.warn('[useGraphActivity WS Connection Error]:', err.message);
    }
  }, [currentGraphId, token]);

  useEffect(() => {
    connectSocket();

    return () => {
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
  }, [connectSocket]);

  // Update telemetry subscription over existing socket when device/sensor selector changes
  useEffect(() => {
    return graphActivityStore.onTelemetryFilterChange((filter) => {
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(
          JSON.stringify({
            type: 'subscribeTelemetry',
            deviceId: filter.deviceId || null,
            sensorType: filter.sensorType || null,
          })
        );
      }
    });
  }, []);

  // Update subscription when graph ID changes on an existing socket
  useEffect(() => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN && currentGraphId) {
      socketRef.current.send(
        JSON.stringify({
          type: 'subscribeGraph',
          graphId: currentGraphId,
          token: token || localStorage.getItem('nexusflow_token'),
        })
      );
    }
  }, [currentGraphId, token]);

  const toggleLiveActivity = useCallback(() => {
    graphActivityStore.setLiveActivityEnabled(!storeState.liveActivityEnabled);
  }, [storeState.liveActivityEnabled]);

  return {
    ...storeState,
    toggleLiveActivity,
  };
}
