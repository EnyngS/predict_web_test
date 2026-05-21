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
  usePredictor,
} from '@diplom/predictor-react';

export const demoPredictorActionIds = definePredictorActionIds(
  [
    'catalog-open-1',
    'catalog-open-2',
    'catalog-open-3',
    'catalog-open-4',
    'catalog-open-5',
    'catalog-open-6',
  ] as const,
);

export type DemoPredictorActionId = (typeof demoPredictorActionIds)[number];
export type DemoPredictorSessionStatus = 'idle' | 'running' | 'finished';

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
  candidateCount: 6,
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
export const DEMO_CATALOG_REQUESTS: Record<
  DemoPredictorActionId,
  {
    title: string;
    description: string;
    url: string;
  }
> = {
  'catalog-open-1': {
    title: 'Список клиентов',
    description: 'Стартовый экран CRM, откуда обычно открывают нужную карточку клиента.',
    url: 'https://jsonplaceholder.typicode.com/users',
  },
  'catalog-open-2': {
    title: 'Профиль Ивана Петрова',
    description: 'Частый следующий шаг после списка клиентов: открыть детальную карточку Ивана.',
    url: 'https://jsonplaceholder.typicode.com/users/1',
  },
  'catalog-open-3': {
    title: 'Заказы Ивана',
    description: 'После профиля Ивана менеджер обычно переходит к его заказам.',
    url: 'https://jsonplaceholder.typicode.com/posts?userId=1',
  },
  'catalog-open-4': {
    title: 'Профиль Марии Соколовой',
    description: 'Альтернативная ветка сценария: открыть карточку Марии из общего списка.',
    url: 'https://jsonplaceholder.typicode.com/users/2',
  },
  'catalog-open-5': {
    title: 'Задачи Марии',
    description: 'После карточки Марии логично перейти к её задачам и напоминаниям.',
    url: 'https://jsonplaceholder.typicode.com/todos?userId=2',
  },
  'catalog-open-6': {
    title: 'Отчёт по клиентам',
    description: 'Финальный экран сценария: сводка после просмотра карточек клиентов.',
    url: 'https://jsonplaceholder.typicode.com/posts?_limit=12',
  },
};

type DemoMeasuredRequest = {
  url: string;
  ok: boolean;
  statusCode: number | null;
  durationMs: number;
  sizeBytes: number;
  summary: string;
  completedAt: number;
};

type DemoPrefetchEntry = {
  targetId: DemoPredictorActionId;
  url: string;
  triggeredAt: number;
  status: 'loading' | 'ready' | 'error';
  completedAt: number | null;
  durationMs: number | null;
  summary: string | null;
  promise: Promise<DemoMeasuredRequest>;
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

export type DemoPredictorRuntimeValue = {
  config: DemoPredictorRuntimeConfig;
  sessionStatus: DemoPredictorSessionStatus;
  startedAt: number | null;
  finishedAt: number | null;
  openedTargetId: DemoPredictorActionId | null;
  prefetchedAtByTargetId: Partial<Record<DemoPredictorActionId, number>>;
  recentClicks: DemoPredictorClickLogItem[];
  prefetchStats: DemoPrefetchStats;
  startSession: () => void;
  finishSession: () => void;
  resetSession: () => void;
  markIntent: (context: PredictorIntentContext<DemoPredictorActionId>) => void;
  markOpen: (targetId: DemoPredictorActionId, result: PredictorActionResult) => void;
  earlySignalKinematicFilterEnabled: boolean;
  setEarlySignalKinematicFilterEnabled: (enabled: boolean) => void;
};

const {
  PredictorProvider: BasePredictorProvider,
  usePredictorValue,
  usePredictorAction,
} = createPredictorContext<DemoPredictorActionId>();

const DemoPredictorRuntimeContext = createContext<DemoPredictorRuntimeValue | null>(null);

const MAX_CLICK_LOG = 24;

const capList = <T,>(items: T[], limit: number) =>
  items.length > limit ? items.slice(items.length - limit) : items;

const nowMs = () => globalThis.performance?.now() ?? Date.now();


const createEmptyPrefetchStats = (): DemoPrefetchStats => ({
  requestsStarted: 0,
  tp: 0,
  fp: 0,
  fn: 0,
  totalClicks: 0,
  pending: 0,
  precision: 0,
  recall: 0,
  totalBaselineWaitMs: 0,
  totalActualWaitMs: 0,
  totalSavedWaitMs: 0,
  avgBaselineWaitMs: null,
  avgActualWaitMs: null,
  avgSavedWaitMs: null,
});

const finalizePrefetchStats = (
  stats: Omit<
    DemoPrefetchStats,
    'pending' | 'precision' | 'recall' | 'avgBaselineWaitMs' | 'avgActualWaitMs' | 'avgSavedWaitMs'
  >,
): DemoPrefetchStats => {
  const precision = stats.tp + stats.fp > 0 ? stats.tp / (stats.tp + stats.fp) : 0;
  const recall = stats.totalClicks > 0 ? stats.tp / stats.totalClicks : 0;
  const pending = Math.max(0, stats.requestsStarted - stats.tp - stats.fp);
  const avgBaselineWaitMs = stats.totalClicks > 0 ? stats.totalBaselineWaitMs / stats.totalClicks : null;
  const avgActualWaitMs = stats.totalClicks > 0 ? stats.totalActualWaitMs / stats.totalClicks : null;
  const avgSavedWaitMs = stats.totalClicks > 0 ? stats.totalSavedWaitMs / stats.totalClicks : null;

  return {
    ...stats,
    pending,
    precision,
    recall,
    avgBaselineWaitMs,
    avgActualWaitMs,
    avgSavedWaitMs,
  };
};

const describePayload = (payload: unknown) => {
  if (Array.isArray(payload)) {
    return `${payload.length} записей`;
  }

  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if (typeof record.name === 'string' && record.name) {
      return record.name;
    }
    if (typeof record.title === 'string' && record.title) {
      return record.title;
    }
    return '1 объект';
  }

  if (typeof payload === 'string') {
    return payload.slice(0, 80);
  }

  return 'нет данных';
};

const fetchDemoResource = async (targetId: DemoPredictorActionId): Promise<DemoMeasuredRequest> => {
  const url = DEMO_CATALOG_REQUESTS[targetId].url;
  const startedAt = nowMs();

  try {
    const response = await fetch(url, { cache: 'no-store' });
    const text = await response.text();
    const finishedAt = nowMs();

    let payload: unknown = text;
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }

    return {
      url,
      ok: response.ok,
      statusCode: response.status,
      durationMs: Math.max(0, Math.round(finishedAt - startedAt)),
      sizeBytes: text.length,
      summary: describePayload(payload),
      completedAt: Date.now(),
    };
  } catch (error) {
    const finishedAt = nowMs();
    return {
      url,
      ok: false,
      statusCode: null,
      durationMs: Math.max(0, Math.round(finishedAt - startedAt)),
      sizeBytes: 0,
      summary: `ошибка: ${error instanceof Error ? error.message : 'неизвестно'}`,
      completedAt: Date.now(),
    };
  }
};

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
  const [
    earlySignalKinematicFilterEnabled,
    setEarlySignalKinematicFilterEnabled,
  ] = useState(DEMO_PREDICTOR_CONFIG.behavior.earlySignalKinematicFilter);

  const sessionStatusRef = useRef<DemoPredictorSessionStatus>('idle');
  const prefetchEntriesRef = useRef(new Map<DemoPredictorActionId, DemoPrefetchEntry>());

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
      maxSequenceLength: 5,
      maxTargetCount: demoPredictorActionIds.length + 2,
      learningRate: 0.01,
      trainingStepsPerClick: 1,
      warmupMinObservations: 12,
      hybridHistoryWeightMax: 0.35,
    },
    behavior: predictorConfig.behavior,
  });

  const clearPrefetchEntries = useCallback((trackAsWaste: boolean) => {
    const pendingEntries = Array.from(prefetchEntriesRef.current.values());
    prefetchEntriesRef.current.clear();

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

  const markIntent = useCallback((intentContext: PredictorIntentContext<DemoPredictorActionId>) => {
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
    const requestPromise = fetchDemoResource(targetId);
    const entry: DemoPrefetchEntry = {
      targetId,
      url: DEMO_CATALOG_REQUESTS[targetId].url,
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
  }, [predictor]);

  const markOpen = useCallback((targetId: DemoPredictorActionId, result: PredictorActionResult) => {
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

    if (!shouldTrack) return;

    void (async () => {
      const clickStartedAt = nowMs();
      const entriesBeforeClick = Array.from(prefetchEntriesRef.current.values());
      const matchingEntry = prefetchEntriesRef.current.get(targetId) ?? null;
      const wasReadyBeforeClick = Boolean(
        matchingEntry &&
        matchingEntry.status === 'ready' &&
        typeof matchingEntry.completedAt === 'number' &&
        matchingEntry.completedAt <= clickTime,
      );

      let request = matchingEntry ? await matchingEntry.promise : await fetchDemoResource(targetId);
      let usedPrefetch = Boolean(matchingEntry) && request.ok;
      let baselineWaitMs = request.durationMs;
      let actualWaitMs = usedPrefetch
        ? wasReadyBeforeClick
          ? 0
          : Math.max(0, Math.round(nowMs() - clickStartedAt))
        : request.durationMs;

      if (matchingEntry && !request.ok) {
        request = await fetchDemoResource(targetId);
        usedPrefetch = false;
        baselineWaitMs = request.durationMs;
        actualWaitMs = request.durationMs;
      }

      const wastedPrefetches = entriesBeforeClick.length - (usedPrefetch ? 1 : 0);
      const savedWaitMs = Math.max(0, baselineWaitMs - actualWaitMs);

      prefetchEntriesRef.current.clear();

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
    })();
  }, []);

  const startSession = useCallback(() => {
    predictor.stop();
    predictor.reset();
    prefetchEntriesRef.current.clear();
    predictor.start();
    setSessionStatus('running');
    setStartedAt(Date.now());
    setFinishedAt(null);
    setOpenedTargetId(null);
    setPrefetchedAtByTargetId({});
    setRecentClicks([]);
    setPrefetchStats(createEmptyPrefetchStats());
  }, [predictor]);

  const finishSession = useCallback(() => {
    clearPrefetchEntries(true);
    predictor.stop();
    setSessionStatus((current) => (current === 'idle' ? 'idle' : 'finished'));
    setFinishedAt(Date.now());
  }, [clearPrefetchEntries, predictor]);

  const resetSession = useCallback(() => {
    predictor.stop();
    predictor.reset();
    prefetchEntriesRef.current.clear();
    setSessionStatus('idle');
    setStartedAt(null);
    setFinishedAt(null);
    setOpenedTargetId(null);
    setPrefetchedAtByTargetId({});
    setRecentClicks([]);
    setPrefetchStats(createEmptyPrefetchStats());
  }, [predictor]);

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
      startSession,
      finishSession,
      resetSession,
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
      recentClicks,
      resetSession,
      sessionStatus,
      startSession,
      startedAt,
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
