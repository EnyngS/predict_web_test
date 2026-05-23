import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';

import {
  PredictorController,
  type AlarmStateSnapshot,
  type AlarmStats,
  type NeuralHistoryTrainingPoint,
  type PredictionSnapshot,
  type PredictorActionConfig as CorePredictorActionConfig,
  type PredictorActionResult as CorePredictorActionResult,
  type PredictorActionState as CorePredictorActionState,
  type PredictorActionsConfig as CorePredictorActionsConfig,
  type PredictorControllerOptions,
  type PredictorRuntimeMetrics,
  type PredictorStrategy,
  type RawEvent,
  type TargetLayout,
} from '@diplom/predictor-core';

export type PredictorActionConfig<ActionId extends string = string> =
  CorePredictorActionConfig<ActionId>;

export type PredictorActionResult = CorePredictorActionResult;

export type PredictorActionState<ActionId extends string = string> =
  CorePredictorActionState<ActionId>;

export type PredictorActionsConfig<ActionId extends string = string> =
  CorePredictorActionsConfig<ActionId>;

export type PredictorIntentContext<ActionId extends string = string> =
  Parameters<NonNullable<PredictorActionConfig<ActionId>['onIntent']>>[0];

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
  warmupHistory: (targetIds: ActionId[]) => Promise<void>;
  registerTargetRef: (targetId: ActionId) => (node: HTMLElement | null) => void;
  getLayout: () => TargetLayout[];
  getRecentEvents: (windowMs?: number, endTimeMs?: number) => RawEvent[];
  prediction: PredictionSnapshot;
  metrics: PredictorRuntimeMetrics;
  alarmState: AlarmStateSnapshot;
  alarmStats: AlarmStats;
  historyLastTargetId: string | null;
  historyTrainingEnabled: boolean;
  setHistoryTrainingEnabled: (enabled: boolean) => void;
  historyTrainingTelemetry: NeuralHistoryTrainingPoint[];
  waitForHistoryTraining: () => Promise<void>;
  recordAction: (targetId: ActionId) => PredictorActionResult;
  handleChoice: (targetId: ActionId) => PredictorActionResult;
  actions: PredictorActionsApi<ActionId>;
};

export type UsePredictorOptions<ActionId extends string = string> =
  PredictorControllerOptions<ActionId>;

export const usePredictor = <ActionId extends string = string>(
  options: UsePredictorOptions<ActionId> = {},
): PredictorHandle<ActionId> => {
  const {
    strategy: strategyProp = 'hybrid-neural',
    autoStart = true,
    actions,
    onPrediction,
    onMetricsChange,
  } = options;

  const controller = useMemo(
    () =>
      new PredictorController<ActionId>({
        ...options,
        strategy: strategyProp,
        autoStart,
      }),
    [
      options.behavior?.clickPredictionLeadMs,
      options.behavior?.eventSource,
      options.behavior?.earlySignalKinematicFilter,
      options.behavior?.kinematicGate?.enabled,
      options.behavior?.kinematicGate?.windowMs,
      options.behavior?.kinematicGate?.minMoveEvents,
      options.behavior?.kinematicGate?.minAlignment,
      options.behavior?.kinematicGate?.minClosing,
      options.behavior?.kinematicGate?.minScore,
      options.behavior?.kinematicGate?.minBallisticSpeed,
      options.behavior?.kinematicGate?.minDecelerationSpeed,
      options.behavior?.kinematicGate?.nearTargetDistance,
      options.behavior?.predictionIntervalMs,
      options.behavior?.sampleWindowMs,
      options.behavior?.throttleMs,
      options.alarmMinConfidence,
      options.candidateCount,
      options.history?.embeddingDim,
      options.history?.gruUnits,
      options.history?.hybridHistoryWeightMax,
      options.history?.learningRate,
      options.history?.maxSequenceLength,
      options.history?.maxTargetCount,
      options.history?.storage,
      options.history?.storageKey,
      options.history?.trainingEnabled,
      options.history?.trainingStepsPerClick,
      options.history?.warmupMinObservations,
      options.hybrid?.historyWeight,
      options.hybrid?.mouseWeight,
    ],
  );

  useEffect(() => () => controller.destroy(), [controller]);

  useEffect(() => {
    controller.setCallbacks({ onPrediction, onMetricsChange });
  }, [controller, onMetricsChange, onPrediction]);

  useEffect(() => {
    controller.setActions(actions);
  }, [actions, controller]);

  useEffect(() => {
    controller.setStrategy(strategyProp);
  }, [controller, strategyProp]);

  useEffect(() => {
    controller.setHistoryTrainingEnabled(options.history?.trainingEnabled ?? true);
  }, [controller, options.history?.trainingEnabled]);

  useEffect(() => {
    if (autoStart) {
      controller.start();
      return;
    }

    controller.stop();
  }, [autoStart, controller]);

  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );

  const refCallbacksRef = useRef(
    new Map<ActionId, (node: HTMLElement | null) => void>(),
  );

  const registerTargetRef = useCallback(
    (targetId: ActionId) => {
      const existing = refCallbacksRef.current.get(targetId);
      if (existing) {
        return existing;
      }

      const callback = (node: HTMLElement | null) => {
        controller.setTargetNode(targetId, node);
      };
      refCallbacksRef.current.set(targetId, callback);
      return callback;
    },
    [controller],
  );

  const commitAction = useCallback(
    <Args extends unknown[]>(targetId: ActionId, action?: (...args: Args) => void) =>
      (...args: Args) => {
        const result = controller.recordAction(targetId);
        action?.(...args);
        return result;
      },
    [controller],
  );

  const actionsApi = useMemo<PredictorActionsApi<ActionId>>(
    () => ({
      ref: registerTargetRef,
      state: (targetId) => controller.getActionState(targetId),
      trigger: (targetId) => controller.recordAction(targetId),
      commit: commitAction,
      register: (targetId, config) => controller.registerAction(targetId, config),
      unregister: (targetId) => controller.unregisterAction(targetId),
    }),
    [commitAction, controller, registerTargetRef],
  );

  return {
    running: state.running,
    strategy: state.strategy,
    setStrategy: controller.setStrategy,
    start: controller.start,
    stop: controller.stop,
    clear: controller.clear,
    reset: controller.reset,
    resetHistory: controller.resetHistory,
    warmupHistory: controller.warmupHistory,
    registerTargetRef,
    getLayout: controller.getLayout,
    getRecentEvents: controller.getRecentEvents,
    prediction: state.prediction,
    metrics: state.metrics,
    alarmState: state.alarmState,
    alarmStats: state.alarmStats,
    historyLastTargetId: state.historyLastTargetId,
    historyTrainingEnabled: state.historyTrainingEnabled,
    setHistoryTrainingEnabled: controller.setHistoryTrainingEnabled,
    historyTrainingTelemetry: state.historyTrainingTelemetry,
    waitForHistoryTraining: controller.waitForHistoryTraining,
    recordAction: controller.recordAction,
    handleChoice: controller.recordAction,
    actions: actionsApi,
  };
};
