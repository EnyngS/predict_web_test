import { useCallback, useEffect, useMemo, useState } from 'react';

import { saveSession } from '../model/storage';
import { CANDIDATE_COUNT, MOVE_THROTTLE_MS, PHASE1_TRIALS, PHASE2_TRIALS, PREDICTION_INTERVAL_MS, SAMPLE_WINDOW_MS } from '../model/constants';
import { buildFeaturePack, buildTrainingSample } from '../model/samples';
import { useBehaviorTracker } from './useBehaviorTracker';
import { usePredictionModel } from './usePredictionModel';
import { useTargetsLayout } from './useTargetsLayout';
import type {
  CandidateTrainingSample,
  Phase,
  Phase2Result,
  PredictionState,
  Target,
  TrainingSample,
} from '../model/types';
import type { TargetLayout } from '../model/types';

const DEFAULT_TARGETS: Target[] = 'ABCDEFGHIJ'.split('').map((id) => ({
  id,
  title: `Вариант ${id}`,
}));

const findHoveredTarget = (layouts: TargetLayout[], clientX: number, clientY: number) =>
  layouts.find(
    (layout) =>
      clientX >= layout.rect.left &&
      clientX <= layout.rect.right &&
      clientY >= layout.rect.top &&
      clientY <= layout.rect.bottom,
  )?.id;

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

export const useDecisionExperiment = () => {
  const targets = useMemo(() => DEFAULT_TARGETS, []);
  const candidateCount = Math.min(CANDIDATE_COUNT, targets.length);

  const { registerTargetRef, getLayout } = useTargetsLayout();
  const getHoveredTargetId = useCallback(
    (x: number, y: number) => findHoveredTarget(getLayout(), x, y),
    [getLayout],
  );
  const behaviorTracker = useBehaviorTracker({
    throttleMs: MOVE_THROTTLE_MS,
    getHoveredTargetId,
  });
  const { state: modelState, predict, train, load } = usePredictionModel();

  const [phase, setPhase] = useState<Phase>('idle');
  const [trialIndex, setTrialIndex] = useState(0);
  const [trainingSamples, setTrainingSamples] = useState<TrainingSample[]>([]);
  const [phase2Results, setPhase2Results] = useState<Phase2Result[]>([]);
  const [lastPrediction, setLastPrediction] = useState<PredictionState>({
    predictedTargetId: null,
    confidence: null,
    candidateTargetIds: [],
  });
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  const [summary, setSummary] = useState<{ accuracy: number; samples: number; results: number } | null>(null);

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
    if (phase !== 'phase2' || modelState.status !== 'ready') return undefined;

    const id = window.setInterval(() => {
      const events = behaviorTracker.getRecentEvents(SAMPLE_WINDOW_MS);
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
      if (!probabilities) return;

      const { candidateTargetIds } = featurePack;
      const topIndex = probabilities.indexOf(Math.max(...probabilities));
      const predictedTargetId = candidateTargetIds[topIndex] ?? null;
      const confidence = probabilities[topIndex] ?? null;
      setLastPrediction({ predictedTargetId, confidence, candidateTargetIds });
    }, PREDICTION_INTERVAL_MS);

    return () => window.clearInterval(id);
  }, [behaviorTracker, candidateCount, getLayout, modelState.status, predict, phase]);

  const startPhase1 = useCallback(() => {
    setPhase('phase1');
    setTrialIndex(0);
    setTrainingSamples([]);
    setPhase2Results([]);
    setLastPrediction({ predictedTargetId: null, confidence: null, candidateTargetIds: [] });
    setSessionStartedAt(Date.now());
    setSummary(null);
    behaviorTracker.clear();
  }, [behaviorTracker]);

  const finishExperiment = useCallback(
    async (results: Phase2Result[]) => {
      behaviorTracker.stop();
      setPhase('finished');
      const accuracy =
        results.length > 0
          ? results.filter((item) => item.isCorrect).length / results.length
          : 0;
      setSummary({ accuracy, samples: trainingSamples.length, results: results.length });

      await saveSession({
        startedAt: sessionStartedAt ?? Date.now(),
        finishedAt: Date.now(),
        samples: trainingSamples,
        results,
        targets,
      });
    },
    [behaviorTracker, sessionStartedAt, targets, trainingSamples],
  );

  const beginTraining = useCallback(
    async (samples: TrainingSample[]) => {
      setPhase('training');
      const candidateSamples = toCandidateSamples(samples, candidateCount);
      const trained = await train(candidateSamples, candidateCount);
      if (trained) {
        setPhase('phase2');
        setTrialIndex(0);
      } else {
        setPhase('finished');
      }
    },
    [candidateCount, train],
  );

  const handleChoice = useCallback(
    (targetId: string) => {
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
          return next;
        });
        return;
      }

      if (phase === 'phase2') {
        const events = behaviorTracker.getRecentEvents(SAMPLE_WINDOW_MS);
        const featurePack = buildFeaturePack(events, getLayout(), candidateCount);
        if (!featurePack) return;
        const probabilities = predict(featurePack.features);
        if (!probabilities || probabilities.length !== candidateCount) return;
        if (!featurePack.candidateTargetIds.length) return;

        const topIndex = probabilities.indexOf(Math.max(...probabilities));
        const predictedTargetId =
          featurePack.candidateTargetIds[topIndex] ?? featurePack.candidateTargetIds[0];
        const confidence = probabilities[topIndex] ?? 0;
        const result: Phase2Result = {
          t: Date.now(),
          actualTargetId: targetId,
          predictedTargetId,
          confidence,
          isCorrect: predictedTargetId === targetId,
        };

        let updatedResults: Phase2Result[] = phase2Results;
        setPhase2Results((prev) => {
          updatedResults = [...prev, result];
          return updatedResults;
        });

        setTrialIndex((prev) => {
          const next = prev + 1;
          if (next >= PHASE2_TRIALS) {
            finishExperiment(updatedResults);
          }
          return next;
        });
      }
    },
    [
      behaviorTracker,
      beginTraining,
      candidateCount,
      finishExperiment,
      getLayout,
      phase,
      phase2Results,
      predict,
      trainingSamples,
    ],
  );

  const handlePrimaryAction = useCallback(() => {
    if (phase === 'idle' || phase === 'finished') {
      startPhase1();
    } else if (phase === 'phase2') {
      finishExperiment(phase2Results);
    }
  }, [finishExperiment, phase, phase2Results, startPhase1]);

  const accuracy =
    phase2Results.length > 0
      ? phase2Results.filter((item) => item.isCorrect).length / phase2Results.length
      : 0;

  const lastResult = phase2Results[phase2Results.length - 1];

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
    summary,
    registerTargetRef,
    cardsDisabled: phase !== 'phase1' && phase !== 'phase2',
    handleChoice,
    handlePrimaryAction,
  };
};
