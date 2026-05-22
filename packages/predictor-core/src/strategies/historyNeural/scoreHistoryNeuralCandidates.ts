import type { NeuralHistoryScoreResult } from './types';
import type { NeuralHistoryModel } from './neuralHistoryModel';

export const scoreHistoryNeuralCandidates = (
  historyModel: Pick<NeuralHistoryModel, 'scoreCandidates'> | null | undefined,
  candidateIds: string[],
): NeuralHistoryScoreResult | null => {
  if (!historyModel || !candidateIds.length) {
    return null;
  }

  return historyModel.scoreCandidates(candidateIds);
};
