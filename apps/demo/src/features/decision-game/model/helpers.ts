import type {
  AlarmClickResult,
  Phase2Result,
} from '@diplom/predictor-core';

export const capItems = <T,>(items: T[], limit: number) =>
  items.length > limit ? items.slice(items.length - limit) : items;

export const resolveBasePrediction = ({
  candidateTargetIds,
  probabilities,
  expectedSize,
}: {
  candidateTargetIds: string[];
  probabilities: number[] | null;
  expectedSize: number;
}) => {
  if (!probabilities || probabilities.length !== expectedSize) {
    return {
      predictedTargetId: null,
      confidence: null,
      top1Prob: null,
      top2Prob: null,
      margin: null,
      top1TargetId: undefined as string | undefined,
    };
  }

  let firstIdx = -1;
  let secondIdx = -1;
  let firstVal = -Infinity;
  let secondVal = -Infinity;

  probabilities.forEach((value, idx) => {
    if (value > firstVal) {
      secondVal = firstVal;
      secondIdx = firstIdx;
      firstVal = value;
      firstIdx = idx;
      return;
    }

    if (value > secondVal) {
      secondVal = value;
      secondIdx = idx;
    }
  });

  const top1Prob = firstIdx >= 0 ? probabilities[firstIdx] ?? null : null;
  const top2Prob = secondIdx >= 0 ? probabilities[secondIdx] ?? null : null;

  return {
    predictedTargetId: firstIdx >= 0 ? candidateTargetIds[firstIdx] ?? null : null,
    confidence: top1Prob,
    top1Prob,
    top2Prob,
    margin:
      top1Prob !== null && top2Prob !== null
        ? top1Prob - top2Prob
        : null,
    top1TargetId: firstIdx >= 0 ? candidateTargetIds[firstIdx] : undefined,
  };
};

export const toAlarmPhase2Results = (
  targetId: string,
  tClick: number,
  result: AlarmClickResult,
): { outcomes: Phase2Result[]; leadMs: number | null } => {
  let leadMs: number | null = null;

  return {
    outcomes: result.outcomes.map((outcome) => {
      if (outcome.type === 'TP') {
        leadMs = outcome.leadTimeMs;
        return {
          type: 'TP',
          tAlarm: outcome.alarm.firedAt,
          tClick,
          actualTargetId: targetId,
          predictedTargetId: outcome.alarm.targetId,
          confidence: outcome.alarm.confidence,
          leadTimeMs: outcome.leadTimeMs,
        } as Phase2Result;
      }

      if (outcome.type === 'FP') {
        return {
          type: 'FP',
          tAlarm: outcome.alarm.firedAt,
          tClick: outcome.tClick,
          predictedTargetId: outcome.alarm.targetId,
          confidence: outcome.alarm.confidence,
        } as Phase2Result;
      }

      return {
        type: 'FN',
        tClick,
        actualTargetId: targetId,
      } as Phase2Result;
    }),
    leadMs,
  };
};
