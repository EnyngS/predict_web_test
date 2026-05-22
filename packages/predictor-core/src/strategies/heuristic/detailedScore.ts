import type { FeaturePack, HeuristicCandidateDebug } from '../../types';
import { FEATURE_BASE_SIZE } from '../../features/buildFeaturePack';
import {
  hasPositiveScores,
  normalizeScores,
  rankCandidates,
  type ScoreRecord,
} from '../../shared/scoring';
import { scoreCandidate } from './candidateScore';
import { buildMouseMotion } from './motion';
import {
  buildEmptyHeuristicResult,
  finalizeHeuristicResult,
} from './heuristicResult';
import { CLEAR_WINNER_MARGIN, EPSILON } from './heuristicConstants';
import { resolveHeuristicWeights } from './weights';
import type {
  HeuristicScoreResult,
  HeuristicScoringOptions,
} from './heuristicScoringTypes';

const getFeatureDistances = (
  features: number[],
  candidateCount: number,
): number[] | null => {
  if (!candidateCount) return null;

  const startIndex = features.length - candidateCount;
  if (startIndex < FEATURE_BASE_SIZE) return null;

  const distances = features.slice(startIndex);
  return distances.length === candidateCount ? distances : null;
};

const scoreFeatureDistances = (
  featurePack: FeaturePack,
): HeuristicScoreResult | null => {
  const distances = getFeatureDistances(
    featurePack.features,
    featurePack.candidateTargetIds.length,
  );
  if (!distances) return null;

  const rawScores = distances.map(
    (distance) => 1 / Math.max(distance + EPSILON, EPSILON),
  );
  const total = rawScores.reduce((sum, value) => sum + value, 0);
  const probabilities = total
    ? rawScores.map((value) => value / total)
    : Array(featurePack.candidateTargetIds.length).fill(
        1 / featurePack.candidateTargetIds.length,
      );
  const scores = normalizeScores(
    featurePack.candidateTargetIds,
    Object.fromEntries(
      featurePack.candidateTargetIds.map((targetId, index) => [
        targetId,
        probabilities[index] ?? 0,
      ]),
    ),
  );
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

export const scoreDetailedHeuristicResult = (
  featurePack: FeaturePack,
  options?: HeuristicScoringOptions,
): HeuristicScoreResult | null => {
  const context = featurePack.heuristicContext;
  if (!context) {
    return scoreFeatureDistances(featurePack);
  }

  const motion = buildMouseMotion(context.events);
  if (!motion) {
    return null;
  }

  const layoutsById = new Map(
    context.layouts.map((layout) => [layout.id, layout] as const),
  );
  const weights = resolveHeuristicWeights(options?.weights);
  const scores: ScoreRecord = {};
  const candidates: HeuristicCandidateDebug[] = [];

  featurePack.candidateTargetIds.forEach((targetId) => {
    const layout = layoutsById.get(targetId);
    if (!layout) {
      scores[targetId] = 0;
      return;
    }

    const candidate = scoreCandidate(layout, motion, weights);
    scores[targetId] = candidate.score;
    candidates.push(candidate);
  });

  if (!candidates.length || !hasPositiveScores(featurePack.candidateTargetIds, scores)) {
    return buildEmptyHeuristicResult();
  }

  return finalizeHeuristicResult({
    candidates,
    scores,
    hasReliableMotion: motion.hasReliableMotion,
    isMoving: motion.isMoving,
  });
};
