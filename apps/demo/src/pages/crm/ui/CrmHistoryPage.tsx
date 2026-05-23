import { Badge, Card, Group, Stack, Text } from '@mantine/core';
import { IconUser } from '@tabler/icons-react';
import { Navigate, useParams } from 'react-router-dom';

import {
  crmClientActionTargetIds,
  getClientHistory,
  getCrmClient,
} from '../../../shared/demoData/crmData';
import { CrmNavButton } from './CrmNavButton';
import { CrmPage } from './CrmPage';

const CrmHistoryPage = () => {
  const params = useParams();
  const client = getCrmClient(params.clientId);

  if (!client) {
    return <Navigate to="/crm/clients" replace />;
  }

  const history = getClientHistory(client.id);

  return (
    <CrmPage
      title={`История обращений: ${client.name}`}
      description="Последние коммуникации и обращения клиента."
    >
      <Stack gap="sm">
        {history.map((item) => (
          <Card key={item.id} withBorder radius="md" padding="md">
            <Group justify="space-between" align="flex-start">
              <Stack gap={4}>
                <Text fw={700}>{item.summary}</Text>
                <Text size="sm" c="dimmed">
                  {item.date}
                </Text>
              </Stack>
              <Badge variant="light">{item.channel}</Badge>
            </Group>
          </Card>
        ))}
      </Stack>

      <CrmNavButton
        targetId={crmClientActionTargetIds[client.id].profile}
        to={`/crm/clients/${client.id}`}
        variant="default"
        leftSection={<IconUser size={16} />}
      >
        Вернуться в карточку клиента
      </CrmNavButton>
    </CrmPage>
  );
};

export default CrmHistoryPage;
