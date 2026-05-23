import {
  Badge,
  Button,
  Card,
  Group,
  SimpleGrid,
  Stack,
  Switch,
  Text,
} from '@mantine/core';
import { IconPlayerPlay } from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';

import { useDemoPredictor, useDemoPredictorRuntime } from '../model/context';

const percent = (value: number) => Math.round(value * 100);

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

const StatCard = ({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) => (
  <Card withBorder padding="sm" radius="md">
    <Text size="xs" c="dimmed">
      {label}
    </Text>
    <Text fw={700}>{value}</Text>
    {hint ? (
      <Text size="xs" c="dimmed" mt={4}>
        {hint}
      </Text>
    ) : null}
  </Card>
);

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
  const prefetch = runtime.prefetchStats;
  const sessionDurationMs =
    runtime.startedAt === null
      ? null
      : (runtime.finishedAt ?? Date.now()) - runtime.startedAt;

  const handleStartExperiment = () => {
    runtime.startExperiment(predictor.strategy);
    navigate('/crm');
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
          <Button onClick={runtime.startSession} disabled={runtime.sessionStatus === 'running'}>
            Начать сессию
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
          <Button size="xs" variant="default" onClick={() => void predictor.resetHistory()}>
            Очистить историю
          </Button>
        </Group>

        <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="sm">
          <StatCard label="Стратегия" value={formatSourceLabel(predictor.strategy)} />
          <StatCard label="Старт сессии" value={formatClock(runtime.startedAt)} />
          <StatCard label="Завершение" value={formatClock(runtime.finishedAt)} />
          <StatCard
            label="Длительность"
            value={sessionDurationMs === null ? 'н/д' : `${Math.round(sessionDurationMs / 1000)} сек`}
          />
        </SimpleGrid>

        <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="sm">
          <StatCard label="Отправлено prefetch" value={String(prefetch.requestsStarted)} />
          <StatCard label="Полезные prefetch (TP)" value={String(prefetch.tp)} />
          <StatCard label="Лишние prefetch (FP)" value={String(prefetch.fp)} />
          <StatCard label="Клики без prefetch (FN)" value={String(prefetch.fn)} />
          <StatCard label="Precision" value={`${percent(prefetch.precision)}%`} />
          <StatCard label="Recall" value={`${percent(prefetch.recall)}%`} />
          <StatCard label="F1" value={`${percent(prefetch.f1)}%`} />
          <StatCard label="В ожидании" value={String(prefetch.pending)} />
          <StatCard
            label="Среднее ожидание без prefetch"
            value={formatMs(prefetch.avgBaselineWaitMs)}
          />
          <StatCard
            label="Среднее ожидание по факту"
            value={formatMs(prefetch.avgActualWaitMs)}
          />
          <StatCard
            label="Средняя экономия"
            value={formatMs(prefetch.avgSavedWaitMs)}
          />
          <StatCard
            label="Суммарно скрыто ожидания"
            value={formatMs(prefetch.totalSavedWaitMs)}
          />
        </SimpleGrid>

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

        <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="sm">
          <StatCard
            label="Эксперимент"
            value={formatSessionStatus(runtime.experiment.status)}
            hint={
              runtime.experiment.strategy
                ? `strategy: ${formatSourceLabel(runtime.experiment.strategy)}`
                : 'не запускался'
            }
          />
          <StatCard
            label="Шаг эксперимента"
            value={`${runtime.experiment.completedSteps} из ${runtime.experiment.totalSteps}`}
          />
          <StatCard
            label="Старт эксперимента"
            value={formatClock(runtime.experiment.startedAt)}
          />
          <StatCard
            label="Финиш эксперимента"
            value={formatClock(runtime.experiment.finishedAt)}
          />
        </SimpleGrid>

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
