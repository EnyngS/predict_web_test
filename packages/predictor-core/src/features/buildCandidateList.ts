import type { TargetLayout } from '../types';

const getDistanceToTarget = (
  pointX: number,
  pointY: number,
  target: Pick<TargetLayout, 'centerX' | 'centerY'>,
) => Math.hypot(pointX - target.centerX, pointY - target.centerY);

type BuildCandidateListParams = {
  layouts: TargetLayout[];
  pointX: number;
  pointY: number;
  candidateCount: number;
  hoverDurations: Map<string, number>;
};

export const buildCandidateList = ({
  layouts,
  pointX,
  pointY,
  candidateCount,
  hoverDurations,
}: BuildCandidateListParams): string[] => {
  const ranked = layouts.map((layout) => ({
    id: layout.id,
    distance: getDistanceToTarget(pointX, pointY, layout),
    hoverDuration: hoverDurations.get(layout.id) ?? 0,
  }));

  ranked.sort((left, right) => {
    if (right.hoverDuration !== left.hoverDuration) {
      return right.hoverDuration - left.hoverDuration;
    }
    if (left.distance !== right.distance) {
      return left.distance - right.distance;
    }
    return left.id.localeCompare(right.id);
  });

  return ranked.slice(0, candidateCount).map((item) => item.id);
};

export const getDistanceToLayout = getDistanceToTarget;
