import type {
  HistoryContextNodeState,
  HistoryPageState,
} from './types';

const CONTEXT_SEPARATOR = '\u001f';
const ROOT_CONTEXT_KEY = '__root__';
const MIN_CONTEXT_VALUE = 0.0001;
const TOP_TARGET_DEBUG_LIMIT = 3;

export { ROOT_CONTEXT_KEY };

export const createContextKey = (context: string[]) =>
  context.length ? context.join(CONTEXT_SEPARATOR) : ROOT_CONTEXT_KEY;

export const parseContextKey = (key: string) =>
  key === ROOT_CONTEXT_KEY ? [] : key.split(CONTEXT_SEPARATOR);

export const createContextNode = (
  depth: number,
  lastObservation: number,
): HistoryContextNodeState => ({
  depth,
  total: 0,
  targets: {},
  lastObservation,
});

export const createEmptyHistoryPageState = (
  maxContextDepth: number,
): HistoryPageState => ({
  observationCount: 0,
  recentTargets: [],
  nodes: {
    [ROOT_CONTEXT_KEY]: createContextNode(0, 0),
  },
  lastTargetId: undefined,
});

export const applyDecayToNode = (
  node: HistoryContextNodeState,
  currentObservation: number,
  decayFactor: number,
) => {
  const delta = Math.max(0, currentObservation - node.lastObservation);
  if (delta <= 0 || decayFactor >= 1) {
    node.lastObservation = currentObservation;
    return node;
  }

  const multiplier = Math.pow(decayFactor, delta);
  if (multiplier >= 1) {
    node.lastObservation = currentObservation;
    return node;
  }

  node.total *= multiplier;
  Object.keys(node.targets).forEach((targetId) => {
    node.targets[targetId] *= multiplier;
    if (node.targets[targetId] < MIN_CONTEXT_VALUE) {
      delete node.targets[targetId];
    }
  });
  node.total = Object.values(node.targets).reduce((sum, value) => sum + value, 0);
  node.lastObservation = currentObservation;
  return node;
};

export const incrementContextTarget = (
  node: HistoryContextNodeState,
  targetId: string,
  currentObservation: number,
) => {
  node.targets[targetId] = (node.targets[targetId] ?? 0) + 1;
  node.total += 1;
  node.lastObservation = currentObservation;
  return node;
};

export const trimNodeTargets = (
  node: HistoryContextNodeState,
  maxTargetsPerContext: number,
) => {
  const entries = Object.entries(node.targets).filter(([, value]) => value >= MIN_CONTEXT_VALUE);
  if (!entries.length) {
    node.targets = {};
    node.total = 0;
    return node;
  }

  entries.sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return a[0].localeCompare(b[0]);
  });

  const limited = maxTargetsPerContext > 0
    ? entries.slice(0, maxTargetsPerContext)
    : entries;

  node.targets = Object.fromEntries(limited);
  node.total = limited.reduce((sum, [, value]) => sum + value, 0);
  return node;
};

export const getNodeTopTargets = (node: HistoryContextNodeState, limit = TOP_TARGET_DEBUG_LIMIT) =>
  Object.entries(node.targets)
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0]);
    })
    .slice(0, limit)
    .map(([id, count]) => ({ id, count }));

export const pruneContextNodes = (params: {
  page: HistoryPageState;
  currentObservation: number;
  decayFactor: number;
  maxStoredContexts: number;
  maxTargetsPerContext: number;
  keepKeys?: Set<string>;
}) => {
  const {
    page,
    currentObservation,
    decayFactor,
    maxStoredContexts,
    maxTargetsPerContext,
    keepKeys,
  } = params;

  Object.entries(page.nodes).forEach(([key, node]) => {
    applyDecayToNode(node, currentObservation, decayFactor);
    trimNodeTargets(node, maxTargetsPerContext);
    if (key !== ROOT_CONTEXT_KEY && node.total < MIN_CONTEXT_VALUE) {
      delete page.nodes[key];
    }
  });

  const nonRootEntries = Object.entries(page.nodes).filter(
    ([key]) => key !== ROOT_CONTEXT_KEY,
  );
  if (nonRootEntries.length <= maxStoredContexts || maxStoredContexts <= 0) {
    return;
  }

  const ranked = nonRootEntries
    .map(([key, node]) => ({
      key,
      score: node.total * (1 + node.depth * 0.2),
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.key.localeCompare(b.key);
    });

  const protectedKeys = new Set<string>([ROOT_CONTEXT_KEY]);
  ranked.slice(0, maxStoredContexts).forEach((entry) => {
    protectedKeys.add(entry.key);
  });
  keepKeys?.forEach((key) => {
    protectedKeys.add(key);
  });

  Object.keys(page.nodes).forEach((key) => {
    if (!protectedKeys.has(key)) {
      delete page.nodes[key];
    }
  });
};
