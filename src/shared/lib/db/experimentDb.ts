import Dexie, { type Table } from 'dexie';

import type { Phase2Result, TrainingSample } from '../../../features/decision-game/model/types';

export interface ExperimentSession {
  id?: number;
  startedAt: number;
  finishedAt?: number;
  phase1Samples: TrainingSample[];
  phase2Results: Phase2Result[];
}

export class ExperimentDb extends Dexie {
  sessions!: Table<ExperimentSession, number>;

  constructor() {
    super('experimentDb');
    this.version(1).stores({
      sessions: '++id, startedAt',
    });
  }
}

export const experimentDb = new ExperimentDb();
