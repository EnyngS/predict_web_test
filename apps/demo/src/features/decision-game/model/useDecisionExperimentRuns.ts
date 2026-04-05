import { useCallback, useMemo, useRef, useState } from 'react';

import {
  computeAlarmMetrics,
  computeClickMetrics,
  type ClickOutcome,
  type AlarmOutcome,
} from '@diplom/predictor-core';
import type { Phase2Run, RunMetrics } from './types';

import { capItems } from './helpers';

const MAX_DIAGNOSTIC_ITEMS = 500;

export const useDecisionExperimentRuns = () => {
  const [phase2Runs, setPhase2Runs] = useState<Phase2Run[]>([]);
  const [currentRunId, setCurrentRunId] = useState<string | null>(null);
  const [phase2Results, setPhase2Results] = useState<AlarmOutcome[]>([]);
  const [clickOutcomes, setClickOutcomes] = useState<ClickOutcome[]>([]);
  const runSequenceRef = useRef(0);
  const outcomesRef = useRef<AlarmOutcome[]>([]);
  const clickOutcomesRef = useRef<ClickOutcome[]>([]);

  const clearRunData = useCallback(() => {
    outcomesRef.current = [];
    clickOutcomesRef.current = [];
    setPhase2Results([]);
    setClickOutcomes([]);
  }, []);

  const clearRuns = useCallback(
    (options?: { resetSequence?: boolean }) => {
      if (options?.resetSequence) {
        runSequenceRef.current = 0;
      }
      setPhase2Runs([]);
      setCurrentRunId(null);
      clearRunData();
    },
    [clearRunData],
  );

  const setOutcomes = useCallback(
    (nextOutcomes: AlarmOutcome[]) => {
      const capped = capItems(nextOutcomes, MAX_DIAGNOSTIC_ITEMS);
      outcomesRef.current = capped;
      setPhase2Results(capped);

      if (currentRunId) {
        setPhase2Runs((runs) =>
          runs.map((run) =>
            run.runId === currentRunId
              ? {
                  ...run,
                  outcomes: capped,
                  metrics: computeAlarmMetrics(capped),
                }
              : run,
          ),
        );
      }

      return capped;
    },
    [currentRunId],
  );

  const pushClickOutcome = useCallback(
    (outcome: ClickOutcome) => {
      const next = capItems([...clickOutcomesRef.current, outcome], MAX_DIAGNOSTIC_ITEMS);
      clickOutcomesRef.current = next;
      setClickOutcomes(next);

      if (currentRunId) {
        const metrics = computeClickMetrics(next);
        setPhase2Runs((runs) =>
          runs.map((run) =>
            run.runId === currentRunId
              ? { ...run, clickMetrics: metrics }
              : run,
          ),
        );
      }

      return next;
    },
    [currentRunId],
  );

  const startRun = useCallback(() => {
    runSequenceRef.current += 1;
    const runId = `run-${runSequenceRef.current}`;

    setCurrentRunId(runId);
    clearRunData();
    setPhase2Runs((runs) => [
      ...runs,
      {
        runId,
        startedAt: Date.now(),
        outcomes: [],
        metrics: computeAlarmMetrics([]),
        clickMetrics: computeClickMetrics([]),
      },
    ]);

    return runId;
  }, [clearRunData]);

  const finalizeCurrentRun = useCallback(
    ({
      finishedAt,
      outcomes,
      clicks,
    }: {
      finishedAt: number;
      outcomes: AlarmOutcome[];
      clicks: ClickOutcome[];
    }) => {
      const alarmMetrics = computeAlarmMetrics(outcomes);
      const clickMetrics = computeClickMetrics(clicks);
      let updatedRuns = phase2Runs;
      let runNumber: number | undefined;

      if (currentRunId) {
        updatedRuns = phase2Runs.map((run) =>
          run.runId === currentRunId
            ? {
                ...run,
                finishedAt,
                outcomes,
                metrics: alarmMetrics,
                clickMetrics,
              }
            : run,
        );
        setPhase2Runs(updatedRuns);
        const runIndex = updatedRuns.findIndex((run) => run.runId === currentRunId);
        runNumber = runIndex >= 0 ? runIndex + 1 : undefined;
      }

      setCurrentRunId(null);

      return {
        updatedRuns,
        runId: currentRunId ?? undefined,
        runNumber,
      };
    },
    [currentRunId, phase2Runs],
  );

  const runMetrics = useMemo<RunMetrics[]>(
    () =>
      phase2Runs.map((run, idx) => ({
        runId: idx + 1,
        startedAt: run.startedAt,
        finishedAt: run.finishedAt,
        accuracy: run.clickMetrics.accuracy,
        precision: run.metrics.precision,
        recall: run.metrics.recall,
        avgLeadMs: run.metrics.avgLeadTimeMs ?? undefined,
        outcomesCount: run.outcomes.length,
      })),
    [phase2Runs],
  );

  const currentRunNumber = currentRunId
    ? phase2Runs.findIndex((run) => run.runId === currentRunId) + 1 || null
    : null;

  return {
    phase2Runs,
    currentRunId,
    currentRunNumber,
    phase2Results,
    clickOutcomes,
    runCount: phase2Runs.length,
    runMetrics,
    startRun,
    clearRuns,
    clearRunData,
    setOutcomes,
    pushClickOutcome,
    getOutcomes: () => outcomesRef.current,
    getClickOutcomes: () => clickOutcomesRef.current,
    finalizeCurrentRun,
  };
};

