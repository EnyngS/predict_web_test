import { useMemo } from 'react';

import {
  computeAlarmMetrics,
  computeClickMetrics,
  type ClickOutcome,
  type AlarmOutcome,
} from '@diplom/predictor-core';

export const useDecisionExperimentMetrics = (
  phase2Results: AlarmOutcome[],
  clickOutcomes: ClickOutcome[],
) => {
  const alarmMetrics = useMemo(
    () => computeAlarmMetrics(phase2Results),
    [phase2Results],
  );
  const clickMetrics = useMemo(
    () => computeClickMetrics(clickOutcomes),
    [clickOutcomes],
  );

  const precisionRecallByThreshold = useMemo(() => {
    const thresholds = [0.5, 0.6, 0.7, 0.8, 0.9, 0.95];
    const totalPositives =
      phase2Results.filter((item) => item.type === 'TP').length +
      phase2Results.filter((item) => item.type === 'FN').length;
    const tpWithConfidence = phase2Results.filter(
      (item): item is AlarmOutcome & { confidence: number } =>
        item.type === 'TP' && typeof item.confidence === 'number',
    );
    const fpWithConfidence = phase2Results.filter(
      (item): item is AlarmOutcome & { confidence: number } =>
        item.type === 'FP' && typeof item.confidence === 'number',
    );

    return thresholds.map((threshold) => {
      const tpCount = tpWithConfidence.filter(
        (item) => item.confidence >= threshold,
      ).length;
      const fpCount = fpWithConfidence.filter(
        (item) => item.confidence >= threshold,
      ).length;

      return {
        threshold,
        precision: tpCount + fpCount > 0 ? tpCount / (tpCount + fpCount) : 0,
        recall: totalPositives > 0 ? tpCount / totalPositives : 0,
      };
    });
  }, [phase2Results]);

  return {
    alarmMetrics,
    clickMetrics,
    precisionRecallByThreshold,
  };
};
