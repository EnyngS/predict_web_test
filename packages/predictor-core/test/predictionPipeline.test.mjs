import assert from 'node:assert/strict';
import test from 'node:test';

import {
  FEATURE_BASE_SIZE,
  TinySasRecHistoryModel,
  runPredictionPipeline,
} from '../dist/index.js';

const createFeaturePack = (candidateTargetIds, candidateDistances) => ({
  candidateTargetIds,
  features: [
    ...Array(FEATURE_BASE_SIZE).fill(0),
    ...candidateDistances,
  ],
});

test('heuristic pipeline picks the nearest candidate', () => {
  const prediction = runPredictionPipeline({
    strategy: 'mouse',
    featurePack: createFeaturePack(['A', 'B'], [0.1, 0.9]),
  });

  assert.equal(prediction.source, 'mouse');
  assert.equal(prediction.predictedTargetId, 'A');
  assert.equal(prediction.mouse.predictedTargetId, 'A');
  assert.ok((prediction.confidence ?? 0) > 0.8);
});

test('history-neural pipeline uses neural history scores for candidate ranking', async () => {
  const historyNeural = new TinySasRecHistoryModel('test-history-only', {
    maxSequenceLength: 4,
    embeddingDim: 8,
    gruUnits: 12,
    learningRate: 0.03,
    trainingStepsPerClick: 1,
    warmupMinObservations: 4,
  });

  for (let cycle = 0; cycle < 20; cycle += 1) {
    await historyNeural.recordClick('A');
    await historyNeural.recordClick('B');
  }

  await historyNeural.recordClick('A');

  const prediction = runPredictionPipeline({
    strategy: 'history-neural',
    fallbackCandidateIds: ['B', 'C'],
    historyNeural,
  });

  assert.equal(prediction.source, 'history-neural');
  assert.equal(prediction.predictedTargetId, 'B');
  assert.equal(prediction.history.predictedTargetId, 'B');
  assert.equal(prediction.mouse.predictedTargetId, null);

  historyNeural.destroy();
});

test('hybrid-neural pipeline blends heuristic and history scores', async () => {
  const historyNeural = new TinySasRecHistoryModel('test-hybrid-neural', {
    maxSequenceLength: 4,
    embeddingDim: 8,
    gruUnits: 12,
    learningRate: 0.03,
    trainingStepsPerClick: 1,
    warmupMinObservations: 4,
    hybridHistoryWeightMax: 1,
  });

  for (let cycle = 0; cycle < 24; cycle += 1) {
    await historyNeural.recordClick('A');
    await historyNeural.recordClick('B');
  }

  await historyNeural.recordClick('A');

  const prediction = runPredictionPipeline({
    strategy: 'hybrid-neural',
    featurePack: createFeaturePack(['A', 'B'], [0.4, 0.6]),
    historyNeural,
    hybrid: {
      mouseWeight: 0.3,
      historyWeight: 0.7,
    },
  });

  assert.equal(prediction.source, 'hybrid-neural');
  assert.equal(prediction.mouse.predictedTargetId, 'A');
  assert.equal(prediction.history.predictedTargetId, 'B');
  assert.equal(prediction.predictedTargetId, 'B');
  assert.ok(prediction.blend.historyWeight > 0);
  assert.ok(prediction.blend.mouseWeight < 1);

  historyNeural.destroy();
});
