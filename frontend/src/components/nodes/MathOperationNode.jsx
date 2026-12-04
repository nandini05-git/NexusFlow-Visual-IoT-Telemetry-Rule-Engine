import React, { useState, useEffect } from 'react';
import { Handle, Position, useReactFlow } from '@xyflow/react';
import { Cpu, Calculator, Filter, Sigma, TrendingDown, TrendingUp } from 'lucide-react';
import { graphActivityStore } from '../../utils/graphActivityStore';

export default function MathOperationNode({ id, data, isConnectable }) {
  const { updateNodeData } = useReactFlow();
  const [activity, setActivity] = useState(() => graphActivityStore.getNodeState(id));

  useEffect(() => {
    return graphActivityStore.subscribeNode(id, (state) => {
      setActivity(state);
    });
  }, [id]);

  const operation = data.operation || 'threshold';
  const operator = data.operator || '>';
  const thresholdValue = data.thresholdValue !== undefined ? data.thresholdValue : 80;
  const windowSize = data.windowSize || 5;

  const handleOpChange = (e) => {
    updateNodeData(id, { ...data, operation: e.target.value });
  };

  const handleOperatorChange = (e) => {
    updateNodeData(id, { ...data, operator: e.target.value });
  };

  const handleValueChange = (e) => {
    updateNodeData(id, { ...data, thresholdValue: parseFloat(e.target.value) || 0 });
  };

  const handleWindowChange = (e) => {
    updateNodeData(id, { ...data, windowSize: Math.max(1, parseInt(e.target.value, 10) || 1) });
  };

  const hasError = !!data.hasError;
  const errorMessage = data.errorMessage;
  const isHot = activity.isHot;
  const hasLastVal = isHot && activity.lastValue !== undefined && activity.lastValue !== null;

  return (
    <div
      className={`flow-node flow-node-math ${hasError ? 'flow-node-error' : ''} ${isHot ? 'node-hot-active' : ''}`}
      title={hasError ? `Configuration issue: ${errorMessage}` : undefined}
    >
      {/* Input handle on the left */}
      <Handle
        type="target"
        position={Position.Left}
        id="input"
        isConnectable={isConnectable}
        className="flow-handle handle-target"
      />

      <div className="flow-node-header">
        <Cpu size={16} className="text-purple" />
        <span className="flow-node-title">{data.label || 'Math Operation'}</span>
        {hasError ? (
          <span className="flow-node-error-badge" title={errorMessage}>
            ⚠️ Config Error
          </span>
        ) : hasLastVal ? (
          <span className="node-val-pill" title={`Recent computed value: ${activity.lastValue}`}>
            Val:{' '}
            {typeof activity.lastValue === 'number'
              ? activity.lastValue.toFixed(1)
              : activity.lastValue}
          </span>
        ) : null}
      </div>

      <div className="flow-node-body">
        {hasError && <div className="node-error-callout">{errorMessage}</div>}
        <div className="node-config-field">
          <label>Operation Type</label>
          <select
            value={operation}
            onChange={handleOpChange}
            className="node-select"
            aria-label="Operation Type"
          >
            <option value="threshold">Threshold Filter</option>
            <option value="moving_average">Moving Average (Window)</option>
            <option value="sum">Sum Accumulator</option>
            <option value="min">Min Tracker</option>
            <option value="max">Max Tracker</option>
          </select>
        </div>

        {operation === 'threshold' && (
          <div className="node-config-row">
            <div className="node-config-field flex-1">
              <label>Condition</label>
              <select
                value={operator}
                onChange={handleOperatorChange}
                className="node-select"
                aria-label="Comparison Condition"
              >
                <option value=">">&gt; (Greater)</option>
                <option value=">=">&gt;= (At least)</option>
                <option value="<">&lt; (Less)</option>
                <option value="<=">&lt;= (At most)</option>
                <option value="==">== (Equals)</option>
              </select>
            </div>
            <div className="node-config-field flex-1">
              <label>Limit Value</label>
              <input
                type="number"
                value={thresholdValue}
                onChange={handleValueChange}
                className="node-input"
                aria-label="Limit Value"
              />
            </div>
          </div>
        )}

        {operation === 'moving_average' && (
          <div className="node-config-field">
            <label>Window Size (samples)</label>
            <input
              type="number"
              min="1"
              max="100"
              value={windowSize}
              onChange={handleWindowChange}
              className="node-input"
              aria-label="Window Size"
            />
          </div>
        )}

        {(operation === 'sum' || operation === 'min' || operation === 'max') && (
          <div className="node-config-field">
            <label>Rolling Window (samples)</label>
            <input
              type="number"
              min="1"
              max="500"
              value={windowSize}
              onChange={handleWindowChange}
              className="node-input"
              placeholder="e.g. 10 (or blank for cumulative)"
              aria-label="Rolling Window"
            />
          </div>
        )}

        <div className="node-status-bar">
          {operation === 'threshold' && (
            <>
              <Filter size={12} className="text-purple" />
              <span>
                Pass when value {operator} {thresholdValue}
              </span>
            </>
          )}
          {operation === 'moving_average' && (
            <>
              <Calculator size={12} className="text-purple" />
              <span>Rolling Mean (N = {windowSize})</span>
            </>
          )}
          {operation === 'sum' && (
            <>
              <Sigma size={12} className="text-purple" />
              <span>Sum Accumulator (N = {windowSize})</span>
            </>
          )}
          {operation === 'min' && (
            <>
              <TrendingDown size={12} className="text-purple" />
              <span>Min Value Window (N = {windowSize})</span>
            </>
          )}
          {operation === 'max' && (
            <>
              <TrendingUp size={12} className="text-purple" />
              <span>Max Value Window (N = {windowSize})</span>
            </>
          )}
        </div>
      </div>

      {/* Output handle on the right */}
      <Handle
        type="source"
        position={Position.Right}
        id="output"
        isConnectable={isConnectable}
        className="flow-handle handle-source"
      />
    </div>
  );
}
