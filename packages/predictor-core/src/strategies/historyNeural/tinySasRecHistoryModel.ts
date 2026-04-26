import * as tf from '@tensorflow/tfjs';

import {
  hasPositiveScores,
  normalizeScores,
  rankCandidates,
} from '../../shared/scoring';
import type { KeyValueStorage } from '../../storage';
import type {
  NeuralHistoryModelConfig,
  NeuralHistoryScoreResult,
  PersistedTinySasRecHistoryState,
  SerializedModelWeight,
  TinySasRecHistoryModelOptions,
} from './types';

const DEFAULT_CONFIG: NeuralHistoryModelConfig = {
  maxSequenceLength: 6,
  embeddingDim: 12,
  gruUnits: 16,
  learningRate: 0.01,
  trainingStepsPerClick: 1,
  warmupMinObservations: 8,
  hybridHistoryWeightMax: 1,
  maxTargetCount: 256,
};

const REPLAY_BUFFER_SIZE = 48;
const REPLAY_BATCH_SIZE = 6;

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));

const uniqueIds = (values: string[]) =>
  Array.from(new Set(values.filter(Boolean)));

type ReplayExample = {
  historySequence: number[];
  targetIndex: number;
};

const resolveConfig = (
  options?: TinySasRecHistoryModelOptions,
): NeuralHistoryModelConfig => ({
  maxSequenceLength: Math.max(
    1,
    Math.floor(options?.maxSequenceLength ?? DEFAULT_CONFIG.maxSequenceLength),
  ),
  embeddingDim: Math.max(
    8,
    Math.floor(options?.embeddingDim ?? DEFAULT_CONFIG.embeddingDim),
  ),
  gruUnits: Math.max(8, Math.floor(options?.gruUnits ?? DEFAULT_CONFIG.gruUnits)),
  learningRate: Math.max(
    0.0005,
    options?.learningRate ?? DEFAULT_CONFIG.learningRate,
  ),
  trainingStepsPerClick: Math.max(
    1,
    Math.floor(options?.trainingStepsPerClick ?? DEFAULT_CONFIG.trainingStepsPerClick),
  ),
  warmupMinObservations: Math.max(
    1,
    Math.floor(
      options?.warmupMinObservations ?? DEFAULT_CONFIG.warmupMinObservations,
    ),
  ),
  hybridHistoryWeightMax: clamp(
    options?.hybridHistoryWeightMax ?? DEFAULT_CONFIG.hybridHistoryWeightMax,
    0,
    1,
  ),
  maxTargetCount: Math.max(
    8,
    Math.floor(options?.maxTargetCount ?? DEFAULT_CONFIG.maxTargetCount),
  ),
});

const createModel = (config: NeuralHistoryModelConfig): tf.LayersModel => {
  const historyInput = tf.input({
    shape: [config.maxSequenceLength],
    dtype: 'int32',
    name: 'history',
  });

  const embedded = tf.layers.embedding({
    inputDim: config.maxTargetCount + 1,
    outputDim: config.embeddingDim,
    name: 'target_embedding',
    maskZero: true,
  }).apply(historyInput) as tf.SymbolicTensor;

  const encoded = tf.layers.gru({
    units: config.gruUnits,
    name: 'history_gru',
    recurrentInitializer: 'glorotUniform',
  }).apply(embedded) as tf.SymbolicTensor;

  const output = tf.layers.dense({
    units: config.maxTargetCount + 1,
    activation: 'softmax',
    name: 'next_target_scores',
  }).apply(encoded) as tf.SymbolicTensor;

  const model = tf.model({
    inputs: historyInput,
    outputs: output,
    name: 'history_sequence_model',
  });

  model.compile({
    optimizer: tf.train.adam(config.learningRate),
    loss: 'categoricalCrossentropy',
  });

  return model;
};

const serializeWeights = (model: tf.LayersModel): SerializedModelWeight[] =>
  model.getWeights().map((tensor) => ({
    shape: [...tensor.shape],
    values: Array.from(tensor.dataSync()),
  }));

const restoreWeights = (
  model: tf.LayersModel,
  serialized: SerializedModelWeight[] | null | undefined,
) => {
  if (!serialized?.length) return;

  const tensors = serialized.map((item) => tf.tensor(item.values, item.shape));
  try {
    model.setWeights(tensors);
  } catch (error) {
    console.warn('Failed to restore neural history weights', error);
  } finally {
    tensors.forEach((tensor) => tensor.dispose());
  }
};

export class TinySasRecHistoryModel {
  private readonly storageKey: string;
  private readonly storage?: KeyValueStorage;
  private readonly config: NeuralHistoryModelConfig;

  private recentTargets: string[] = [];
  private targetIds: string[] = [];
  private observationCount = 0;
  private trainedSteps = 0;
  private lastTargetId: string | null = null;
  private modelWeights: SerializedModelWeight[] | null = null;
  private model: tf.LayersModel | null = null;
  private replayBuffer: ReplayExample[] = [];

  constructor(
    storageKey: string,
    pageKeyOrOptions?: string | TinySasRecHistoryModelOptions,
    maybeOptions?: TinySasRecHistoryModelOptions,
  ) {
    const options =
      typeof pageKeyOrOptions === 'string' || pageKeyOrOptions === undefined
        ? maybeOptions
        : pageKeyOrOptions;
    this.storageKey = storageKey;
    this.storage = options?.storage;
    this.config = resolveConfig(options);
  }

  async init(): Promise<void> {
    this.ensureModel();
    await this.load();
  }

  async load(): Promise<void> {
    this.resetMemory();
    if (!this.storage) return;

    try {
      const raw = await this.storage.getItem(this.storageKey);
      if (!raw) return;

      const state = JSON.parse(raw) as Partial<PersistedTinySasRecHistoryState>;
      if (state.version !== 2) return;

      this.recentTargets = Array.isArray(state.recentTargets)
        ? state.recentTargets.slice(-this.config.maxSequenceLength)
        : [];
      this.targetIds = Array.isArray(state.targetIds) ? state.targetIds : [];
      this.observationCount = Math.max(0, Math.floor(state.observationCount ?? 0));
      this.trainedSteps = Math.max(0, Math.floor(state.trainedSteps ?? 0));
      this.lastTargetId = typeof state.lastTargetId === 'string' ? state.lastTargetId : null;
      this.modelWeights = Array.isArray(state.modelWeights) ? state.modelWeights : null;
    } catch (error) {
      console.warn('Failed to load neural history model', error);
      this.resetMemory();
    }
  }

  async save(): Promise<void> {
    if (!this.storage) return;

    try {
      await this.storage.setItem(this.storageKey, JSON.stringify(this.serialize()));
    } catch (error) {
      console.warn('Failed to save neural history model', error);
    }
  }

  async reset(): Promise<void> {
    this.resetMemory();

    if (!this.storage) return;
    try {
      await this.storage.removeItem(this.storageKey);
    } catch (error) {
      console.warn('Failed to reset neural history model', error);
    }
  }

  async observeClick(targetId: string, candidateTargetIds?: string[]): Promise<void> {
    await this.recordClick(targetId, candidateTargetIds);
  }

  async recordClick(
    targetId: string,
    _candidateTargetIds?: string[],
  ): Promise<void> {
    const historyBeforeClick = [...this.recentTargets];
    const targetIndex = this.ensureTargetIndex(targetId);

    if (historyBeforeClick.length && targetIndex > 0) {
      await this.trainOnSequence(historyBeforeClick, targetIndex);
    }

    this.observationCount += 1;
    this.trainedSteps = Math.max(this.trainedSteps, 0);
    this.lastTargetId = targetId;
    this.recentTargets = [...historyBeforeClick, targetId].slice(
      -this.config.maxSequenceLength,
    );
  }

  predictNext(history: string[] = this.recentTargets) {
    const knownTargetIds = uniqueIds(this.targetIds);
    const scores = this.predictKnownScores(history);
    const ranked = rankCandidates(knownTargetIds, scores);
    const top = ranked[0];
    const top1 = top?.score ?? 0;
    const top2 = ranked[1]?.score ?? 0;

    return {
      scores,
      ranked,
      predictedTargetId: top?.id ?? null,
      confidence: top1 > 0 ? clamp(0.6 * top1 + 0.4 * clamp(top1 - top2)) : null,
    };
  }

  predictTopK(history: string[] = this.recentTargets, k = 3) {
    return this.predictNext(history).ranked.slice(0, Math.max(1, k));
  }

  scoreCandidates(candidateTargetIds: string[]): NeuralHistoryScoreResult {
    const candidateIds = uniqueIds(candidateTargetIds);
    const emptyScores = Object.fromEntries(candidateIds.map((id) => [id, 0])) as Record<
      string,
      number
    >;

    if (!candidateIds.length || !this.recentTargets.length || this.trainedSteps <= 0) {
      return this.createResult(candidateIds, emptyScores);
    }

    const knownScores = this.predictKnownScores(this.recentTargets);
    const scores = normalizeScores(
      candidateIds,
      Object.fromEntries(candidateIds.map((id) => [id, knownScores[id] ?? 0])),
    );

    return this.createResult(candidateIds, scores);
  }

  getScores(candidateTargetIds: string[]) {
    return this.scoreCandidates(candidateTargetIds);
  }

  getDebugSnapshot() {
    return {
      recentContext: [...this.recentTargets],
      lastTargetId: this.lastTargetId,
      observationCount: this.observationCount,
      trainedSteps: this.trainedSteps,
      vocabSize: this.targetIds.length,
    };
  }

  getLastTargetId(): string | null {
    return this.lastTargetId;
  }

  getObservationCount(): number {
    return this.observationCount;
  }

  getConfig(): NeuralHistoryModelConfig {
    return { ...this.config };
  }

  serialize(): PersistedTinySasRecHistoryState {
    if (this.model) {
      this.modelWeights = serializeWeights(this.model);
    }

    return {
      version: 2,
      recentTargets: [...this.recentTargets],
      targetIds: [...this.targetIds],
      observationCount: this.observationCount,
      trainedSteps: this.trainedSteps,
      lastTargetId: this.lastTargetId ?? undefined,
      modelWeights: this.modelWeights,
    };
  }

  hydrate(state: PersistedTinySasRecHistoryState): void {
    this.resetMemory();
    if (state.version !== 2) return;

    this.recentTargets = Array.isArray(state.recentTargets)
      ? state.recentTargets.slice(-this.config.maxSequenceLength)
      : [];
    this.targetIds = Array.isArray(state.targetIds) ? state.targetIds : [];
    this.observationCount = Math.max(0, Math.floor(state.observationCount ?? 0));
    this.trainedSteps = Math.max(0, Math.floor(state.trainedSteps ?? 0));
    this.lastTargetId = typeof state.lastTargetId === 'string' ? state.lastTargetId : null;
    this.modelWeights = Array.isArray(state.modelWeights) ? state.modelWeights : null;
  }

  destroy(): void {
    if (!this.model) return;
    this.model.dispose();
    this.model = null;
  }

  private async trainOnSequence(historyBeforeClick: string[], targetIndex: number) {
    const currentExample: ReplayExample = {
      historySequence: this.encodeSequence(historyBeforeClick),
      targetIndex,
    };
    const batch = [currentExample, ...this.sampleReplayExamples(REPLAY_BATCH_SIZE - 1)];
    const historyTensor = tf.tensor2d(
      batch.map((item) => item.historySequence),
      [batch.length, this.config.maxSequenceLength],
      'int32',
    );
    const labelTensor = tf.tensor2d(
      batch.map((item) =>
        Array.from(
          { length: this.config.maxTargetCount + 1 },
          (_, index) => (index === item.targetIndex ? 1 : 0),
        ),
      ),
      [batch.length, this.config.maxTargetCount + 1],
    );
    const model = this.ensureModel();

    try {
      for (let step = 0; step < this.config.trainingStepsPerClick; step += 1) {
        await model.trainOnBatch(historyTensor, labelTensor);
        this.trainedSteps += 1;
      }
      this.modelWeights = serializeWeights(model);
      this.pushReplayExample(currentExample);
    } finally {
      historyTensor.dispose();
      labelTensor.dispose();
    }
  }

  private createResult(
    candidateIds: string[],
    scores: Record<string, number>,
  ): NeuralHistoryScoreResult {
    const ranked = hasPositiveScores(candidateIds, scores)
      ? rankCandidates(candidateIds, scores)
      : candidateIds.map((id) => ({ id, score: scores[id] ?? 0 }));
    const top = ranked.slice(0, 3).map((item) => ({ id: item.id, s: item.score }));
    const top1 = ranked[0]?.score ?? 0;
    const top2 = ranked[1]?.score ?? 0;
    const confidence = hasPositiveScores(candidateIds, scores)
      ? clamp(0.6 * top1 + 0.4 * clamp(top1 - top2))
      : null;

    return {
      model: 'neural',
      scores,
      predictedTargetId: hasPositiveScores(candidateIds, scores) ? ranked[0]?.id ?? null : null,
      confidence,
      support: this.observationCount,
      observationCount: this.observationCount,
      warmupWeight: this.computeWarmupWeight(),
      debug: {
        recentContext: [...this.recentTargets],
        observationCount: this.observationCount,
        trainedSteps: this.trainedSteps,
        warmupWeight: this.computeWarmupWeight(),
        sequenceLengthUsed: this.recentTargets.length,
        vocabSize: this.targetIds.length,
        averageLoss: null,
        top,
      },
    };
  }

  private predictKnownScores(history: string[]) {
    const distribution = this.predictDistribution(history);
    const knownTargetIds = uniqueIds(this.targetIds);

    return Object.fromEntries(
      knownTargetIds.map((targetId) => {
        const index = this.getTargetIndex(targetId);
        return [targetId, index > 0 ? distribution[index] ?? 0 : 0];
      }),
    ) as Record<string, number>;
  }

  private predictDistribution(history: string[]) {
    const historySequence = this.encodeSequence(history);

    return tf.tidy(() => {
      const output = this.ensureModel().predict(
        tf.tensor2d([historySequence], [1, this.config.maxSequenceLength], 'int32'),
      ) as tf.Tensor;

      return Array.from(output.dataSync());
    });
  }

  private ensureModel(): tf.LayersModel {
    if (!this.model) {
      this.model = createModel(this.config);
      restoreWeights(this.model, this.modelWeights);
    }
    return this.model;
  }

  private ensureTargetIndex(targetId: string): number {
    const existing = this.getTargetIndex(targetId);
    if (existing !== -1) return existing;
    if (this.targetIds.length >= this.config.maxTargetCount) return 0;

    this.targetIds.push(targetId);
    return this.targetIds.length;
  }

  private getTargetIndex(targetId: string): number {
    const existing = this.targetIds.indexOf(targetId);
    return existing === -1 ? -1 : existing + 1;
  }

  private encodeSequence(history: string[]): number[] {
    const trimmed = history.slice(-this.config.maxSequenceLength);
    const padding = Array.from(
      { length: this.config.maxSequenceLength - trimmed.length },
      () => 0,
    );

    return [
      ...padding,
      ...trimmed.map((targetId) => {
        const index = this.getTargetIndex(targetId);
        return index > 0 ? index : 0;
      }),
    ];
  }

  private computeWarmupWeight() {
    if (this.trainedSteps <= 0) return 0;
    const progress = clamp(this.observationCount / this.config.warmupMinObservations);
    return this.config.hybridHistoryWeightMax * progress;
  }

  private sampleReplayExamples(limit: number) {
    if (limit <= 0 || this.replayBuffer.length === 0) {
      return [];
    }

    return this.replayBuffer.slice(-limit);
  }

  private pushReplayExample(example: ReplayExample) {
    this.replayBuffer.push({
      historySequence: [...example.historySequence],
      targetIndex: example.targetIndex,
    });

    if (this.replayBuffer.length > REPLAY_BUFFER_SIZE) {
      this.replayBuffer.splice(0, this.replayBuffer.length - REPLAY_BUFFER_SIZE);
    }
  }

  private resetMemory() {
    this.recentTargets = [];
    this.targetIds = [];
    this.observationCount = 0;
    this.trainedSteps = 0;
    this.lastTargetId = null;
    this.modelWeights = null;
    this.replayBuffer = [];
    if (this.model) {
      this.model.dispose();
      this.model = null;
    }
  }
}
