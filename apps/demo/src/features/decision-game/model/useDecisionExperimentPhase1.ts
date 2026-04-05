import { useCallback, type Dispatch, type SetStateAction } from 'react';

import {
  buildTrainingSample,
  toCandidateSamples,
  type CandidateDebugLog,
  type InteractionMode,
  type Phase,
  type PredictionState,
  type RawEvent,
  type TargetLayout,
  type TrainingSample,
  type TrialTask,
} from '@diplom/predictor-core';
import type { EventSourceAdapter } from '@diplom/predictor-react';

import { createEmptyPredictionState } from './defaults';
import type { DecisionExperimentSummary } from './types';

type BehaviorTrackerApi = {
  clear: () => void;
  getRecentEvents: (windowMs: number, endTimeMs?: number) => RawEvent[];
};

type UseDecisionExperimentPhase1Params = {
  phase: Phase;
  mode: InteractionMode;
  phase1Trials: number;
  candidateCount: number;
  clickPredictionLeadMs: number;
  sampleWindowMs: number;
  eventSource: EventSourceAdapter;
  behaviorTracker: BehaviorTrackerApi;
  getLayout: () => TargetLayout[];
  trainingSamples: TrainingSample[];
  setPhase: Dispatch<SetStateAction<Phase>>;
  setTrialIndex: Dispatch<SetStateAction<number>>;
  setTrainingSamples: Dispatch<SetStateAction<TrainingSample[]>>;
  setCurrentTask: Dispatch<SetStateAction<TrialTask | null>>;
  setCandidateDebugLogs: Dispatch<SetStateAction<CandidateDebugLog[]>>;
  setSessionStartedAt: Dispatch<SetStateAction<number | null>>;
  setSummary: Dispatch<SetStateAction<DecisionExperimentSummary | null>>;
  setLastAnswerCorrect: Dispatch<SetStateAction<boolean | null>>;
  clearRuns: (options?: { resetSequence?: boolean }) => void;
  setPredictionState: (next: PredictionState) => void;
  resetAlarmPolicy: () => void;
  clearHistoryTop: () => void;
  resetTaskSequence: () => void;
  nextTask: () => TrialTask;
  recordHistoryClick: (targetId: string) => void;
  train: (samples: ReturnType<typeof toCandidateSamples>, outputSize: number) => Promise<boolean>;
  startPhase2Run: (params?: { force?: boolean }) => void;
};

export const useDecisionExperimentPhase1 = ({
  phase,
  mode,
  phase1Trials,
  candidateCount,
  clickPredictionLeadMs,
  sampleWindowMs,
  eventSource,
  behaviorTracker,
  getLayout,
  trainingSamples,
  setPhase,
  setTrialIndex,
  setTrainingSamples,
  setCurrentTask,
  setCandidateDebugLogs,
  setSessionStartedAt,
  setSummary,
  setLastAnswerCorrect,
  clearRuns,
  setPredictionState,
  resetAlarmPolicy,
  clearHistoryTop,
  resetTaskSequence,
  nextTask,
  recordHistoryClick,
  train,
  startPhase2Run,
}: UseDecisionExperimentPhase1Params) => {
  const beginTraining = useCallback(
    async (samples: TrainingSample[]) => {
      setPhase('training');

      const candidateSamples = toCandidateSamples(samples, candidateCount);
      const trained = await train(candidateSamples, candidateCount);

      if (!trained) {
        setPhase('finished');
        return;
      }

      clearRuns();
      setPredictionState(createEmptyPredictionState());
      setSummary(null);
      setTrialIndex(0);
      startPhase2Run({ force: true });
    },
    [
      candidateCount,
      clearRuns,
      setPhase,
      setPredictionState,
      setSummary,
      setTrialIndex,
      startPhase2Run,
      train,
    ],
  );

  const startPhase1 = useCallback(
    (params?: { resetSamples?: boolean }) => {
      const resetSamples = params?.resetSamples ?? true;
      if (phase === 'phase1' || phase === 'training') return;

      setPhase('phase1');
      setTrialIndex(0);
      clearRuns({ resetSequence: resetSamples });

      if (resetSamples) {
        setTrainingSamples([]);
      }

      setPredictionState(createEmptyPredictionState());
      setCandidateDebugLogs([]);
      resetAlarmPolicy();
      clearHistoryTop();
      setSessionStartedAt((current) =>
        resetSamples ? Date.now() : current ?? Date.now(),
      );
      setSummary(null);
      setLastAnswerCorrect(null);

      if (resetSamples) {
        resetTaskSequence();
      }

      setCurrentTask(mode === 'task' ? nextTask() : null);
      behaviorTracker.clear();
    },
    [
      behaviorTracker,
      clearHistoryTop,
      clearRuns,
      mode,
      nextTask,
      phase,
      resetAlarmPolicy,
      resetTaskSequence,
      setCandidateDebugLogs,
      setCurrentTask,
      setLastAnswerCorrect,
      setPhase,
      setPredictionState,
      setSessionStartedAt,
      setSummary,
      setTrainingSamples,
      setTrialIndex,
    ],
  );

  const addTrainingRound = useCallback(() => {
    if (phase === 'phase2') return;
    startPhase1({ resetSamples: false });
  }, [phase, startPhase1]);

  const recordPhase1Choice = useCallback(
    (targetId: string) => {
      const clickTime = eventSource.now();
      const sampleEndMs = Math.max(0, clickTime - clickPredictionLeadMs);
      const events = behaviorTracker.getRecentEvents(sampleWindowMs, sampleEndMs);
      const sample = buildTrainingSample(events, getLayout(), targetId, candidateCount);
      const updatedSamples = sample ? [...trainingSamples, sample] : trainingSamples;

      if (sample) {
        setTrainingSamples(updatedSamples);
      }

      setTrialIndex((current) => {
        const next = current + 1;

        if (next >= phase1Trials) {
          void beginTraining(updatedSamples);
        }

        if (mode === 'task' && next < phase1Trials) {
          setCurrentTask(nextTask());
        }

        return next;
      });

      recordHistoryClick(targetId);
    },
    [
      beginTraining,
      behaviorTracker,
      candidateCount,
      clickPredictionLeadMs,
      eventSource,
      getLayout,
      mode,
      nextTask,
      phase1Trials,
      recordHistoryClick,
      sampleWindowMs,
      setCurrentTask,
      setTrainingSamples,
      setTrialIndex,
      trainingSamples,
    ],
  );

  return {
    startPhase1,
    addTrainingRound,
    recordPhase1Choice,
  };
};
