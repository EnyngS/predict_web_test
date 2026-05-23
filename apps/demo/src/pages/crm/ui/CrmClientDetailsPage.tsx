import {
  Badge,
  Card,
  Divider,
  Group,
  SimpleGrid,
  Stack,
  Text,
} from '@mantine/core';
import {
  IconFileDescription,
  IconHistory,
  IconListCheck,
  IconShoppingCart,
  IconUserCircle,
} from '@tabler/icons-react';
import { Navigate, useParams } from 'react-router-dom';

import {
  crmClientActionTargetIds,
  getCrmClient,
} from '../../../shared/demoData/crmData';
import { CrmNavButton } from './CrmNavButton';
import { CrmPage } from './CrmPage';

const actionIcons = {
  profile: IconUserCircle,
  orders: IconShoppingCart,
  tasks: IconListCheck,
  history: IconHistory,
  documents: IconFileDescription,
} as const;

const CrmClientDetailsPage = () => {
  const params = useParams();
  const client = getCrmClient(params.clientId);

  if (!client) {
    return <Navigate to="/crm/clients" replace />;
  }

  const targetIds = crmClientActionTargetIds[client.id];

  const actions = [
    {
      key: 'profile',
      label: 'Профиль',
      to: `/crm/clients/${client.id}`,
      targetId: targetIds.profile,
    },
    {
      key: 'orders',
      label: 'Заказы',
      to: `/crm/clients/${client.id}/orders`,
      targetId: targetIds.orders,
    },
    {
      key: 'tasks',
      label: 'Задачи',
      to: `/crm/clients/${client.id}/tasks`,
      targetId: targetIds.tasks,
    },
    {
      key: 'history',
      label: 'История обращений',
      to: `/crm/clients/${client.id}/history`,
      targetId: targetIds.history,
    },
    {
      key: 'documents',
      label: 'Документы',
      to: `/crm/clients/${client.id}/documents`,
      targetId: targetIds.documents,
    },
  ] as const;

  return (
    <CrmPage
      title={client.name}
      description="Карточка клиента: контакты, статус и рабочие действия."
    >
      <Card withBorder radius="md" padding="md">
        <Stack gap="md">
          <Group justify="space-between" align="flex-start">
            <Stack gap={4}>
              <Group gap="xs">
                <Text fw={700}>{client.name}</Text>
                <Badge variant="light">{client.status}</Badge>
              </Group>
              <Text size="sm" c="dimmed">
                {client.segment} · {client.city}
              </Text>
            </Stack>
            <Badge color={client.kind === 'company' ? 'grape' : 'blue'} variant="light">
              {client.kind === 'company' ? 'Компания' : 'Клиент'}
            </Badge>
          </Group>

          <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="sm">
            <Stack gap={2}>
              <Text size="xs" c="dimmed">
                Менеджер
              </Text>
              <Text fw={600}>{client.manager}</Text>
            </Stack>
            <Stack gap={2}>
              <Text size="xs" c="dimmed">
                Телефон
              </Text>
              <Text fw={600}>{client.phone}</Text>
            </Stack>
            <Stack gap={2}>
              <Text size="xs" c="dimmed">
                Email
              </Text>
              <Text fw={600}>{client.email}</Text>
            </Stack>
            <Stack gap={2}>
              <Text size="xs" c="dimmed">
                Последний контакт
              </Text>
              <Text fw={600}>{client.lastContact}</Text>
            </Stack>
          </SimpleGrid>

          <Divider />

          <Stack gap={4}>
            <Text size="xs" c="dimmed">
              Следующий шаг
            </Text>
            <Text>{client.nextStep}</Text>
          </Stack>
        </Stack>
      </Card>

      <SimpleGrid cols={{ base: 1, sm: 2, lg: 5 }} spacing="sm">
        {actions.map((action) => {
          const Icon = actionIcons[action.key as keyof typeof actionIcons];

          return (
            <CrmNavButton
              key={action.targetId}
              targetId={action.targetId}
              to={action.to}
              leftSection={<Icon size={16} />}
              variant={action.key === 'profile' ? 'default' : 'light'}
              fullWidth
            >
              {action.label}
            </CrmNavButton>
          );
        })}
      </SimpleGrid>
    </CrmPage>
  );
};

export default CrmClientDetailsPage;
