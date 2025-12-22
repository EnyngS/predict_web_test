import * as tf from '@tensorflow/tfjs';

import type { CandidateTrainingSample } from './types';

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

  async train(samples: CandidateTrainingSample[], outputSize: number): Promise<void> {
    if (!samples.length) {
      this.state = { status: 'error', error: 'Not enough samples to train' };
      return;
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
      return;
    }

    this.state = { status: 'training' };

    // let xs: tf.Tensor2D | null = null;
    // let ys: tf.Tensor2D | null = null;

    try {
      const xsData = samples.map((sample) => sample.features);
      const ysData = samples.map((sample) => {
        const vec = Array(outputSize).fill(0);
        vec[sample.labelIndex] = 1;
        return vec;
      });

      const xs = tf.tensor2d(xsData, [samples.length, featureSize]);
      const ys = tf.tensor2d(ysData, [samples.length, outputSize]);

      const model = tf.sequential();
      model.add(
        tf.layers.dense({ units: 32, activation: 'relu', inputShape: [featureSize] }),
      );
      model.add(tf.layers.dense({ units: outputSize, activation: 'softmax' }));

      model.compile({
        optimizer: tf.train.adam(0.01),
        loss: 'categoricalCrossentropy',
        metrics: ['accuracy'],
      });

      await model.fit(xs, ys, { epochs: 20, batchSize: 16, shuffle: true });

      xs.dispose();
      ys.dispose();

      this.model?.dispose();
      this.model = model;
      this.featureSize = featureSize;
      this.outputSize = outputSize;
      this.state = { status: 'ready' };
    } catch (error) {
      this.state = {
        status: 'error',
        error: error instanceof Error ? error.message : String(error),
      };
      throw error;
    }
    // finally {
    //   xs?.dispose();
    //   ys?.dispose();
    // }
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

    const result = tf.tidy(() => {
      const input = tf.tensor2d([features], [1, this.featureSize!]);
      const output = this.model!.predict(input) as tf.Tensor;
      const data = Array.from(output.dataSync());
      return data.slice(0, this.outputSize);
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
      const outputShape = model.outputs[0].shape;
      const featureSize = inputShape?.[1];
      const outputSize = outputShape?.[1];
      if (typeof featureSize === 'number') this.featureSize = featureSize;
      if (typeof outputSize === 'number') this.outputSize = outputSize;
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
    this.state = { status: 'not-trained' };
    try {
      await tf.io.removeModel(`indexeddb://${this.storageKey}`);
    } catch (error) {
      console.warn('Failed to remove stored model', error);
    }
  }
}
