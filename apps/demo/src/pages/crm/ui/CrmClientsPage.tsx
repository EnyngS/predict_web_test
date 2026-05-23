import { Badge, Group, SimpleGrid, Stack, Text } from '@mantine/core';
import { IconBuilding, IconUser } from '@tabler/icons-react';

import {
  crmClientListTargetIds,
  crmClients,
} from '../../../shared/demoData/crmData';
import { CrmNavigationCard } from './CrmNavigationCard';
import { CrmPage } from './CrmPage';

const CrmClientsPage = () => (
  <CrmPage
    title="Клиенты"
    description="Список клиентов, с которыми работает менеджер."
  >
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
      {crmClients.map((client) => {
        const Icon = client.kind === 'company' ? IconBuilding : IconUser;

        return (
          <CrmNavigationCard
            key={client.id}
            targetId={crmClientListTargetIds[client.id]}
            to={`/crm/clients/${client.id}`}
            title={client.name}
            description={`${client.segment}, ${client.city}`}
            meta={`${client.status} · ${client.lastContact}`}
            icon={Icon}
            buttonLabel="Открыть карточку"
          />
        );
      })}
    </SimpleGrid>

    <Stack gap="xs">
      <Text fw={700}>В работе сегодня</Text>
      <Group gap="xs">
        <Badge variant="light">2 активных клиента</Badge>
        <Badge variant="light" color="orange">
          2 требуют действия
        </Badge>
        <Badge variant="light" color="green">
          5 заказов
        </Badge>
      </Group>
    </Stack>
  </CrmPage>
);

export default CrmClientsPage;
