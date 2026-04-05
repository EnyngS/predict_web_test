import type {
  AlarmMetrics,
  KeyValueStorage,
  Phase2Result,
  Phase2Run,
  Target,
  TrainingSample,
} from '@diplom/predictor-core';
import type { EventSourceAdapter } from '@diplom/predictor-react';

export type DecisionExperimentSavePayload = {
  startedAt: number;
  finishedAt: number;
  samples: TrainingSample[];
  results: Phase2Result[];
  runs?: Phase2Run[];
  targets: Target[];
};

export type DecisionExperimentSummary = {
  clickAccuracy: number;
  clickTotal: number;
  samples: number;
  results: number;
  alarmMetrics: AlarmMetrics;
  runId?: string;
  runNumber?: number;
};

export type DecisionExperimentOptions = {
  saveSession?: (payload: DecisionExperimentSavePayload) => Promise<number | void> | number | void;
  targets?: Target[];
  history?: {
    storageKey?: string;
    pageKey?: string;
    decay?: number;
    maxTargets?: number;
    weakConfidenceThreshold?: number;
    bonusWeight?: number;
    saveDebounceMs?: number;
    enabledByDefault?: boolean;
    storage?: KeyValueStorage;
  };
  constants?: {
    candidateCount?: number;
    clickPredictionLeadMs?: number;
    debugClickLogLimit?: number;
    moveThrottleMs?: number;
    phase1Trials?: number;
    phase2Trials?: number;
    predictionIntervalMs?: number;
    sampleWindowMs?: number;
  };
  behavior?: {
    eventSource?: EventSourceAdapter;
  };
  storage?: {
    modelStorage?: KeyValueStorage;
  };
};
