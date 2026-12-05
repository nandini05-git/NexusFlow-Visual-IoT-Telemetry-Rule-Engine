import { describe, it, expect, beforeEach, vi } from 'vitest';
import { graphActivityStore } from './graphActivityStore.js';

describe('NexusFlow GraphActivityStore Client Store Test Suite', () => {
  beforeEach(() => {
    graphActivityStore.setActiveGraph('test-graph-1');
    graphActivityStore.setLiveActivityEnabled(true);
  });

  it('1. Initial node state defaults to idle', () => {
    const state = graphActivityStore.getNodeState('unknown-node');
    expect(state.isHot).toBe(false);
    expect(state.count).toBe(0);
    expect(state.ruleFired).toBe(false);
  });

  it('2. processNodeActivity updates node state and notifies subscribed listener', () => {
    let notifiedState = null;
    const unsubscribe = graphActivityStore.subscribeNode('source-node', (state) => {
      notifiedState = state;
    });

    graphActivityStore.processNodeActivity('test-graph-1', [
      { nodeId: 'source-node', count: 5, lastValue: 92.4, at: Date.now() },
    ]);

    expect(notifiedState).not.toBeNull();
    expect(notifiedState.isHot).toBe(true);
    expect(notifiedState.count).toBe(5);
    expect(notifiedState.lastValue).toBe(92.4);

    const directState = graphActivityStore.getNodeState('source-node');
    expect(directState.isHot).toBe(true);
    expect(directState.count).toBe(5);

    unsubscribe();
  });

  it('3. Graph isolation: ignores nodeActivity intended for a different graph', () => {
    let callCount = 0;
    const unsubscribe = graphActivityStore.subscribeNode('foreign-node', () => {
      callCount++;
    });

    // Initial state call on subscribe
    expect(callCount).toBe(1);

    graphActivityStore.processNodeActivity('other-graph-999', [
      { nodeId: 'foreign-node', count: 10, lastValue: 120, at: Date.now() },
    ]);

    // Should NOT trigger callback again because graphId does not match activeGraphId
    expect(callCount).toBe(1);
    expect(graphActivityStore.getNodeState('foreign-node').isHot).toBe(false);

    unsubscribe();
  });

  it('4. processRuleFired marks action node as ruleFired and notifies store', () => {
    let actionState = null;
    const unsubscribe = graphActivityStore.subscribeNode('action-sink', (state) => {
      actionState = state;
    });

    graphActivityStore.processRuleFired('test-graph-1', 'action-sink', Date.now());

    expect(actionState).not.toBeNull();
    expect(actionState.ruleFired).toBe(true);
    expect(actionState.isHot).toBe(true);

    const storeState = graphActivityStore.getStoreState();
    expect(storeState.lastAlertTime).not.toBeNull();

    unsubscribe();
  });

  it('5. setActiveGraph flushes prior graph state', () => {
    graphActivityStore.processNodeActivity('test-graph-1', [
      { nodeId: 'temp-node', count: 8, lastValue: 88, at: Date.now() },
    ]);
    expect(graphActivityStore.getNodeState('temp-node').isHot).toBe(true);

    graphActivityStore.setActiveGraph('test-graph-2');
    expect(graphActivityStore.getNodeState('temp-node').isHot).toBe(false);
    expect(graphActivityStore.activeGraphId).toBe('test-graph-2');
  });

  it('6. setLiveActivityEnabled(false) turns off live visual updates', () => {
    let callCount = 0;
    const unsubscribe = graphActivityStore.subscribeNode('monitored-node', () => {
      callCount++;
    });

    graphActivityStore.setLiveActivityEnabled(false);
    const initialCalls = callCount;

    graphActivityStore.processNodeActivity('test-graph-1', [
      { nodeId: 'monitored-node', count: 12, lastValue: 75, at: Date.now() },
    ]);

    // Should not notify because live activity is toggled off
    expect(callCount).toBe(initialCalls);

    unsubscribe();
  });

  it('7. subscribeStore and clearActivity reset active nodes and metrics immediately', () => {
    const storeSnapshots = [];
    const unsubscribeStore = graphActivityStore.subscribeStore((s) => storeSnapshots.push(s));
    let nodeLatest = null;
    const unsubscribeNode = graphActivityStore.subscribeNode('pump-1', (s) => {
      nodeLatest = s;
    });

    graphActivityStore.processNodeActivity('test-graph-1', [
      { nodeId: 'pump-1', count: 4, lastValue: 42.1, at: Date.now() },
    ]);
    expect(graphActivityStore.getStoreState().activeNodesCount).toBe(1);
    expect(nodeLatest.isHot).toBe(true);

    graphActivityStore.clearActivity();

    const latestStore = storeSnapshots[storeSnapshots.length - 1];
    expect(latestStore.activeNodesCount).toBe(0);
    expect(latestStore.eventsPerSecond).toBe(0);
    expect(nodeLatest.isHot).toBe(false);
    expect(nodeLatest.count).toBe(0);

    unsubscribeNode();
    unsubscribeStore();
  });

  it('8. Browser environment: tracks prefers-reduced-motion, decays activity over timers, and cleans up on destroy()', async () => {
    vi.useFakeTimers();
    let mediaChangeListener = null;
    const mockWindow = {
      matchMedia: vi.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        addEventListener: (event, cb) => {
          if (event === 'change') mediaChangeListener = cb;
        },
      })),
    };
    vi.stubGlobal('window', mockWindow);
    vi.resetModules();

    let browserStore;
    try {
      const mod = await import('./graphActivityStore.js');
      browserStore = mod.graphActivityStore;
      browserStore.setActiveGraph('browser-graph');

      const storeStates = [];
      const unsubStore = browserStore.subscribeStore((s) => storeStates.push(s));
      const nodeStates = [];
      const unsubNode = browserStore.subscribeNode('act-1', (s) => nodeStates.push(s));

      // Trigger prefers-reduced-motion media query change event
      expect(browserStore.prefersReducedMotion).toBe(false);
      mediaChangeListener({ matches: true });
      expect(browserStore.prefersReducedMotion).toBe(true);
      expect(storeStates[storeStates.length - 1].prefersReducedMotion).toBe(true);

      // Process node activity + ruleFired and verify rolling metrics + decay timers
      browserStore.processNodeActivity('browser-graph', [
        { nodeId: 'act-1', count: 6, lastValue: 99.5, at: Date.now() },
      ]);
      browserStore.processRuleFired('browser-graph', 'act-1', Date.now());

      // Advance 500ms -> metrics interval computes eventsPerSecond >= 6, still hot
      await vi.advanceTimersByTimeAsync(500);
      expect(browserStore.eventsPerSecond).toBeGreaterThanOrEqual(6);
      expect(browserStore.getNodeState('act-1').ruleFired).toBe(true);

      // Advance 750ms (total 1250ms) -> metrics reset to 0 after 1s; isHot expires while ruleFired remains active until 1500ms
      await vi.advanceTimersByTimeAsync(750);
      expect(browserStore.eventsPerSecond).toBe(0);
      expect(browserStore.getNodeState('act-1').isHot).toBe(false);
      expect(browserStore.getNodeState('act-1').ruleFired).toBe(true);

      // Advance another 400ms (total 1650ms) -> full decay to idle
      await vi.advanceTimersByTimeAsync(400);
      expect(browserStore.nodeActivity.size).toBe(0);
      expect(nodeStates[nodeStates.length - 1].isHot).toBe(false);
      expect(nodeStates[nodeStates.length - 1].ruleFired).toBe(false);

      // destroy() clears intervals and listener registries
      browserStore.destroy();
      expect(browserStore.nodeListeners.size).toBe(0);
      expect(browserStore.storeListeners.size).toBe(0);

      unsubNode();
      unsubStore();
    } finally {
      browserStore?.destroy();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});
