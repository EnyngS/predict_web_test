import assert from 'node:assert/strict';
import test from 'node:test';

import { TinySasRecHistoryModel } from '../dist/index.js';

test('neural history predicts D after repeated A->B->C sequences', async () => {
  const model = new TinySasRecHistoryModel('test-neural-history', 'page', {
    maxSequenceLength: 4,
    embeddingDim: 8,
    gruUnits: 12,
    learningRate: 0.04,
    trainingStepsPerClick: 2,
    warmupMinObservations: 6,
  });

  for (let cycle = 0; cycle < 24; cycle += 1) {
    await model.recordClick('A');
    await model.recordClick('B');
    await model.recordClick('C');
    await model.recordClick('D');
  }

  await model.recordClick('A');
  await model.recordClick('B');
  await model.recordClick('C');

  const result = model.scoreCandidates(['D', 'E']);

  assert.equal(result.predictedTargetId, 'D');
  assert.ok((result.scores.D ?? 0) > (result.scores.E ?? 0));
  assert.ok(result.debug.trainedSteps > 0);
  assert.ok(result.warmupWeight > 0);

  model.destroy();
});

test('predictTopK returns a sorted list of known targets', async () => {
  const model = new TinySasRecHistoryModel('test-neural-history', 'page', {
    maxSequenceLength: 4,
    embeddingDim: 8,
    gruUnits: 12,
    learningRate: 0.03,
    trainingStepsPerClick: 1,
  });

  for (let cycle = 0; cycle < 18; cycle += 1) {
    await model.recordClick('A');
    await model.recordClick('B');
    await model.recordClick('C');
    await model.recordClick('D');
  }

  await model.recordClick('A');
  await model.recordClick('B');
  await model.recordClick('C');

  const top = model.predictTopK(undefined, 2);

  assert.equal(top.length, 2);
  assert.ok((top[0]?.score ?? 0) >= (top[1]?.score ?? 0));
  assert.ok(top.every((item) => typeof item.id === 'string'));
  assert.ok(top.every((item) => Number.isFinite(item.score)));

  model.destroy();
});

test('neural history follows a simple A->B->C cycle without sticking to one class', async () => {
  const model = new TinySasRecHistoryModel('test-neural-history', 'page', {
    maxSequenceLength: 5,
    embeddingDim: 8,
    gruUnits: 16,
    learningRate: 0.01,
    trainingStepsPerClick: 1,
    maxTargetCount: 8,
  });

  for (let cycle = 0; cycle < 30; cycle += 1) {
    await model.recordClick('A');
    await model.recordClick('B');
    await model.recordClick('C');
  }

  assert.equal(model.predictNext(['A']).predictedTargetId, 'B');
  assert.equal(model.predictNext(['A', 'B']).predictedTargetId, 'C');
  assert.equal(model.predictNext(['A', 'B', 'C']).predictedTargetId, 'A');

  model.destroy();
});

test('neural history survives serialize/hydrate roundtrip', async () => {
  const model = new TinySasRecHistoryModel('test-neural-history', 'page', {
    maxSequenceLength: 4,
    embeddingDim: 8,
    gruUnits: 12,
    learningRate: 0.03,
    trainingStepsPerClick: 1,
  });

  for (let cycle = 0; cycle < 16; cycle += 1) {
    await model.recordClick('buy');
    await model.recordClick('details');
    await model.recordClick('checkout');
  }

  await model.recordClick('buy');
  await model.recordClick('details');
  const before = model.scoreCandidates(['checkout', 'wishlist']);
  const persisted = model.serialize();

  const restored = new TinySasRecHistoryModel('test-neural-history', 'page', {
    maxSequenceLength: 4,
    embeddingDim: 8,
    gruUnits: 12,
    learningRate: 0.03,
    trainingStepsPerClick: 1,
  });
  restored.hydrate(persisted);

  const after = restored.scoreCandidates(['checkout', 'wishlist']);

  assert.equal(after.predictedTargetId, before.predictedTargetId);
  assert.ok(
    Math.abs((after.scores.checkout ?? 0) - (before.scores.checkout ?? 0)) < 1e-9,
  );
  assert.equal(after.debug.trainedSteps, before.debug.trainedSteps);

  model.destroy();
  restored.destroy();
});
