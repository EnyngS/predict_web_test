import type { HistoryPrior } from './history';
import {
  hasPositiveScores,
  normalizeScores,
  rankCandidates,
  sanitizeScore,
  toTopPrediction,
  type ScoreRecord,
} from './_shared/scoring';
import {
  MouseHeuristicModel,
  scoreMouseHeuristicPrediction,
  type PredictionModelState,
} from './heuristic';
import { scoreHistoryPrediction } from './history';
import type {
  FeaturePack,
  HybridStrategyOptions,
  PredictionSnapshot,
  PredictorStrategy,
} from './types';

const DEFAULT_MOUSE_WEIGHT = 0.7;
const DEFAULT_HISTORY_WEIGHT = 0.3;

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

  const mouseScores = scoreMouseHeuristicPrediction(params.featurePack);
  const historyScores = scoreHistoryPrediction(
    params.historyPrior,
    candidateTargetIds,
  );

  let finalScores: ScoreRecord | null = null;
  let source: PredictionSnapshot['source'] = 'none';

  if (strategy === 'mouse') {
    finalScores = mouseScores;
    source = hasPositiveScores(candidateTargetIds, mouseScores) ? 'mouse' : 'none';
  } else if (strategy === 'history') {
    finalScores = historyScores;
    source = hasPositiveScores(candidateTargetIds, historyScores)
      ? 'history'
      : 'none';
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

export type { PredictionModelState };
export class PredictionModel extends MouseHeuristicModel {}
