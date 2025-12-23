import type { FeaturePack, RawEvent, TargetLayout } from './types';

// Number of non-candidate features produced by extractFeatures.
export const FEATURE_BASE_SIZE = 2 + 1 + 1 + 1 + 1 + 3 + 3 + 1;

const clampArray = (arr: number[], length: number, fill = 1) => {
  if (arr.length >= length) return arr.slice(0, length);
  return [...arr, ...Array(length - arr.length).fill(fill)];
};

const distance = (aX: number, aY: number, bX: number, bY: number) => {
  const dx = aX - bX;
  const dy = aY - bY;
  return Math.sqrt(dx * dx + dy * dy);
};

const buildCandidateList = (
  layouts: TargetLayout[],
  lastX: number,
  lastY: number,
  candidateCount: number,
  hoverDurations: Map<string, number>,
): string[] => {
  const scored = layouts.map((layout) => {
    const dist = distance(lastX, lastY, layout.centerX, layout.centerY);
    const hover = hoverDurations.get(layout.id) ?? 0;
    return { id: layout.id, dist, hover };
  });

  scored.sort((a, b) => {
    if (b.hover !== a.hover) return b.hover - a.hover;
    if (a.dist !== b.dist) return a.dist - b.dist;
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  });

  return scored.slice(0, candidateCount).map((item) => item.id);
};

const findHoveredTarget = (layouts: TargetLayout[], clientX: number, clientY: number) =>
  layouts.find(
    (layout) =>
      clientX >= layout.rect.left &&
      clientX <= layout.rect.right &&
      clientY >= layout.rect.top &&
      clientY <= layout.rect.bottom,
  )?.id;

export const extractFeatures = (
  events: RawEvent[],
  layouts: TargetLayout[],
  candidateCount: number,
): FeaturePack | null => {
  if (!events.length) return null;

  const sorted = [...events].sort((a, b) => a.t - b.t);
  const moves = sorted.filter((event) => event.type === 'move');
  const last = sorted[sorted.length - 1];
  const hoveredIds = sorted.map((event) =>
    findHoveredTarget(layouts, event.clientX, event.clientY),
  );

  let pathLength = 0;
  let speedSum = 0;
  let speedCount = 0;
  let speedMax = 0;

  for (let i = 1; i < moves.length; i += 1) {
    const prev = moves[i - 1];
    const curr = moves[i];
    const dt = curr.t - prev.t;
    if (dt <= 0) continue;
    const dist = distance(curr.x, curr.y, prev.x, prev.y);
    const speed = dist / (dt / 1000);
    pathLength += dist;
    speedSum += speed;
    speedMax = Math.max(speedMax, speed);
    speedCount += 1;
  }

  const speedMean = speedCount ? speedSum / speedCount : 0;

  const hoverDurations = new Map<string, number>();
  let hoverCount = 0;
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const dt = curr.t - prev.t;
    const hovered = hoveredIds[i - 1];
    if (hovered) {
      hoverDurations.set(hovered, (hoverDurations.get(hovered) ?? 0) + dt);
      hoverCount += 1;
    }
  }

  const distances = layouts.map((layout) => ({
    id: layout.id,
    dist: distance(last.x, last.y, layout.centerX, layout.centerY),
  }));
  distances.sort((a, b) => {
    if (a.dist !== b.dist) return a.dist - b.dist;
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  });

  const minDist = distances[0]?.dist ?? 1;
  const distTop3 = clampArray(distances.map((item) => item.dist), 3, 1);
  const hoverTop = clampArray(
    Array.from(hoverDurations.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        if (a[0] < b[0]) return -1;
        if (a[0] > b[0]) return 1;
        return 0;
      })
      .map(([, value]) => value),
    3,
    0,
  );

  const candidates = buildCandidateList(
    layouts,
    last.x,
    last.y,
    candidateCount,
    hoverDurations,
  );

  const candidateDistances = candidates.map((id) => {
    const layout = layouts.find((item) => item.id === id);
    return layout ? distance(last.x, last.y, layout.centerX, layout.centerY) : 1;
  });

  const features: number[] = [
    last.x,
    last.y,
    speedMean,
    speedMax,
    pathLength,
    minDist,
    ...distTop3,
    ...hoverTop,
    hoverCount,
    ...candidateDistances,
  ];

  return {
    features,
    candidateTargetIds: candidates,
  };
};
