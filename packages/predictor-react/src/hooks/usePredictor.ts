import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  AlarmPolicy,
  CANDIDATE_COUNT,
  CLICK_PREDICTION_LEAD_MS,
  MOVE_THROTTLE_MS,
  PREDICTION_INTERVAL_MS,
  SAMPLE_WINDOW_MS,
  buildFeaturePack,
  computeAlarmMetrics,
  computeClickMetrics,
  createEmptyPredictionSnapshot,
  createEmptyPredictorRuntimeMetrics,
  HistoryPrior,
  resolvePredictorSnapshot,
  type AlarmStateSnapshot,
  type AlarmStats,
  type ClickOutcome,
  type HybridStrategyOptions,
  type KeyValueStorage,
  type Phase2Result,
  type PredictionSnapshot,
  type PredictorRuntimeMetrics,
  type PredictorStrategy,
  type TargetLayout,
} from '@diplom/predictor-core';
import { createBrowserStorage } from '../adapters/browserStorage';
import {
  createWindowEventAdapter,
  type EventSourceAdapter,
} from '../adapters/windowEventAdapter';
import { useBehaviorTracker } from './useBehaviorTracker';
import { useTargetsLayout } from './useTargetsLayout';

const DEFAULT_HISTORY_STORAGE_KEY = 'predictor-history';
const DEFAULT_HISTORY_PAGE_KEY = 'default';
const DEFAULT_HISTORY_DECAY = 0.985;
const DEFAULT_HISTORY_MAX_TARGETS = 50;
const HISTORY_SAVE_DEBOUNCE_MS = 1000;
const MAX_DIAGNOSTIC_ITEMS = 500;

const capList = <T,>(items: T[], limit = MAX_DIAGNOSTIC_ITEMS) =>
  items.length > limit ? items.slice(items.length - limit) : items;

const toAlarmOutcomes = (
  targetId: string,
  tClick: number,
  result: ReturnType<AlarmPolicy['onClick']>,
): { outcomes: Phase2Result[]; leadMs: number | null } => {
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
        } as Phase2Result;
      }

      if (outcome.type === 'FP') {
        return {
          type: 'FP',
          tAlarm: outcome.alarm.firedAt,
          tClick: outcome.tClick,
          predictedTargetId: outcome.alarm.targetId,
          confidence: outcome.alarm.confidence,
        } as Phase2Result;
      }

      return {
        type: 'FN',
        tClick,
        actualTargetId: targetId,
      } as Phase2Result;
    }),
    leadMs,
  };
};

const isHistoryOverride = (prediction: PredictionSnapshot) =>
  prediction.strategy === 'hybrid' &&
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
  const totalTicks =
    metrics.history.totalTicks + (strategy === 'mouse' ? 0 : 1);
  const overrides = metrics.history.overrides + (isHistoryOverride(prediction) ? 1 : 0);

  return {
    overrides,
    totalTicks,
    overrideRate: totalTicks > 0 ? overrides / totalTicks : 0,
  };
};

export type PredictorActionResult = {
  prediction: PredictionSnapshot;
  click: ClickOutcome;
  outcomes: Phase2Result[];
  metrics: PredictorRuntimeMetrics;
};

export type PredictorIntentContext = {
  targetId: string;
  prediction: PredictionSnapshot;
  confidence: number;
  strategy: PredictorStrategy;
};

export type PredictorActionConfig<ActionId extends string = string> = {
  minConfidence?: number;
  onIntent?: (context: PredictorIntentContext & { targetId: ActionId }) => void;
};

export type PredictorActionsConfig<ActionId extends string = string> = Partial<
  Record<ActionId, PredictorActionConfig<ActionId>>
>;

export type PredictorActionState<ActionId extends string = string> = {
  targetId: ActionId;
  isPredicted: boolean;
  confidence: number | null;
};

export type PredictorActionsApi<ActionId extends string = string> = {
  ref: (targetId: ActionId) => (node: HTMLElement | null) => void;
  state: (targetId: ActionId) => PredictorActionState<ActionId>;
  trigger: (targetId: ActionId) => PredictorActionResult;
  commit: <Args extends unknown[]>(
    targetId: ActionId,
    action?: (...args: Args) => void,
  ) => (...args: Args) => PredictorActionResult;
  register: (
    targetId: ActionId,
    config: PredictorActionConfig<ActionId>,
  ) => () => void;
  unregister: (targetId: ActionId) => void;
};

export type PredictorHandle<ActionId extends string = string> = {
  running: boolean;
  strategy: PredictorStrategy;
  setStrategy: (nextStrategy: PredictorStrategy) => void;
  start: () => void;
  stop: () => void;
  clear: () => void;
  reset: () => void;
  resetHistory: () => Promise<void>;
  registerTargetRef: (targetId: ActionId) => (node: HTMLElement | null) => void;
  getLayout: () => TargetLayout[];
  prediction: PredictionSnapshot;
  metrics: PredictorRuntimeMetrics;
  alarmState: AlarmStateSnapshot;
  alarmStats: AlarmStats;
  historyLastTargetId: string | null;
  recordAction: (targetId: ActionId) => PredictorActionResult;
  handleChoice: (targetId: ActionId) => PredictorActionResult;
  actions: PredictorActionsApi<ActionId>;
};

export type UsePredictorOptions<ActionId extends string = string> = {
  strategy?: PredictorStrategy;
  autoStart?: boolean;
  candidateCount?: number;
  hybrid?: HybridStrategyOptions;
  actions?: PredictorActionsConfig<ActionId>;
  history?: {
    storageKey?: string;
    pageKey?: string;
    decay?: number;
    maxTargets?: number;
    storage?: KeyValueStorage;
  };
  behavior?: {
    eventSource?: EventSourceAdapter;
    throttleMs?: number;
    sampleWindowMs?: number;
    predictionIntervalMs?: number;
    clickPredictionLeadMs?: number;
  };
  onPrediction?: (prediction: PredictionSnapshot) => void;
  onMetricsChange?: (metrics: PredictorRuntimeMetrics) => void;
};

export const usePredictor = <ActionId extends string = string>({
  strategy: strategyProp = 'hybrid',
  autoStart = true,
  candidateCount: candidateCountProp = CANDIDATE_COUNT,
  hybrid,
  actions,
  history,
  behavior,
  onPrediction,
  onMetricsChange,
}: UsePredictorOptions<ActionId> = {}): PredictorHandle<ActionId> => {
  const [strategy, setStrategy] = useState<PredictorStrategy>(strategyProp);
  const [running, setRunning] = useState(autoStart);

  const defaultEventSource = useMemo(() => createWindowEventAdapter(), []);
  const defaultStorage = useMemo(() => createBrowserStorage(), []);
  const resolvedEventSource = behavior?.eventSource ?? defaultEventSource;
  const resolvedHistoryStorage = history?.storage ?? defaultStorage;

  const throttleMs = behavior?.throttleMs ?? MOVE_THROTTLE_MS;
  const sampleWindowMs = behavior?.sampleWindowMs ?? SAMPLE_WINDOW_MS;
  const predictionIntervalMs =
    behavior?.predictionIntervalMs ?? PREDICTION_INTERVAL_MS;
  const clickPredictionLeadMs =
    behavior?.clickPredictionLeadMs ?? CLICK_PREDICTION_LEAD_MS;
  const candidateCount = Math.max(1, candidateCountProp);

  const { registerTargetRef, getLayout } = useTargetsLayout();
  const behaviorTracker = useBehaviorTracker({
    throttleMs,
    eventSource: resolvedEventSource,
  });
  const alarmPolicy = useMemo(() => new AlarmPolicy(), []);
  const historyPrior = useMemo(
    () =>
      new HistoryPrior(
        history?.storageKey ?? DEFAULT_HISTORY_STORAGE_KEY,
        history?.pageKey ?? DEFAULT_HISTORY_PAGE_KEY,
        {
          decay: history?.decay ?? DEFAULT_HISTORY_DECAY,
          maxTargets: history?.maxTargets ?? DEFAULT_HISTORY_MAX_TARGETS,
          storage: resolvedHistoryStorage,
        },
      ),
    [
      history?.decay,
      history?.maxTargets,
      history?.pageKey,
      history?.storageKey,
      resolvedHistoryStorage,
    ],
  );

  const [prediction, setPrediction] = useState<PredictionSnapshot>(() =>
    createEmptyPredictionSnapshot(strategyProp),
  );
  const [metrics, setMetrics] = useState<PredictorRuntimeMetrics>(() =>
    createEmptyPredictorRuntimeMetrics(),
  );
  const [alarmState, setAlarmState] = useState<AlarmStateSnapshot>(() =>
    alarmPolicy.getState(),
  );
  const [alarmStats, setAlarmStats] = useState<AlarmStats>(() => alarmPolicy.getStats());
  const [historyLastTargetId, setHistoryLastTargetId] = useState<string | null>(null);

  const metricsRef = useRef(metrics);
  const clickOutcomesRef = useRef<ClickOutcome[]>([]);
  const alarmOutcomesRef = useRef<Phase2Result[]>([]);
  const historySaveTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const staticActionsRef = useRef<PredictorActionsConfig<ActionId>>(actions ?? {});
  const registeredActionsRef = useRef<PredictorActionsConfig<ActionId>>({});
  const intentStateRef = useRef<Record<string, boolean>>({});

  staticActionsRef.current = actions ?? {};

  const pushPrediction = useCallback(
    (nextPrediction: PredictionSnapshot) => {
      onPrediction?.(nextPrediction);
      setPrediction(nextPrediction);
    },
    [onPrediction],
  );

  const pushMetrics = useCallback(
    (nextMetrics: PredictorRuntimeMetrics) => {
      metricsRef.current = nextMetrics;
      onMetricsChange?.(nextMetrics);
      setMetrics(nextMetrics);
    },
    [onMetricsChange],
  );

  const resetAlarmState = useCallback(() => {
    setAlarmState(alarmPolicy.getState());
    setAlarmStats(alarmPolicy.getStats());
  }, [alarmPolicy]);

  const scheduleHistorySave = useCallback(() => {
    if (historySaveTimerRef.current) {
      globalThis.clearTimeout(historySaveTimerRef.current);
    }

    historySaveTimerRef.current = globalThis.setTimeout(() => {
      void historyPrior.save();
      historySaveTimerRef.current = null;
    }, HISTORY_SAVE_DEBOUNCE_MS);
  }, [historyPrior]);

  const buildPrediction = useCallback(
    (params?: { endTimeMs?: number; moveOnly?: boolean }) => {
      const layouts = getLayout();
      const fallbackCandidateIds = layouts.map((layout) => layout.id);
      if (!fallbackCandidateIds.length) {
        return createEmptyPredictionSnapshot(strategy);
      }

      const trackedEvents = behaviorTracker.getRecentEvents(
        sampleWindowMs,
        params?.endTimeMs,
      );
      const predictionEvents = params?.moveOnly
        ? trackedEvents.filter((event) => event.type === 'move')
        : trackedEvents;
      const featurePack = predictionEvents.length
        ? buildFeaturePack(
            predictionEvents,
            layouts,
            Math.min(candidateCount, fallbackCandidateIds.length),
          )
        : null;

      return resolvePredictorSnapshot({
        strategy,
        featurePack,
        fallbackCandidateIds,
        historyPrior,
        hybrid,
      });
    },
    [
      behaviorTracker,
      candidateCount,
      getLayout,
      historyPrior,
      hybrid,
      sampleWindowMs,
      strategy,
    ],
  );

  useEffect(() => {
    setStrategy(strategyProp);
  }, [strategyProp]);

  useEffect(() => {
    setRunning(autoStart);
  }, [autoStart]);

  useEffect(() => {
    let cancelled = false;

    void historyPrior.load().then(() => {
      if (cancelled) return;
      setHistoryLastTargetId(historyPrior.getLastTargetId());
    });

    return () => {
      cancelled = true;
    };
  }, [historyPrior]);

  useEffect(
    () => () => {
      if (historySaveTimerRef.current) {
        globalThis.clearTimeout(historySaveTimerRef.current);
        historySaveTimerRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    if (!running) {
      behaviorTracker.stop();
      return undefined;
    }

    behaviorTracker.start();
    return () => behaviorTracker.stop();
  }, [behaviorTracker, running]);

  useEffect(() => {
    if (!running) return undefined;

    const id = globalThis.setInterval(() => {
      const now = Date.now();
      const nextPrediction = buildPrediction({ moveOnly: true });
      pushPrediction(nextPrediction);

      const tickResult = alarmPolicy.updateTick({
        targetId: nextPrediction.predictedTargetId,
        confidence: nextPrediction.confidence,
        t: now,
      });
      setAlarmState(tickResult.state);
      setAlarmStats(tickResult.stats);

      pushMetrics({
        ...metricsRef.current,
        ticks: metricsRef.current.ticks + 1,
        history: updateHistoryMetrics(metricsRef.current, strategy, nextPrediction),
      });

      const mergedActions = {
        ...staticActionsRef.current,
        ...registeredActionsRef.current,
      };

      (Object.entries(mergedActions) as Array<[ActionId, PredictorActionConfig<ActionId>]>).forEach(
        ([targetId, config]) => {
        const isPredicted = nextPrediction.predictedTargetId === targetId;
        const confidence = isPredicted ? nextPrediction.confidence ?? 0 : 0;
        const minConfidence = config.minConfidence ?? 0.7;
        const shouldFireIntent = isPredicted && confidence >= minConfidence;
        const wasActive = intentStateRef.current[targetId] ?? false;

        if (shouldFireIntent && !wasActive && config.onIntent) {
          config.onIntent({
            targetId,
            prediction: nextPrediction,
            confidence,
            strategy,
          });
        }

        intentStateRef.current[targetId] = shouldFireIntent;
        },
      );
    }, predictionIntervalMs);

    return () => globalThis.clearInterval(id);
  }, [
    alarmPolicy,
    buildPrediction,
    predictionIntervalMs,
    pushMetrics,
    pushPrediction,
    running,
    strategy,
  ]);

  const start = useCallback(() => {
    setRunning(true);
  }, []);

  const stop = useCallback(() => {
    setRunning(false);
  }, []);

  const clear = useCallback(() => {
    behaviorTracker.clear();
  }, [behaviorTracker]);

  const reset = useCallback(() => {
    behaviorTracker.clear();
    alarmPolicy.reset();
    clickOutcomesRef.current = [];
    alarmOutcomesRef.current = [];
    intentStateRef.current = {};
    pushPrediction(createEmptyPredictionSnapshot(strategy));
    pushMetrics(createEmptyPredictorRuntimeMetrics());
    resetAlarmState();
  }, [alarmPolicy, behaviorTracker, pushMetrics, pushPrediction, resetAlarmState, strategy]);

  const resetHistory = useCallback(async () => {
    await historyPrior.reset();
    setHistoryLastTargetId(null);
  }, [historyPrior]);

  const recordAction = useCallback(
    (targetId: ActionId): PredictorActionResult => {
      const tClick = Date.now();
      const clickTime = resolvedEventSource.now();
      const sampleEndMs = Math.max(0, clickTime - clickPredictionLeadMs);
      const actionPrediction = buildPrediction({
        endTimeMs: sampleEndMs,
        moveOnly: false,
      });

      pushPrediction(actionPrediction);

      const alarmResult = alarmPolicy.onClick(targetId, tClick);
      setAlarmState(alarmResult.state);
      setAlarmStats(alarmResult.stats);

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

      clickOutcomesRef.current = capList([...clickOutcomesRef.current, click]);
      alarmOutcomesRef.current = capList([...alarmOutcomesRef.current, ...outcomes]);

      historyPrior.recordClick(targetId);
      setHistoryLastTargetId(targetId);
      scheduleHistorySave();

      const nextMetrics: PredictorRuntimeMetrics = {
        ...metricsRef.current,
        click: computeClickMetrics(clickOutcomesRef.current),
        alarm: computeAlarmMetrics(alarmOutcomesRef.current),
      };
      pushMetrics(nextMetrics);

      return {
        prediction: actionPrediction,
        click,
        outcomes,
        metrics: nextMetrics,
      };
    },
    [
      alarmPolicy,
      buildPrediction,
      clickPredictionLeadMs,
      historyPrior,
      pushMetrics,
      pushPrediction,
      resolvedEventSource,
      scheduleHistorySave,
    ],
  );

  const setStrategyMode = useCallback((nextStrategy: PredictorStrategy) => {
    setStrategy(nextStrategy);
  }, []);

  const getActionState = useCallback(
    (targetId: ActionId): PredictorActionState<ActionId> => ({
      targetId,
      isPredicted: prediction.predictedTargetId === targetId,
      confidence:
        prediction.predictedTargetId === targetId ? prediction.confidence : null,
    }),
    [prediction],
  );

  const triggerAction = useCallback(
    (targetId: ActionId) => recordAction(targetId),
    [recordAction],
  );

  const commitAction = useCallback(
    <Args extends unknown[]>(targetId: ActionId, action?: (...args: Args) => void) =>
      (...args: Args) => {
        const result = recordAction(targetId);
        action?.(...args);
        return result;
      },
    [recordAction],
  );

  const unregisterAction = useCallback((targetId: ActionId) => {
    delete registeredActionsRef.current[targetId];
    delete intentStateRef.current[targetId];
  }, []);

  const registerAction = useCallback(
    (targetId: ActionId, config: PredictorActionConfig<ActionId>) => {
      registeredActionsRef.current[targetId] = config;
      return () => unregisterAction(targetId);
    },
    [unregisterAction],
  );

  const getActionRef = useCallback(
    (targetId: ActionId) => registerTargetRef(targetId),
    [registerTargetRef],
  );

  return {
    running,
    strategy,
    setStrategy: setStrategyMode,
    start,
    stop,
    clear,
    reset,
    resetHistory,
    registerTargetRef: getActionRef,
    getLayout,
    prediction,
    metrics,
    alarmState,
    alarmStats,
    historyLastTargetId,
    recordAction,
    handleChoice: recordAction,
    actions: {
      ref: getActionRef,
      state: getActionState,
      trigger: triggerAction,
      commit: commitAction,
      register: registerAction,
      unregister: unregisterAction,
    },
  };
};
