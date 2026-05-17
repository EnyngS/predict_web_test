import type { FeaturePack, HeuristicCandidateDebug } from '../../types';
import { FEATURE_BASE_SIZE } from '../../features/buildFeaturePack';
import {
  normalizeScores,
  rankCandidates,
  type ScoreRecord,
} from '../../shared/scoring';
import { CLEAR_WINNER_MARGIN, EPSILON } from './heuristicConstants';
import type { HeuristicScoreResult } from './heuristicScoringTypes';

export const getHeuristicCandidateDistances = (
  features: number[],
  candidateCount: number,
): number[] | null => {
  if (!candidateCount) {
    return null;
  }

  const startIndex = features.length - candidateCount;
  if (startIndex < FEATURE_BASE_SIZE || startIndex < 0) {
    return null;
  }

  const distances = features.slice(startIndex);
  return distances.length === candidateCount ? distances : null;
};

export const predictHeuristicProbabilities = (
  features: number[],
  candidateCount: number,
): number[] | null => {
  const distances = getHeuristicCandidateDistances(features, candidateCount);
  if (!distances) {
    return null;
  }

  const rawScores = distances.map(
    (distance) => 1 / Math.max(distance + EPSILON, EPSILON),
  );
  const total = rawScores.reduce((sum, value) => sum + value, 0);

  return total
    ? rawScores.map((value) => value / total)
    : Array(candidateCount).fill(1 / candidateCount);
};

const buildLegacyScores = (featurePack: FeaturePack): ScoreRecord | null => {
  const probabilities = predictHeuristicProbabilities(
    featurePack.features,
    featurePack.candidateTargetIds.length,
  );
  if (!probabilities) {
    return null;
  }

  const scores = Object.fromEntries(
    featurePack.candidateTargetIds.map((targetId, index) => [
      targetId,
      probabilities[index] ?? 0,
    ]),
  );

  return normalizeScores(featurePack.candidateTargetIds, scores);
};

export const scoreLegacyHeuristicResult = (
  featurePack: FeaturePack,
): HeuristicScoreResult | null => {
  const scores = buildLegacyScores(featurePack);
  if (!scores) {
    return null;
  }

  const ranked = rankCandidates(featurePack.candidateTargetIds, scores);
  const candidates: HeuristicCandidateDebug[] = ranked.map((candidate) => ({
    targetId: candidate.id,
    score: candidate.score,
    confidence: candidate.score,
    breakdown: {
      proximityScore: candidate.score,
      directionScore: 0,
      approachScore: 0,
      lookaheadScore: 0,
      hoverScore: 0,
    },
  }));
  const best = ranked[0];
  const second = ranked[1];
  const margin = best ? best.score - (second?.score ?? 0) : 0;

  return {
    predictedTargetId: best?.id ?? null,
    confidence: best?.score ?? null,
    scores,
    candidates,
    hasReliableMotion: false,
    isMoving: false,
    margin,
    hasClearWinner: margin >= CLEAR_WINNER_MARGIN,
  };
};
