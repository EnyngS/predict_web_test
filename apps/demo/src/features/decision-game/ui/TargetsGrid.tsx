import { Card, SimpleGrid, Stack, Text } from '@mantine/core';
import type { Target } from '@diplom/predictor-core';

type Props = {
  targets: Target[];
  disabled: boolean;
  onChoose: (targetId: string) => void;
  registerTargetRef: (targetId: string) => (node: HTMLElement | null) => void;
  optionLabels?: Record<string, string>;
};

export const TargetsGrid = ({
  targets,
  disabled,
  onChoose,
  registerTargetRef,
  optionLabels,
}: Props) => (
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
            {optionLabels?.[target.id] ?? target.title}
          </Text>
          <Text size="xs" c="dimmed">
            ID: {target.id}
          </Text>
        </Stack>
      </Card>
    ))}
  </SimpleGrid>
);
