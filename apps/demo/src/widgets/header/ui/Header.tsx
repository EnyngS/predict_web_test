import { Group, Stack, Title } from '@mantine/core';

import { UserMenu } from '../../../features/auth/ui/UserMenu';

export const Header = () => (
  <Group justify="space-between" align="center" h="100%">
    <Stack gap={0}>
      <Title order={3}>Тестовое приложение предиктивного интерфейса</Title>
      {/* <Text size="sm" c="dimmed">
        React + Mantine + RTK + Router каркас
      </Text> */}
    </Stack>
    <UserMenu />
  </Group>
);
