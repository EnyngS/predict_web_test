import { useCallback, useMemo, useState } from 'react';

import {
  HeuristicPredictionModel,
  type CandidateTrainingSample,
  type HeuristicModelInfo,
  type KeyValueStorage,
  type PredictionModelState,
} from '@diplom/predictor-core';

type UseExperimentPredictionModelOptions = {
  storage?: KeyValueStorage;
  storageKey?: string;
  model?: HeuristicPredictionModel;
};

export const useExperimentPredictionModel = (
  options?: UseExperimentPredictionModelOptions,
) => {
  const model = useMemo(
    () =>
      options?.model ??
      new HeuristicPredictionModel({
        storage: options?.storage,
        storageKey: options?.storageKey,
      }),
    [options?.model, options?.storage, options?.storageKey],
  );

  const [state, setState] = useState<PredictionModelState>(model.state);
  const [modelInfo, setModelInfo] = useState<HeuristicModelInfo | null>(
    model.getInfo(),
  );

  const train = useCallback(
    async (samples: CandidateTrainingSample[], outputSize: number) => {
      setState({ status: 'training' });

      try {
        const nextModelInfo = await model.prepare(samples, outputSize);
        setState({ ...model.state });
        setModelInfo(nextModelInfo);

        if (model.state.status === 'ready') {
          await model.save();
        }

        return model.state.status === 'ready';
      } catch (error) {
        console.error('Heuristic model prepare failed', error);
        setModelInfo(null);
        setState({ ...model.state, status: 'error', error: model.state.error });
        return false;
      }
    },
    [model],
  );

  const predict = useCallback(
    (features: number[]) => model.predict(features),
    [model],
  );

  const load = useCallback(async () => {
    await model.load();
    setState({ ...model.state });
    setModelInfo(model.getInfo());
  }, [model]);

  const reset = useCallback(async () => {
    await model.reset();
    setState({ ...model.state });
    setModelInfo(null);
  }, [model]);

  return {
    state,
    train,
    predict,
    load,
    reset,
    modelInfo,
  };
};
