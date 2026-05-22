export type AlarmStatus = 'idle' | 'armed';

export type AlarmReason = 'idle' | 'armed' | 'no-target' | 'fired' | 'expired';

export type AlarmTick = {
  targetId: string | null;
  confidence: number | null;
  t: number;
};

export type AlarmInstance = {
  targetId: string;
  firedAt: number;
  confidence: number;
};

export type AlarmStateSnapshot = {
  status: AlarmStatus;
  alarmTargetId: string | null;
  firedAt: number | null;
  lastReason: AlarmReason;
};

export type AlarmStats = {
  fired: number;
  resolvedTP: number;
  resolvedFPClick: number;
  resolvedFPExpired: number;
};

export type AlarmTickResult = {
  firedAlarm?: AlarmInstance;
  expiredAlarm?: AlarmInstance;
  reason: AlarmReason;
  state: AlarmStateSnapshot;
  stats: AlarmStats;
};

export type AlarmClickOutcome =
  | {
      type: 'TP';
      alarm: AlarmInstance;
      tClick: number;
      leadTimeMs: number;
    }
  | {
      type: 'FP';
      alarm: AlarmInstance;
      tClick?: number;
      reason: 'wrong-target';
    }
  | {
      type: 'FN';
      tClick: number;
    };

export type AlarmClickResult = {
  outcomes: AlarmClickOutcome[];
  state: AlarmStateSnapshot;
  stats: AlarmStats;
};

const createStats = (): AlarmStats => ({
  fired: 0,
  resolvedTP: 0,
  resolvedFPClick: 0,
  resolvedFPExpired: 0,
});

export class AlarmPolicy {
  private status: AlarmStatus = 'idle';
  private alarm: AlarmInstance | null = null;
  private lastReason: AlarmReason = 'idle';
  private stats = createStats();

  reset() {
    this.status = 'idle';
    this.alarm = null;
    this.lastReason = 'idle';
    this.stats = createStats();
  }

  updateTick(prediction: AlarmTick): AlarmTickResult {
    const targetId = prediction.targetId;
    const confidence = prediction.confidence ?? 0;

    if (!targetId) {
      const expiredAlarm = this.expireAlarm();
      this.status = 'idle';
      this.alarm = null;
      this.lastReason = expiredAlarm ? 'expired' : 'no-target';
      return this.buildTickResult(undefined, expiredAlarm);
    }

    if (this.alarm && this.alarm.targetId === targetId) {
      this.alarm = { ...this.alarm, confidence };
      this.status = 'armed';
      this.lastReason = 'armed';
      return this.buildTickResult();
    }

    const expiredAlarm = this.expireAlarm();
    const alarm: AlarmInstance = {
      targetId,
      firedAt: prediction.t,
      confidence,
    };
    this.alarm = alarm;
    this.status = 'armed';
    this.stats.fired += 1;
    this.lastReason = 'fired';

    return this.buildTickResult(alarm, expiredAlarm);
  }

  onClick(clickedTargetId: string, tClick: number): AlarmClickResult {
    const outcomes: AlarmClickOutcome[] = [];
    const alarm = this.alarm;

    if (alarm) {
      if (clickedTargetId === alarm.targetId) {
        outcomes.push({
          type: 'TP',
          alarm,
          tClick,
          leadTimeMs: tClick - alarm.firedAt,
        });
        this.stats.resolvedTP += 1;
      } else {
        outcomes.push({ type: 'FP', alarm, tClick, reason: 'wrong-target' });
        this.stats.resolvedFPClick += 1;
        outcomes.push({ type: 'FN', tClick });
      }
      this.alarm = null;
      this.status = 'idle';
      this.lastReason = 'idle';
    } else {
      outcomes.push({ type: 'FN', tClick });
      this.lastReason = 'idle';
    }

    return {
      outcomes,
      state: this.getState(),
      stats: { ...this.stats },
    };
  }

  flush(_now: number, forceExpire: boolean): AlarmInstance | null {
    if (!this.alarm || !forceExpire) {
      return null;
    }
    const expired = this.expireAlarm();
    this.alarm = null;
    this.status = 'idle';
    this.lastReason = 'expired';
    return expired ?? null;
  }

  getState(_now: number = Date.now()): AlarmStateSnapshot {
    return {
      status: this.status,
      alarmTargetId: this.alarm?.targetId ?? null,
      firedAt: this.alarm?.firedAt ?? null,
      lastReason: this.lastReason,
    };
  }

  getStats(): AlarmStats {
    return { ...this.stats };
  }

  private buildTickResult(
    firedAlarm?: AlarmInstance,
    expiredAlarm?: AlarmInstance,
  ): AlarmTickResult {
    return {
      firedAlarm,
      expiredAlarm,
      reason: this.lastReason,
      state: this.getState(),
      stats: this.getStats(),
    };
  }

  private expireAlarm() {
    if (!this.alarm) return undefined;

    this.stats.resolvedFPExpired += 1;
    return this.alarm;
  }
}
