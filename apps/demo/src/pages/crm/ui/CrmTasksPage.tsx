import { Badge, Card, Group, SimpleGrid, Stack, Text } from '@mantine/core';
import { IconUser } from '@tabler/icons-react';
import { Navigate, useParams } from 'react-router-dom';

import {
  crmClientActionTargetIds,
  crmTasks,
  getClientName,
  getClientTasks,
  getCrmClient,
} from '../../../shared/demoData/crmData';
import { CrmNavButton } from './CrmNavButton';
import { CrmPage } from './CrmPage';

const priorityColor = (priority: string) => {
  if (priority === 'Высокий') return 'red';
  if (priority === 'Средний') return 'orange';
  return 'green';
};

const CrmTasksPage = () => {
  const params = useParams();
  const client = params.clientId ? getCrmClient(params.clientId) : null;

  if (params.clientId && !client) {
    return <Navigate to="/crm/clients" replace />;
  }

  const tasks = client ? getClientTasks(client.id) : crmTasks;

  return (
    <CrmPage
      title={client ? `Задачи: ${client.name}` : 'Задачи'}
      description="Рабочие задачи и следующие действия по клиентам."
    >
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
        {tasks.map((task) => (
          <Card key={task.id} withBorder radius="md" padding="md">
            <Stack gap="sm">
              <Group justify="space-between" align="flex-start">
                <Stack gap={2}>
                  <Text fw={700}>{task.title}</Text>
                  <Text size="sm" c="dimmed">
                    {getClientName(task.clientId)}
                  </Text>
                </Stack>
                <Badge color={priorityColor(task.priority)} variant="light">
                  {task.priority}
                </Badge>
              </Group>
              <Text size="sm" c="dimmed">
                Срок: {task.dueDate}
              </Text>
            </Stack>
          </Card>
        ))}
      </SimpleGrid>

      {!client ? null : (
        <CrmNavButton
          targetId={crmClientActionTargetIds[client.id].profile}
          to={`/crm/clients/${client.id}`}
          variant="default"
          leftSection={<IconUser size={16} />}
        >
          Вернуться в карточку клиента
        </CrmNavButton>
      )}
    </CrmPage>
  );
};

export default CrmTasksPage;
