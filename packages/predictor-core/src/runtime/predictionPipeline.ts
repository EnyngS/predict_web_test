import type {
  NeuralHistoryScoreResult,
  NeuralHistoryModel,
} from '../strategies/historyNeural';
import { scoreHistoryNeuralCandidates } from '../strategies/historyNeural';
import {
  scoreHeuristicCandidateDetails,
  type HeuristicScoreResult,
} from '../strategies/heuristic';
import {
  combineHybridScores,
  computeHybridConfidence,
} from '../strategies/hybrid/combineHybridScores';
import {
  hasPositiveScores,
  rankCandidates,
  type ScoreRecord,
} from '../shared/scoring';
import type {
  FeaturePack,
  HeuristicPrediction,
  HeuristicStrategyOptions,
  HistoryModelKind,
  HistoryPrediction,
  HybridStrategyOptions,
  PredictionSnapshot,
  PredictorSource,
  PredictorStrategy,
} from '../types';

type ResolvedStrategy = {
  family: 'mouse' | 'history' | 'hybrid';
  historyModel: HistoryModelKind | null;
  source: PredictorSource;
};

const createBlend = ({
  family,
  historyModel,
}: ResolvedStrategy): PredictionSnapshot['blend'] => ({
  mouseWeight: family === 'history' ? 0 : 1,
  historyWeight: family === 'history' ? 1 : 0,
  historyModel,
  diagnosticTargetId: null,
  mousePart: null,
  historyPart: null,
  finalScore: null,
  historyContributionPercent: null,
});

const createNeuralBlend = (
  source: Extract<PredictorSource, 'mouse' | 'history-neural'>,
): PredictionSnapshot['blend'] => ({
  mouseWeight: source === 'mouse' ? 1 : 0,
  historyWeight: source === 'history-neural' ? 1 : 0,
  historyModel: 'neural',
  diagnosticTargetId: null,
  mousePart: null,
  historyPart: null,
  finalScore: null,
  historyContributionPercent: null,
});

const attachHybridContributionDiagnostics = (
  blend: PredictionSnapshot['blend'],
  topCandidate: { id: string; mouseScore: number | null; historyScore: number | null } | undefined,
) => {
  if (!topCandidate || blend.historyModel !== 'neural') {
    return blend;
  }

  const mousePart = (topCandidate.mouseScore ?? 0) * blend.mouseWeight;
  const historyPart = (topCandidate.historyScore ?? 0) * blend.historyWeight;
  const finalScore = mousePart + historyPart;

  return {
    ...blend,
    diagnosticTargetId: topCandidate.id,
    mousePart,
    historyPart,
    finalScore,
    historyContributionPercent:
      finalScore > 0 ? (historyPart / finalScore) * 100 : 0,
  };
};

const createEmptyHeuristicPrediction = (): HeuristicPrediction => ({
  predictedTargetId: null,
  confidence: null,
  candidates: [],
  hasReliableMotion: false,
  isMoving: false,
  margin: 0,
  hasClearWinner: false,
});

const buildHeuristicPrediction = (
  result: HeuristicScoreResult | null,
): HeuristicPrediction => {
  if (!result) {
    return createEmptyHeuristicPrediction();
  }

  return {
    predictedTargetId: result.predictedTargetId,
    confidence: result.confidence,
    candidates: result.candidates,
    hasReliableMotion: result.hasReliableMotion,
    isMoving: result.isMoving,
    margin: result.margin,
    hasClearWinner: result.hasClearWinner,
  };
};

const resolveStrategy = (strategy: PredictorStrategy): ResolvedStrategy => {
  switch (strategy) {
    case 'history-neural':
      return {
        family: 'history',
        historyModel: 'neural',
        source: 'history-neural',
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

const buildHistoryPrediction = (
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

export const buildEmptyPredictionSnapshot = (
  strategy: PredictorStrategy = 'hybrid-neural',
): PredictionSnapshot => {
  const resolved = resolveStrategy(strategy);

  return {
    strategy,
    source: 'none',
    predictedTargetId: null,
    confidence: null,
    candidateTargetIds: [],
    rankedCandidates: [],
    mouse: createEmptyHeuristicPrediction(),
    history: createEmptyHistoryPrediction(resolved.historyModel),
    blend: createBlend(resolved),
  };
};

export const runPredictionPipeline = (params: {
  strategy?: PredictorStrategy;
  featurePack?: FeaturePack | null;
  fallbackCandidateIds?: string[];
  historyNeural?: NeuralHistoryModel | null;
  hybrid?: HybridStrategyOptions;
  heuristic?: HeuristicStrategyOptions;
}): PredictionSnapshot => {
  const strategy = params.strategy ?? 'hybrid-neural';
  const resolved = resolveStrategy(strategy);
  const candidateTargetIds =
    params.featurePack?.candidateTargetIds.length
      ? params.featurePack.candidateTargetIds
      : params.fallbackCandidateIds?.length
        ? params.fallbackCandidateIds
        : [];

  if (!candidateTargetIds.length) {
    return buildEmptyPredictionSnapshot(strategy);
  }

  const heuristicResult = scoreHeuristicCandidateDetails(
    params.featurePack,
    params.heuristic,
  );
  const heuristicScores = heuristicResult?.scores ?? null;
  const historyResult = scoreHistoryNeuralCandidates(
    params.historyNeural,
    candidateTargetIds,
  );
  const historyScores = historyResult?.scores ?? null;
  const mouse = buildHeuristicPrediction(heuristicResult);
  const history = params.historyNeural
    ? buildHistoryPrediction(historyResult)
    : createEmptyHistoryPrediction(resolved.historyModel);
  const hasHeuristic = hasPositiveScores(candidateTargetIds, heuristicScores);
  const hasHistory = hasPositiveScores(candidateTargetIds, historyScores);

  let finalScores: ScoreRecord | null = null;
  let source: PredictionSnapshot['source'] = 'none';
  let blend = createBlend(resolved);

  if (resolved.family === 'mouse') {
    finalScores = heuristicScores;
    source = hasHeuristic ? 'mouse' : 'none';
  } else if (resolved.family === 'history') {
    finalScores = historyScores;
    source = hasHistory ? 'history-neural' : 'none';
  } else if (hasHeuristic && hasHistory) {
    const combined = combineHybridScores({
      candidateIds: candidateTargetIds,
      heuristicScores: heuristicScores as ScoreRecord,
      historyScores: historyScores as ScoreRecord,
      historyWarmupWeight: history.warmupWeight,
      options: params.hybrid,
    });
    finalScores = combined.scores;
    source = combined.source;
    blend = combined.blend;
  } else if (hasHeuristic) {
    finalScores = heuristicScores;
    source = 'mouse';
    blend = createNeuralBlend(source);
  } else if (hasHistory) {
    finalScores = historyScores;
    source = 'history-neural';
    blend = createNeuralBlend(source);
  }

  if (!hasPositiveScores(candidateTargetIds, finalScores)) {
    return {
      ...buildEmptyPredictionSnapshot(strategy),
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
    heuristicScores,
    historyScores,
  );
  const top = rankedCandidates[0];
  let confidence = mouse.confidence;

  if (source === 'history-neural') {
    confidence = history.confidence;
  } else if (source === 'hybrid-neural') {
    blend = attachHybridContributionDiagnostics(blend, top);
    confidence = computeHybridConfidence({
      rankedCandidates,
      heuristicConfidence: mouse.confidence,
      historyConfidence: history.confidence,
      historyWeight: blend.historyWeight,
    });
  }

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

export const createEmptyPredictionSnapshot = buildEmptyPredictionSnapshot;
export const resolvePredictorSnapshot = runPredictionPipeline;
