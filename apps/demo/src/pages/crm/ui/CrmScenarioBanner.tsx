import { Badge, Button, Card, Group, Stack, Text } from '@mantine/core';
import { IconActivity, IconClipboardCheck } from '@tabler/icons-react';
import { Link } from 'react-router-dom';

import { useCrmScenario } from './CrmScenarioProvider';

export const CrmScenarioBanner = () => {
  const scenario = useCrmScenario();

  return (
    <Card withBorder radius="md" padding="md">
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Group align="flex-start" gap="sm" wrap="nowrap">
          <IconClipboardCheck size={22} />
          <Stack gap={2}>
            <Text size="sm" c="dimmed">
              Текущее задание
            </Text>
            {scenario.currentScenarioTitle ? (
              <Text size="xs" c="dimmed">
                {scenario.currentScenarioTitle}
                {scenario.scenarioProgressLabel
                  ? ` · шаг ${scenario.scenarioProgressLabel}`
                  : ''}
              </Text>
            ) : null}
            <Text fw={700}>{scenario.currentTaskText}</Text>
            {!scenario.isRunning && !scenario.isFinished ? (
              <Button
                component={Link}
                to="/debug"
                size="xs"
                variant="light"
                leftSection={<IconActivity size={14} />}
                mt={4}
              >
                Перейти в диагностику
              </Button>
            ) : null}
            {scenario.isFinished ? (
              <Button
                component={Link}
                to="/debug"
                size="xs"
                leftSection={<IconActivity size={14} />}
                mt={4}
              >
                Показать метрики эксперимента
              </Button>
            ) : null}
          </Stack>
        </Group>
        <Badge color={scenario.isFinished ? 'green' : 'blue'} variant="light">
          {scenario.progressLabel}
        </Badge>
      </Group>
    </Card>
  );
};
