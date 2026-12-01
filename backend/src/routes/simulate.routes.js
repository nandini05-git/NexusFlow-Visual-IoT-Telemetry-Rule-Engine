import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  startSimulation,
  stopSimulation,
  getSimulationStatus,
} from '../controllers/simulate.controller.js';

const router = express.Router();

router.use(requireAuth);

router.post('/start', startSimulation);
router.post('/stop', stopSimulation);
router.get('/status', getSimulationStatus);

export default router;
