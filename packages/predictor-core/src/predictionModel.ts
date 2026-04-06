import type { HistoryPrior, HistoryScoreResult } from './history';
import type {
  NeuralHistoryScoreResult,
  TinySasRecHistoryModel,
} from './history-neural';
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
  HistoryModelKind,
  HistoryPrediction,
  HybridStrategyOptions,
  PredictionSnapshot,
  PredictorSource,
  PredictorStrategy,
  RankedCandidateScore,
} from './types';

const DEFAULT_MOUSE_WEIGHT = 0.7;
const DEFAULT_HISTORY_WEIGHT = 0.3;

type ResolvedStrategy = {
  family: 'mouse' | 'history' | 'hybrid';
  historyModel: HistoryModelKind | null;
  source: PredictorSource;
};

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));

const resolveStrategy = (strategy: PredictorStrategy): ResolvedStrategy => {
  switch (strategy) {
    case 'history':
    case 'history-prior':
      return {
        family: 'history',
        historyModel: 'prior',
        source: 'history-prior',
      };
    case 'history-neural':
      return {
        family: 'history',
        historyModel: 'neural',
        source: 'history-neural',
      };
    case 'hybrid':
    case 'hybrid-prior':
      return {
        family: 'hybrid',
        historyModel: 'prior',
        source: 'hybrid-prior',
      };
    case 'hybrid-neural':
      return {
        family: 'hybrid',
        historyModel: 'neural',
        source: 'hybrid-neural',
      };
    default:
      return {
        family: 'mouse',
        historyModel: null,
        source: 'mouse',
      };
  }
};

const createEmptyHistoryPrediction = (
  model: HistoryModelKind | null = null,
): HistoryPrediction => ({
  model,
  predictedTargetId: null,
  confidence: null,
  support: 0,
  depthUsed: 0,
  effectiveDepth: 0,
  observationCount: 0,
  warmupWeight: 0,
  context: [],
  nodeCount: 0,
  sequenceLength: 0,
  vocabSize: 0,
  trainedSteps: 0,
  averageLoss: null,
  topCandidates: [],
});

const computeRankingConfidence = (rankedCandidates: RankedCandidateScore[]) => {
  const top1 = rankedCandidates[0]?.score ?? 0;
  const top2 = rankedCandidates[1]?.score ?? 0;
  if (top1 <= 0) return null;

  const margin = clamp(top1 - top2);
  return clamp(0.6 * top1 + 0.4 * margin);
};

const buildPriorHistoryPrediction = (
  result: HistoryScoreResult | null,
): HistoryPrediction => {
  if (!result) {
    return createEmptyHistoryPrediction('prior');
  }

  return {
    model: 'prior',
    predictedTargetId: result.predictedTargetId,
    confidence: result.confidence,
    support: result.support,
    depthUsed: result.depthUsed,
    effectiveDepth: result.effectiveDepth,
    observationCount: result.observationCount,
    warmupWeight: result.warmupWeight,
    context: [...result.debug.recentContext],
    nodeCount: result.debug.nodeCount,
    sequenceLength: result.debug.recentContext.length,
    vocabSize: result.debug.vocabSize,
    trainedSteps: result.observationCount,
    averageLoss: null,
    topCandidates: result.debug.top.map((item) => ({
      id: item.id,
      score: item.s,
    })),
  };
};

const buildNeuralHistoryPrediction = (
  result: NeuralHistoryScoreResult | null,
): HistoryPrediction => {
  if (!result) {
    return createEmptyHistoryPrediction('neural');
  }

  return {
    model: 'neural',
    predictedTargetId: result.predictedTargetId,
    confidence: result.confidence,
    support: result.support,
    depthUsed: result.debug.sequenceLengthUsed,
    effectiveDepth: result.debug.sequenceLengthUsed,
    observationCount: result.observationCount,
    warmupWeight: result.warmupWeight,
    context: [...result.debug.recentContext],
    nodeCount: 0,
    sequenceLength: result.debug.sequenceLengthUsed,
    vocabSize: result.debug.vocabSize,
    trainedSteps: result.debug.trainedSteps,
    averageLoss: result.debug.averageLoss,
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
  historyWarmupWeight: number;
  historyModel: HistoryModelKind;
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
    params.historyWarmupWeight,
  );

  if (warmedHistoryWeight <= 0) {
    return {
      scores: params.mouseScores,
      blend: {
        mouseWeight: 1,
        historyWeight: 0,
        historyModel: params.historyModel,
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
      historyModel: params.historyModel,
    },
    source:
      params.historyModel === 'prior'
        ? ('hybrid-prior' as const)
        : ('hybrid-neural' as const),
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
): PredictionSnapshot => {
  const resolved = resolveStrategy(strategy);
  return {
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
    history: createEmptyHistoryPrediction(resolved.historyModel),
    blend: {
      mouseWeight: resolved.family === 'history' ? 0 : 1,
      historyWeight: resolved.family === 'mouse' ? 0 : resolved.family === 'history' ? 1 : 0,
      historyModel: resolved.historyModel,
    },
  };
};

export const resolvePredictorSnapshot = (params: {
  strategy?: PredictorStrategy;
  featurePack?: FeaturePack | null;
  fallbackCandidateIds?: string[];
  historyPrior?: HistoryPrior | null;
  historyNeural?: TinySasRecHistoryModel | null;
  hybrid?: HybridStrategyOptions;
}): PredictionSnapshot => {
  const strategy = params.strategy ?? 'hybrid';
  const resolved = resolveStrategy(strategy);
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
  const priorHistoryResult = scoreHistoryPrediction(
    params.historyPrior,
    candidateTargetIds,
  );
  const neuralHistoryResult = params.historyNeural?.scoreCandidates(candidateTargetIds) ?? null;
  const activeHistoryResult =
    resolved.historyModel === 'neural' ? neuralHistoryResult : priorHistoryResult;
  const historyScores = activeHistoryResult?.scores ?? null;
  const mouse = toTopPrediction(candidateTargetIds, mouseScores);
  const history =
    resolved.historyModel === 'neural'
      ? buildNeuralHistoryPrediction(neuralHistoryResult)
      : buildPriorHistoryPrediction(priorHistoryResult);

  let finalScores: ScoreRecord | null = null;
  let source: PredictionSnapshot['source'] = 'none';
  let blend = {
    mouseWeight: resolved.family === 'history' ? 0 : 1,
    historyWeight: resolved.family === 'mouse' ? 0 : resolved.family === 'history' ? 1 : 0,
    historyModel: resolved.historyModel,
  };

  if (resolved.family === 'mouse') {
    finalScores = mouseScores;
    source = hasPositiveScores(candidateTargetIds, mouseScores) ? 'mouse' : 'none';
    blend = { mouseWeight: 1, historyWeight: 0, historyModel: null };
  } else if (resolved.family === 'history') {
    finalScores = historyScores;
    source = hasPositiveScores(candidateTargetIds, historyScores) ? resolved.source : 'none';
    blend = {
      mouseWeight: 0,
      historyWeight: 1,
      historyModel: resolved.historyModel,
    };
  } else if (
    hasPositiveScores(candidateTargetIds, mouseScores) &&
    hasPositiveScores(candidateTargetIds, historyScores)
  ) {
    const merged = mergeHybridScores({
      candidateIds: candidateTargetIds,
      mouseScores: mouseScores as ScoreRecord,
      historyScores: historyScores as ScoreRecord,
      historyWarmupWeight: history.warmupWeight,
      historyModel: resolved.historyModel ?? 'prior',
      options: params.hybrid,
    });
    finalScores = merged.scores;
    source = merged.source;
    blend = merged.blend;
  } else if (hasPositiveScores(candidateTargetIds, mouseScores)) {
    finalScores = mouseScores;
    source = 'mouse';
    blend = { mouseWeight: 1, historyWeight: 0, historyModel: resolved.historyModel };
  } else if (hasPositiveScores(candidateTargetIds, historyScores)) {
    finalScores = historyScores;
    source = resolved.historyModel === 'neural' ? 'history-neural' : 'history-prior';
    blend = { mouseWeight: 0, historyWeight: 1, historyModel: resolved.historyModel };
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
      : source === 'history-prior' || source === 'history-neural'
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
