import type { FeaturePack } from '../../types';
import type { ScoreRecord } from '../../shared/scoring';
import { scoreDetailedHeuristicResult } from './detailedScore';
import {
  getHeuristicCandidateDistances,
  predictHeuristicProbabilities,
} from './legacyScore';
import type {
  HeuristicScoreResult,
  HeuristicScoringOptions,
} from './heuristicScoringTypes';

export { DEFAULT_HEURISTIC_SCORING_WEIGHTS } from './weights';
export {
  getHeuristicCandidateDistances,
  predictHeuristicProbabilities,
};
export type {
  HeuristicScoreResult,
  HeuristicScoringOptions,
} from './heuristicScoringTypes';

export const scoreHeuristicCandidateDetails = (
  featurePack: FeaturePack | null | undefined,
  options?: HeuristicScoringOptions,
): HeuristicScoreResult | null => {
  if (!featurePack) {
    return null;
  }

  return scoreDetailedHeuristicResult(featurePack, options);
};

export const scoreHeuristicCandidates = (
  featurePack: FeaturePack | null | undefined,
  options?: HeuristicScoringOptions,
): ScoreRecord | null => scoreHeuristicCandidateDetails(featurePack, options)?.scores ?? null;

export const getMouseCandidateDistances = getHeuristicCandidateDistances;
export const predictMouseHeuristicProbabilities = predictHeuristicProbabilities;
export const scoreMouseHeuristicPrediction = scoreHeuristicCandidates;
export const scoreMouseHeuristicPredictionDetails = scoreHeuristicCandidateDetails;
