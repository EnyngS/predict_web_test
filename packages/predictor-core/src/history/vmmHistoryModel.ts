import { hasPositiveScores, normalizeScores, rankCandidates } from '../_shared/scoring';
import type { KeyValueStorage } from '../storage';
import {
  applyDecayToNode,
  createContextKey,
  createContextNode,
  createEmptyHistoryPageState,
  getNodeTopTargets,
  pruneContextNodes,
  ROOT_CONTEXT_KEY,
  trimNodeTargets,
} from './contextTree';
import type {
  HistoryContextNodeState,
  HistoryModelConfig,
  HistoryModelDebugSnapshot,
  HistoryPageState,
  HistoryScoreResult,
  LegacyHistoryPageState,
  LegacyHistoryState,
  PersistedVmmHistoryState,
  VmmHistoryModelOptions,
} from './types';

const DEFAULT_CONTEXT_WEIGHTS = [1, 1.35, 1.7];
const DEFAULT_CONFIG: HistoryModelConfig = {
  maxContextDepth: 3,
  contextWeights: DEFAULT_CONTEXT_WEIGHTS,
  minCountForContext: 2,
  smoothingAlpha: 0.5,
  decayFactor: 0.995,
  maxStoredContexts: 500,
  maxTargetsPerContext: 50,
  warmupMinObservations: 12,
  hybridHistoryWeightMax: 0.3,
};

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));

const sumValues = (values: Record<string, number>) =>
  Object.values(values).reduce((sum, value) => sum + value, 0);

const resolveConfig = (options?: VmmHistoryModelOptions): HistoryModelConfig => {
  const maxContextDepth = Math.max(
    1,
    Math.floor(options?.maxContextDepth ?? DEFAULT_CONFIG.maxContextDepth),
  );
  const contextWeights = Array.from({ length: maxContextDepth }, (_, index) => {
    const configured = options?.contextWeights?.[index];
    if (typeof configured === 'number' && configured > 0) {
      return configured;
    }
    return DEFAULT_CONTEXT_WEIGHTS[index] ?? 1 + index * 0.35;
  });

  return {
    maxContextDepth,
    contextWeights,
    minCountForContext: Math.max(
      1,
      options?.minCountForContext ?? DEFAULT_CONFIG.minCountForContext,
    ),
    smoothingAlpha: Math.max(
      0,
      options?.smoothingAlpha ?? DEFAULT_CONFIG.smoothingAlpha,
    ),
    decayFactor: clamp(
      options?.decayFactor ?? options?.decay ?? DEFAULT_CONFIG.decayFactor,
      0.9,
      1,
    ),
    maxStoredContexts: Math.max(
      maxContextDepth,
      Math.floor(options?.maxStoredContexts ?? DEFAULT_CONFIG.maxStoredContexts),
    ),
    maxTargetsPerContext: Math.max(
      1,
      Math.floor(
        options?.maxTargetsPerContext ?? options?.maxTargets ?? DEFAULT_CONFIG.maxTargetsPerContext,
      ),
    ),
    warmupMinObservations: Math.max(
      1,
      Math.floor(options?.warmupMinObservations ?? DEFAULT_CONFIG.warmupMinObservations),
    ),
    hybridHistoryWeightMax: clamp(
      options?.hybridHistoryWeightMax ?? DEFAULT_CONFIG.hybridHistoryWeightMax,
      0,
      1,
    ),
  };
};

const createEmptyState = (
  now: () => number,
  config: HistoryModelConfig,
): PersistedVmmHistoryState => ({
  version: 2,
  updatedAt: now(),
  config,
  pages: {},
});

const isLegacyState = (value: unknown): value is LegacyHistoryState => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<LegacyHistoryState>;
  return candidate.version === 1 && typeof candidate.pages === 'object';
};

const isPersistedState = (value: unknown): value is PersistedVmmHistoryState => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<PersistedVmmHistoryState>;
  return candidate.version === 2 && typeof candidate.pages === 'object';
};

const toNodeFromCounts = (
  depth: number,
  lastObservation: number,
  targets: Record<string, number>,
): HistoryContextNodeState => ({
  depth,
  total: sumValues(targets),
  targets: { ...targets },
  lastObservation,
});

const migrateLegacyPage = (
  page: LegacyHistoryPageState,
  config: HistoryModelConfig,
): HistoryPageState => {
  const observationCount = Math.max(0, sumValues(page.clicks));
  const nodes: Record<string, HistoryContextNodeState> = {
    [ROOT_CONTEXT_KEY]: toNodeFromCounts(0, observationCount, page.clicks),
  };

  Object.entries(page.transitions).forEach(([fromTargetId, targets]) => {
    const key = createContextKey([fromTargetId]);
    nodes[key] = toNodeFromCounts(1, observationCount, targets);
  });

  return {
    observationCount,
    lastTargetId: page.lastTargetId,
    recentTargets: page.lastTargetId ? [page.lastTargetId].slice(-config.maxContextDepth) : [],
    nodes,
  };
};

const migrateLegacyState = (
  state: LegacyHistoryState,
  now: () => number,
  config: HistoryModelConfig,
): PersistedVmmHistoryState => ({
  version: 2,
  updatedAt: typeof state.updatedAt === 'number' ? state.updatedAt : now(),
  config,
  pages: Object.fromEntries(
    Object.entries(state.pages).map(([pageKey, page]) => [
      pageKey,
      migrateLegacyPage(page, config),
    ]),
  ),
});

const computeWarmupWeight = (
  observationCount: number,
  config: HistoryModelConfig,
) => {
  const progress = clamp(observationCount / config.warmupMinObservations);
  return config.hybridHistoryWeightMax * progress * progress;
};

const computeReliability = (support: number, config: HistoryModelConfig) =>
  clamp(support / (support + config.minCountForContext));

const computeConfidence = (scores: Record<string, number>, support: number) => {
  const ranked = Object.entries(scores)
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.id.localeCompare(b.id);
    });

  const top1 = ranked[0]?.score ?? 0;
  const top2 = ranked[1]?.score ?? 0;
  if (top1 <= 0) return null;

  const margin = clamp(top1 - top2);
  const supportFactor = clamp(support / (support + 4));
  return clamp((0.55 * top1 + 0.45 * margin) * (0.25 + 0.75 * supportFactor));
};

export class VmmHistoryModel {
  private state: PersistedVmmHistoryState;
  private readonly storageKey: string;
  private readonly pageKey: string;
  private readonly storage?: KeyValueStorage;
  private readonly now: () => number;
  private readonly config: HistoryModelConfig;

  constructor(storageKey: string, pageKey: string, options?: VmmHistoryModelOptions) {
    this.storageKey = storageKey;
    this.pageKey = pageKey;
    this.storage = options?.storage;
    this.now = options?.now ?? Date.now;
    this.config = resolveConfig(options);
    this.state = createEmptyState(this.now, this.config);
  }

  async load(): Promise<void> {
    if (!this.storage) {
      this.state = createEmptyState(this.now, this.config);
      return;
    }

    try {
      const raw = await this.storage.getItem(this.storageKey);
      if (!raw) {
        this.state = createEmptyState(this.now, this.config);
        return;
      }

      const parsed = JSON.parse(raw) as unknown;
      if (isPersistedState(parsed)) {
        this.state = {
          version: 2,
          updatedAt:
            typeof parsed.updatedAt === 'number' ? parsed.updatedAt : this.now(),
          config: this.config,
          pages: parsed.pages ?? {},
        };
        return;
      }

      if (isLegacyState(parsed)) {
        this.state = migrateLegacyState(parsed, this.now, this.config);
        return;
      }

      this.state = createEmptyState(this.now, this.config);
    } catch (error) {
      console.warn('Failed to load VMM history model', error);
      this.state = createEmptyState(this.now, this.config);
    }
  }

  async save(): Promise<void> {
    if (!this.storage) return;

    try {
      await this.storage.setItem(this.storageKey, JSON.stringify(this.serialize()));
    } catch (error) {
      console.warn('Failed to save VMM history model', error);
    }
  }

  async reset(): Promise<void> {
    this.state = createEmptyState(this.now, this.config);

    if (!this.storage) return;

    try {
      await this.storage.removeItem(this.storageKey);
    } catch (error) {
      console.warn('Failed to reset VMM history model', error);
    }
  }

  recordClick(targetId: string): void {
    const page = this.ensurePage();
    const nextObservation = page.observationCount + 1;
    const touchedKeys = new Set<string>([ROOT_CONTEXT_KEY]);

    const root = this.ensureNode(page, [], nextObservation);
    applyDecayToNode(root, nextObservation, this.config.decayFactor);
    trimNodeTargets(root, this.config.maxTargetsPerContext);
    this.incrementNode(root, targetId, nextObservation);

    const recentContext = page.recentTargets.slice(-this.config.maxContextDepth);
    for (let depth = 1; depth <= Math.min(this.config.maxContextDepth, recentContext.length); depth += 1) {
      const context = recentContext.slice(-depth);
      const node = this.ensureNode(page, context, nextObservation);
      const key = createContextKey(context);
      touchedKeys.add(key);
      applyDecayToNode(node, nextObservation, this.config.decayFactor);
      trimNodeTargets(node, this.config.maxTargetsPerContext);
      this.incrementNode(node, targetId, nextObservation);
    }

    page.observationCount = nextObservation;
    page.lastTargetId = targetId;
    page.recentTargets = [...recentContext, targetId].slice(-this.config.maxContextDepth);
    this.state.updatedAt = this.now();

    pruneContextNodes({
      page,
      currentObservation: nextObservation,
      decayFactor: this.config.decayFactor,
      maxStoredContexts: this.config.maxStoredContexts,
      maxTargetsPerContext: this.config.maxTargetsPerContext,
      keepKeys: touchedKeys,
    });
  }

  scoreCandidates(candidateIds: string[]): HistoryScoreResult {
    const page = this.ensurePage();
    const observationCount = page.observationCount;
    const recentContext = page.recentTargets.slice(-this.config.maxContextDepth);
    const nodeCount = Object.keys(page.nodes).length;
    const warmupWeight = computeWarmupWeight(observationCount, this.config);
    const rootNode = this.ensureNode(page, [], observationCount);
    const vocabSize = Object.keys(rootNode.targets).length;

    const emptyScores = Object.fromEntries(candidateIds.map((id) => [id, 0]));
    if (!candidateIds.length || observationCount <= 0) {
      return {
        scores: emptyScores,
        predictedTargetId: null,
        confidence: null,
        depthUsed: 0,
        effectiveDepth: 0,
        support: 0,
        observationCount,
        warmupWeight,
        debug: {
          recentContext,
          lastTargetId: page.lastTargetId ?? null,
          depthUsed: 0,
          effectiveDepth: 0,
          support: 0,
          observationCount,
          nodeCount,
          vocabSize,
          warmupWeight,
          top: [],
          contexts: [],
        },
      };
    }

    const currentObservation = page.observationCount;
    const root = this.ensureNode(page, [], currentObservation);
    applyDecayToNode(root, currentObservation, this.config.decayFactor);
    trimNodeTargets(root, this.config.maxTargetsPerContext);

    const fallbackDistribution = this.computeDistribution(candidateIds, root, null);
    const aggregateScores: Record<string, number> = {};
    candidateIds.forEach((id) => {
      aggregateScores[id] = root.total > 0 ? fallbackDistribution[id] : 0;
    });

    let previousDistribution = fallbackDistribution;
    let depthUsed = 0;
    let effectiveDepth = 0;
    let support = 0;
    const contextsDebug: HistoryScoreResult['debug']['contexts'] = [];

    for (let depth = 1; depth <= Math.min(this.config.maxContextDepth, recentContext.length); depth += 1) {
      const context = recentContext.slice(-depth);
      const key = createContextKey(context);
      const node = page.nodes[key];

      if (!node) {
        contextsDebug.push({
          depth,
          key,
          matched: false,
          total: 0,
          reliability: 0,
          weight: 0,
          topTargets: [],
        });
        continue;
      }

      applyDecayToNode(node, currentObservation, this.config.decayFactor);
      trimNodeTargets(node, this.config.maxTargetsPerContext);

      const reliability = computeReliability(node.total, this.config);
      const baseWeight = this.config.contextWeights[depth - 1] ?? depth;
      const weight = baseWeight * reliability;
      const distribution = this.computeDistribution(
        candidateIds,
        node,
        previousDistribution,
      );
      previousDistribution = distribution;
      effectiveDepth = depth;

      if (node.total >= this.config.minCountForContext && depth >= depthUsed) {
        depthUsed = depth;
        support = node.total;
      }

      candidateIds.forEach((id) => {
        aggregateScores[id] = (aggregateScores[id] ?? 0) + distribution[id] * weight;
      });

      contextsDebug.push({
        depth,
        key,
        matched: true,
        total: node.total,
        reliability,
        weight,
        topTargets: getNodeTopTargets(node),
      });
    }

    const scores = normalizeScores(candidateIds, aggregateScores);
    if (!hasPositiveScores(candidateIds, scores)) {
      return {
        scores,
        predictedTargetId: null,
        confidence: null,
        depthUsed,
        effectiveDepth,
        support,
        observationCount,
        warmupWeight,
        debug: {
          recentContext,
          lastTargetId: page.lastTargetId ?? null,
          depthUsed,
          effectiveDepth,
          support,
          observationCount,
          nodeCount,
          vocabSize: Object.keys(root.targets).length,
          warmupWeight,
          top: [],
          contexts: contextsDebug,
        },
      };
    }

    const ranked = rankCandidates(candidateIds, scores);
    const predictedTargetId = ranked[0]?.id ?? null;
    const confidence = computeConfidence(scores, support);

    return {
      scores,
      predictedTargetId,
      confidence,
      depthUsed,
      effectiveDepth,
      support,
      observationCount,
      warmupWeight,
      debug: {
        recentContext,
        lastTargetId: page.lastTargetId ?? null,
        depthUsed,
        effectiveDepth,
          support,
          observationCount,
          nodeCount,
          vocabSize: Object.keys(root.targets).length,
          warmupWeight,
          top: ranked.slice(0, 3).map((item) => ({ id: item.id, s: item.score })),
          contexts: contextsDebug,
        },
    };
  }

  getScores(candidateIds: string[]) {
    return this.scoreCandidates(candidateIds);
  }

  getDebugSnapshot(): HistoryModelDebugSnapshot {
    const page = this.ensurePage();
    const root = this.ensureNode(page, [], page.observationCount);
    return {
      recentContext: page.recentTargets.slice(-this.config.maxContextDepth),
      lastTargetId: page.lastTargetId ?? null,
      nodeCount: Object.keys(page.nodes).length,
      vocabSize: Object.keys(root.targets).length,
      observationCount: page.observationCount,
      maxContextDepth: this.config.maxContextDepth,
      warmupWeight: computeWarmupWeight(page.observationCount, this.config),
    };
  }

  getLastTargetId(): string | null {
    return this.ensurePage().lastTargetId ?? null;
  }

  getObservationCount(): number {
    return this.ensurePage().observationCount;
  }

  getConfig(): HistoryModelConfig {
    return { ...this.config, contextWeights: [...this.config.contextWeights] };
  }

  serialize(): PersistedVmmHistoryState {
    return {
      version: 2,
      updatedAt: this.state.updatedAt,
      config: this.getConfig(),
      pages: JSON.parse(JSON.stringify(this.state.pages)) as PersistedVmmHistoryState['pages'],
    };
  }

  hydrate(state: PersistedVmmHistoryState | LegacyHistoryState): void {
    if (isPersistedState(state)) {
      this.state = {
        version: 2,
        updatedAt: state.updatedAt,
        config: this.config,
        pages: state.pages,
      };
      return;
    }

    if (isLegacyState(state)) {
      this.state = migrateLegacyState(state, this.now, this.config);
      return;
    }

    this.state = createEmptyState(this.now, this.config);
  }

  private incrementNode(
    node: HistoryContextNodeState,
    targetId: string,
    observation: number,
  ) {
    node.targets[targetId] = (node.targets[targetId] ?? 0) + 1;
    node.total += 1;
    node.lastObservation = observation;
  }

  private computeDistribution(
    candidateIds: string[],
    node: HistoryContextNodeState,
    backoff: Record<string, number> | null,
  ) {
    const uniform = candidateIds.length > 0 ? 1 / candidateIds.length : 0;
    const prior = backoff ?? Object.fromEntries(candidateIds.map((id) => [id, uniform]));
    const alpha = this.config.smoothingAlpha;

    if (node.total <= 0) {
      return prior;
    }

    const scores: Record<string, number> = {};
    const denominator = node.total + alpha;
    candidateIds.forEach((id) => {
      const count = node.targets[id] ?? 0;
      const priorWeight = (prior[id] ?? uniform) * alpha;
      scores[id] = denominator > 0 ? (count + priorWeight) / denominator : 0;
    });

    return normalizeScores(candidateIds, scores);
  }

  private ensurePage(): HistoryPageState {
    const existing = this.state.pages[this.pageKey];
    if (existing) {
      if (!existing.nodes[ROOT_CONTEXT_KEY]) {
        existing.nodes[ROOT_CONTEXT_KEY] = createContextNode(0, existing.observationCount);
      }
      return existing;
    }

    const next = createEmptyHistoryPageState(this.config.maxContextDepth);
    this.state.pages[this.pageKey] = next;
    return next;
  }

  private ensureNode(
    page: HistoryPageState,
    context: string[],
    observation: number,
  ) {
    const key = createContextKey(context);
    const existing = page.nodes[key];
    if (existing) {
      return existing;
    }

    const next = createContextNode(context.length, observation);
    page.nodes[key] = next;
    return next;
  }
}
