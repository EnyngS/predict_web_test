import type { CrmTargetId } from './crmData';

export type CrmExperimentStep = {
  id: string;
  text: string;
  targetId: CrmTargetId;
};

export const crmExperimentSteps: CrmExperimentStep[] = [
  { id: '01', text: 'Открой раздел клиентов.', targetId: 'crm.dashboard.clients' },
  { id: '02', text: 'Открой профиль Ивана Петрова.', targetId: 'crm.clients.ivan' },
  { id: '03', text: 'Перейди к заказам Ивана.', targetId: 'crm.client.ivan.orders' },
  { id: '04', text: 'Открой заказ Ивана по оборудованию.', targetId: 'crm.order.ivan-001' },
  { id: '05', text: 'Вернись в профиль Ивана.', targetId: 'crm.client.ivan.profile' },
  { id: '06', text: 'Открой задачи Ивана.', targetId: 'crm.client.ivan.tasks' },
  { id: '07', text: 'Вернись в профиль Ивана.', targetId: 'crm.client.ivan.profile' },
  { id: '08', text: 'Открой историю Ивана.', targetId: 'crm.client.ivan.history' },
  { id: '09', text: 'Вернись в профиль Ивана.', targetId: 'crm.client.ivan.profile' },

  { id: '10', text: 'Открой раздел клиентов.', targetId: 'crm.dashboard.clients' },
  { id: '11', text: 'Открой профиль Марии Соколовой.', targetId: 'crm.clients.maria' },
  { id: '12', text: 'Открой задачи Марии.', targetId: 'crm.client.maria.tasks' },
  { id: '13', text: 'Вернись в профиль Марии.', targetId: 'crm.client.maria.profile' },
  { id: '14', text: 'Перейди к заказам Марии.', targetId: 'crm.client.maria.orders' },
  { id: '15', text: 'Открой заказ Марии.', targetId: 'crm.order.maria-001' },
  { id: '16', text: 'Вернись в профиль Марии.', targetId: 'crm.client.maria.profile' },
  { id: '17', text: 'Открой историю Марии.', targetId: 'crm.client.maria.history' },

  { id: '18', text: 'Открой раздел клиентов.', targetId: 'crm.dashboard.clients' },
  { id: '19', text: 'Открой карточку ООО Альфа.', targetId: 'crm.clients.alfa' },
  { id: '20', text: 'Открой историю обращений ООО Альфа.', targetId: 'crm.client.alfa.history' },
  { id: '21', text: 'Вернись в профиль ООО Альфа.', targetId: 'crm.client.alfa.profile' },
  { id: '22', text: 'Открой документы ООО Альфа.', targetId: 'crm.client.alfa.documents' },
  { id: '23', text: 'Вернись в профиль ООО Альфа.', targetId: 'crm.client.alfa.profile' },
  { id: '24', text: 'Перейди к заказам ООО Альфа.', targetId: 'crm.client.alfa.orders' },
  { id: '25', text: 'Открой заказ ООО Альфа.', targetId: 'crm.order.alfa-001' },

  { id: '26', text: 'Открой раздел клиентов.', targetId: 'crm.dashboard.clients' },
  { id: '27', text: 'Открой карточку ООО Вектор.', targetId: 'crm.clients.vector' },
  { id: '28', text: 'Открой документы ООО Вектор.', targetId: 'crm.client.vector.documents' },
  { id: '29', text: 'Вернись в профиль ООО Вектор.', targetId: 'crm.client.vector.profile' },
  { id: '30', text: 'Перейди к заказам ООО Вектор.', targetId: 'crm.client.vector.orders' },
  { id: '31', text: 'Открой заказ ООО Вектор.', targetId: 'crm.order.vector-001' },

  { id: '32', text: 'Открой раздел клиентов.', targetId: 'crm.dashboard.clients' },
  { id: '33', text: 'Открой профиль Ивана Петрова.', targetId: 'crm.clients.ivan' },
  { id: '34', text: 'Перейди к заказам Ивана.', targetId: 'crm.client.ivan.orders' },
  { id: '35', text: 'Открой сервисный заказ Ивана.', targetId: 'crm.order.ivan-002' },
  { id: '36', text: 'Посмотри отчёт по клиентам.', targetId: 'crm.dashboard.reports' },
];
