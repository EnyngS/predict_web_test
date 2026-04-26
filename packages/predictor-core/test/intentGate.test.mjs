import assert from 'node:assert/strict';
import test from 'node:test';

import {
  evaluateIntentGate,
  resolveIntentGateConfig,
  shouldUseIntentGate,
} from '../dist/index.js';

const targetLayout = {
  id: 'checkout',
  rect: {
    left: 700,
    right: 900,
    top: 300,
    bottom: 500,
    width: 200,
    height: 200,
  },
  centerX: 0.8,
  centerY: 0.5,
};

test('intent gate allows aligned closing movement toward the target', () => {
  const result = evaluateIntentGate(
    [
      { t: 0, type: 'move', x: 0.2, y: 0.5, clientX: 200, clientY: 500 },
      { t: 100, type: 'move', x: 0.35, y: 0.5, clientX: 350, clientY: 500 },
      { t: 200, type: 'move', x: 0.5, y: 0.5, clientX: 500, clientY: 500 },
      { t: 300, type: 'move', x: 0.68, y: 0.5, clientX: 680, clientY: 500 },
    ],
    targetLayout,
    resolveIntentGateConfig({ enabled: true }),
  );

  assert.equal(result.allowed, true);
  assert.equal(result.reason, 'pass');
  assert.ok(result.alignment >= 0.9);
  assert.ok(result.closing >= 0.7);
});

test('intent gate rejects movement that goes away from the target', () => {
  const result = evaluateIntentGate(
    [
      { t: 0, type: 'move', x: 0.6, y: 0.5, clientX: 600, clientY: 500 },
      { t: 100, type: 'move', x: 0.5, y: 0.5, clientX: 500, clientY: 500 },
      { t: 200, type: 'move', x: 0.4, y: 0.5, clientX: 400, clientY: 500 },
    ],
    targetLayout,
    resolveIntentGateConfig({ enabled: true }),
  );

  assert.equal(result.allowed, false);
  assert.equal(result.reason, 'kinematic-threshold');
  assert.equal(shouldUseIntentGate('history-neural'), false);
  assert.equal(shouldUseIntentGate('mouse'), true);
});
