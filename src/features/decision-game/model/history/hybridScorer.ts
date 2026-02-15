type ApplyHistoryParams = {
  basePredictedId: string | null;
  baseConfidence: number | null;
  candidateIds: string[];
  historyScores: Record<string, number>;
  options: {
    weakConfidenceThreshold: number;
    bonusWeight: number;
  };
};

type ApplyHistoryResult = {
  predictedId: string | null;
  confidence: number | null;
  debug?: {
    basePredictedId: string | null;
    baseConfidence: number | null;
    historyTopId: string | null;
    historyTopScore: number;
    switched: boolean;
  };
};

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

const pickHistoryTop = (candidateIds: string[], historyScores: Record<string, number>) => {
  let topId: string | null = null;
  let topScore = 0;
  candidateIds.forEach((id) => {
    const score = historyScores[id] ?? 0;
    if (score > topScore) {
      topScore = score;
      topId = id;
    }
  });
  return { topId, topScore };
};

export const applyHistoryBonus = ({
  basePredictedId,
  baseConfidence,
  candidateIds,
  historyScores,
  options,
}: ApplyHistoryParams): ApplyHistoryResult => {
  const { weakConfidenceThreshold, bonusWeight } = options;
  const { topId, topScore } = pickHistoryTop(candidateIds, historyScores);

  if (!basePredictedId) {
    const predictedId = topScore > 0 ? topId : null;
    const confidence = predictedId ? clamp(topScore) : null;
    return {
      predictedId,
      confidence,
      debug: {
        basePredictedId,
        baseConfidence,
        historyTopId: topId,
        historyTopScore: topScore,
        switched: Boolean(predictedId),
      },
    };
  }

  if (typeof baseConfidence === 'number' && baseConfidence >= weakConfidenceThreshold) {
    return {
      predictedId: basePredictedId,
      confidence: baseConfidence,
      debug: {
        basePredictedId,
        baseConfidence,
        historyTopId: topId,
        historyTopScore: topScore,
        switched: false,
      },
    };
  }

  if (!topId || topScore <= 0) {
    return {
      predictedId: basePredictedId,
      confidence: baseConfidence,
      debug: {
        basePredictedId,
        baseConfidence,
        historyTopId: topId,
        historyTopScore: topScore,
        switched: false,
      },
    };
  }

  const baseHistory = historyScores[basePredictedId] ?? 0;
  const shouldSwitch = topId !== basePredictedId && topScore > baseHistory;
  if (!shouldSwitch) {
    return {
      predictedId: basePredictedId,
      confidence: baseConfidence,
      debug: {
        basePredictedId,
        baseConfidence,
        historyTopId: topId,
        historyTopScore: topScore,
        switched: false,
      },
    };
  }

  const boosted = clamp((baseConfidence ?? 0) + bonusWeight * topScore);
  return {
    predictedId: topId,
    confidence: boosted,
    debug: {
      basePredictedId,
      baseConfidence,
      historyTopId: topId,
      historyTopScore: topScore,
      switched: true,
    },
  };
};
