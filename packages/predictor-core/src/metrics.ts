import type {
  AlarmMetrics,
  CandidateTrainingSample,
  ClickMetrics,
  Phase2Result,
  TrainingSample,
} from './types';

export interface TrainingEpochLog {
  epoch: number;
  loss: number;
  acc?: number;
  val_loss?: number;
  val_acc?: number;
}

export interface ClickOutcome {
  t: number;
  runId?: string;
  actualTargetId: string;
  predictedTargetId: string | null;
  confidence: number | null;
  isCorrect: boolean;
  leadMs?: number | null;
}

export interface RunMetrics {
  runId: number;
  startedAt: number;
  finishedAt?: number;
  accuracy: number;
  precision?: number;
  recall?: number;
  avgLeadMs?: number;
  outcomesCount: number;
}

export const toCandidateSamples = (
  samples: TrainingSample[],
  outputSize: number,
): CandidateTrainingSample[] =>
  samples
    .map((sample) => {
      if (sample.candidateTargetIds.length !== outputSize) return null;
      const labelIndex = sample.candidateTargetIds.indexOf(sample.labelTargetId);
      if (labelIndex === -1) return null;
      return { ...sample, labelIndex };
    })
    .filter(Boolean) as CandidateTrainingSample[];

export const computeAlarmMetrics = (outcomes: Phase2Result[]): AlarmMetrics => {
  const tp = outcomes.filter((item) => item.type === 'TP').length;
  const fp = outcomes.filter((item) => item.type === 'FP').length;
  const fn = outcomes.filter((item) => item.type === 'FN').length;
  const leadTimes = outcomes
    .filter((item) => item.type === 'TP' && typeof item.leadTimeMs === 'number')
    .map((item) => item.leadTimeMs as number);

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const avgLeadTimeMs = leadTimes.length
    ? leadTimes.reduce((sum, value) => sum + value, 0) / leadTimes.length
    : null;

  return { tp, fp, fn, precision, recall, avgLeadTimeMs };
};

export const computeClickMetrics = (clicks: ClickOutcome[]): ClickMetrics => {
  const total = clicks.length;
  const correct = clicks.filter((item) => item.isCorrect).length;
  const accuracy = total ? correct / total : 0;
  return { total, correct, accuracy };
};