import {
  CANDIDATE_COUNT,
  CLICK_PREDICTION_LEAD_MS,
  EARLY_SIGNAL_HOLD_MS,
  MOVE_THROTTLE_MS,
  PREDICTION_INTERVAL_MS,
  SAMPLE_WINDOW_MS,
} from '../shared/constants';
import {
  computeAlarmMetrics,
  computeClickMetrics,
  createEmptyPredictorRuntimeMetrics,
  type ClickOutcome,
  type PredictorRuntimeMetrics,
} from '../metrics/predictionMetrics';
import { buildFeaturePack } from '../features';
import type {
  AlarmOutcome,
  HeuristicScoringWeights,
  HeuristicStrategyOptions,
  HybridStrategyOptions,
  PredictionSnapshot,
  PredictorStrategy,
  TargetLayout,
} from '../types';
import {
  AlarmPolicy,
  type AlarmStateSnapshot,
  type AlarmStats,
} from './alarmPolicy';
import {
  buildEmptyPredictionSnapshot,
  runPredictionPipeline,
} from './predictionPipeline';
import {
  evaluateIntentGate,
  resolveIntentGateConfig,
  shouldUseIntentGate,
  type IntentGateConfig,
} from './intentGate';
import {
  NeuralHistoryModel,
  type NeuralHistoryTrainingPoint,
  type NeuralHistoryModelOptions,
} from '../strategies/historyNeural';
import type { KeyValueStorage } from '../storage';
import { BehaviorTracker } from '../input/behaviorTracker';
import { createBrowserStorage } from '../storage/browserStorage';
import { TargetRegistry, type TargetNode } from '../input/targetRegistry';
import {
  createWindowEventAdapter,
  type EventSourceAdapter,
} from '../input/windowEventAdapter';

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
  clickTime: number,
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
          tClick: clickTime,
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
        tClick: clickTime,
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
  prediction.strategy === 'hybrid-neural' &&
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
  historyTrainingEnabled: boolean;
  historyTrainingTelemetry: NeuralHistoryTrainingPoint[];
};

export type PredictorControllerOptions<ActionId extends string = string> = {
  strategy?: PredictorStrategy;
  autoStart?: boolean;
  alarmMinConfidence?: number;
  candidateCount?: number;
  hybrid?: HybridStrategyOptions;
  actions?: PredictorActionsConfig<ActionId>;
  history?: Omit<NeuralHistoryModelOptions, 'storage'> & {
    storageKey?: string;
    storage?: KeyValueStorage;
    trainingEnabled?: boolean;
  };
  behavior?: {
    eventSource?: EventSourceAdapter;
    throttleMs?: number;
    sampleWindowMs?: number;
    predictionIntervalMs?: number;
    clickPredictionLeadMs?: number;
    heuristicWeights?: HeuristicScoringWeights;
    earlySignalKinematicFilter?: boolean;
    kinematicGate?: IntentGateConfig;
  };
} & PredictorControllerCallbacks;

export class PredictorController<ActionId extends string = string> {
  private readonly listeners = new Set<() => void>();
  private readonly eventSource: EventSourceAdapter;
  private readonly behaviorTracker: BehaviorTracker;
  private readonly targetRegistry: TargetRegistry;
  private readonly alarmPolicy = new AlarmPolicy();
  private readonly historyNeural: NeuralHistoryModel;

  private readonly candidateCount: number;
  private readonly hybrid?: HybridStrategyOptions;
  private readonly heuristic?: HeuristicStrategyOptions;
  private readonly alarmMinConfidence: number;
  private readonly earlySignalHoldMs = EARLY_SIGNAL_HOLD_MS;
  private readonly sampleWindowMs: number;
  private readonly predictionIntervalMs: number;
  private readonly clickPredictionLeadMs: number;
  private readonly earlySignalKinematicFilter: boolean;
  private readonly intentGate: Required<IntentGateConfig>;

  private callbacks: PredictorControllerCallbacks;
  private staticActions: PredictorActionsConfig<ActionId>;
  private historyTrainingEnabled: boolean;
  private readonly registeredActions: PredictorActionsConfig<ActionId> = {};
  private readonly intentState: Record<string, boolean> = {};

  private clickOutcomes: ClickOutcome[] = [];
  private alarmOutcomes: AlarmOutcome[] = [];
  private historySaveTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  private tickTimer: ReturnType<typeof globalThis.setInterval> | null = null;
  private heldPrediction: HeldPrediction | null = null;
  private historyTrainingPromise: Promise<void> = Promise.resolve();

  private state: PredictorControllerState;

  constructor(options: PredictorControllerOptions<ActionId> = {}) {
    const strategy = options.strategy ?? 'hybrid-neural';
    const autoStart = options.autoStart ?? true;
    const behavior = options.behavior;
    const history = options.history;
    const historyStorage = history?.storage ?? createBrowserStorage();

    this.eventSource = behavior?.eventSource ?? createWindowEventAdapter();
    this.targetRegistry = new TargetRegistry();
    this.behaviorTracker = new BehaviorTracker({
      throttleMs: behavior?.throttleMs ?? MOVE_THROTTLE_MS,
      eventSource: this.eventSource,
    });
    this.historyNeural = new NeuralHistoryModel(
      history?.storageKey ?? DEFAULT_NEURAL_HISTORY_STORAGE_KEY,
      {
        storage: historyStorage,
        maxSequenceLength: history?.maxSequenceLength,
        embeddingDim: history?.embeddingDim,
        gruUnits: history?.gruUnits,
        learningRate: history?.learningRate,
        trainingStepsPerClick: history?.trainingStepsPerClick,
        warmupMinObservations: history?.warmupMinObservations,
        hybridHistoryWeightMax: history?.hybridHistoryWeightMax,
        maxTargetCount: history?.maxTargetCount,
      },
    );

    this.candidateCount = Math.max(1, options.candidateCount ?? CANDIDATE_COUNT);
    this.hybrid = options.hybrid;
    this.heuristic = behavior?.heuristicWeights
      ? { weights: behavior.heuristicWeights }
      : undefined;
    this.alarmMinConfidence = Math.max(0, options.alarmMinConfidence ?? 0);
    this.sampleWindowMs = behavior?.sampleWindowMs ?? SAMPLE_WINDOW_MS;
    this.predictionIntervalMs = behavior?.predictionIntervalMs ?? PREDICTION_INTERVAL_MS;
    this.clickPredictionLeadMs = behavior?.clickPredictionLeadMs ?? CLICK_PREDICTION_LEAD_MS;
    this.earlySignalKinematicFilter = behavior?.earlySignalKinematicFilter ?? true;
    this.intentGate = resolveIntentGateConfig(behavior?.kinematicGate);
    this.callbacks = {
      onPrediction: options.onPrediction,
      onMetricsChange: options.onMetricsChange,
    };
    this.staticActions = options.actions ?? {};
    this.historyTrainingEnabled = history?.trainingEnabled ?? true;

    this.state = {
      running: false,
      strategy,
      prediction: buildEmptyPredictionSnapshot(strategy),
      metrics: createEmptyPredictorRuntimeMetrics(),
      alarmState: this.alarmPolicy.getState(),
      alarmStats: this.alarmPolicy.getStats(),
      historyLastTargetId: null,
      historyTrainingEnabled: this.historyTrainingEnabled,
      historyTrainingTelemetry: [],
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

  waitForHistoryTraining = () => this.historyTrainingPromise;

  setTargetNode = (targetId: ActionId, node: TargetNode | null) => {
    this.targetRegistry.setTargetNode(targetId, node);
  };

  setStrategy = (nextStrategy: PredictorStrategy) => {
    if (this.state.strategy === nextStrategy) return;

    const nextPrediction = this.buildPredictionSnapshot({
      moveOnly: true,
      strategy: nextStrategy,
    });
    this.emitPrediction(nextPrediction);
    this.setState({
      strategy: nextStrategy,
      prediction: nextPrediction,
    });
  };

  setActions = (actions?: PredictorActionsConfig<ActionId>) => {
    this.staticActions = actions ?? {};
  };

  setHistoryTrainingEnabled = (enabled: boolean) => {
    if (this.historyTrainingEnabled === enabled) return;

    this.historyTrainingEnabled = enabled;
    this.setState({ historyTrainingEnabled: enabled });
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
    this.clearIntentState();

    const nextPrediction = buildEmptyPredictionSnapshot(this.state.strategy);
    const nextMetrics = createEmptyPredictorRuntimeMetrics();
    this.commitPrediction(nextPrediction, nextMetrics, {
      alarmState: this.alarmPolicy.getState(),
      alarmStats: this.alarmPolicy.getStats(),
    });
  };

  resetHistory = async () => {
    await this.historyNeural.reset();
    const nextPrediction = this.buildPredictionSnapshot({ moveOnly: true });
    this.emitPrediction(nextPrediction);
    this.setState({
      historyLastTargetId: null,
      prediction: nextPrediction,
      historyTrainingTelemetry: this.historyNeural.getTrainingTelemetry(),
    });
  };

  warmupHistory = (targetIds: ActionId[]): Promise<void> => {
    if (!this.historyTrainingEnabled || !targetIds.length) {
      return this.historyTrainingPromise;
    }

    this.historyTrainingPromise = this.historyTrainingPromise
      .then(async () => {
        for (const targetId of targetIds) {
          await this.historyNeural.recordClick(targetId);
        }

        this.scheduleHistorySave();
        const nextPrediction = this.buildPredictionSnapshot({ moveOnly: true });
        this.emitPrediction(nextPrediction);
        this.setState({
          historyLastTargetId: this.historyNeural.getLastTargetId(),
          historyTrainingTelemetry: this.historyNeural.getTrainingTelemetry(),
          prediction: nextPrediction,
        });
      })
      .catch((error) => {
        console.warn('Failed to warm up neural history model', error);
      });

    return this.historyTrainingPromise;
  };

  recordAction = (targetId: ActionId): PredictorActionResult => {
    const clickTime = Date.now();
    const trackerTime = this.eventSource.now();
    const sampleEndMs = Math.max(0, trackerTime - this.clickPredictionLeadMs);
    const actionPrediction = this.buildPredictionSnapshot({
      endTimeMs: sampleEndMs,
      moveOnly: false,
    });

    const alarmResult = this.alarmPolicy.onClick(targetId, clickTime);
    const { outcomes, leadMs } = toAlarmOutcomes(targetId, clickTime, alarmResult);
    const click: ClickOutcome = {
      t: clickTime,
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

    if (this.historyTrainingEnabled) {
      this.historyTrainingPromise = this.historyTrainingPromise
        .then(() =>
          this.historyNeural.recordClick(
            targetId,
            actionPrediction.candidateTargetIds,
          ),
        )
        .then(() => {
          this.scheduleHistorySave();
          const nextPrediction = this.buildPredictionSnapshot({ moveOnly: true });
          this.emitPrediction(nextPrediction);
          this.setState({
            historyLastTargetId: this.historyNeural.getLastTargetId(),
            historyTrainingTelemetry: this.historyNeural.getTrainingTelemetry(),
            prediction: nextPrediction,
          });
        })
        .catch((error) => {
          console.warn('Failed to train neural history model', error);
        });
    }

    const nextMetrics: PredictorRuntimeMetrics = {
      ...this.state.metrics,
      click: computeClickMetrics(this.clickOutcomes),
      alarm: computeAlarmMetrics(this.alarmOutcomes),
    };

    this.commitPrediction(actionPrediction, nextMetrics, {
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
    this.clearHistorySaveTimer();
    this.listeners.clear();
  };

  private async loadHistory() {
    await this.historyNeural.load();
    const nextPrediction = this.buildPredictionSnapshot({ moveOnly: true });
    this.setState({
      historyLastTargetId: this.historyNeural.getLastTargetId(),
      prediction: nextPrediction,
      historyTrainingTelemetry: this.historyNeural.getTrainingTelemetry(),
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
      const nextPrediction = this.buildPredictionSnapshot({ moveOnly: true });
      const effectivePrediction = this.resolveHeldPrediction(
        nextPrediction,
        moveEventCount,
        now,
      );
      const canArmAlarm = this.canUseEarlySignal(
        effectivePrediction,
        this.alarmMinConfidence,
      );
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

      this.commitPrediction(effectivePrediction, nextMetrics, {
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
    this.clearHistorySaveTimer();

    this.historySaveTimer = globalThis.setTimeout(() => {
      void this.historyNeural.save();
      this.historySaveTimer = null;
    }, HISTORY_SAVE_DEBOUNCE_MS);
  }

  private clearHistorySaveTimer() {
    if (!this.historySaveTimer) return;

    globalThis.clearTimeout(this.historySaveTimer);
    this.historySaveTimer = null;
  }

  private buildPredictionSnapshot(params?: {
    endTimeMs?: number;
    moveOnly?: boolean;
    strategy?: PredictorStrategy;
  }) {
    const layouts = this.targetRegistry.getLayout();
    const fallbackCandidateIds = layouts.map((layout) => layout.id);
    const strategy = params?.strategy ?? this.state.strategy;

    if (!fallbackCandidateIds.length) {
      return buildEmptyPredictionSnapshot(strategy);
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

    return runPredictionPipeline({
      strategy,
      featurePack,
      fallbackCandidateIds,
      historyNeural: this.historyNeural,
      hybrid: this.hybrid,
      heuristic: this.heuristic,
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
      const shouldFireIntent =
        isPredicted && this.canUseEarlySignal(prediction, minConfidence);
      const wasActive = this.intentState[targetId] ?? false;

      if (shouldFireIntent && !wasActive && config.onIntent) {
        if (this.isIntentAllowed(targetId, prediction)) {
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

  private isIntentAllowed(
    targetId: ActionId,
    prediction: PredictionSnapshot,
  ) {
    if (!this.intentGate.enabled) {
      return true;
    }

    if (!shouldUseIntentGate(prediction.source)) {
      return true;
    }

    const targetLayout = this.targetRegistry
      .getLayout()
      .find((layout) => layout.id === targetId);
    const recentEvents = this.behaviorTracker.getRecentEvents(
      Math.min(this.sampleWindowMs, this.intentGate.windowMs),
    );

    return evaluateIntentGate(recentEvents, targetLayout, this.intentGate).allowed;
  }

  private canUseEarlySignal(
    prediction: PredictionSnapshot,
    minConfidence: number,
  ) {
    if (
      !prediction.predictedTargetId ||
      (prediction.confidence ?? 0) < minConfidence
    ) {
      return false;
    }

    if (!shouldUseIntentGate(prediction.source)) {
      return prediction.source === 'history-neural';
    }

    if (!this.earlySignalKinematicFilter) {
      return true;
    }

    return Boolean(
      prediction.mouse.predictedTargetId &&
        prediction.predictedTargetId === prediction.mouse.predictedTargetId &&
        prediction.mouse.hasReliableMotion &&
        prediction.mouse.isMoving &&
        prediction.mouse.hasClearWinner,
    );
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

  private clearIntentState() {
    Object.keys(this.intentState).forEach((key) => {
      delete this.intentState[key];
    });
  }

  private commitPrediction(
    prediction: PredictionSnapshot,
    metrics: PredictorRuntimeMetrics,
    nextState: Partial<PredictorControllerState> = {},
  ) {
    this.emitPrediction(prediction);
    this.emitMetrics(metrics);
    this.setState({ prediction, metrics, ...nextState });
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
      this.canUseEarlySignal(nextPrediction, this.alarmMinConfidence);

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
