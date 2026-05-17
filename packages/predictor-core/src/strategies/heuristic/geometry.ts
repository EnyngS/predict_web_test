import type { RawEvent, RectLike } from '../../types';
import { EPSILON } from './heuristicConstants';

export type Point = {
  x: number;
  y: number;
};

export const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));

export const toClientPoint = (
  event: Pick<RawEvent, 'clientX' | 'clientY'>,
): Point => ({
  x: event.clientX,
  y: event.clientY,
});

export const getVectorLength = (vector: Point) =>
  Math.hypot(vector.x, vector.y);

export const normalizeVector = (vector: Point): Point | null => {
  const length = getVectorLength(vector);
  if (length <= EPSILON) {
    return null;
  }

  return {
    x: vector.x / length,
    y: vector.y / length,
  };
};

export const dot = (left: Point, right: Point) =>
  left.x * right.x + left.y * right.y;

export const getClosestPointToRect = (point: Point, rect: RectLike): Point => ({
  x: clamp(point.x, rect.left, rect.right),
  y: clamp(point.y, rect.top, rect.bottom),
});

export const getDistanceToRect = (point: Point, rect: RectLike) => {
  const closestPoint = getClosestPointToRect(point, rect);
  return Math.hypot(point.x - closestPoint.x, point.y - closestPoint.y);
};

export const isPointInsideRect = (point: Point, rect: RectLike) =>
  point.x >= rect.left &&
  point.x <= rect.right &&
  point.y >= rect.top &&
  point.y <= rect.bottom;

export const getDistanceScore = (distance: number, rect: RectLike) => {
  const scale = Math.max(24, Math.hypot(rect.width, rect.height));
  return clamp(1 / (1 + distance / scale));
};
