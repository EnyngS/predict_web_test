import type {
  HeuristicPrediction,
  HeuristicScoringWeights,
} from '../../types';
import type { ScoreRecord } from '../../shared/scoring';

export type HeuristicScoringOptions = {
  weights?: HeuristicScoringWeights;
};

export type HeuristicScoreResult = HeuristicPrediction & {
  scores: ScoreRecord;
};
