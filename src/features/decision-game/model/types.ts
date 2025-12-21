export type Phase = 'idle' | 'phase1' | 'training' | 'phase2' | 'finished';

export interface Target {
  id: string;
  title: string;
}

export interface TargetLayout {
  id: string;
  rect: DOMRect;
  centerX: number; // normalized 0..1
  centerY: number; // normalized 0..1
}

export type RawEventType = 'move' | 'click';

export interface RawEvent {
  t: number;
  type: RawEventType;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  hoveredTargetId?: string;
}

export interface FeaturePack {
  features: number[];
  candidateTargetIds: string[];
}

export interface TrainingSample {
  features: number[];
  candidateTargetIds: string[];
  labelTargetId: string;
}

export interface CandidateTrainingSample {
  features: number[];
  candidateTargetIds: string[];
  labelIndex: number;
  labelTargetId: string;
}

export interface Phase2Result {
  t: number;
  actualTargetId: string;
  predictedTargetId: string;
  confidence: number;
  isCorrect: boolean;
}

export interface PredictionState {
  predictedTargetId: string | null;
  confidence: number | null;
  candidateTargetIds: string[];
}
