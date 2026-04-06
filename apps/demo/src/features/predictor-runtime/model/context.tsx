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
  };
};

export const DEMO_PREDICTOR_CONFIG: DemoPredictorRuntimeConfig = {
  defaultStrategy: 'hybrid-neural',
  candidateCount: 6,
  intentMinConfidence: 0.72,
  behavior: {
    throttleMs: 70,
    sampleWindowMs: 1000,
    predictionIntervalMs: 200,
    clickPredictionLeadMs: 0,
  },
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
};

export type DemoPredictorRuntimeValue = {
  config: DemoPredictorRuntimeConfig;
  sessionStatus: DemoPredictorSessionStatus;
  startedAt: number | null;
  finishedAt: number | null;
  openedTargetId: DemoPredictorActionId | null;
  prefetchedAtByTargetId: Partial<Record<DemoPredictorActionId, number>>;
  signalCount: number;
  clicksWithSignal: number;
  recentClicks: DemoPredictorClickLogItem[];
  startSession: () => void;
  finishSession: () => void;
  resetSession: () => void;
  markIntent: (targetId: DemoPredictorActionId) => void;
  markOpen: (targetId: DemoPredictorActionId, result: PredictorActionResult) => void;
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

const DemoPredictorProvider = ({ children }: PropsWithChildren) => {
  const [sessionStatus, setSessionStatus] =
    useState<DemoPredictorSessionStatus>('idle');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [openedTargetId, setOpenedTargetId] =
    useState<DemoPredictorActionId | null>(null);
  const [prefetchedAtByTargetId, setPrefetchedAtByTargetId] = useState<
    Partial<Record<DemoPredictorActionId, number>>
  >({});
  const [signalCount, setSignalCount] = useState(0);
  const [clicksWithSignal, setClicksWithSignal] = useState(0);
  const [recentClicks, setRecentClicks] = useState<DemoPredictorClickLogItem[]>([]);

  const sessionStatusRef = useRef<DemoPredictorSessionStatus>('idle');
  const prefetchedAtRef = useRef<Partial<Record<DemoPredictorActionId, number>>>({});

  useEffect(() => {
    sessionStatusRef.current = sessionStatus;
  }, [sessionStatus]);

  useEffect(() => {
    prefetchedAtRef.current = prefetchedAtByTargetId;
  }, [prefetchedAtByTargetId]);

  const predictor = usePredictor<DemoPredictorActionId>({
    strategy: DEMO_PREDICTOR_CONFIG.defaultStrategy,
    autoStart: false,
    candidateCount: DEMO_PREDICTOR_CONFIG.candidateCount,
    behavior: DEMO_PREDICTOR_CONFIG.behavior,
  });

  const markIntent = useCallback((targetId: DemoPredictorActionId) => {
    const now = Date.now();
    setPrefetchedAtByTargetId((current) => ({
      ...current,
      [targetId]: now,
    }));

    if (sessionStatusRef.current !== 'running') return;
    setSignalCount((current) => current + 1);
  }, []);

  const markOpen = useCallback((targetId: DemoPredictorActionId, result: PredictorActionResult) => {
    setOpenedTargetId(targetId);

    if (sessionStatusRef.current !== 'running') return;

    const hadSignal = Boolean(prefetchedAtRef.current[targetId]);
    if (hadSignal) {
      setClicksWithSignal((current) => current + 1);
    }

    setRecentClicks((current) =>
      capList(
        [
          ...current,
          {
            t: Date.now(),
            source: result.prediction.source,
            actualTargetId: targetId,
            predictedTargetId: result.prediction.predictedTargetId,
            confidence: result.prediction.confidence,
            isCorrect: result.click.isCorrect,
            hadSignal,
            leadMs: result.click.leadMs ?? null,
            mouseTargetId: result.prediction.mouse.predictedTargetId,
            mouseConfidence: result.prediction.mouse.confidence,
            historyTargetId: result.prediction.history.predictedTargetId,
            historyConfidence: result.prediction.history.confidence,
            historyModel: result.prediction.history.model,
            historyWeight: result.prediction.blend.historyWeight,
            mouseWeight: result.prediction.blend.mouseWeight,
            historyContext: [...result.prediction.history.context],
          },
        ],
        MAX_CLICK_LOG,
      ),
    );
  }, []);

  const startSession = useCallback(() => {
    predictor.reset();
    predictor.start();
    setSessionStatus('running');
    setStartedAt(Date.now());
    setFinishedAt(null);
    setOpenedTargetId(null);
    setPrefetchedAtByTargetId({});
    setSignalCount(0);
    setClicksWithSignal(0);
    setRecentClicks([]);
  }, [predictor]);

  const finishSession = useCallback(() => {
    predictor.stop();
    setSessionStatus((current) => (current === 'idle' ? 'idle' : 'finished'));
    setFinishedAt(Date.now());
  }, [predictor]);

  const resetSession = useCallback(() => {
    predictor.reset();
    predictor.stop();
    setSessionStatus('idle');
    setStartedAt(null);
    setFinishedAt(null);
    setOpenedTargetId(null);
    setPrefetchedAtByTargetId({});
    setSignalCount(0);
    setClicksWithSignal(0);
    setRecentClicks([]);
  }, [predictor]);

  const runtimeValue = useMemo<DemoPredictorRuntimeValue>(
    () => ({
      config: DEMO_PREDICTOR_CONFIG,
      sessionStatus,
      startedAt,
      finishedAt,
      openedTargetId,
      prefetchedAtByTargetId,
      signalCount,
      clicksWithSignal,
      recentClicks,
      startSession,
      finishSession,
      resetSession,
      markIntent,
      markOpen,
    }),
    [
      clicksWithSignal,
      finishSession,
      finishedAt,
      markIntent,
      markOpen,
      openedTargetId,
      prefetchedAtByTargetId,
      recentClicks,
      resetSession,
      sessionStatus,
      signalCount,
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

export { DemoPredictorProvider };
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
