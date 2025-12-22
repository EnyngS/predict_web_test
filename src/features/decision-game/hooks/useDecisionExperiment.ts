import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { saveSession } from '../model/storage';
import {
  ALARM_COOLDOWN_MS,
  ALARM_HORIZON_MS,
  ALARM_MIN_LEAD_MS,
  ALARM_THRESHOLD,
  CANDIDATE_COUNT,
  MOVE_THROTTLE_MS,
  PHASE1_TRIALS,
  PHASE2_TRIALS,
  PREDICTION_INTERVAL_MS,
  SAMPLE_WINDOW_MS,
} from '../model/constants';
import { buildFeaturePack, buildTrainingSample } from '../model/samples';
import { generateTask } from '../model/tasks';
import { useBehaviorTracker } from './useBehaviorTracker';
import { usePredictionModel } from './usePredictionModel';
import { useTargetsLayout } from './useTargetsLayout';
import type {
  AlarmEvent,
  AlarmMetrics,
  CandidateTrainingSample,
  InteractionMode,
  Phase,
  Phase2Result,
  Phase2Run,
  PredictionState,
  Target,
  TrialTask,
  TrainingSample,
} from '../model/types';
const DEFAULT_TARGETS: Target[] = 'ABCDEFGHIJ'.split('').map((id) => ({
  id,
  title: `Вариант ${id}`,
}));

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

const matchAlarmToClick = (
  alarms: AlarmEvent[],
  tClick: number,
  actualTargetId: string,
): AlarmEvent | null => {
  const candidates = alarms.filter(
    (alarm) =>
      alarm.predictedTargetId === actualTargetId &&
      tClick >= alarm.tAlarm + ALARM_MIN_LEAD_MS &&
      tClick <= alarm.tAlarm + ALARM_HORIZON_MS,
  );
  if (!candidates.length) return null;
  return candidates.reduce((latest, alarm) =>
    !latest || alarm.tAlarm > latest.tAlarm ? alarm : latest,
  );
};

const pruneExpiredAlarms = (
  alarms: AlarmEvent[],
  now: number,
  horizonMs: number,
): { active: AlarmEvent[]; expired: AlarmEvent[] } => {
  const active: AlarmEvent[] = [];
  const expired: AlarmEvent[] = [];
  alarms.forEach((alarm) => {
    if (now > alarm.tAlarm + horizonMs) {
      expired.push(alarm);
    } else {
      active.push(alarm);
    }
  });
  return { active, expired };
};

const toFpOutcome = (alarm: AlarmEvent): Phase2Result => ({
  type: 'FP',
  tAlarm: alarm.tAlarm,
  predictedTargetId: alarm.predictedTargetId,
  confidence: alarm.confidence,
});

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

const createRunId = () => `run-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const useDecisionExperiment = () => {
  const targets = useMemo(() => DEFAULT_TARGETS, []);
  const candidateCount = Math.min(CANDIDATE_COUNT, targets.length);

  const { registerTargetRef, getLayout } = useTargetsLayout();
  const behaviorTracker = useBehaviorTracker({
    throttleMs: MOVE_THROTTLE_MS,
  });
  const { state: modelState, predict, train, load, reset: resetModel } = usePredictionModel();

  const [phase, setPhase] = useState<Phase>('idle');
  const [mode, setModeState] = useState<InteractionMode>('task');
  const [trialIndex, setTrialIndex] = useState(0);
  const [trainingSamples, setTrainingSamples] = useState<TrainingSample[]>([]);
  const [phase2Runs, setPhase2Runs] = useState<Phase2Run[]>([]);
  const [currentRunId, setCurrentRunId] = useState<string | null>(null);
  const [phase2Results, setPhase2Results] = useState<Phase2Result[]>([]);
  const [lastPrediction, setLastPrediction] = useState<PredictionState>({
    predictedTargetId: null,
    confidence: null,
    candidateTargetIds: [],
  });
  const [currentTask, setCurrentTask] = useState<TrialTask | null>(() =>
    generateTask(DEFAULT_TARGETS),
  );
  const [lastAnswerCorrect, setLastAnswerCorrect] = useState<boolean | null>(null);
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  const [summary, setSummary] = useState<{
    accuracy: number;
    samples: number;
    results: number;
    alarmMetrics: AlarmMetrics;
    runId?: string;
    runNumber?: number;
  } | null>(null);

  const pendingAlarmsRef = useRef<AlarmEvent[]>([]);
  const alarmCooldownUntilRef = useRef(0);
  const outcomesRef = useRef<Phase2Result[]>([]);

  const pushOutcome = useCallback(
    (outcome: Phase2Result) => {
      outcomesRef.current = [...outcomesRef.current, outcome];
      setPhase2Results(outcomesRef.current);
      if (currentRunId) {
        setPhase2Runs((runs) =>
          runs.map((run) =>
            run.runId === currentRunId
              ? {
                  ...run,
                  outcomes: outcomesRef.current,
                  metrics: computeAlarmMetrics(outcomesRef.current),
                }
              : run,
          ),
        );
      }
    },
    [currentRunId],
  );

  const finalizeOutcomes = useCallback((forceExpire = false) => {
    const now = Date.now();
    const { active, expired } = pruneExpiredAlarms(
      pendingAlarmsRef.current,
      now,
      ALARM_HORIZON_MS,
    );
    const toFlush = forceExpire ? [...expired, ...active] : expired;
    pendingAlarmsRef.current = forceExpire ? [] : active;
    toFlush.forEach((alarm) => pushOutcome(toFpOutcome(alarm)));
    return outcomesRef.current;
  }, [pushOutcome]);

  const setMode = useCallback(
    (nextMode: InteractionMode) => {
      if (phase !== 'idle' && phase !== 'finished') return;
      setModeState(nextMode);
      setLastAnswerCorrect(null);
      setCurrentTask(nextMode === 'task' ? generateTask(targets) : null);
    },
    [phase, targets],
  );

  useEffect(() => {
    load();
  }, [load]);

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

    const id = window.setInterval(() => {
      const now = Date.now();
      const { active, expired } = pruneExpiredAlarms(
        pendingAlarmsRef.current,
        now,
        ALARM_HORIZON_MS,
      );
      pendingAlarmsRef.current = active;
      expired.forEach((alarm) => pushOutcome(toFpOutcome(alarm)));

      const events = behaviorTracker
        .getRecentEvents(SAMPLE_WINDOW_MS)
        .filter((event) => event.type === 'move'); // ignore click events to keep look-ahead clean
      const featurePack = buildFeaturePack(events, getLayout(), candidateCount);
      if (!featurePack) {
        setLastPrediction({
          predictedTargetId: null,
          confidence: null,
          candidateTargetIds: [],
        });
        return;
      }
      const probabilities = predict(featurePack.features);
      if (!probabilities || probabilities.length !== candidateCount) return;

      const { candidateTargetIds } = featurePack;
      const topIndex = probabilities.indexOf(Math.max(...probabilities));
      const predictedTargetId = candidateTargetIds[topIndex] ?? null;
      const confidence = probabilities[topIndex] ?? null;
      setLastPrediction({ predictedTargetId, confidence, candidateTargetIds });

      if (
        predictedTargetId &&
        confidence !== null &&
        confidence >= ALARM_THRESHOLD &&
        now >= alarmCooldownUntilRef.current
      ) {
        const alarm: AlarmEvent = {
          id: `${now}-${Math.random().toString(16).slice(2)}`,
          tAlarm: now,
          predictedTargetId,
          candidateTargetIds,
          confidence,
        };
        pendingAlarmsRef.current = [...pendingAlarmsRef.current, alarm];
        alarmCooldownUntilRef.current = now + ALARM_COOLDOWN_MS;
      }
    }, PREDICTION_INTERVAL_MS);

    return () => window.clearInterval(id);
  }, [
    behaviorTracker,
    candidateCount,
    currentRunId,
    getLayout,
    modelState.status,
    predict,
    phase,
    pushOutcome,
  ]);

  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return undefined;
    if (phase !== 'phase1') return undefined;

    const id = window.setInterval(() => {
      const stats = behaviorTracker.getStats(1000);
      console.debug(
        '[decision-game][phase1] buffer',
        stats.total,
        'moves/sec',
        stats.movePerSec.toFixed(1),
      );
    }, 3000);

    return () => window.clearInterval(id);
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
      }
      outcomesRef.current = [];
      pendingAlarmsRef.current = [];
      alarmCooldownUntilRef.current = 0;
      setLastPrediction({ predictedTargetId: null, confidence: null, candidateTargetIds: [] });
      setSessionStartedAt((prev) => (resetSamples ? Date.now() : prev ?? Date.now()));
      setSummary(null);
      setLastAnswerCorrect(null);
      setCurrentTask(mode === 'task' ? generateTask(targets) : null);
      behaviorTracker.clear();
    },
    [behaviorTracker, mode, phase, targets],
  );

  const addTrainingRound = useCallback(() => {
    if (phase === 'phase2') return;
    startPhase1({ resetSamples: false });
  }, [phase, startPhase1]);

  const resetExperiment = useCallback(async () => {
    behaviorTracker.stop();
    behaviorTracker.clear();
    pendingAlarmsRef.current = [];
    outcomesRef.current = [];
    alarmCooldownUntilRef.current = 0;
    setPhase('idle');
    setTrialIndex(0);
    setTrainingSamples([]);
    setPhase2Results([]);
    setPhase2Runs([]);
    setCurrentRunId(null);
    setLastPrediction({ predictedTargetId: null, confidence: null, candidateTargetIds: [] });
    setCurrentTask(mode === 'task' ? generateTask(targets) : null);
    setSummary(null);
    setLastAnswerCorrect(null);
    setSessionStartedAt(null);
    await resetModel();
  }, [behaviorTracker, mode, resetModel, targets]);

  const finishExperiment = useCallback(
    async (results: Phase2Result[]) => {
      behaviorTracker.stop();
      const now = Date.now();
      const alarmMetrics = computeAlarmMetrics(results);
      const clicksTotal = alarmMetrics.tp + alarmMetrics.fn;
      const accuracy = clicksTotal ? alarmMetrics.tp / clicksTotal : 0;
      let updatedRuns = phase2Runs;
      if (currentRunId) {
        updatedRuns = phase2Runs.map((run) =>
          run.runId === currentRunId
            ? { ...run, finishedAt: now, outcomes: results, metrics: alarmMetrics }
            : run,
        );
        setPhase2Runs(updatedRuns);
      }
      const runIndex = currentRunId
        ? updatedRuns.findIndex((run) => run.runId === currentRunId)
        : -1;
      setSummary({
        accuracy,
        samples: trainingSamples.length,
        results: results.length,
        alarmMetrics,
        runId: currentRunId ?? undefined,
        runNumber: runIndex >= 0 ? runIndex + 1 : undefined,
      });
      setPhase('finished');
      setCurrentRunId(null);

      await saveSession({
        startedAt: sessionStartedAt ?? now,
        finishedAt: now,
        samples: trainingSamples,
        results,
        runs: updatedRuns.length ? updatedRuns : undefined,
        targets,
      });
    },
    [behaviorTracker, currentRunId, phase2Runs, sessionStartedAt, targets, trainingSamples],
  );

  const startPhase2Run = useCallback(() => {
    if (modelState.status !== 'ready') return;
    if (currentRunId) return;
    const runId = createRunId();
    setPhase('phase2');
    setTrialIndex(0);
    setCurrentRunId(runId);
    setPhase2Results([]);
    outcomesRef.current = [];
    pendingAlarmsRef.current = [];
    alarmCooldownUntilRef.current = 0;
    setPhase2Runs((runs) => [
      ...runs,
      {
        runId,
        startedAt: Date.now(),
        outcomes: [],
        metrics: computeAlarmMetrics([]),
      },
    ]);
    setLastPrediction({ predictedTargetId: null, confidence: null, candidateTargetIds: [] });
    setLastAnswerCorrect(null);
    setCurrentTask(mode === 'task' ? generateTask(targets) : null);
    setSummary(null);
    behaviorTracker.clear();
  }, [behaviorTracker, currentRunId, mode, modelState.status, targets]);

  const beginTraining = useCallback(
    async (samples: TrainingSample[]) => {
      setPhase('training');
      const candidateSamples = toCandidateSamples(samples, candidateCount);
      const trained = await train(candidateSamples, candidateCount);
      if (trained) {
        setPhase2Runs([]);
        setCurrentRunId(null);
        setPhase2Results([]);
        setLastPrediction({
          predictedTargetId: null,
          confidence: null,
          candidateTargetIds: [],
        });
        setSummary(null);
        setTrialIndex(0);
        startPhase2Run();
      } else {
        setPhase('finished');
      }
    },
    [candidateCount, startPhase2Run, train],
  );

  useEffect(() => {
    if(modelState.status === 'ready') startPhase2Run();
      
  }, [modelState.status])

  const handleChoice = useCallback(
    (targetId: string) => {
      if (mode === 'task' && currentTask) {
        setLastAnswerCorrect(targetId === currentTask.correctTargetId);
      } else {
        setLastAnswerCorrect(null);
      }

      if (phase === 'phase1') {
        const events = behaviorTracker.getRecentEvents(SAMPLE_WINDOW_MS);
        const sample = buildTrainingSample(events, getLayout(), targetId, candidateCount);
        const updatedSamples = sample ? [...trainingSamples, sample] : trainingSamples;
        if (sample) setTrainingSamples(updatedSamples);
        setTrialIndex((prev) => {
          const next = prev + 1;
          if (next >= PHASE1_TRIALS) {
            beginTraining(updatedSamples);
          }
          if (mode === 'task' && next < PHASE1_TRIALS) {
            setCurrentTask(generateTask(targets));
          }
          return next;
        });
        return;
      }

      if (phase === 'phase2') {
        if (!currentRunId) return;
        const tClick = Date.now();
        const pruned = pruneExpiredAlarms(pendingAlarmsRef.current, tClick, ALARM_HORIZON_MS);
        pendingAlarmsRef.current = pruned.active;
        pruned.expired.forEach((alarm) => pushOutcome(toFpOutcome(alarm)));

        const matchedAlarm = matchAlarmToClick(
          pendingAlarmsRef.current,
          tClick,
          targetId,
        );
        if (matchedAlarm) {
          pendingAlarmsRef.current = pendingAlarmsRef.current.filter(
            (alarm) => alarm.id !== matchedAlarm.id,
          );
          pushOutcome({
            type: 'TP',
            tAlarm: matchedAlarm.tAlarm,
            tClick,
            actualTargetId: targetId,
            predictedTargetId: matchedAlarm.predictedTargetId,
            confidence: matchedAlarm.confidence,
            leadTimeMs: tClick - matchedAlarm.tAlarm,
          });
        } else {
          pushOutcome({
            type: 'FN',
            tClick,
            actualTargetId: targetId,
          });
        }

        setTrialIndex((prev) => {
          const next = prev + 1;
          if (next >= PHASE2_TRIALS) {
            const finalized = finalizeOutcomes(true);
            finishExperiment(finalized);
          }
          if (mode === 'task' && next < PHASE2_TRIALS) {
            setCurrentTask(generateTask(targets));
          }
          return next;
        });
      }
    },
    [
      behaviorTracker,
      beginTraining,
      candidateCount,
      finalizeOutcomes,
      finishExperiment,
      getLayout,
      phase,
      mode,
      currentTask,
      pushOutcome,
      currentRunId,
      trainingSamples,
      targets,
    ],
  );

  const handlePrimaryAction = useCallback(() => {
    if (phase === 'idle') {
      startPhase1({ resetSamples: true });
    } else if (phase === 'finished') {
      startPhase2Run();
    } else if (phase === 'phase2') {
      const finalized = finalizeOutcomes(true);
      finishExperiment(finalized);
    }
  }, [finalizeOutcomes, finishExperiment, phase, startPhase1, startPhase2Run]);

  const alarmMetrics = useMemo(() => computeAlarmMetrics(phase2Results), [phase2Results]);
  const clicksTotal = alarmMetrics.tp + alarmMetrics.fn;
  const accuracy = clicksTotal ? alarmMetrics.tp / clicksTotal : 0;

  const lastResult = phase2Results[phase2Results.length - 1];
  const currentRunIndex = currentRunId
    ? phase2Runs.findIndex((run) => run.runId === currentRunId)
    : -1;
  const currentRunNumber = currentRunIndex >= 0 ? currentRunIndex + 1 : null;
  const runCount = phase2Runs.length;

  return {
    targets,
    candidateCount,
    phase,
    trialIndex,
    totals: { phase1: PHASE1_TRIALS, phase2: PHASE2_TRIALS },
    sampleWindowMs: SAMPLE_WINDOW_MS,
    modelState,
    lastPrediction,
    lastResult,
    accuracy,
    alarmMetrics,
    summary,
    phase2Runs,
    runCount,
    currentRunId,
    currentRunNumber,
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
