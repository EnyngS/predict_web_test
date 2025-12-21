import { Badge, Button, Group, Progress, Stack, Text } from '@mantine/core';

type Props = {
  phaseLabel: string;
  phaseDescription: string;
  trialIndex: number;
  totalTrials: number;
  sampleWindowMs: number;
  onPrimaryAction: () => void;
  actionLabel: string;
  actionDisabled?: boolean;
  isTraining?: boolean;
};

export const ControlBar = ({
  phaseLabel,
  phaseDescription,
  trialIndex,
  totalTrials,
  sampleWindowMs,
  onPrimaryAction,
  actionLabel,
  actionDisabled = false,
  isTraining = false,
}: Props) => {
  const progress = totalTrials ? Math.min(100, (trialIndex / totalTrials) * 100) : 0;

  return (
    <Stack gap="xs">
      <Group justify="space-between" align="flex-start">
        <Stack gap={2}>
          <Text size="sm" fw={700}>
            {phaseLabel}
          </Text>
          <Text size="sm" c="dimmed">
            {phaseDescription}
          </Text>
        </Stack>
        <Badge color={phaseLabel.toLowerCase().includes('онлайн') ? 'green' : 'gray'}>
          {phaseLabel}
        </Badge>
      </Group>

      <Group justify="space-between" align="center">
        <Text size="sm" fw={600}>
          Раунд {Math.min(trialIndex + 1, totalTrials || 1)} / {totalTrials || '—'}
        </Text>
        <Text size="sm" c="dimmed">
          Окно событий: {sampleWindowMs} мс
        </Text>
      </Group>
      <Progress value={progress} />

      <Group justify="flex-end">
        <Button onClick={onPrimaryAction} disabled={actionDisabled}>
          {isTraining ? 'Обучение...' : actionLabel}
        </Button>
      </Group>
    </Stack>
  );
};
