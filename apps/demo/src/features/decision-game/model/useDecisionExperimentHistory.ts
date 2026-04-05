import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  applyHistoryBonus,
  HistoryPrior,
  type KeyValueStorage,
} from '@diplom/predictor-core';

export type DecisionExperimentHistoryOptions = {
  storageKey: string;
  pageKey: string;
  decay: number;
  maxTargets: number;
  weakConfidenceThreshold: number;
  bonusWeight: number;
  saveDebounceMs: number;
  enabledByDefault: boolean;
  storage: KeyValueStorage;
};

export const useDecisionExperimentHistory = ({
  storageKey,
  pageKey,
  decay,
  maxTargets,
  weakConfidenceThreshold,
  bonusWeight,
  saveDebounceMs,
  enabledByDefault,
  storage,
}: DecisionExperimentHistoryOptions) => {
  const historyPrior = useMemo(
    () =>
      new HistoryPrior(storageKey, pageKey, {
        decay,
        maxTargets,
        storage,
      }),
    [decay, maxTargets, pageKey, storage, storageKey],
  );

  const [historyEnabled, setHistoryEnabled] = useState(enabledByDefault);
  const [historyTop, setHistoryTop] = useState<{ id: string; score: number } | null>(null);
  const [historyLastClickId, setHistoryLastClickId] = useState<string | null>(null);
  const [historyStats, setHistoryStats] = useState({ overrides: 0, totalTicks: 0 });
  const historyStatsRef = useRef({ overrides: 0, totalTicks: 0 });
  const historySaveTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;

    void historyPrior.load().then(() => {
      if (cancelled) return;
      setHistoryLastClickId(historyPrior.getLastTargetId());
    });

    return () => {
      cancelled = true;
    };
  }, [historyPrior]);

  useEffect(
    () => () => {
      if (historySaveTimerRef.current) {
        globalThis.clearTimeout(historySaveTimerRef.current);
        historySaveTimerRef.current = null;
      }
    },
    [],
  );

  const scheduleHistorySave = useCallback(() => {
    if (historySaveTimerRef.current) {
      globalThis.clearTimeout(historySaveTimerRef.current);
    }

    historySaveTimerRef.current = globalThis.setTimeout(() => {
      void historyPrior.save();
      historySaveTimerRef.current = null;
    }, saveDebounceMs);
  }, [historyPrior, saveDebounceMs]);

  const clearTop = useCallback(() => {
    setHistoryTop(null);
  }, []);

  const resetStats = useCallback(() => {
    historyStatsRef.current = { overrides: 0, totalTicks: 0 };
    setHistoryStats(historyStatsRef.current);
  }, []);

  const recordClick = useCallback(
    (targetId: string) => {
      historyPrior.recordClick(targetId);
      setHistoryLastClickId(targetId);
      scheduleHistorySave();
    },
    [historyPrior, scheduleHistorySave],
  );

  const applyToPrediction = useCallback(
    ({
      basePredictedId,
      baseConfidence,
      candidateIds,
      trackStats = false,
    }: {
      basePredictedId: string | null;
      baseConfidence: number | null;
      candidateIds: string[];
      trackStats?: boolean;
    }) => {
      const historyResult = candidateIds.length
        ? historyPrior.getScores(candidateIds)
        : null;
      const historyTopEntry = historyResult?.debug.top[0];

      setHistoryTop(
        historyTopEntry && historyTopEntry.s > 0
          ? { id: historyTopEntry.id, score: historyTopEntry.s }
          : null,
      );

      if (!historyEnabled || !historyResult) {
        return {
          predictedTargetId: basePredictedId,
          confidence: baseConfidence,
          historyResult,
          historyOverride: false,
        };
      }

      const hybrid = applyHistoryBonus({
        basePredictedId,
        baseConfidence,
        candidateIds,
        historyScores: historyResult.scores,
        options: {
          weakConfidenceThreshold,
          bonusWeight,
        },
      });

      const historyOverride = Boolean(
        basePredictedId &&
          hybrid.predictedId &&
          hybrid.predictedId !== basePredictedId,
      );

      if (trackStats) {
        const nextTotal = historyStatsRef.current.totalTicks + 1;
        const nextOverrides =
          historyStatsRef.current.overrides + (historyOverride ? 1 : 0);

        historyStatsRef.current = {
          totalTicks: nextTotal,
          overrides: nextOverrides,
        };
        setHistoryStats(historyStatsRef.current);
      }

      return {
        predictedTargetId: hybrid.predictedId,
        confidence: hybrid.confidence,
        historyResult,
        historyOverride,
      };
    },
    [bonusWeight, historyEnabled, historyPrior, weakConfidenceThreshold],
  );

  return {
    historyPrior,
    historyEnabled,
    setHistoryEnabled,
    historyTop,
    historyLastClickId,
    historyOverrides: historyStats.overrides,
    historyTotalTicks: historyStats.totalTicks,
    clearTop,
    resetStats,
    recordClick,
    applyToPrediction,
  };
};
