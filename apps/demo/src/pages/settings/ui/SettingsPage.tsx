import { Stack, Text } from '@mantine/core';

import { PredictorRuntimePanel } from '../../../features/predictor-runtime/ui/PredictorRuntimePanel';
import { PageLayout } from '../../../shared/ui/PageLayout';

const SettingsPage = () => (
  <PageLayout
    title="Настройки"
    description="Управление runtime predictor, стратегией выбора и метриками приложения."
  >
    <Stack gap="md">
      <Text>
        Здесь собрана рабочая панель predictor. Через неё можно переключать режим
        `mouse/history/hybrid`, сбрасывать сессию и смотреть click, alarm и history
        метрики после работы с каталогом.
      </Text>
      <PredictorRuntimePanel />
    </Stack>
  </PageLayout>
);

export default SettingsPage;
