import type { TrainingEpochLog } from './metrics';
import type { HistoryPrior } from './history/historyPrior';
import type { KeyValueStorage } from './storage/types';
import type {
  CandidateTrainingSample,
  FeaturePack,
  HybridStrategyOptions,
  PredictionSnapshot,
  PredictorStrategy,
  RankedCandidateScore,
} from './types';
import { FEATURE_BASE_SIZE } from './features';

export const DEFAULT_VALIDATION_SPLIT = 0.2;

const EPSILON = 0.001;
const DEFAULT_MOUSE_WEIGHT = 0.7;
const DEFAULT_HISTORY_WEIGHT = 0.3;

export interface PredictionModelState {
  status: 'not-trained' | 'training' | 'ready' | 'error';
  error?: string;
}

type PredictionModelOptions = {
  storage?: KeyValueStorage;
  storageKey?: string;
};

type ScoreRecord = Record<string, number>;

const sanitizeScore = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

const normalizeScores = (candidateIds: string[], scores: ScoreRecord): ScoreRecord => {
  const normalized: ScoreRecord = {};
  let total = 0;

  candidateIds.forEach((id) => {
    const score = sanitizeScore(scores[id] ?? 0);
    normalized[id] = score;
    total += score;
  });

  if (total <= 0) {
    candidateIds.forEach((id) => {
      normalized[id] = 0;
    });
    return normalized;
  }

  candidateIds.forEach((id) => {
    normalized[id] = normalized[id] / total;
  });

  return normalized;
};

const hasPositiveScores = (candidateIds: string[], scores: ScoreRecord | null) => {
  if (!scores) return false;
  return candidateIds.some((id) => sanitizeScore(scores[id] ?? 0) > 0);
};

const rankCandidates = (
  candidateIds: string[],
  scores: ScoreRecord,
  mouseScores?: ScoreRecord | null,
  historyScores?: ScoreRecord | null,
): RankedCandidateScore[] =>
  candidateIds
    .map((id, index) => ({
      id,
      index,
      score: sanitizeScore(scores[id] ?? 0),
      mouseScore: mouseScores ? sanitizeScore(mouseScores[id] ?? 0) : null,
      historyScore: historyScores ? sanitizeScore(historyScores[id] ?? 0) : null,
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.index - b.index;
    })
    .map(({ index: _index, ...item }) => item);

const toTopPrediction = (candidateIds: string[], scores: ScoreRecord | null) => {
  if (!hasPositiveScores(candidateIds, scores)) {
    return {
      predictedTargetId: null,
      confidence: null,
    };
  }

  const ranked = rankCandidates(candidateIds, scores as ScoreRecord);
  const top = ranked[0];

  return {
    predictedTargetId: top?.id ?? null,
    confidence: top?.score ?? null,
  };
};

export const createEmptyPredictionSnapshot = (
  strategy: PredictorStrategy = 'hybrid',
): PredictionSnapshot => ({
  strategy,
  source: 'none',
  predictedTargetId: null,
  confidence: null,
  candidateTargetIds: [],
  rankedCandidates: [],
  mouse: {
    predictedTargetId: null,
    confidence: null,
  },
  history: {
    predictedTargetId: null,
    confidence: null,
  },
});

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

  const rawScores = distances.map((distance) => 1 / Math.max(distance + EPSILON, EPSILON));
  const total = rawScores.reduce((sum, value) => sum + value, 0);

  if (!total) {
    return Array(candidateCount).fill(1 / candidateCount);
  }

  return rawScores.map((value) => value / total);
};

const scoreMousePrediction = (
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

const scoreHistoryPrediction = (
  historyPrior: Pick<HistoryPrior, 'getScores'> | null | undefined,
  candidateIds: string[],
): ScoreRecord | null => {
  if (!historyPrior || !candidateIds.length) return null;
  return normalizeScores(candidateIds, historyPrior.getScores(candidateIds).scores);
};

const mergeHybridScores = (
  candidateIds: string[],
  mouseScores: ScoreRecord,
  historyScores: ScoreRecord,
  options?: HybridStrategyOptions,
) => {
  const mouseWeight = options?.mouseWeight ?? DEFAULT_MOUSE_WEIGHT;
  const historyWeight = options?.historyWeight ?? DEFAULT_HISTORY_WEIGHT;
  const scores: ScoreRecord = {};

  candidateIds.forEach((id) => {
    scores[id] =
      sanitizeScore(mouseScores[id] ?? 0) * mouseWeight +
      sanitizeScore(historyScores[id] ?? 0) * historyWeight;
  });

  return normalizeScores(candidateIds, scores);
};

export const resolvePredictorSnapshot = (params: {
  strategy?: PredictorStrategy;
  featurePack?: FeaturePack | null;
  fallbackCandidateIds?: string[];
  historyPrior?: HistoryPrior | null;
  hybrid?: HybridStrategyOptions;
}): PredictionSnapshot => {
  const strategy = params.strategy ?? 'hybrid';
  const candidateTargetIds =
    params.featurePack?.candidateTargetIds.length
      ? params.featurePack.candidateTargetIds
      : params.fallbackCandidateIds?.length
        ? params.fallbackCandidateIds
        : [];

  if (!candidateTargetIds.length) {
    return createEmptyPredictionSnapshot(strategy);
  }

  const mouseScores = scoreMousePrediction(params.featurePack);
  const historyScores = scoreHistoryPrediction(params.historyPrior, candidateTargetIds);

  let finalScores: ScoreRecord | null = null;
  let source: PredictionSnapshot['source'] = 'none';

  if (strategy === 'mouse') {
    finalScores = mouseScores;
    source = hasPositiveScores(candidateTargetIds, mouseScores) ? 'mouse' : 'none';
  } else if (strategy === 'history') {
    finalScores = historyScores;
    source = hasPositiveScores(candidateTargetIds, historyScores) ? 'history' : 'none';
  } else if (
    hasPositiveScores(candidateTargetIds, mouseScores) &&
    hasPositiveScores(candidateTargetIds, historyScores)
  ) {
    finalScores = mergeHybridScores(
      candidateTargetIds,
      mouseScores as ScoreRecord,
      historyScores as ScoreRecord,
      params.hybrid,
    );
    source = 'hybrid';
  } else if (hasPositiveScores(candidateTargetIds, mouseScores)) {
    finalScores = mouseScores;
    source = 'mouse';
  } else if (hasPositiveScores(candidateTargetIds, historyScores)) {
    finalScores = historyScores;
    source = 'history';
  }

  const mouse = toTopPrediction(candidateTargetIds, mouseScores);
  const history = toTopPrediction(candidateTargetIds, historyScores);

  if (!hasPositiveScores(candidateTargetIds, finalScores)) {
    return {
      ...createEmptyPredictionSnapshot(strategy),
      candidateTargetIds: [...candidateTargetIds],
      source,
      mouse,
      history,
    };
  }

  const rankedCandidates = rankCandidates(
    candidateTargetIds,
    finalScores as ScoreRecord,
    mouseScores,
    historyScores,
  );
  const top = rankedCandidates[0];

  return {
    strategy,
    source,
    predictedTargetId: top?.id ?? null,
    confidence: top?.score ?? null,
    candidateTargetIds: [...candidateTargetIds],
    rankedCandidates,
    mouse,
    history,
  };
};

export class MouseHeuristicModel {
  state: PredictionModelState = { status: 'not-trained' };

  private featureSize?: number;
  private outputSize?: number;
  private readonly storage?: KeyValueStorage;
  private readonly metaKey: string;

  constructor(options?: PredictionModelOptions) {
    this.storage = options?.storage;
    const storageKey = options?.storageKey ?? 'decision-game-model';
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
    if (options?.onTrainEnd) options.onTrainEnd(logs);
    return logs;
  }

  predict(features: number[]): number[] | null {
    if (this.state.status !== 'ready') return null;
    if (this.featureSize !== undefined && features.length !== this.featureSize) return null;

    const candidateCount = this.outputSize ?? Math.max(0, features.length - FEATURE_BASE_SIZE);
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

      if (typeof parsed.featureSize === 'number') this.featureSize = parsed.featureSize;
      if (typeof parsed.outputSize === 'number') this.outputSize = parsed.outputSize;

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

export class PredictionModel extends MouseHeuristicModel {}
