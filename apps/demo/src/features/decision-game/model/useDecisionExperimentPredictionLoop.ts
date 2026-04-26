import { useEffect, type MutableRefObject } from 'react';

import {
  AlarmPolicy,
  buildFeaturePack,
  type AlarmStateSnapshot,
  type AlarmStats,
  type PredictionModelState,
  type PredictionState,
  type RawEvent,
  type TargetLayout,
} from '@diplom/predictor-core';
import type { Phase } from './types';

type BehaviorTrackerApi = {
  getRecentEvents: (windowMs: number, endTimeMs?: number) => RawEvent[];
  getStats: (windowMs: number) => { total: number; movePerSec: number };
};

type UseDecisionExperimentPredictionLoopParams = {
  phase: Phase;
  modelStatus: PredictionModelState['status'];
  currentRunId: string | null;
  isDev: boolean;
  behaviorTracker: BehaviorTrackerApi;
  sampleWindowMs: number;
  predictionIntervalMs: number;
  getLayout: () => TargetLayout[];
  candidateCount: number;
  predict: (features: number[]) => number[] | null;
  setPredictionState: (next: PredictionState) => void;
  createEmptyPredictionState: () => PredictionState;
  alarmPolicy: AlarmPolicy;
  setAlarmState: (next: AlarmStateSnapshot) => void;
  setAlarmStats: (next: AlarmStats) => void;
  lastPredictionRef: MutableRefObject<PredictionState>;
};

export const useDecisionExperimentPredictionLoop = ({
  phase,
  modelStatus,
  currentRunId,
  isDev,
  behaviorTracker,
  sampleWindowMs,
  predictionIntervalMs,
  getLayout,
  candidateCount,
  predict,
  setPredictionState,
  createEmptyPredictionState,
  alarmPolicy,
  setAlarmState,
  setAlarmStats,
  lastPredictionRef,
}: UseDecisionExperimentPredictionLoopParams) => {
  useEffect(() => {
    if (phase !== 'phase2' || modelStatus !== 'ready' || !currentRunId) {
      return undefined;
    }

    const id = globalThis.setInterval(() => {
      const now = Date.now();
      const events = behaviorTracker
        .getRecentEvents(sampleWindowMs)
        .filter((event) => event.type === 'move');
      const featurePack = buildFeaturePack(events, getLayout(), candidateCount);

      if (!featurePack) {
        setPredictionState(createEmptyPredictionState());
      } else {
        const candidateTargetIds = featurePack.candidateTargetIds;
        const probabilities = predict(featurePack.features);

        if (
          !probabilities ||
          probabilities.length !== candidateCount ||
          !candidateTargetIds.length
        ) {
          setPredictionState(createEmptyPredictionState());
        } else {
          let topIndex = -1;
          let topValue = -Infinity;

          probabilities.forEach((value, index) => {
            if (value > topValue) {
              topValue = value;
              topIndex = index;
            }
          });

          setPredictionState({
            predictedTargetId:
              topIndex >= 0 ? candidateTargetIds[topIndex] ?? null : null,
            confidence: topIndex >= 0 ? probabilities[topIndex] ?? null : null,
            candidateTargetIds,
          });
        }
      }

      const tickResult = alarmPolicy.updateTick({
        targetId: lastPredictionRef.current.predictedTargetId,
        confidence: lastPredictionRef.current.confidence,
        t: now,
      });
      setAlarmState(tickResult.state);
      setAlarmStats(tickResult.stats);
    }, predictionIntervalMs);

    return () => globalThis.clearInterval(id);
  }, [
    alarmPolicy,
    behaviorTracker,
    candidateCount,
    createEmptyPredictionState,
    currentRunId,
    getLayout,
    lastPredictionRef,
    modelStatus,
    phase,
    predict,
    predictionIntervalMs,
    sampleWindowMs,
    setAlarmState,
    setAlarmStats,
    setPredictionState,
  ]);

  useEffect(() => {
    if (!isDev || phase !== 'phase1') {
      return undefined;
    }

    const id = globalThis.setInterval(() => {
      const stats = behaviorTracker.getStats(1000);
      console.debug(
        '[decision-game][phase1] buffer',
        stats.total,
        'moves/sec',
        stats.movePerSec.toFixed(1),
      );
    }, 3000);

    return () => globalThis.clearInterval(id);
  }, [behaviorTracker, isDev, phase]);
};

