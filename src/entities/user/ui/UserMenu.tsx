import { Menu, Text } from '@mantine/core';
import { IconLogout, IconUser } from '@tabler/icons-react';

import { useAppDispatch } from '../../../shared/lib/hooks/useAppDispatch';
import { useAppSelector } from '../../../shared/lib/hooks/useAppSelector';
import { logout, selectIsAuthenticated } from '../../../features/auth/model/authSlice';
import { clearUser } from '../model/userSlice';
import { selectUser } from '../model/selectors';
import { UserAvatar } from './UserAvatar';

export const UserMenu = () => {
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const isAuthenticated = useAppSelector(selectIsAuthenticated);

  const handleLogout = () => {
    if (isAuthenticated) {
      dispatch(logout());
      dispatch(clearUser());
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
