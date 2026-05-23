import { Badge, Card, Group, SimpleGrid, Stack, Text } from '@mantine/core';
import { IconFileText, IconUser } from '@tabler/icons-react';
import { Navigate, useParams } from 'react-router-dom';

import {
  crmClientActionTargetIds,
  getClientDocuments,
  getCrmClient,
} from '../../../shared/demoData/crmData';
import { CrmNavButton } from './CrmNavButton';
import { CrmPage } from './CrmPage';

const CrmDocumentsPage = () => {
  const params = useParams();
  const client = getCrmClient(params.clientId);

  if (!client) {
    return <Navigate to="/crm/clients" replace />;
  }

  const documents = getClientDocuments(client.id);

  return (
    <CrmPage
      title={`Документы: ${client.name}`}
      description="Файлы, договоры и коммерческие материалы клиента."
    >
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
        {documents.map((document) => (
          <Card key={document.id} withBorder radius="md" padding="md">
            <Group justify="space-between" align="flex-start">
              <Group gap="sm" align="flex-start" wrap="nowrap">
                <IconFileText size={22} />
                <Stack gap={4}>
                  <Text fw={700}>{document.title}</Text>
                  <Text size="sm" c="dimmed">
                    Обновлён: {document.updatedAt}
                  </Text>
                </Stack>
              </Group>
              <Badge variant="light">{document.type}</Badge>
            </Group>
          </Card>
        ))}
      </SimpleGrid>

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

export default CrmDocumentsPage;
