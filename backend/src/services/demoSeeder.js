import User from '../models/User.js';
import RuleGraph from '../models/RuleGraph.js';

export const DEMO_USER = {
  name: 'Demo Engineer (Infotact Review)',
  email: 'demo@nexusflow.io',
  password: 'DemoUser2026!',
  role: 'user',
};

export const DEMO_TEMPLATES = [
  {
    name: 'Turbine Overheat Sentinel',
    description:
      'Single-source pipeline smoothing turbine temperature with a 5-reading moving average and triggering emergency SMS when exceeding 85°C.',
    status: 'draft',
    graph: {
      version: '1.0.0',
      nodes: [
        {
          id: 'src-temp-1',
          type: 'dataSource',
          position: { x: 50, y: 150 },
          data: {
            label: 'Turbine-01 (Temp)',
            deviceId: 'turbine-01',
            sensorType: 'temperature',
            unit: '°C',
          },
        },
        {
          id: 'math-ma-1',
          type: 'mathOperation',
          position: { x: 340, y: 150 },
          data: {
            label: 'Rolling Average (5s)',
            operation: 'moving_average',
            windowSize: 5,
          },
        },
        {
          id: 'math-thresh-1',
          type: 'mathOperation',
          position: { x: 630, y: 150 },
          data: {
            label: 'Critical Heat Filter (>85°C)',
            operation: 'threshold',
            operator: '>',
            thresholdValue: 85.0,
          },
        },
        {
          id: 'act-sms-1',
          type: 'actionTrigger',
          position: { x: 920, y: 150 },
          data: {
            label: 'Emergency Cooling SMS',
            actionType: 'sms_alert',
            target: '+1 (555) 019-2834',
            template: 'CRITICAL: Turbine-01 temperature {{value}}°C exceeds 85°C limit!',
            cooldownSeconds: 10,
          },
        },
      ],
      edges: [
        {
          id: 'e-src-ma',
          source: 'src-temp-1',
          target: 'math-ma-1',
          animated: true,
          style: { stroke: '#38bdf8', strokeWidth: 2 },
        },
        {
          id: 'e-ma-thresh',
          source: 'math-ma-1',
          target: 'math-thresh-1',
          animated: true,
          style: { stroke: '#a855f7', strokeWidth: 2 },
        },
        {
          id: 'e-thresh-act',
          source: 'math-thresh-1',
          target: 'act-sms-1',
          animated: true,
          style: { stroke: '#f97316', strokeWidth: 2 },
        },
      ],
    },
  },
  {
    name: 'Two-Sensor Comparison with Branching',
    description:
      'Dual-source pipeline monitoring temperature and vibration with independent multi-branch alerts.',
    status: 'draft',
    graph: {
      version: '1.0.0',
      nodes: [
        {
          id: 'src-temp-dual',
          type: 'dataSource',
          position: { x: 50, y: 80 },
          data: {
            label: 'Turbine-01 Temp',
            deviceId: 'turbine-01',
            sensorType: 'temperature',
            unit: '°C',
          },
        },
        {
          id: 'src-vib-dual',
          type: 'dataSource',
          position: { x: 50, y: 280 },
          data: {
            label: 'Turbine-01 Vibration',
            deviceId: 'turbine-01',
            sensorType: 'vibration',
            unit: 'mm/s',
          },
        },
        {
          id: 'math-temp-thresh',
          type: 'mathOperation',
          position: { x: 340, y: 80 },
          data: {
            label: 'Temp High (>80°C)',
            operation: 'threshold',
            operator: '>',
            thresholdValue: 80.0,
          },
        },
        {
          id: 'math-vib-ma',
          type: 'mathOperation',
          position: { x: 340, y: 280 },
          data: {
            label: 'Vibration MA (3)',
            operation: 'moving_average',
            windowSize: 3,
          },
        },
        {
          id: 'math-vib-thresh',
          type: 'mathOperation',
          position: { x: 630, y: 280 },
          data: {
            label: 'Vibration Critical (>15)',
            operation: 'threshold',
            operator: '>',
            thresholdValue: 15.0,
          },
        },
        {
          id: 'act-sms-dual',
          type: 'actionTrigger',
          position: { x: 920, y: 80 },
          data: {
            label: 'Thermal SMS Alert',
            actionType: 'sms_alert',
            target: '+1 (555) 234-5678',
            template: 'WARNING: High Temp {{value}}°C detected on {{deviceId}}',
            cooldownSeconds: 10,
          },
        },
        {
          id: 'act-wh-dual',
          type: 'actionTrigger',
          position: { x: 920, y: 280 },
          data: {
            label: 'Vibration Log Webhook',
            actionType: 'webhook',
            target: 'https://httpbin.org/post',
            template: 'ALERT: Excessive Vibration ({{value}} mm/s) on {{deviceId}}',
            cooldownSeconds: 15,
          },
        },
      ],
      edges: [
        {
          id: 'e-t-th',
          source: 'src-temp-dual',
          target: 'math-temp-thresh',
          animated: true,
          style: { stroke: '#38bdf8', strokeWidth: 2 },
        },
        {
          id: 'e-th-sms',
          source: 'math-temp-thresh',
          target: 'act-sms-dual',
          animated: true,
          style: { stroke: '#f97316', strokeWidth: 2 },
        },
        {
          id: 'e-v-ma',
          source: 'src-vib-dual',
          target: 'math-vib-ma',
          animated: true,
          style: { stroke: '#38bdf8', strokeWidth: 2 },
        },
        {
          id: 'e-ma-th',
          source: 'math-vib-ma',
          target: 'math-vib-thresh',
          animated: true,
          style: { stroke: '#a855f7', strokeWidth: 2 },
        },
        {
          id: 'e-th-wh',
          source: 'math-vib-thresh',
          target: 'act-wh-dual',
          animated: true,
          style: { stroke: '#f97316', strokeWidth: 2 },
        },
      ],
    },
  },
  {
    name: '15-Node Industrial Facility Rule',
    description:
      'Complex enterprise facility topology demonstrating parallel branches across temperature, pressure, and acoustics.',
    status: 'draft',
    graph: {
      version: '1.0.0',
      nodes: [
        {
          id: 'f-src-1',
          type: 'dataSource',
          position: { x: 40, y: 60 },
          data: {
            label: 'Generator-01 Temp',
            deviceId: 'gen-01',
            sensorType: 'temperature',
            unit: '°C',
          },
        },
        {
          id: 'f-src-2',
          type: 'dataSource',
          position: { x: 40, y: 240 },
          data: {
            label: 'Boiler-02 Pressure',
            deviceId: 'boiler-02',
            sensorType: 'pressure',
            unit: 'bar',
          },
        },
        {
          id: 'f-src-3',
          type: 'dataSource',
          position: { x: 40, y: 420 },
          data: {
            label: 'Compressor Acoustics',
            deviceId: 'comp-01',
            sensorType: 'vibration',
            unit: 'dB',
          },
        },
        {
          id: 'f-ma-1',
          type: 'mathOperation',
          position: { x: 300, y: 60 },
          data: { label: 'Gen Temp MA (5)', operation: 'moving_average', windowSize: 5 },
        },
        {
          id: 'f-ma-2',
          type: 'mathOperation',
          position: { x: 300, y: 240 },
          data: { label: 'Boiler Press MA (4)', operation: 'moving_average', windowSize: 4 },
        },
        {
          id: 'f-ma-3',
          type: 'mathOperation',
          position: { x: 300, y: 420 },
          data: { label: 'Acoustic Peak MA (3)', operation: 'moving_average', windowSize: 3 },
        },
        {
          id: 'f-th-1',
          type: 'mathOperation',
          position: { x: 560, y: 20 },
          data: {
            label: 'Warn (>75°C)',
            operation: 'threshold',
            operator: '>',
            thresholdValue: 75,
          },
        },
        {
          id: 'f-th-2',
          type: 'mathOperation',
          position: { x: 560, y: 120 },
          data: {
            label: 'Crit (>95°C)',
            operation: 'threshold',
            operator: '>',
            thresholdValue: 95,
          },
        },
        {
          id: 'f-th-3',
          type: 'mathOperation',
          position: { x: 560, y: 220 },
          data: {
            label: 'Overpressure (>120)',
            operation: 'threshold',
            operator: '>',
            thresholdValue: 120,
          },
        },
        {
          id: 'f-th-4',
          type: 'mathOperation',
          position: { x: 560, y: 310 },
          data: {
            label: 'Vacuum Drop (<10)',
            operation: 'threshold',
            operator: '<',
            thresholdValue: 10,
          },
        },
        {
          id: 'f-th-5',
          type: 'mathOperation',
          position: { x: 560, y: 420 },
          data: {
            label: 'Noise Breach (>88)',
            operation: 'threshold',
            operator: '>',
            thresholdValue: 88,
          },
        },
        {
          id: 'f-act-1',
          type: 'actionTrigger',
          position: { x: 840, y: 20 },
          data: {
            label: 'Ops Slack Warning',
            actionType: 'webhook',
            target: 'https://httpbin.org/post',
            template: 'Gen-01 Temp Warn: {{value}}°C',
            cooldownSeconds: 20,
          },
        },
        {
          id: 'f-act-2',
          type: 'actionTrigger',
          position: { x: 840, y: 120 },
          data: {
            label: 'Fire Suppression SMS',
            actionType: 'sms_alert',
            target: '+1 (555) 911-0000',
            template: 'EMERGENCY: Gen-01 CRITICAL {{value}}°C!',
            cooldownSeconds: 5,
          },
        },
        {
          id: 'f-act-3',
          type: 'actionTrigger',
          position: { x: 840, y: 240 },
          data: {
            label: 'Valve Relief Webhook',
            actionType: 'webhook',
            target: 'https://httpbin.org/post',
            template: 'Boiler-02 Pressure anomaly: {{value}} bar',
            cooldownSeconds: 10,
          },
        },
        {
          id: 'f-act-4',
          type: 'actionTrigger',
          position: { x: 840, y: 420 },
          data: {
            label: 'Maintenance SMS',
            actionType: 'sms_alert',
            target: '+1 (555) 888-9999',
            template: 'Compressor noise/vibration high: {{value}} dB',
            cooldownSeconds: 30,
          },
        },
      ],
      edges: [
        {
          id: 'fe-1',
          source: 'f-src-1',
          target: 'f-ma-1',
          animated: true,
          style: { stroke: '#38bdf8' },
        },
        {
          id: 'fe-2',
          source: 'f-ma-1',
          target: 'f-th-1',
          animated: true,
          style: { stroke: '#a855f7' },
        },
        {
          id: 'fe-3',
          source: 'f-ma-1',
          target: 'f-th-2',
          animated: true,
          style: { stroke: '#a855f7' },
        },
        {
          id: 'fe-4',
          source: 'f-th-1',
          target: 'f-act-1',
          animated: true,
          style: { stroke: '#f97316' },
        },
        {
          id: 'fe-5',
          source: 'f-th-2',
          target: 'f-act-2',
          animated: true,
          style: { stroke: '#f97316' },
        },
        {
          id: 'fe-6',
          source: 'f-src-2',
          target: 'f-ma-2',
          animated: true,
          style: { stroke: '#38bdf8' },
        },
        {
          id: 'fe-7',
          source: 'f-ma-2',
          target: 'f-th-3',
          animated: true,
          style: { stroke: '#a855f7' },
        },
        {
          id: 'fe-8',
          source: 'f-ma-2',
          target: 'f-th-4',
          animated: true,
          style: { stroke: '#a855f7' },
        },
        {
          id: 'fe-9',
          source: 'f-th-3',
          target: 'f-act-3',
          animated: true,
          style: { stroke: '#f97316' },
        },
        {
          id: 'fe-10',
          source: 'f-th-4',
          target: 'f-act-3',
          animated: true,
          style: { stroke: '#f97316' },
        },
        {
          id: 'fe-11',
          source: 'f-src-3',
          target: 'f-ma-3',
          animated: true,
          style: { stroke: '#38bdf8' },
        },
        {
          id: 'fe-12',
          source: 'f-ma-3',
          target: 'f-th-5',
          animated: true,
          style: { stroke: '#a855f7' },
        },
        {
          id: 'fe-13',
          source: 'f-th-5',
          target: 'f-act-4',
          animated: true,
          style: { stroke: '#f97316' },
        },
      ],
    },
  },
];

/**
 * Idempotently ensures the demo user and starter rule templates exist.
 * Safe to invoke on startup in DEMO_MODE=true or from CLI seeders.
 */
export const ensureDemoSeeded = async ({ replaceExistingGraphs = false } = {}) => {
  let user = await User.findOne({ email: DEMO_USER.email });
  let userCreated = false;

  if (!user) {
    user = new User(DEMO_USER);
    await user.save();
    userCreated = true;
  }

  const existingGraphs = await RuleGraph.find({ owner: user._id });

  if (replaceExistingGraphs) {
    await RuleGraph.deleteMany({ owner: user._id });
  }

  let templatesSeeded = 0;
  if (replaceExistingGraphs || existingGraphs.length === 0) {
    for (const template of DEMO_TEMPLATES) {
      await RuleGraph.create({
        owner: user._id,
        name: template.name,
        description: template.description,
        status: template.status,
        graph: template.graph,
      });
      templatesSeeded++;
    }
  }

  return {
    userId: user._id,
    email: user.email,
    userCreated,
    templatesSeeded,
  };
};
