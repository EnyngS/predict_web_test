import * as tf from '@tensorflow/tfjs';

import { TARGET_IDS, type TargetId, type TrainingSample } from './types';

export interface PredictionModelState {
  status: 'not-trained' | 'training' | 'ready' | 'error';
  error?: string;
}

export class PredictionModel {
  state: PredictionModelState = { status: 'not-trained' };

  private model?: tf.Sequential;

  private featureSize?: number;

  private readonly storageKey = 'decision-game-model';

  async train(samples: TrainingSample[]): Promise<void> {
    if (!samples.length) {
      this.state = { status: 'error', error: 'Not enough samples to train' };
      return;
    }

    const featureSize = samples[0].features.length;
    const consistent = samples.every((sample) => sample.features.length === featureSize);
    if (!consistent) {
      this.state = { status: 'error', error: 'Inconsistent feature sizes' };
      return;
    }

    this.state = { status: 'training' };

    try {
      const xsData = samples.map((sample) => sample.features);
      const ysData = samples.map((sample) => {
        const vec = Array(TARGET_IDS.length).fill(0);
        const idx = TARGET_IDS.indexOf(sample.label);
        if (idx >= 0) vec[idx] = 1;
        return vec;
      });

      const xs = tf.tensor2d(xsData, [samples.length, featureSize]);
      const ys = tf.tensor2d(ysData, [samples.length, TARGET_IDS.length]);

      const model = tf.sequential();
      model.add(
        tf.layers.dense({ units: 24, activation: 'relu', inputShape: [featureSize] }),
      );
      model.add(tf.layers.dense({ units: TARGET_IDS.length, activation: 'softmax' }));

      model.compile({
        optimizer: tf.train.adam(0.01),
        loss: 'categoricalCrossentropy',
        metrics: ['accuracy'],
      });

      await model.fit(xs, ys, { epochs: 25, batchSize: 16, shuffle: true });

      xs.dispose();
      ys.dispose();

      this.model?.dispose();
      this.model = model;
      this.featureSize = featureSize;
      this.state = { status: 'ready' };
    } catch (error) {
      this.state = {
        status: 'error',
        error: error instanceof Error ? error.message : String(error),
      };
      throw error;
    }
  }

  predict(
    features: number[],
  ): { probabilities: Record<TargetId, number>; predicted: TargetId | null } | null {
    if (
      this.state.status !== 'ready' ||
      !this.model ||
      this.featureSize === undefined ||
      features.length !== this.featureSize
    ) {
      return null;
    }

    const result = tf.tidy(() => {
      const input = tf.tensor2d([features], [1, this.featureSize!]);
      const output = this.model!.predict(input) as tf.Tensor;
      const data = Array.from(output.dataSync());
      const probabilities = TARGET_IDS.reduce((acc, id, idx) => {
        acc[id] = data[idx] ?? 0;
        return acc;
      }, {} as Record<TargetId, number>);
      const maxValue = Math.max(...data);
      const topIdx = data.findIndex((value) => value === maxValue);
      const predicted = TARGET_IDS[topIdx] ?? null;
      return { probabilities, predicted };
    });

    return result;
  }

  async save(): Promise<void> {
    if (this.state.status !== 'ready' || !this.model) return;
    await this.model.save(`indexeddb://${this.storageKey}`);
  }

  async load(): Promise<void> {
    try {
      const model = (await tf.loadLayersModel(
        `indexeddb://${this.storageKey}`,
      )) as tf.Sequential;
      this.model?.dispose();
      this.model = model;
      const inputShape = model.inputs[0].shape;
      const featureSize = inputShape?.[1];
      if (typeof featureSize === 'number') {
        this.featureSize = featureSize;
      }
      this.state = { status: 'ready' };
    } catch (error) {
      console.warn('Prediction model is not loaded from storage', error);
      this.state = { status: 'not-trained' };
    }
  }
}
