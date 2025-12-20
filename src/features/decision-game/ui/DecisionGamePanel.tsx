import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Paper,
  Progress,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from '@mantine/core';

import { experimentDb } from '../../../shared/lib/db/experimentDb';
import { BehaviorTracker } from '../model/behaviorTracker';
import { PredictionModel } from '../model/predictionModel';
import type { PredictionModelState } from '../model/predictionModel';
import { buildFeatureVector, buildSampleFromEvents, SAMPLE_WINDOW_MS } from '../model/samples';
import { TARGET_IDS, type Phase, type Phase2Result, type PredictionResult, type TargetId, type TrainingSample } from '../model/types';

const PHASE1_TRIALS = 40;
const PHASE2_TRIALS = 20;
const PREDICTION_INTERVAL_MS = 200;

const CARD_OPTIONS: { id: TargetId; title: string; description: string }[] = TARGET_IDS.map(
  (id, idx) => ({
    id,
    title: `Вариант ${id}`,
    description: idx < 5 ? 'Верхний ряд вариантов' : 'Нижний ряд вариантов',
  }),
);

export const DecisionGamePanel = () => {
  const trackerRef = useRef(new BehaviorTracker());
  const modelRef = useRef(new PredictionModel());

  const [phase, setPhase] = useState<Phase>('idle');
  const [trialIndex, setTrialIndex] = useState(0);
  const [trainingSamples, setTrainingSamples] = useState<TrainingSample[]>([]);
  const [phase2Results, setPhase2Results] = useState<Phase2Result[]>([]);
  const [modelState, setModelState] = useState<PredictionModelState>({
    status: 'not-trained',
  });
  const [lastPrediction, setLastPrediction] = useState<PredictionResult | null>(null);
  const [sessionStart, setSessionStart] = useState<number | null>(null);

  useEffect(() => {
    modelRef.current.load().finally(() => setModelState({ ...modelRef.current.state }));
  }, []);

  useEffect(() => {
    const tracker = trackerRef.current;
    if (phase === 'phase1' || phase === 'phase2') {
      tracker.startTracking();
      return () => tracker.stopTracking();
    }

    tracker.stopTracking();
    return undefined;
  }, [phase]);

  useEffect(() => {
    if (phase !== 'phase2') return undefined;

    const id = window.setInterval(() => {
      const events = trackerRef.current.getRecentEvents(SAMPLE_WINDOW_MS);
      const features = buildFeatureVector(events);
      if (!features) {
        setLastPrediction(null);
        return;
      }
      const predicted = modelRef.current.predict(features);
      if (!predicted) {
        setLastPrediction(null);
        return;
      }
      setLastPrediction({
        predicted: predicted.predicted,
        probabilities: predicted.probabilities,
        features,
      });
    }, PREDICTION_INTERVAL_MS);

    return () => window.clearInterval(id);
  }, [phase]);

  const beginTraining = useCallback(
    async (samples: TrainingSample[]) => {
      setPhase('training');
      setModelState({ ...modelRef.current.state, status: 'training' });
      trackerRef.current.stopTracking();
      try {
        await modelRef.current.train(samples);
        await modelRef.current.save();
        setModelState({ ...modelRef.current.state });
        setPhase('phase2');
        setTrialIndex(0);
      } catch (error) {
        setModelState({
          status: 'error',
          error: error instanceof Error ? error.message : String(error),
        });
        setPhase('finished');
      }
    },
    [],
  );

  const finishExperiment = useCallback(
    async (results: Phase2Result[]) => {
      trackerRef.current.stopTracking();
      setPhase('finished');
      try {
        await experimentDb.sessions.add({
          startedAt: sessionStart ?? Date.now(),
          finishedAt: Date.now(),
          phase1Samples: trainingSamples,
          phase2Results: results,
        });
      } catch (error) {
        console.error('Failed to save experiment session', error);
      }
    },
    [sessionStart, trainingSamples],
  );

  const handleChoice = (target: TargetId) => {
    if (phase === 'phase1') {
      const events = trackerRef.current.getRecentEvents(SAMPLE_WINDOW_MS);
      const sample = buildSampleFromEvents(events, target);
      let updatedSamples: TrainingSample[] = trainingSamples;
      setTrainingSamples((prev) => {
        updatedSamples = sample ? [...prev, sample] : prev;
        return updatedSamples;
      });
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
      const events = trackerRef.current.getRecentEvents(SAMPLE_WINDOW_MS);
      const features = buildFeatureVector(events);
      const predicted = features ? modelRef.current.predict(features) : null;
      const predictedLabel = predicted?.predicted ?? null;
      const predictedProbability = predictedLabel
        ? predicted?.probabilities[predictedLabel] ?? null
        : null;

      let updatedResults: Phase2Result[] = phase2Results;
      setPhase2Results((prev) => {
        updatedResults = [
          ...prev,
          {
            actual: target,
            predicted: predictedLabel,
            probability: predictedProbability,
            probabilities: predicted?.probabilities ?? null,
            correct: predictedLabel ? predictedLabel === target : false,
            features: features ?? null,
            timestamp: Date.now(),
          },
        ];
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
  };

  const handlePrimaryAction = () => {
    if (phase === 'idle' || phase === 'finished') {
      trackerRef.current.clear();
      setTrainingSamples([]);
      setPhase2Results([]);
      setLastPrediction(null);
      setTrialIndex(0);
      setPhase('phase1');
      setSessionStart(Date.now());
      return;
    }

    if (phase === 'phase2') {
      finishExperiment(phase2Results);
    }
  };

  const totalTrials = phase === 'phase1' ? PHASE1_TRIALS : phase === 'phase2' ? PHASE2_TRIALS : 0;
  const progress = totalTrials ? Math.min(100, (trialIndex / totalTrials) * 100) : 0;

  const phaseLabel = useMemo(() => {
    switch (phase) {
      case 'phase1':
        return 'Фаза 1: сбор данных';
      case 'training':
        return 'Обучение модели';
      case 'phase2':
        return 'Фаза 2: онлайн-предсказание';
      case 'finished':
        return 'Эксперимент завершён';
      default:
        return 'Ожидание старта';
    }
  }, [phase]);

  const phaseDescription = useMemo(() => {
    switch (phase) {
      case 'phase1':
        return 'Выбирайте карточки — мы фиксируем траекторию курсора перед кликом.';
      case 'phase2':
        return 'Модель пытается угадать ваш выбор до клика.';
      case 'training':
        return 'Обучаемся на собранных примерах...';
      case 'finished':
        return 'Сессия завершена, можно начать заново.';
      default:
        return 'Нажмите старт, чтобы собрать первые примеры.';
    }
  }, [phase]);

  const lastResult = phase2Results[phase2Results.length - 1];
  const accuracy =
    phase2Results.length > 0
      ? phase2Results.filter((item) => item.correct).length / phase2Results.length
      : 0;

  const actionLabel = (() => {
    if (phase === 'idle') return 'Начать фазу 1';
    if (phase === 'phase2') return 'Завершить эксперимент';
    if (phase === 'finished') return 'Повторить эксперимент';
    return 'Идёт процесс...';
  })();

  const cardsDisabled = phase !== 'phase1' && phase !== 'phase2';

  const lastPredictedProbability = lastPrediction?.predicted
    ? lastPrediction.probabilities[lastPrediction.predicted] ?? null
    : null;
  const lastActualProbability = lastResult?.probabilities?.[lastResult.actual] ?? null;

  return (
    <Card withBorder shadow="sm" radius="md">
      <Stack gap="md">
        <Group justify="space-between" align="flex-start">
          <Stack gap={4}>
            <Title order={3}>Эксперимент: игра принятия решений</Title>
            <Text size="sm" c="dimmed">
              {phaseDescription}
            </Text>
          </Stack>
          <Badge color={phase === 'phase2' ? 'green' : 'gray'}>{phaseLabel}</Badge>
        </Group>

        <Stack gap={8}>
          <Group justify="space-between">
            <Text size="sm" fw={600}>
              Раунд {Math.min(trialIndex + 1, totalTrials || 1)} / {totalTrials || '—'}
            </Text>
            <Text size="sm" c="dimmed">
              Окно событий: {SAMPLE_WINDOW_MS} мс
            </Text>
          </Group>
          <Progress value={progress} />
        </Stack>

        <SimpleGrid cols={{ base: 2, sm: 3, md: 5 }} spacing="sm">
          {CARD_OPTIONS.map((card) => (
            <Card
              key={card.id}
              withBorder
              radius="md"
              shadow="xs"
              padding="md"
              onClick={() => handleChoice(card.id)}
              data-target-id={card.id}
              style={{ cursor: cardsDisabled ? 'not-allowed' : 'pointer', minHeight: 120 }}
            >
              <Stack gap="xs">
                <Text fw={700} size="md">
                  {card.title}
                </Text>
                <Text size="sm" c="dimmed">
                  {card.description}
                </Text>
              </Stack>
            </Card>
          ))}
        </SimpleGrid>

        <Group justify="space-between" align="flex-start">
          <Button
            onClick={handlePrimaryAction}
            disabled={phase === 'training'}
            leftSection={phase === 'training' ? <Loader size="xs" /> : null}
          >
            {actionLabel}
          </Button>

          <Paper withBorder p="sm" radius="md" style={{ minWidth: 320 }}>
            <Stack gap={6}>
              <Group gap={6}>
                <Text fw={600} size="sm">
                  Статус модели:
                </Text>
                <Badge color={modelState.status === 'ready' ? 'green' : 'gray'}>
                  {modelState.status}
                </Badge>
              </Group>
              {phase === 'training' ? (
                <Group gap={6}>
                  <Loader size="xs" />
                  <Text size="sm">Обучение...</Text>
                </Group>
              ) : null}
              {modelState.error && (
                <Text size="xs" c="red">
                  {modelState.error}
                </Text>
              )}
              {phase === 'phase2' || phase === 'finished' ? (
                <Stack gap={4}>
                  <Text size="sm" fw={600}>
                    Последнее предсказание:
                  </Text>
                  <Text size="sm">
                    {lastPrediction?.predicted
                      ? `predicted: ${lastPrediction.predicted} (${(lastPredictedProbability ?? 0).toFixed(2)})`
                      : '—'}
                  </Text>
                  <Text size="sm">
                    Факт: {lastResult ? lastResult.actual : '—'}
                    {lastActualProbability !== null && lastActualProbability !== undefined
                      ? ` (p=${lastActualProbability.toFixed(2)})`
                      : ''}
                  </Text>
                  <Text size="sm">Точность фазы 2: {(accuracy * 100).toFixed(1)}%</Text>
                </Stack>
              ) : null}
            </Stack>
          </Paper>
        </Group>
      </Stack>
    </Card>
  );
};
