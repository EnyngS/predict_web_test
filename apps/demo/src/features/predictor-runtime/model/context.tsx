import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';

import {
  createPredictorContext,
  definePredictorActionIds,
  type PredictionSnapshot,
  type PredictorActionResult,
  type PredictorIntentContext,
  type PredictorStrategy,
  usePredictor,
} from '@diplom/predictor-react';

import {
  crmResources,
  crmTargetIds,
  type CrmResource,
  type CrmTargetId,
} from '../../../shared/demoData/crmData';
import {
  crmExperimentSteps,
  type CrmExperimentStep,
} from '../../../shared/demoData/crmExperiment';
import {
  clearCrmMockCache,
  loadCrmTarget,
  prefetchCrmTarget,
  type CrmMockApiResult,
} from '../../../shared/mockApi/crmMockApi';

export const demoPredictorActionIds = definePredictorActionIds(crmTargetIds);

export type DemoPredictorActionId = (typeof demoPredictorActionIds)[number];
export type DemoPredictorSessionStatus = 'idle' | 'running' | 'finished';
export type DemoPredictorExperimentStatus = 'idle' | 'running' | 'finished';

export type DemoPredictorRuntimeConfig = {
  defaultStrategy: 'hybrid-neural';
  candidateCount: number;
  intentMinConfidence: number;
  behavior: {
    throttleMs: number;
    sampleWindowMs: number;
    predictionIntervalMs: number;
    clickPredictionLeadMs: number;
    earlySignalKinematicFilter: boolean;
    kinematicGate: {
      enabled: boolean;
      windowMs: number;
      minMoveEvents: number;
      minAlignment: number;
      minClosing: number;
      minScore: number;
      minBallisticSpeed: number;
      minDecelerationSpeed: number;
      nearTargetDistance: number;
    };
  };
};

const KINEMATIC_GATE = {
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

export const DEMO_PREDICTOR_CONFIG: DemoPredictorRuntimeConfig = {
  defaultStrategy: 'hybrid-neural',
  candidateCount: 8,
  intentMinConfidence: 0.6,
  behavior: {
    throttleMs: 70,
    sampleWindowMs: 1000,
    predictionIntervalMs: 200,
    clickPredictionLeadMs: 0,
    earlySignalKinematicFilter: false,
    kinematicGate: KINEMATIC_GATE,
  },
};

export const DEMO_CRM_RESOURCES: Record<DemoPredictorActionId, CrmResource> =
  crmResources;

export const DEMO_CATALOG_REQUESTS = DEMO_CRM_RESOURCES;

type DemoPrefetchEntry = {
  targetId: DemoPredictorActionId;
  url: string;
  triggeredAt: number;
  status: 'loading' | 'ready' | 'error';
  completedAt: number | null;
  durationMs: number | null;
  summary: string | null;
  promise: Promise<CrmMockApiResult>;
};

export type DemoPrefetchStats = {
  requestsStarted: number;
  tp: number;
  fp: number;
  fn: number;
  totalClicks: number;
  pending: number;
  precision: number;
  recall: number;
  f1: number;
  totalBaselineWaitMs: number;
  totalActualWaitMs: number;
  totalSavedWaitMs: number;
  avgBaselineWaitMs: number | null;
  avgActualWaitMs: number | null;
  avgSavedWaitMs: number | null;
};

export type DemoPredictorClickLogItem = {
  t: number;
  source: PredictionSnapshot['source'];
  actualTargetId: DemoPredictorActionId;
  predictedTargetId: string | null;
  confidence: number | null;
  isCorrect: boolean;
  hadSignal: boolean;
  leadMs: number | null;
  mouseTargetId: string | null;
  mouseConfidence: number | null;
  historyTargetId: string | null;
  historyConfidence: number | null;
  historyModel: PredictionSnapshot['history']['model'];
  historyWeight: number;
  mouseWeight: number;
  historyContext: string[];
  requestUrl: string;
  requestSummary: string;
  usedPrefetch: boolean;
  baselineWaitMs: number;
  actualWaitMs: number;
  savedWaitMs: number;
  wastedPrefetches: number;
};

export type DemoPredictorExperimentState = {
  status: DemoPredictorExperimentStatus;
  strategy: PredictorStrategy | null;
  startedAt: number | null;
  finishedAt: number | null;
  currentStepIndex: number;
  completedSteps: number;
  totalSteps: number;
  currentStep: CrmExperimentStep | null;
};

export type DemoPredictorRuntimeValue = {
  config: DemoPredictorRuntimeConfig;
  sessionStatus: DemoPredictorSessionStatus;
  startedAt: number | null;
  finishedAt: number | null;
  openedTargetId: DemoPredictorActionId | null;
  prefetchedAtByTargetId: Partial<Record<DemoPredictorActionId, number>>;
  recentClicks: DemoPredictorClickLogItem[];
  prefetchStats: DemoPrefetchStats;
  experiment: DemoPredictorExperimentState;
  startSession: () => void;
  finishSession: () => void;
  resetSession: () => void;
  startExperiment: (strategy: PredictorStrategy) => void;
  completeExperimentStep: (targetId: DemoPredictorActionId) => void;
  markIntent: (context: PredictorIntentContext<DemoPredictorActionId>) => void;
  markOpen: (
    targetId: DemoPredictorActionId,
    result: PredictorActionResult,
  ) => Promise<void>;
  earlySignalKinematicFilterEnabled: boolean;
  setEarlySignalKinematicFilterEnabled: (enabled: boolean) => void;
};

const {
  PredictorProvider: BasePredictorProvider,
  usePredictorValue,
  usePredictorAction,
} = createPredictorContext<DemoPredictorActionId>();

const DemoPredictorRuntimeContext =
  createContext<DemoPredictorRuntimeValue | null>(null);

const MAX_CLICK_LOG = 24;

const capList = <T,>(items: T[], limit: number) =>
  items.length > limit ? items.slice(items.length - limit) : items;

const createEmptyPrefetchStats = (): DemoPrefetchStats => ({
  requestsStarted: 0,
  tp: 0,
  fp: 0,
  fn: 0,
  totalClicks: 0,
  pending: 0,
  precision: 0,
  recall: 0,
  f1: 0,
  totalBaselineWaitMs: 0,
  totalActualWaitMs: 0,
  totalSavedWaitMs: 0,
  avgBaselineWaitMs: null,
  avgActualWaitMs: null,
  avgSavedWaitMs: null,
});

const createIdleExperimentState = (): DemoPredictorExperimentState => ({
  status: 'idle',
  strategy: null,
  startedAt: null,
  finishedAt: null,
  currentStepIndex: 0,
  completedSteps: 0,
  totalSteps: crmExperimentSteps.length,
  currentStep: crmExperimentSteps[0] ?? null,
});

const finalizePrefetchStats = (
  stats: Omit<
    DemoPrefetchStats,
    | 'pending'
    | 'precision'
    | 'recall'
    | 'f1'
    | 'avgBaselineWaitMs'
    | 'avgActualWaitMs'
    | 'avgSavedWaitMs'
  >,
): DemoPrefetchStats => {
  const precision = stats.tp + stats.fp > 0 ? stats.tp / (stats.tp + stats.fp) : 0;
  const recall = stats.totalClicks > 0 ? stats.tp / stats.totalClicks : 0;
  const f1 =
    precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const pending = Math.max(0, stats.requestsStarted - stats.tp - stats.fp);
  const avgBaselineWaitMs =
    stats.totalClicks > 0 ? stats.totalBaselineWaitMs / stats.totalClicks : null;
  const avgActualWaitMs =
    stats.totalClicks > 0 ? stats.totalActualWaitMs / stats.totalClicks : null;
  const avgSavedWaitMs =
    stats.totalClicks > 0 ? stats.totalSavedWaitMs / stats.totalClicks : null;

  return {
    ...stats,
    pending,
    precision,
    recall,
    f1,
    avgBaselineWaitMs,
    avgActualWaitMs,
    avgSavedWaitMs,
  };
};

const toDemoTargetId = (targetId: CrmTargetId) =>
  targetId as DemoPredictorActionId;

export const DemoPredictorProvider = ({ children }: PropsWithChildren) => {
  const [sessionStatus, setSessionStatus] =
    useState<DemoPredictorSessionStatus>('idle');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [openedTargetId, setOpenedTargetId] =
    useState<DemoPredictorActionId | null>(null);
  const [prefetchedAtByTargetId, setPrefetchedAtByTargetId] = useState<
    Partial<Record<DemoPredictorActionId, number>>
  >({});
  const [recentClicks, setRecentClicks] = useState<DemoPredictorClickLogItem[]>([]);
  const [prefetchStats, setPrefetchStats] = useState<DemoPrefetchStats>(
    createEmptyPrefetchStats(),
  );
  const [experiment, setExperiment] = useState<DemoPredictorExperimentState>(
    createIdleExperimentState(),
  );
  const [
    earlySignalKinematicFilterEnabled,
    setEarlySignalKinematicFilterEnabled,
  ] = useState(DEMO_PREDICTOR_CONFIG.behavior.earlySignalKinematicFilter);

  const sessionStatusRef = useRef<DemoPredictorSessionStatus>('idle');
  const prefetchEntriesRef = useRef(
    new Map<DemoPredictorActionId, DemoPrefetchEntry>(),
  );

  useEffect(() => {
    sessionStatusRef.current = sessionStatus;
  }, [sessionStatus]);

  const predictorConfig = useMemo<DemoPredictorRuntimeConfig>(
    () => ({
      ...DEMO_PREDICTOR_CONFIG,
      behavior: {
        ...DEMO_PREDICTOR_CONFIG.behavior,
        earlySignalKinematicFilter: earlySignalKinematicFilterEnabled,
        kinematicGate: {
          ...DEMO_PREDICTOR_CONFIG.behavior.kinematicGate,
          enabled: earlySignalKinematicFilterEnabled,
        },
      },
    }),
    [earlySignalKinematicFilterEnabled],
  );

  const predictor = usePredictor<DemoPredictorActionId>({
    strategy: predictorConfig.defaultStrategy,
    autoStart: false,
    alarmMinConfidence: predictorConfig.intentMinConfidence,
    candidateCount: predictorConfig.candidateCount,
    history: {
      storageKey: 'demo-crm-predictor-history',
      maxSequenceLength: 5,
      maxTargetCount: demoPredictorActionIds.length + 2,
      learningRate: 0.01,
      trainingStepsPerClick: 1,
      warmupMinObservations: 12,
      hybridHistoryWeightMax: 0.35,
    },
    behavior: predictorConfig.behavior,
  });
  const clearBehaviorBuffer = predictor.clear;
  const predictorRunning = predictor.running;

  useEffect(() => {
    if (!predictorRunning || typeof window === 'undefined') {
      return undefined;
    }

    const handleScroll = () => {
      clearBehaviorBuffer();
    };

    window.addEventListener('scroll', handleScroll, {
      passive: true,
      capture: true,
    });

    return () => {
      window.removeEventListener('scroll', handleScroll, { capture: true });
    };
  }, [clearBehaviorBuffer, predictorRunning]);

  const clearPrefetchEntries = useCallback((trackAsWaste: boolean) => {
    const pendingEntries = Array.from(prefetchEntriesRef.current.values());
    prefetchEntriesRef.current.clear();
    clearCrmMockCache();

    if (!trackAsWaste || !pendingEntries.length) {
      return;
    }

    setPrefetchStats((current) =>
      finalizePrefetchStats({
        ...current,
        fp: current.fp + pendingEntries.length,
      }),
    );

    console.info('[prefetch] session finished with unused requests', {
      wastedRequests: pendingEntries.length,
      targets: pendingEntries.map((entry) => entry.targetId),
    });
  }, []);

  const markIntent = useCallback(
    (intentContext: PredictorIntentContext<DemoPredictorActionId>) => {
      if (sessionStatusRef.current !== 'running') return;

      const targetId = intentContext.targetId;
      const existingEntry = prefetchEntriesRef.current.get(targetId);
      if (existingEntry) {
        return;
      }

      setPrefetchedAtByTargetId((current) => ({
        ...current,
        [targetId]: Date.now(),
      }));

      const triggeredAt = Date.now();
      const requestPromise = prefetchCrmTarget(targetId);
      const entry: DemoPrefetchEntry = {
        targetId,
        url: DEMO_CRM_RESOURCES[targetId].url,
        triggeredAt,
        status: 'loading',
        completedAt: null,
        durationMs: null,
        summary: null,
        promise: requestPromise,
      };

      prefetchEntriesRef.current.set(targetId, entry);
      setPrefetchStats((current) =>
        finalizePrefetchStats({
          ...current,
          requestsStarted: current.requestsStarted + 1,
        }),
      );

      console.info('[prefetch] trigger fired', {
        targetId,
        url: entry.url,
        triggeredAt,
        source: intentContext.prediction.source,
        confidence: intentContext.confidence,
      });

      void requestPromise.then((measurement) => {
        const activeEntry = prefetchEntriesRef.current.get(targetId);
        if (activeEntry !== entry) {
          return;
        }

        activeEntry.status = measurement.ok ? 'ready' : 'error';
        activeEntry.completedAt = measurement.completedAt;
        activeEntry.durationMs = measurement.durationMs;
        activeEntry.summary = measurement.summary;

        console.info('[prefetch] request finished', {
          targetId,
          url: measurement.url,
          ok: measurement.ok,
          statusCode: measurement.statusCode,
          durationMs: measurement.durationMs,
          summary: measurement.summary,
        });
      });
    },
    [],
  );

  const markOpen = useCallback(
    async (targetId: DemoPredictorActionId, result: PredictorActionResult) => {
      const shouldTrack = sessionStatusRef.current === 'running';
      const clickTime = Date.now();
      const triggerOutcome = result.outcomes.find(
        (outcome) => outcome.type === 'TP' || outcome.type === 'FP',
      );
      const hadSignal = Boolean(triggerOutcome);
      const leadMs =
        triggerOutcome?.type === 'TP'
          ? triggerOutcome.leadTimeMs ?? null
          : typeof triggerOutcome?.tAlarm === 'number' &&
              typeof triggerOutcome?.tClick === 'number'
            ? triggerOutcome.tClick - triggerOutcome.tAlarm
            : null;

      setOpenedTargetId(targetId);

      if (!shouldTrack) {
        await loadCrmTarget(targetId);
        clearCrmMockCache();
        return;
      }

      const entriesBeforeClick = Array.from(prefetchEntriesRef.current.values());
      const matchingEntry = prefetchEntriesRef.current.get(targetId) ?? null;
      const request = await loadCrmTarget(targetId);
      const usedPrefetch = Boolean(matchingEntry) && request.fromPrefetch && request.ok;
      const wastedPrefetches = entriesBeforeClick.length - (usedPrefetch ? 1 : 0);
      const baselineWaitMs = request.baselineWaitMs;
      const actualWaitMs = request.actualWaitMs;
      const savedWaitMs = Math.max(0, baselineWaitMs - actualWaitMs);

      prefetchEntriesRef.current.clear();
      clearCrmMockCache();

      setRecentClicks((current) =>
        capList(
          [
            ...current,
            {
              t: clickTime,
              source: result.prediction.source,
              actualTargetId: targetId,
              predictedTargetId: result.prediction.predictedTargetId,
              confidence: result.prediction.confidence,
              isCorrect: result.click.isCorrect,
              hadSignal,
              leadMs,
              mouseTargetId: result.prediction.mouse.predictedTargetId,
              mouseConfidence: result.prediction.mouse.confidence,
              historyTargetId: result.prediction.history.predictedTargetId,
              historyConfidence: result.prediction.history.confidence,
              historyModel: result.prediction.history.model,
              historyWeight: result.prediction.blend.historyWeight,
              mouseWeight: result.prediction.blend.mouseWeight,
              historyContext: [...result.prediction.history.context],
              requestUrl: request.url,
              requestSummary: request.summary,
              usedPrefetch,
              baselineWaitMs,
              actualWaitMs,
              savedWaitMs,
              wastedPrefetches,
            },
          ],
          MAX_CLICK_LOG,
        ),
      );

      setPrefetchStats((current) =>
        finalizePrefetchStats({
          ...current,
          tp: current.tp + (usedPrefetch ? 1 : 0),
          fp: current.fp + wastedPrefetches,
          fn: current.fn + (usedPrefetch ? 0 : 1),
          totalClicks: current.totalClicks + 1,
          totalBaselineWaitMs: current.totalBaselineWaitMs + baselineWaitMs,
          totalActualWaitMs: current.totalActualWaitMs + actualWaitMs,
          totalSavedWaitMs: current.totalSavedWaitMs + savedWaitMs,
        }),
      );

      console.info('[prefetch] click result', {
        targetId,
        usedPrefetch,
        baselineWaitMs,
        actualWaitMs,
        savedWaitMs,
        wastedPrefetches,
        requestSummary: request.summary,
        predictionSource: result.prediction.source,
        predictionTarget: result.prediction.predictedTargetId,
        predictionConfidence: result.prediction.confidence,
      });
    },
    [],
  );

  const startSession = useCallback(() => {
    predictor.stop();
    predictor.reset();
    clearCrmMockCache();
    prefetchEntriesRef.current.clear();
    predictor.start();
    setSessionStatus('running');
    setStartedAt(Date.now());
    setFinishedAt(null);
    setOpenedTargetId(null);
    setPrefetchedAtByTargetId({});
    setRecentClicks([]);
    setPrefetchStats(createEmptyPrefetchStats());
    setExperiment(createIdleExperimentState());
  }, [predictor]);

  const finishSession = useCallback(() => {
    clearPrefetchEntries(true);
    predictor.stop();
    setSessionStatus((current) => (current === 'idle' ? 'idle' : 'finished'));
    const finishedAtValue = Date.now();
    setFinishedAt(finishedAtValue);
    setExperiment((current) =>
      current.status === 'running'
        ? {
            ...current,
            status: 'finished',
            finishedAt: finishedAtValue,
            currentStep: null,
          }
        : current,
    );
  }, [clearPrefetchEntries, predictor]);

  const resetSession = useCallback(() => {
    predictor.stop();
    predictor.reset();
    clearCrmMockCache();
    prefetchEntriesRef.current.clear();
    setSessionStatus('idle');
    setStartedAt(null);
    setFinishedAt(null);
    setOpenedTargetId(null);
    setPrefetchedAtByTargetId({});
    setRecentClicks([]);
    setPrefetchStats(createEmptyPrefetchStats());
    setExperiment(createIdleExperimentState());
  }, [predictor]);

  const startExperiment = useCallback(
    (strategy: PredictorStrategy) => {
      const startedAtValue = Date.now();

      predictor.stop();
      predictor.setStrategy(strategy);
      predictor.reset();
      clearCrmMockCache();
      prefetchEntriesRef.current.clear();
      predictor.start();

      setSessionStatus('running');
      setStartedAt(startedAtValue);
      setFinishedAt(null);
      setOpenedTargetId(null);
      setPrefetchedAtByTargetId({});
      setRecentClicks([]);
      setPrefetchStats(createEmptyPrefetchStats());
      setExperiment({
        status: 'running',
        strategy,
        startedAt: startedAtValue,
        finishedAt: null,
        currentStepIndex: 0,
        completedSteps: 0,
        totalSteps: crmExperimentSteps.length,
        currentStep: crmExperimentSteps[0] ?? null,
      });
    },
    [predictor],
  );

  const completeExperimentStep = useCallback(
    (targetId: DemoPredictorActionId) => {
      setExperiment((current) => {
        if (current.status !== 'running') {
          return current;
        }

        if (current.currentStep?.targetId !== targetId) {
          return current;
        }

        const completedSteps = current.completedSteps + 1;
        const currentStepIndex = current.currentStepIndex + 1;
        const currentStep = crmExperimentSteps[currentStepIndex] ?? null;

        if (!currentStep) {
          const finishedAtValue = Date.now();
          clearPrefetchEntries(true);
          predictor.stop();
          setSessionStatus('finished');
          setFinishedAt(finishedAtValue);

          return {
            ...current,
            status: 'finished',
            finishedAt: finishedAtValue,
            completedSteps,
            currentStepIndex,
            currentStep: null,
          };
        }

        return {
          ...current,
          completedSteps,
          currentStepIndex,
          currentStep,
        };
      });
    },
    [clearPrefetchEntries, predictor],
  );

  const runtimeValue = useMemo<DemoPredictorRuntimeValue>(
    () => ({
      config: predictorConfig,
      earlySignalKinematicFilterEnabled,
      setEarlySignalKinematicFilterEnabled,
      sessionStatus,
      startedAt,
      finishedAt,
      openedTargetId,
      prefetchedAtByTargetId,
      recentClicks,
      prefetchStats,
      experiment,
      startSession,
      finishSession,
      resetSession,
      startExperiment,
      completeExperimentStep,
      markIntent,
      markOpen,
    }),
    [
      finishSession,
      finishedAt,
      earlySignalKinematicFilterEnabled,
      markIntent,
      markOpen,
      openedTargetId,
      predictorConfig,
      prefetchedAtByTargetId,
      prefetchStats,
      experiment,
      recentClicks,
      resetSession,
      sessionStatus,
      startExperiment,
      startSession,
      startedAt,
      completeExperimentStep,
    ],
  );

  return (
    <BasePredictorProvider value={predictor}>
      <DemoPredictorRuntimeContext.Provider value={runtimeValue}>
        {children}
      </DemoPredictorRuntimeContext.Provider>
    </BasePredictorProvider>
  );
};

export default DemoPredictorProvider;
export const useDemoPredictor = usePredictorValue;
export const useDemoPredictorAction = usePredictorAction;

export const useDemoPredictorRuntime = () => {
  const value = useContext(DemoPredictorRuntimeContext);
  if (!value) {
    throw new Error('Demo predictor runtime context is missing.');
  }
  return value;
};

export const asDemoPredictorActionId = toDemoTargetId;
