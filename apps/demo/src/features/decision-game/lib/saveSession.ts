import type { Phase2Result, TrainingSample } from '@diplom/predictor-core';
import type { Phase2Run, Target } from '../model/types';

import { experimentDb, type ExperimentSession } from '../../../shared/lib/db/experimentDb';

export const saveSession = async (params: {
  startedAt: number;
  finishedAt: number;
  samples: TrainingSample[];
  results: Phase2Result[];
  runs?: Phase2Run[];
  targets: Target[];
}): Promise<number | undefined> => {
  try {
    const id = await experimentDb.sessions.add({
      startedAt: params.startedAt,
      finishedAt: params.finishedAt,
      phase1Samples: params.samples,
      phase2Results: params.results,
      phase2Runs: params.runs,
      targets: params.targets,
    } as ExperimentSession);
    return id;
  } catch (error) {
    console.error('Failed to save experiment session', error);
    return undefined;
  }
};
