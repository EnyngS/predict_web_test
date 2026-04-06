import { Stack, Text } from '@mantine/core';

import PredictorRuntimePanel from '../../../features/predictor-runtime/ui/PredictorRuntimePanel';
import { PageLayout } from '../../../shared/ui/PageLayout';

const SettingsPage = () => (
  <PageLayout
    title="Настройки и метрики"
    description="Панель управления предиктором: выбор режима, просмотр сессии, качества предсказаний и вклада мыши и истории."
  >
    <Stack gap="md">
      <Text>
        Здесь собраны рабочие метрики только для сценария каталога. На панели можно переключать
        стратегию предсказания, запускать и завершать сессию, очищать историю и смотреть, как
        меняются уверенность, качество ранних сигналов и вклад history-модели.
      </Text>
      <PredictorRuntimePanel />
    </Stack>
  </PageLayout>
);

export default SettingsPage;
