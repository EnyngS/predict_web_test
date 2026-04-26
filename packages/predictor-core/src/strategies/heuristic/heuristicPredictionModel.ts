import type { KeyValueStorage } from '../../storage';
import type { CandidateTrainingSample } from '../../types';
import { FEATURE_BASE_SIZE } from '../../features/buildFeaturePack';
import { predictHeuristicProbabilities } from './scoreHeuristicCandidates';

export interface HeuristicPredictionModelState {
  status: 'not-trained' | 'training' | 'ready' | 'error';
  error?: string;
}

export type PredictionModelState = HeuristicPredictionModelState;

export interface HeuristicModelInfo {
  sampleCount: number;
  featureSize: number;
  outputSize: number;
}

type HeuristicPredictionModelOptions = {
  storage?: KeyValueStorage;
  storageKey?: string;
};

type LegacyTrainOptions = {
  onEpochLog?: (_log: unknown) => void;
  onTrainEnd?: (_logs: unknown[]) => void;
};

export class HeuristicPredictionModel {
  state: HeuristicPredictionModelState = { status: 'not-trained' };

  private info: HeuristicModelInfo | null = null;
  private readonly storage?: KeyValueStorage;
  private readonly metaKey: string;

  constructor(options?: HeuristicPredictionModelOptions) {
    this.storage = options?.storage;
    const storageKey = options?.storageKey ?? 'predictor-model';
    this.metaKey = `${storageKey}-meta`;
  }

  getInfo(): HeuristicModelInfo | null {
    return this.info ? { ...this.info } : null;
  }

  async prepare(
    samples: CandidateTrainingSample[],
    outputSize: number,
  ): Promise<HeuristicModelInfo | null> {
    if (!samples.length) {
      this.state = { status: 'error', error: 'Not enough samples to prepare' };
      return null;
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
      return null;
    }

    this.state = { status: 'training' };
    this.info = {
      sampleCount: samples.length,
      featureSize,
      outputSize,
    };
    this.state = { status: 'ready' };

    return this.getInfo();
  }

  async train(
    samples: CandidateTrainingSample[],
    outputSize: number,
    options?: LegacyTrainOptions,
  ): Promise<unknown[]> {
    const info = await this.prepare(samples, outputSize);
    const logs: unknown[] = [];

    if (!info) {
      return logs;
    }

    options?.onTrainEnd?.(logs);
    return logs;
  }

  predict(features: number[]): number[] | null {
    if (this.state.status !== 'ready') {
      return null;
    }

    if (
      typeof this.info?.featureSize === 'number' &&
      features.length !== this.info.featureSize
    ) {
      return null;
    }

    const candidateCount =
      this.info?.outputSize ?? Math.max(0, features.length - FEATURE_BASE_SIZE);
    if (candidateCount <= 0) {
      return null;
    }

    return predictHeuristicProbabilities(features, candidateCount);
  }

  async save(): Promise<void> {
    if (this.state.status !== 'ready' || !this.storage || !this.info) {
      return;
    }

    try {
      await this.storage.setItem(this.metaKey, JSON.stringify(this.info));
    } catch (error) {
      console.warn('Failed to save heuristic model info', error);
    }
  }

  async load(): Promise<void> {
    if (!this.storage) {
      this.info = null;
      this.state = { status: 'not-trained' };
      return;
    }

    try {
      const rawState = await this.storage.getItem(this.metaKey);
      if (!rawState) {
        this.info = null;
        this.state = { status: 'not-trained' };
        return;
      }

      const parsedState = JSON.parse(rawState) as {
        sampleCount?: number;
        featureSize?: number;
        outputSize?: number;
      };

      this.info =
        typeof parsedState.featureSize === 'number' &&
        typeof parsedState.outputSize === 'number'
          ? {
              sampleCount:
                typeof parsedState.sampleCount === 'number'
                  ? parsedState.sampleCount
                  : 0,
              featureSize: parsedState.featureSize,
              outputSize: parsedState.outputSize,
            }
          : null;

      this.state = this.info ? { status: 'ready' } : { status: 'not-trained' };
    } catch (error) {
      console.warn('Failed to load heuristic model info', error);
      this.info = null;
      this.state = { status: 'not-trained' };
    }
  }

  async reset(): Promise<void> {
    this.info = null;
    this.state = { status: 'not-trained' };

    if (!this.storage) {
      return;
    }

    try {
      await this.storage.removeItem(this.metaKey);
    } catch (error) {
      console.warn('Failed to remove heuristic model info', error);
    }
  }
}

export const PredictionModel = HeuristicPredictionModel;
export const MouseHeuristicModel = HeuristicPredictionModel;
