import type { FeaturePack } from '../../types';
import { FEATURE_BASE_SIZE } from '../../features/buildFeaturePack';
import { normalizeScores, type ScoreRecord } from '../../shared/scoring';

const EPSILON = 0.001;

export const getHeuristicCandidateDistances = (
  features: number[],
  candidateCount: number,
): number[] | null => {
  if (!candidateCount) {
    return null;
  }

  const startIndex = features.length - candidateCount;
  if (startIndex < FEATURE_BASE_SIZE || startIndex < 0) {
    return null;
  }

  const distances = features.slice(startIndex);
  return distances.length === candidateCount ? distances : null;
};

export const predictHeuristicProbabilities = (
  features: number[],
  candidateCount: number,
): number[] | null => {
  const distances = getHeuristicCandidateDistances(features, candidateCount);
  if (!distances) {
    return null;
  }

  const rawScores = distances.map((distance) => 1 / Math.max(distance + EPSILON, EPSILON));
  const total = rawScores.reduce((sum, value) => sum + value, 0);
  if (!total) {
    return Array(candidateCount).fill(1 / candidateCount);
  }

  return rawScores.map((value) => value / total);
};

export const scoreHeuristicCandidates = (
  featurePack: FeaturePack | null | undefined,
): ScoreRecord | null => {
  if (!featurePack) {
    return null;
  }

  const probabilities = predictHeuristicProbabilities(
    featurePack.features,
    featurePack.candidateTargetIds.length,
  );
  if (!probabilities) {
    return null;
  }

  const scores: ScoreRecord = {};
  featurePack.candidateTargetIds.forEach((targetId, index) => {
    scores[targetId] = probabilities[index] ?? 0;
  });

  return normalizeScores(featurePack.candidateTargetIds, scores);
};

export const getMouseCandidateDistances = getHeuristicCandidateDistances;
export const predictMouseHeuristicProbabilities = predictHeuristicProbabilities;
export const scoreMouseHeuristicPrediction = scoreHeuristicCandidates;
