import assert from 'node:assert/strict';
import test from 'node:test';

import {
  FEATURE_BASE_SIZE,
  buildFeaturePack,
  runPredictionPipeline,
} from '../dist/index.js';

const VIEWPORT_WIDTH = 1000;
const VIEWPORT_HEIGHT = 800;

const createLayout = (id, left, right, top = 300, bottom = 340) => {
  const rect = {
    left,
    right,
    top,
    bottom,
    width: right - left,
    height: bottom - top,
  };

  return {
    id,
    rect,
    centerX: (left + rect.width / 2) / VIEWPORT_WIDTH,
    centerY: (top + rect.height / 2) / VIEWPORT_HEIGHT,
  };
};

const move = (t, clientX, clientY = 320) => ({
  t,
  type: 'move',
  x: clientX / VIEWPORT_WIDTH,
  y: clientY / VIEWPORT_HEIGHT,
  clientX,
  clientY,
});

const createFeaturePack = (events, layouts) => {
  const featurePack = buildFeaturePack(events, layouts, layouts.length);
  assert.ok(featurePack);
  return featurePack;
};

const createFeatureOnlyPack = (candidateTargetIds, candidateDistances) => ({
  candidateTargetIds,
  features: [
    ...Array(FEATURE_BASE_SIZE).fill(0),
    ...candidateDistances,
  ],
});

const createHistoryModel = (scores, warmupWeight = 1) => ({
  scoreCandidates(candidateIds) {
    const ranked = candidateIds
      .map((id) => ({ id, s: scores[id] ?? 0 }))
      .sort((left, right) => right.s - left.s);
    const top = ranked[0];

    return {
      model: 'neural',
      scores,
      predictedTargetId: top?.s > 0 ? top.id : null,
      confidence: top?.s ?? null,
      support: 1,
      observationCount: 1,
      warmupWeight,
      debug: {
        recentContext: [],
        observationCount: 1,
        trainedSteps: 1,
        warmupWeight,
        sequenceLengthUsed: 1,
        vocabSize: candidateIds.length,
        averageLoss: null,
        top: ranked.slice(0, 3),
      },
    };
  },
});

test('heuristic pipeline picks the nearest candidate', () => {
  const layouts = [
    createLayout('A', 300, 340),
    createLayout('B', 700, 740),
  ];
  const prediction = runPredictionPipeline({
    strategy: 'mouse',
    featurePack: createFeaturePack(
      [move(0, 80), move(100, 150), move(200, 220), move(300, 285)],
      layouts,
    ),
  });

  assert.equal(prediction.source, 'mouse');
  assert.equal(prediction.predictedTargetId, 'A');
  assert.equal(prediction.mouse.predictedTargetId, 'A');
  assert.ok((prediction.confidence ?? 0) > 0.5);
});

test('heuristic pipeline keeps feature-only packs working', () => {
  const prediction = runPredictionPipeline({
    strategy: 'mouse',
    featurePack: createFeatureOnlyPack(['A', 'B'], [0.1, 0.9]),
  });

  assert.equal(prediction.source, 'mouse');
  assert.equal(prediction.predictedTargetId, 'A');
  assert.equal(prediction.mouse.predictedTargetId, 'A');
  assert.ok((prediction.confidence ?? 0) > 0.8);
});

test('history-neural pipeline uses neural history scores for candidate ranking', () => {
  const prediction = runPredictionPipeline({
    strategy: 'history-neural',
    fallbackCandidateIds: ['B', 'C'],
    historyNeural: createHistoryModel({ B: 0.9, C: 0.1 }),
  });

  assert.equal(prediction.source, 'history-neural');
  assert.equal(prediction.predictedTargetId, 'B');
  assert.equal(prediction.history.predictedTargetId, 'B');
  assert.equal(prediction.mouse.predictedTargetId, null);
});

test('hybrid-neural pipeline blends heuristic and history scores', () => {
  const layouts = [
    createLayout('A', 300, 340),
    createLayout('B', 700, 740),
  ];

  const prediction = runPredictionPipeline({
    strategy: 'hybrid-neural',
    featurePack: createFeaturePack(
      [move(0, 80), move(100, 150), move(200, 220), move(300, 285)],
      layouts,
    ),
    historyNeural: createHistoryModel({ A: 0.05, B: 0.95 }),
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
});
