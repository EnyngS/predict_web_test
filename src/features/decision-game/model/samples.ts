import { TARGET_IDS, type CardCenters, type RawEvent, type TargetId, type TrainingSample } from './types';

export const SAMPLE_WINDOW_MS = 800;

const DEFAULT_CARD_CENTERS: CardCenters = (() => {
  const centers: Partial<CardCenters> = {};
  const cols = 5;
  const xPositions = Array.from({ length: cols }, (_, idx) => (idx + 1) / (cols + 1));
  const yPositions = [0.35, 0.65];

  TARGET_IDS.forEach((id, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    centers[id] = {
      x: xPositions[col],
      y: yPositions[row] ?? yPositions[yPositions.length - 1],
    };
  });

  return centers as CardCenters;
})();

const distance = (a: RawEvent, b: RawEvent) => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
};

export const buildFeatureVector = (
  events: RawEvent[],
  cardCenters: CardCenters = DEFAULT_CARD_CENTERS,
): number[] | null => {
  if (!events.length) {
    return null;
  }

  const sorted = [...events].sort((a, b) => a.t - b.t);
  const moves = sorted.filter((event) => event.type === 'move');
  const last = sorted[sorted.length - 1];

  let pathLength = 0;
  let speedSum = 0;
  let speedCount = 0;
  let speedMax = 0;

  for (let i = 1; i < moves.length; i += 1) {
    const prev = moves[i - 1];
    const curr = moves[i];
    const dt = curr.t - prev.t;
    if (dt <= 0) continue;
    const dist = distance(curr, prev);
    const speed = dist / (dt / 1000);
    pathLength += dist;
    speedSum += speed;
    speedMax = Math.max(speedMax, speed);
    speedCount += 1;
  }

  const speedMean = speedCount ? speedSum / speedCount : 0;

  const hoverTimes: Record<TargetId, number> = TARGET_IDS.reduce(
    (acc, id) => {
      acc[id] = 0;
      return acc;
    },
    {} as Record<TargetId, number>,
  );

  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const dt = curr.t - prev.t;
    if (prev.targetId && prev.targetId in hoverTimes) {
      hoverTimes[prev.targetId] += dt;
    }
  }

  const lastPoint = last;
  const distances: Record<TargetId, number> = TARGET_IDS.reduce(
    (acc, id) => {
      const center = cardCenters[id];
      acc[id] = Math.sqrt(
        (lastPoint.x - center.x) ** 2 + (lastPoint.y - center.y) ** 2,
      );
      return acc;
    },
    {} as Record<TargetId, number>,
  );

  return [
    lastPoint.x,
    lastPoint.y,
    speedMean,
    speedMax,
    pathLength,
    ...TARGET_IDS.map((id) => hoverTimes[id]),
    ...TARGET_IDS.map((id) => distances[id]),
  ];
};

export const FEATURE_VECTOR_SIZE =
  buildFeatureVector(
    [
      {
        t: 0,
        type: 'move',
        x: 0,
        y: 0,
        targetId: 'A',
      },
      {
        t: 100,
        type: 'move',
        x: 0.1,
        y: 0.1,
        targetId: 'B',
      },
    ],
    DEFAULT_CARD_CENTERS,
  )?.length ?? 0;

export const buildSampleFromEvents = (
  events: RawEvent[],
  clickedTarget: TargetId,
): TrainingSample | null => {
  const features = buildFeatureVector(events);
  if (!features) return null;

  return {
    features,
    label: clickedTarget,
  };
};
