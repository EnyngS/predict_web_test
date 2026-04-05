import assert from 'node:assert/strict';
import test from 'node:test';

import { HistoryPrior } from '../dist/index.js';

test('history VMM prefers the learned depth-3 continuation', () => {
  const model = new HistoryPrior('test-history', 'page', {
    maxContextDepth: 3,
    minCountForContext: 1,
    decayFactor: 1,
    warmupMinObservations: 4,
  });

  ['A', 'B', 'C', 'D', 'A', 'B', 'C'].forEach((targetId) => {
    model.recordClick(targetId);
  });

  const result = model.scoreCandidates(['D', 'E']);

  assert.equal(result.predictedTargetId, 'D');
  assert.ok((result.scores.D ?? 0) > (result.scores.E ?? 0));
  assert.equal(result.depthUsed, 3);
  assert.ok(result.support >= 1);
});

test('history warmup weight grows with observations', () => {
  const model = new HistoryPrior('test-history', 'page', {
    warmupMinObservations: 10,
    hybridHistoryWeightMax: 0.3,
    decayFactor: 1,
  });

  model.recordClick('A');
  const early = model.scoreCandidates(['A', 'B']);

  ['B', 'A', 'B', 'A', 'B', 'A', 'B', 'A', 'B'].forEach((targetId) => {
    model.recordClick(targetId);
  });
  const warmed = model.scoreCandidates(['A', 'B']);

  assert.ok(warmed.warmupWeight > early.warmupWeight);
  assert.ok(warmed.warmupWeight <= 0.3);
});

test('history VMM survives serialize/hydrate roundtrip', () => {
  const model = new HistoryPrior('test-history', 'page', {
    maxContextDepth: 3,
    minCountForContext: 1,
    decayFactor: 1,
  });

  ['buy', 'details', 'buy', 'checkout', 'buy'].forEach((targetId) => {
    model.recordClick(targetId);
  });

  const before = model.scoreCandidates(['checkout', 'wishlist']);
  const persisted = model.serialize();

  const restored = new HistoryPrior('test-history', 'page', {
    maxContextDepth: 3,
    minCountForContext: 1,
    decayFactor: 1,
  });
  restored.hydrate(persisted);

  const after = restored.scoreCandidates(['checkout', 'wishlist']);

  assert.equal(after.predictedTargetId, before.predictedTargetId);
  assert.equal(after.depthUsed, before.depthUsed);
  assert.ok(Math.abs((after.scores.checkout ?? 0) - (before.scores.checkout ?? 0)) < 1e-9);
});
