import {
  useCallback,
  useEffect,
  type Dispatch,
  type SetStateAction,
} from 'react';

import {
  AlarmPolicy,
  buildFeaturePack,
  computeAlarmMetrics,
  computeClickMetrics,
  type AlarmStateSnapshot,
  type AlarmStats,
  type CandidateDebugLog,
  type ClickOutcome,
  type InteractionMode,
  type Phase,
  type Phase2Result,
  type Phase2Run,
  type PredictionModelState,
  type PredictionState,
  type RawEvent,
  type Target,
  type TargetLayout,
  type TrainingSample,
  type TrialTask,
} from '@diplom/predictor-core';
import type { EventSourceAdapter } from '@diplom/predictor-react';

import { createEmptyPredictionState } from './defaults';
import { resolveBasePrediction, toAlarmPhase2Results } from './helpers';
import type { DecisionExperimentOptions, DecisionExperimentSummary } from './types';

type BehaviorTrackerApi = {
  clear: () => void;
  stop: () => void;
  getRecentEvents: (windowMs: number, endTimeMs?: number) => RawEvent[];
};

type UseDecisionExperimentPhase2Params = {
  phase: Phase;
  mode: InteractionMode;
  currentRunId: string | null;
  modelStatus: PredictionModelState['status'];
  phase2Trials: number;
  candidateCount: number;
  clickPredictionLeadMs: number;
  sampleWindowMs: number;
  saveSession?: DecisionExperimentOptions['saveSession'];
  sessionStartedAt: number | null;
  targets: Target[];
  trainingSamples: TrainingSample[];
  eventSource: EventSourceAdapter;
  behaviorTracker: BehaviorTrackerApi;
  getLayout: () => TargetLayout[];
  predict: (features: number[]) => number[] | null;
  alarmPolicy: AlarmPolicy;
  applyHistoryToPrediction: (params: {
    basePredictedId: string | null;
    baseConfidence: number | null;
    candidateIds: string[];
    trackStats?: boolean;
  }) => {
    predictedTargetId: string | null;
    confidence: number | null;
  };
  recordHistoryClick: (targetId: string) => void;
  getOutcomes: () => Phase2Result[];
  setOutcomes: (nextOutcomes: Phase2Result[]) => Phase2Result[];
  pushClickOutcome: (outcome: ClickOutcome) => ClickOutcome[];
  startRun: () => string;
  finalizeCurrentRun: (params: {
    finishedAt: number;
    outcomes: Phase2Result[];
    clicks: ClickOutcome[];
  }) => {
    updatedRuns: Phase2Run[];
    runId?: string;
    runNumber?: number;
  };
  pushCandidateDebugLog: (entry: CandidateDebugLog) => void;
  setPhase: Dispatch<SetStateAction<Phase>>;
  setTrialIndex: Dispatch<SetStateAction<number>>;
  setCurrentTask: Dispatch<SetStateAction<TrialTask | null>>;
  setCandidateDebugLogs: Dispatch<SetStateAction<CandidateDebugLog[]>>;
  setSummary: Dispatch<SetStateAction<DecisionExperimentSummary | null>>;
  setLastAnswerCorrect: Dispatch<SetStateAction<boolean | null>>;
  setPredictionState: (next: PredictionState) => void;
  setAlarmState: Dispatch<SetStateAction<AlarmStateSnapshot>>;
  setAlarmStats: Dispatch<SetStateAction<AlarmStats>>;
  resetAlarmPolicy: () => void;
  resetHistoryStats: () => void;
  clearHistoryTop: () => void;
  nextTask: () => TrialTask;
};

export const useDecisionExperimentPhase2 = ({
  phase,
  mode,
  currentRunId,
  modelStatus,
  phase2Trials,
  candidateCount,
  clickPredictionLeadMs,
  sampleWindowMs,
  saveSession,
  sessionStartedAt,
  targets,
  trainingSamples,
  eventSource,
  behaviorTracker,
  getLayout,
  predict,
  alarmPolicy,
  applyHistoryToPrediction,
  recordHistoryClick,
  getOutcomes,
  setOutcomes,
  pushClickOutcome,
  startRun,
  finalizeCurrentRun,
  pushCandidateDebugLog,
  setPhase,
  setTrialIndex,
  setCurrentTask,
  setCandidateDebugLogs,
  setSummary,
  setLastAnswerCorrect,
  setPredictionState,
  setAlarmState,
  setAlarmStats,
  resetAlarmPolicy,
  resetHistoryStats,
  clearHistoryTop,
  nextTask,
}: UseDecisionExperimentPhase2Params) => {
  const finalizeOutcomes = useCallback(
    (forceExpire = false, baseOutcomes?: Phase2Result[]) => {
      const now = Date.now();
      const expiredAlarm = alarmPolicy.flush(now, forceExpire);
      setAlarmState(alarmPolicy.getState(now));
      setAlarmStats(alarmPolicy.getStats());

      if (!expiredAlarm) {
        return baseOutcomes ? setOutcomes(baseOutcomes) : getOutcomes();
      }

      const seed = baseOutcomes ?? getOutcomes();
      return setOutcomes([
        ...seed,
        {
          type: 'FP',
          tAlarm: expiredAlarm.firedAt,
          predictedTargetId: expiredAlarm.targetId,
          confidence: expiredAlarm.confidence,
        } as Phase2Result,
      ]);
    },
    [alarmPolicy, getOutcomes, setAlarmState, setAlarmStats, setOutcomes],
  );

  const finishExperiment = useCallback(
    async (results: Phase2Result[], clicks: ClickOutcome[]) => {
      behaviorTracker.stop();
      const now = Date.now();
      const alarmMetrics = computeAlarmMetrics(results);
      const clickMetrics = computeClickMetrics(clicks);
      const finalizedRun = finalizeCurrentRun({
        finishedAt: now,
        outcomes: results,
        clicks,
      });

      setSummary({
        clickAccuracy: clickMetrics.accuracy,
        clickTotal: clickMetrics.total,
        samples: trainingSamples.length,
        results: results.length,
        alarmMetrics,
        runId: finalizedRun.runId,
        runNumber: finalizedRun.runNumber,
      });
      setPhase('finished');

      if (saveSession) {
        await saveSession({
          startedAt: sessionStartedAt ?? now,
          finishedAt: now,
          samples: trainingSamples,
          results,
          runs: finalizedRun.updatedRuns.length ? finalizedRun.updatedRuns : undefined,
          targets,
        });
      }
    },
    [
      behaviorTracker,
      finalizeCurrentRun,
      saveSession,
      sessionStartedAt,
      setPhase,
      setSummary,
      targets,
      trainingSamples,
    ],
  );

  const startPhase2Run = useCallback(
    (params?: { force?: boolean }) => {
      const force = params?.force ?? false;
      if (modelStatus !== 'ready' && !force) return;
      if (currentRunId) return;

      setPhase('phase2');
      setTrialIndex(0);
      startRun();
      setPredictionState(createEmptyPredictionState());
      setCandidateDebugLogs([]);
      resetAlarmPolicy();
      resetHistoryStats();
      clearHistoryTop();
      setLastAnswerCorrect(null);
      setCurrentTask(mode === 'task' ? nextTask() : null);
      setSummary(null);
      behaviorTracker.clear();
    },
    [
      behaviorTracker,
      clearHistoryTop,
      currentRunId,
      mode,
      modelStatus,
      nextTask,
      resetAlarmPolicy,
      resetHistoryStats,
      setCandidateDebugLogs,
      setCurrentTask,
      setLastAnswerCorrect,
      setPhase,
      setPredictionState,
      setSummary,
      setTrialIndex,
      startRun,
    ],
  );

  useEffect(() => {
    if (modelStatus !== 'ready' || phase !== 'idle' || currentRunId) {
      return undefined;
    }

    const timer = globalThis.setTimeout(() => {
      startPhase2Run();
    }, 0);

    return () => globalThis.clearTimeout(timer);
  }, [currentRunId, modelStatus, phase, startPhase2Run]);

  const recordPhase2Choice = useCallback(
    (targetId: string) => {
      if (!currentRunId) return;

      const tClick = Date.now();
      const clickTime = eventSource.now();
      const sampleEndMs = Math.max(0, clickTime - clickPredictionLeadMs);
      const events = behaviorTracker.getRecentEvents(sampleWindowMs, sampleEndMs);
      const featurePack = buildFeaturePack(events, getLayout(), candidateCount);
      const candidateTargetIds = featurePack?.candidateTargetIds ?? [];
      const basePrediction = resolveBasePrediction({
        candidateTargetIds,
        probabilities: featurePack ? predict(featurePack.features) : null,
        expectedSize: candidateCount,
      });
      const hybridPrediction = applyHistoryToPrediction({
        basePredictedId: basePrediction.predictedTargetId,
        baseConfidence: basePrediction.confidence,
        candidateIds: candidateTargetIds,
      });

      const labelIndex = candidateTargetIds.indexOf(targetId);
      const alarmClick = alarmPolicy.onClick(targetId, tClick);
      setAlarmState(alarmClick.state);
      setAlarmStats(alarmClick.stats);

      const { outcomes: alarmOutcomes, leadMs } = toAlarmPhase2Results(
        targetId,
        tClick,
        alarmClick,
      );
      const updatedOutcomes = setOutcomes([...getOutcomes(), ...alarmOutcomes]);

      const clickOutcome: ClickOutcome = {
        t: tClick,
        runId: currentRunId ?? undefined,
        actualTargetId: targetId,
        predictedTargetId: hybridPrediction.predictedTargetId,
        confidence: hybridPrediction.confidence,
        isCorrect: Boolean(
          hybridPrediction.predictedTargetId &&
            hybridPrediction.predictedTargetId === targetId,
        ),
        leadMs,
      };
      const updatedClicks = pushClickOutcome(clickOutcome);

      pushCandidateDebugLog({
        t: tClick,
        candidateTargetIds,
        labelTargetId: targetId,
        labelIndex,
        labelInCandidates: labelIndex !== -1,
        top1TargetId: basePrediction.top1TargetId,
        top1Prob: basePrediction.top1Prob,
        top2Prob: basePrediction.top2Prob,
        margin: basePrediction.margin,
      });
      recordHistoryClick(targetId);

      setTrialIndex((current) => {
        const next = current + 1;

        if (next >= phase2Trials) {
          const finalized = finalizeOutcomes(true, updatedOutcomes);
          void finishExperiment(finalized, updatedClicks);
        }

        if (mode === 'task' && next < phase2Trials) {
          setCurrentTask(nextTask());
        }

        return next;
      });
    },
    [
      alarmPolicy,
      applyHistoryToPrediction,
      behaviorTracker,
      candidateCount,
      clickPredictionLeadMs,
      currentRunId,
      eventSource,
      finalizeOutcomes,
      finishExperiment,
      getLayout,
      getOutcomes,
      mode,
      nextTask,
      phase2Trials,
      predict,
      pushCandidateDebugLog,
      pushClickOutcome,
      recordHistoryClick,
      sampleWindowMs,
      setAlarmState,
      setAlarmStats,
      setCurrentTask,
      setOutcomes,
      setTrialIndex,
    ],
  );

  return {
    finalizeOutcomes,
    finishExperiment,
    startPhase2Run,
    recordPhase2Choice,
  };
};

