import { Menu, Text } from '@mantine/core';
import { IconLogout, IconUser } from '@tabler/icons-react';


import { useAppSelector } from '../../../shared/lib/hooks/useAppSelector';

import { UserAvatar } from './UserAvatar';
import { useActions } from '../../../shared/lib/hooks/useReduxStore';

export const UserMenu = () => {
  const { logout, clearUser } = useActions()

  const user = useAppSelector(s => s.user);
  const isAuthenticated = useAppSelector(s => s.auth.isAuthenticated);

  const handleLogout = () => {
    if (isAuthenticated) {
      logout();
      clearUser();
    }
  };

  return (
    <Menu shadow="md" width={220} position="bottom-end">
      <Menu.Target>
        <UserAvatar fallbackLabel="Гость" />
      </Menu.Target>

      <Menu.Dropdown>
        <Menu.Label>Профиль</Menu.Label>
        <Menu.Item leftSection={<IconUser size={14} />}>
          <Text size="sm">{user.name ?? 'Гость'}</Text>
        </Menu.Item>

        <Menu.Divider />
        <Menu.Item
          leftSection={<IconLogout size={14} />}
          onClick={handleLogout}
          disabled={!isAuthenticated}
        >
          Выйти
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
};
