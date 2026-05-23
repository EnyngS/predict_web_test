import type { CrmTargetId } from './crmData';

export type CrmExperimentStep = {
  id: string;
  text: string;
  targetId: CrmTargetId;
};

export type CrmExperimentScenario = {
  id: string;
  title: string;
  steps: CrmExperimentStep[];
};

export type CrmExperimentRunStep = CrmExperimentStep & {
  scenarioId: string;
  scenarioTitle: string;
  scenarioStepIndex: number;
  scenarioStepCount: number;
};

export const crmExperimentScenarios: CrmExperimentScenario[] = [
  {
    id: 'ivan-workflow',
    title: 'Иван: профиль, заказы и обращения',
    steps: [
      { id: 'ivan-01', text: 'Открой раздел клиентов.', targetId: 'crm.dashboard.clients' },
      { id: 'ivan-02', text: 'Открой профиль Ивана Петрова.', targetId: 'crm.clients.ivan' },
      { id: 'ivan-03', text: 'Перейди к заказам Ивана.', targetId: 'crm.client.ivan.orders' },
      { id: 'ivan-04', text: 'Открой заказ Ивана по оборудованию.', targetId: 'crm.order.ivan-001' },
      { id: 'ivan-05', text: 'Вернись в профиль Ивана.', targetId: 'crm.client.ivan.profile' },
      { id: 'ivan-06', text: 'Открой задачи Ивана.', targetId: 'crm.client.ivan.tasks' },
      { id: 'ivan-07', text: 'Вернись в профиль Ивана.', targetId: 'crm.client.ivan.profile' },
      { id: 'ivan-08', text: 'Открой историю Ивана.', targetId: 'crm.client.ivan.history' },
      { id: 'ivan-09', text: 'Вернись на главную CRM.', targetId: 'crm.nav.home' },
    ],
  },
  {
    id: 'maria-workflow',
    title: 'Мария: задачи, заказ и история',
    steps: [
      { id: 'maria-01', text: 'Открой раздел клиентов.', targetId: 'crm.dashboard.clients' },
      { id: 'maria-02', text: 'Открой профиль Марии Соколовой.', targetId: 'crm.clients.maria' },
      { id: 'maria-03', text: 'Открой задачи Марии.', targetId: 'crm.client.maria.tasks' },
      { id: 'maria-04', text: 'Вернись в профиль Марии.', targetId: 'crm.client.maria.profile' },
      { id: 'maria-05', text: 'Перейди к заказам Марии.', targetId: 'crm.client.maria.orders' },
      { id: 'maria-06', text: 'Открой заказ Марии.', targetId: 'crm.order.maria-001' },
      { id: 'maria-07', text: 'Вернись в профиль Марии.', targetId: 'crm.client.maria.profile' },
      { id: 'maria-08', text: 'Открой историю Марии.', targetId: 'crm.client.maria.history' },
      { id: 'maria-09', text: 'Вернись на главную CRM.', targetId: 'crm.nav.home' },
    ],
  },
  {
    id: 'alfa-workflow',
    title: 'ООО Альфа: обращения, документы и заказ',
    steps: [
      { id: 'alfa-01', text: 'Открой раздел клиентов.', targetId: 'crm.dashboard.clients' },
      { id: 'alfa-02', text: 'Открой карточку ООО Альфа.', targetId: 'crm.clients.alfa' },
      { id: 'alfa-03', text: 'Открой историю обращений ООО Альфа.', targetId: 'crm.client.alfa.history' },
      { id: 'alfa-04', text: 'Вернись в профиль ООО Альфа.', targetId: 'crm.client.alfa.profile' },
      { id: 'alfa-05', text: 'Открой документы ООО Альфа.', targetId: 'crm.client.alfa.documents' },
      { id: 'alfa-06', text: 'Вернись в профиль ООО Альфа.', targetId: 'crm.client.alfa.profile' },
      { id: 'alfa-07', text: 'Перейди к заказам ООО Альфа.', targetId: 'crm.client.alfa.orders' },
      { id: 'alfa-08', text: 'Открой заказ ООО Альфа.', targetId: 'crm.order.alfa-001' },
      { id: 'alfa-09', text: 'Вернись на главную CRM.', targetId: 'crm.nav.home' },
    ],
  },
  {
    id: 'vector-workflow',
    title: 'ООО Вектор: документы, заказ и история',
    steps: [
      { id: 'vector-01', text: 'Открой раздел клиентов.', targetId: 'crm.dashboard.clients' },
      { id: 'vector-02', text: 'Открой карточку ООО Вектор.', targetId: 'crm.clients.vector' },
      { id: 'vector-03', text: 'Открой документы ООО Вектор.', targetId: 'crm.client.vector.documents' },
      { id: 'vector-04', text: 'Вернись в профиль ООО Вектор.', targetId: 'crm.client.vector.profile' },
      { id: 'vector-05', text: 'Перейди к заказам ООО Вектор.', targetId: 'crm.client.vector.orders' },
      { id: 'vector-06', text: 'Открой заказ ООО Вектор.', targetId: 'crm.order.vector-001' },
      { id: 'vector-07', text: 'Вернись в профиль ООО Вектор.', targetId: 'crm.client.vector.profile' },
      { id: 'vector-08', text: 'Открой историю ООО Вектор.', targetId: 'crm.client.vector.history' },
      { id: 'vector-09', text: 'Вернись на главную CRM.', targetId: 'crm.nav.home' },
    ],
  },
  {
    id: 'report-workflow',
    title: 'Отчётный сценарий',
    steps: [
      { id: 'report-01', text: 'Открой раздел клиентов.', targetId: 'crm.dashboard.clients' },
      { id: 'report-02', text: 'Открой профиль Ивана Петрова.', targetId: 'crm.clients.ivan' },
      { id: 'report-03', text: 'Перейди к заказам Ивана.', targetId: 'crm.client.ivan.orders' },
      { id: 'report-04', text: 'Открой сервисный заказ Ивана.', targetId: 'crm.order.ivan-002' },
      { id: 'report-05', text: 'Вернись в профиль Ивана.', targetId: 'crm.client.ivan.profile' },
      { id: 'report-06', text: 'Вернись на главную CRM.', targetId: 'crm.nav.home' },
      { id: 'report-07', text: 'Посмотри отчёт по клиентам.', targetId: 'crm.dashboard.reports' },
      { id: 'report-08', text: 'Вернись на главную CRM.', targetId: 'crm.nav.home' },
    ],
  },
  {
    id: 'maria-documents-workflow',
    title: 'Мария: документы и повторная проверка задач',
    steps: [
      { id: 'maria-docs-01', text: 'Открой раздел клиентов.', targetId: 'crm.dashboard.clients' },
      { id: 'maria-docs-02', text: 'Открой профиль Марии Соколовой.', targetId: 'crm.clients.maria' },
      { id: 'maria-docs-03', text: 'Открой документы Марии.', targetId: 'crm.client.maria.documents' },
      { id: 'maria-docs-04', text: 'Вернись в профиль Марии.', targetId: 'crm.client.maria.profile' },
      { id: 'maria-docs-05', text: 'Открой задачи Марии.', targetId: 'crm.client.maria.tasks' },
      { id: 'maria-docs-06', text: 'Вернись в профиль Марии.', targetId: 'crm.client.maria.profile' },
      { id: 'maria-docs-07', text: 'Открой историю Марии.', targetId: 'crm.client.maria.history' },
      { id: 'maria-docs-08', text: 'Вернись на главную CRM.', targetId: 'crm.nav.home' },
    ],
  },
];

export const buildExperimentSteps = (
  scenarios: CrmExperimentScenario[] = crmExperimentScenarios,
): CrmExperimentRunStep[] =>
  scenarios.flatMap((scenario) =>
    scenario.steps.map((step, index) => ({
      ...step,
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      scenarioStepIndex: index + 1,
      scenarioStepCount: scenario.steps.length,
    })),
  );

const shuffleArray = <T,>(items: T[]) => {
  const result = [...items];

  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }

  return result;
};

export const buildShuffledExperimentSteps = (
  scenarios: CrmExperimentScenario[] = crmExperimentScenarios,
) => buildExperimentSteps(shuffleArray(scenarios));

export const buildWarmupTargetIds = (
  scenarios: CrmExperimentScenario[] = crmExperimentScenarios,
  repeats = 3,
): CrmTargetId[] => {
  const result: CrmTargetId[] = [];
  const normalizedRepeats = Math.max(0, Math.floor(repeats));

  for (let index = 0; index < normalizedRepeats; index += 1) {
    const shuffledScenarios = shuffleArray(scenarios);

    shuffledScenarios.forEach((scenario) => {
      result.push(...scenario.steps.map((step) => step.targetId));
    });
  }

  return result;
};
