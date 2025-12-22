import { Card, Group, Stack, Text } from '@mantine/core';

import type { Phase2Run } from '../model/types';

type Props = {
  samples: number;
  results: number;
  accuracy: number;
  runNumber?: number;
  runs?: Phase2Run[];
};

export const ExperimentSummary = ({ samples, results, accuracy, runNumber, runs }: Props) => (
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
            Accuracy (last run)
          </Text>
          <Text fw={600}>{(accuracy * 100).toFixed(1)}%</Text>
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
              const clicks = run.metrics.tp + run.metrics.fn;
              const runAccuracy = clicks ? (run.metrics.tp / clicks) * 100 : 0;
              return (
                <Group key={run.runId} justify="space-between" align="flex-start">
                  <Text size="sm">
                    Run #{idx + 1} {run.finishedAt ? '' : '(in progress)'}
                  </Text>
                  <Stack gap={2} align="flex-end">
                    <Text size="sm" c="dimmed">
                      acc {runAccuracy.toFixed(1)}% · precision {(run.metrics.precision * 100).toFixed(1)}% · recall {(run.metrics.recall * 100).toFixed(1)}%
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
