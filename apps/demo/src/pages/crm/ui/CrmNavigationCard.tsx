import { Button, Card, Group, Stack, Text } from '@mantine/core';
import { IconArrowRight } from '@tabler/icons-react';
import type { ComponentType } from 'react';

import type { DemoPredictorActionId } from '../../../features/predictor-runtime/model/context';
import { useCrmNavigationAction } from '../model/useCrmTargetAction';

type CrmNavigationCardProps = {
  targetId: DemoPredictorActionId;
  to: string;
  title: string;
  description: string;
  meta?: string;
  icon: ComponentType<{ size?: number }>;
  buttonLabel?: string;
};

export const CrmNavigationCard = ({
  targetId,
  to,
  title,
  description,
  meta,
  icon: Icon,
  buttonLabel = 'Открыть',
}: CrmNavigationCardProps) => {
  const action = useCrmNavigationAction(targetId, to);

  return (
    <Card withBorder radius="md" padding="md" h="100%">
      <Stack gap="sm" h="100%">
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Stack gap={4} style={{ minWidth: 0 }}>
            <Text fw={700}>{title}</Text>
            <Text size="sm" c="dimmed">
              {description}
            </Text>
          </Stack>
          <Icon size={22} />
        </Group>

        {meta ? (
          <Text size="sm" c="dimmed" mt="auto">
            {meta}
          </Text>
        ) : (
          <span style={{ marginTop: 'auto' }} />
        )}

        <Button
          ref={action.ref}
          onClick={action.run}
          loading={action.loading}
          rightSection={<IconArrowRight size={16} />}
          fullWidth
        >
          {buttonLabel}
        </Button>
      </Stack>
    </Card>
  );
};
