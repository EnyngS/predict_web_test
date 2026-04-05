import type { TrainingEpochLog } from '../metrics';
import type { KeyValueStorage } from '../storage';
import type { CandidateTrainingSample, FeaturePack } from '../types';
import { normalizeScores, type ScoreRecord } from '../_shared/scoring';
import { FEATURE_BASE_SIZE } from './features';

export const DEFAULT_VALIDATION_SPLIT = 0.2;

const EPSILON = 0.001;

export interface PredictionModelState {
  status: 'not-trained' | 'training' | 'ready' | 'error';
  error?: string;
}

type MouseHeuristicModelOptions = {
  storage?: KeyValueStorage;
  storageKey?: string;
};

export const getMouseCandidateDistances = (
  features: number[],
  candidateCount: number,
): number[] | null => {
  if (!candidateCount) return null;
  const startIndex = features.length - candidateCount;
  if (startIndex < FEATURE_BASE_SIZE || startIndex < 0) return null;

  const distances = features.slice(startIndex);
  return distances.length === candidateCount ? distances : null;
};

export const predictMouseHeuristicProbabilities = (
  features: number[],
  candidateCount: number,
): number[] | null => {
  const distances = getMouseCandidateDistances(features, candidateCount);
  if (!distances) return null;

  const rawScores = distances.map(
    (distance) => 1 / Math.max(distance + EPSILON, EPSILON),
  );
  const total = rawScores.reduce((sum, value) => sum + value, 0);

  if (!total) {
    return Array(candidateCount).fill(1 / candidateCount);
  }

  return rawScores.map((value) => value / total);
};

export const scoreMouseHeuristicPrediction = (
  featurePack: FeaturePack | null | undefined,
): ScoreRecord | null => {
  if (!featurePack) return null;

  const probabilities = predictMouseHeuristicProbabilities(
    featurePack.features,
    featurePack.candidateTargetIds.length,
  );
  if (!probabilities) return null;

  const scores: ScoreRecord = {};
  featurePack.candidateTargetIds.forEach((id, index) => {
    scores[id] = probabilities[index] ?? 0;
  });

  return normalizeScores(featurePack.candidateTargetIds, scores);
};

export class MouseHeuristicModel {
  state: PredictionModelState = { status: 'not-trained' };

  private featureSize?: number;
  private outputSize?: number;
  private readonly storage?: KeyValueStorage;
  private readonly metaKey: string;

  constructor(options?: MouseHeuristicModelOptions) {
    this.storage = options?.storage;
    const storageKey = options?.storageKey ?? 'predictor-model';
    this.metaKey = `${storageKey}-meta`;
  }

  async train(
    samples: CandidateTrainingSample[],
    outputSize: number,
    options?: {
      onEpochLog?: (log: TrainingEpochLog) => void;
      onTrainEnd?: (logs: TrainingEpochLog[]) => void;
    },
  ): Promise<TrainingEpochLog[]> {
    if (!samples.length) {
      this.state = { status: 'error', error: 'Not enough samples to train' };
      return [];
    }

    const featureSize = samples[0].features.length;
    const consistent = samples.every(
      (sample) =>
        sample.features.length === featureSize &&
        sample.candidateTargetIds.length === outputSize &&
        sample.labelIndex >= 0 &&
        sample.labelIndex < outputSize,
    );

    if (!consistent) {
      this.state = { status: 'error', error: 'Inconsistent sample dimensions' };
      return [];
    }

    this.state = { status: 'training' };
    this.featureSize = featureSize;
    this.outputSize = outputSize;
    this.state = { status: 'ready' };

    const logs: TrainingEpochLog[] = [];
    options?.onTrainEnd?.(logs);
    return logs;
  }

  predict(features: number[]): number[] | null {
    if (this.state.status !== 'ready') return null;
    if (this.featureSize !== undefined && features.length !== this.featureSize) {
      return null;
    }

    const candidateCount =
      this.outputSize ?? Math.max(0, features.length - FEATURE_BASE_SIZE);
    if (candidateCount <= 0) return null;

    return predictMouseHeuristicProbabilities(features, candidateCount);
  }

  async save(): Promise<void> {
    if (this.state.status !== 'ready' || !this.storage) return;

    try {
      await this.storage.setItem(
        this.metaKey,
        JSON.stringify({
          featureSize: this.featureSize,
          outputSize: this.outputSize,
        }),
      );
    } catch (error) {
      console.warn('Failed to save prediction metadata', error);
    }
  }

  async load(): Promise<void> {
    if (!this.storage) {
      this.state = { status: 'not-trained' };
      return;
    }

    try {
      const raw = await this.storage.getItem(this.metaKey);
      if (!raw) {
        this.state = { status: 'not-trained' };
        return;
      }

      const parsed = JSON.parse(raw) as {
        featureSize?: number;
        outputSize?: number;
      };

      if (typeof parsed.featureSize === 'number') {
        this.featureSize = parsed.featureSize;
      }
      if (typeof parsed.outputSize === 'number') {
        this.outputSize = parsed.outputSize;
      }

      this.state =
        typeof this.featureSize === 'number' && typeof this.outputSize === 'number'
          ? { status: 'ready' }
          : { status: 'not-trained' };
    } catch (error) {
      console.warn('Failed to load prediction metadata', error);
      this.state = { status: 'not-trained' };
    }
  }

  async reset(): Promise<void> {
    this.featureSize = undefined;
    this.outputSize = undefined;
    this.state = { status: 'not-trained' };

    if (!this.storage) return;

    try {
      await this.storage.removeItem(this.metaKey);
    } catch (error) {
      console.warn('Failed to remove prediction metadata', error);
    }
  }
}
