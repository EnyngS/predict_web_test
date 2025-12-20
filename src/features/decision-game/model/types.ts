export const TARGET_IDS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
] as const;

export type TargetId = (typeof TARGET_IDS)[number];

export type RawEventType = 'move' | 'click';

export interface RawEvent {
  t: number;
  type: RawEventType;
  x: number;
  y: number;
  targetId?: TargetId;
}

export interface TrainingSample {
  features: number[];
  label: TargetId;
}

export interface Phase2Result {
  actual: TargetId;
  predicted: TargetId | null;
  probability: number | null;
  probabilities: Record<TargetId, number> | null;
  correct: boolean;
  features: number[] | null;
  timestamp: number;
}

export type Phase = 'idle' | 'phase1' | 'training' | 'phase2' | 'finished';

export interface PredictionResult {
  predicted: TargetId | null;
  probabilities: Record<TargetId, number>;
  features: number[];
}

export interface CardCenters {
  [key in TargetId]: { x: number; y: number };
}
