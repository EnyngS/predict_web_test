import {
  Badge,
  Button,
  Card,
  Group,
  SimpleGrid,
  Stack,
  Text,
} from '@mantine/core';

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

const formatLead = (value: number | null) =>
  value === null ? 'н/д' : `${Math.round(value)} мс`;

const formatContext = (context: string[]) =>
  context.length ? context.join(' -> ') : 'пусто';

const formatSourceLabel = (source: string) => {
  switch (source) {
    case 'mouse':
      return 'мышь';
    case 'history-prior':
      return 'история prior';
    case 'history-neural':
      return 'история neural';
    case 'hybrid-prior':
      return 'гибрид prior';
    case 'hybrid-neural':
      return 'гибрид neural';
    default:
      return 'нет сигнала';
  }
};

const formatStrategyLabel = (strategy: string) => {
  switch (strategy) {
    case 'mouse':
      return 'мышь';
    case 'history-prior':
      return 'история prior';
    case 'history-neural':
      return 'история neural';
    case 'hybrid-prior':
      return 'гибрид prior';
    case 'hybrid-neural':
      return 'гибрид neural';
    case 'history':
      return 'история';
    case 'hybrid':
      return 'гибрид';
    default:
      return strategy;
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

const explainSource = (item: {
  source: string;
  mouseTargetId: string | null;
  mouseConfidence: number | null;
  historyTargetId: string | null;
  historyConfidence: number | null;
  historyWeight: number;
}) => {
  if (item.source === 'mouse') {
    return `Итог взят из эвристики мыши: ${item.mouseTargetId ?? 'нет'} (${(item.mouseConfidence ?? 0).toFixed(2)}).`;
  }

  if (item.source === 'history-prior' || item.source === 'history-neural') {
    return `Итог взят из history-модели: ${item.historyTargetId ?? 'нет'} (${(item.historyConfidence ?? 0).toFixed(2)}).`;
  }

  if (item.source === 'hybrid-prior' || item.source === 'hybrid-neural') {
    return `Итог смешан: mouse ${item.mouseTargetId ?? 'нет'}, history ${item.historyTargetId ?? 'нет'}, вес history ${item.historyWeight.toFixed(2)}.`;
  }

  return 'Надёжного сигнала не было.';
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
  { value: 'mouse', label: 'мышь' },
  { value: 'history-prior', label: 'история prior' },
  { value: 'history-neural', label: 'история neural' },
  { value: 'hybrid-prior', label: 'гибрид prior' },
  { value: 'hybrid-neural', label: 'гибрид neural' },
] as const;

const PredictorRuntimePanel = () => {
  const predictor = useDemoPredictor();
  const runtime = useDemoPredictorRuntime();
  const prediction = predictor.prediction;
  const history = prediction.history;
  const alarm = predictor.metrics.alarm;
  const firedTriggers = alarm.tp + alarm.fp;
  const usefulTriggerRate = firedTriggers > 0 ? alarm.tp / firedTriggers : 0;
  const wastedTriggerRate = firedTriggers > 0 ? alarm.fp / firedTriggers : 0;
  const sessionDurationMs =
    runtime.startedAt === null
      ? null
      : (runtime.finishedAt ?? Date.now()) - runtime.startedAt;

  return (
    <Card withBorder shadow="sm" radius="md">
      <Stack gap="md">
        <Group justify="space-between" align="center">
          <Stack gap={2}>
            <Text fw={700}>Настройки и метрики предиктора</Text>
            <Text size="sm" c="dimmed">
              Главный блок ниже отвечает на практический вопрос: сколько раз модель перешла порог
              уверенности и запрос был бы отправлен заранее, и в какой доле случаев это оказалось
              полезным.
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
          <StatCard label="Стратегия" value={formatStrategyLabel(predictor.strategy)} />
          <StatCard label="Старт сессии" value={formatClock(runtime.startedAt)} />
          <StatCard label="Завершение сессии" value={formatClock(runtime.finishedAt)} />
          <StatCard
            label="Длительность"
            value={sessionDurationMs === null ? 'н/д' : `${Math.round(sessionDurationMs / 1000)} сек`}
          />
        </SimpleGrid>

        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="sm">
          <StatCard
            label="Лимит кандидатов"
            value={String(runtime.config.candidateCount)}
            hint="Сколько целей попадает в ранжирование"
          />
          <StatCard
            label="Окно событий"
            value={`${runtime.config.behavior.sampleWindowMs} мс`}
            hint="За какой отрезок берутся движения мыши"
          />
          <StatCard
            label="Шаг пересчёта"
            value={`${runtime.config.behavior.predictionIntervalMs} мс`}
            hint="Как часто predictor обновляет решение"
          />
          <StatCard
            label="Throttle мыши"
            value={`${runtime.config.behavior.throttleMs} мс`}
            hint="Как часто tracker пишет move-события"
          />
          <StatCard
            label="Lead до клика"
            value={`${runtime.config.behavior.clickPredictionLeadMs} мс`}
            hint="На сколько раньше берётся prediction для сравнения с фактом"
          />
          <StatCard
            label="Порог раннего триггера"
            value={`${Math.round(runtime.config.intentMinConfidence * 100)}%`}
            hint="Ниже этого confidence ранний триггер не считается"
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
        </Group>

        <Card withBorder padding="sm" radius="md">
          <Stack gap={4}>
            <Text fw={600} size="sm">
              Что модель решила прямо сейчас
            </Text>
            <Text size="sm">
              Итог: {prediction.predictedTargetId ?? 'нет'} ({(prediction.confidence ?? 0).toFixed(2)}), источник{' '}
              {formatSourceLabel(prediction.source)}.
            </Text>
            <Text size="sm">
              Mouse: {prediction.mouse.predictedTargetId ?? 'нет'} ({(prediction.mouse.confidence ?? 0).toFixed(2)}).
              History {history.model ?? 'нет'}: {history.predictedTargetId ?? 'нет'} ({(history.confidence ?? 0).toFixed(2)}).
            </Text>
            <Text size="sm">
              Веса итогового решения: mouse {prediction.blend.mouseWeight.toFixed(2)}, history {prediction.blend.historyWeight.toFixed(2)}.
            </Text>
            <Text size="sm">Контекст истории: {formatContext(history.context)}</Text>
          </Stack>
        </Card>

        <Card withBorder padding="sm" radius="md">
          <Stack gap="sm">
            <Text fw={600} size="sm">
              Ранний триггер и расход запросов
            </Text>
            <Text size="sm" c="dimmed">
              Триггер считается только в тот момент, когда confidence превысил порог. Именно эти
              случаи важны для prefetch или preload, потому что именно они расходуют ресурс.
            </Text>
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="sm">
              <StatCard
                label="Порог триггера"
                value={`${Math.round(runtime.config.intentMinConfidence * 100)}%`}
                hint="Ниже этого confidence ранний запрос не отправляется"
              />
              <StatCard
                label="Сработавших триггеров"
                value={String(firedTriggers)}
                hint={`Всего случаев, когда модель превысила порог до клика: TP ${alarm.tp}, FP ${alarm.fp}`}
              />
              <StatCard
                label="Полезные триггеры"
                value={String(alarm.tp)}
                hint="Триггер сработал, и пользователь потом действительно кликнул в эту цель"
              />
              <StatCard
                label="Пустые триггеры"
                value={String(alarm.fp)}
                hint="Триггер сработал, ресурс был бы потрачен, но клик это не подтвердил"
              />
              <StatCard
                label="Доля полезных"
                value={`${percent(usefulTriggerRate)}%`}
                hint="Какая доля сработавших триггеров реально окупилась"
              />
              <StatCard
                label="Доля пустых"
                value={`${percent(wastedTriggerRate)}%`}
                hint="Какая доля сработавших триггеров ушла бы в лишние запросы"
              />
              <StatCard
                label="Клики без триггера"
                value={String(alarm.fn)}
                hint="Сколько реальных кликов произошли без раннего уверенного сигнала"
              />
              <StatCard
                label="Покрытие кликов"
                value={`${percent(alarm.recall)}%`}
                hint="Какую долю реальных кликов триггер успел поймать заранее"
              />
              <StatCard
                label="Средний lead триггера"
                value={formatLead(alarm.avgLeadTimeMs)}
                hint="За сколько миллисекунд до клика ранний триггер успевал сработать"
              />
              <StatCard
                label="Точность в момент клика"
                value={`${percent(predictor.metrics.click.accuracy)}%`}
                hint={`${predictor.metrics.click.correct} из ${predictor.metrics.click.total} кликов совпали с прогнозом, взятым ровно в момент клика`}
              />
              <StatCard
                label="Наблюдений истории"
                value={String(history.observationCount)}
                hint={`контекст длиной ${history.sequenceLength}, support ${history.support.toFixed(2)}`}
              />
              <StatCard
                label="Последнее действие"
                value={predictor.historyLastTargetId ?? 'нет'}
                hint={`history model: ${history.model ?? 'нет'}`}
              />
            </SimpleGrid>
          </Stack>
        </Card>

        <Card withBorder padding="sm" radius="md">
          <Stack gap={4}>
            <Text fw={600} size="sm">
              Последние реальные клики
            </Text>
            <Text size="sm" c="dimmed">
              Здесь видно, что было в момент клика: что решила мышь, что решила history, какой итог получился и был ли заранее ранний триггер.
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
                        </Group>
                        <Badge variant="outline">{formatSourceLabel(item.source)}</Badge>
                      </Group>
                      <Text size="sm">
                        Факт: {item.actualTargetId}. Итоговый прогноз: {item.predictedTargetId ?? 'нет'} ({(item.confidence ?? 0).toFixed(2)}).
                      </Text>
                      <Text size="sm">
                        Mouse: {item.mouseTargetId ?? 'нет'} ({(item.mouseConfidence ?? 0).toFixed(2)}). History {item.historyModel ?? 'нет'}: {item.historyTargetId ?? 'нет'} ({(item.historyConfidence ?? 0).toFixed(2)}).
                      </Text>
                      <Text size="sm">
                        Ранний триггер: {item.hadSignal ? 'был' : 'не было'}. Lead: {formatLead(item.leadMs)}. Контекст истории: {formatContext(item.historyContext)}.
                      </Text>
                      <Text size="sm" c="dimmed">
                        {explainSource(item)}
                      </Text>
                    </Stack>
                  </Card>
                ))
            ) : (
              <Text size="sm" c="dimmed">
                Пока нет кликов в активной сессии. Сначала запусти сессию и открой несколько карточек.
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
