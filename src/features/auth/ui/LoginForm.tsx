import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button, Group, Paper, PasswordInput, Stack, Text, TextInput } from '@mantine/core';

import { useAppSelector } from '../../../shared/lib/hooks/useAppSelector';
import { selectIsAuthenticated } from '../model/authSlice';
import { useActions } from '../../../shared/lib/hooks/useReduxStore';

export const LoginForm = () => {
  const { setUser, login, logout } = useActions();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const [name, setName] = useState('Jane Doe');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setUser({
      id: 'demo-user',
      name,
    }),

      login();
  };

  const handleLogout = () => {
    logout();
  };

  return (
    <Paper withBorder shadow="sm" p="md" radius="md">
      <form onSubmit={handleSubmit}>
        <Stack gap="sm">
          <Text size="sm" c="dimmed">
            Заглушка авторизации (смена стейта без реальных запросов).
          </Text>

          <TextInput
            label="Имя"
            placeholder="Demo User"
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            required
          />
          <PasswordInput label="Пароль" placeholder="•••••" value="password" readOnly />

          <Group justify="space-between">
            <Text size="sm">
              Статус: {isAuthenticated ? 'Аутентифицирован' : 'Гость'}
            </Text>
            <Group gap="xs">
              <Button type="submit" disabled={isAuthenticated}>
                Войти
              </Button>
              <Button
                variant="light"
                color="red"
                onClick={handleLogout}
                disabled={!isAuthenticated}
              >
                Выйти
              </Button>
            </Group>
          </Group>
        </Stack>
      </form>
    </Paper>
  );
};
