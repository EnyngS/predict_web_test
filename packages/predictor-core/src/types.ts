export type Phase = 'idle' | 'phase1' | 'training' | 'phase2' | 'finished';

export interface Target {
  id: string;
  title: string;
}

export interface RectLike {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export interface TargetLayout {
  id: string;
  rect: RectLike;
  centerX: number;
  centerY: number;
}

export type RawEventType = 'move' | 'click';

export interface RawEvent {
  t: number;
  type: RawEventType;
  x: number;
  y: number;
  clientX: number;
  clientY: number;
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

export interface PredictionState {
  predictedTargetId: string | null;
  confidence: number | null;
  candidateTargetIds: string[];
}

export type PredictorStrategy = 'mouse' | 'history' | 'hybrid';

export type PredictorSource = PredictorStrategy | 'none';

export interface ComponentPrediction {
  predictedTargetId: string | null;
  confidence: number | null;
}

export interface RankedCandidateScore {
  id: string;
  score: number;
  mouseScore: number | null;
  historyScore: number | null;
}

export interface PredictionSnapshot {
  strategy: PredictorStrategy;
  source: PredictorSource;
  predictedTargetId: string | null;
  confidence: number | null;
  candidateTargetIds: string[];
  rankedCandidates: RankedCandidateScore[];
  mouse: ComponentPrediction;
  history: ComponentPrediction;
}

export interface HybridStrategyOptions {
  mouseWeight?: number;
  historyWeight?: number;
}

export type Phase2OutcomeType = 'TP' | 'FP' | 'FN';

export interface Phase2Result {
  type: Phase2OutcomeType;
  tAlarm?: number;
  tClick?: number;
  actualTargetId?: string;
  predictedTargetId?: string;
  confidence?: number;
  leadTimeMs?: number;
}

export interface AlarmEvent {
  id: string;
  tAlarm: number;
  predictedTargetId: string;
  candidateTargetIds: string[];
  confidence: number;
}

export interface AlarmMetrics {
  tp: number;
  fp: number;
  fn: number;
  precision: number;
  recall: number;
  avgLeadTimeMs: number | null;
}

export interface ClickMetrics {
  total: number;
  correct: number;
  accuracy: number;
}

export interface TrainingStats {
  trainCount: number;
  valCount: number;
  outputSize: number;
  featureSize: number;
}

export type InteractionMode = 'random' | 'task';

export interface TrialOption {
  targetId: string;
  label: string;
  isCorrect?: boolean;
}

export interface TrialTask {
  prompt: string;
  options: TrialOption[];
  correctTargetId: string;
}

export interface Phase2Run {
  runId: string;
  startedAt: number;
  finishedAt?: number;
  outcomes: Phase2Result[];
  metrics: AlarmMetrics;
  clickMetrics: ClickMetrics;
}

export interface CandidateDebugLog {
  t: number;
  candidateTargetIds: string[];
  labelTargetId: string;
  labelIndex: number;
  labelInCandidates: boolean;
  top1TargetId?: string;
  top1Prob: number | null;
  top2Prob: number | null;
  margin: number | null;
}
