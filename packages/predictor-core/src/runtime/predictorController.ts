import {
  CANDIDATE_COUNT,
  CLICK_PREDICTION_LEAD_MS,
  EARLY_SIGNAL_HOLD_MS,
  MOVE_THROTTLE_MS,
  PREDICTION_INTERVAL_MS,
  SAMPLE_WINDOW_MS,
} from '../constants';
import { computeAlarmMetrics, computeClickMetrics, createEmptyPredictorRuntimeMetrics } from '../metrics';
import type { ClickOutcome, PredictorRuntimeMetrics } from '../metrics';
import { createEmptyPredictionSnapshot, resolvePredictorSnapshot } from '../predictionModel';
import { buildFeaturePack } from '../samples';
import type {
  AlarmOutcome,
  HybridStrategyOptions,
  PredictionSnapshot,
  PredictorStrategy,
  TargetLayout,
} from '../types';
import {
  AlarmPolicy,
  type AlarmStateSnapshot,
  type AlarmStats,
} from '../alarmPolicy';
import {
  assessKinematicIntent,
  resolveKinematicIntentGateConfig,
  shouldApplyKinematicGate,
  type KinematicIntentGateConfig,
} from './kinematicIntentGate';
import { HistoryPrior } from '../history';
import {
  TinySasRecHistoryModel,
  type TinySasRecHistoryModelOptions,
} from '../history-neural';
import type { KeyValueStorage } from '../storage';
import { BehaviorTracker } from '../browser/behaviorTracker';
import { createBrowserStorage } from '../browser/browserStorage';
import { TargetRegistry, type TargetNode } from '../browser/targetRegistry';
import {
  createWindowEventAdapter,
  type EventSourceAdapter,
} from '../browser/windowEventAdapter';

const DEFAULT_HISTORY_STORAGE_KEY = 'predictor-history';
const DEFAULT_HISTORY_PAGE_KEY = 'default';
const DEFAULT_HISTORY_DECAY = 0.985;
const DEFAULT_HISTORY_MAX_TARGETS = 50;
const DEFAULT_NEURAL_HISTORY_STORAGE_KEY = 'predictor-history-neural';
const HISTORY_SAVE_DEBOUNCE_MS = 1000;
const MAX_DIAGNOSTIC_ITEMS = 500;

type PredictorControllerCallbacks = {
  onPrediction?: (prediction: PredictionSnapshot) => void;
  onMetricsChange?: (metrics: PredictorRuntimeMetrics) => void;
};

type HeldPrediction = {
  prediction: PredictionSnapshot;
  expiresAt: number;
};

const capList = <T,>(items: T[], limit = MAX_DIAGNOSTIC_ITEMS) =>
  items.length > limit ? items.slice(items.length - limit) : items;

const toAlarmOutcomes = (
  targetId: string,
  tClick: number,
  result: ReturnType<AlarmPolicy['onClick']>,
): { outcomes: AlarmOutcome[]; leadMs: number | null } => {
  let leadMs: number | null = null;

  return {
    outcomes: result.outcomes.map((outcome) => {
      if (outcome.type === 'TP') {
        leadMs = outcome.leadTimeMs;
        return {
          type: 'TP',
          tAlarm: outcome.alarm.firedAt,
          tClick,
          actualTargetId: targetId,
          predictedTargetId: outcome.alarm.targetId,
          confidence: outcome.alarm.confidence,
          leadTimeMs: outcome.leadTimeMs,
        } as AlarmOutcome;
      }

      if (outcome.type === 'FP') {
        return {
          type: 'FP',
          tAlarm: outcome.alarm.firedAt,
          tClick: outcome.tClick,
          predictedTargetId: outcome.alarm.targetId,
          confidence: outcome.alarm.confidence,
        } as AlarmOutcome;
      }

      return {
        type: 'FN',
        tClick,
        actualTargetId: targetId,
      } as AlarmOutcome;
    }),
    leadMs,
  };
};

const toExpiredAlarmOutcome = (alarm: {
  firedAt: number;
  targetId: string;
  confidence: number;
}): AlarmOutcome => ({
  type: 'FP',
  tAlarm: alarm.firedAt,
  predictedTargetId: alarm.targetId,
  confidence: alarm.confidence,
});

const isHistoryOverride = (prediction: PredictionSnapshot) =>
  (prediction.strategy === 'hybrid' ||
    prediction.strategy === 'hybrid-prior' ||
    prediction.strategy === 'hybrid-neural') &&
  Boolean(
    prediction.predictedTargetId &&
      prediction.mouse.predictedTargetId &&
      prediction.predictedTargetId !== prediction.mouse.predictedTargetId,
  );

const updateHistoryMetrics = (
  metrics: PredictorRuntimeMetrics,
  strategy: PredictorStrategy,
  prediction: PredictionSnapshot,
) => {
  const totalTicks = metrics.history.totalTicks + (strategy === 'mouse' ? 0 : 1);
  const overrides =
    metrics.history.overrides + (isHistoryOverride(prediction) ? 1 : 0);

  return {
    overrides,
    totalTicks,
    overrideRate: totalTicks > 0 ? overrides / totalTicks : 0,
  };
};

export type PredictorActionResult = {
  prediction: PredictionSnapshot;
  click: ClickOutcome;
  outcomes: AlarmOutcome[];
  metrics: PredictorRuntimeMetrics;
};

export type PredictorIntentContext<ActionId extends string = string> = {
  targetId: ActionId;
  prediction: PredictionSnapshot;
  confidence: number;
  strategy: PredictorStrategy;
};

export type PredictorActionConfig<ActionId extends string = string> = {
  minConfidence?: number;
  onIntent?: (context: PredictorIntentContext<ActionId>) => void;
};

export type PredictorActionsConfig<ActionId extends string = string> = Partial<
  Record<ActionId, PredictorActionConfig<ActionId>>
>;

export type PredictorActionState<ActionId extends string = string> = {
  targetId: ActionId;
  isPredicted: boolean;
  confidence: number | null;
};

export type PredictorControllerState = {
  running: boolean;
  strategy: PredictorStrategy;
  prediction: PredictionSnapshot;
  metrics: PredictorRuntimeMetrics;
  alarmState: AlarmStateSnapshot;
  alarmStats: AlarmStats;
  historyLastTargetId: string | null;
};

export type PredictorControllerOptions<ActionId extends string = string> = {
  strategy?: PredictorStrategy;
  autoStart?: boolean;
  alarmMinConfidence?: number;
  candidateCount?: number;
  hybrid?: HybridStrategyOptions;
  actions?: PredictorActionsConfig<ActionId>;
  history?: {
    storageKey?: string;
    pageKey?: string;
    decay?: number;
    maxTargets?: number;
    storage?: KeyValueStorage;
    maxContextDepth?: number;
    contextWeights?: number[];
    minCountForContext?: number;
    smoothingAlpha?: number;
    decayFactor?: number;
    maxStoredContexts?: number;
    maxTargetsPerContext?: number;
    warmupMinObservations?: number;
    hybridHistoryWeightMax?: number;
    neural?: Omit<TinySasRecHistoryModelOptions, 'storage'> & {
      storageKey?: string;
      pageKey?: string;
      storage?: KeyValueStorage;
    };
  };
  behavior?: {
    eventSource?: EventSourceAdapter;
    throttleMs?: number;
    sampleWindowMs?: number;
    predictionIntervalMs?: number;
    clickPredictionLeadMs?: number;
    kinematicGate?: KinematicIntentGateConfig;
  };
} & PredictorControllerCallbacks;

export class PredictorController<ActionId extends string = string> {
  private readonly listeners = new Set<() => void>();
  private readonly eventSource: EventSourceAdapter;
  private readonly behaviorTracker: BehaviorTracker;
  private readonly targetRegistry: TargetRegistry;
  private readonly alarmPolicy = new AlarmPolicy();
  private readonly historyPrior: HistoryPrior;
  private readonly historyNeural: TinySasRecHistoryModel;

  private readonly candidateCount: number;
  private readonly hybrid?: HybridStrategyOptions;
  private readonly alarmMinConfidence: number;
  private readonly earlySignalHoldMs = EARLY_SIGNAL_HOLD_MS;
  private readonly sampleWindowMs: number;
  private readonly predictionIntervalMs: number;
  private readonly clickPredictionLeadMs: number;
  private readonly kinematicGate: Required<KinematicIntentGateConfig>;

  private callbacks: PredictorControllerCallbacks;
  private staticActions: PredictorActionsConfig<ActionId>;
  private readonly registeredActions: PredictorActionsConfig<ActionId> = {};
  private readonly intentState: Record<string, boolean> = {};

  private clickOutcomes: ClickOutcome[] = [];
  private alarmOutcomes: AlarmOutcome[] = [];
  private historySaveTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  private tickTimer: ReturnType<typeof globalThis.setInterval> | null = null;
  private heldPrediction: HeldPrediction | null = null;

  private state: PredictorControllerState;

  constructor(options: PredictorControllerOptions<ActionId> = {}) {
    const strategy = options.strategy ?? 'hybrid';
    const autoStart = options.autoStart ?? true;
    const historyStorage =
      options.history?.storage ?? createBrowserStorage();
    const neuralHistoryStorage =
      options.history?.neural?.storage ?? historyStorage;

    this.eventSource = options.behavior?.eventSource ?? createWindowEventAdapter();
    this.targetRegistry = new TargetRegistry();
    this.behaviorTracker = new BehaviorTracker({
      throttleMs: options.behavior?.throttleMs ?? MOVE_THROTTLE_MS,
      eventSource: this.eventSource,
    });
    this.historyPrior = new HistoryPrior(
      options.history?.storageKey ?? DEFAULT_HISTORY_STORAGE_KEY,
      options.history?.pageKey ?? DEFAULT_HISTORY_PAGE_KEY,
      {
        decay: options.history?.decay ?? DEFAULT_HISTORY_DECAY,
        maxTargets: options.history?.maxTargets ?? DEFAULT_HISTORY_MAX_TARGETS,
        storage: historyStorage,
        maxContextDepth: options.history?.maxContextDepth,
        contextWeights: options.history?.contextWeights,
        minCountForContext: options.history?.minCountForContext,
        smoothingAlpha: options.history?.smoothingAlpha,
        decayFactor: options.history?.decayFactor,
        maxStoredContexts: options.history?.maxStoredContexts,
        maxTargetsPerContext: options.history?.maxTargetsPerContext,
        warmupMinObservations: options.history?.warmupMinObservations,
        hybridHistoryWeightMax: options.history?.hybridHistoryWeightMax,
      },
    );
    this.historyNeural = new TinySasRecHistoryModel(
      options.history?.neural?.storageKey ?? DEFAULT_NEURAL_HISTORY_STORAGE_KEY,
      options.history?.neural?.pageKey ?? DEFAULT_HISTORY_PAGE_KEY,
      {
        storage: neuralHistoryStorage,
        maxSequenceLength: options.history?.neural?.maxSequenceLength,
        embeddingDim: options.history?.neural?.embeddingDim,
        gruUnits: options.history?.neural?.gruUnits,
        learningRate: options.history?.neural?.learningRate,
        trainingStepsPerClick: options.history?.neural?.trainingStepsPerClick,
        warmupMinObservations: options.history?.neural?.warmupMinObservations,
        hybridHistoryWeightMax: options.history?.neural?.hybridHistoryWeightMax,
        maxTargetCount: options.history?.neural?.maxTargetCount,
      },
    );

    this.candidateCount = Math.max(1, options.candidateCount ?? CANDIDATE_COUNT);
    this.hybrid = options.hybrid;
    this.alarmMinConfidence = Math.max(0, options.alarmMinConfidence ?? 0);
    this.sampleWindowMs = options.behavior?.sampleWindowMs ?? SAMPLE_WINDOW_MS;
    this.predictionIntervalMs =
      options.behavior?.predictionIntervalMs ?? PREDICTION_INTERVAL_MS;
    this.clickPredictionLeadMs =
      options.behavior?.clickPredictionLeadMs ?? CLICK_PREDICTION_LEAD_MS;
    this.kinematicGate = resolveKinematicIntentGateConfig(
      options.behavior?.kinematicGate,
    );
    this.callbacks = {
      onPrediction: options.onPrediction,
      onMetricsChange: options.onMetricsChange,
    };
    this.staticActions = options.actions ?? {};

    this.state = {
      running: false,
      strategy,
      prediction: createEmptyPredictionSnapshot(strategy),
      metrics: createEmptyPredictorRuntimeMetrics(),
      alarmState: this.alarmPolicy.getState(),
      alarmStats: this.alarmPolicy.getStats(),
      historyLastTargetId: null,
    };

    void this.loadHistory();

    if (autoStart) {
      this.start();
    }
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = () => this.state;

  getLayout = (): TargetLayout[] => this.targetRegistry.getLayout();

  getRecentEvents = (windowMs?: number, endTimeMs?: number) =>
    this.behaviorTracker.getRecentEvents(windowMs ?? this.sampleWindowMs, endTimeMs);

  setTargetNode = (targetId: ActionId, node: TargetNode | null) => {
    this.targetRegistry.setTargetNode(targetId, node);
  };

  setStrategy = (nextStrategy: PredictorStrategy) => {
    if (this.state.strategy === nextStrategy) return;

    const nextPrediction = this.buildPrediction({ moveOnly: true, strategy: nextStrategy });
    this.emitPrediction(nextPrediction);
    this.setState({
      strategy: nextStrategy,
      prediction: nextPrediction,
    });
  };

  setActions = (actions?: PredictorActionsConfig<ActionId>) => {
    this.staticActions = actions ?? {};
  };

  setCallbacks = (callbacks: PredictorControllerCallbacks) => {
    this.callbacks = callbacks;
  };

  start = () => {
    if (this.state.running) return;

    this.behaviorTracker.start();
    this.startTicking();
    this.setState({ running: true });
  };

  stop = () => {
    if (!this.state.running) return;

    this.stopTicking();
    this.behaviorTracker.stop();
    this.setState({ running: false });
  };

  clear = () => {
    this.behaviorTracker.clear();
  };

  reset = () => {
    this.behaviorTracker.clear();
    this.alarmPolicy.reset();
    this.clickOutcomes = [];
    this.alarmOutcomes = [];
    Object.keys(this.intentState).forEach((key) => {
      delete this.intentState[key];
    });

    const nextPrediction = createEmptyPredictionSnapshot(this.state.strategy);
    const nextMetrics = createEmptyPredictorRuntimeMetrics();
    this.emitPrediction(nextPrediction);
    this.emitMetrics(nextMetrics);
    this.setState({
      prediction: nextPrediction,
      metrics: nextMetrics,
      alarmState: this.alarmPolicy.getState(),
      alarmStats: this.alarmPolicy.getStats(),
    });
  };

  resetHistory = async () => {
    await Promise.all([this.historyPrior.reset(), this.historyNeural.reset()]);
    const nextPrediction = this.buildPrediction({ moveOnly: true });
    this.emitPrediction(nextPrediction);
    this.setState({
      historyLastTargetId: null,
      prediction: nextPrediction,
    });
  };

  recordAction = (targetId: ActionId): PredictorActionResult => {
    const tClick = Date.now();
    const clickTime = this.eventSource.now();
    const sampleEndMs = Math.max(0, clickTime - this.clickPredictionLeadMs);
    const actionPrediction = this.buildPrediction({
      endTimeMs: sampleEndMs,
      moveOnly: false,
    });

    const alarmResult = this.alarmPolicy.onClick(targetId, tClick);
    const { outcomes, leadMs } = toAlarmOutcomes(targetId, tClick, alarmResult);
    const click: ClickOutcome = {
      t: tClick,
      actualTargetId: targetId,
      predictedTargetId: actionPrediction.predictedTargetId,
      confidence: actionPrediction.confidence,
      isCorrect: Boolean(
        actionPrediction.predictedTargetId &&
          actionPrediction.predictedTargetId === targetId,
      ),
      leadMs,
    };

    this.clickOutcomes = capList([...this.clickOutcomes, click]);
    this.alarmOutcomes = capList([...this.alarmOutcomes, ...outcomes]);

    this.historyPrior.recordClick(targetId);
    this.historyNeural.recordClick(
      targetId,
      actionPrediction.candidateTargetIds,
    );
    this.scheduleHistorySave();

    const nextMetrics: PredictorRuntimeMetrics = {
      ...this.state.metrics,
      click: computeClickMetrics(this.clickOutcomes),
      alarm: computeAlarmMetrics(this.alarmOutcomes),
    };

    this.emitPrediction(actionPrediction);
    this.emitMetrics(nextMetrics);
    this.setState({
      prediction: actionPrediction,
      metrics: nextMetrics,
      alarmState: alarmResult.state,
      alarmStats: alarmResult.stats,
      historyLastTargetId: targetId,
    });

    return {
      prediction: actionPrediction,
      click,
      outcomes,
      metrics: nextMetrics,
    };
  };

  registerAction = (
    targetId: ActionId,
    config: PredictorActionConfig<ActionId>,
  ) => {
    this.registeredActions[targetId] = config;
    return () => this.unregisterAction(targetId);
  };

  unregisterAction = (targetId: ActionId) => {
    delete this.registeredActions[targetId];
    delete this.intentState[targetId];
  };

  getActionState = (targetId: ActionId): PredictorActionState<ActionId> => ({
    targetId,
    isPredicted: this.state.prediction.predictedTargetId === targetId,
    confidence:
      this.state.prediction.predictedTargetId === targetId
        ? this.state.prediction.confidence
        : null,
  });

  destroy = () => {
    this.stopTicking();
    this.behaviorTracker.destroy();
    this.targetRegistry.destroy();
    this.historyNeural.destroy();
    if (this.historySaveTimer) {
      globalThis.clearTimeout(this.historySaveTimer);
      this.historySaveTimer = null;
    }
    this.listeners.clear();
  };

  private async loadHistory() {
    await Promise.all([this.historyPrior.load(), this.historyNeural.load()]);
    const nextPrediction = this.buildPrediction({ moveOnly: true });
    this.setState({
      historyLastTargetId:
        this.historyNeural.getLastTargetId() ?? this.historyPrior.getLastTargetId(),
      prediction: nextPrediction,
    });
  }

  private startTicking() {
    if (this.tickTimer) return;

    this.behaviorTracker.start();
    this.tickTimer = globalThis.setInterval(() => {
      const now = Date.now();
      const moveEventCount = this.behaviorTracker
        .getRecentEvents(this.sampleWindowMs)
        .filter((event) => event.type === 'move').length;
      const nextPrediction = this.buildPrediction({ moveOnly: true });
      const effectivePrediction = this.resolveHeldPrediction(
        nextPrediction,
        moveEventCount,
        now,
      );
      const canArmAlarm =
        Boolean(effectivePrediction.predictedTargetId) &&
        (effectivePrediction.confidence ?? 0) >= this.alarmMinConfidence;
      const tickResult = this.alarmPolicy.updateTick({
        targetId: canArmAlarm ? effectivePrediction.predictedTargetId : null,
        confidence: effectivePrediction.confidence,
        t: now,
      });
      if (tickResult.expiredAlarm) {
        this.alarmOutcomes = capList([
          ...this.alarmOutcomes,
          toExpiredAlarmOutcome(tickResult.expiredAlarm),
        ]);
      }
      const nextMetrics: PredictorRuntimeMetrics = {
        ...this.state.metrics,
        ticks: this.state.metrics.ticks + 1,
        alarm: tickResult.expiredAlarm
          ? computeAlarmMetrics(this.alarmOutcomes)
          : this.state.metrics.alarm,
        history: updateHistoryMetrics(
          this.state.metrics,
          this.state.strategy,
          effectivePrediction,
        ),
      };

      this.emitPrediction(effectivePrediction);
      this.emitMetrics(nextMetrics);
      this.setState({
        prediction: effectivePrediction,
        metrics: nextMetrics,
        alarmState: tickResult.state,
        alarmStats: tickResult.stats,
      });
      this.fireIntents(effectivePrediction);
    }, this.predictionIntervalMs);
  }

  private stopTicking() {
    if (!this.tickTimer) return;

    globalThis.clearInterval(this.tickTimer);
    this.tickTimer = null;
  }

  private scheduleHistorySave() {
    if (this.historySaveTimer) {
      globalThis.clearTimeout(this.historySaveTimer);
    }

    this.historySaveTimer = globalThis.setTimeout(() => {
      void Promise.all([this.historyPrior.save(), this.historyNeural.save()]);
      this.historySaveTimer = null;
    }, HISTORY_SAVE_DEBOUNCE_MS);
  }

  private buildPrediction(params?: {
    endTimeMs?: number;
    moveOnly?: boolean;
    strategy?: PredictorStrategy;
  }) {
    const layouts = this.targetRegistry.getLayout();
    const fallbackCandidateIds = layouts.map((layout) => layout.id);
    const strategy = params?.strategy ?? this.state.strategy;

    if (!fallbackCandidateIds.length) {
      return createEmptyPredictionSnapshot(strategy);
    }

    const trackedEvents = this.behaviorTracker.getRecentEvents(
      this.sampleWindowMs,
      params?.endTimeMs,
    );
    const predictionEvents = params?.moveOnly
      ? trackedEvents.filter((event) => event.type === 'move')
      : trackedEvents;
    const featurePack = predictionEvents.length
      ? buildFeaturePack(
          predictionEvents,
          layouts,
          Math.min(this.candidateCount, fallbackCandidateIds.length),
        )
      : null;

    return resolvePredictorSnapshot({
      strategy,
      featurePack,
      fallbackCandidateIds,
      historyPrior: this.historyPrior,
      historyNeural: this.historyNeural,
      hybrid: this.hybrid,
    });
  }

  private fireIntents(prediction: PredictionSnapshot) {
    const mergedActions = {
      ...this.staticActions,
      ...this.registeredActions,
    };

    (
      Object.entries(mergedActions) as Array<
        [ActionId, PredictorActionConfig<ActionId>]
      >
    ).forEach(([targetId, config]) => {
      const isPredicted = prediction.predictedTargetId === targetId;
      const confidence = isPredicted ? prediction.confidence ?? 0 : 0;
      const minConfidence = config.minConfidence ?? 0.7;
      const shouldFireIntent = isPredicted && confidence >= minConfidence;
      const wasActive = this.intentState[targetId] ?? false;

      if (shouldFireIntent && !wasActive && config.onIntent) {
        if (this.isIntentAllowedByKinematics(targetId, prediction)) {
          config.onIntent({
            targetId,
            prediction,
            confidence,
            strategy: this.state.strategy,
          });
        } else {
          this.incrementIntentGatedOff();
        }
      }

      this.intentState[targetId] = shouldFireIntent;
    });
  }

  private isIntentAllowedByKinematics(
    targetId: ActionId,
    prediction: PredictionSnapshot,
  ) {
    if (!this.kinematicGate.enabled) {
      return true;
    }

    if (!shouldApplyKinematicGate(prediction.source)) {
      return true;
    }

    const targetLayout = this.targetRegistry.getLayout().find((layout) => layout.id === targetId);
    const recentEvents = this.behaviorTracker.getRecentEvents(
      Math.min(this.sampleWindowMs, this.kinematicGate.windowMs),
    );
    return assessKinematicIntent(recentEvents, targetLayout, this.kinematicGate).allowed;
  }

  private incrementIntentGatedOff() {
    const nextMetrics: PredictorRuntimeMetrics = {
      ...this.state.metrics,
      intent: {
        gatedOff: this.state.metrics.intent.gatedOff + 1,
      },
    };

    this.emitMetrics(nextMetrics);
    this.setState({ metrics: nextMetrics });
  }

  private emitPrediction(prediction: PredictionSnapshot) {
    this.callbacks.onPrediction?.(prediction);
  }

  private emitMetrics(metrics: PredictorRuntimeMetrics) {
    this.callbacks.onMetricsChange?.(metrics);
  }

  private resolveHeldPrediction(
    nextPrediction: PredictionSnapshot,
    moveEventCount: number,
    now: number,
  ) {
    const isConfident =
      Boolean(nextPrediction.predictedTargetId) &&
      (nextPrediction.confidence ?? 0) >= this.alarmMinConfidence;

    if (isConfident) {
      this.heldPrediction = {
        prediction: nextPrediction,
        expiresAt: now + this.earlySignalHoldMs,
      };
      return nextPrediction;
    }

    if (moveEventCount > 0) {
      this.heldPrediction = null;
      return nextPrediction;
    }

    if (this.heldPrediction && now <= this.heldPrediction.expiresAt) {
      return this.heldPrediction.prediction;
    }

    this.heldPrediction = null;
    return nextPrediction;
  }

  private setState(nextState: Partial<PredictorControllerState>) {
    this.state = {
      ...this.state,
      ...nextState,
    };
    this.listeners.forEach((listener) => listener());
  }
}




