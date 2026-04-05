import type { HistoryPrior, HistoryScoreResult } from './history';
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
  HistoryPrediction,
  HybridStrategyOptions,
  PredictionSnapshot,
  PredictorStrategy,
  RankedCandidateScore,
} from './types';

const DEFAULT_MOUSE_WEIGHT = 0.7;
const DEFAULT_HISTORY_WEIGHT = 0.3;

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));

const createEmptyHistoryPrediction = (): HistoryPrediction => ({
  predictedTargetId: null,
  confidence: null,
  support: 0,
  depthUsed: 0,
  effectiveDepth: 0,
  observationCount: 0,
  warmupWeight: 0,
  context: [],
  nodeCount: 0,
  topCandidates: [],
});

const computeRankingConfidence = (rankedCandidates: RankedCandidateScore[]) => {
  const top1 = rankedCandidates[0]?.score ?? 0;
  const top2 = rankedCandidates[1]?.score ?? 0;
  if (top1 <= 0) return null;

  const margin = clamp(top1 - top2);
  return clamp(0.6 * top1 + 0.4 * margin);
};

const buildHistoryPrediction = (
  result: HistoryScoreResult | null,
): HistoryPrediction => {
  if (!result) {
    return createEmptyHistoryPrediction();
  }

  return {
    predictedTargetId: result.predictedTargetId,
    confidence: result.confidence,
    support: result.support,
    depthUsed: result.depthUsed,
    effectiveDepth: result.effectiveDepth,
    observationCount: result.observationCount,
    warmupWeight: result.warmupWeight,
    context: [...result.debug.recentContext],
    nodeCount: result.debug.nodeCount,
    topCandidates: result.debug.top.map((item) => ({
      id: item.id,
      score: item.s,
    })),
  };
};

const mergeHybridScores = (params: {
  candidateIds: string[];
  mouseScores: ScoreRecord;
  historyScores: ScoreRecord;
  historyResult: HistoryScoreResult | null;
  options?: HybridStrategyOptions;
}) => {
  const desiredMouseWeight = sanitizeScore(
    params.options?.mouseWeight ?? DEFAULT_MOUSE_WEIGHT,
  );
  const desiredHistoryWeight = sanitizeScore(
    params.options?.historyWeight ?? DEFAULT_HISTORY_WEIGHT,
  );
  const warmedHistoryWeight = Math.min(
    desiredHistoryWeight,
    params.historyResult?.warmupWeight ?? 0,
  );

  if (warmedHistoryWeight <= 0) {
    return {
      scores: params.mouseScores,
      blend: {
        mouseWeight: 1,
        historyWeight: 0,
      },
      source: 'mouse' as const,
    };
  }

  const totalWeight = desiredMouseWeight + warmedHistoryWeight;
  const mouseWeight = totalWeight > 0 ? desiredMouseWeight / totalWeight : 1;
  const historyWeight = totalWeight > 0 ? warmedHistoryWeight / totalWeight : 0;
  const scores: ScoreRecord = {};

  params.candidateIds.forEach((id) => {
    scores[id] =
      sanitizeScore(params.mouseScores[id] ?? 0) * mouseWeight +
      sanitizeScore(params.historyScores[id] ?? 0) * historyWeight;
  });

  return {
    scores: normalizeScores(params.candidateIds, scores),
    blend: {
      mouseWeight,
      historyWeight,
    },
    source: 'hybrid' as const,
  };
};

const computeHybridConfidence = (params: {
  rankedCandidates: RankedCandidateScore[];
  mouseConfidence: number | null;
  historyConfidence: number | null;
  historyWeight: number;
}) => {
  const rankingConfidence = computeRankingConfidence(params.rankedCandidates) ?? 0;
  const componentConfidence =
    (params.mouseConfidence ?? 0) * (1 - params.historyWeight) +
    (params.historyConfidence ?? 0) * params.historyWeight;

  return clamp(0.55 * rankingConfidence + 0.45 * componentConfidence);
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
  history: createEmptyHistoryPrediction(),
  blend: {
    mouseWeight: strategy === 'history' ? 0 : 1,
    historyWeight: strategy === 'mouse' ? 0 : strategy === 'history' ? 1 : 0,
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
  const historyResult = scoreHistoryPrediction(params.historyPrior, candidateTargetIds);
  const historyScores = historyResult?.scores ?? null;
  const mouse = toTopPrediction(candidateTargetIds, mouseScores);
  const history = buildHistoryPrediction(historyResult);

  let finalScores: ScoreRecord | null = null;
  let source: PredictionSnapshot['source'] = 'none';
  let blend = {
    mouseWeight: strategy === 'history' ? 0 : 1,
    historyWeight: strategy === 'mouse' ? 0 : strategy === 'history' ? 1 : 0,
  };

  if (strategy === 'mouse') {
    finalScores = mouseScores;
    source = hasPositiveScores(candidateTargetIds, mouseScores) ? 'mouse' : 'none';
    blend = { mouseWeight: 1, historyWeight: 0 };
  } else if (strategy === 'history') {
    finalScores = historyScores;
    source = hasPositiveScores(candidateTargetIds, historyScores) ? 'history' : 'none';
    blend = { mouseWeight: 0, historyWeight: 1 };
  } else if (
    hasPositiveScores(candidateTargetIds, mouseScores) &&
    hasPositiveScores(candidateTargetIds, historyScores)
  ) {
    const merged = mergeHybridScores({
      candidateIds: candidateTargetIds,
      mouseScores: mouseScores as ScoreRecord,
      historyScores: historyScores as ScoreRecord,
      historyResult,
      options: params.hybrid,
    });
    finalScores = merged.scores;
    source = merged.source;
    blend = merged.blend;
  } else if (hasPositiveScores(candidateTargetIds, mouseScores)) {
    finalScores = mouseScores;
    source = 'mouse';
    blend = { mouseWeight: 1, historyWeight: 0 };
  } else if (hasPositiveScores(candidateTargetIds, historyScores)) {
    finalScores = historyScores;
    source = 'history';
    blend = { mouseWeight: 0, historyWeight: 1 };
  }

  if (!hasPositiveScores(candidateTargetIds, finalScores)) {
    return {
      ...createEmptyPredictionSnapshot(strategy),
      candidateTargetIds: [...candidateTargetIds],
      source,
      mouse,
      history,
      blend,
    };
  }

  const rankedCandidates = rankCandidates(
    candidateTargetIds,
    finalScores as ScoreRecord,
    mouseScores,
    historyScores,
  );
  const top = rankedCandidates[0];

  const confidence =
    source === 'mouse'
      ? mouse.confidence
      : source === 'history'
        ? history.confidence
        : computeHybridConfidence({
            rankedCandidates,
            mouseConfidence: mouse.confidence,
            historyConfidence: history.confidence,
            historyWeight: blend.historyWeight,
          });

  return {
    strategy,
    source,
    predictedTargetId: top?.id ?? null,
    confidence,
    candidateTargetIds: [...candidateTargetIds],
    rankedCandidates,
    mouse,
    history,
    blend,
  };
};

export type { PredictionModelState };
export class PredictionModel extends MouseHeuristicModel {}
