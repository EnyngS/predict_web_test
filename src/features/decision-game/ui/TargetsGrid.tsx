import { Card, SimpleGrid, Stack, Text } from '@mantine/core';

import type { Target } from '../model/types';

type Props = {
  targets: Target[];
  disabled: boolean;
  onChoose: (targetId: string) => void;
  registerTargetRef: (targetId: string) => (node: HTMLElement | null) => void;
};

export const TargetsGrid = ({ targets, disabled, onChoose, registerTargetRef }: Props) => (
  <SimpleGrid cols={{ base: 2, sm: 3, md: 5 }} spacing="sm">
    {targets.map((target) => (
      <Card
        key={target.id}
        withBorder
        radius="md"
        shadow="xs"
        padding="md"
        onClick={() => onChoose(target.id)}
        data-target-id={target.id}
        ref={registerTargetRef(target.id)}
        style={{ cursor: disabled ? 'not-allowed' : 'pointer', minHeight: 110 }}
      >
        <Stack gap="xs">
          <Text fw={700} size="md">
            {target.title}
          </Text>
          <Text size="sm" c="dimmed">
            Выберите карточку, чтобы завершить раунд.
          </Text>
        </Stack>
      </Card>
    ))}
  </SimpleGrid>
);
