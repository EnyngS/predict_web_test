import {
  CANDIDATE_COUNT,
  CLICK_PREDICTION_LEAD_MS,
  DEBUG_CLICK_LOG_LIMIT,
  MOVE_THROTTLE_MS,
  PHASE1_TRIALS,
  PHASE2_TRIALS,
  PREDICTION_INTERVAL_MS,
  SAMPLE_WINDOW_MS,
  type PredictionState,
  type Target,
} from '@diplom/predictor-core';

export const DEFAULT_DECISION_EXPERIMENT_TARGETS: Target[] = 'ABCDEFGHIJ'
  .split('')
  .map((id) => ({
    id,
    title: `Вариант ${id}`,
  }));

export const DEFAULT_DECISION_EXPERIMENT_CONSTANTS = {
  candidateCount: CANDIDATE_COUNT,
  clickPredictionLeadMs: CLICK_PREDICTION_LEAD_MS,
  debugClickLogLimit: DEBUG_CLICK_LOG_LIMIT,
  moveThrottleMs: MOVE_THROTTLE_MS,
  phase1Trials: PHASE1_TRIALS,
  phase2Trials: PHASE2_TRIALS,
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
