import { Alert, Button, Group, Stack, Text } from '@mantine/core';
import { IconAlertCircle, IconRefresh } from '@tabler/icons-react';

type ErrorFallbackProps = {
  message?: string;
  onRetry?: () => void;
};

export const ErrorFallback = ({
  message = 'Что-то пошло не так.',
  onRetry,
}: ErrorFallbackProps) => (
  <Alert
    variant="light"
    color="red"
    icon={<IconAlertCircle size={18} />}
    title="Ошибка"
  >
    <Stack gap="xs">
      <Text>{message}</Text>
      {onRetry ? (
        <Group justify="flex-start">
          <Button
            variant="light"
            color="red"
            leftSection={<IconRefresh size={16} />}
            onClick={onRetry}
          >
            Повторить
          </Button>
        </Group>
      ) : null}
    </Stack>
  </Alert>
);
