import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { KeyValueStorage } from '@diplom/predictor-core';
import { createBrowserStorage } from '../adapters/browserStorage';
import {
  createWindowEventAdapter,
  type EventSourceAdapter,
} from '../adapters/windowEventAdapter';
import {
  CANDIDATE_COUNT,
  CLICK_PREDICTION_LEAD_MS,
  DEBUG_CLICK_LOG_LIMIT,
  MOVE_THROTTLE_MS,
  PHASE1_TRIALS,
  PHASE2_TRIALS,
  PREDICTION_INTERVAL_MS,
  SAMPLE_WINDOW_MS,
} from '../model/constants';
import {
  AlarmPolicy,
  type AlarmStateSnapshot,
  type AlarmStats,
} from '../model/alarmPolicy';
import { applyHistoryBonus } from '../model/history/hybridScorer';
import { HistoryPrior } from '../model/history/historyPrior';
import { buildFeaturePack, buildTrainingSample } from '../model/samples';
import { generateTask } from '../model/tasks';
import { useBehaviorTracker } from './useBehaviorTracker';
import { usePredictionModel } from './usePredictionModel';
import { useTargetsLayout } from './useTargetsLayout';
import type {
  AlarmMetrics,
  CandidateTrainingSample,
  CandidateDebugLog,
  ClickMetrics,
  InteractionMode,
  Phase,
  Phase2Result,
  Phase2Run,
  PredictionState,
  Target,
  TrialTask,
  TrainingSample,
} from '../model/types';
import type { ClickOutcome, RunMetrics } from '@diplom/predictor-core';

const HISTORY_STORAGE_KEY = 'decision-game-history';
const HISTORY_PAGE_KEY = 'decision-game';
const HISTORY_DECAY = 0.985;
const HISTORY_MAX_TARGETS = 50;
const HISTORY_WEAK_CONFIDENCE_THRESHOLD = 0.3;
const HISTORY_BONUS_WEIGHT = 0.5;
const HISTORY_SAVE_DEBOUNCE_MS = 1000;
const DEFAULT_TARGETS: Target[] = 'ABCDEFGHIJ'.split('').map((id) => ({
  id,
  title: `Вариант ${id}`,
}));

export type DecisionExperimentSavePayload = {
  startedAt: number;
  finishedAt: number;
  samples: TrainingSample[];
  results: Phase2Result[];
  runs?: Phase2Run[];
  targets: Target[];
};

export type DecisionExperimentOptions = {
  saveSession?: (payload: DecisionExperimentSavePayload) => Promise<number | void> | number | void;
  targets?: Target[];
  history?: {
    storageKey?: string;
    pageKey?: string;
    decay?: number;
    maxTargets?: number;
    weakConfidenceThreshold?: number;
    bonusWeight?: number;
    saveDebounceMs?: number;
    enabledByDefault?: boolean;
    storage?: KeyValueStorage;
  };
  constants?: {
    candidateCount?: number;
    clickPredictionLeadMs?: number;
    debugClickLogLimit?: number;
    moveThrottleMs?: number;
    phase1Trials?: number;
    phase2Trials?: number;
    predictionIntervalMs?: number;
    sampleWindowMs?: number;
  };
  behavior?: {
    eventSource?: EventSourceAdapter;
  };
  storage?: {
    modelStorage?: KeyValueStorage;
  };
};

const toCandidateSamples = (
  samples: TrainingSample[],
  outputSize: number,
): CandidateTrainingSample[] =>
  samples
    .map((sample) => {
      if (sample.candidateTargetIds.length !== outputSize) return null;
      const labelIndex = sample.candidateTargetIds.indexOf(sample.labelTargetId);
      if (labelIndex === -1) return null;
      return { ...sample, labelIndex };
    })
    .filter(Boolean) as CandidateTrainingSample[];

const computeAlarmMetrics = (outcomes: Phase2Result[]): AlarmMetrics => {
  const tp = outcomes.filter((item) => item.type === 'TP').length;
  const fp = outcomes.filter((item) => item.type === 'FP').length;
  const fn = outcomes.filter((item) => item.type === 'FN').length;
  const leadTimes = outcomes
    .filter((item) => item.type === 'TP' && typeof item.leadTimeMs === 'number')
    .map((item) => item.leadTimeMs as number);

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const avgLeadTimeMs = leadTimes.length
    ? leadTimes.reduce((sum, val) => sum + val, 0) / leadTimes.length
    : null;

  return { tp, fp, fn, precision, recall, avgLeadTimeMs };
};

const computeClickMetrics = (clicks: ClickOutcome[]): ClickMetrics => {
  const total = clicks.length;
  const correct = clicks.filter((item) => item.isCorrect).length;
  const accuracy = total ? correct / total : 0;
  return { total, correct, accuracy };
};

export const useDecisionExperiment = (options: DecisionExperimentOptions = {}) => {
  const candidateCountSetting = options.constants?.candidateCount ?? CANDIDATE_COUNT;
  const clickPredictionLeadMsSetting =
    options.constants?.clickPredictionLeadMs ?? CLICK_PREDICTION_LEAD_MS;
  const debugClickLogLimitSetting =
    options.constants?.debugClickLogLimit ?? DEBUG_CLICK_LOG_LIMIT;
  const moveThrottleMsSetting = options.constants?.moveThrottleMs ?? MOVE_THROTTLE_MS;
  const phase1TrialsSetting = options.constants?.phase1Trials ?? PHASE1_TRIALS;
  const phase2TrialsSetting = options.constants?.phase2Trials ?? PHASE2_TRIALS;
  const predictionIntervalMsSetting =
    options.constants?.predictionIntervalMs ?? PREDICTION_INTERVAL_MS;
  const sampleWindowMsSetting = options.constants?.sampleWindowMs ?? SAMPLE_WINDOW_MS;

  const historyStorageKey = options.history?.storageKey ?? HISTORY_STORAGE_KEY;
  const historyPageKey = options.history?.pageKey ?? HISTORY_PAGE_KEY;
  const historyDecay = options.history?.decay ?? HISTORY_DECAY;
  const historyMaxTargets = options.history?.maxTargets ?? HISTORY_MAX_TARGETS;
  const historyWeakConfidenceThreshold =
    options.history?.weakConfidenceThreshold ?? HISTORY_WEAK_CONFIDENCE_THRESHOLD;
  const historyBonusWeight = options.history?.bonusWeight ?? HISTORY_BONUS_WEIGHT;
  const historySaveDebounceMs =
    options.history?.saveDebounceMs ?? HISTORY_SAVE_DEBOUNCE_MS;

  const targets = useMemo(() => options.targets ?? DEFAULT_TARGETS, [options.targets]);
  const defaultStorage = useMemo(() => createBrowserStorage(), []);
  const modelStorage = options.storage?.modelStorage ?? defaultStorage;
  const historyStorage = options.history?.storage ?? modelStorage;
  const defaultEventSource = useMemo(() => createWindowEventAdapter(), []);
  const eventSource = options.behavior?.eventSource ?? defaultEventSource;
  const saveSession = options.saveSession;
  const candidateCount = Math.min(candidateCountSetting, targets.length);

  const { registerTargetRef, getLayout } = useTargetsLayout();
  const behaviorTracker = useBehaviorTracker({
    throttleMs: moveThrottleMsSetting,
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
  } = usePredictionModel({ storage: modelStorage });
  const alarmPolicy = useMemo(() => new AlarmPolicy(), []);
  const historyPrior = useMemo(
    () =>
      new HistoryPrior(historyStorageKey, historyPageKey, {
        decay: historyDecay,
        maxTargets: historyMaxTargets,
        storage: historyStorage,
      }),
    [historyDecay, historyMaxTargets, historyPageKey, historyStorage, historyStorageKey],
  );

  const createEmptyPredictionState = useCallback<() => PredictionState>(
    () => ({
      predictedTargetId: null,
      confidence: null,
      candidateTargetIds: [],
    }),
    [],
  );

  const [phase, setPhase] = useState<Phase>('idle');
  const [mode, setModeState] = useState<InteractionMode>('task');
  const [trialIndex, setTrialIndex] = useState(0);
  const [trainingSamples, setTrainingSamples] = useState<TrainingSample[]>([]);
  const [phase2Runs, setPhase2Runs] = useState<Phase2Run[]>([]);
  const [currentRunId, setCurrentRunId] = useState<string | null>(null);
  const [phase2Results, setPhase2Results] = useState<Phase2Result[]>([]);
  const [clickOutcomes, setClickOutcomes] = useState<ClickOutcome[]>([]);
  const [alarmState, setAlarmState] = useState<AlarmStateSnapshot>(() =>
    alarmPolicy.getState(),
  );
  const [alarmStats, setAlarmStats] = useState<AlarmStats>(() => alarmPolicy.getStats());
  const [debugCandidatesEnabled, setDebugCandidatesEnabled] = useState(false);
  const [candidateDebugLogs, setCandidateDebugLogs] = useState<CandidateDebugLog[]>([]);
  const [lastPrediction, setLastPrediction] = useState<PredictionState>(createEmptyPredictionState);
  const [historyEnabled, setHistoryEnabled] = useState(
    options.history?.enabledByDefault ?? true,
  );
  const [historyTop, setHistoryTop] = useState<{ id: string; score: number } | null>(null);
  const [historyLastClickId, setHistoryLastClickId] = useState<string | null>(null);
  const [historyStats, setHistoryStats] = useState({ overrides: 0, totalTicks: 0 });
  const taskSequenceRef = useRef(0);
  const [currentTask, setCurrentTask] = useState<TrialTask | null>(() => {
    const task = generateTask(DEFAULT_TARGETS, taskSequenceRef.current);
    taskSequenceRef.current += 1;
    return task;
  });
  const [lastAnswerCorrect, setLastAnswerCorrect] = useState<boolean | null>(null);
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  const [summary, setSummary] = useState<{
    clickAccuracy: number;
    clickTotal: number;
    samples: number;
    results: number;
    alarmMetrics: AlarmMetrics;
    runId?: string;
    runNumber?: number;
  } | null>(null);

  const lastPredictionRef = useRef<PredictionState>(createEmptyPredictionState());
  const runSequenceRef = useRef(0);
  const outcomesRef = useRef<Phase2Result[]>([]);
  const clickOutcomesRef = useRef<ClickOutcome[]>([]);
  const historyStatsRef = useRef({ overrides: 0, totalTicks: 0 });
  const historySaveTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const isDev = typeof process === 'undefined' ? true : process.env.NODE_ENV !== 'production';

  const nextTask = useCallback(() => {
    const task = generateTask(targets, taskSequenceRef.current);
    taskSequenceRef.current += 1;
    return task;
  }, [targets]);

  const resetTaskSequence = useCallback(() => {
    taskSequenceRef.current = 0;
  }, []);

  const resetAlarmPolicy = useCallback(() => {
    alarmPolicy.reset();
    setAlarmState(alarmPolicy.getState());
    setAlarmStats(alarmPolicy.getStats());
  }, [alarmPolicy]);

  const setPredictionState = useCallback((next: PredictionState) => {
    lastPredictionRef.current = next;
    setLastPrediction(next);
  }, []);

  const resetHistoryStats = useCallback(() => {
    historyStatsRef.current = { overrides: 0, totalTicks: 0 };
    setHistoryStats(historyStatsRef.current);
  }, []);

  const scheduleHistorySave = useCallback(() => {
    if (historySaveTimerRef.current) {
      globalThis.clearTimeout(historySaveTimerRef.current);
    }
    historySaveTimerRef.current = globalThis.setTimeout(() => {
      void historyPrior.save();
      historySaveTimerRef.current = null;
    }, historySaveDebounceMs);
  }, [historyPrior, historySaveDebounceMs]);

  const recordHistoryClick = useCallback(
    (targetId: string) => {
      historyPrior.recordClick(targetId);
      setHistoryLastClickId(targetId);
      scheduleHistorySave();
    },
    [historyPrior, scheduleHistorySave],
  );

  const setOutcomes = useCallback(
    (nextOutcomes: Phase2Result[]) => {
      const capped =
        nextOutcomes.length > 500 ? nextOutcomes.slice(nextOutcomes.length - 500) : nextOutcomes;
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
      const next = [...clickOutcomesRef.current, outcome];
      const capped = next.length > 500 ? next.slice(next.length - 500) : next;
      clickOutcomesRef.current = capped;
      setClickOutcomes(capped);
      if (currentRunId) {
        const metrics = computeClickMetrics(capped);
        setPhase2Runs((runs) =>
          runs.map((run) =>
            run.runId === currentRunId ? { ...run, clickMetrics: metrics } : run,
          ),
        );
      }
      return capped;
    },
    [currentRunId],
  );

  const pushCandidateDebugLog = useCallback(
    (entry: CandidateDebugLog) => {
      if (!isDev || !debugCandidatesEnabled) return;
      setCandidateDebugLogs((prev) => {
        const next = [...prev, entry];
        return next.length > debugClickLogLimitSetting
          ? next.slice(next.length - debugClickLogLimitSetting)
          : next;
      });
    },
    [debugCandidatesEnabled, isDev],
  );

  const finalizeOutcomes = useCallback(
    (forceExpire = false, baseOutcomes?: Phase2Result[]) => {
      const now = Date.now();
      const expiredAlarm = alarmPolicy.flush(now, forceExpire);
      setAlarmState(alarmPolicy.getState(now));
      setAlarmStats(alarmPolicy.getStats());
      if (!expiredAlarm) {
        return baseOutcomes ? setOutcomes(baseOutcomes) : outcomesRef.current;
      }
      const seed = baseOutcomes ?? outcomesRef.current;
      const flushed = [
        ...seed,
        {
          type: 'FP',
          tAlarm: expiredAlarm.firedAt,
          predictedTargetId: expiredAlarm.targetId,
          confidence: expiredAlarm.confidence,
        } as Phase2Result,
      ];
      return setOutcomes(flushed);
    },
    [alarmPolicy, setOutcomes],
  );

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

  useEffect(() => {
    void load();
  }, [load]);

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

  useEffect(() => {
    if (phase === 'phase1' || phase === 'phase2') {
      behaviorTracker.start();
      return () => behaviorTracker.stop();
    }
    behaviorTracker.stop();
    return undefined;
  }, [behaviorTracker, phase]);

  useEffect(() => {
    if (phase !== 'phase2' || modelState.status !== 'ready' || !currentRunId) return undefined;

    const id = globalThis.setInterval(() => {
      const now = Date.now();
      const events = behaviorTracker
        .getRecentEvents(sampleWindowMsSetting)
        .filter((event) => event.type === 'move'); // ignore click events to keep look-ahead clean
      let predictedTargetId: string | null = null;
      let confidence: number | null = null;
      let candidateTargetIds: string[] = [];

      const featurePack = buildFeaturePack(events, getLayout(), candidateCount);
      if (!featurePack) {
        setPredictionState(createEmptyPredictionState());
        setHistoryTop(null);
      } else {
        const probabilities = predict(featurePack.features);
        if (!probabilities || probabilities.length !== candidateCount) {
          setPredictionState(createEmptyPredictionState());
          setHistoryTop(null);
        } else {
          candidateTargetIds = featurePack.candidateTargetIds;
          let top1Idx = -1;
          let top1Val = -Infinity;
          probabilities.forEach((value, idx) => {
            if (value > top1Val) {
              top1Val = value;
              top1Idx = idx;
            }
          });
          const basePredictedId =
            top1Idx >= 0 ? candidateTargetIds[top1Idx] ?? null : null;
          const baseConfidence = top1Idx >= 0 ? probabilities[top1Idx] ?? null : null;
          predictedTargetId = basePredictedId;
          confidence = baseConfidence;

          const historyResult = historyPrior.getScores(candidateTargetIds);
          const historyTopEntry = historyResult.debug.top[0];
          setHistoryTop(
            historyTopEntry && historyTopEntry.s > 0
              ? { id: historyTopEntry.id, score: historyTopEntry.s }
              : null,
          );

          let historyOverride = false;
          if (historyEnabled) {
            const hybrid = applyHistoryBonus({
              basePredictedId,
              baseConfidence,
              candidateIds: candidateTargetIds,
              historyScores: historyResult.scores,
              options: {
                weakConfidenceThreshold: historyWeakConfidenceThreshold,
                bonusWeight: historyBonusWeight,
              },
            });
            predictedTargetId = hybrid.predictedId;
            confidence = hybrid.confidence;
            historyOverride = Boolean(
              basePredictedId &&
                hybrid.predictedId &&
                hybrid.predictedId !== basePredictedId,
            );
          }

          if (historyEnabled) {
            const nextTotal = historyStatsRef.current.totalTicks + 1;
            const nextOverrides =
              historyStatsRef.current.overrides + (historyOverride ? 1 : 0);
            historyStatsRef.current = {
              totalTicks: nextTotal,
              overrides: nextOverrides,
            };
            setHistoryStats(historyStatsRef.current);
          }
          setPredictionState({ predictedTargetId, confidence, candidateTargetIds });
        }
      }

      const tickResult = alarmPolicy.updateTick({
        targetId: predictedTargetId,
        confidence,
        t: now,
      });
      setAlarmState(tickResult.state);
      setAlarmStats(tickResult.stats);
    }, predictionIntervalMsSetting);

    return () => globalThis.clearInterval(id);
  }, [
    behaviorTracker,
    candidateCount,
    currentRunId,
    getLayout,
    modelState.status,
    predict,
    phase,
    createEmptyPredictionState,
    setPredictionState,
    alarmPolicy,
    setAlarmState,
    setAlarmStats,
    historyBonusWeight,
    historyPrior,
    historyEnabled,
    historyWeakConfidenceThreshold,
    predictionIntervalMsSetting,
    sampleWindowMsSetting,
  ]);

  useEffect(() => {
    if (typeof process !== 'undefined' && process.env.NODE_ENV === 'production') return undefined;
    if (phase !== 'phase1') return undefined;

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
  }, [behaviorTracker, phase]);

  const startPhase1 = useCallback(
    (options?: { resetSamples?: boolean }) => {
      const resetSamples = options?.resetSamples ?? true;
      if (phase === 'phase1' || phase === 'training') return;
      setPhase('phase1');
      setTrialIndex(0);
      setPhase2Results([]);
      setPhase2Runs([]);
      setCurrentRunId(null);
      if (resetSamples) {
        setTrainingSamples([]);
        runSequenceRef.current = 0;
      }
      outcomesRef.current = [];
      setPredictionState(createEmptyPredictionState());
      setClickOutcomes([]);
      clickOutcomesRef.current = [];
      setCandidateDebugLogs([]);
      resetAlarmPolicy();
      setSessionStartedAt((prev) => (resetSamples ? Date.now() : prev ?? Date.now()));
      setSummary(null);
      setLastAnswerCorrect(null);
      if (resetSamples) resetTaskSequence();
      setCurrentTask(mode === 'task' ? nextTask() : null);
      behaviorTracker.clear();
    },
    [
      behaviorTracker,
      createEmptyPredictionState,
      mode,
      nextTask,
      phase,
      resetAlarmPolicy,
      resetTaskSequence,
      setPredictionState,
    ],
  );

  const addTrainingRound = useCallback(() => {
    if (phase === 'phase2') return;
    startPhase1({ resetSamples: false });
  }, [phase, startPhase1]);

  const resetExperiment = useCallback(async () => {
    behaviorTracker.stop();
    behaviorTracker.clear();
    outcomesRef.current = [];
    setPhase('idle');
    setTrialIndex(0);
    setTrainingSamples([]);
    setPhase2Results([]);
    setPhase2Runs([]);
    setCurrentRunId(null);
    runSequenceRef.current = 0;
    setPredictionState(createEmptyPredictionState());
    setClickOutcomes([]);
    clickOutcomesRef.current = [];
    setCandidateDebugLogs([]);
    resetAlarmPolicy();
    resetHistoryStats();
    resetTrainingHistory();
    resetTaskSequence();
    setCurrentTask(mode === 'task' ? nextTask() : null);
    setSummary(null);
    setLastAnswerCorrect(null);
    setSessionStartedAt(null);
    await resetModel();
  }, [
    behaviorTracker,
    createEmptyPredictionState,
    mode,
    nextTask,
    resetAlarmPolicy,
    resetHistoryStats,
    resetModel,
    resetTaskSequence,
    resetTrainingHistory,
    setPredictionState,
  ]);

  const finishExperiment = useCallback(
    async (results: Phase2Result[], clicks: ClickOutcome[]) => {
      behaviorTracker.stop();
      const now = Date.now();
      const alarmMetrics = computeAlarmMetrics(results);
      const clickMetrics = computeClickMetrics(clicks);
      let updatedRuns = phase2Runs;
      if (currentRunId) {
        updatedRuns = phase2Runs.map((run) =>
          run.runId === currentRunId
            ? {
                ...run,
                finishedAt: now,
                outcomes: results,
                metrics: alarmMetrics,
                clickMetrics,
              }
            : run,
        );
        setPhase2Runs(updatedRuns);
      }
      const runIndex = currentRunId
        ? updatedRuns.findIndex((run) => run.runId === currentRunId)
        : -1;
      setSummary({
        clickAccuracy: clickMetrics.accuracy,
        clickTotal: clickMetrics.total,
        samples: trainingSamples.length,
        results: results.length,
        alarmMetrics,
        runId: currentRunId ?? undefined,
        runNumber: runIndex >= 0 ? runIndex + 1 : undefined,
      });
      setPhase('finished');
      setCurrentRunId(null);

      if (saveSession) {
        await saveSession({
          startedAt: sessionStartedAt ?? now,
          finishedAt: now,
          samples: trainingSamples,
          results,
          runs: updatedRuns.length ? updatedRuns : undefined,
          targets,
        });
      }
    },
    [
      behaviorTracker,
      currentRunId,
      phase2Runs,
      saveSession,
      sessionStartedAt,
      targets,
      trainingSamples,
    ],
  );

  const startPhase2Run = useCallback((options?: { force?: boolean }) => {
    const force = options?.force ?? false;
    if (modelState.status !== 'ready' && !force) return;
    if (currentRunId) return;
    runSequenceRef.current += 1;
    const runId = `run-${runSequenceRef.current}`;
    setPhase('phase2');
    setTrialIndex(0);
    setCurrentRunId(runId);
    setPhase2Results([]);
    outcomesRef.current = [];
    setPhase2Runs((runs) => [
      ...runs,
      {
        runId,
        startedAt: Date.now(),
        outcomes: [],
        metrics: computeAlarmMetrics([]),
        clickMetrics: { total: 0, correct: 0, accuracy: 0 },
      },
    ]);
    setPredictionState(createEmptyPredictionState());
    setClickOutcomes([]);
    clickOutcomesRef.current = [];
    setCandidateDebugLogs([]);
    resetAlarmPolicy();
    resetHistoryStats();
    setLastAnswerCorrect(null);
    setCurrentTask(mode === 'task' ? nextTask() : null);
    setSummary(null);
    behaviorTracker.clear();
  }, [
    behaviorTracker,
    createEmptyPredictionState,
    currentRunId,
    mode,
    modelState.status,
    nextTask,
    resetAlarmPolicy,
    resetHistoryStats,
    setPredictionState,
  ]);

  const beginTraining = useCallback(
    async (samples: TrainingSample[]) => {
      setPhase('training');
      const candidateSamples = toCandidateSamples(samples, candidateCount);
      const trained = await train(candidateSamples, candidateCount);
      if (trained) {
        setPhase2Runs([]);
        setCurrentRunId(null);
        setPhase2Results([]);
        setPredictionState(createEmptyPredictionState());
        setSummary(null);
        setTrialIndex(0);
        startPhase2Run({ force: true });
      } else {
        setPhase('finished');
      }
    },
    [candidateCount, createEmptyPredictionState, setPredictionState, startPhase2Run, train],
  );

  useEffect(() => {
    if (modelState.status !== 'ready' || phase !== 'idle' || currentRunId) return;
    const timer = globalThis.setTimeout(() => {
      startPhase2Run();
    }, 0);
    return () => globalThis.clearTimeout(timer);
  }, [currentRunId, modelState.status, phase, startPhase2Run]);

  const handleChoice = useCallback(
    (targetId: string) => {
      if (mode === 'task' && currentTask) {
        setLastAnswerCorrect(targetId === currentTask.correctTargetId);
      } else {
        setLastAnswerCorrect(null);
      }

      if (phase === 'phase1') {
        const clickTime = eventSource.now();
        const sampleEndMs = Math.max(0, clickTime - clickPredictionLeadMsSetting);
        const events = behaviorTracker.getRecentEvents(sampleWindowMsSetting, sampleEndMs);
        const sample = buildTrainingSample(events, getLayout(), targetId, candidateCount);
        const updatedSamples = sample ? [...trainingSamples, sample] : trainingSamples;
        if (sample) setTrainingSamples(updatedSamples);
        setTrialIndex((prev) => {
          const next = prev + 1;
          if (next >= phase1TrialsSetting) {
            beginTraining(updatedSamples);
          }
          if (mode === 'task' && next < phase1TrialsSetting) {
            setCurrentTask(nextTask());
          }
          return next;
        });
        recordHistoryClick(targetId);
        return;
      }

      if (phase === 'phase2') {
        if (!currentRunId) return;
        const tClick = Date.now();
        const clickTime = eventSource.now();
        const sampleEndMs = Math.max(0, clickTime - clickPredictionLeadMsSetting);
        const events = behaviorTracker.getRecentEvents(sampleWindowMsSetting, sampleEndMs);
        const featurePack = buildFeaturePack(events, getLayout(), candidateCount);
        const probabilities = featurePack ? predict(featurePack.features) : null;

        const candidateTargetIds = featurePack?.candidateTargetIds ?? [];
        const labelIndex = candidateTargetIds.indexOf(targetId);
        const labelInCandidates = labelIndex !== -1;
        const historyResult = candidateTargetIds.length
          ? historyPrior.getScores(candidateTargetIds)
          : null;

        let predictedAtClick: string | null = null;
        let confidenceAtClick: number | null = null;
        let top1Prob: number | null = null;
        let top2Prob: number | null = null;
        let margin: number | null = null;
        let top1TargetId: string | undefined;
        let basePredictedAtClick: string | null = null;
        let baseConfidenceAtClick: number | null = null;

        if (probabilities && probabilities.length === candidateCount) {
          let firstIdx = -1;
          let secondIdx = -1;
          let firstVal = -Infinity;
          let secondVal = -Infinity;
          probabilities.forEach((value, idx) => {
            if (value > firstVal) {
              secondVal = firstVal;
              secondIdx = firstIdx;
              firstVal = value;
              firstIdx = idx;
            } else if (value > secondVal) {
              secondVal = value;
              secondIdx = idx;
            }
          });
          if (firstIdx >= 0) {
            basePredictedAtClick = candidateTargetIds[firstIdx] ?? null;
            baseConfidenceAtClick = probabilities[firstIdx] ?? null;
            predictedAtClick = basePredictedAtClick;
            confidenceAtClick = baseConfidenceAtClick;
            top1Prob = baseConfidenceAtClick;
            top1TargetId = candidateTargetIds[firstIdx];
          }
          if (secondIdx >= 0) {
            top2Prob = probabilities[secondIdx] ?? null;
          }
          if (top1Prob !== null && top2Prob !== null) {
            margin = top1Prob - top2Prob;
          }
        }

        if (historyEnabled && historyResult) {
          const hybrid = applyHistoryBonus({
            basePredictedId: basePredictedAtClick,
            baseConfidence: baseConfidenceAtClick,
            candidateIds: candidateTargetIds,
            historyScores: historyResult.scores,
            options: {
              weakConfidenceThreshold: historyWeakConfidenceThreshold,
              bonusWeight: historyBonusWeight,
            },
          });
          predictedAtClick = hybrid.predictedId;
          confidenceAtClick = hybrid.confidence;
        }

        const alarmClick = alarmPolicy.onClick(targetId, tClick);
        setAlarmState(alarmClick.state);
        setAlarmStats(alarmClick.stats);
        let leadMs: number | null = null;
        const alarmOutcomes = alarmClick.outcomes.map((outcome) => {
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
              tClick: outcome.tClick,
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
        const updatedOutcomes = setOutcomes([...outcomesRef.current, ...alarmOutcomes]);

        const clickOutcome: ClickOutcome = {
          t: tClick,
          runId: currentRunId ?? undefined,
          actualTargetId: targetId,
          predictedTargetId: predictedAtClick ?? null,
          confidence: confidenceAtClick ?? null,
          isCorrect: Boolean(predictedAtClick && predictedAtClick === targetId),
          leadMs,
        };
        const updatedClicks = pushClickOutcome(clickOutcome);

        pushCandidateDebugLog({
          t: tClick,
          candidateTargetIds,
          labelTargetId: targetId,
          labelIndex,
          labelInCandidates,
          top1TargetId,
          top1Prob,
          top2Prob,
          margin,
        });
        recordHistoryClick(targetId);

        setTrialIndex((prev) => {
          const next = prev + 1;
          if (next >= phase2TrialsSetting) {
            const finalized = finalizeOutcomes(true, updatedOutcomes);
            finishExperiment(finalized, updatedClicks);
          }
          if (mode === 'task' && next < phase2TrialsSetting) {
            setCurrentTask(nextTask());
          }
          return next;
        });
      }
    },
    [
      behaviorTracker,
      beginTraining,
      candidateCount,
      clickPredictionLeadMsSetting,
      eventSource,
      finalizeOutcomes,
      finishExperiment,
      getLayout,
      historyBonusWeight,
      phase,
      mode,
      currentTask,
      phase1TrialsSetting,
      phase2TrialsSetting,
      alarmPolicy,
      setAlarmState,
      setAlarmStats,
      predict,
      pushCandidateDebugLog,
      pushClickOutcome,
      currentRunId,
      nextTask,
      setOutcomes,
      trainingSamples,
      historyPrior,
      historyEnabled,
      historyWeakConfidenceThreshold,
      recordHistoryClick,
      sampleWindowMsSetting,
    ],
  );

  const handlePrimaryAction = useCallback(() => {
    if (phase === 'idle') {
      startPhase1({ resetSamples: true });
    } else if (phase === 'finished') {
      startPhase2Run();
    } else if (phase === 'phase2') {
      const finalized = finalizeOutcomes(true);
      finishExperiment(finalized, clickOutcomesRef.current);
    }
  }, [finalizeOutcomes, finishExperiment, phase, startPhase1, startPhase2Run]);

  const alarmMetrics = useMemo(() => computeAlarmMetrics(phase2Results), [phase2Results]);
  const clickMetrics = useMemo(() => computeClickMetrics(clickOutcomes), [clickOutcomes]);
  const clickTimeAccuracy = clickMetrics.accuracy;

  const lastResult = phase2Results[phase2Results.length - 1];
  const currentRunIndex = currentRunId
    ? phase2Runs.findIndex((run) => run.runId === currentRunId)
    : -1;
  const currentRunNumber = currentRunIndex >= 0 ? currentRunIndex + 1 : null;
  const runCount = phase2Runs.length;
  const runMetrics: RunMetrics[] = useMemo(
    () =>
      phase2Runs.map((run, idx) => {
        const runAccuracy = run.clickMetrics.accuracy;
        return {
          runId: idx + 1,
          startedAt: run.startedAt,
          finishedAt: run.finishedAt,
          accuracy: runAccuracy,
          precision: run.metrics.precision,
          recall: run.metrics.recall,
          avgLeadMs: run.metrics.avgLeadTimeMs ?? undefined,
          outcomesCount: run.outcomes.length,
        };
      }),
    [phase2Runs],
  );

  const precisionRecallByThreshold = useMemo(() => {
    const thresholds = [0.5, 0.6, 0.7, 0.8, 0.9, 0.95];
    const totalPositives =
      phase2Results.filter((item) => item.type === 'TP').length +
      phase2Results.filter((item) => item.type === 'FN').length;
    const tpWithConfidence = phase2Results.filter(
      (item): item is Phase2Result & { confidence: number } =>
        item.type === 'TP' && typeof item.confidence === 'number',
    );
    const fpWithConfidence = phase2Results.filter(
      (item): item is Phase2Result & { confidence: number } =>
        item.type === 'FP' && typeof item.confidence === 'number',
    );
    return thresholds.map((threshold) => {
      const tpCount = tpWithConfidence.filter((item) => item.confidence >= threshold).length;
      const fpCount = fpWithConfidence.filter((item) => item.confidence >= threshold).length;
      const precisionValue = tpCount + fpCount > 0 ? tpCount / (tpCount + fpCount) : 0;
      const recallValue = totalPositives > 0 ? tpCount / totalPositives : 0;
      return { threshold, precision: precisionValue, recall: recallValue };
    });
  }, [phase2Results]);

  const clearDiagnostics = useCallback(() => {
    if (phase === 'phase2' || phase === 'training') return;
    outcomesRef.current = [];
    setPhase2Results([]);
    setPhase2Runs([]);
    runSequenceRef.current = 0;
    setClickOutcomes([]);
    clickOutcomesRef.current = [];
    setCandidateDebugLogs([]);
    resetAlarmPolicy();
    resetHistoryStats();
    resetTrainingHistory();
    setSummary(null);
    setPredictionState(createEmptyPredictionState());
  }, [
    createEmptyPredictionState,
    phase,
    resetAlarmPolicy,
    resetHistoryStats,
    resetTrainingHistory,
    setPredictionState,
  ]);

  return {
    targets,
    candidateCount,
    phase,
    trialIndex,
    totals: { phase1: phase1TrialsSetting, phase2: phase2TrialsSetting },
    sampleWindowMs: sampleWindowMsSetting,
    modelState,
    lastPrediction,
    lastResult,
    clickTimeAccuracy,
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
    historyOverrides: historyStats.overrides,
    historyTotalTicks: historyStats.totalTicks,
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
