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
  buildExperimentSteps,
  buildWarmupTargetIds,
  crmExperimentScenarios,
  type CrmExperimentRunStep,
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

type DemoLearningStats = {
  lossStartIndex: number;
  clickCount: number;
  historyTop1Window: boolean[];
  rollingHistoryTop1Accuracy: DemoLearningChartPoint[];
  historyContributionPercent: DemoLearningChartPoint[];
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
  totalPrefetchLeadTimeMs: number;
  avgBaselineWaitMs: number | null;
  avgActualWaitMs: number | null;
  avgSavedWaitMs: number | null;
  avgLeadTimeMs: number | null;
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
  prefetchLeadMs: number | null;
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
  steps: CrmExperimentRunStep[];
  currentStepIndex: number;
  completedSteps: number;
  totalSteps: number;
  currentStep: CrmExperimentRunStep | null;
};

export type DemoLearningChartPoint = {
  x: number;
  y: number;
};

export type DemoExperimentLearningCharts = {
  lossRaw: DemoLearningChartPoint[];
  lossMovingAverage: DemoLearningChartPoint[];
  rollingHistoryTop1Accuracy: DemoLearningChartPoint[];
  historyContributionPercent: DemoLearningChartPoint[];
};

export type DemoExperimentResult = {
  id: string;
  time: string;
  strategy: string;
  threshold: number;
  stepsTotal: number;
  clicksTotal: number;
  prefetchTotal: number;
  TP: number;
  FP: number;
  FN: number;
  precision: number;
  recall: number;
  f1: number;
  avgLeadTimeMs: number | null;
  avgWaitWithoutPrefetchMs: number | null;
  avgActualWaitMs: number | null;
  avgSavedMs: number | null;
  totalSavedMs: number;
  learning: DemoExperimentLearningCharts;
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
  experimentResults: DemoExperimentResult[];
  warmupRepeats: number;
  setWarmupRepeats: (value: number) => void;
  historyWarmupStatus: 'idle' | 'running' | 'finished';
  startSession: () => void;
  finishSession: () => void;
  resetSession: () => void;
  startExperiment: (strategy: PredictorStrategy) => void;
  warmupHistory: () => Promise<void>;
  completeExperimentStep: (targetId: DemoPredictorActionId) => void;
  deleteExperimentResult: (id: string) => void;
  markIntent: (context: PredictorIntentContext<DemoPredictorActionId>) => void;
  markOpen: (
    targetId: DemoPredictorActionId,
    result: PredictorActionResult,
  ) => Promise<void>;
  earlySignalKinematicFilterEnabled: boolean;
  setEarlySignalKinematicFilterEnabled: (enabled: boolean) => void;
  historyTrainingEnabled: boolean;
  setHistoryTrainingEnabled: (enabled: boolean) => void;
};

const {
  PredictorProvider: BasePredictorProvider,
  usePredictorValue,
  usePredictorAction,
} = createPredictorContext<DemoPredictorActionId>();

const DemoPredictorRuntimeContext =
  createContext<DemoPredictorRuntimeValue | null>(null);

const MAX_CLICK_LOG = 24;
const HISTORY_ACCURACY_WINDOW = 10;
const HISTORY_ACCURACY_MIN_CLICKS = 3;
const LOSS_MOVING_AVERAGE_WINDOW = 5;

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
  totalPrefetchLeadTimeMs: 0,
  avgBaselineWaitMs: null,
  avgActualWaitMs: null,
  avgSavedWaitMs: null,
  avgLeadTimeMs: null,
});

const createIdleExperimentState = (): DemoPredictorExperimentState => {
  const steps = buildExperimentSteps();

  return {
    status: 'idle',
    strategy: null,
    startedAt: null,
    finishedAt: null,
    steps,
    currentStepIndex: 0,
    completedSteps: 0,
    totalSteps: steps.length,
    currentStep: steps[0] ?? null,
  };
};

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
    | 'avgLeadTimeMs'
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
  const avgLeadTimeMs =
    stats.tp > 0 ? stats.totalPrefetchLeadTimeMs / stats.tp : null;

  return {
    ...stats,
    pending,
    precision,
    recall,
    f1,
    avgBaselineWaitMs,
    avgActualWaitMs,
    avgSavedWaitMs,
    avgLeadTimeMs,
  };
};

const toDemoTargetId = (targetId: CrmTargetId) =>
  targetId as DemoPredictorActionId;

const createLearningStats = (lossStartIndex: number): DemoLearningStats => ({
  lossStartIndex,
  clickCount: 0,
  historyTop1Window: [],
  rollingHistoryTop1Accuracy: [],
  historyContributionPercent: [],
});

const formatExperimentStrategy = (strategy: PredictorStrategy) =>
  strategy === 'mouse' ? 'heuristic' : strategy;

const roundNumber = (value: number | null) =>
  value === null ? null : Math.round(value);

const roundPercent = (value: number) => Number((value * 100).toFixed(2));

const createMovingAverage = (
  points: DemoLearningChartPoint[],
  windowSize: number,
) =>
  points.map((point, index) => {
    const window = points.slice(Math.max(0, index - windowSize + 1), index + 1);
    const average =
      window.reduce((sum, item) => sum + item.y, 0) / Math.max(1, window.length);

    return {
      x: point.x,
      y: Number(average.toFixed(4)),
    };
  });

const createExperimentResult = ({
  strategy,
  threshold,
  totalSteps,
  stats,
  finishedAt,
  learning,
}: {
  strategy: PredictorStrategy;
  threshold: number;
  totalSteps: number;
  stats: DemoPrefetchStats;
  finishedAt: number;
  learning: DemoExperimentLearningCharts;
}): DemoExperimentResult => ({
  id: `${finishedAt}-${strategy}-${stats.totalClicks}-${stats.requestsStarted}`,
  time: new Date(finishedAt).toISOString(),
  strategy: formatExperimentStrategy(strategy),
  threshold,
  stepsTotal: totalSteps,
  clicksTotal: stats.totalClicks,
  prefetchTotal: stats.requestsStarted,
  TP: stats.tp,
  FP: stats.fp,
  FN: stats.fn,
  precision: roundPercent(stats.precision),
  recall: roundPercent(stats.recall),
  f1: roundPercent(stats.f1),
  avgLeadTimeMs: roundNumber(stats.avgLeadTimeMs),
  avgWaitWithoutPrefetchMs: roundNumber(stats.avgBaselineWaitMs),
  avgActualWaitMs: roundNumber(stats.avgActualWaitMs),
  avgSavedMs: roundNumber(stats.avgSavedWaitMs),
  totalSavedMs: Math.round(stats.totalSavedWaitMs),
  learning,
});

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
  const [experimentResults, setExperimentResults] = useState<
    DemoExperimentResult[]
  >([]);
  const [warmupRepeats, setWarmupRepeats] = useState(3);
  const [historyWarmupStatus, setHistoryWarmupStatus] = useState<
    'idle' | 'running' | 'finished'
  >('idle');
  const [
    earlySignalKinematicFilterEnabled,
    setEarlySignalKinematicFilterEnabled,
  ] = useState(DEMO_PREDICTOR_CONFIG.behavior.earlySignalKinematicFilter);

  const sessionStatusRef = useRef<DemoPredictorSessionStatus>('idle');
  const prefetchStatsRef = useRef<DemoPrefetchStats>(createEmptyPrefetchStats());
  const learningStatsRef = useRef<DemoLearningStats>(createLearningStats(0));
  const prefetchEntriesRef = useRef(
    new Map<DemoPredictorActionId, DemoPrefetchEntry>(),
  );

  useEffect(() => {
    sessionStatusRef.current = sessionStatus;
  }, [sessionStatus]);

  const applyPrefetchStats = useCallback(
    (updater: (current: DemoPrefetchStats) => DemoPrefetchStats) => {
      const nextStats = updater(prefetchStatsRef.current);

      prefetchStatsRef.current = nextStats;
      setPrefetchStats(nextStats);

      return nextStats;
    },
    [],
  );

  const resetPrefetchStats = useCallback(() => {
    const nextStats = createEmptyPrefetchStats();

    prefetchStatsRef.current = nextStats;
    setPrefetchStats(nextStats);
  }, []);

  const recordLearningClick = useCallback(
    (
      result: PredictorActionResult,
      targetId: DemoPredictorActionId,
      clickNumber: number,
    ) => {
      const learningStats = learningStatsRef.current;
      const isHistoryTop1Correct =
        result.prediction.history.predictedTargetId === targetId;

      learningStats.clickCount = clickNumber;
      learningStats.historyTop1Window.push(isHistoryTop1Correct);

      if (learningStats.historyTop1Window.length > HISTORY_ACCURACY_WINDOW) {
        learningStats.historyTop1Window.shift();
      }

      if (clickNumber >= HISTORY_ACCURACY_MIN_CLICKS) {
        const correctCount = learningStats.historyTop1Window.filter(Boolean).length;

        learningStats.rollingHistoryTop1Accuracy.push({
          x: clickNumber,
          y: Number(
            ((correctCount / learningStats.historyTop1Window.length) * 100).toFixed(2),
          ),
        });
      }

      if (result.prediction.strategy === 'hybrid-neural') {
        learningStats.historyContributionPercent.push({
          x: clickNumber,
          y: Number(
            (result.prediction.blend.historyContributionPercent ?? 0).toFixed(2),
          ),
        });
      }
    },
    [],
  );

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

  const resetLearningStats = useCallback(() => {
    learningStatsRef.current = createLearningStats(
      predictor.historyTrainingTelemetry.length,
    );
  }, [predictor.historyTrainingTelemetry.length]);

  const buildLearningCharts = useCallback((): DemoExperimentLearningCharts => {
    const learningStats = learningStatsRef.current;
    const lossRaw = predictor.historyTrainingTelemetry
      .slice(learningStats.lossStartIndex)
      .map((point, index) => ({
        x: index + 1,
        y: Number(point.loss.toFixed(4)),
      }));

    return {
      lossRaw,
      lossMovingAverage: createMovingAverage(
        lossRaw,
        LOSS_MOVING_AVERAGE_WINDOW,
      ),
      rollingHistoryTop1Accuracy: [
        ...learningStats.rollingHistoryTop1Accuracy,
      ],
      historyContributionPercent: [
        ...learningStats.historyContributionPercent,
      ],
    };
  }, [predictor.historyTrainingTelemetry]);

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

  const clearPrefetchEntries = useCallback(
    (trackAsWaste: boolean) => {
      const pendingEntries = Array.from(prefetchEntriesRef.current.values());
      prefetchEntriesRef.current.clear();
      clearCrmMockCache();

      if (!trackAsWaste || !pendingEntries.length) {
        return prefetchStatsRef.current;
      }

      const nextStats = applyPrefetchStats((current) =>
        finalizePrefetchStats({
          ...current,
          fp: current.fp + pendingEntries.length,
        }),
      );

      console.info('[prefetch] session finished with unused requests', {
        wastedRequests: pendingEntries.length,
        targets: pendingEntries.map((entry) => entry.targetId),
      });

      return nextStats;
    },
    [applyPrefetchStats],
  );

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
      applyPrefetchStats((current) =>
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
    [applyPrefetchStats],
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

      if (!shouldTrack) {
        await loadCrmTarget(targetId);
        clearCrmMockCache();
        setOpenedTargetId(targetId);
        return;
      }

      const entriesBeforeClick = Array.from(prefetchEntriesRef.current.values());
      const matchingEntry = prefetchEntriesRef.current.get(targetId) ?? null;
      const request = await loadCrmTarget(targetId);
      const usedPrefetch = Boolean(matchingEntry) && request.fromPrefetch && request.ok;
      const wastedPrefetches = entriesBeforeClick.length - (usedPrefetch ? 1 : 0);
      const prefetchLeadMs =
        usedPrefetch && matchingEntry
          ? Math.max(0, clickTime - matchingEntry.triggeredAt)
          : null;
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
              prefetchLeadMs,
              baselineWaitMs,
              actualWaitMs,
              savedWaitMs,
              wastedPrefetches,
            },
          ],
          MAX_CLICK_LOG,
        ),
      );

      const nextStats = applyPrefetchStats((current) =>
        finalizePrefetchStats({
          ...current,
          tp: current.tp + (usedPrefetch ? 1 : 0),
          fp: current.fp + wastedPrefetches,
          fn: current.fn + (usedPrefetch ? 0 : 1),
          totalClicks: current.totalClicks + 1,
          totalBaselineWaitMs: current.totalBaselineWaitMs + baselineWaitMs,
          totalActualWaitMs: current.totalActualWaitMs + actualWaitMs,
          totalSavedWaitMs: current.totalSavedWaitMs + savedWaitMs,
          totalPrefetchLeadTimeMs:
            current.totalPrefetchLeadTimeMs + (prefetchLeadMs ?? 0),
        }),
      );

      await predictor.waitForHistoryTraining();
      recordLearningClick(result, targetId, nextStats.totalClicks);
      setOpenedTargetId(targetId);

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
    [applyPrefetchStats, predictor, recordLearningClick],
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
    resetPrefetchStats();
    resetLearningStats();
    setExperiment(createIdleExperimentState());
  }, [predictor, resetLearningStats, resetPrefetchStats]);

  const finishSession = useCallback(() => {
    const finishedAtValue = Date.now();
    const finalStats = clearPrefetchEntries(true);
    const experimentStrategy = experiment.strategy;

    if (experiment.status === 'running' && experimentStrategy) {
      setExperimentResults((current) => [
        ...current,
        createExperimentResult({
          strategy: experimentStrategy,
          threshold: predictorConfig.intentMinConfidence,
          totalSteps: experiment.totalSteps,
          stats: finalStats,
          finishedAt: finishedAtValue,
          learning: buildLearningCharts(),
        }),
      ]);
    }

    predictor.stop();
    setSessionStatus((current) => (current === 'idle' ? 'idle' : 'finished'));
    setFinishedAt(finishedAtValue);
    setExperiment(
      experiment.status === 'running'
        ? {
            ...experiment,
            status: 'finished',
            finishedAt: finishedAtValue,
            currentStep: null,
          }
        : experiment,
    );
  }, [
    buildLearningCharts,
    clearPrefetchEntries,
    experiment,
    predictor,
    predictorConfig.intentMinConfidence,
  ]);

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
    resetPrefetchStats();
    resetLearningStats();
    setExperiment(createIdleExperimentState());
  }, [predictor, resetLearningStats, resetPrefetchStats]);

  const warmupHistory = useCallback(async () => {
    if (
      sessionStatusRef.current === 'running' ||
      !predictor.historyTrainingEnabled ||
      historyWarmupStatus === 'running'
    ) {
      return;
    }

    const targetIds = buildWarmupTargetIds(
      crmExperimentScenarios,
      warmupRepeats,
    ).map(toDemoTargetId);

    if (!targetIds.length) {
      return;
    }

    setHistoryWarmupStatus('running');
    clearCrmMockCache();
    prefetchEntriesRef.current.clear();

    try {
      await predictor.warmupHistory(targetIds);
      setHistoryWarmupStatus('finished');
    } catch (error) {
      setHistoryWarmupStatus('idle');
      throw error;
    }
  }, [
    historyWarmupStatus,
    predictor,
    warmupRepeats,
  ]);

  const startExperiment = useCallback(
    (strategy: PredictorStrategy) => {
      const startedAtValue = Date.now();
      const steps = buildExperimentSteps(crmExperimentScenarios);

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
      resetPrefetchStats();
      resetLearningStats();
      setExperiment({
        status: 'running',
        strategy,
        startedAt: startedAtValue,
        finishedAt: null,
        steps,
        currentStepIndex: 0,
        completedSteps: 0,
        totalSteps: steps.length,
        currentStep: steps[0] ?? null,
      });
    },
    [predictor, resetLearningStats, resetPrefetchStats],
  );

  const completeExperimentStep = useCallback(
    (targetId: DemoPredictorActionId) => {
      if (experiment.status !== 'running') {
        return;
      }

      if (experiment.currentStep?.targetId !== targetId) {
        return;
      }

      const completedSteps = experiment.completedSteps + 1;
      const currentStepIndex = experiment.currentStepIndex + 1;
      const currentStep = experiment.steps[currentStepIndex] ?? null;

      if (!currentStep) {
        const finishedAtValue = Date.now();
        const finalStats = clearPrefetchEntries(true);
        const experimentStrategy = experiment.strategy;

        if (experimentStrategy) {
          setExperimentResults((current) => [
            ...current,
            createExperimentResult({
              strategy: experimentStrategy,
              threshold: predictorConfig.intentMinConfidence,
              totalSteps: experiment.totalSteps,
              stats: finalStats,
              finishedAt: finishedAtValue,
              learning: buildLearningCharts(),
            }),
          ]);
        }

        predictor.stop();
        setSessionStatus('finished');
        setFinishedAt(finishedAtValue);
        setExperiment({
          ...experiment,
          status: 'finished',
          finishedAt: finishedAtValue,
          completedSteps,
          currentStepIndex,
          currentStep: null,
        });
        return;
      }

      setExperiment({
        ...experiment,
        completedSteps,
        currentStepIndex,
        currentStep,
      });
    },
    [
      clearPrefetchEntries,
      buildLearningCharts,
      experiment,
      predictor,
      predictorConfig.intentMinConfidence,
    ],
  );

  const deleteExperimentResult = useCallback((id: string) => {
    setExperimentResults((current) => current.filter((item) => item.id !== id));
  }, []);

  const runtimeValue = useMemo<DemoPredictorRuntimeValue>(
    () => ({
      config: predictorConfig,
      earlySignalKinematicFilterEnabled,
      setEarlySignalKinematicFilterEnabled,
      historyTrainingEnabled: predictor.historyTrainingEnabled,
      setHistoryTrainingEnabled: predictor.setHistoryTrainingEnabled,
      sessionStatus,
      startedAt,
      finishedAt,
      openedTargetId,
      prefetchedAtByTargetId,
      recentClicks,
      prefetchStats,
      experiment,
      experimentResults,
      warmupRepeats,
      setWarmupRepeats,
      historyWarmupStatus,
      startSession,
      finishSession,
      resetSession,
      startExperiment,
      warmupHistory,
      completeExperimentStep,
      deleteExperimentResult,
      markIntent,
      markOpen,
    }),
    [
      finishSession,
      finishedAt,
      earlySignalKinematicFilterEnabled,
      deleteExperimentResult,
      experimentResults,
      warmupRepeats,
      historyWarmupStatus,
      markIntent,
      markOpen,
      openedTargetId,
      predictor.historyTrainingEnabled,
      predictor.setHistoryTrainingEnabled,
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
      warmupHistory,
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
