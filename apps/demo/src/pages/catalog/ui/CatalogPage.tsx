import { useCallback, useMemo } from 'react';
import {
  Badge,
  Button,
  Card,
  Group,
  Progress,
  SimpleGrid,
  Stack,
  Text,
} from '@mantine/core';

import {
  type DemoPredictorActionId,
  useDemoPredictor,
  useDemoPredictorAction,
  useDemoPredictorRuntime,
} from '../../../features/predictor-runtime/model/context';
import { PageLayout } from '../../../shared/ui/PageLayout';

const catalogItems: Array<{
  id: DemoPredictorActionId;
  title: string;
  description: string;
}> = [
  {
    id: 'catalog-open-1',
    title: 'Карточка #1',
    description: 'Базовая цель для проверки mouse-эвристики.',
  },
  {
    id: 'catalog-open-2',
    title: 'Карточка #2',
    description: 'Хороша для переключения между соседними целями.',
  },
  {
    id: 'catalog-open-3',
    title: 'Карточка #3',
    description: 'Удобна для проверки hybrid-режима после серии кликов.',
  },
  {
    id: 'catalog-open-4',
    title: 'Карточка #4',
    description: 'Добавляет ещё одну цель, чтобы метрики не были тривиальными.',
  },
  {
    id: 'catalog-open-5',
    title: 'Карточка #5',
    description: 'Подходит для повторных выборов и history prior.',
  },
  {
    id: 'catalog-open-6',
    title: 'Карточка #6',
    description: 'Замыкает полный набор action ids для демо.',
  },
];

type CatalogItemCardProps = {
  item: (typeof catalogItems)[number];
  isOpened: boolean;
  disabled: boolean;
  prefetchedAt: number | null;
  intentMinConfidence: number;
  onIntent: (targetId: DemoPredictorActionId) => void;
  onOpen: ReturnType<typeof useDemoPredictorRuntime>['markOpen'];
};

const formatClock = (value: number | null) =>
  value === null
    ? 'ещё не срабатывал'
    : new Intl.DateTimeFormat('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(value);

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

const CatalogItemCard = ({
  item,
  isOpened,
  disabled,
  prefetchedAt,
  intentMinConfidence,
  onIntent,
  onOpen,
}: CatalogItemCardProps) => {
  const handleIntent = useCallback(() => {
    onIntent(item.id);
  }, [item.id, onIntent]);

  const actionConfig = useMemo(
    () => ({
      minConfidence: intentMinConfidence,
      onIntent: handleIntent,
    }),
    [handleIntent, intentMinConfidence],
  );

  const action = useDemoPredictorAction(item.id, actionConfig);
  const handleOpen = useCallback(() => {
    const result = action.trigger();
    onOpen(item.id, result);
  }, [action, item.id, onOpen]);
  const confidence = action.state.confidence ?? 0;
  const confidencePercent = Math.round(confidence * 100);
  const statusColor = isOpened ? 'green' : action.state.isPredicted ? 'blue' : 'gray';
  const statusLabel = isOpened ? 'открыта' : action.state.isPredicted ? 'предсказана' : 'ожидание';

  return (
    <Card
      withBorder
      shadow="xs"
      radius="md"
      h="100%"
      style={{
        borderColor: action.state.isPredicted
          ? 'var(--mantine-color-blue-5)'
          : undefined,
      }}
    >
      <Stack gap="sm" h="100%">
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
            <Text fw={600}>{item.title}</Text>
            <Text size="sm" c="dimmed" mih={44}>
              {item.description}
            </Text>
          </Stack>
          <Badge
            color={statusColor}
            variant="light"
            miw={96}
            style={{ textAlign: 'center', flexShrink: 0 }}
          >
            {statusLabel}
          </Badge>
        </Group>

        <Stack gap={4}>
          <Group justify="space-between">
            <Text size="xs" c="dimmed">
              уверенность
            </Text>
            <Text size="xs" c="dimmed">
              {confidencePercent}%
            </Text>
          </Group>
          <Progress value={confidencePercent} size="sm" />
        </Stack>

        <Stack gap={2} mih={40}>
          <Text size="xs" c="dimmed">
            порог intent: {Math.round(intentMinConfidence * 100)}%
          </Text>
          <Text size="xs" c="dimmed">
            последний intent: {formatClock(prefetchedAt)}
          </Text>
        </Stack>

        <Button
          ref={action.ref}
          fullWidth
          mt="auto"
          disabled={disabled}
          onClick={handleOpen}
        >
          Открыть карточку
        </Button>
      </Stack>
    </Card>
  );
};

const CatalogPage = () => {
  const predictor = useDemoPredictor();
  const runtime = useDemoPredictorRuntime();
  const openedItem =
    catalogItems.find((item) => item.id === runtime.openedTargetId) ?? null;
  const sessionClicks = predictor.metrics.click.total;
  const sessionRunning = runtime.sessionStatus === 'running';

  const sessionSummary = (() => {
    if (runtime.sessionStatus === 'idle') {
      return 'Сессия ещё не начата. Нажми «Начать сессию», затем работай с карточками.';
    }

    if (runtime.sessionStatus === 'running') {
      return 'Сессия активна. Метрики считаются только для текущего прогона с момента старта.';
    }

    return 'Сессия завершена. Метрики заморожены до следующего запуска или сброса.';
  })();

  return (
    <PageLayout
      title="Каталог"
      description="Основной сценарий демо: запускаешь сессию, работаешь с карточками и анализируешь метрики в настройках."
    >
      <Card withBorder shadow="xs" radius="md">
        <Stack gap="sm">
          <Group justify="space-between" align="flex-start">
            <Stack gap={4}>
              <Text fw={600}>Сценарий прогона</Text>
              <Text size="sm" c="dimmed">
                {sessionSummary}
              </Text>
            </Stack>
            <Badge
              color={
                runtime.sessionStatus === 'running'
                  ? 'green'
                  : runtime.sessionStatus === 'finished'
                    ? 'blue'
                    : 'gray'
              }
              variant="light"
              miw={110}
              style={{ textAlign: 'center' }}
            >
              {formatSessionStatus(runtime.sessionStatus)}
            </Badge>
          </Group>

          <Group gap="xs">
            <Button onClick={runtime.startSession} disabled={sessionRunning}>
              Начать сессию
            </Button>
            <Button
              variant="light"
              onClick={runtime.finishSession}
              disabled={!sessionRunning}
            >
              Завершить сессию
            </Button>
            <Button variant="default" onClick={runtime.resetSession}>
              Сбросить сессию
            </Button>
          </Group>

          <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="sm">
            <Card withBorder padding="sm" radius="md">
              <Text size="xs" c="dimmed">
                старт
              </Text>
              <Text fw={600}>{formatClock(runtime.startedAt)}</Text>
            </Card>
            <Card withBorder padding="sm" radius="md">
              <Text size="xs" c="dimmed">
                завершение
              </Text>
              <Text fw={600}>{formatClock(runtime.finishedAt)}</Text>
            </Card>
            <Card withBorder padding="sm" radius="md">
              <Text size="xs" c="dimmed">
                клики в сессии
              </Text>
              <Text fw={600}>{sessionClicks}</Text>
            </Card>
            <Card withBorder padding="sm" radius="md">
              <Text size="xs" c="dimmed">
                последняя карточка
              </Text>
              <Text fw={600}>{openedItem ? openedItem.title : 'ещё нет'}</Text>
            </Card>
          </SimpleGrid>
        </Stack>
      </Card>

      <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="sm">
        {catalogItems.map((item) => (
          <CatalogItemCard
            key={item.id}
            item={item}
            isOpened={runtime.openedTargetId === item.id}
            disabled={!sessionRunning}
            prefetchedAt={runtime.prefetchedAtByTargetId[item.id] ?? null}
            intentMinConfidence={runtime.config.intentMinConfidence}
            onIntent={runtime.markIntent}
            onOpen={runtime.markOpen}
          />
        ))}
      </SimpleGrid>
    </PageLayout>
  );
};

export default CatalogPage;
