import React, { useState, useEffect } from 'react';
import { Handle, Position, useReactFlow } from '@xyflow/react';
import { Zap, Webhook, MessageSquare } from 'lucide-react';
import { graphActivityStore } from '../../utils/graphActivityStore';

export default function ActionTriggerNode({ id, data, isConnectable }) {
  const { updateNodeData } = useReactFlow();
  const [activity, setActivity] = useState(() => graphActivityStore.getNodeState(id));

  useEffect(() => {
    return graphActivityStore.subscribeNode(id, (state) => {
      setActivity(state);
    });
  }, [id]);

  const actionType = data.actionType || 'sms_alert';
  const target =
    data.target ||
    (actionType === 'sms_alert' ? '+1 (555) 019-2834' : 'https://api.iot-dispatch.com/alerts');
  const method = data.method || 'POST';
  const template = data.template || 'ALERT: {{device}} metric breach ({{value}})';

  const handleActionChange = (e) => {
    const newType = e.target.value;
    const defaultTarget =
      newType === 'sms_alert' ? '+1 (555) 019-2834' : 'https://api.iot-dispatch.com/alerts';
    updateNodeData(id, { ...data, actionType: newType, target: defaultTarget });
  };

  const handleTargetChange = (e) => {
    updateNodeData(id, { ...data, target: e.target.value });
  };

  const handleMethodChange = (e) => {
    updateNodeData(id, { ...data, method: e.target.value });
  };

  const handleTemplateChange = (e) => {
    updateNodeData(id, { ...data, template: e.target.value });
  };

  const hasError = !!data.hasError;
  const errorMessage = data.errorMessage;
  const isRuleFired = activity.ruleFired;
  const isHot = activity.isHot;

  return (
    <div
      className={`flow-node flow-node-action ${hasError ? 'flow-node-error' : ''} ${isRuleFired ? 'node-rule-fired' : isHot ? 'node-hot-active' : ''}`}
      title={hasError ? `Configuration issue: ${errorMessage}` : undefined}
    >
      {/* Input handle only (left) */}
      <Handle
        type="target"
        position={Position.Left}
        id="input"
        isConnectable={isConnectable}
        className="flow-handle handle-target"
      />

      <div className="flow-node-header">
        <Zap size={16} className={isRuleFired ? 'text-rose-400' : 'text-orange'} />
        <span className="flow-node-title">{data.label || 'Action Trigger'}</span>
        {hasError ? (
          <span className="flow-node-error-badge" title={errorMessage}>
            ⚠️ Config Error
          </span>
        ) : isRuleFired ? (
          <span
            className="node-fired-pill animate-pulse"
            title="Rule trigger fired outbound action!"
          >
            ⚡ FIRED!
          </span>
        ) : null}
      </div>

      <div className="flow-node-body">
        {hasError && <div className="node-error-callout">{errorMessage}</div>}
        <div className="node-config-field">
          <label>Action Dispatcher</label>
          <select
            value={actionType}
            onChange={handleActionChange}
            className="node-select"
            aria-label="Action Dispatcher"
          >
            <option value="sms_alert">SMS Alert Notification</option>
            <option value="webhook">REST Webhook Dispatcher</option>
          </select>
        </div>

        {actionType === 'sms_alert' ? (
          <>
            <div className="node-config-field">
              <label>Emergency Phone Number</label>
              <input
                type="text"
                value={target}
                onChange={handleTargetChange}
                placeholder="+1 (555) 019-2834"
                className="node-input"
                aria-label="Emergency Phone Number"
              />
            </div>
            <div className="node-config-field">
              <label>Message Template</label>
              <input
                type="text"
                value={template}
                onChange={handleTemplateChange}
                placeholder="ALERT: {{device}} breach"
                className="node-input"
                aria-label="Message Template"
              />
            </div>
          </>
        ) : (
          <>
            <div className="node-config-row">
              <div className="node-config-field" style={{ width: '85px' }}>
                <label>Method</label>
                <select
                  value={method}
                  onChange={handleMethodChange}
                  className="node-select"
                  aria-label="Webhook HTTP Method"
                >
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                  <option value="GET">GET</option>
                </select>
              </div>
              <div className="node-config-field flex-1">
                <label>Webhook URL</label>
                <input
                  type="text"
                  value={target}
                  onChange={handleTargetChange}
                  placeholder="https://api..."
                  className="node-input"
                  aria-label="Webhook URL"
                />
              </div>
            </div>
          </>
        )}

        <div className={`node-status-bar ${isRuleFired ? 'status-fired' : ''}`}>
          {actionType === 'sms_alert' ? (
            <MessageSquare size={12} className={isRuleFired ? 'text-rose-400' : 'text-orange'} />
          ) : (
            <Webhook size={12} className={isRuleFired ? 'text-rose-400' : 'text-orange'} />
          )}
          <span>{isRuleFired ? 'Rule Condition Fired! Dispatched' : 'Standby for Trigger'}</span>
        </div>
      </div>
    </div>
  );
}
