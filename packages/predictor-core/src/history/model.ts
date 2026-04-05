import type { HistoryPrior } from './historyPrior';
import type { HistoryScoreResult } from './types';

export const scoreHistoryPrediction = (
  historyPrior: Pick<HistoryPrior, 'scoreCandidates'> | null | undefined,
  candidateIds: string[],
): HistoryScoreResult | null => {
  if (!historyPrior || !candidateIds.length) return null;
  return historyPrior.scoreCandidates(candidateIds);
};
