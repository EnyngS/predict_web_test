import type { HeuristicScoringWeights } from '../../types';

export type ResolvedHeuristicScoringWeights = Required<HeuristicScoringWeights>;

const WEIGHT_KEYS = [
  'proximity',
  'direction',
  'approach',
  'lookahead',
  'hover',
] as const;

export const DEFAULT_HEURISTIC_SCORING_WEIGHTS: ResolvedHeuristicScoringWeights = {
  proximity: 0.24,
  direction: 0.24,
  approach: 0.18,
  lookahead: 0.18,
  hover: 0.16,
};

type WeightKey = keyof ResolvedHeuristicScoringWeights;

const mapWeights = (
  getValue: (key: WeightKey) => number,
): ResolvedHeuristicScoringWeights =>
  Object.fromEntries(WEIGHT_KEYS.map((key) => [key, getValue(key)])) as ResolvedHeuristicScoringWeights;

const readWeight = (
  weights: HeuristicScoringWeights | undefined,
  key: WeightKey,
) => {
  const value = weights?.[key];
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : DEFAULT_HEURISTIC_SCORING_WEIGHTS[key];
};

export const resolveHeuristicWeights = (
  weights?: HeuristicScoringWeights,
): ResolvedHeuristicScoringWeights => {
  const resolved = mapWeights((key) => readWeight(weights, key));
  const total = WEIGHT_KEYS.reduce((sum, key) => sum + resolved[key], 0);

  return total > 0
    ? mapWeights((key) => resolved[key] / total)
    : DEFAULT_HEURISTIC_SCORING_WEIGHTS;
};
