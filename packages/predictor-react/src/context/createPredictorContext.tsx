import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';

import type {
  PredictorActionConfig,
  PredictorHandle,
} from '../hooks/usePredictor';

export const createPredictorContext = <ActionId extends string>() => {
  const PredictorContext = createContext<PredictorHandle<ActionId> | null>(null);

  const PredictorProvider = ({
    value,
    children,
  }: {
    value: PredictorHandle<ActionId>;
    children: ReactNode;
  }) => <PredictorContext.Provider value={value}>{children}</PredictorContext.Provider>;

  const usePredictorValue = () => {
    const value = useContext(PredictorContext);
    if (!value) {
      throw new Error('Predictor context is missing. Wrap subtree with PredictorProvider.');
    }
    return value;
  };

  const usePredictorAction = (
    targetId: ActionId,
    config?: PredictorActionConfig<ActionId>,
  ) => {
    const predictor = usePredictorValue();

    useEffect(() => {
      if (!config) return undefined;
      return predictor.actions.register(targetId, config);
    }, [config, predictor, targetId]);

    return useMemo(
      () => ({
        targetId,
        ref: predictor.actions.ref(targetId),
        state: predictor.actions.state(targetId),
        trigger: () => predictor.actions.trigger(targetId),
        commit: <Args extends unknown[]>(action?: (...args: Args) => void) =>
          predictor.actions.commit(targetId, action),
      }),
      [predictor, targetId],
    );
  };

  return {
    PredictorProvider,
    usePredictorValue,
    usePredictorAction,
  };
};

