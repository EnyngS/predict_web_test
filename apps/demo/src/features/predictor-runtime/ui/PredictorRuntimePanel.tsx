import { useState } from 'react';
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Group,
  Modal,
  NumberInput,
  Stack,
  Switch,
  Table,
  Text,
} from '@mantine/core';
import {
  IconChartLine,
  IconBolt,
  IconDownload,
  IconPlayerPlay,
  IconTargetArrow,
  IconTrash,
} from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';

import {
  type DemoExperimentResult,
  useDemoPredictor,
  useDemoPredictorRuntime,
} from '../model/context';

type ExperimentResultColumn = Exclude<
  keyof DemoExperimentResult,
  'id' | 'learning'
>;

const csvColumns = [
  'time',
  'strategy',
  'threshold',
  'stepsTotal',
  'clicksTotal',
  'prefetchTotal',
  'TP',
  'FP',
  'FN',
  'precision',
  'recall',
  'f1',
  'avgLeadTimeMs',
  'avgWaitWithoutPrefetchMs',
  'avgActualWaitMs',
  'avgSavedMs',
  'totalSavedMs',
] as const satisfies ReadonlyArray<ExperimentResultColumn>;

const columnLabels: Record<ExperimentResultColumn, string> = {
  time: 'Время',
  strategy: 'Стратегия',
  threshold: 'Порог',
  stepsTotal: 'Шагов',
  clicksTotal: 'Кликов',
  prefetchTotal: 'Prefetch',
  TP: 'TP',
  FP: 'FP',
  FN: 'FN',
  precision: 'Precision',
  recall: 'Recall',
  f1: 'F1',
  avgLeadTimeMs: 'Средний lead',
  avgWaitWithoutPrefetchMs: 'Ожидание без prefetch',
  avgActualWaitMs: 'Факт. ожидание',
  avgSavedMs: 'Средняя экономия',
  totalSavedMs: 'Скрыто всего',
};

const percentageColumns = new Set<ExperimentResultColumn>([
  'precision',
  'recall',
  'f1',
]);

const timeColumns = new Set<ExperimentResultColumn>([
  'avgLeadTimeMs',
  'avgWaitWithoutPrefetchMs',
  'avgActualWaitMs',
  'avgSavedMs',
  'totalSavedMs',
]);

const formatClock = (value: number | null) =>
  value === null
    ? 'н/д'
    : new Intl.DateTimeFormat('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(value);

const formatMs = (value: number | null) =>
  value === null ? 'н/д' : `${Math.round(value)} мс`;

const formatContext = (context: string[]) =>
  context.length ? context.join(' -> ') : 'пусто';

const formatSourceLabel = (source: string) => {
  switch (source) {
    case 'mouse':
      return 'heuristic';
    case 'history-neural':
      return 'history neural';
    case 'hybrid-neural':
      return 'hybrid neural';
    default:
      return 'нет сигнала';
  }
};

const formatSessionStatus = (status: string) => {
  switch (status) {
    case 'idle':
      return 'ожидание';
    case 'running':
      return 'активна';
    case 'finished':
      return 'завершена';
    default:
      return status;
  }
};

const formatTableValue = (
  column: ExperimentResultColumn,
  value: DemoExperimentResult[ExperimentResultColumn],
) => {
  if (value === null) {
    return 'н/д';
  }

  if (column === 'time') {
    return new Intl.DateTimeFormat('ru-RU', {
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(value));
  }

  if (percentageColumns.has(column)) {
    return `${value}%`;
  }

  if (timeColumns.has(column)) {
    return `${value} мс`;
  }

  return String(value);
};

const escapeCsvValue = (value: string | number | null) => {
  if (value === null) {
    return '';
  }

  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const buildExperimentCsv = (results: DemoExperimentResult[]) =>
  [
    csvColumns.join(','),
    ...results.map((result) =>
      csvColumns.map((column) => escapeCsvValue(result[column])).join(','),
    ),
  ].join('\n');

const downloadCsv = (filename: string, csv: string) => {
  if (typeof document === 'undefined') {
    return;
  }

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

const formatCsvDate = (date: Date) =>
  date.toISOString().slice(0, 19).replace(/[:T]/g, '-');

const formatChartY = (value: number, mode: 'number' | 'percent') =>
  mode === 'percent' ? `${Math.round(value)}%` : value.toFixed(3);

const pointsToPolyline = ({
  points,
  minX,
  maxX,
  minY,
  maxY,
  width,
  height,
  padding,
}: {
  points: Array<{ x: number; y: number }>;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  padding: number;
}) => {
  const xRange = Math.max(1, maxX - minX);
  const yRange = Math.max(0.0001, maxY - minY);

  return points
    .map((point) => {
      const x = padding + ((point.x - minX) / xRange) * (width - padding * 2);
      const y =
        height -
        padding -
        ((point.y - minY) / yRange) * (height - padding * 2);

      return `${x},${y}`;
    })
    .join(' ');
};

const LearningChart = ({
  title,
  description,
  points,
  secondaryPoints,
  secondaryLabel,
  xLabel = 'клик',
  yMode = 'number',
  yDomain,
  emptyText = 'Недостаточно данных для графика.',
}: {
  title: string;
  description: string;
  points: Array<{ x: number; y: number }>;
  secondaryPoints?: Array<{ x: number; y: number }>;
  secondaryLabel?: string;
  xLabel?: string;
  yMode?: 'number' | 'percent';
  yDomain?: [number, number];
  emptyText?: string;
}) => {
  const width = 640;
  const height = 220;
  const padding = 36;
  const visiblePoints = [...points, ...(secondaryPoints ?? [])];
  const xValues = visiblePoints.map((point) => point.x);
  const yValues = visiblePoints.map((point) => point.y);
  const minX = Math.min(...xValues, 0);
  const maxX = Math.max(...xValues, 1);
  const minY = yDomain?.[0] ?? Math.min(...yValues, 0);
  const maxY = yDomain?.[1] ?? Math.max(...yValues, 1);
  const xRange = Math.max(1, maxX - minX);
  const yRange = Math.max(0.0001, maxY - minY);
  const chartPoints = pointsToPolyline({
    points,
    minX,
    maxX,
    minY,
    maxY,
    width,
    height,
    padding,
  });
  const secondaryChartPoints = secondaryPoints
    ? pointsToPolyline({
      points: secondaryPoints,
      minX,
      maxX,
      minY,
      maxY,
      width,
      height,
      padding,
    })
    : '';

  return (
    <Card withBorder padding="sm" radius="md">
      <Stack gap="xs">
        <Stack gap={2}>
          <Text fw={600} size="sm">
            {title}
          </Text>
          <Text size="xs" c="dimmed">
            {description}
          </Text>
        </Stack>

        {visiblePoints.length ? (
          <svg
            role="img"
            aria-label={title}
            viewBox={`0 0 ${width} ${height}`}
            width="100%"
            height={height}
          >
            <line
              x1={padding}
              y1={height - padding}
              x2={width - padding}
              y2={height - padding}
              stroke="var(--mantine-color-gray-4)"
            />
            <line
              x1={padding}
              y1={padding}
              x2={padding}
              y2={height - padding}
              stroke="var(--mantine-color-gray-4)"
            />
            <polyline
              fill="none"
              stroke="var(--mantine-color-blue-6)"
              strokeOpacity={secondaryPoints?.length ? 0.45 : 1}
              strokeWidth={2.5}
              points={chartPoints}
            />
            {secondaryPoints?.length ? (
              <polyline
                fill="none"
                stroke="var(--mantine-color-orange-6)"
                strokeWidth={3}
                points={secondaryChartPoints}
              />
            ) : null}
            {points.map((point) => {
              const x =
                padding + ((point.x - minX) / xRange) * (width - padding * 2);
              const y =
                height -
                padding -
                ((point.y - minY) / yRange) * (height - padding * 2);

              return (
                <circle
                  key={`${point.x}-${point.y}`}
                  cx={x}
                  cy={y}
                  r={3.5}
                  fill="var(--mantine-color-blue-6)"
                />
              );
            })}
            <text x={padding} y={height - 10} fontSize={12} fill="currentColor">
              X: {xLabel}
            </text>
            <text x={width - padding - 84} y={height - 10} fontSize={12} fill="currentColor">
              {maxX}
            </text>
            <text x={4} y={padding + 4} fontSize={12} fill="currentColor">
              {formatChartY(maxY, yMode)}
            </text>
            <text x={4} y={height - padding + 4} fontSize={12} fill="currentColor">
              {formatChartY(minY, yMode)}
            </text>
          </svg>
        ) : (
          <Text size="sm" c="dimmed">
            {emptyText}
          </Text>
        )}
        {secondaryLabel ? (
          <Text size="xs" c="dimmed">
            Синяя линия - raw, оранжевая - {secondaryLabel}.
          </Text>
        ) : null}
      </Stack>
    </Card>
  );
};

const strategyButtons = [
  { value: 'mouse', label: 'heuristic' },
  { value: 'history-neural', label: 'history neural' },
  { value: 'hybrid-neural', label: 'hybrid neural' },
] as const;

const PredictorRuntimePanel = () => {
  const navigate = useNavigate();
  const predictor = useDemoPredictor();
  const runtime = useDemoPredictorRuntime();
  const prediction = predictor.prediction;
  const history = prediction.history;
  const [learningResult, setLearningResult] =
    useState<DemoExperimentResult | null>(null);

  const handleStartExperiment = () => {
    runtime.startExperiment(predictor.strategy);
    navigate('/crm');
  };

  const handleOpenTargets = () => {
    if (runtime.sessionStatus === 'idle') {
      runtime.startSession();
    }

    navigate('/debug/targets');
  };

  const handleDownloadCsv = () => {
    const csv = buildExperimentCsv(runtime.experimentResults);
    const filename = `experiment-results-${formatCsvDate(new Date())}.csv`;

    downloadCsv(filename, csv);
  };

  const handleWarmupRepeatsChange = (value: string | number) => {
    runtime.setWarmupRepeats(
      typeof value === 'number' && Number.isFinite(value)
        ? Math.max(0, Math.floor(value))
        : 0,
    );
  };

  const handleResetHistory = async () => {
    await predictor.resetHistory();
  };

  const handleWarmupHistory = async () => {
    await runtime.warmupHistory();
  };

  return (
    <>
      <Card withBorder shadow="sm" radius="md">
        <Stack gap="md">
          <Group justify="space-between" align="center">
            <Stack gap={2}>
              <Text fw={700}>Настройки и метрики предиктора</Text>
              <Text size="sm" c="dimmed">
                Здесь видны прогнозы, ранние prefetch-запросы, фактические клики и
                экономия ожидания в CRM-сценарии.
              </Text>
            </Stack>
            <Badge color={predictor.running ? 'green' : 'gray'} variant="light">
              {formatSessionStatus(runtime.sessionStatus)}
            </Badge>
          </Group>

          <Group gap="xs">
            {strategyButtons.map((button) => (
              <Button
                key={button.value}
                size="xs"
                variant={predictor.strategy === button.value ? 'filled' : 'light'}
                onClick={() => predictor.setStrategy(button.value)}
              >
                {button.label}
              </Button>
            ))}
            <Button
              size="xs"
              leftSection={<IconPlayerPlay size={16} />}
              onClick={handleStartExperiment}
              disabled={
                runtime.experiment.status === 'running' ||
                runtime.historyWarmupStatus === 'running'
              }
            >
              Начать эксперимент
            </Button>
          </Group>

          <Card withBorder padding="sm" radius="md">
            <Stack gap="sm">
              <Group justify="space-between" align="center">
                <Text fw={700}>Результаты эксперимента</Text>
                <Button
                  size="xs"
                  variant="light"
                  leftSection={<IconDownload size={16} />}
                  onClick={handleDownloadCsv}
                  disabled={!runtime.experimentResults.length}
                >
                  Выгрузить CSV
                </Button>
              </Group>

              <Table.ScrollContainer minWidth={1600}>
                <Table striped highlightOnHover withTableBorder withColumnBorders>
                  <Table.Thead>
                    <Table.Tr>
                      {csvColumns.map((column) => (
                        <Table.Th key={column}>
                          <Text size="xs">
                            {columnLabels[column]}
                          </Text>
                        </Table.Th>
                      ))}
                      <Table.Th>
                        <Text size="xs">Обучение</Text>
                      </Table.Th>
                      <Table.Th />
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {runtime.experimentResults.map((result) => (
                      <Table.Tr key={result.id}>
                        {csvColumns.map((column) => (
                          <Table.Td key={column}>
                            {formatTableValue(column, result[column])}
                          </Table.Td>
                        ))}
                        <Table.Td>
                          <ActionIcon
                            variant="subtle"
                            aria-label="Графики обучения"
                            onClick={() => setLearningResult(result)}
                          >
                            <IconChartLine size={16} />
                          </ActionIcon>
                        </Table.Td>
                        <Table.Td>
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            aria-label="Удалить результат"
                            onClick={() => runtime.deleteExperimentResult(result.id)}
                          >
                            <IconTrash size={16} />
                          </ActionIcon>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
              {!runtime.experimentResults.length ? (
                <Text size="sm" c="dimmed">
                  Завершите эксперимент, чтобы добавить строку с результатами.
                </Text>
              ) : null}
            </Stack>
          </Card>

          <Group gap="xs" align="center">
            <Button
              variant="light"
              leftSection={<IconTargetArrow size={16} />}
              onClick={handleOpenTargets}
            >
              К целям
            </Button>
            <Button
              variant="light"
              onClick={runtime.finishSession}
              disabled={runtime.sessionStatus !== 'running'}
            >
              Завершить сессию
            </Button>
            <Button variant="default" onClick={runtime.resetSession}>
              Сбросить сессию
            </Button>
            <Switch
              checked={runtime.historyTrainingEnabled}
              label="Обучение модели"
              onChange={(event) =>
                runtime.setHistoryTrainingEnabled(event.currentTarget.checked)
              }
            />
            <Button
              size="xs"
              variant="default"
              disabled={runtime.historyWarmupStatus === 'running'}
              onClick={() => void handleResetHistory()}
            >
              Очистить историю
            </Button>
            <NumberInput
              value={runtime.warmupRepeats}
              onChange={handleWarmupRepeatsChange}
              min={0}
              max={20}
              step={1}
              allowDecimal={false}
              size="xs"
              w={120}
            // label="Повторы"
            />
            <Button
              size="xs"
              variant="light"
              leftSection={<IconBolt size={16} />}
              loading={runtime.historyWarmupStatus === 'running'}
              disabled={
                runtime.sessionStatus === 'running' ||
                !runtime.historyTrainingEnabled ||
                runtime.warmupRepeats <= 0
              }
              onClick={() => void handleWarmupHistory()}
            >
              Прогреть историю
            </Button>
          </Group>

          <Card withBorder padding="sm" radius="md">
            <Group justify="space-between" align="center">
              <Stack gap={2}>
                <Text fw={600} size="sm">
                  Kinematic early-signal filter
                </Text>
                <Text size="xs" c="dimmed">
                  Если включить фильтр, prefetch требует более уверенного движения
                  мыши к цели.
                </Text>
              </Stack>
              <Switch
                checked={runtime.earlySignalKinematicFilterEnabled}
                disabled={runtime.sessionStatus === 'running'}
                label={runtime.earlySignalKinematicFilterEnabled ? 'on' : 'off'}
                onChange={(event) =>
                  runtime.setEarlySignalKinematicFilterEnabled(event.currentTarget.checked)
                }
              />
            </Group>
          </Card>

          <Card withBorder padding="sm" radius="md">
            <Stack gap={4}>
              <Text fw={600} size="sm">
                Текущий прогноз
              </Text>
              <Text size="sm">
                Итог: {prediction.predictedTargetId ?? 'нет'} (
                {(prediction.confidence ?? 0).toFixed(2)}), источник{' '}
                {formatSourceLabel(prediction.source)}.
              </Text>
              <Text size="sm">
                Heuristic: {prediction.mouse.predictedTargetId ?? 'нет'} (
                {(prediction.mouse.confidence ?? 0).toFixed(2)}). History{' '}
                {history.model ?? 'нет'}: {history.predictedTargetId ?? 'нет'} (
                {(history.confidence ?? 0).toFixed(2)}).
              </Text>
              <Text size="sm">
                Веса: heuristic {prediction.blend.mouseWeight.toFixed(2)}, history{' '}
                {prediction.blend.historyWeight.toFixed(2)}.
              </Text>
              <Text size="sm">Контекст истории: {formatContext(history.context)}</Text>
            </Stack>
          </Card>

          <Card withBorder padding="sm" radius="md">
            <Stack gap="sm">
              <Text fw={600} size="sm">
                Последние фактические клики
              </Text>
              {runtime.recentClicks.length ? (
                runtime.recentClicks
                  .slice()
                  .reverse()
                  .map((item, index) => (
                    <Card key={`${item.t}-${item.actualTargetId}-${index}`} withBorder padding="sm" radius="md">
                      <Stack gap={4}>
                        <Group justify="space-between" align="center">
                          <Group gap="xs">
                            <Badge variant="light">{formatClock(item.t)}</Badge>
                            <Badge color={item.isCorrect ? 'green' : 'red'} variant="light">
                              {item.isCorrect ? 'попали' : 'мимо'}
                            </Badge>
                            <Badge color={item.usedPrefetch ? 'teal' : 'gray'} variant="light">
                              {item.usedPrefetch ? 'prefetch помог' : 'без prefetch'}
                            </Badge>
                          </Group>
                          <Badge variant="outline">{formatSourceLabel(item.source)}</Badge>
                        </Group>
                        <Text size="sm">
                          Факт: {item.actualTargetId}. Прогноз: {item.predictedTargetId ?? 'нет'} (
                          {(item.confidence ?? 0).toFixed(2)}).
                        </Text>
                        <Text size="sm">
                          Загрузка: baseline {formatMs(item.baselineWaitMs)}, факт{' '}
                          {formatMs(item.actualWaitMs)}, экономия {formatMs(item.savedWaitMs)}.
                          Лишних prefetch перед кликом: {item.wastedPrefetches}.
                        </Text>
                        <Text size="sm" c="dimmed">
                          Ресурс: {item.requestUrl} · {item.requestSummary}
                        </Text>
                      </Stack>
                    </Card>
                  ))
              ) : (
                <Text size="sm" c="dimmed">
                  Пока нет кликов. Пройдите CRM-сценарий или нажмите цели на debug-странице.
                </Text>
              )}
            </Stack>
          </Card>
        </Stack>
      </Card>

      <Modal
        opened={Boolean(learningResult)}
        onClose={() => setLearningResult(null)}
        title="Графики обучения исторической модели"
        size="xl"
      >
        {learningResult ? (
          <Stack gap="sm">
            <Text size="sm" c="dimmed">
              Прогон: {formatTableValue('time', learningResult.time)} ·{' '}
              {learningResult.strategy}
            </Text>
            <LearningChart
              title="Loss исторической модели"
              description="X: номер обучающего шага текущего эксперимента, Y: значение функции потерь."
              points={learningResult.learning.lossRaw}
              secondaryPoints={learningResult.learning.lossMovingAverage}
              secondaryLabel="moving average по 5 точкам"
              xLabel="обучающий шаг"
            />
            <LearningChart
              title="Rolling Top-1 accuracy исторической ветви"
              description="X: номер клика текущего эксперимента, Y: попадания history-модели в окне последних 10 кликов."
              points={learningResult.learning.rollingHistoryTop1Accuracy}
              yMode="percent"
              yDomain={[0, 100]}
            />
            {learningResult.strategy === 'hybrid-neural' ? (
              <LearningChart
                title="Доля истории в итоговой оценке гибрида"
                description="X: номер клика текущего эксперимента, Y: historyPart / finalScore * 100 для итогового прогноза."
                points={learningResult.learning.historyContributionPercent}
                yMode="percent"
                yDomain={[0, 100]}
              />
            ) : (
              <Card withBorder padding="sm" radius="md">
                <Stack gap={2}>
                  <Text fw={600} size="sm">
                    Доля истории в итоговой оценке гибрида
                  </Text>
                  <Text size="sm" c="dimmed">
                    Доступно только для hybrid-neural.
                  </Text>
                </Stack>
              </Card>
            )}
          </Stack>
        ) : null}
      </Modal>
    </>
  );
};

export { PredictorRuntimePanel };
export default PredictorRuntimePanel;
