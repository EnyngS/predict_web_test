import type { HybridStrategyOptions, RankedCandidateScore } from '../../types';
import {
  normalizeScores,
  sanitizeScore,
  type ScoreRecord,
} from '../../shared/scoring';

const DEFAULT_HEURISTIC_WEIGHT = 0.7;
const DEFAULT_HISTORY_WEIGHT = 0.3;

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));

const neuralBlend = (mouseWeight: number, historyWeight: number) => ({
  mouseWeight,
  historyWeight,
  historyModel: 'neural' as const,
  diagnosticTargetId: null,
  mousePart: null,
  historyPart: null,
  finalScore: null,
  historyContributionPercent: null,
});

const computeRankingConfidence = (rankedCandidates: RankedCandidateScore[]) => {
  const top1 = rankedCandidates[0]?.score ?? 0;
  const top2 = rankedCandidates[1]?.score ?? 0;
  if (top1 <= 0) {
    return null;
  }

  return clamp(0.6 * top1 + 0.4 * clamp(top1 - top2));
};

export const combineHybridScores = (params: {
  candidateIds: string[];
  heuristicScores: ScoreRecord;
  historyScores: ScoreRecord;
  historyWarmupWeight: number;
  options?: HybridStrategyOptions;
}) => {
  const desiredHeuristicWeight = sanitizeScore(
    params.options?.mouseWeight ?? DEFAULT_HEURISTIC_WEIGHT,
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
      scores: params.heuristicScores,
      blend: neuralBlend(1, 0),
      source: 'mouse' as const,
    };
  }

  const totalWeight = desiredHeuristicWeight + warmedHistoryWeight;
  const mouseWeight = totalWeight > 0 ? desiredHeuristicWeight / totalWeight : 1;
  const historyWeight = totalWeight > 0 ? warmedHistoryWeight / totalWeight : 0;
  const scores: ScoreRecord = {};

  params.candidateIds.forEach((targetId) => {
    scores[targetId] =
      sanitizeScore(params.heuristicScores[targetId] ?? 0) * mouseWeight +
      sanitizeScore(params.historyScores[targetId] ?? 0) * historyWeight;
  });

  return {
    scores: normalizeScores(params.candidateIds, scores),
    blend: neuralBlend(mouseWeight, historyWeight),
    source: 'hybrid-neural' as const,
  };
};

export const computeHybridConfidence = (params: {
  rankedCandidates: RankedCandidateScore[];
  heuristicConfidence: number | null;
  historyConfidence: number | null;
  historyWeight: number;
}) => {
  const rankingConfidence = computeRankingConfidence(params.rankedCandidates) ?? 0;
  const componentConfidence =
    (params.heuristicConfidence ?? 0) * (1 - params.historyWeight) +
    (params.historyConfidence ?? 0) * params.historyWeight;

  return clamp(0.55 * rankingConfidence + 0.45 * componentConfidence);
};
