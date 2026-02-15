import type { KeyValueStorage } from '../storage/types';

export type PageKey = string;
export type TargetId = string;

export type HistoryState = {
  version: 1;
  updatedAt: number;
  pages: Record<
    PageKey,
    {
      clicks: Record<TargetId, number>;
      transitions: Record<TargetId, Record<TargetId, number>>;
      lastTargetId?: TargetId;
    }
  >;
};

const DEFAULT_DECAY = 0.985;
const DEFAULT_MAX_TARGETS = 50;
const TRANSITION_WEIGHT = 0.6;
const POPULARITY_WEIGHT = 0.4;

type HistoryPage = HistoryState['pages'][PageKey];

type HistoryPriorOptions = {
  decay?: number;
  maxTargets?: number;
  storage?: KeyValueStorage;
  now?: () => number;
};

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

const createEmptyState = (now: () => number): HistoryState => ({
  version: 1,
  updatedAt: now(),
  pages: {},
});

export class HistoryPrior {
  private state: HistoryState;
  private readonly storageKey: string;
  private readonly pageKey: string;
  private readonly decay: number;
  private readonly maxTargets: number;
  private readonly storage?: KeyValueStorage;
  private readonly now: () => number;

  constructor(storageKey: string, pageKey: string, options?: HistoryPriorOptions) {
    this.storageKey = storageKey;
    this.pageKey = pageKey;
    this.decay = options?.decay ?? DEFAULT_DECAY;
    this.maxTargets = options?.maxTargets ?? DEFAULT_MAX_TARGETS;
    this.storage = options?.storage;
    this.now = options?.now ?? Date.now;
    this.state = createEmptyState(this.now);
  }

  async load(): Promise<void> {
    if (!this.storage) {
      this.state = createEmptyState(this.now);
      return;
    }

    try {
      const raw = await this.storage.getItem(this.storageKey);
      if (!raw) {
        this.state = createEmptyState(this.now);
        return;
      }
      const parsed = JSON.parse(raw) as Partial<HistoryState> | null;
      if (!parsed || parsed.version !== 1 || typeof parsed.pages !== 'object') {
        this.state = createEmptyState(this.now);
        return;
      }
      this.state = {
        version: 1,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : this.now(),
        pages: parsed.pages ?? {},
      };
    } catch (error) {
      console.warn('Failed to load history prior', error);
      this.state = createEmptyState(this.now);
    }
  }

  async save(): Promise<void> {
    if (!this.storage) return;

    try {
      await this.storage.setItem(this.storageKey, JSON.stringify(this.state));
    } catch (error) {
      console.warn('Failed to save history prior', error);
    }
  }

  async reset(): Promise<void> {
    this.state = createEmptyState(this.now);

    if (!this.storage) return;

    try {
      await this.storage.removeItem(this.storageKey);
    } catch (error) {
      console.warn('Failed to reset history prior', error);
    }
  }

  recordClick(targetId: string): void {
    const page = this.ensurePage();
    const prevTargetId = page.lastTargetId;
    const current = page.clicks[targetId] ?? 0;
    page.clicks[targetId] = current * this.decay + 1;

    if (prevTargetId) {
      const row = page.transitions[prevTargetId] ?? {};
      const prevValue = row[targetId] ?? 0;
      row[targetId] = prevValue * this.decay + 1;
      page.transitions[prevTargetId] = row;
    }

    page.lastTargetId = targetId;
    this.state.updatedAt = this.now();
    this.trimPage(page);
  }

  getScores(candidateIds: string[]): {
    scores: Record<string, number>;
    debug: { top: Array<{ id: string; s: number }> };
  } {
    const page = this.ensurePage();
    const scores: Record<string, number> = {};
    if (!candidateIds.length) {
      return { scores, debug: { top: [] } };
    }

    const transitionRow = page.lastTargetId ? page.transitions[page.lastTargetId] ?? {} : {};

    const popRaw: Record<string, number> = {};
    const transRaw: Record<string, number> = {};
    let maxPop = 0;
    let maxTrans = 0;

    candidateIds.forEach((id) => {
      const pop = page.clicks[id] ?? 0;
      const trans = transitionRow[id] ?? 0;
      popRaw[id] = pop;
      transRaw[id] = trans;
      if (pop > maxPop) maxPop = pop;
      if (trans > maxTrans) maxTrans = trans;
    });

    const popDenom = maxPop + 1;
    candidateIds.forEach((id) => {
      const popNorm = popRaw[id] / popDenom;
      const transNorm = maxTrans > 0 ? transRaw[id] / maxTrans : 0;
      const combined = TRANSITION_WEIGHT * transNorm + POPULARITY_WEIGHT * popNorm;
      scores[id] = clamp(combined);
    });

    const top = Object.entries(scores)
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0] < b[0] ? -1 : 1;
      })
      .slice(0, 3)
      .map(([id, s]) => ({ id, s }));

    return { scores, debug: { top } };
  }

  getLastTargetId(): string | null {
    return this.state.pages[this.pageKey]?.lastTargetId ?? null;
  }

  private ensurePage(): HistoryPage {
    const existing = this.state.pages[this.pageKey];
    if (existing) return existing;
    const next: HistoryPage = {
      clicks: {},
      transitions: {},
    };
    this.state.pages[this.pageKey] = next;
    return next;
  }

  private trimPage(page: HistoryPage): void {
    if (!this.maxTargets || this.maxTargets <= 0) return;
    const entries = Object.entries(page.clicks);
    if (entries.length <= this.maxTargets) return;

    const keepIds = new Set(
      entries
        .slice()
        .sort((a, b) => {
          if (b[1] !== a[1]) return b[1] - a[1];
          return a[0] < b[0] ? -1 : 1;
        })
        .slice(0, this.maxTargets)
        .map(([id]) => id),
    );

    Object.keys(page.clicks).forEach((id) => {
      if (!keepIds.has(id)) {
        delete page.clicks[id];
      }
    });

    Object.keys(page.transitions).forEach((fromId) => {
      if (!keepIds.has(fromId)) {
        delete page.transitions[fromId];
        return;
      }
      const row = page.transitions[fromId];
      Object.keys(row).forEach((toId) => {
        if (!keepIds.has(toId)) delete row[toId];
      });
      if (!Object.keys(row).length) delete page.transitions[fromId];
    });

    if (page.lastTargetId && !keepIds.has(page.lastTargetId)) {
      page.lastTargetId = undefined;
    }
  }
}