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

export class AlarmPolicy {
  private status: AlarmStatus = 'idle';
  private alarm: AlarmInstance | null = null;
  private lastReason: AlarmReason = 'idle';
  private stats: AlarmStats = {
    fired: 0,
    resolvedTP: 0,
    resolvedFPClick: 0,
    resolvedFPExpired: 0,
  };

  reset() {
    this.status = 'idle';
    this.alarm = null;
    this.lastReason = 'idle';
    this.stats = {
      fired: 0,
      resolvedTP: 0,
      resolvedFPClick: 0,
      resolvedFPExpired: 0,
    };
  }

  updateTick(prediction: AlarmTick): AlarmTickResult {
    const targetId = prediction.targetId;
    const confidence = prediction.confidence ?? 0;
    let firedAlarm: AlarmInstance | undefined;
    let expiredAlarm: AlarmInstance | undefined;

    if (!targetId) {
      if (this.alarm) {
        expiredAlarm = this.alarm;
        this.stats.resolvedFPExpired += 1;
      }
      this.status = 'idle';
      this.alarm = null;
      this.lastReason = expiredAlarm ? 'expired' : 'no-target';
      return {
        firedAlarm,
        expiredAlarm,
        reason: this.lastReason,
        state: this.getState(),
        stats: { ...this.stats },
      };
    }

    if (this.alarm && this.alarm.targetId === targetId) {
      this.alarm = { ...this.alarm, confidence };
      this.status = 'armed';
      this.lastReason = 'armed';
      return {
        firedAlarm,
        expiredAlarm,
        reason: this.lastReason,
        state: this.getState(),
        stats: { ...this.stats },
      };
    }

    if (this.alarm) {
      expiredAlarm = this.alarm;
      this.stats.resolvedFPExpired += 1;
    }

    const alarm: AlarmInstance = {
      targetId,
      firedAt: prediction.t,
      confidence,
    };
    this.alarm = alarm;
    this.status = 'armed';
    this.stats.fired += 1;
    this.lastReason = 'fired';
    firedAlarm = alarm;

    return {
      firedAlarm,
      expiredAlarm,
      reason: this.lastReason,
      state: this.getState(),
      stats: { ...this.stats },
    };
  }

  onClick(clickedTargetId: string, tClick: number): AlarmClickResult {
    const outcomes: AlarmClickOutcome[] = [];

    if (this.alarm) {
      if (clickedTargetId === this.alarm.targetId) {
        const leadTimeMs = tClick - this.alarm.firedAt;
        outcomes.push({ type: 'TP', alarm: this.alarm, tClick, leadTimeMs });
        this.stats.resolvedTP += 1;
      } else {
        outcomes.push({
          type: 'FP',
          alarm: this.alarm,
          tClick,
          reason: 'wrong-target',
        });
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
    const expired = this.alarm;
    this.alarm = null;
    this.status = 'idle';
    this.stats.resolvedFPExpired += 1;
    this.lastReason = 'expired';
    return expired;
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
}
