import type { PredictorSource, RawEvent, TargetLayout } from '../types';

export interface IntentGateConfig {
  enabled?: boolean;
  windowMs?: number;
  minMoveEvents?: number;
  minAlignment?: number;
  minClosing?: number;
  minScore?: number;
  minBallisticSpeed?: number;
  minDecelerationSpeed?: number;
  nearTargetDistance?: number;
}

export interface IntentGateResult {
  allowed: boolean;
  score: number;
  alignment: number;
  closing: number;
  commitment: number;
  currentSpeed: number;
  speedTrend: number;
  sampleSize: number;
  reason: string;
}

export type KinematicIntentGateConfig = IntentGateConfig;
export type KinematicIntentAssessment = IntentGateResult;

export const DEFAULT_INTENT_GATE: Required<IntentGateConfig> = {
  enabled: false,
  windowMs: 550,
  minMoveEvents: 2,
  minAlignment: 0.45,
  minClosing: 0.04,
  minScore: 0.48,
  minBallisticSpeed: 0.08,
  minDecelerationSpeed: 0.02,
  nearTargetDistance: 0.07,
};

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));

const average = (values: number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

const getDistance = (
  point: Pick<RawEvent, 'x' | 'y'>,
  target: Pick<TargetLayout, 'centerX' | 'centerY'>,
) => Math.hypot(target.centerX - point.x, target.centerY - point.y);

export const shouldUseIntentGate = (source: PredictorSource) =>
  source === 'mouse' || source === 'hybrid-neural';

export const resolveIntentGateConfig = (
  config?: IntentGateConfig,
): Required<IntentGateConfig> => ({
  enabled: config?.enabled ?? DEFAULT_INTENT_GATE.enabled,
  windowMs: config?.windowMs ?? DEFAULT_INTENT_GATE.windowMs,
  minMoveEvents: config?.minMoveEvents ?? DEFAULT_INTENT_GATE.minMoveEvents,
  minAlignment: config?.minAlignment ?? DEFAULT_INTENT_GATE.minAlignment,
  minClosing: config?.minClosing ?? DEFAULT_INTENT_GATE.minClosing,
  minScore: config?.minScore ?? DEFAULT_INTENT_GATE.minScore,
  minBallisticSpeed:
    config?.minBallisticSpeed ?? DEFAULT_INTENT_GATE.minBallisticSpeed,
  minDecelerationSpeed:
    config?.minDecelerationSpeed ?? DEFAULT_INTENT_GATE.minDecelerationSpeed,
  nearTargetDistance:
    config?.nearTargetDistance ?? DEFAULT_INTENT_GATE.nearTargetDistance,
});

export const evaluateIntentGate = (
  recentEvents: RawEvent[],
  targetLayout: TargetLayout | undefined,
  config: Required<IntentGateConfig>,
): IntentGateResult => {
  if (!targetLayout) {
    return {
      allowed: false,
      score: 0,
      alignment: 0,
      closing: 0,
      commitment: 0,
      currentSpeed: 0,
      speedTrend: 0,
      sampleSize: 0,
      reason: 'target-layout-missing',
    };
  }

  const moveEvents = recentEvents.filter((event) => event.type === 'move').slice(-5);
  if (moveEvents.length < config.minMoveEvents) {
    return {
      allowed: false,
      score: 0,
      alignment: 0,
      closing: 0,
      commitment: 0,
      currentSpeed: 0,
      speedTrend: 0,
      sampleSize: moveEvents.length,
      reason: 'too-few-events',
    };
  }

  const segments = moveEvents.slice(1).map((event, index) => {
    const previousEvent = moveEvents[index];
    const deltaTimeMs = Math.max(1, event.t - previousEvent.t);
    const dx = event.x - previousEvent.x;
    const dy = event.y - previousEvent.y;
    return {
      dx,
      dy,
      speed: Math.hypot(dx, dy) / (deltaTimeMs / 1000),
    };
  });

  const lastSegment = segments[segments.length - 1];
  if (!lastSegment) {
    return {
      allowed: false,
      score: 0,
      alignment: 0,
      closing: 0,
      commitment: 0,
      currentSpeed: 0,
      speedTrend: 0,
      sampleSize: moveEvents.length,
      reason: 'no-segments',
    };
  }

  const lastEvent = moveEvents[moveEvents.length - 1];
  const firstEvent = moveEvents[0];
  const targetVectorX = targetLayout.centerX - lastEvent.x;
  const targetVectorY = targetLayout.centerY - lastEvent.y;
  const targetVectorLength = Math.hypot(targetVectorX, targetVectorY);
  const movementLength = Math.hypot(lastSegment.dx, lastSegment.dy);

  if (movementLength <= 1e-6 || targetVectorLength <= 1e-6) {
    return {
      allowed: false,
      score: 0,
      alignment: 0,
      closing: 0,
      commitment: 0,
      currentSpeed: lastSegment.speed,
      speedTrend: 0,
      sampleSize: moveEvents.length,
      reason: 'insufficient-motion',
    };
  }

  const alignment = Math.max(
    0,
    (lastSegment.dx * targetVectorX + lastSegment.dy * targetVectorY) /
      (movementLength * targetVectorLength),
  );
  const startDistance = getDistance(firstEvent, targetLayout);
  const endDistance = getDistance(lastEvent, targetLayout);
  const closing =
    startDistance > 1e-6 ? clamp((startDistance - endDistance) / startDistance) : 0;
  const currentSpeed = lastSegment.speed;
  const previousSpeed = average(segments.slice(0, -1).map((segment) => segment.speed)) || currentSpeed;
  const speedTrend = currentSpeed - previousSpeed;
  const accelerationCommitment = clamp(speedTrend / 0.35);
  const decelerationCommitment =
    endDistance <= config.nearTargetDistance ? clamp((-speedTrend) / 0.25) : 0;
  const commitment = Math.max(accelerationCommitment, decelerationCommitment);
  const score = clamp(0.45 * alignment + 0.35 * closing + 0.2 * commitment);
  const ballisticCommit =
    currentSpeed >= config.minBallisticSpeed && speedTrend >= -0.04;
  const decelerationCommit =
    endDistance <= config.nearTargetDistance &&
    currentSpeed >= config.minDecelerationSpeed &&
    speedTrend <= -0.02;
  const allowed =
    alignment >= config.minAlignment &&
    closing >= config.minClosing &&
    score >= config.minScore &&
    (ballisticCommit || decelerationCommit);

  return {
    allowed,
    score,
    alignment,
    closing,
    commitment,
    currentSpeed,
    speedTrend,
    sampleSize: moveEvents.length,
    reason: allowed ? 'pass' : 'kinematic-threshold',
  };
};

export const DEFAULT_KINEMATIC_INTENT_GATE = DEFAULT_INTENT_GATE;
export const shouldApplyKinematicGate = shouldUseIntentGate;
export const resolveKinematicIntentGateConfig = resolveIntentGateConfig;
export const assessKinematicIntent = evaluateIntentGate;
