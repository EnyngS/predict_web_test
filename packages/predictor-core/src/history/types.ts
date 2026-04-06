import type { KeyValueStorage } from '../storage';

export interface HistoryModelConfig {
  maxContextDepth: number;
  contextWeights: number[];
  minCountForContext: number;
  smoothingAlpha: number;
  decayFactor: number;
  maxStoredContexts: number;
  maxTargetsPerContext: number;
  warmupMinObservations: number;
  hybridHistoryWeightMax: number;
}

export interface VmmHistoryModelOptions extends Partial<HistoryModelConfig> {
  storage?: KeyValueStorage;
  now?: () => number;
  decay?: number;
  maxTargets?: number;
}

export interface HistoryContextNodeState {
  depth: number;
  total: number;
  targets: Record<string, number>;
  lastObservation: number;
}

export interface HistoryPageState {
  observationCount: number;
  recentTargets: string[];
  lastTargetId?: string;
  nodes: Record<string, HistoryContextNodeState>;
}

export interface PersistedVmmHistoryState {
  version: 2;
  updatedAt: number;
  config?: Partial<HistoryModelConfig>;
  pages: Record<string, HistoryPageState>;
}

export interface LegacyHistoryPageState {
  clicks: Record<string, number>;
  transitions: Record<string, Record<string, number>>;
  lastTargetId?: string;
}

export interface LegacyHistoryState {
  version: 1;
  updatedAt: number;
  pages: Record<string, LegacyHistoryPageState>;
}

export interface HistoryTopCandidate {
  id: string;
  s: number;
}

export interface HistoryContextDebug {
  depth: number;
  key: string;
  matched: boolean;
  total: number;
  reliability: number;
  weight: number;
  topTargets: Array<{ id: string; count: number }>;
}

export interface HistoryScoreDebugSnapshot {
  recentContext: string[];
  lastTargetId: string | null;
  depthUsed: number;
  effectiveDepth: number;
  support: number;
  observationCount: number;
  nodeCount: number;
  vocabSize: number;
  warmupWeight: number;
  top: HistoryTopCandidate[];
  contexts: HistoryContextDebug[];
}

export interface HistoryScoreResult {
  scores: Record<string, number>;
  predictedTargetId: string | null;
  confidence: number | null;
  depthUsed: number;
  effectiveDepth: number;
  support: number;
  observationCount: number;
  warmupWeight: number;
  debug: HistoryScoreDebugSnapshot;
}

export interface HistoryModelDebugSnapshot {
  recentContext: string[];
  lastTargetId: string | null;
  nodeCount: number;
  vocabSize: number;
  observationCount: number;
  maxContextDepth: number;
  warmupWeight: number;
}
