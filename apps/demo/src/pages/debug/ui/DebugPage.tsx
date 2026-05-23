import { Button, Group } from '@mantine/core';
import { IconTargetArrow } from '@tabler/icons-react';
import { Link } from 'react-router-dom';

import PredictorRuntimePanel from '../../../features/predictor-runtime/ui/PredictorRuntimePanel';
import { PageLayout } from '../../../shared/ui/PageLayout';

const DebugPage = () => (
  <PageLayout
    title="Диагностика"
    description="Метрики прогнозов, prefetch и кликов CRM-сценария."
  >
    <Group justify="flex-end">
      <Button
        component={Link}
        to="/debug/targets"
        leftSection={<IconTargetArrow size={16} />}
      >
        Открыть цели
      </Button>
    </Group>

    <PredictorRuntimePanel />
  </PageLayout>
);

export default DebugPage;
