import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  type DemoPredictorActionId,
  useDemoPredictorAction as usePredictorAction,
  useDemoPredictorRuntime,
} from '../../../features/predictor-runtime/model/context';

type UseCrmTargetActionOptions = {
  onComplete?: () => void | Promise<void>;
};

export const useCrmTargetAction = (
  targetId: DemoPredictorActionId,
  options: UseCrmTargetActionOptions = {},
) => {
  const runtime = useDemoPredictorRuntime();
  const [loading, setLoading] = useState(false);
  const { onComplete } = options;
  const { config, markIntent, markOpen } = runtime;

  const actionConfig = useMemo(
    () => ({
      minConfidence: config.intentMinConfidence,
      onIntent: markIntent,
    }),
    [config.intentMinConfidence, markIntent],
  );

  const action = usePredictorAction(targetId, actionConfig);

  const run = useCallback(async () => {
    if (loading) return;

    setLoading(true);

    try {
      const result = action.trigger();
      await markOpen(targetId, result);
      await onComplete?.();
    } finally {
      setLoading(false);
    }
  }, [action, loading, markOpen, onComplete, targetId]);

  return {
    ref: action.ref,
    loading,
    run,
  };
};

export const useCrmNavigationAction = (
  targetId: DemoPredictorActionId,
  to: string,
) => {
  const navigate = useNavigate();
  const onComplete = useCallback(() => {
    navigate(to);
  }, [navigate, to]);

  return useCrmTargetAction(targetId, { onComplete });
};
