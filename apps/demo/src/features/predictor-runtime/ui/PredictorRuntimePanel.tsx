import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Group,
  Stack,
  Switch,
  Table,
  Text,
} from '@mantine/core';
import {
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

type ExperimentResultColumn = Exclude<keyof DemoExperimentResult, 'id'>;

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

  return (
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
            disabled={runtime.experiment.status === 'running'}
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
                        <Text size="xs" ff="monospace">
                          {column}
                        </Text>
                      </Table.Th>
                    ))}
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
          <Button size="xs" variant="default" onClick={() => void predictor.resetHistory()}>
            Очистить историю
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
  );
};

export { PredictorRuntimePanel };
export default PredictorRuntimePanel;
