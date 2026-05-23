export type CrmClientId = 'ivan' | 'maria' | 'alfa' | 'vector';

export type CrmClient = {
  id: CrmClientId;
  name: string;
  kind: 'person' | 'company';
  status: string;
  segment: string;
  manager: string;
  phone: string;
  email: string;
  city: string;
  lastContact: string;
  nextStep: string;
};

export type CrmOrder = {
  id: string;
  clientId: CrmClientId;
  title: string;
  amount: number;
  status: string;
  date: string;
};

export type CrmTask = {
  id: string;
  clientId: CrmClientId;
  title: string;
  dueDate: string;
  priority: 'Высокий' | 'Средний' | 'Низкий';
};

export type CrmHistoryItem = {
  id: string;
  clientId: CrmClientId;
  date: string;
  channel: string;
  summary: string;
};

export type CrmDocument = {
  id: string;
  clientId: CrmClientId;
  title: string;
  type: string;
  updatedAt: string;
};

export const crmClients: CrmClient[] = [
  {
    id: 'ivan',
    name: 'Иван Петров',
    kind: 'person',
    status: 'Активный',
    segment: 'Розничный клиент',
    manager: 'Анна Лебедева',
    phone: '+7 900 120-44-11',
    email: 'ivan.petrov@example.test',
    city: 'Москва',
    lastContact: 'Сегодня, 10:20',
    nextStep: 'Согласовать условия поставки',
  },
  {
    id: 'maria',
    name: 'Мария Соколова',
    kind: 'person',
    status: 'В работе',
    segment: 'Премиальный клиент',
    manager: 'Олег Миронов',
    phone: '+7 900 310-17-55',
    email: 'maria.sokolova@example.test',
    city: 'Санкт-Петербург',
    lastContact: 'Вчера, 16:45',
    nextStep: 'Подготовить коммерческое предложение',
  },
  {
    id: 'alfa',
    name: 'ООО Альфа',
    kind: 'company',
    status: 'Активный',
    segment: 'Корпоративный клиент',
    manager: 'Анна Лебедева',
    phone: '+7 495 100-50-20',
    email: 'office@alfa.example.test',
    city: 'Казань',
    lastContact: '18 мая, 14:10',
    nextStep: 'Проверить обращение по договору',
  },
  {
    id: 'vector',
    name: 'ООО Вектор',
    kind: 'company',
    status: 'Новый',
    segment: 'Корпоративный клиент',
    manager: 'Олег Миронов',
    phone: '+7 495 700-12-88',
    email: 'hello@vector.example.test',
    city: 'Екатеринбург',
    lastContact: '17 мая, 11:30',
    nextStep: 'Назначить встречу с закупками',
  },
];

export const crmOrders: CrmOrder[] = [
  {
    id: 'ivan-001',
    clientId: 'ivan',
    title: 'Поставка оборудования',
    amount: 184000,
    status: 'Согласование',
    date: '2026-05-20',
  },
  {
    id: 'ivan-002',
    clientId: 'ivan',
    title: 'Сервисный пакет',
    amount: 56000,
    status: 'Оплачен',
    date: '2026-05-12',
  },
  {
    id: 'maria-001',
    clientId: 'maria',
    title: 'Персональный комплект',
    amount: 97000,
    status: 'Новый',
    date: '2026-05-21',
  },
  {
    id: 'alfa-001',
    clientId: 'alfa',
    title: 'Годовой контракт',
    amount: 740000,
    status: 'Исполнение',
    date: '2026-04-29',
  },
  {
    id: 'vector-001',
    clientId: 'vector',
    title: 'Пилотный проект',
    amount: 320000,
    status: 'Черновик',
    date: '2026-05-18',
  },
];

export const crmTasks: CrmTask[] = [
  {
    id: 'task-ivan-1',
    clientId: 'ivan',
    title: 'Уточнить адрес доставки',
    dueDate: 'Сегодня',
    priority: 'Высокий',
  },
  {
    id: 'task-maria-1',
    clientId: 'maria',
    title: 'Отправить КП по персональному комплекту',
    dueDate: 'Сегодня',
    priority: 'Высокий',
  },
  {
    id: 'task-maria-2',
    clientId: 'maria',
    title: 'Запланировать звонок после 15:00',
    dueDate: 'Завтра',
    priority: 'Средний',
  },
  {
    id: 'task-alfa-1',
    clientId: 'alfa',
    title: 'Проверить статус обращения по договору',
    dueDate: 'Сегодня',
    priority: 'Средний',
  },
  {
    id: 'task-vector-1',
    clientId: 'vector',
    title: 'Назначить демонстрацию продукта',
    dueDate: '24 мая',
    priority: 'Низкий',
  },
];

export const crmHistory: CrmHistoryItem[] = [
  {
    id: 'history-ivan-1',
    clientId: 'ivan',
    date: '22 мая',
    channel: 'Звонок',
    summary: 'Обсудили сроки поставки и условия оплаты.',
  },
  {
    id: 'history-maria-1',
    clientId: 'maria',
    date: '21 мая',
    channel: 'Email',
    summary: 'Мария запросила обновлённое предложение.',
  },
  {
    id: 'history-alfa-1',
    clientId: 'alfa',
    date: '20 мая',
    channel: 'Поддержка',
    summary: 'Поступило обращение по пункту договора о SLA.',
  },
  {
    id: 'history-alfa-2',
    clientId: 'alfa',
    date: '18 мая',
    channel: 'Встреча',
    summary: 'Согласовали этапы продления годового контракта.',
  },
  {
    id: 'history-vector-1',
    clientId: 'vector',
    date: '17 мая',
    channel: 'Звонок',
    summary: 'Первичный контакт с отделом закупок.',
  },
];

export const crmDocuments: CrmDocument[] = [
  {
    id: 'doc-ivan-1',
    clientId: 'ivan',
    title: 'Счёт на сервисный пакет',
    type: 'PDF',
    updatedAt: '12 мая',
  },
  {
    id: 'doc-maria-1',
    clientId: 'maria',
    title: 'Коммерческое предложение',
    type: 'DOCX',
    updatedAt: '21 мая',
  },
  {
    id: 'doc-alfa-1',
    clientId: 'alfa',
    title: 'Договор поставки',
    type: 'PDF',
    updatedAt: '29 апреля',
  },
  {
    id: 'doc-vector-1',
    clientId: 'vector',
    title: 'Презентация пилота',
    type: 'PDF',
    updatedAt: '18 мая',
  },
];

export const crmTargetIds = [
  'crm.nav.home',
  'crm.dashboard.clients',
  'crm.dashboard.orders',
  'crm.dashboard.tasks',
  'crm.dashboard.reports',
  'crm.clients.ivan',
  'crm.clients.maria',
  'crm.clients.alfa',
  'crm.clients.vector',
  'crm.client.ivan.profile',
  'crm.client.ivan.orders',
  'crm.client.ivan.tasks',
  'crm.client.ivan.history',
  'crm.client.ivan.documents',
  'crm.client.maria.profile',
  'crm.client.maria.orders',
  'crm.client.maria.tasks',
  'crm.client.maria.history',
  'crm.client.maria.documents',
  'crm.client.alfa.profile',
  'crm.client.alfa.orders',
  'crm.client.alfa.tasks',
  'crm.client.alfa.history',
  'crm.client.alfa.documents',
  'crm.client.vector.profile',
  'crm.client.vector.orders',
  'crm.client.vector.tasks',
  'crm.client.vector.history',
  'crm.client.vector.documents',
  'crm.order.ivan-001',
  'crm.order.ivan-002',
  'crm.order.maria-001',
  'crm.order.alfa-001',
  'crm.order.vector-001',
] as const;

export type CrmTargetId = (typeof crmTargetIds)[number];

export const crmClientListTargetIds: Record<CrmClientId, CrmTargetId> = {
  ivan: 'crm.clients.ivan',
  maria: 'crm.clients.maria',
  alfa: 'crm.clients.alfa',
  vector: 'crm.clients.vector',
};

export const crmClientActionTargetIds: Record<
  CrmClientId,
  {
    profile: CrmTargetId;
    orders: CrmTargetId;
    tasks: CrmTargetId;
    history: CrmTargetId;
    documents: CrmTargetId;
  }
> = {
  ivan: {
    profile: 'crm.client.ivan.profile',
    orders: 'crm.client.ivan.orders',
    tasks: 'crm.client.ivan.tasks',
    history: 'crm.client.ivan.history',
    documents: 'crm.client.ivan.documents',
  },
  maria: {
    profile: 'crm.client.maria.profile',
    orders: 'crm.client.maria.orders',
    tasks: 'crm.client.maria.tasks',
    history: 'crm.client.maria.history',
    documents: 'crm.client.maria.documents',
  },
  alfa: {
    profile: 'crm.client.alfa.profile',
    orders: 'crm.client.alfa.orders',
    tasks: 'crm.client.alfa.tasks',
    history: 'crm.client.alfa.history',
    documents: 'crm.client.alfa.documents',
  },
  vector: {
    profile: 'crm.client.vector.profile',
    orders: 'crm.client.vector.orders',
    tasks: 'crm.client.vector.tasks',
    history: 'crm.client.vector.history',
    documents: 'crm.client.vector.documents',
  },
};

export const crmOrderTargetIds: Record<string, CrmTargetId> = {
  'ivan-001': 'crm.order.ivan-001',
  'ivan-002': 'crm.order.ivan-002',
  'maria-001': 'crm.order.maria-001',
  'alfa-001': 'crm.order.alfa-001',
  'vector-001': 'crm.order.vector-001',
};

export type CrmResource = {
  title: string;
  description: string;
  route: string;
  url: string;
};

const clientActionResources = (client: CrmClient): Partial<Record<CrmTargetId, CrmResource>> =>
  ({
    [`crm.client.${client.id}.profile`]: {
      title: `Профиль: ${client.name}`,
      description: 'Основная карточка клиента с контактами и следующим шагом.',
      route: `/crm/clients/${client.id}`,
      url: `mock://crm/clients/${client.id}`,
    },
    [`crm.client.${client.id}.orders`]: {
      title: `Заказы: ${client.name}`,
      description: 'Список заказов и их текущие статусы.',
      route: `/crm/clients/${client.id}/orders`,
      url: `mock://crm/clients/${client.id}/orders`,
    },
    [`crm.client.${client.id}.tasks`]: {
      title: `Задачи: ${client.name}`,
      description: 'Рабочие напоминания и следующие действия по клиенту.',
      route: `/crm/clients/${client.id}/tasks`,
      url: `mock://crm/clients/${client.id}/tasks`,
    },
    [`crm.client.${client.id}.history`]: {
      title: `История обращений: ${client.name}`,
      description: 'Последние звонки, письма и обращения клиента.',
      route: `/crm/clients/${client.id}/history`,
      url: `mock://crm/clients/${client.id}/history`,
    },
    [`crm.client.${client.id}.documents`]: {
      title: `Документы: ${client.name}`,
      description: 'Договоры, счета и коммерческие предложения.',
      route: `/crm/clients/${client.id}/documents`,
      url: `mock://crm/clients/${client.id}/documents`,
    },
  }) as Partial<Record<CrmTargetId, CrmResource>>;

export const crmResources = {
  'crm.nav.home': {
    title: 'На главную CRM',
    description: 'Возврат на CRM-дашборд.',
    route: '/crm',
    url: 'mock://crm',
  },
  'crm.dashboard.clients': {
    title: 'Клиенты',
    description: 'Раздел со списком клиентов CRM.',
    route: '/crm/clients',
    url: 'mock://crm/clients',
  },
  'crm.dashboard.orders': {
    title: 'Заказы',
    description: 'Общий список заказов по всем клиентам.',
    route: '/crm/orders',
    url: 'mock://crm/orders',
  },
  'crm.dashboard.tasks': {
    title: 'Задачи',
    description: 'Рабочие задачи менеджера по клиентам.',
    route: '/crm/tasks',
    url: 'mock://crm/tasks',
  },
  'crm.dashboard.reports': {
    title: 'Отчёты',
    description: 'Сводный отчёт по клиентам и заказам.',
    route: '/crm/reports',
    url: 'mock://crm/reports',
  },
  'crm.clients.ivan': {
    title: 'Иван Петров',
    description: 'Переход из списка клиентов в профиль Ивана Петрова.',
    route: '/crm/clients/ivan',
    url: 'mock://crm/clients/ivan',
  },
  'crm.clients.maria': {
    title: 'Мария Соколова',
    description: 'Переход из списка клиентов в профиль Марии Соколовой.',
    route: '/crm/clients/maria',
    url: 'mock://crm/clients/maria',
  },
  'crm.clients.alfa': {
    title: 'ООО Альфа',
    description: 'Переход из списка клиентов в карточку ООО Альфа.',
    route: '/crm/clients/alfa',
    url: 'mock://crm/clients/alfa',
  },
  'crm.clients.vector': {
    title: 'ООО Вектор',
    description: 'Переход из списка клиентов в карточку ООО Вектор.',
    route: '/crm/clients/vector',
    url: 'mock://crm/clients/vector',
  },
  ...clientActionResources(crmClients[0]),
  ...clientActionResources(crmClients[1]),
  ...clientActionResources(crmClients[2]),
  ...clientActionResources(crmClients[3]),
  'crm.order.ivan-001': {
    title: 'Заказ Ивана: поставка оборудования',
    description: 'Открытие заказа по поставке оборудования.',
    route: '/crm/clients/ivan/orders',
    url: 'mock://crm/orders/ivan-001',
  },
  'crm.order.ivan-002': {
    title: 'Заказ Ивана: сервисный пакет',
    description: 'Открытие заказа по сервисному пакету.',
    route: '/crm/clients/ivan/orders',
    url: 'mock://crm/orders/ivan-002',
  },
  'crm.order.maria-001': {
    title: 'Заказ Марии: персональный комплект',
    description: 'Открытие заказа по персональному комплекту.',
    route: '/crm/clients/maria/orders',
    url: 'mock://crm/orders/maria-001',
  },
  'crm.order.alfa-001': {
    title: 'Заказ ООО Альфа: годовой контракт',
    description: 'Открытие заказа по годовому контракту.',
    route: '/crm/clients/alfa/orders',
    url: 'mock://crm/orders/alfa-001',
  },
  'crm.order.vector-001': {
    title: 'Заказ ООО Вектор: пилотный проект',
    description: 'Открытие заказа по пилотному проекту.',
    route: '/crm/clients/vector/orders',
    url: 'mock://crm/orders/vector-001',
  },
} as Record<CrmTargetId, CrmResource>;

export const crmScenarioTasks: Array<{
  text: string;
  targetId: CrmTargetId;
}> = [
  {
    text: 'Открой профиль Ивана Петрова.',
    targetId: 'crm.clients.ivan',
  },
  {
    text: 'Перейди к заказам Ивана.',
    targetId: 'crm.client.ivan.orders',
  },
  {
    text: 'Открой задачи Марии Соколовой.',
    targetId: 'crm.client.maria.tasks',
  },
  {
    text: 'Посмотри отчёт по клиентам.',
    targetId: 'crm.dashboard.reports',
  },
  {
    text: 'Открой историю обращений ООО Альфа.',
    targetId: 'crm.client.alfa.history',
  },
];

export const getCrmClient = (clientId: string | undefined) =>
  crmClients.find((client) => client.id === clientId) ?? null;

export const getClientOrders = (clientId: CrmClientId) =>
  crmOrders.filter((order) => order.clientId === clientId);

export const getClientTasks = (clientId: CrmClientId) =>
  crmTasks.filter((task) => task.clientId === clientId);

export const getClientHistory = (clientId: CrmClientId) =>
  crmHistory.filter((item) => item.clientId === clientId);

export const getClientDocuments = (clientId: CrmClientId) =>
  crmDocuments.filter((document) => document.clientId === clientId);

export const getClientName = (clientId: CrmClientId) =>
  getCrmClient(clientId)?.name ?? clientId;

export const formatMoney = (value: number) =>
  new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0,
  }).format(value);
