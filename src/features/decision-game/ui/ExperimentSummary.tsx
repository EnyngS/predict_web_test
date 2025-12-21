import { Card, Group, Stack, Text } from '@mantine/core';

type Props = {
  samples: number;
  results: number;
  accuracy: number;
};

export const ExperimentSummary = ({ samples, results, accuracy }: Props) => (
  <Card withBorder radius="md" shadow="xs" padding="md">
    <Stack gap="xs">
      <Text fw={700}>Итог эксперимента</Text>
      <Group gap="md">
        <Stack gap={2}>
          <Text size="sm" c="dimmed">
            Сэмплов в фазе 1
          </Text>
          <Text fw={600}>{samples}</Text>
        </Stack>
        <Stack gap={2}>
          <Text size="sm" c="dimmed">
            Раундов в фазе 2
          </Text>
          <Text fw={600}>{results}</Text>
        </Stack>
        <Stack gap={2}>
          <Text size="sm" c="dimmed">
            Точность
          </Text>
          <Text fw={600}>{(accuracy * 100).toFixed(1)}%</Text>
        </Stack>
      </Group>
    </Stack>
  </Card>
);
