import assert from 'node:assert/strict';
import test from 'node:test';

import {
  PredictorController,
  buildFeaturePack,
  scoreHeuristicCandidateDetails,
} from '../dist/index.js';

const VIEWPORT_WIDTH = 1000;
const VIEWPORT_HEIGHT = 800;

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

const createRect = (left, right, top = 300, bottom = 340) => ({
  left,
  right,
  top,
  bottom,
  width: right - left,
  height: bottom - top,
});

const createLayout = (id, left, right, top = 300, bottom = 340) => {
  const rect = createRect(left, right, top, bottom);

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

const buildPack = (events, layouts) => {
  const featurePack = buildFeaturePack(events, layouts, layouts.length);
  assert.ok(featurePack);
  return featurePack;
};

const getCandidate = (result, targetId) => {
  const candidate = result.candidates.find((item) => item.targetId === targetId);
  assert.ok(candidate, `missing candidate ${targetId}`);
  return candidate;
};

test('heuristic scorer prefers the near button when the cursor moves directly toward it', () => {
  const layouts = [
    createLayout('near', 300, 340),
    createLayout('far', 700, 740),
  ];
  const result = scoreHeuristicCandidateDetails(
    buildPack(
      [move(0, 80), move(100, 150), move(200, 220), move(300, 285)],
      layouts,
    ),
  );

  assert.ok(result);
  assert.equal(result.predictedTargetId, 'near');
  assert.equal(result.hasReliableMotion, true);

  const near = getCandidate(result, 'near');
  assert.ok(near.breakdown.directionScore > 0.95);
  assert.ok(near.breakdown.approachScore > 0.8);
  assert.ok((result.confidence ?? 0) > 0);
});

test('heuristic lookahead can prefer the farther button on the same movement line', () => {
  const layouts = [
    createLayout('near', 190, 210),
    createLayout('far', 300, 320),
  ];
  const result = scoreHeuristicCandidateDetails(
    buildPack(
      [move(0, 134), move(100, 166), move(200, 198), move(300, 230)],
      layouts,
    ),
  );

  assert.ok(result);
  assert.equal(result.predictedTargetId, 'far');

  const far = getCandidate(result, 'far');
  const near = getCandidate(result, 'near');
  assert.equal(far.breakdown.lookaheadScore, 1);
  assert.equal(near.breakdown.hoverScore, 0.5);
  assert.ok(far.score > near.score);
});

test('heuristic scorer keeps the currently hovered button above lookahead', () => {
  const layouts = [
    createLayout('current', 220, 260),
    createLayout('next', 330, 370),
  ];
  const result = scoreHeuristicCandidateDetails(
    buildPack(
      [move(0, 120), move(100, 160), move(200, 200), move(300, 240)],
      layouts,
    ),
  );

  assert.ok(result);
  assert.equal(result.predictedTargetId, 'current');

  const current = getCandidate(result, 'current');
  const next = getCandidate(result, 'next');
  assert.equal(current.breakdown.hoverScore, 1);
  assert.equal(next.breakdown.lookaheadScore, 1);
  assert.ok(current.score < 1);
  assert.ok(current.score > next.score);
});

test('heuristic scorer lowers confidence when the cursor passes nearby but is not aimed at the button', () => {
  const layouts = [createLayout('button', 300, 340, 300, 340)];
  const result = scoreHeuristicCandidateDetails(
    buildPack(
      [
        move(0, 220, 80),
        move(100, 260, 80),
        move(200, 300, 80),
        move(300, 340, 80),
      ],
      layouts,
    ),
  );

  assert.ok(result);

  const button = getCandidate(result, 'button');
  assert.ok(button.breakdown.directionScore < 0.1);
  assert.ok((result.confidence ?? 0) < 0.2);
});

test('heuristic scorer remains stable when the cursor decelerates before the button', () => {
  const layouts = [
    createLayout('button', 300, 340),
    createLayout('other', 650, 690),
  ];
  const result = scoreHeuristicCandidateDetails(
    buildPack(
      [move(0, 120), move(100, 220), move(200, 290), move(300, 320)],
      layouts,
    ),
  );

  assert.ok(result);
  assert.equal(result.predictedTargetId, 'button');

  const button = getCandidate(result, 'button');
  const other = getCandidate(result, 'other');
  assert.equal(button.breakdown.hoverScore, 1);
  assert.ok(button.breakdown.lookaheadScore > 0);
  assert.ok(button.score > other.score);
});

test('heuristic scorer does not use lookahead or early intent when acceleration cannot be computed', async () => {
  const layouts = [createLayout('button', 300, 340)];
  const result = scoreHeuristicCandidateDetails(
    buildPack([move(0, 150), move(100, 250)], layouts),
  );

  assert.ok(result);
  assert.equal(result.hasReliableMotion, false);
  assert.equal(result.isMoving, true);
  assert.equal(getCandidate(result, 'button').breakdown.lookaheadScore, 0);

  let listeners;
  let now = 0;
  let intentCount = 0;
  const rect = createRect(300, 340);
  const eventSource = {
    start(nextListeners) {
      listeners = nextListeners;
      return () => undefined;
    },
    getViewportSize() {
      return { width: VIEWPORT_WIDTH, height: VIEWPORT_HEIGHT };
    },
    now() {
      return now;
    },
  };
  const controller = new PredictorController({
    strategy: 'mouse',
    autoStart: false,
    alarmMinConfidence: 0,
    candidateCount: 1,
    behavior: {
      eventSource,
      throttleMs: 0,
      sampleWindowMs: 1000,
      predictionIntervalMs: 10,
    },
    actions: {
      button: {
        minConfidence: 0,
        onIntent() {
          intentCount += 1;
        },
      },
    },
    history: {
      storageKey: 'heuristic-insufficient-acceleration',
      storage: createMemoryStorage(),
    },
  });

  controller.setTargetNode('button', {
    getBoundingClientRect() {
      return rect;
    },
  });
  controller.start();
  now = 0;
  listeners.onMove({ clientX: 150, clientY: 320, timestamp: now });
  now = 100;
  listeners.onMove({ clientX: 250, clientY: 320, timestamp: now });

  await new Promise((resolve) => {
    setTimeout(resolve, 30);
  });

  controller.destroy();
  assert.equal(intentCount, 0);
});
