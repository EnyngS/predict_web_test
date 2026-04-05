import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  AlarmPolicy,
  type AlarmStateSnapshot,
  type AlarmStats,
  type PredictionState,
  type TrainingSample,
} from '@diplom/predictor-core';
import {
  createBrowserStorage,
  createWindowEventAdapter,
  useBehaviorTracker,
  useTargetsLayout,
} from '@diplom/predictor-react';
import { useExperimentPredictionModel } from './useExperimentPredictionModel';

import {
  createEmptyPredictionState,
  DEFAULT_DECISION_EXPERIMENT_CONSTANTS,
  DEFAULT_DECISION_EXPERIMENT_HISTORY,
  DEFAULT_DECISION_EXPERIMENT_TARGETS,
} from './defaults';
import { capItems } from './helpers';
import { generateTask } from './tasks';
import { useDecisionExperimentHistory } from './useDecisionExperimentHistory';
import { useDecisionExperimentMetrics } from './useDecisionExperimentMetrics';
import { useDecisionExperimentPhase1 } from './useDecisionExperimentPhase1';
import { useDecisionExperimentPhase2 } from './useDecisionExperimentPhase2';
import { useDecisionExperimentPredictionLoop } from './useDecisionExperimentPredictionLoop';
import { useDecisionExperimentRuns } from './useDecisionExperimentRuns';
import type {
  CandidateDebugLog,
  DecisionExperimentOptions,
  DecisionExperimentSummary,
  InteractionMode,
  Phase,
  Target,
  TrialTask,
} from './types';

const MAX_DEBUG_LOGS = 500;

export const useDecisionExperiment = (options: DecisionExperimentOptions = {}) => {
  const constants = {
    candidateCount:
      options.constants?.candidateCount ??
      DEFAULT_DECISION_EXPERIMENT_CONSTANTS.candidateCount,
    clickPredictionLeadMs:
      options.constants?.clickPredictionLeadMs ??
      DEFAULT_DECISION_EXPERIMENT_CONSTANTS.clickPredictionLeadMs,
    debugClickLogLimit:
      options.constants?.debugClickLogLimit ??
      DEFAULT_DECISION_EXPERIMENT_CONSTANTS.debugClickLogLimit,
    moveThrottleMs:
      options.constants?.moveThrottleMs ??
      DEFAULT_DECISION_EXPERIMENT_CONSTANTS.moveThrottleMs,
    phase1Trials:
      options.constants?.phase1Trials ??
      DEFAULT_DECISION_EXPERIMENT_CONSTANTS.phase1Trials,
    phase2Trials:
      options.constants?.phase2Trials ??
      DEFAULT_DECISION_EXPERIMENT_CONSTANTS.phase2Trials,
    predictionIntervalMs:
      options.constants?.predictionIntervalMs ??
      DEFAULT_DECISION_EXPERIMENT_CONSTANTS.predictionIntervalMs,
    sampleWindowMs:
      options.constants?.sampleWindowMs ??
      DEFAULT_DECISION_EXPERIMENT_CONSTANTS.sampleWindowMs,
  };

  const targets = useMemo<Target[]>(
    () => options.targets ?? DEFAULT_DECISION_EXPERIMENT_TARGETS,
    [options.targets],
  );
  const defaultStorage = useMemo(() => createBrowserStorage(), []);
  const modelStorage = options.storage?.modelStorage ?? defaultStorage;
  const historyStorage = options.history?.storage ?? modelStorage;
  const defaultEventSource = useMemo(() => createWindowEventAdapter(), []);
  const eventSource = options.behavior?.eventSource ?? defaultEventSource;
  const candidateCount = Math.min(constants.candidateCount, targets.length);

  const { registerTargetRef, getLayout } = useTargetsLayout();
  const behaviorTracker = useBehaviorTracker({
    throttleMs: constants.moveThrottleMs,
    eventSource,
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
  } = useExperimentPredictionModel({ storage: modelStorage });
  const alarmPolicy = useMemo(() => new AlarmPolicy(), []);
  const {
    historyEnabled,
    setHistoryEnabled,
    historyTop,
    historyLastClickId,
    historyOverrides,
    historyTotalTicks,
    clearTop: clearHistoryTop,
    resetStats: resetHistoryStats,
    recordClick: recordHistoryClick,
    applyToPrediction: applyHistoryToPrediction,
  } = useDecisionExperimentHistory({
    storageKey:
      options.history?.storageKey ?? DEFAULT_DECISION_EXPERIMENT_HISTORY.storageKey,
    pageKey: options.history?.pageKey ?? DEFAULT_DECISION_EXPERIMENT_HISTORY.pageKey,
    decay: options.history?.decay ?? DEFAULT_DECISION_EXPERIMENT_HISTORY.decay,
    maxTargets:
      options.history?.maxTargets ?? DEFAULT_DECISION_EXPERIMENT_HISTORY.maxTargets,
    weakConfidenceThreshold:
      options.history?.weakConfidenceThreshold ??
      DEFAULT_DECISION_EXPERIMENT_HISTORY.weakConfidenceThreshold,
    bonusWeight:
      options.history?.bonusWeight ?? DEFAULT_DECISION_EXPERIMENT_HISTORY.bonusWeight,
    saveDebounceMs:
      options.history?.saveDebounceMs ??
      DEFAULT_DECISION_EXPERIMENT_HISTORY.saveDebounceMs,
    enabledByDefault:
      options.history?.enabledByDefault ??
      DEFAULT_DECISION_EXPERIMENT_HISTORY.enabledByDefault,
    storage: historyStorage,
  });
  const {
    phase2Runs,
    currentRunId,
    currentRunNumber,
    phase2Results,
    clickOutcomes,
    runCount,
    runMetrics,
    startRun,
    clearRuns,
    setOutcomes,
    pushClickOutcome,
    getOutcomes,
    getClickOutcomes,
    finalizeCurrentRun,
  } = useDecisionExperimentRuns();

  const [phase, setPhase] = useState<Phase>('idle');
  const [mode, setModeState] = useState<InteractionMode>('task');
  const [trialIndex, setTrialIndex] = useState(0);
  const [trainingSamples, setTrainingSamples] = useState<TrainingSample[]>([]);
  const [debugCandidatesEnabled, setDebugCandidatesEnabled] = useState(false);
  const [candidateDebugLogs, setCandidateDebugLogs] = useState<CandidateDebugLog[]>([]);
  const [lastPrediction, setLastPrediction] = useState<PredictionState>(
    createEmptyPredictionState,
  );
  const [currentTask, setCurrentTask] = useState<TrialTask | null>(() =>
    generateTask(targets, 0),
  );
  const [lastAnswerCorrect, setLastAnswerCorrect] = useState<boolean | null>(null);
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  const [summary, setSummary] = useState<DecisionExperimentSummary | null>(null);
  const [alarmState, setAlarmState] = useState<AlarmStateSnapshot>(() =>
    alarmPolicy.getState(),
  );
  const [alarmStats, setAlarmStats] = useState<AlarmStats>(() =>
    alarmPolicy.getStats(),
  );
  const lastPredictionRef = useRef<PredictionState>(createEmptyPredictionState());
  const taskSequenceRef = useRef(1);
  const isDev = typeof process === 'undefined' ? true : process.env.NODE_ENV !== 'production';

  const nextTask = useCallback(() => {
    const task = generateTask(targets, taskSequenceRef.current);
    taskSequenceRef.current += 1;
    return task;
  }, [targets]);

  const resetTaskSequence = useCallback(() => {
    taskSequenceRef.current = 0;
  }, []);

  const setPredictionState = useCallback((next: PredictionState) => {
    lastPredictionRef.current = next;
    setLastPrediction(next);
  }, []);

  const syncAlarmState = useCallback(() => {
    setAlarmState(alarmPolicy.getState());
    setAlarmStats(alarmPolicy.getStats());
  }, [alarmPolicy]);

  const resetAlarmPolicy = useCallback(() => {
    alarmPolicy.reset();
    syncAlarmState();
  }, [alarmPolicy, syncAlarmState]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (phase === 'phase1' || phase === 'phase2') {
      behaviorTracker.start();
      return () => behaviorTracker.stop();
    }

    behaviorTracker.stop();
    return undefined;
  }, [behaviorTracker, phase]);

  useDecisionExperimentPredictionLoop({
    phase,
    modelStatus: modelState.status,
    currentRunId,
    isDev,
    behaviorTracker,
    sampleWindowMs: constants.sampleWindowMs,
    predictionIntervalMs: constants.predictionIntervalMs,
    getLayout,
    candidateCount,
    predict,
    applyHistoryToPrediction,
    clearHistoryTop,
    setPredictionState,
    createEmptyPredictionState,
    alarmPolicy,
    setAlarmState,
    setAlarmStats,
    lastPredictionRef,
  });

  const pushCandidateDebugLog = useCallback(
    (entry: CandidateDebugLog) => {
      if (!isDev || !debugCandidatesEnabled) return;

      setCandidateDebugLogs((prev) =>
        capItems(
          [...prev, entry],
          Math.min(constants.debugClickLogLimit, MAX_DEBUG_LOGS),
        ),
      );
    },
    [constants.debugClickLogLimit, debugCandidatesEnabled, isDev],
  );

  const {
    finalizeOutcomes,
    finishExperiment,
    startPhase2Run,
    recordPhase2Choice,
  } = useDecisionExperimentPhase2({
    phase,
    mode,
    currentRunId,
    modelStatus: modelState.status,
    phase2Trials: constants.phase2Trials,
    candidateCount,
    clickPredictionLeadMs: constants.clickPredictionLeadMs,
    sampleWindowMs: constants.sampleWindowMs,
    saveSession: options.saveSession,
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
  });

  const {
    startPhase1,
    addTrainingRound,
    recordPhase1Choice,
  } = useDecisionExperimentPhase1({
    phase,
    mode,
    phase1Trials: constants.phase1Trials,
    candidateCount,
    clickPredictionLeadMs: constants.clickPredictionLeadMs,
    sampleWindowMs: constants.sampleWindowMs,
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
  });

  const handleChoice = useCallback(
    (targetId: string) => {
      if (mode === 'task' && currentTask) {
        setLastAnswerCorrect(targetId === currentTask.correctTargetId);
      } else {
        setLastAnswerCorrect(null);
      }

      if (phase === 'phase1') {
        recordPhase1Choice(targetId);
        return;
      }

      if (phase === 'phase2') {
        recordPhase2Choice(targetId);
      }
    },
    [currentTask, mode, phase, recordPhase1Choice, recordPhase2Choice],
  );

  const handlePrimaryAction = useCallback(() => {
    if (phase === 'idle') {
      startPhase1({ resetSamples: true });
      return;
    }

    if (phase === 'finished') {
      startPhase2Run();
      return;
    }

    if (phase === 'phase2') {
      const finalized = finalizeOutcomes(true);
      void finishExperiment(finalized, getClickOutcomes());
    }
  }, [
    finalizeOutcomes,
    finishExperiment,
    phase,
    startPhase1,
    startPhase2Run,
  ]);

  const resetExperiment = useCallback(async () => {
    behaviorTracker.stop();
    behaviorTracker.clear();
    setPhase('idle');
    setTrialIndex(0);
    setTrainingSamples([]);
    clearRuns({ resetSequence: true });
    setPredictionState(createEmptyPredictionState());
    setCandidateDebugLogs([]);
    resetAlarmPolicy();
    resetHistoryStats();
    clearHistoryTop();
    resetTrainingHistory();
    resetTaskSequence();
    setCurrentTask(mode === 'task' ? nextTask() : null);
    setSummary(null);
    setLastAnswerCorrect(null);
    setSessionStartedAt(null);
    await resetModel();
  }, [
    behaviorTracker,
    clearHistoryTop,
    clearRuns,
    mode,
    nextTask,
    resetAlarmPolicy,
    resetHistoryStats,
    resetModel,
    resetTaskSequence,
    resetTrainingHistory,
    setPredictionState,
  ]);

  const setMode = useCallback(
    (nextMode: InteractionMode) => {
      if (phase !== 'idle' && phase !== 'finished') return;

      setModeState(nextMode);
      setLastAnswerCorrect(null);
      resetTaskSequence();
      setCurrentTask(nextMode === 'task' ? nextTask() : null);
    },
    [nextTask, phase, resetTaskSequence],
  );

  const clearDiagnostics = useCallback(() => {
    if (phase === 'phase2' || phase === 'training') return;

    clearRuns({ resetSequence: true });
    setCandidateDebugLogs([]);
    resetAlarmPolicy();
    resetHistoryStats();
    clearHistoryTop();
    resetTrainingHistory();
    setSummary(null);
    setPredictionState(createEmptyPredictionState());
  }, [
    clearHistoryTop,
    clearRuns,
    phase,
    resetAlarmPolicy,
    resetHistoryStats,
    resetTrainingHistory,
    setPredictionState,
  ]);

  const { alarmMetrics, clickMetrics, precisionRecallByThreshold } =
    useDecisionExperimentMetrics(phase2Results, clickOutcomes);

  return {
    targets,
    candidateCount,
    phase,
    trialIndex,
    totals: {
      phase1: constants.phase1Trials,
      phase2: constants.phase2Trials,
    },
    sampleWindowMs: constants.sampleWindowMs,
    modelState,
    lastPrediction,
    lastResult: phase2Results[phase2Results.length - 1],
    clickTimeAccuracy: clickMetrics.accuracy,
    alarmMetrics,
    alarmState,
    alarmStats,
    summary,
    phase2Runs,
    phase2Results,
    runCount,
    currentRunId,
    currentRunNumber,
    runMetrics,
    trainingHistory,
    trainingStats,
    clickOutcomes,
    clickMetrics,
    debugCandidatesEnabled,
    setDebugCandidatesEnabled,
    candidateDebugLogs,
    historyEnabled,
    setHistoryEnabled,
    historyTop,
    historyLastClickId,
    historyOverrides,
    historyTotalTicks,
    precisionRecallByThreshold,
    clearDiagnostics,
    mode,
    setMode,
    currentTask,
    lastAnswerCorrect,
    registerTargetRef,
    cardsDisabled: phase !== 'phase1' && phase !== 'phase2',
    handleChoice,
    handlePrimaryAction,
    startPhase2Run,
    addTrainingRound,
    resetExperiment,
    trainingSamplesCount: trainingSamples.length,
  };
};








