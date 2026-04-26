import type { TrainingEpochLog } from '../../metrics/predictionMetrics';
import type { KeyValueStorage } from '../../storage';
import type { CandidateTrainingSample } from '../../types';
import { FEATURE_BASE_SIZE } from '../../features/buildFeaturePack';
import { predictHeuristicProbabilities } from './scoreHeuristicCandidates';

export const DEFAULT_VALIDATION_SPLIT = 0.2;

export interface PredictionModelState {
  status: 'not-trained' | 'training' | 'ready' | 'error';
  error?: string;
}

type PredictionModelOptions = {
  storage?: KeyValueStorage;
  storageKey?: string;
};

export class PredictionModel {
  state: PredictionModelState = { status: 'not-trained' };

  private featureSize?: number;
  private outputSize?: number;
  private readonly storage?: KeyValueStorage;
  private readonly metaKey: string;

  constructor(options?: PredictionModelOptions) {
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
    const hasConsistentShape = samples.every(
      (sample) =>
        sample.features.length === featureSize &&
        sample.candidateTargetIds.length === outputSize &&
        sample.labelIndex >= 0 &&
        sample.labelIndex < outputSize,
    );

    if (!hasConsistentShape) {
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
    if (this.state.status !== 'ready') {
      return null;
    }

    if (this.featureSize !== undefined && features.length !== this.featureSize) {
      return null;
    }

    const candidateCount =
      this.outputSize ?? Math.max(0, features.length - FEATURE_BASE_SIZE);
    if (candidateCount <= 0) {
      return null;
    }

    return predictHeuristicProbabilities(features, candidateCount);
  }

  async save(): Promise<void> {
    if (this.state.status !== 'ready' || !this.storage) {
      return;
    }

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
      const rawState = await this.storage.getItem(this.metaKey);
      if (!rawState) {
        this.state = { status: 'not-trained' };
        return;
      }

      const parsedState = JSON.parse(rawState) as {
        featureSize?: number;
        outputSize?: number;
      };

      if (typeof parsedState.featureSize === 'number') {
        this.featureSize = parsedState.featureSize;
      }
      if (typeof parsedState.outputSize === 'number') {
        this.outputSize = parsedState.outputSize;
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

    if (!this.storage) {
      return;
    }

    try {
      await this.storage.removeItem(this.metaKey);
    } catch (error) {
      console.warn('Failed to remove prediction metadata', error);
    }
  }
}

export const MouseHeuristicModel = PredictionModel;
