import type { KeyValueStorage } from '../../storage';

export interface NeuralHistoryModelConfig {
  maxSequenceLength: number;
  embeddingDim: number;
  gruUnits: number;
  learningRate: number;
  trainingStepsPerClick: number;
  warmupMinObservations: number;
  hybridHistoryWeightMax: number;
  maxTargetCount: number;
}

export interface NeuralHistoryModelOptions
  extends Partial<NeuralHistoryModelConfig> {
  storage?: KeyValueStorage;
}

export interface PersistedNeuralHistoryState {
  version: 2;
  recentTargets: string[];
  targetIds: string[];
  observationCount: number;
  trainedSteps: number;
  lastTargetId?: string;
  modelWeights: SerializedModelWeight[] | null;
}

export interface SerializedModelWeight {
  shape: number[];
  values: number[];
}

export interface NeuralHistoryTrainingPoint {
  step: number;
  observationCount: number;
  loss: number;
  warmupWeight: number;
}

export interface NeuralHistoryTopCandidate {
  id: string;
  s: number;
}

export interface NeuralHistoryScoreDebugSnapshot {
  recentContext: string[];
  observationCount: number;
  trainedSteps: number;
  warmupWeight: number;
  sequenceLengthUsed: number;
  vocabSize: number;
  averageLoss: number | null;
  top: NeuralHistoryTopCandidate[];
}

export interface NeuralHistoryScoreResult {
  model: 'neural';
  scores: Record<string, number>;
  predictedTargetId: string | null;
  confidence: number | null;
  support: number;
  observationCount: number;
  warmupWeight: number;
  debug: NeuralHistoryScoreDebugSnapshot;
}
