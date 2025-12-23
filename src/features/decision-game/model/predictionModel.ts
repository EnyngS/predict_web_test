import * as tf from '@tensorflow/tfjs';

import type { CandidateTrainingSample } from './types';
import type { TrainingEpochLog } from '../../../shared/lib/metrics/types';

export const DEFAULT_VALIDATION_SPLIT = 0.2;

export interface PredictionModelState {
  status: 'not-trained' | 'training' | 'ready' | 'error';
  error?: string;
}

export class PredictionModel {
  state: PredictionModelState = { status: 'not-trained' };

  private model?: tf.Sequential;

  private featureSize?: number;

  private outputSize?: number;

  private readonly storageKey = 'decision-game-model';

  private readonly normalizerKey = `${this.storageKey}-normalizer`;

  private normalizer?: { mean: number[]; std: number[] };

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

    const epochLogs: TrainingEpochLog[] = [];
    let xs: tf.Tensor2D | null = null;
    let ys: tf.Tensor2D | null = null;
    let bestWeights: tf.Tensor[] | null = null;

    try {
      const shuffled = [...samples];
      tf.util.shuffle(shuffled);
      const xsData = shuffled.map((sample) => sample.features);
      const ysData = shuffled.map((sample) => {
        const vec = Array(outputSize).fill(0);
        vec[sample.labelIndex] = 1;
        return vec;
      });

      const normalizer = this.computeNormalizer(xsData);
      const normalizedXsData = xsData.map((row) =>
        row.map((value, idx) => (value - normalizer.mean[idx]) / normalizer.std[idx]),
      );

      xs = tf.tensor2d(normalizedXsData, [samples.length, featureSize]);
      ys = tf.tensor2d(ysData, [samples.length, outputSize]);

      const model = tf.sequential();
      model.add(
        tf.layers.dense({ units: 32, activation: 'relu', inputShape: [featureSize], kernelRegularizer: tf.regularizers.l2({ l2: 1e-4 }) }),
      );
      model.add(tf.layers.dense({ units: outputSize, activation: 'softmax' }));

      model.compile({
        optimizer: tf.train.adam(0.001),
        loss: 'categoricalCrossentropy',
        metrics: ['accuracy'],
      });

      let bestValLoss = Number.POSITIVE_INFINITY;
      let noImproveCount = 0;
      const patience = 6;

      const callbacks: Array<tf.CustomCallbackArgs | tf.Callback> = [
        {
          // We keep epoch numbers 1-based to be easier to read in the charts.
          onEpochEnd: async (epoch, logs) => {
            const acc = logs?.acc ?? logs?.accuracy;
            const valAcc = logs?.val_acc ?? logs?.val_accuracy;
            const log: TrainingEpochLog = {
              epoch: epoch + 1,
              loss: typeof logs?.loss === 'number' ? logs.loss : 0,
              acc: typeof acc === 'number' ? acc : undefined,
              val_loss: typeof logs?.val_loss === 'number' ? logs.val_loss : undefined,
              val_acc: typeof valAcc === 'number' ? valAcc : undefined,
            };
            epochLogs.push(log);
            if (options?.onEpochLog) options.onEpochLog(log);

            if (
              typeof log.val_loss === 'number' &&
              Number.isFinite(log.val_loss) &&
              log.val_loss < bestValLoss
            ) {
              bestValLoss = log.val_loss;
              if (bestWeights) bestWeights.forEach((w) => w.dispose());
              bestWeights = model.getWeights().map((w) => w.clone());
              noImproveCount = 0;
            } else if (typeof log.val_loss === 'number' && Number.isFinite(log.val_loss)) {
              noImproveCount += 1;
              if (noImproveCount > patience) {
                model.stopTraining = true;
              }
            }
          },
        },
      ];

      await model.fit(xs, ys, {
        epochs: 80,
        batchSize: Math.min(16, samples.length),
        shuffle: false,
        validationSplit: DEFAULT_VALIDATION_SPLIT,
        callbacks,
      });

      if (bestWeights) {
        await model.setWeights(bestWeights);
        bestWeights.forEach((w) => w.dispose());
        bestWeights = null;
      }

      if (options?.onTrainEnd) options.onTrainEnd(epochLogs);

      this.model?.dispose();
      this.model = model;
      this.featureSize = featureSize;
      this.outputSize = outputSize;
      this.normalizer = normalizer;
      this.state = { status: 'ready' };
    } catch (error) {
      this.state = {
        status: 'error',
        error: error instanceof Error ? error.message : String(error),
      };
      return [];
    } finally {
      if (xs) xs.dispose();
      if (ys) ys.dispose();
      if (bestWeights) bestWeights.forEach((w) => w.dispose());
    }

    return epochLogs;
  }

  predict(features: number[]): number[] | null {
    if (
      this.state.status !== 'ready' ||
      !this.model ||
      this.featureSize === undefined ||
      this.outputSize === undefined ||
      features.length !== this.featureSize
    ) {
      return null;
    }
    if (this.normalizer && this.normalizer.mean.length !== features.length) {
      return null;
    }

    const result = tf.tidy(() => {
      const normalized = this.normalizer
        ? features.map(
            (value, idx) => (value - this.normalizer!.mean[idx]) / this.normalizer!.std[idx],
          )
        : features;
      const input = tf.tensor2d([normalized], [1, this.featureSize!]);
      const output = this.model!.predict(input) as tf.Tensor;
      const data = Array.from(output.dataSync());
      return data.slice(0, this.outputSize);
    });

    return result;
  }

  async save(): Promise<void> {
    if (this.state.status !== 'ready' || !this.model) return;
    await this.model.save(`indexeddb://${this.storageKey}`);
    if (this.normalizer) {
      try {
        localStorage.setItem(this.normalizerKey, JSON.stringify(this.normalizer));
      } catch (error) {
        console.warn('Failed to save prediction normalizer', error);
      }
    }
  }

  async load(): Promise<void> {
    try {
      const model = (await tf.loadLayersModel(
        `indexeddb://${this.storageKey}`,
      )) as tf.Sequential;
      this.model?.dispose();
      this.model = model;
      const inputShape = model.inputs[0].shape;
      const outputShape = model.outputs[0].shape;
      const featureSize = inputShape?.[1];
      const outputSize = outputShape?.[1];
      if (typeof featureSize === 'number') this.featureSize = featureSize;
      if (typeof outputSize === 'number') this.outputSize = outputSize;
      this.normalizer = this.readNormalizer(featureSize);
      this.state = { status: 'ready' };
    } catch (error) {
      console.warn('Prediction model is not loaded from storage', error);
      this.state = { status: 'not-trained' };
    }
  }

  async reset(): Promise<void> {
    this.model?.dispose();
    this.model = undefined;
    this.featureSize = undefined;
    this.outputSize = undefined;
    this.normalizer = undefined;
    this.state = { status: 'not-trained' };
    try {
      await tf.io.removeModel(`indexeddb://${this.storageKey}`);
      localStorage.removeItem(this.normalizerKey);
    } catch (error) {
      console.warn('Failed to remove stored model', error);
    }
  }

  private computeNormalizer(xsData: number[][]): { mean: number[]; std: number[] } {
    const count = xsData.length;
    const featureSize = xsData[0]?.length ?? 0;
    const mean = Array(featureSize).fill(0);
    const variance = Array(featureSize).fill(0);

    xsData.forEach((row) => {
      for (let idx = 0; idx < featureSize; idx += 1) {
        mean[idx] += row[idx] ?? 0;
      }
    });
    for (let idx = 0; idx < featureSize; idx += 1) {
      mean[idx] = count ? mean[idx] / count : 0;
    }

    xsData.forEach((row) => {
      for (let idx = 0; idx < featureSize; idx += 1) {
        const diff = (row[idx] ?? 0) - mean[idx];
        variance[idx] += diff * diff;
      }
    });

    const std = variance.map((value) => {
      if (!count) return 1;
      const raw = Math.sqrt(value / count);
      return raw > 0 && Number.isFinite(raw) ? raw : 1;
    });

    return { mean, std };
  }

  private readNormalizer(featureSize?: number): { mean: number[]; std: number[] } | undefined {
    try {
      const raw = localStorage.getItem(this.normalizerKey);
      if (!raw) return undefined;
      const parsed = JSON.parse(raw) as { mean?: number[]; std?: number[] };
      if (!Array.isArray(parsed.mean) || !Array.isArray(parsed.std)) return undefined;
      if (typeof featureSize === 'number' && parsed.mean.length !== featureSize) {
        console.warn('Stored normalizer size does not match feature size');
        return undefined;
      }
      return { mean: parsed.mean, std: parsed.std };
    } catch (error) {
      console.warn('Failed to read prediction normalizer', error);
      return undefined;
    }
  }
}
