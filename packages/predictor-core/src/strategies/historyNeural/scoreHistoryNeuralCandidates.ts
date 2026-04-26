import type { NeuralHistoryScoreResult } from './types';
import type { TinySasRecHistoryModel } from './tinySasRecHistoryModel';

export const scoreHistoryNeuralCandidates = (
  historyModel: Pick<TinySasRecHistoryModel, 'scoreCandidates'> | null | undefined,
  candidateIds: string[],
): NeuralHistoryScoreResult | null => {
  if (!historyModel || !candidateIds.length) {
    return null;
  }

  return historyModel.scoreCandidates(candidateIds);
};
