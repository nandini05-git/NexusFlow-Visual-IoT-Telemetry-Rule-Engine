import sensorSimulator from '../services/sensorSimulator.js';

// POST /api/simulate/start (Protected)
export const startSimulation = (req, res) => {
  const { deviceId, sensorType, unit, durationMs } = req.body || {};
  const broadcastTelemetry = req.app.get('broadcastTelemetry');

  const result = sensorSimulator.startSimulation(
    req.user._id,
    { deviceId, sensorType, unit, durationMs },
    broadcastTelemetry
  );

  if (result.alreadyRunning) {
    return res.status(409).json({
      success: false,
      message: result.message,
      status: result.status,
    });
  }

  if (result.capacityExceeded) {
    return res.status(429).json({
      success: false,
      message: result.message,
    });
  }

  return res.status(200).json({
    success: true,
    message: result.message,
    status: result.status,
  });
};

// POST /api/simulate/stop (Protected)
export const stopSimulation = (req, res) => {
  const result = sensorSimulator.stopSimulation(req.user._id);
  return res.status(200).json({
    success: true,
    ...result,
  });
};

// GET /api/simulate/status (Protected)
export const getSimulationStatus = (req, res) => {
  const status = sensorSimulator.getStatus(req.user._id);
  return res.status(200).json({
    success: true,
    status,
  });
};
