import { Badge, Card, Group, Stack, Text } from '@mantine/core';

import type { PredictionModelState } from '../model/predictionModel';
import type { Phase2Result, PredictionState } from '../model/types';

type Props = {
  modelState: PredictionModelState;
  lastPrediction: PredictionState;
  lastResult?: Phase2Result;
  accuracy: number;
};

export const DebugPanel = ({ modelState, lastPrediction, lastResult, accuracy }: Props) => (
  <Card withBorder shadow="xs" padding="sm" radius="md">
    <Stack gap="xs">
      <Group gap="xs">
        <Text fw={600} size="sm">
          Статус модели:
        </Text>
        <Badge color={modelState.status === 'ready' ? 'green' : 'gray'}>
          {modelState.status}
        </Badge>
      </Group>
      {modelState.error ? (
        <Text size="xs" c="red">
          {modelState.error}
        </Text>
      ) : null}

      <Stack gap={2}>
        <Text size="sm" fw={600}>
          Последнее предсказание:
        </Text>
        <Text size="sm">
          {lastPrediction.predictedTargetId
            ? `target: ${lastPrediction.predictedTargetId} (${(lastPrediction.confidence ?? 0).toFixed(2)})`
            : '—'}
        </Text>
        <Text size="sm">
          Факт:{' '}
          {lastResult
            ? `${lastResult.actualTargetId} (${lastResult.isCorrect ? 'угадал' : 'не угадал'})`
            : '—'}
        </Text>
        <Text size="sm">Точность фазы 2: {(accuracy * 100).toFixed(1)}%</Text>
      </Stack>
    </Stack>
  </Card>
);
