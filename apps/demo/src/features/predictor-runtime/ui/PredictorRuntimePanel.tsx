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
      return 'heuristic';
    case 'history-neural':
      return 'history neural';
    case 'hybrid-neural':
      return 'hybrid neural';
    default:
      return 'нет сигнала';
  }
};

const formatStrategyLabel = (strategy: string) => {
  switch (strategy) {
    case 'mouse':
      return 'heuristic';
    case 'history-neural':
      return 'history neural';
    case 'hybrid-neural':
      return 'hybrid neural';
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
    return `Итог взят из heuristic-сигнала: ${item.mouseTargetId ?? 'нет'} (${(item.mouseConfidence ?? 0).toFixed(2)}).`;
  }

  if (item.source === 'history-neural') {
    return `Итог взят из history neural: ${item.historyTargetId ?? 'нет'} (${(item.historyConfidence ?? 0).toFixed(2)}).`;
  }

  if (item.source === 'hybrid-neural') {
    return `Итог смешан: heuristic ${item.mouseTargetId ?? 'нет'}, history ${item.historyTargetId ?? 'нет'}, вес history ${item.historyWeight.toFixed(2)}.`;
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
  { value: 'mouse', label: 'heuristic' },
  { value: 'history-neural', label: 'history neural' },
  { value: 'hybrid-neural', label: 'hybrid neural' },
] as const;

const PredictorRuntimePanel = () => {
  const predictor = useDemoPredictor();
  const runtime = useDemoPredictorRuntime();
  const prediction = predictor.prediction;
  const history = prediction.history;
  const prefetch = runtime.prefetchStats;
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
              Основной эксперимент ниже считает не только предсказания модели, но и реальную пользу
              prefetch-запросов: сколько их ушло, сколько окупилось и сколько миллисекунд ожидания
              удалось скрыть.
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
            label="Порог prefetch"
            value={`${Math.round(runtime.config.intentMinConfidence * 100)}%`}
            hint="При таком confidence demo отправляет тестовый запрос заранее"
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
          <Group justify="space-between" align="center">
            <Stack gap={2}>
              <Text fw={600} size="sm">
                Kinematic early-signal filter
              </Text>
              <Text size="xs" c="dimmed">
                Off: prefetch uses only prediction confidence. On: also requires reliable mouse motion and the strict kinematic gate.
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
              Что модель решила прямо сейчас
            </Text>
            <Text size="sm">
              Итог: {prediction.predictedTargetId ?? 'нет'} ({(prediction.confidence ?? 0).toFixed(2)}), источник{' '}
              {formatSourceLabel(prediction.source)}.
            </Text>
            <Text size="sm">
              Heuristic: {prediction.mouse.predictedTargetId ?? 'нет'} ({(prediction.mouse.confidence ?? 0).toFixed(2)}).
              History {history.model ?? 'нет'}: {history.predictedTargetId ?? 'нет'} ({(history.confidence ?? 0).toFixed(2)}).
            </Text>
            <Text size="sm">
              Веса итогового решения: heuristic {prediction.blend.mouseWeight.toFixed(2)}, history {prediction.blend.historyWeight.toFixed(2)}.
            </Text>
            <Text size="sm">Контекст истории: {formatContext(history.context)}</Text>
          </Stack>
        </Card>

        <Card withBorder padding="sm" radius="md">
          <Stack gap="sm">
            <Text fw={600} size="sm">
              Итоги prefetch-эксперимента
            </Text>
            <Text size="sm" c="dimmed">
              TP здесь означает полезный prefetch: модель сработала, запрос ушёл заранее и именно этот
              ресурс потом понадобился пользователю. FP означает лишний запрос, FN — клик без
              полезного prefetch.
            </Text>
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="sm">
              <StatCard
                label="Отправлено prefetch"
                value={String(prefetch.requestsStarted)}
                hint="Сколько тестовых запросов реально ушло во внешний API"
              />
              <StatCard
                label="Полезные prefetch (TP)"
                value={String(prefetch.tp)}
                hint="Запросы, которые реально сократили ожидание пользователя"
              />
              <StatCard
                label="Пустые prefetch (FP)"
                value={String(prefetch.fp)}
                hint="Запросы, которые ушли, но не понадобились"
              />
              <StatCard
                label="Клики без prefetch (FN)"
                value={String(prefetch.fn)}
                hint="Сколько кликов произошли без полезного раннего запроса"
              />
              <StatCard
                label="Precision prefetch"
                value={`${percent(prefetch.precision)}%`}
                hint="Доля полезных prefetch среди всех уже оценённых запросов"
              />
              <StatCard
                label="Recall prefetch"
                value={`${percent(prefetch.recall)}%`}
                hint="Доля кликов, для которых prefetch успел реально помочь"
              />
              <StatCard
                label="Отсечено кинематикой"
                value={String(predictor.metrics.intent.gatedOff)}
                hint="Сколько ранних trigger ядро предиктора отфильтровало по слабой динамике движения"
              />
              <StatCard
                label="Запросов в ожидании"
                value={String(prefetch.pending)}
                hint="Уже отправлены, но их исход ещё не оценён кликом или завершением сессии"
              />
              <StatCard
                label="Точность в момент клика"
                value={`${percent(predictor.metrics.click.accuracy)}%`}
                hint={`${predictor.metrics.click.correct} из ${predictor.metrics.click.total} кликов совпали с прогнозом в момент клика`}
              />
              <StatCard
                label="Среднее ожидание без prefetch"
                value={formatLead(prefetch.avgBaselineWaitMs)}
                hint="Оценка, сколько пользователь ждал бы при обычном запросе по клику"
              />
              <StatCard
                label="Среднее ожидание по факту"
                value={formatLead(prefetch.avgActualWaitMs)}
                hint="Сколько пользователь реально ждал с учётом сработавших prefetch"
              />
              <StatCard
                label="Средняя экономия на клик"
                value={formatLead(prefetch.avgSavedWaitMs)}
                hint="Средний выигрыш по ожиданию на один измеренный клик"
              />
              <StatCard
                label="Суммарно скрыто ожидания"
                value={formatLead(prefetch.totalSavedWaitMs)}
                hint="Сколько миллисекунд ожидания удалось убрать за текущую сессию"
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
              Для каждого клика видно, был ли полезный prefetch, сколько ожидания он сэкономил и
              какой ресурс реально загружался.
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
                        Факт: {item.actualTargetId}. Итоговый прогноз: {item.predictedTargetId ?? 'нет'} ({(item.confidence ?? 0).toFixed(2)}).
                      </Text>
                      <Text size="sm">
                        Heuristic: {item.mouseTargetId ?? 'нет'} ({(item.mouseConfidence ?? 0).toFixed(2)}). History {item.historyModel ?? 'нет'}: {item.historyTargetId ?? 'нет'} ({(item.historyConfidence ?? 0).toFixed(2)}).
                      </Text>
                      <Text size="sm">
                        Ранний сигнал: {item.hadSignal ? 'был' : 'не было'}. Lead: {formatLead(item.leadMs)}. Контекст истории: {formatContext(item.historyContext)}.
                      </Text>
                      <Text size="sm">
                        Загрузка: baseline {formatLead(item.baselineWaitMs)}, факт {formatLead(item.actualWaitMs)}, экономия {formatLead(item.savedWaitMs)}. Лишних prefetch перед кликом: {item.wastedPrefetches}.
                      </Text>
                      <Text size="sm" c="dimmed">
                        Ресурс: {item.requestUrl} · {item.requestSummary}
                      </Text>
                      <Text size="sm" c="dimmed">
                        {explainSource(item)}
                      </Text>
                    </Stack>
                  </Card>
                ))
            ) : (
              <Text size="sm" c="dimmed">
                Пока нет кликов в активной сессии. Сначала запусти сессию и пройди несколько переходов по каталогу.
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
