import { Stack, Text } from '@mantine/core';

import { PredictionDebugPanel } from '../../../features/prediction/ui/PredictionDebugPanel';
import { PageLayout } from '../../../shared/ui/PageLayout';

const SettingsPage = () => (
  <PageLayout
    title="Настройки"
    description="Управление заглушками и параметрами предиктора поведения."
  >
    <Stack gap="md">
      <Text>
        Здесь будут настройки персонализации, прав доступа и правила предзагрузки контента.
      </Text>
      <PredictionDebugPanel />
    </Stack>
  </PageLayout>
);

export default SettingsPage;
