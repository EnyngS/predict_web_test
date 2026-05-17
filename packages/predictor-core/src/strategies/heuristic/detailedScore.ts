import type { FeaturePack, HeuristicCandidateDebug } from '../../types';
import type { ScoreRecord } from '../../shared/scoring';
import { scoreCandidate } from './candidateScore';
import { buildMouseMotion } from './motion';
import {
  buildEmptyHeuristicResult,
  finalizeHeuristicResult,
} from './heuristicResult';
import { scoreLegacyHeuristicResult } from './legacyScore';
import { resolveHeuristicWeights } from './weights';
import type {
  HeuristicScoreResult,
  HeuristicScoringOptions,
} from './heuristicScoringTypes';

const hasPositiveScore = (scores: ScoreRecord) =>
  Object.values(scores).some((score) => Number.isFinite(score) && score > 0);

export const scoreDetailedHeuristicResult = (
  featurePack: FeaturePack,
  options?: HeuristicScoringOptions,
): HeuristicScoreResult | null => {
  const context = featurePack.heuristicContext;
  if (!context) {
    return scoreLegacyHeuristicResult(featurePack);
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

  if (!candidates.length || !hasPositiveScore(scores)) {
    return buildEmptyHeuristicResult();
  }

  return finalizeHeuristicResult({
    candidates,
    scores,
    hasReliableMotion: motion.hasReliableMotion,
    isMoving: motion.isMoving,
  });
};
