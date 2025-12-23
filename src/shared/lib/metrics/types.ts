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
