import type { HeuristicCandidateDebug } from '../../types';
import type { ScoreRecord } from '../../shared/scoring';
import {
  CLEAR_WINNER_MARGIN,
  CONFIDENCE_MARGIN,
} from './heuristicConstants';
import { clamp } from './geometry';
import type { HeuristicScoreResult } from './heuristicScoringTypes';

export const buildEmptyHeuristicResult = (): HeuristicScoreResult => ({
  predictedTargetId: null,
  confidence: null,
  scores: {},
  candidates: [],
  hasReliableMotion: false,
  isMoving: false,
  margin: 0,
  hasClearWinner: false,
});

const getCompetitorScore = (
  targetId: string,
  sortedCandidates: HeuristicCandidateDebug[],
) => {
  const best = sortedCandidates[0];
  const second = sortedCandidates[1];
  return best?.targetId === targetId ? second?.score ?? 0 : best?.score ?? 0;
};

const computeConfidence = (
  candidate: HeuristicCandidateDebug,
  sortedCandidates: HeuristicCandidateDebug[],
) => {
  const margin = candidate.score - getCompetitorScore(
    candidate.targetId,
    sortedCandidates,
  );
  return candidate.score * clamp(margin / CONFIDENCE_MARGIN);
};

export const finalizeHeuristicResult = ({
  candidates,
  scores,
  hasReliableMotion,
  isMoving,
}: {
  candidates: HeuristicCandidateDebug[];
  scores: ScoreRecord;
  hasReliableMotion: boolean;
  isMoving: boolean;
}): HeuristicScoreResult => {
  const sortedCandidates = [...candidates].sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }
    return left.targetId.localeCompare(right.targetId);
  });
  const candidatesWithConfidence = sortedCandidates.map((candidate) => ({
    ...candidate,
    confidence: computeConfidence(candidate, sortedCandidates),
  }));
  const best = candidatesWithConfidence[0];
  const second = candidatesWithConfidence[1];
  const margin = best ? best.score - (second?.score ?? 0) : 0;

  return {
    predictedTargetId: best?.targetId ?? null,
    confidence: best?.confidence ?? null,
    scores,
    candidates: candidatesWithConfidence,
    hasReliableMotion,
    isMoving,
    margin,
    hasClearWinner: margin >= CLEAR_WINNER_MARGIN,
  };
};
