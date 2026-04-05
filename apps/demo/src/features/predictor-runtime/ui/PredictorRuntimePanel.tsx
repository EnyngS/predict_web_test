import {
  Badge,
  Button,
  Card,
  Group,
  Progress,
  SimpleGrid,
  Stack,
  Text,
} from '@mantine/core';

import { useDemoPredictor, useDemoPredictorRuntime } from '../model/context';

const percent = (value: number) => Math.round(value * 100);
const formatClock = (value: number | null) =>
  value === null
    ? 'n/a'
    : new Intl.DateTimeFormat('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(value);

export const PredictorRuntimePanel = () => {
  const predictor = useDemoPredictor();
  const runtime = useDemoPredictorRuntime();
  const currentPrediction = predictor.prediction.predictedTargetId ?? 'none';
  const confidence = predictor.prediction.confidence ?? 0;
  const metricsScope =
    runtime.sessionStatus === 'running'
      ? 'Metrics are being collected for the active session.'
      : runtime.sessionStatus === 'finished'
        ? 'Metrics are frozen for the last finished session.'
        : 'Metrics are empty until you start a new session.';

  return (
    <Card withBorder shadow="sm" radius="md">
      <Stack gap="md">
        <Group justify="space-between" align="center">
          <Stack gap={2}>
            <Text fw={700}>Predictor Runtime</Text>
            <Text size="sm" c="dimmed">
              {metricsScope}
            </Text>
          </Stack>
          <Badge color={predictor.running ? 'green' : 'gray'} variant="light">
            {runtime.sessionStatus}
          </Badge>
        </Group>

        <Group gap="xs">
          <Button onClick={runtime.startSession} disabled={runtime.sessionStatus === 'running'}>
            Start session
          </Button>
          <Button
            variant="light"
            onClick={runtime.finishSession}
            disabled={runtime.sessionStatus !== 'running'}
          >
            Finish session
          </Button>
          <Button variant="default" onClick={runtime.resetSession}>
            Reset session
          </Button>
          <Button size="xs" variant="default" onClick={() => void predictor.resetHistory()}>
            clear history
          </Button>
        </Group>

        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
          <Card withBorder padding="sm" radius="md">
            <Text size="xs" c="dimmed">
              started
            </Text>
            <Text fw={600}>{formatClock(runtime.startedAt)}</Text>
          </Card>
          <Card withBorder padding="sm" radius="md">
            <Text size="xs" c="dimmed">
              finished
            </Text>
            <Text fw={600}>{formatClock(runtime.finishedAt)}</Text>
          </Card>
          <Card withBorder padding="sm" radius="md">
            <Text size="xs" c="dimmed">
              strategy
            </Text>
            <Text fw={600}>{predictor.strategy}</Text>
          </Card>
        </SimpleGrid>

        <Group gap="xs">
          <Button
            size="xs"
            variant={predictor.strategy === 'mouse' ? 'filled' : 'light'}
            onClick={() => predictor.setStrategy('mouse')}
          >
            mouse
          </Button>
          <Button
            size="xs"
            variant={predictor.strategy === 'history' ? 'filled' : 'light'}
            onClick={() => predictor.setStrategy('history')}
          >
            history
          </Button>
          <Button
            size="xs"
            variant={predictor.strategy === 'hybrid' ? 'filled' : 'light'}
            onClick={() => predictor.setStrategy('hybrid')}
          >
            hybrid
          </Button>
        </Group>

        <Stack gap={6}>
          <Group justify="space-between">
            <Text size="sm">Current prediction</Text>
            <Badge variant="outline">{currentPrediction}</Badge>
          </Group>
          <Progress value={percent(confidence)} />
          <Text size="xs" c="dimmed">
            source: {predictor.prediction.source}, confidence: {confidence.toFixed(2)}
          </Text>
        </Stack>

        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
          <Card withBorder padding="sm" radius="md">
            <Stack gap={4}>
              <Text fw={600} size="sm">
                Click metrics
              </Text>
              <Text size="sm">total: {predictor.metrics.click.total}</Text>
              <Text size="sm">
                accuracy: {predictor.metrics.click.accuracy.toFixed(2)}
              </Text>
            </Stack>
          </Card>

          <Card withBorder padding="sm" radius="md">
            <Stack gap={4}>
              <Text fw={600} size="sm">
                Alarm metrics
              </Text>
              <Text size="sm">
                precision: {predictor.metrics.alarm.precision.toFixed(2)}
              </Text>
              <Text size="sm">recall: {predictor.metrics.alarm.recall.toFixed(2)}</Text>
              <Text size="sm">
                lead: {predictor.metrics.alarm.avgLeadTimeMs?.toFixed(0) ?? 'n/a'} ms
              </Text>
            </Stack>
          </Card>

          <Card withBorder padding="sm" radius="md">
            <Stack gap={4}>
              <Text fw={600} size="sm">
                History
              </Text>
              <Text size="sm">last action: {predictor.historyLastTargetId ?? 'none'}</Text>
              <Text size="sm">
                override rate: {predictor.metrics.history.overrideRate.toFixed(2)}
              </Text>
            </Stack>
          </Card>

          <Card withBorder padding="sm" radius="md">
            <Stack gap={4}>
              <Text fw={600} size="sm">
                Ranked candidates
              </Text>
              {predictor.prediction.rankedCandidates.slice(0, 3).map((item) => (
                <Text key={item.id} size="sm">
                  {item.id}: {item.score.toFixed(2)}
                </Text>
              ))}
              {!predictor.prediction.rankedCandidates.length ? (
                <Text size="sm" c="dimmed">
                  no candidates yet
                </Text>
              ) : null}
            </Stack>
          </Card>
        </SimpleGrid>
      </Stack>
    </Card>
  );
};
