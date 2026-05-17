import type { RawEvent } from '../../types';
import {
  LOOKAHEAD_SECONDS,
  MAX_MOVE_EVENTS,
  MIN_MOVING_SPEED_PX_PER_SECOND,
} from './heuristicConstants';
import {
  getVectorLength,
  normalizeVector,
  toClientPoint,
  type Point,
} from './geometry';

type MotionVector = Point;

export type MouseMotion = {
  moveEvents: RawEvent[];
  currentPoint: Point;
  startPoint: Point;
  currentDirection: Point | null;
  futurePoint: Point | null;
  hasReliableMotion: boolean;
  isMoving: boolean;
};

const getVelocity = (
  previousEvent: RawEvent | undefined,
  event: RawEvent | undefined,
): MotionVector | null => {
  if (!previousEvent || !event) {
    return null;
  }

  const dt = (event.t - previousEvent.t) / 1000;
  if (dt <= 0) {
    return null;
  }

  return {
    x: (event.clientX - previousEvent.clientX) / dt,
    y: (event.clientY - previousEvent.clientY) / dt,
  };
};

const getAcceleration = (
  previousVelocity: MotionVector | null,
  currentVelocity: MotionVector | null,
  previousEvent: RawEvent | undefined,
  currentEvent: RawEvent | undefined,
): MotionVector | null => {
  if (!previousVelocity || !currentVelocity || !previousEvent || !currentEvent) {
    return null;
  }

  const dt = (currentEvent.t - previousEvent.t) / 1000;
  if (dt <= 0) {
    return null;
  }

  return {
    x: (currentVelocity.x - previousVelocity.x) / dt,
    y: (currentVelocity.y - previousVelocity.y) / dt,
  };
};

const getFuturePoint = (
  point: Point,
  velocity: MotionVector,
  acceleration: MotionVector,
): Point => ({
  x:
    point.x +
    velocity.x * LOOKAHEAD_SECONDS +
    0.5 * acceleration.x * LOOKAHEAD_SECONDS ** 2,
  y:
    point.y +
    velocity.y * LOOKAHEAD_SECONDS +
    0.5 * acceleration.y * LOOKAHEAD_SECONDS ** 2,
});

export const buildMouseMotion = (events: RawEvent[]): MouseMotion | null => {
  const moveEvents = [...events]
    .sort((left, right) => left.t - right.t)
    .filter((event) => event.type === 'move')
    .slice(-MAX_MOVE_EVENTS);
  const currentEvent = moveEvents[moveEvents.length - 1];
  if (!currentEvent) {
    return null;
  }

  const previousEvent = moveEvents[moveEvents.length - 2];
  const accelerationStartEvent = moveEvents[moveEvents.length - 3];
  const currentVelocity = getVelocity(previousEvent, currentEvent);
  const previousVelocity = getVelocity(accelerationStartEvent, previousEvent);
  const acceleration = getAcceleration(
    previousVelocity,
    currentVelocity,
    previousEvent,
    currentEvent,
  );
  const currentSpeed = currentVelocity ? getVectorLength(currentVelocity) : 0;

  return {
    moveEvents,
    currentPoint: toClientPoint(currentEvent),
    startPoint: toClientPoint(moveEvents[0]),
    currentDirection: currentVelocity ? normalizeVector(currentVelocity) : null,
    futurePoint:
      currentVelocity && acceleration
        ? getFuturePoint(toClientPoint(currentEvent), currentVelocity, acceleration)
        : null,
    hasReliableMotion: Boolean(currentVelocity && acceleration),
    isMoving: currentSpeed > MIN_MOVING_SPEED_PX_PER_SECOND,
  };
};
