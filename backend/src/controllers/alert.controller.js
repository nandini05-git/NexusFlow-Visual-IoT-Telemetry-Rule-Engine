import AlertEvent from '../models/AlertEvent.js';
import { maskWebhookUrl } from '../utils/maskSecrets.js';

/**
 * Alert Event Controller
 *
 * Provides endpoints for retrieving triggered rule alerts.
 */

// GET /api/alerts?graphId=&limit=
export const getAlerts = async (req, res, next) => {
  try {
    const { graphId, limit } = req.query;
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);

    const query = { owner: req.user._id };
    if (graphId) {
      query.graphId = graphId;
    }

    const alerts = await AlertEvent.find(query)
      .select('-__v')
      .sort({ triggeredAt: -1 })
      .limit(parsedLimit)
      .lean();

    const safeAlerts = alerts.map((a) =>
      String(a.actionType || '').toLowerCase() === 'webhook' && a.target
        ? { ...a, target: maskWebhookUrl(a.target) }
        : a
    );

    return res.status(200).json({
      success: true,
      count: safeAlerts.length,
      data: safeAlerts,
    });
  } catch (error) {
    next(error);
  }
};
