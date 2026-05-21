import type { HeuristicScoringWeights } from '../../types';

export type ResolvedHeuristicScoringWeights =
  Required<HeuristicScoringWeights>;

const WEIGHT_KEYS = [
  'proximity',
  'direction',
  'approach',
  'lookahead',
  'hover',
] as const;

export const DEFAULT_HEURISTIC_SCORING_WEIGHTS: ResolvedHeuristicScoringWeights = {
  proximity: 0.22,
  direction: 0.3,
  approach: 0.18,
  lookahead: 0.25,
  hover: 0.05,
};

const readWeight = (
  weights: HeuristicScoringWeights | undefined,
  key: keyof ResolvedHeuristicScoringWeights,
) => {
  const value = weights?.[key];
  return Number.isFinite(value) && Number(value) >= 0
    ? Number(value)
    : DEFAULT_HEURISTIC_SCORING_WEIGHTS[key];
};

const scaleWeights = (
  weights: ResolvedHeuristicScoringWeights,
  total: number,
): ResolvedHeuristicScoringWeights => ({
  proximity: weights.proximity / total,
  direction: weights.direction / total,
  approach: weights.approach / total,
  lookahead: weights.lookahead / total,
  hover: weights.hover / total,
});

export const resolveHeuristicWeights = (
  weights?: HeuristicScoringWeights,
): ResolvedHeuristicScoringWeights => {
  const resolved = WEIGHT_KEYS.reduce(
    (next, key) => ({
      ...next,
      [key]: readWeight(weights, key),
    }),
    {} as ResolvedHeuristicScoringWeights,
  );
  const total = WEIGHT_KEYS.reduce((sum, key) => sum + resolved[key], 0);

  return total > 0
    ? scaleWeights(resolved, total)
    : DEFAULT_HEURISTIC_SCORING_WEIGHTS;
};
