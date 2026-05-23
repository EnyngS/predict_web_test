import { SimpleGrid } from '@mantine/core';
import {
  IconChartBar,
  IconChecklist,
  IconFileInvoice,
  IconUsers,
} from '@tabler/icons-react';

import { crmOrders, crmTasks } from '../../../shared/demoData/crmData';
import { CrmNavigationCard } from './CrmNavigationCard';
import { CrmPage } from './CrmPage';

const dashboardCards = [
  {
    targetId: 'crm.dashboard.clients',
    to: '/crm/clients',
    title: 'Клиенты',
    description: 'Контакты, статусы и карточки клиентов.',
    meta: '4 клиента',
    icon: IconUsers,
  },
  {
    targetId: 'crm.dashboard.orders',
    to: '/crm/orders',
    title: 'Заказы',
    description: 'Открытые и завершённые сделки по клиентам.',
    meta: `${crmOrders.length} заказов`,
    icon: IconFileInvoice,
  },
  {
    targetId: 'crm.dashboard.tasks',
    to: '/crm/tasks',
    title: 'Задачи',
    description: 'Напоминания менеджера и следующие шаги.',
    meta: `${crmTasks.length} задач`,
    icon: IconChecklist,
  },
  {
    targetId: 'crm.dashboard.reports',
    to: '/crm/reports',
    title: 'Отчёты',
    description: 'Сводка по клиентам, заказам и активности.',
    meta: 'Обновлено сегодня',
    icon: IconChartBar,
  },
] as const;

const CrmDashboardPage = () => (
  <CrmPage
    title="CRM"
    description="Рабочий дашборд менеджера: разделы, клиенты и текущие задачи."
  >
    <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md">
      {dashboardCards.map((card) => (
        <CrmNavigationCard
          key={card.targetId}
          targetId={card.targetId}
          to={card.to}
          title={card.title}
          description={card.description}
          meta={card.meta}
          icon={card.icon}
        />
      ))}
    </SimpleGrid>
  </CrmPage>
);

export default CrmDashboardPage;
