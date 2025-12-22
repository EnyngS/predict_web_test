import { useCallback, useMemo, useState } from 'react';

import { PredictionModel, type PredictionModelState } from '../model/predictionModel';
import type { CandidateTrainingSample } from '../model/types';

export const usePredictionModel = () => {
  const model = useMemo(() => new PredictionModel(), []);
  const [state, setState] = useState<PredictionModelState>(model.state);

  const train = useCallback(
    async (samples: CandidateTrainingSample[], outputSize: number) => {
      setState({ status: 'training' });
      await model.train(samples, outputSize);
      setState({ ...model.state });
      if (model.state.status === 'ready') {
        await model.save();
      }
      return model.state.status === 'ready';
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
  }, [model]);

  return {
    state,
    train,
    predict,
    load,
    reset,
  };
};
