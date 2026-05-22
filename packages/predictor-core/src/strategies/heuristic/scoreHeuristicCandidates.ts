import type { FeaturePack } from '../../types';
import type { ScoreRecord } from '../../shared/scoring';
import { scoreDetailedHeuristicResult } from './detailedScore';
import type {
  HeuristicScoreResult,
  HeuristicScoringOptions,
} from './heuristicScoringTypes';

export { DEFAULT_HEURISTIC_SCORING_WEIGHTS } from './weights';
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
