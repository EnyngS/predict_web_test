import { CANDIDATE_COUNT, SAMPLE_WINDOW_MS } from './constants';
import { extractFeatures } from './features';
import type { FeaturePack, TargetLayout, TrainingSample } from './types';

export const buildFeaturePack = (
  events: Parameters<typeof extractFeatures>[0],
  layouts: TargetLayout[],
  candidateCount: number = CANDIDATE_COUNT,
): FeaturePack | null => extractFeatures([...events], layouts, candidateCount);

export const buildTrainingSample = (
  events: Parameters<typeof extractFeatures>[0],
  layouts: TargetLayout[],
  targetId: string,
  candidateCount: number = CANDIDATE_COUNT,
): TrainingSample | null => {
  const pack = buildFeaturePack(events, layouts, candidateCount);
  if (!pack) return null;

  const { candidateTargetIds } = pack;
  const labelIndex = candidateTargetIds.indexOf(targetId);
  if (labelIndex === -1) {
    return null;
  }

  return {
    ...pack,
    labelTargetId: targetId,
  };
};

export const SAMPLE_WINDOW = SAMPLE_WINDOW_MS;
