import assert from 'node:assert/strict';
import test from 'node:test';

import { NeuralHistoryModel, PredictorController } from '../dist/index.js';

const createMemoryStorage = () => {
  const values = new Map();

  return {
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
    removeItem(key) {
      values.delete(key);
    },
  };
};

test('neural history predicts D after repeated A->B->C sequences', async () => {
  const model = new NeuralHistoryModel('test-neural-history', 'page', {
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
  const model = new NeuralHistoryModel('test-neural-history', 'page', {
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
  const model = new NeuralHistoryModel('test-neural-history', 'page', {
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
  const model = new NeuralHistoryModel('test-neural-history', 'page', {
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

  const restored = new NeuralHistoryModel('test-neural-history', 'page', {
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

test('disabled history training still advances current context', async () => {
  const controller = new PredictorController({
    strategy: 'history-neural',
    autoStart: false,
    history: {
      storageKey: 'disabled-history-training-context',
      storage: createMemoryStorage(),
      trainingEnabled: false,
    },
  });

  const trainedStepsBefore =
    controller.getState().historyTrainingTelemetry.length;

  controller.recordAction('crm.dashboard.clients');
  await controller.waitForHistoryTraining();

  const state = controller.getState();
  assert.equal(state.historyLastTargetId, 'crm.dashboard.clients');
  assert.equal(state.historyTrainingTelemetry.length, trainedStepsBefore);

  controller.destroy();
});
