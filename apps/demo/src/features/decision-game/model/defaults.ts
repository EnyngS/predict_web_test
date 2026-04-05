import {
  CANDIDATE_COUNT,
  CLICK_PREDICTION_LEAD_MS,
  MOVE_THROTTLE_MS,
  PREDICTION_INTERVAL_MS,
  SAMPLE_WINDOW_MS,
  type PredictionState,
} from '@diplom/predictor-core';

import type { Target } from './types';

const DECISION_GAME_PHASE1_TRIALS = 100;
const DECISION_GAME_PHASE2_TRIALS = 30;
const DECISION_GAME_DEBUG_CLICK_LOG_LIMIT = 20;

export const DEFAULT_DECISION_EXPERIMENT_TARGETS: Target[] = 'ABCDEFGHIJ'
  .split('')
  .map((id) => ({
    id,
    title: `Вариант ${id}`,
  }));

export const DEFAULT_DECISION_EXPERIMENT_CONSTANTS = {
  candidateCount: CANDIDATE_COUNT,
  clickPredictionLeadMs: CLICK_PREDICTION_LEAD_MS,
  debugClickLogLimit: DECISION_GAME_DEBUG_CLICK_LOG_LIMIT,
  moveThrottleMs: MOVE_THROTTLE_MS,
  phase1Trials: DECISION_GAME_PHASE1_TRIALS,
  phase2Trials: DECISION_GAME_PHASE2_TRIALS,
  predictionIntervalMs: PREDICTION_INTERVAL_MS,
  sampleWindowMs: SAMPLE_WINDOW_MS,
};

export const DEFAULT_DECISION_EXPERIMENT_HISTORY = {
  storageKey: 'decision-game-history',
  pageKey: 'decision-game',
  decay: 0.985,
  maxTargets: 50,
  weakConfidenceThreshold: 0.3,
  bonusWeight: 0.5,
  saveDebounceMs: 1000,
  enabledByDefault: true,
};

export const createEmptyPredictionState = (): PredictionState => ({
  predictedTargetId: null,
  confidence: null,
  candidateTargetIds: [],
});
