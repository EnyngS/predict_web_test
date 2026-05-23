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
import { IconActivity } from '@tabler/icons-react';
import { Link } from 'react-router-dom';

import {
  DEMO_CRM_RESOURCES,
  type DemoPredictorActionId,
  useDemoPredictorAction,
  useDemoPredictorRuntime,
} from '../../../features/predictor-runtime/model/context';
import { PageLayout } from '../../../shared/ui/PageLayout';

const debugTargets = Object.entries(DEMO_CRM_RESOURCES).map(([id, item]) => ({
  id: id as DemoPredictorActionId,
  ...item,
})).slice(0, 12);

const formatClock = (value: number | null) =>
  value === null
    ? 'ещё не срабатывал'
    : new Intl.DateTimeFormat('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(value);

const restoreScroll = (x: number, y: number) => {
  requestAnimationFrame(() => {
    window.scrollTo(x, y);
  });
};

const DebugTargetCard = ({ item }: { item: (typeof debugTargets)[number] }) => {
  const runtime = useDemoPredictorRuntime();
  const [loading, setLoading] = useState(false);
  const { config, markIntent, markOpen, openedTargetId, prefetchedAtByTargetId } =
    runtime;

  const actionConfig = useMemo(
    () => ({
      minConfidence: config.intentMinConfidence,
      onIntent: markIntent,
    }),
    [config.intentMinConfidence, markIntent],
  );
  const action = useDemoPredictorAction(item.id, actionConfig);
  const confidence = action.state.confidence ?? 0;
  const confidencePercent = Math.round(confidence * 100);
  const isOpened = openedTargetId === item.id;
  const statusColor = isOpened ? 'green' : action.state.isPredicted ? 'blue' : 'gray';
  const statusLabel = isOpened
    ? 'открыт'
    : action.state.isPredicted
      ? 'предсказан'
      : 'ожидание';

  const handleOpen = useCallback(async () => {
    if (loading) return;

    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    setLoading(true);

    try {
      const result = action.trigger();
      await markOpen(item.id, result);
    } finally {
      setLoading(false);
      restoreScroll(scrollX, scrollY);
    }
  }, [action, item.id, loading, markOpen]);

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
            <Text size="sm" c="dimmed" mih={42}>
              {item.description}
            </Text>
          </Stack>
          <Badge
            color={statusColor}
            variant="light"
            miw={100}
            style={{ textAlign: 'center', flexShrink: 0 }}
          >
            {statusLabel}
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

        <Stack gap={2} mih={58}>
          <Text size="xs" c="dimmed">
            targetId: {item.id}
          </Text>
          <Text size="xs" c="dimmed">
            source: {item.url}
          </Text>
          <Text size="xs" c="dimmed">
            последний prefetch: {formatClock(prefetchedAtByTargetId[item.id] ?? null)}
          </Text>
        </Stack>

        <Button
          ref={action.ref}
          fullWidth
          mt="auto"
          loading={loading}
          onClick={handleOpen}
        >
          Зафиксировать клик
        </Button>
      </Stack>
    </Card>
  );
};

const DebugTargetsPage = () => (
  <PageLayout
    title="Цели прогнозирования"
    description="Проверка targetId, confidence, source, prefetch и фиксации кликов."
  >
    <Group justify="space-between" align="center">
      <Badge variant="light">{debugTargets.length} целей</Badge>
      <Button
        component={Link}
        to="/debug"
        variant="light"
        leftSection={<IconActivity size={16} />}
      >
        Метрики
      </Button>
    </Group>

    <SimpleGrid cols={{ base: 1, md: 2, xl: 3 }} spacing="sm">
      {debugTargets.map((item) => (
        <DebugTargetCard key={item.id} item={item} />
      ))}
    </SimpleGrid>
  </PageLayout>
);

export default DebugTargetsPage;
