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

export interface HeuristicFeatureContext {
  events: RawEvent[];
  layouts: TargetLayout[];
}

export interface FeaturePack {
  features: number[];
  candidateTargetIds: string[];
  heuristicContext?: HeuristicFeatureContext;
}

export interface PredictionState {
  predictedTargetId: string | null;
  confidence: number | null;
  candidateTargetIds: string[];
}

export type HistoryModelKind = 'neural';

export type PredictorStrategy =
  | 'mouse'
  | 'history-neural'
  | 'hybrid-neural';

export type PredictorSource =
  | 'mouse'
  | 'history-neural'
  | 'hybrid-neural'
  | 'none';

export interface ComponentPrediction {
  predictedTargetId: string | null;
  confidence: number | null;
}

export interface HeuristicScoringWeights {
  proximity?: number;
  direction?: number;
  approach?: number;
  lookahead?: number;
  hover?: number;
}

export interface HeuristicStrategyOptions {
  weights?: HeuristicScoringWeights;
}

export interface HeuristicScoreBreakdown {
  proximityScore: number;
  directionScore: number;
  approachScore: number;
  lookaheadScore: number;
  hoverScore: number;
}

export interface HeuristicCandidateDebug {
  targetId: string;
  score: number;
  confidence: number;
  breakdown: HeuristicScoreBreakdown;
}

export interface HeuristicPrediction extends ComponentPrediction {
  candidates: HeuristicCandidateDebug[];
  hasReliableMotion: boolean;
  isMoving: boolean;
  margin: number;
  hasClearWinner: boolean;
}

export interface HistoryPrediction extends ComponentPrediction {
  model: HistoryModelKind | null;
  support: number;
  depthUsed: number;
  effectiveDepth: number;
  observationCount: number;
  warmupWeight: number;
  context: string[];
  nodeCount: number;
  sequenceLength: number;
  vocabSize: number;
  trainedSteps: number;
  averageLoss: number | null;
  topCandidates: Array<{ id: string; score: number }>;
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
  mouse: HeuristicPrediction;
  history: HistoryPrediction;
  blend: {
    mouseWeight: number;
    historyWeight: number;
    historyModel: HistoryModelKind | null;
    diagnosticTargetId: string | null;
    mousePart: number | null;
    historyPart: number | null;
    finalScore: number | null;
    historyContributionPercent: number | null;
  };
}

export interface HybridStrategyOptions {
  mouseWeight?: number;
  historyWeight?: number;
}

export type AlarmOutcomeType = 'TP' | 'FP' | 'FN';

export interface AlarmOutcome {
  type: AlarmOutcomeType;
  tAlarm?: number;
  tClick?: number;
  actualTargetId?: string;
  predictedTargetId?: string;
  confidence?: number;
  leadTimeMs?: number;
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
