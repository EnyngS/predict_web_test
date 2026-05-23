import { useCallback, useMemo, useState } from 'react';
import {
  Badge,
  Card,
  Group,
  SimpleGrid,
  Stack,
  Text,
} from '@mantine/core';
import { IconEye, IconUser } from '@tabler/icons-react';
import { Navigate, useParams } from 'react-router-dom';

import {
  crmClientActionTargetIds,
  crmOrderTargetIds,
  crmOrders,
  formatMoney,
  getClientName,
  getClientOrders,
  getCrmClient,
  type CrmOrder,
} from '../../../shared/demoData/crmData';
import { CrmNavButton } from './CrmNavButton';
import { CrmPage } from './CrmPage';
import { CrmTargetButton } from './CrmTargetButton';

const OrderOpenButton = ({
  order,
  onOpen,
}: {
  order: CrmOrder;
  onOpen: (order: CrmOrder) => void;
}) => {
  const handleComplete = useCallback(() => {
    onOpen(order);
  }, [onOpen, order]);

  return (
    <CrmTargetButton
      targetId={crmOrderTargetIds[order.id]}
      onComplete={handleComplete}
      leftSection={<IconEye size={16} />}
      variant="light"
      fullWidth
    >
      Открыть заказ
    </CrmTargetButton>
  );
};

const CrmOrdersPage = () => {
  const params = useParams();
  const client = params.clientId ? getCrmClient(params.clientId) : null;
  const [selectedOrder, setSelectedOrder] = useState<CrmOrder | null>(null);

  if (params.clientId && !client) {
    return <Navigate to="/crm/clients" replace />;
  }

  const orders = useMemo(
    () => (client ? getClientOrders(client.id) : crmOrders),
    [client],
  );

  const title = client ? `Заказы: ${client.name}` : 'Заказы';
  const description = client
    ? 'Заказы выбранного клиента и быстрый просмотр деталей.'
    : 'Все заказы CRM по клиентам.';

  return (
    <CrmPage title={title} description={description}>
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
        {orders.map((order) => (
          <Card key={order.id} withBorder radius="md" padding="md">
            <Stack gap="sm" h="100%">
              <Group justify="space-between" align="flex-start">
                <Stack gap={2}>
                  <Text fw={700}>{order.title}</Text>
                  <Text size="sm" c="dimmed">
                    {client ? order.id : getClientName(order.clientId)}
                  </Text>
                </Stack>
                <Badge variant="light">{order.status}</Badge>
              </Group>

              <SimpleGrid cols={2} spacing="xs">
                <Stack gap={2}>
                  <Text size="xs" c="dimmed">
                    Сумма
                  </Text>
                  <Text fw={600}>{formatMoney(order.amount)}</Text>
                </Stack>
                <Stack gap={2}>
                  <Text size="xs" c="dimmed">
                    Дата
                  </Text>
                  <Text fw={600}>{order.date}</Text>
                </Stack>
              </SimpleGrid>

              <OrderOpenButton order={order} onOpen={setSelectedOrder} />
            </Stack>
          </Card>
        ))}
      </SimpleGrid>

      {selectedOrder ? (
        <Card withBorder radius="md" padding="md">
          <Stack gap="xs">
            <Group justify="space-between">
              <Text fw={700}>Открыт заказ {selectedOrder.id}</Text>
              <Badge>{selectedOrder.status}</Badge>
            </Group>
            <Text>{selectedOrder.title}</Text>
            <Text size="sm" c="dimmed">
              Клиент: {getClientName(selectedOrder.clientId)} · Сумма:{' '}
              {formatMoney(selectedOrder.amount)}
            </Text>
          </Stack>
        </Card>
      ) : null}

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

export default CrmOrdersPage;
