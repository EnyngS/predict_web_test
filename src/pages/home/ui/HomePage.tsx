import { Stack, Text } from '@mantine/core';

import { LoginForm } from '../../../features/auth/ui/LoginForm';
import { PageLayout } from '../../../shared/ui/PageLayout';

const HomePage = () => (
  <PageLayout
    title="Добро пожаловать в SmartFront"
    description="Каркас SPA с фичами под предсказания поведения."
  >
    <Stack gap="md">
      <Text>
        Это стартовая страница. Здесь можно будет разместить персонализированные
        рекомендации и статус пользователя.
      </Text>
      <LoginForm />
    </Stack>
  </PageLayout>
);

export default HomePage;
