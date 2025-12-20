import {
  Badge,
  Button,
  Card,
  Group,
  NumberInput,
  Stack,
  Text,
} from '@mantine/core';
import { IconPlayerPlay, IconPower, IconSparkles } from '@tabler/icons-react';

import { useAppSelector } from '../../../shared/lib/hooks/useAppSelector';

import { useActions } from '../../../shared/lib/hooks/useReduxStore';

export const PredictionDebugPanel = () => {
  const {
    setConfidenceThreshold,
    setStrategy,
    toggleEnabled } = useActions()
  const prediction = useAppSelector(state => state.prediction);

  const handleThresholdChange = (value: string | number) => {
    const numeric = typeof value === 'number' ? value : parseFloat(value);
    if (!Number.isNaN(numeric)) {
      setConfidenceThreshold(Math.max(0, Math.min(1, numeric)));
    }
  };

  return (
    <Card withBorder shadow="sm" radius="md">
      <Stack gap="sm">
        <Group justify="space-between">
          <Group gap="xs">
            <IconSparkles size={18} />
            <Text fw={600}>Prediction Debug</Text>
          </Group>
          <Badge color={prediction.enabled ? 'green' : 'gray'}>
            {prediction.enabled ? 'Enabled' : 'Disabled'}
          </Badge>
        </Group>

        <Text size="sm" c="dimmed">
          Управление заглушкой предиктора: переключайте стратегию и порог уверенности.
        </Text>

        <Group gap="xs" grow>
          <Button
            leftSection={<IconPower size={16} />}
            onClick={() => toggleEnabled()}
            color={prediction.enabled ? 'green' : 'blue'}
          >
            {prediction.enabled ? 'Disable' : 'Enable'}
          </Button>
          <Button
            variant={prediction.strategy === 'prefetch-data' ? 'filled' : 'light'}
            leftSection={<IconPlayerPlay size={16} />}
            onClick={() => setStrategy('prefetch-data')}
          >
            prefetch-data
          </Button>
          <Button
            variant={
              prediction.strategy === 'prefetch-and-prerender' ? 'filled' : 'light'
            }
            leftSection={<IconPlayerPlay size={16} />}
            onClick={() => setStrategy('prefetch-and-prerender')}
          >
            prefetch-and-prerender
          </Button>
        </Group>

        <NumberInput
          label="Confidence threshold"
          description="0..1"
          step={0.05}
          min={0}
          max={1}
          value={prediction.confidenceThreshold}
          onChange={handleThresholdChange}
        />

        <Stack gap={4}>
          <Text size="xs" c="dimmed">
            Текущее состояние:
          </Text>
          <Text size="sm">
            enabled: {String(prediction.enabled)}, strategy: {prediction.strategy},
            threshold: {prediction.confidenceThreshold.toFixed(2)}
          </Text>
        </Stack>
      </Stack>
    </Card>
  );
};
