import type { HeuristicCandidateDebug, TargetLayout } from '../../types';
import { EPSILON } from './heuristicConstants';
import {
  clamp,
  dot,
  getClosestPointToRect,
  getDistanceScore,
  getDistanceToRect,
  getVectorLength,
  isPointInsideRect,
  normalizeVector,
  toClientPoint,
} from './geometry';
import type { MouseMotion } from './motion';
import type { ResolvedHeuristicScoringWeights } from './weights';

export const scoreCandidate = (
  layout: TargetLayout,
  motion: MouseMotion,
  weights: ResolvedHeuristicScoringWeights,
): HeuristicCandidateDebug => {
  const currentDistance = getDistanceToRect(motion.currentPoint, layout.rect);
  const closestPoint = getClosestPointToRect(motion.currentPoint, layout.rect);
  const targetVector = {
    x: closestPoint.x - motion.currentPoint.x,
    y: closestPoint.y - motion.currentPoint.y,
  };
  const targetDistance = getVectorLength(targetVector);
  const targetDirection = normalizeVector(targetVector);
  const startDistance = getDistanceToRect(motion.startPoint, layout.rect);
  const futureDistance = motion.futurePoint
    ? getDistanceToRect(motion.futurePoint, layout.rect)
    : null;
  const wasRecentlyHovered = motion.moveEvents.some((event) =>
    isPointInsideRect(toClientPoint(event), layout.rect),
  );
  const isCurrentlyHovered = isPointInsideRect(motion.currentPoint, layout.rect);

  const proximityScore = getDistanceScore(currentDistance, layout.rect);
  const directionScore =
    motion.currentDirection && targetDirection && targetDistance > EPSILON
      ? clamp(Math.max(0, dot(motion.currentDirection, targetDirection)))
      : 0;
  const approachScore =
    startDistance > EPSILON
      ? clamp((startDistance - currentDistance) / Math.max(startDistance, 1))
      : 0;
  const lookaheadScore =
    futureDistance === null ? 0 : getDistanceScore(futureDistance, layout.rect);
  const hoverScore = isCurrentlyHovered ? 1 : wasRecentlyHovered ? 0.5 : 0;
  const score = clamp(
    proximityScore * weights.proximity +
      directionScore * weights.direction +
      approachScore * weights.approach +
      lookaheadScore * weights.lookahead +
      hoverScore * weights.hover,
  );

  return {
    targetId: layout.id,
    score,
    confidence: 0,
    breakdown: {
      proximityScore,
      directionScore,
      approachScore,
      lookaheadScore,
      hoverScore,
    },
  };
};
