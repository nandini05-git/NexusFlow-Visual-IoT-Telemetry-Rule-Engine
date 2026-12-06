import React from 'react';
import { Activity, ArrowDownRight, ArrowUpRight, TrendingUp } from 'lucide-react';

/**
 * LiveStatCards
 * Displays Latest, Min, Max, and Average computed over the active window.
 */
export default function LiveStatCards({ stats, modeLabel = 'in rolling window' }) {
  const safe = stats || { count: 0, latest: null, min: null, max: null, avg: null, unit: '' };
  const unitSuffix = safe.unit ? ` ${safe.unit}` : '';

  return (
    <div className="stats-cards-grid" data-testid="live-stat-cards">
      <div className="stat-metric-card">
        <div className="stat-card-title">
          <Activity size={14} className="text-cyan" />
          <span>Latest</span>
        </div>
        <div className="stat-card-value text-cyan" data-testid="stat-latest">
          {safe.latest !== null && safe.latest !== undefined ? `${safe.latest}${unitSuffix}` : '—'}
        </div>
        <span className="stat-card-desc">{safe.count} pts {modeLabel}</span>
      </div>

      <div className="stat-metric-card">
        <div className="stat-card-title">
          <ArrowDownRight size={14} className="text-green" />
          <span>Min Value</span>
        </div>
        <div className="stat-card-value text-green" data-testid="stat-min">
          {safe.min !== null && safe.min !== undefined ? `${safe.min}${unitSuffix}` : '—'}
        </div>
        <span className="stat-card-desc">lowest reading</span>
      </div>

      <div className="stat-metric-card">
        <div className="stat-card-title">
          <ArrowUpRight size={14} className="text-orange" />
          <span>Max Value</span>
        </div>
        <div className="stat-card-value text-orange" data-testid="stat-max">
          {safe.max !== null && safe.max !== undefined ? `${safe.max}${unitSuffix}` : '—'}
        </div>
        <span className="stat-card-desc">highest peak</span>
      </div>

      <div className="stat-metric-card">
        <div className="stat-card-title">
          <TrendingUp size={14} className="text-purple" />
          <span>Average</span>
        </div>
        <div className="stat-card-value text-purple" data-testid="stat-avg">
          {safe.avg !== null && safe.avg !== undefined ? `${safe.avg}${unitSuffix}` : '—'}
        </div>
        <span className="stat-card-desc">mean metric value</span>
      </div>
    </div>
  );
}
