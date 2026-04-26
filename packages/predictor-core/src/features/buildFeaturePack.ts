import type { FeaturePack, RawEvent, TargetLayout, TrainingSample } from '../types';
import { buildCandidateList, getDistanceToLayout } from './buildCandidateList';

export const FEATURE_BASE_SIZE = 2 + 1 + 1 + 1 + 1 + 3 + 3 + 1;

const clampArray = (values: number[], length: number, fillValue: number) => {
  if (values.length >= length) {
    return values.slice(0, length);
  }

  return [...values, ...Array(length - values.length).fill(fillValue)];
};

const findHoveredTarget = (
  layouts: TargetLayout[],
  clientX: number,
  clientY: number,
) =>
  layouts.find(
    (layout) =>
      clientX >= layout.rect.left &&
      clientX <= layout.rect.right &&
      clientY >= layout.rect.top &&
      clientY <= layout.rect.bottom,
  )?.id;

export const buildFeaturePack = (
  events: RawEvent[],
  layouts: TargetLayout[],
  candidateCount: number,
): FeaturePack | null => {
  if (!events.length) {
    return null;
  }

  const sortedEvents = [...events].sort((left, right) => left.t - right.t);
  const moveEvents = sortedEvents.filter((event) => event.type === 'move');
  const lastEvent = sortedEvents[sortedEvents.length - 1];
  const hoveredIds = sortedEvents.map((event) =>
    findHoveredTarget(layouts, event.clientX, event.clientY),
  );

  let pathLength = 0;
  let speedSum = 0;
  let speedCount = 0;
  let speedMax = 0;

  for (let index = 1; index < moveEvents.length; index += 1) {
    const previousEvent = moveEvents[index - 1];
    const nextEvent = moveEvents[index];
    const deltaTime = nextEvent.t - previousEvent.t;
    if (deltaTime <= 0) {
      continue;
    }

    const distance = Math.hypot(nextEvent.x - previousEvent.x, nextEvent.y - previousEvent.y);
    const speed = distance / (deltaTime / 1000);
    pathLength += distance;
    speedSum += speed;
    speedMax = Math.max(speedMax, speed);
    speedCount += 1;
  }

  const speedMean = speedCount > 0 ? speedSum / speedCount : 0;
  const hoverDurations = new Map<string, number>();
  let hoverCount = 0;

  for (let index = 1; index < sortedEvents.length; index += 1) {
    const previousEvent = sortedEvents[index - 1];
    const nextEvent = sortedEvents[index];
    const hoveredId = hoveredIds[index - 1];
    if (!hoveredId) {
      continue;
    }

    const deltaTime = nextEvent.t - previousEvent.t;
    hoverDurations.set(hoveredId, (hoverDurations.get(hoveredId) ?? 0) + deltaTime);
    hoverCount += 1;
  }

  const allDistances = layouts
    .map((layout) => ({
      id: layout.id,
      distance: getDistanceToLayout(lastEvent.x, lastEvent.y, layout),
    }))
    .sort((left, right) => {
      if (left.distance !== right.distance) {
        return left.distance - right.distance;
      }
      return left.id.localeCompare(right.id);
    });

  const minDistance = allDistances[0]?.distance ?? 1;
  const topDistances = clampArray(
    allDistances.map((item) => item.distance),
    3,
    1,
  );
  const topHoverDurations = clampArray(
    Array.from(hoverDurations.entries())
      .sort((left, right) => {
        if (right[1] !== left[1]) {
          return right[1] - left[1];
        }
        return left[0].localeCompare(right[0]);
      })
      .map(([, duration]) => duration),
    3,
    0,
  );
  const candidateTargetIds = buildCandidateList({
    layouts,
    pointX: lastEvent.x,
    pointY: lastEvent.y,
    candidateCount,
    hoverDurations,
  });
  const candidateDistances = candidateTargetIds.map((targetId) => {
    const layout = layouts.find((item) => item.id === targetId);
    return layout ? getDistanceToLayout(lastEvent.x, lastEvent.y, layout) : 1;
  });

  return {
    features: [
      lastEvent.x,
      lastEvent.y,
      speedMean,
      speedMax,
      pathLength,
      minDistance,
      ...topDistances,
      ...topHoverDurations,
      hoverCount,
      ...candidateDistances,
    ],
    candidateTargetIds,
  };
};

export const buildTrainingSample = (
  events: RawEvent[],
  layouts: TargetLayout[],
  targetId: string,
  candidateCount: number,
): TrainingSample | null => {
  const featurePack = buildFeaturePack(events, layouts, candidateCount);
  if (!featurePack) {
    return null;
  }

  if (!featurePack.candidateTargetIds.includes(targetId)) {
    return null;
  }

  return {
    ...featurePack,
    labelTargetId: targetId,
  };
};
