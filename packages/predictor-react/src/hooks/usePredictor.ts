import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  AlarmPolicy,
  CLICK_PREDICTION_LEAD_MS,
  MOVE_THROTTLE_MS,
  PREDICTION_INTERVAL_MS,
  SAMPLE_WINDOW_MS,
  applyHistoryBonus,
  buildFeaturePack,
  type AlarmStateSnapshot,
  type AlarmStats,
  type ClickOutcome,
  type HistoryPrior,
  type KeyValueStorage,
  type Phase2Result,
  type PredictionState,
  type TargetLayout,
} from '@diplom/predictor-core';
import { createBrowserStorage } from '../adapters/browserStorage';
import {
  createWindowEventAdapter,
  type EventSourceAdapter,
} from '../adapters/windowEventAdapter';
import { useBehaviorTracker } from './useBehaviorTracker';
import { usePredictionModel } from './usePredictionModel';

type UsePredictorOptions = {
  candidateCount: number;
  getLayout: () => TargetLayout[];
  eventSource?: EventSourceAdapter;
  storage?: KeyValueStorage;
  historyPrior?: HistoryPrior;
  historyEnabled?: boolean;
  weakConfidenceThreshold?: number;
  bonusWeight?: number;
  throttleMs?: number;
  sampleWindowMs?: number;
  predictionIntervalMs?: number;
  clickPredictionLeadMs?: number;
  onPrediction?: (prediction: PredictionState) => void;
  onAlarmState?: (state: AlarmStateSnapshot, stats: AlarmStats) => void;
};

const createEmptyPredictionState = (): PredictionState => ({
  predictedTargetId: null,
  confidence: null,
  candidateTargetIds: [],
});

export const usePredictor = ({
  candidateCount,
  getLayout,
  eventSource,
  storage,
  historyPrior,
  historyEnabled = true,
  weakConfidenceThreshold = 0.3,
  bonusWeight = 0.5,
  throttleMs = MOVE_THROTTLE_MS,
  sampleWindowMs = SAMPLE_WINDOW_MS,
  predictionIntervalMs = PREDICTION_INTERVAL_MS,
  clickPredictionLeadMs = CLICK_PREDICTION_LEAD_MS,
  onPrediction,
  onAlarmState,
}: UsePredictorOptions) => {
  const defaultEventSource = useMemo(() => createWindowEventAdapter(), []);
  const defaultStorage = useMemo(() => createBrowserStorage(), []);
  const resolvedEventSource = eventSource ?? defaultEventSource;
  const resolvedStorage = storage ?? defaultStorage;

  const behaviorTracker = useBehaviorTracker({
    throttleMs,
    eventSource: resolvedEventSource,
  });
  const {
    state: modelState,
    predict,
    train,
    load,
    reset: resetModel,
    trainingHistory,
    trainingStats,
    resetTrainingHistory,
  } = usePredictionModel({ storage: resolvedStorage });

  const alarmPolicy = useMemo(() => new AlarmPolicy(), []);
  const [running, setRunning] = useState(false);
  const [lastPrediction, setLastPrediction] = useState<PredictionState>(createEmptyPredictionState);
  const [alarmState, setAlarmState] = useState<AlarmStateSnapshot>(() => alarmPolicy.getState());
  const [alarmStats, setAlarmStats] = useState<AlarmStats>(() => alarmPolicy.getStats());

  const setPredictionState = useCallback(
    (next: PredictionState) => {
      setLastPrediction(next);
      onPrediction?.(next);
    },
    [onPrediction],
  );

  const updateAlarmState = useCallback(
    (time?: number) => {
      const nextState = alarmPolicy.getState(time);
      const nextStats = alarmPolicy.getStats();
      setAlarmState(nextState);
      setAlarmStats(nextStats);
      onAlarmState?.(nextState, nextStats);
    },
    [alarmPolicy, onAlarmState],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!historyPrior) return;
    void historyPrior.load();
  }, [historyPrior]);

  useEffect(() => {
    if (!running) {
      behaviorTracker.stop();
      return;
    }
    behaviorTracker.start();
    return () => behaviorTracker.stop();
  }, [behaviorTracker, running]);

  useEffect(() => {
    if (!running || modelState.status !== 'ready') return undefined;

    const id = globalThis.setInterval(() => {
      const now = Date.now();
      const events = behaviorTracker
        .getRecentEvents(sampleWindowMs)
        .filter((event) => event.type === 'move');

      const featurePack = buildFeaturePack(events, getLayout(), candidateCount);
      if (!featurePack) {
        setPredictionState(createEmptyPredictionState());
        const tickResult = alarmPolicy.updateTick({ targetId: null, confidence: null, t: now });
        setAlarmState(tickResult.state);
        setAlarmStats(tickResult.stats);
        onAlarmState?.(tickResult.state, tickResult.stats);
        return;
      }

      const probabilities = predict(featurePack.features);
      if (!probabilities || probabilities.length !== candidateCount) {
        setPredictionState(createEmptyPredictionState());
        const tickResult = alarmPolicy.updateTick({ targetId: null, confidence: null, t: now });
        setAlarmState(tickResult.state);
        setAlarmStats(tickResult.stats);
        onAlarmState?.(tickResult.state, tickResult.stats);
        return;
      }

      let top1Idx = -1;
      let top1Val = -Infinity;
      probabilities.forEach((value, idx) => {
        if (value > top1Val) {
          top1Val = value;
          top1Idx = idx;
        }
      });

      const candidateTargetIds = featurePack.candidateTargetIds;
      const basePredictedId = top1Idx >= 0 ? candidateTargetIds[top1Idx] ?? null : null;
      const baseConfidence = top1Idx >= 0 ? probabilities[top1Idx] ?? null : null;

      let predictedTargetId = basePredictedId;
      let confidence = baseConfidence;

      if (historyEnabled && historyPrior && candidateTargetIds.length) {
        const historyResult = historyPrior.getScores(candidateTargetIds);
        const hybrid = applyHistoryBonus({
          basePredictedId,
          baseConfidence,
          candidateIds: candidateTargetIds,
          historyScores: historyResult.scores,
          options: {
            weakConfidenceThreshold,
            bonusWeight,
          },
        });
        predictedTargetId = hybrid.predictedId;
        confidence = hybrid.confidence;
      }

      const predictionState: PredictionState = {
        predictedTargetId,
        confidence,
        candidateTargetIds,
      };
      setPredictionState(predictionState);

      const tickResult = alarmPolicy.updateTick({
        targetId: predictedTargetId,
        confidence,
        t: now,
      });
      setAlarmState(tickResult.state);
      setAlarmStats(tickResult.stats);
      onAlarmState?.(tickResult.state, tickResult.stats);
    }, predictionIntervalMs);

    return () => globalThis.clearInterval(id);
  }, [
    alarmPolicy,
    behaviorTracker,
    bonusWeight,
    candidateCount,
    getLayout,
    historyEnabled,
    historyPrior,
    modelState.status,
    onAlarmState,
    predict,
    predictionIntervalMs,
    running,
    sampleWindowMs,
    setPredictionState,
    weakConfidenceThreshold,
  ]);

  const start = useCallback(() => {
    setRunning(true);
  }, []);

  const stop = useCallback(() => {
    setRunning(false);
  }, []);

  const clear = useCallback(() => {
    behaviorTracker.clear();
  }, [behaviorTracker]);

  const reset = useCallback(async () => {
    setRunning(false);
    behaviorTracker.stop();
    behaviorTracker.clear();
    alarmPolicy.reset();
    updateAlarmState();
    setPredictionState(createEmptyPredictionState());
    await resetModel();
    resetTrainingHistory();
  }, [
    alarmPolicy,
    behaviorTracker,
    resetModel,
    resetTrainingHistory,
    setPredictionState,
    updateAlarmState,
  ]);

  const handleChoice = useCallback(
    (targetId: string): { click: ClickOutcome; outcomes: Phase2Result[] } => {
      const tClick = Date.now();
      const clickTime = resolvedEventSource.now();
      const sampleEndMs = Math.max(0, clickTime - clickPredictionLeadMs);
      const events = behaviorTracker.getRecentEvents(sampleWindowMs, sampleEndMs);
      const featurePack = buildFeaturePack(events, getLayout(), candidateCount);
      const probabilities = featurePack ? predict(featurePack.features) : null;

      let predictedTargetId: string | null = null;
      let confidence: number | null = null;

      if (featurePack && probabilities && probabilities.length === candidateCount) {
        const topIndex = probabilities.reduce(
          (best, value, index) => (value > probabilities[best] ? index : best),
          0,
        );
        predictedTargetId = featurePack.candidateTargetIds[topIndex] ?? null;
        confidence = probabilities[topIndex] ?? null;
      }

      const alarmClick = alarmPolicy.onClick(targetId, tClick);
      setAlarmState(alarmClick.state);
      setAlarmStats(alarmClick.stats);
      onAlarmState?.(alarmClick.state, alarmClick.stats);

      let leadMs: number | null = null;
      const outcomes = alarmClick.outcomes.map((outcome) => {
        if (outcome.type === 'TP') {
          leadMs = outcome.leadTimeMs;
          return {
            type: 'TP',
            tAlarm: outcome.alarm.firedAt,
            tClick,
            actualTargetId: targetId,
            predictedTargetId: outcome.alarm.targetId,
            confidence: outcome.alarm.confidence,
            leadTimeMs: outcome.leadTimeMs,
          } as Phase2Result;
        }
        if (outcome.type === 'FP') {
          return {
            type: 'FP',
            tAlarm: outcome.alarm.firedAt,
            tClick,
            predictedTargetId: outcome.alarm.targetId,
            confidence: outcome.alarm.confidence,
          } as Phase2Result;
        }
        return {
          type: 'FN',
          tClick,
          actualTargetId: targetId,
        } as Phase2Result;
      });

      return {
        click: {
          t: tClick,
          actualTargetId: targetId,
          predictedTargetId,
          confidence,
          isCorrect: Boolean(predictedTargetId && predictedTargetId === targetId),
          leadMs,
        },
        outcomes,
      };
    },
    [
      alarmPolicy,
      behaviorTracker,
      candidateCount,
      clickPredictionLeadMs,
      getLayout,
      onAlarmState,
      predict,
      resolvedEventSource,
      sampleWindowMs,
    ],
  );

  return {
    running,
    start,
    stop,
    clear,
    reset,
    handleChoice,
    lastPrediction,
    alarmState,
    alarmStats,
    modelState,
    train,
    predict,
    load,
    resetModel,
    trainingHistory,
    trainingStats,
  };
};