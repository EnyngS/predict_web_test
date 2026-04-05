import { useCallback, useMemo, useState } from 'react';

import {
  DEFAULT_VALIDATION_SPLIT,
  PredictionModel,
  type CandidateTrainingSample,
  type KeyValueStorage,
  type PredictionModelState,
  type TrainingEpochLog,
  type TrainingStats,
} from '@diplom/predictor-core';

type UseExperimentPredictionModelOptions = {
  storage?: KeyValueStorage;
  storageKey?: string;
  model?: PredictionModel;
};

export const useExperimentPredictionModel = (options?: UseExperimentPredictionModelOptions) => {
  const model = useMemo(
    () =>
      options?.model ??
      new PredictionModel({
        storage: options?.storage,
        storageKey: options?.storageKey,
      }),
    [options?.model, options?.storage, options?.storageKey],
  );

  const [state, setState] = useState<PredictionModelState>(model.state);
  const [trainingHistory, setTrainingHistory] = useState<TrainingEpochLog[]>([]);
  const [trainingStats, setTrainingStats] = useState<TrainingStats | null>(null);

  const train = useCallback(
    async (samples: CandidateTrainingSample[], outputSize: number) => {
      setState({ status: 'training' });
      setTrainingHistory([]);

      if (samples.length) {
        const featureSize = samples[0]?.features.length ?? 0;
        const valCount = Math.floor(samples.length * DEFAULT_VALIDATION_SPLIT);
        const trainCount = samples.length - valCount;
        setTrainingStats({
          trainCount,
          valCount,
          outputSize,
          featureSize,
        });
      } else {
        setTrainingStats(null);
      }

      try {
        const history = await model.train(samples, outputSize, {
          onEpochLog: (log) =>
            setTrainingHistory((prev) => {
              const next = [...prev, log];
              return next.slice(-240);
            }),
          onTrainEnd: (logs) => setTrainingHistory(logs.slice(-240)),
        });
        setTrainingHistory(history.slice(-240));
        setState({ ...model.state });
        if (model.state.status === 'ready') {
          await model.save();
        }
        return model.state.status === 'ready';
      } catch (error) {
        console.error('Model training failed', error);
        setState({ ...model.state, status: 'error', error: model.state.error });
        return false;
      }
    },
    [model],
  );

  const predict = useCallback(
    (features: number[]) => {
      return model.predict(features);
    },
    [model],
  );

  const load = useCallback(async () => {
    await model.load();
    setState({ ...model.state });
  }, [model]);

  const reset = useCallback(async () => {
    await model.reset();
    setState({ ...model.state });
    setTrainingHistory([]);
    setTrainingStats(null);
  }, [model]);

  const resetTrainingHistory = useCallback(() => setTrainingHistory([]), []);

  return {
    state,
    train,
    predict,
    load,
    reset,
    trainingHistory,
    trainingStats,
    resetTrainingHistory,
  };
};
