import type {
  AlarmMetrics,
  AlarmOutcome,
  ClickMetrics,
} from '../types';

export interface ClickOutcome {
  t: number;
  runId?: string;
  actualTargetId: string;
  predictedTargetId: string | null;
  confidence: number | null;
  isCorrect: boolean;
  leadMs?: number | null;
}

export interface PredictorRuntimeMetrics {
  ticks: number;
  click: ClickMetrics;
  alarm: AlarmMetrics;
  intent: {
    gatedOff: number;
  };
  history: {
    overrides: number;
    totalTicks: number;
    overrideRate: number;
  };
}

export const computeAlarmMetrics = (outcomes: AlarmOutcome[]): AlarmMetrics => {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let leadSum = 0;
  let leadCount = 0;

  outcomes.forEach((item) => {
    if (item.type === 'TP') {
      tp += 1;
      if (typeof item.leadTimeMs === 'number') {
        leadSum += item.leadTimeMs;
        leadCount += 1;
      }
    } else if (item.type === 'FP') {
      fp += 1;
    } else {
      fn += 1;
    }
  });

  const avgLeadTimeMs = leadCount ? leadSum / leadCount : null;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;

  return { tp, fp, fn, precision, recall, avgLeadTimeMs };
};

export const computeClickMetrics = (clicks: ClickOutcome[]): ClickMetrics => {
  const total = clicks.length;
  const correct = clicks.reduce(
    (sum, item) => sum + (item.isCorrect ? 1 : 0),
    0,
  );

  return { total, correct, accuracy: total ? correct / total : 0 };
};

export const createEmptyPredictorRuntimeMetrics = (): PredictorRuntimeMetrics => ({
  ticks: 0,
  click: computeClickMetrics([]),
  alarm: computeAlarmMetrics([]),
  intent: { gatedOff: 0 },
  history: { overrides: 0, totalTicks: 0, overrideRate: 0 },
});
