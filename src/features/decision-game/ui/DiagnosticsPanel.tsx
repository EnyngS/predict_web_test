import { Badge, Button, Card, Collapse, Divider, Group, Stack, Text } from '@mantine/core';
import { useMemo, useState, type CSSProperties } from 'react';

import type {
  ClickOutcome,
  RunMetrics,
  TrainingEpochLog,
} from '../../../shared/lib/metrics/types';
import { Histogram, LineChart } from '../../../shared/ui/charts';
import type { Phase2Result } from '../model/types';

type PrecisionRecallPoint = { threshold: number; precision: number; recall: number };

type Props = {
  trainingHistory: TrainingEpochLog[];
  runMetrics: RunMetrics[];
  phase2Results: Phase2Result[];
  clickOutcomes: ClickOutcome[];
  precisionRecallByThreshold: PrecisionRecallPoint[];
  onClear?: () => void;
  clearDisabled?: boolean;
};

const gridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
  gap: 16,
};

const formatPercent = (value: number) => `${(value * 100).toFixed(1)}%`;

export const DiagnosticsPanel = ({
  trainingHistory,
  runMetrics,
  phase2Results,
  clickOutcomes,
  precisionRecallByThreshold,
  onClear,
  clearDisabled,
}: Props) => {
  const [opened, setOpened] = useState(true);

  const lossSeries = useMemo(
    () => [
      {
        label: 'loss',
        color: 'var(--mantine-color-blue-5, #228be6)',
        points: trainingHistory.map((log) => ({ x: log.epoch, y: log.loss })),
      },
      {
        label: 'val_loss',
        color: 'var(--mantine-color-orange-5, #fd7e14)',
        points: trainingHistory
          .filter((log) => typeof log.val_loss === 'number')
          .map((log) => ({ x: log.epoch, y: log.val_loss ?? undefined })),
      },
    ],
    [trainingHistory],
  );

  const accSeries = useMemo(
    () => [
      {
        label: 'acc',
        color: 'var(--mantine-color-teal-5, #12b886)',
        points: trainingHistory
          .filter((log) => typeof log.acc === 'number')
          .map((log) => ({ x: log.epoch, y: log.acc ?? undefined })),
      },
      {
        label: 'val_acc',
        color: 'var(--mantine-color-grape-5, #be4bdb)',
        points: trainingHistory
          .filter((log) => typeof log.val_acc === 'number')
          .map((log) => ({ x: log.epoch, y: log.val_acc ?? undefined })),
      },
    ],
    [trainingHistory],
  );

  const confidenceSeries = useMemo(() => {
    const points = clickOutcomes.map((outcome, idx) => ({
      x: idx + 1,
      y: outcome.confidence ?? 0,
      isCorrect: outcome.isCorrect,
    }));
    return [
      {
        label: 'correct',
        color: 'var(--mantine-color-teal-5, #12b886)',
        points: points.filter((point) => point.isCorrect).map((point) => ({ x: point.x, y: point.y })),
      },
      {
        label: 'incorrect',
        color: 'var(--mantine-color-red-5, #fa5252)',
        points: points.filter((point) => !point.isCorrect).map((point) => ({ x: point.x, y: point.y })),
      },
    ];
  }, [clickOutcomes]);

  const leadHistogram = useMemo(() => {
    const leadTimes = phase2Results
      .filter((item) => item.type === 'TP' && typeof item.leadTimeMs === 'number')
      .map((item) => item.leadTimeMs as number);
    const edges = Array.from({ length: 8 }, (_, idx) => idx * 200);
    return edges.map((start, idx) => {
      const end = idx === edges.length - 1 ? Number.POSITIVE_INFINITY : start + 200;
      const label = idx === edges.length - 1 ? `${start}+` : `${start}-${start + 200}`;
      const value = leadTimes.filter((t) => t >= start && t < end).length;
      return { label, value };
    });
  }, [phase2Results]);

  const runMetricSeries = useMemo(
    () => [
      {
        label: 'click acc',
        color: 'var(--mantine-color-blue-5, #228be6)',
        points: runMetrics.map((run) => ({ x: run.runId, y: run.accuracy * 100 })),
      },
      {
        label: 'precision',
        color: 'var(--mantine-color-teal-5, #12b886)',
        points: runMetrics
          .filter((run) => typeof run.precision === 'number')
          .map((run) => ({ x: run.runId, y: (run.precision ?? 0) * 100 })),
      },
      {
        label: 'recall',
        color: 'var(--mantine-color-orange-5, #fd7e14)',
        points: runMetrics
          .filter((run) => typeof run.recall === 'number')
          .map((run) => ({ x: run.runId, y: (run.recall ?? 0) * 100 })),
      },
    ],
    [runMetrics],
  );

  const leadTrendSeries = useMemo(
    () => [
      {
        label: 'avg lead (ms)',
        color: 'var(--mantine-color-grape-5, #be4bdb)',
        points: runMetrics
          .filter((run) => typeof run.avgLeadMs === 'number')
          .map((run) => ({ x: run.runId, y: run.avgLeadMs ?? 0 })),
      },
    ],
    [runMetrics],
  );

  const lastEpoch = trainingHistory[trainingHistory.length - 1];
  const lastRun = runMetrics[runMetrics.length - 1];

  return (
    <Card withBorder padding="md" radius="md">
      <Group justify="space-between" align="center">
        <Group gap="sm">
          <Text fw={700}>Diagnostics / Metrics</Text>
          {trainingHistory.length ? (
            <Badge color="blue" variant="light">
              {trainingHistory.length} epochs
            </Badge>
          ) : null}
          {runMetrics.length ? (
            <Badge color="teal" variant="light">
              {runMetrics.length} runs
            </Badge>
          ) : null}
        </Group>
        <Group gap="xs">
          {onClear ? (
            <Button size="xs" variant="outline" color="gray" onClick={onClear} disabled={clearDisabled}>
              Clear metrics
            </Button>
          ) : null}
          <Button size="xs" variant="subtle" onClick={() => setOpened((value) => !value)}>
            {opened ? 'Hide' : 'Show'}
          </Button>
        </Group>
      </Group>
      <Collapse in={opened}>
        <Stack gap="md" mt="md">
          <Stack gap={6}>
            <Text fw={600} size="sm">
              Training
            </Text>
            {trainingHistory.length ? (
              <>
                <div style={gridStyle}>
                  <LineChart
                    series={lossSeries}
                    height={180}
                    xLabel="epoch"
                    yLabel="loss"
                    xFormat={(value) => value.toFixed(0)}
                    yFormat={(value) => value.toFixed(3)}
                  />
                  <LineChart
                    series={accSeries}
                    height={180}
                    xLabel="epoch"
                    yLabel="accuracy"
                    xFormat={(value) => value.toFixed(0)}
                    yFormat={(value) => value.toFixed(2)}
                  />
                </div>
                <div style={{ fontSize: 12, color: 'var(--mantine-color-text, #111)' }}>
                  <Text size="xs" fw={600}>
                    Last epoch metrics
                  </Text>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 4 }}>
                    <span>epoch {lastEpoch?.epoch ?? '-'}</span>
                    <span>loss {lastEpoch?.loss?.toFixed(3) ?? '-'}</span>
                    <span>
                      val_loss {typeof lastEpoch?.val_loss === 'number' ? lastEpoch.val_loss.toFixed(3) : '-'}
                    </span>
                    <span>
                      acc {typeof lastEpoch?.acc === 'number' ? formatPercent(lastEpoch.acc) : '-'}
                    </span>
                    <span>
                      val_acc {typeof lastEpoch?.val_acc === 'number' ? formatPercent(lastEpoch.val_acc) : '-'}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <Text size="xs" c="dimmed">
                Train the model to capture loss and accuracy history.
              </Text>
            )}
          </Stack>

          <Divider />

          <Stack gap={6}>
            <Text fw={600} size="sm">
              Phase 2 runs
            </Text>
            {runMetrics.length ? (
              <>
                <div style={gridStyle}>
                  <LineChart
                    series={runMetricSeries}
                    height={180}
                    xLabel="run"
                    yLabel="%"
                    xFormat={(value) => value.toFixed(0)}
                    yFormat={(value) => `${value.toFixed(1)}%`}
                  />
                  <LineChart
                    series={leadTrendSeries}
                    height={180}
                    xLabel="run"
                    yLabel="lead ms"
                    xFormat={(value) => value.toFixed(0)}
                    yFormat={(value) => `${value.toFixed(0)} ms`}
                  />
                </div>
                {lastRun ? (
                  <Text size="xs" c="dimmed">
                    Last run #{lastRun.runId}: click acc {formatPercent(lastRun.accuracy)}, precision{' '}
                    {typeof lastRun.precision === 'number' ? formatPercent(lastRun.precision) : '-'}, recall{' '}
                    {typeof lastRun.recall === 'number' ? formatPercent(lastRun.recall) : '-'}, avg lead{' '}
                    {typeof lastRun.avgLeadMs === 'number' ? `${lastRun.avgLeadMs.toFixed(0)} ms` : '-'}.
                  </Text>
                ) : null}
              </>
            ) : (
              <Text size="xs" c="dimmed">
                Run phase 2 to see click accuracy/precision/recall trends.
              </Text>
            )}
          </Stack>

          <Divider />

          <Stack gap={6}>
            <Text fw={600} size="sm">
              Click-level signals (last run)
            </Text>
            {clickOutcomes.length ? (
              <div style={gridStyle}>
                <LineChart
                  series={confidenceSeries}
                  height={180}
                  xLabel="click #"
                  yLabel="confidence"
                  xFormat={(value) => value.toFixed(0)}
                  yFormat={(value) => value.toFixed(2)}
                />
                <Histogram bins={leadHistogram} height={180} />
              </div>
            ) : (
              <Text size="xs" c="dimmed">
                No clicks logged yet.
              </Text>
            )}
          </Stack>

          {precisionRecallByThreshold.length ? (
            <>
              <Divider />
              <Stack gap={6}>
                <Text fw={600} size="sm">
                  Threshold sweep
                </Text>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ textAlign: 'left', color: 'var(--mantine-color-dimmed, #868e96)' }}>
                        <th style={{ padding: '4px 6px' }}>Threshold</th>
                        <th style={{ padding: '4px 6px' }}>Precision</th>
                        <th style={{ padding: '4px 6px' }}>Recall</th>
                      </tr>
                    </thead>
                    <tbody>
                      {precisionRecallByThreshold.map((row) => (
                        <tr key={row.threshold}>
                          <td style={{ padding: '4px 6px' }}>{row.threshold.toFixed(2)}</td>
                          <td style={{ padding: '4px 6px' }}>{formatPercent(row.precision)}</td>
                          <td style={{ padding: '4px 6px' }}>{formatPercent(row.recall)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Stack>
            </>
          ) : null}
        </Stack>
      </Collapse>
    </Card>
  );
};
