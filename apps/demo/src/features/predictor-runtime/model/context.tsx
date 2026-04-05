import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import {
  createPredictorContext,
  definePredictorActionIds,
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

export type DemoPredictorRuntimeValue = {
  sessionStatus: DemoPredictorSessionStatus;
  startedAt: number | null;
  finishedAt: number | null;
  openedTargetId: DemoPredictorActionId | null;
  prefetchedAtByTargetId: Partial<Record<DemoPredictorActionId, number>>;
  startSession: () => void;
  finishSession: () => void;
  resetSession: () => void;
  markIntent: (targetId: DemoPredictorActionId) => void;
  markOpen: (targetId: DemoPredictorActionId) => void;
};

const {
  PredictorProvider: BasePredictorProvider,
  usePredictorValue,
  usePredictorAction,
} = createPredictorContext<DemoPredictorActionId>();

const DemoPredictorRuntimeContext = createContext<DemoPredictorRuntimeValue | null>(null);

export const DemoPredictorProvider = ({ children }: PropsWithChildren) => {
  const predictor = usePredictor<DemoPredictorActionId>({
    strategy: 'hybrid',
    autoStart: false,
  });
  const [sessionStatus, setSessionStatus] =
    useState<DemoPredictorSessionStatus>('idle');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [openedTargetId, setOpenedTargetId] =
    useState<DemoPredictorActionId | null>(null);
  const [prefetchedAtByTargetId, setPrefetchedAtByTargetId] = useState<
    Partial<Record<DemoPredictorActionId, number>>
  >({});

  const markIntent = useCallback((targetId: DemoPredictorActionId) => {
    setPrefetchedAtByTargetId((current) => ({
      ...current,
      [targetId]: Date.now(),
    }));
  }, []);

  const markOpen = useCallback((targetId: DemoPredictorActionId) => {
    setOpenedTargetId(targetId);
  }, []);

  const startSession = useCallback(() => {
    predictor.reset();
    predictor.start();
    setSessionStatus('running');
    setStartedAt(Date.now());
    setFinishedAt(null);
    setOpenedTargetId(null);
    setPrefetchedAtByTargetId({});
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
  }, [predictor]);

  const runtimeValue = useMemo<DemoPredictorRuntimeValue>(
    () => ({
      sessionStatus,
      startedAt,
      finishedAt,
      openedTargetId,
      prefetchedAtByTargetId,
      startSession,
      finishSession,
      resetSession,
      markIntent,
      markOpen,
    }),
    [
      finishSession,
      markIntent,
      markOpen,
      openedTargetId,
      prefetchedAtByTargetId,
      resetSession,
      sessionStatus,
      startSession,
      startedAt,
      finishedAt,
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

export const useDemoPredictor = usePredictorValue;
export const useDemoPredictorAction = usePredictorAction;

export const useDemoPredictorRuntime = () => {
  const value = useContext(DemoPredictorRuntimeContext);
  if (!value) {
    throw new Error('Demo predictor runtime context is missing.');
  }
  return value;
};
