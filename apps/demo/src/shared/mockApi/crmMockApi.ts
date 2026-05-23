import {
  crmClients,
  crmDocuments,
  crmHistory,
  crmOrders,
  crmResources,
  crmTasks,
  formatMoney,
  type CrmTargetId,
} from '../demoData/crmData';

export type CrmMockApiResult = {
  targetId: CrmTargetId;
  url: string;
  ok: boolean;
  statusCode: number;
  durationMs: number;
  baselineWaitMs: number;
  actualWaitMs: number;
  sizeBytes: number;
  summary: string;
  completedAt: number;
  fromPrefetch: boolean;
};

type CachedPrefetch = {
  targetId: CrmTargetId;
  promise: Promise<CrmMockApiResult>;
};

const prefetchCache = new Map<CrmTargetId, CachedPrefetch>();

const sleep = (delayMs: number) =>
  new Promise<void>((resolve) => {
    globalThis.setTimeout(resolve, delayMs);
  });

const hashTarget = (value: string) =>
  [...value].reduce((acc, char) => (acc * 31 + char.charCodeAt(0)) % 9973, 17);

const getBaselineDelay = (targetId: CrmTargetId) => 300 + (hashTarget(targetId) % 301);

const getCacheHitDelay = (targetId: CrmTargetId) =>
  50 + (hashTarget(`${targetId}:hit`) % 51);

const nowMs = () => globalThis.performance?.now() ?? Date.now();

const resolvePayloadSummary = (targetId: CrmTargetId) => {
  if (targetId === 'crm.dashboard.clients') {
    return `${crmClients.length} клиента`;
  }

  if (targetId === 'crm.dashboard.orders') {
    return `${crmOrders.length} заказов на ${formatMoney(
      crmOrders.reduce((sum, order) => sum + order.amount, 0),
    )}`;
  }

  if (targetId === 'crm.dashboard.tasks') {
    return `${crmTasks.length} задач`;
  }

  if (targetId === 'crm.dashboard.reports') {
    return `отчёт: ${crmClients.length} клиента, ${crmOrders.length} заказов`;
  }

  if (targetId.startsWith('crm.clients.')) {
    const clientId = targetId.replace('crm.clients.', '');
    const client = crmClients.find((item) => item.id === clientId);
    return client ? client.name : crmResources[targetId].title;
  }

  if (targetId.includes('.orders')) {
    const clientId = targetId.split('.')[2];
    const orders = crmOrders.filter((order) => order.clientId === clientId);
    return `${orders.length} заказов`;
  }

  if (targetId.includes('.tasks')) {
    const clientId = targetId.split('.')[2];
    const tasks = crmTasks.filter((task) => task.clientId === clientId);
    return `${tasks.length} задач`;
  }

  if (targetId.includes('.history')) {
    const clientId = targetId.split('.')[2];
    const history = crmHistory.filter((item) => item.clientId === clientId);
    return `${history.length} обращений`;
  }

  if (targetId.includes('.documents')) {
    const clientId = targetId.split('.')[2];
    const documents = crmDocuments.filter((document) => document.clientId === clientId);
    return `${documents.length} документов`;
  }

  if (targetId.startsWith('crm.order.')) {
    const orderId = targetId.replace('crm.order.', '');
    const order = crmOrders.find((item) => item.id === orderId);
    return order ? `${order.title}, ${formatMoney(order.amount)}` : crmResources[targetId].title;
  }

  return crmResources[targetId].title;
};

const createResult = ({
  targetId,
  durationMs,
  baselineWaitMs,
  actualWaitMs,
  fromPrefetch,
}: {
  targetId: CrmTargetId;
  durationMs: number;
  baselineWaitMs: number;
  actualWaitMs: number;
  fromPrefetch: boolean;
}): CrmMockApiResult => {
  const resource = crmResources[targetId];
  const summary = resolvePayloadSummary(targetId);

  return {
    targetId,
    url: resource.url,
    ok: true,
    statusCode: 200,
    durationMs,
    baselineWaitMs,
    actualWaitMs,
    sizeBytes: summary.length * 16,
    summary,
    completedAt: Date.now(),
    fromPrefetch,
  };
};

const requestResource = async (
  targetId: CrmTargetId,
  fromPrefetch: boolean,
): Promise<CrmMockApiResult> => {
  const startedAt = nowMs();
  const delayMs = getBaselineDelay(targetId);

  await sleep(delayMs);

  const durationMs = Math.max(0, Math.round(nowMs() - startedAt));

  return createResult({
    targetId,
    durationMs,
    baselineWaitMs: delayMs,
    actualWaitMs: durationMs,
    fromPrefetch,
  });
};

export const prefetchCrmTarget = (targetId: CrmTargetId) => {
  const cached = prefetchCache.get(targetId);
  if (cached) {
    return cached.promise;
  }

  const promise = requestResource(targetId, true);
  prefetchCache.set(targetId, { targetId, promise });

  return promise;
};

export const loadCrmTarget = async (targetId: CrmTargetId) => {
  const startedAt = nowMs();
  const cached = prefetchCache.get(targetId);

  if (!cached) {
    return requestResource(targetId, false);
  }

  const prefetchedResult = await cached.promise;
  const hydrationDelayMs = getCacheHitDelay(targetId);
  await sleep(hydrationDelayMs);
  prefetchCache.delete(targetId);

  const actualWaitMs = Math.max(0, Math.round(nowMs() - startedAt));

  return createResult({
    targetId,
    durationMs: prefetchedResult.durationMs,
    baselineWaitMs: prefetchedResult.baselineWaitMs,
    actualWaitMs,
    fromPrefetch: true,
  });
};

export const clearCrmMockCache = () => {
  prefetchCache.clear();
};
