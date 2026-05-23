import { Card, SimpleGrid, Stack, Text } from '@mantine/core';

import {
  crmClients,
  crmOrders,
  crmTasks,
  formatMoney,
} from '../../../shared/demoData/crmData';
import { CrmPage } from './CrmPage';

const totalRevenue = crmOrders.reduce((sum, order) => sum + order.amount, 0);
const activeClients = crmClients.filter((client) => client.status === 'Активный');
const openOrders = crmOrders.filter((order) => order.status !== 'Оплачен');
const todayTasks = crmTasks.filter((task) => task.dueDate === 'Сегодня');

const reportCards = [
  {
    label: 'Клиенты',
    value: String(crmClients.length),
    hint: `${activeClients.length} активных`,
  },
  {
    label: 'Заказы',
    value: String(crmOrders.length),
    hint: `${openOrders.length} требуют внимания`,
  },
  {
    label: 'Выручка в работе',
    value: formatMoney(totalRevenue),
    hint: 'По текущим заказам',
  },
  {
    label: 'Задачи сегодня',
    value: String(todayTasks.length),
    hint: 'Нужно обработать до конца дня',
  },
];

const CrmReportsPage = () => (
  <CrmPage
    title="Отчёты"
    description="Краткая управленческая сводка по клиентской базе."
  >
    <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md">
      {reportCards.map((card) => (
        <Card key={card.label} withBorder radius="md" padding="md">
          <Stack gap={4}>
            <Text size="sm" c="dimmed">
              {card.label}
            </Text>
            <Text fw={800} size="xl">
              {card.value}
            </Text>
            <Text size="sm" c="dimmed">
              {card.hint}
            </Text>
          </Stack>
        </Card>
      ))}
    </SimpleGrid>

    <Card withBorder radius="md" padding="md">
      <Stack gap="xs">
        <Text fw={700}>Клиентский фокус</Text>
        <Text size="sm" c="dimmed">
          Сегодня менеджеру стоит закрыть задачи по Ивану Петрову и Марии Соколовой,
          а также проверить обращение ООО Альфа по договору.
        </Text>
      </Stack>
    </Card>
  </CrmPage>
);

export default CrmReportsPage;
