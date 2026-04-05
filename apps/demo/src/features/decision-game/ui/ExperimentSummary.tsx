import { Card, Group, Stack, Text } from '@mantine/core';
import type { AlarmMetrics } from '@diplom/predictor-core';
import type { Phase2Run } from '../model/types';

type Props = {
  samples: number;
  results: number;
  clickAccuracy: number;
  clickTotal: number;
  alarmMetrics: AlarmMetrics;
  runNumber?: number;
  runs?: Phase2Run[];
};

export const ExperimentSummary = ({
  samples,
  results,
  clickAccuracy,
  clickTotal,
  alarmMetrics,
  runNumber,
  runs,
}: Props) => (
  <Card withBorder radius="md" shadow="xs" padding="md">
    <Stack gap="xs">
      <Text fw={700}>Experiment summary</Text>
      <Group gap="md">
        <Stack gap={2}>
          <Text size="sm" c="dimmed">
            Phase 1 samples
          </Text>
          <Text fw={600}>{samples}</Text>
        </Stack>
        <Stack gap={2}>
          <Text size="sm" c="dimmed">
            Phase 2 outcomes (last run)
          </Text>
          <Text fw={600}>{results}</Text>
        </Stack>
        <Stack gap={2}>
          <Text size="sm" c="dimmed">
            Click-time accuracy (last run)
          </Text>
          <Text fw={600}>
            {(clickAccuracy * 100).toFixed(1)}% ({clickTotal})
          </Text>
        </Stack>
        <Stack gap={2}>
          <Text size="sm" c="dimmed">
            Alarm precision / recall (last run)
          </Text>
          <Text fw={600}>
            {(alarmMetrics.precision * 100).toFixed(1)}% / {(alarmMetrics.recall * 100).toFixed(1)}%
          </Text>
        </Stack>
      </Group>
      {runNumber ? (
        <Text size="sm" c="dimmed">
          Last completed run: #{runNumber}
        </Text>
      ) : null}
      {runs?.length ? (
        <Stack gap={6}>
          <Text size="sm" fw={600}>
            Phase 2 runs
          </Text>
          <Stack gap={4}>
            {runs.map((run, idx) => {
              const runAccuracy = run.clickMetrics.accuracy * 100;
              return (
                <Group key={run.runId} justify="space-between" align="flex-start">
                  <Text size="sm">
                    Run #{idx + 1} {run.finishedAt ? '' : '(in progress)'}
                  </Text>
                  <Stack gap={2} align="flex-end">
                    <Text size="sm" c="dimmed">
                      click acc {runAccuracy.toFixed(1)}% вЂљ precision {(run.metrics.precision * 100).toFixed(1)}% вЂљ recall {(run.metrics.recall * 100).toFixed(1)}%
                    </Text>
                    {run.metrics.avgLeadTimeMs !== null ? (
                      <Text size="xs" c="dimmed">
                        avg lead {run.metrics.avgLeadTimeMs.toFixed(0)} ms
                      </Text>
                    ) : null}
                  </Stack>
                </Group>
              );
            })}
          </Stack>
        </Stack>
      ) : null}
    </Stack>
  </Card>
);

