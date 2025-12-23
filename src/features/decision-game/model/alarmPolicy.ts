export type AlarmStatus = 'idle' | 'armed' | 'cooldown';

export type AlarmReason =
  | 'idle'
  | 'armed'
  | 'cooldown'
  | 'stability'
  | 'threshold'
  | 'margin'
  | 'no-target'
  | 'expired'
  | 'fired';

export type AlarmTick = {
  targetId: string | null;
  confidence: number | null;
  margin: number | null;
  t: number;
};

export type AlarmConfig = {
  threshold: number;
  margin: number;
  stabilityTicks: number;
  horizonMs: number;
  cooldownMs: number;
};

export type AlarmInstance = {
  targetId: string;
  firedAt: number;
  expiresAt: number;
  confidence: number;
};

export type AlarmStateSnapshot = {
  status: AlarmStatus;
  alarmTargetId: string | null;
  firedAt: number | null;
  expiresAt: number | null;
  timeToExpireMs: number | null;
  cooldownRemainingMs: number | null;
  stabilityTicks: number;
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
      reason: 'wrong-target' | 'expired';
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
  private readonly config: AlarmConfig;
  private status: AlarmStatus = 'idle';
  private alarm: AlarmInstance | null = null;
  private lastResolvedAt: number | null = null;
  private lastTopId: string | null = null;
  private stabilityTicks = 0;
  private lastReason: AlarmReason = 'idle';
  private stats: AlarmStats = {
    fired: 0,
    resolvedTP: 0,
    resolvedFPClick: 0,
    resolvedFPExpired: 0,
  };

  constructor(config: AlarmConfig) {
    this.config = config;
  }

  reset() {
    this.status = 'idle';
    this.alarm = null;
    this.lastResolvedAt = null;
    this.lastTopId = null;
    this.stabilityTicks = 0;
    this.lastReason = 'idle';
    this.stats = {
      fired: 0,
      resolvedTP: 0,
      resolvedFPClick: 0,
      resolvedFPExpired: 0,
    };
  }

  updateTick(prediction: AlarmTick): AlarmTickResult {
    const now = prediction.t;
    let expiredAlarm: AlarmInstance | undefined;

    if (this.status === 'armed' && this.alarm && now >= this.alarm.expiresAt) {
      expiredAlarm = this.alarm;
      this.alarm = null;
      this.status = 'cooldown';
      this.lastResolvedAt = now;
      this.resetStability();
      this.stats.resolvedFPExpired += 1;
      this.lastReason = 'expired';
    }

    this.updateCooldown(now);
    if (expiredAlarm) {
      return {
        expiredAlarm,
        reason: this.lastReason,
        state: this.getState(now),
        stats: { ...this.stats },
      };
    }

    if (this.status === 'armed') {
      this.lastReason = 'armed';
      return {
        expiredAlarm,
        reason: this.lastReason,
        state: this.getState(now),
        stats: { ...this.stats },
      };
    }

    if (this.status === 'cooldown') {
      this.lastReason = 'cooldown';
      return {
        expiredAlarm,
        reason: this.lastReason,
        state: this.getState(now),
        stats: { ...this.stats },
      };
    }

    const targetId = prediction.targetId;
    if (!targetId) {
      this.stabilityTicks = 0;
      this.lastTopId = null;
      this.lastReason = 'no-target';
      return {
        expiredAlarm,
        reason: this.lastReason,
        state: this.getState(now),
        stats: { ...this.stats },
      };
    }

    if (targetId === this.lastTopId) {
      this.stabilityTicks += 1;
    } else {
      this.stabilityTicks = 1;
      this.lastTopId = targetId;
    }

    if (this.stabilityTicks < this.config.stabilityTicks) {
      this.lastReason = 'stability';
      return {
        expiredAlarm,
        reason: this.lastReason,
        state: this.getState(now),
        stats: { ...this.stats },
      };
    }

    const confidence = prediction.confidence ?? 0;
    if (confidence < this.config.threshold) {
      this.lastReason = 'threshold';
      return {
        expiredAlarm,
        reason: this.lastReason,
        state: this.getState(now),
        stats: { ...this.stats },
      };
    }

    const margin = prediction.margin ?? 0;
    if (margin < this.config.margin) {
      this.lastReason = 'margin';
      return {
        expiredAlarm,
        reason: this.lastReason,
        state: this.getState(now),
        stats: { ...this.stats },
      };
    }

    const alarm: AlarmInstance = {
      targetId,
      firedAt: now,
      expiresAt: now + this.config.horizonMs,
      confidence,
    };
    this.alarm = alarm;
    this.status = 'armed';
    this.stats.fired += 1;
    this.lastReason = 'fired';
    return {
      firedAlarm: alarm,
      expiredAlarm,
      reason: this.lastReason,
      state: this.getState(now),
      stats: { ...this.stats },
    };
  }

  onClick(clickedTargetId: string, tClick: number): AlarmClickResult {
    const outcomes: AlarmClickOutcome[] = [];

    if (this.status === 'armed' && this.alarm) {
      if (tClick > this.alarm.expiresAt) {
        outcomes.push({ type: 'FP', alarm: this.alarm, reason: 'expired' });
        this.stats.resolvedFPExpired += 1;
        this.alarm = null;
        this.status = 'cooldown';
        this.lastResolvedAt = tClick;
        this.resetStability();
        this.lastReason = 'expired';
        outcomes.push({ type: 'FN', tClick });
      } else if (clickedTargetId === this.alarm.targetId) {
        const leadTimeMs = tClick - this.alarm.firedAt;
        outcomes.push({ type: 'TP', alarm: this.alarm, tClick, leadTimeMs });
        this.stats.resolvedTP += 1;
        this.alarm = null;
        this.status = 'cooldown';
        this.lastResolvedAt = tClick;
        this.resetStability();
        this.lastReason = 'fired';
      } else {
        outcomes.push({
          type: 'FP',
          alarm: this.alarm,
          tClick,
          reason: 'wrong-target',
        });
        this.stats.resolvedFPClick += 1;
        this.alarm = null;
        this.status = 'cooldown';
        this.lastResolvedAt = tClick;
        this.resetStability();
        this.lastReason = 'fired';
        outcomes.push({ type: 'FN', tClick });
      }
    } else {
      outcomes.push({ type: 'FN', tClick });
      this.lastReason = this.status === 'cooldown' ? 'cooldown' : 'idle';
    }

    this.updateCooldown(tClick);

    return {
      outcomes,
      state: this.getState(tClick),
      stats: { ...this.stats },
    };
  }

  flush(now: number, forceExpire: boolean): AlarmInstance | null {
    if (!this.alarm) {
      this.updateCooldown(now);
      return null;
    }
    if (!forceExpire && now < this.alarm.expiresAt) {
      this.updateCooldown(now);
      return null;
    }
    const expired = this.alarm;
    this.alarm = null;
    this.status = 'cooldown';
    this.lastResolvedAt = now;
    this.resetStability();
    this.stats.resolvedFPExpired += 1;
    this.lastReason = 'expired';
    this.updateCooldown(now);
    return expired;
  }

  getState(now: number = Date.now()): AlarmStateSnapshot {
    const alarmTargetId = this.alarm?.targetId ?? null;
    const firedAt = this.alarm?.firedAt ?? null;
    const expiresAt = this.alarm?.expiresAt ?? null;
    const timeToExpireMs =
      this.alarm && typeof expiresAt === 'number' ? Math.max(0, expiresAt - now) : null;
    const cooldownRemainingMs =
      this.status === 'cooldown' && this.lastResolvedAt !== null
        ? Math.max(0, this.lastResolvedAt + this.config.cooldownMs - now)
        : null;
    return {
      status: this.status,
      alarmTargetId,
      firedAt,
      expiresAt,
      timeToExpireMs,
      cooldownRemainingMs,
      stabilityTicks: this.stabilityTicks,
      lastReason: this.lastReason,
    };
  }

  getStats(): AlarmStats {
    return { ...this.stats };
  }

  private updateCooldown(now: number) {
    if (this.status === 'cooldown' && this.lastResolvedAt !== null) {
      if (now >= this.lastResolvedAt + this.config.cooldownMs) {
        this.status = 'idle';
      }
      return;
    }
    if (this.status === 'idle' && this.lastResolvedAt !== null) {
      if (now < this.lastResolvedAt + this.config.cooldownMs) {
        this.status = 'cooldown';
      }
    }
  }

  private resetStability() {
    this.stabilityTicks = 0;
    this.lastTopId = null;
  }
}
