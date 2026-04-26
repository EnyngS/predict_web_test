import type { RankedCandidateScore } from '../types';

export type ScoreRecord = Record<string, number>;

export const sanitizeScore = (value: number) =>
  Number.isFinite(value) && value > 0 ? value : 0;

export const normalizeScores = (
  candidateIds: string[],
  scores: ScoreRecord,
): ScoreRecord => {
  const normalized: ScoreRecord = {};
  let total = 0;

  candidateIds.forEach((id) => {
    const score = sanitizeScore(scores[id] ?? 0);
    normalized[id] = score;
    total += score;
  });

  if (total <= 0) {
    candidateIds.forEach((id) => {
      normalized[id] = 0;
    });
    return normalized;
  }

  candidateIds.forEach((id) => {
    normalized[id] = normalized[id] / total;
  });

  return normalized;
};

export const hasPositiveScores = (
  candidateIds: string[],
  scores: ScoreRecord | null,
) => {
  if (!scores) return false;
  return candidateIds.some((id) => sanitizeScore(scores[id] ?? 0) > 0);
};

export const rankCandidates = (
  candidateIds: string[],
  scores: ScoreRecord,
  mouseScores?: ScoreRecord | null,
  historyScores?: ScoreRecord | null,
): RankedCandidateScore[] =>
  candidateIds
    .map((id, index) => ({
      id,
      index,
      score: sanitizeScore(scores[id] ?? 0),
      mouseScore: mouseScores ? sanitizeScore(mouseScores[id] ?? 0) : null,
      historyScore: historyScores ? sanitizeScore(historyScores[id] ?? 0) : null,
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.index - b.index;
    })
    .map(({ index: _index, ...item }) => item);

export const toTopPrediction = (
  candidateIds: string[],
  scores: ScoreRecord | null,
) => {
  if (!hasPositiveScores(candidateIds, scores)) {
    return {
      predictedTargetId: null,
      confidence: null,
    };
  }

  const ranked = rankCandidates(candidateIds, scores as ScoreRecord);
  const top = ranked[0];

  return {
    predictedTargetId: top?.id ?? null,
    confidence: top?.score ?? null,
  };
};
