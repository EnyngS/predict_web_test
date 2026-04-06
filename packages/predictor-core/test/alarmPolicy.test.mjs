import assert from 'node:assert/strict';
import test from 'node:test';

import { AlarmPolicy, computeAlarmMetrics } from '../dist/index.js';

test('expired alarm is counted as false positive when signal disappears before click', () => {
  const alarm = new AlarmPolicy();

  const firstTick = alarm.updateTick({
    targetId: 'catalog-open-1',
    confidence: 0.9,
    t: 1000,
  });

  assert.equal(firstTick.firedAlarm?.targetId, 'catalog-open-1');

  const expiredTick = alarm.updateTick({
    targetId: null,
    confidence: null,
    t: 1200,
  });

  assert.equal(expiredTick.expiredAlarm?.targetId, 'catalog-open-1');

  const metrics = computeAlarmMetrics([
    {
      type: 'FP',
      tAlarm: expiredTick.expiredAlarm.firedAt,
      predictedTargetId: expiredTick.expiredAlarm.targetId,
      confidence: expiredTick.expiredAlarm.confidence,
    },
  ]);

  assert.equal(metrics.fp, 1);
  assert.equal(metrics.tp, 0);
  assert.equal(metrics.precision, 0);
});

test('replacing one armed target with another expires the previous alarm', () => {
  const alarm = new AlarmPolicy();

  alarm.updateTick({
    targetId: 'catalog-open-1',
    confidence: 0.85,
    t: 1000,
  });

  const switchedTick = alarm.updateTick({
    targetId: 'catalog-open-2',
    confidence: 0.88,
    t: 1100,
  });

  assert.equal(switchedTick.expiredAlarm?.targetId, 'catalog-open-1');
  assert.equal(switchedTick.firedAlarm?.targetId, 'catalog-open-2');
  assert.equal(switchedTick.stats.resolvedFPExpired, 1);
  assert.equal(switchedTick.stats.fired, 2);
});
