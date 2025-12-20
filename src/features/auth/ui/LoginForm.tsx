import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button, Group, Paper, PasswordInput, Stack, Text, TextInput } from '@mantine/core';

import { useAppDispatch } from '../../../shared/lib/hooks/useAppDispatch';
import { useAppSelector } from '../../../shared/lib/hooks/useAppSelector';
import { setUser } from '../../../entities/user/model/userSlice';
import { login, logout, selectIsAuthenticated } from '../model/authSlice';

export const LoginForm = () => {
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const [name, setName] = useState('Jane Doe');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    dispatch(
      setUser({
        id: 'demo-user',
        name,
      }),
    );
    dispatch(login());
  };

  const handleLogout = () => {
    dispatch(logout());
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
