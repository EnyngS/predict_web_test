import { useCallback, useMemo, useState } from 'react';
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
  useDemoPredictorAction,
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
  onOpen: (targetId: DemoPredictorActionId) => void;
};

const CatalogItemCard = ({ item, isOpened, onOpen }: CatalogItemCardProps) => {
  const [prefetchedAt, setPrefetchedAt] = useState<number | null>(null);

  const handleIntent = useCallback(() => {
    setPrefetchedAt(Date.now());
  }, []);

  const actionConfig = useMemo(
    () => ({
      minConfidence: 0.72,
      onIntent: handleIntent,
    }),
    [handleIntent],
  );

  const action = useDemoPredictorAction(item.id, actionConfig);
  const confidence = action.state.confidence ?? 0;
  const confidencePercent = Math.round(confidence * 100);
  const prefetchedLabel = prefetchedAt
    ? new Intl.DateTimeFormat('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(prefetchedAt)
    : null;

  return (
    <Card
      withBorder
      shadow="xs"
      radius="md"
      style={{
        borderColor: action.state.isPredicted
          ? 'var(--mantine-color-blue-5)'
          : undefined,
      }}
    >
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start">
          <Stack gap={2}>
            <Text fw={600}>{item.title}</Text>
            <Text size="sm" c="dimmed">
              {item.description}
            </Text>
          </Stack>
          <Badge
            color={isOpened ? 'green' : action.state.isPredicted ? 'blue' : 'gray'}
            variant="light"
          >
            {isOpened ? 'opened' : action.state.isPredicted ? 'predicted' : 'idle'}
          </Badge>
        </Group>

        <Stack gap={4}>
          <Group justify="space-between">
            <Text size="xs" c="dimmed">
              confidence
            </Text>
            <Text size="xs" c="dimmed">
              {confidencePercent}%
            </Text>
          </Group>
          <Progress value={confidencePercent} size="sm" />
        </Stack>

        <Text size="xs" c="dimmed">
          {prefetchedLabel
            ? `Intent hook already fired at ${prefetchedLabel}.`
            : 'Intent callback fires automatically when confidence crosses the threshold.'}
        </Text>

        <Button
          ref={action.ref}
          fullWidth
          onClick={action.commit(() => onOpen(item.id))}
        >
          Открыть карточку
        </Button>
      </Stack>
    </Card>
  );
};

const CatalogPage = () => {
  const [openedTargetId, setOpenedTargetId] = useState<DemoPredictorActionId | null>(
    null,
  );
  const openedItem = catalogItems.find((item) => item.id === openedTargetId) ?? null;

  return (
    <PageLayout
      title="Каталог"
      description="Здесь predictor подключен к реальным action ids. Наводи курсор на кнопки, кликай по карточкам и смотри, как обновляются intent и метрики."
    >
      <Card withBorder shadow="xs" radius="md">
        <Stack gap={4}>
          <Text fw={600}>Состояние интеграции</Text>
          <Text size="sm" c="dimmed">
            Predictor отслеживает кнопки открытия, заранее стреляет `onIntent` и
            фиксирует реальное действие через `commit`.
          </Text>
          <Text size="sm">
            Последнее открытие: {openedItem ? openedItem.title : 'ещё не было кликов'}
          </Text>
        </Stack>
      </Card>

      <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="sm">
        {catalogItems.map((item) => (
          <CatalogItemCard
            key={item.id}
            item={item}
            isOpened={openedTargetId === item.id}
            onOpen={setOpenedTargetId}
          />
        ))}
      </SimpleGrid>
    </PageLayout>
  );
};

export default CatalogPage;
