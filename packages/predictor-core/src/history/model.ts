import { normalizeScores, type ScoreRecord } from '../_shared/scoring';
import type { HistoryPrior } from './historyPrior';

export const scoreHistoryPrediction = (
  historyPrior: Pick<HistoryPrior, 'getScores'> | null | undefined,
  candidateIds: string[],
): ScoreRecord | null => {
  if (!historyPrior || !candidateIds.length) return null;
  return normalizeScores(candidateIds, historyPrior.getScores(candidateIds).scores);
};
