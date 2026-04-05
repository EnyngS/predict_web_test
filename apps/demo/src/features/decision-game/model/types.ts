import type {
  AlarmMetrics,
  ClickMetrics,
  KeyValueStorage,
  Phase2Result,
  TrainingSample,
} from '@diplom/predictor-core';
import type { EventSourceAdapter } from '@diplom/predictor-react';

export type Phase = 'idle' | 'phase1' | 'training' | 'phase2' | 'finished';

export type InteractionMode = 'random' | 'task';

export interface Target {
  id: string;
  title: string;
}

export interface TrialOption {
  targetId: string;
  label: string;
  isCorrect?: boolean;
}

export interface TrialTask {
  prompt: string;
  options: TrialOption[];
  correctTargetId: string;
}

export interface Phase2Run {
  runId: string;
  startedAt: number;
  finishedAt?: number;
  outcomes: Phase2Result[];
  metrics: AlarmMetrics;
  clickMetrics: ClickMetrics;
}

export interface RunMetrics {
  runId: number;
  startedAt: number;
  finishedAt?: number;
  accuracy: number;
  precision?: number;
  recall?: number;
  avgLeadMs?: number;
  outcomesCount: number;
}

export interface CandidateDebugLog {
  t: number;
  candidateTargetIds: string[];
  labelTargetId: string;
  labelIndex: number;
  labelInCandidates: boolean;
  top1TargetId?: string;
  top1Prob: number | null;
  top2Prob: number | null;
  margin: number | null;
}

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
  saveSession?:
    | ((payload: DecisionExperimentSavePayload) => Promise<number | void> | number | void)
    | undefined;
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
