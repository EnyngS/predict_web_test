import { Badge, Card, Group, Stack, Switch, Text } from '@mantine/core';
import type {
  AlarmMetrics,
  AlarmStateSnapshot,
  AlarmStats,
  ClickMetrics,
  AlarmOutcome,
  PredictionModelState,
  PredictionState,
  TrainingStats,
} from '@diplom/predictor-core';
import type { CandidateDebugLog } from '../model/types';

type Props = {
  modelState: PredictionModelState;
  lastPrediction: PredictionState;
  lastResult?: AlarmOutcome;
  clickTimeAccuracy: number;
  alarmMetrics: AlarmMetrics;
  alarmState: AlarmStateSnapshot;
  alarmStats: AlarmStats;
  trainingStats: TrainingStats | null;
  clickMetrics: ClickMetrics;
  debugCandidatesEnabled: boolean;
  onToggleDebugCandidates: (next: boolean) => void;
  candidateDebugLogs: CandidateDebugLog[];
  historyEnabled: boolean;
  onToggleHistory: (next: boolean) => void;
  historyTop: { id: string; score: number } | null;
  historyLastClickId: string | null;
  historyOverrides: number;
  historyTotalTicks: number;
};

const formatLastOutcome = (outcome?: AlarmOutcome) => {
  if (!outcome) return 'Вў?"';
  const parts: string[] = [outcome.type];
  if (outcome.actualTargetId) parts.push(`actual: ${outcome.actualTargetId}`);
  if (outcome.predictedTargetId) parts.push(`predicted: ${outcome.predictedTargetId}`);
  if (typeof outcome.leadTimeMs === 'number') parts.push(`lead: ${outcome.leadTimeMs.toFixed(0)}ms`);
  return parts.join(' | ');
};

const formatPercent = (value: number) => `${(value * 100).toFixed(1)}%`;

const formatAlarmDebug = (state: AlarmStateSnapshot) =>
  `alarm: firedAt ${state.firedAt ?? '-'} target ${state.alarmTargetId ?? '-'} reason ${state.lastReason}`;

const formatAlarmState = (state: AlarmStateSnapshot) => {
  const parts = [`state ${state.status}`];
  if (state.alarmTargetId) parts.push(`target ${state.alarmTargetId}`);
  parts.push(`reason ${state.lastReason}`);
  return parts.join(' | ');
};

const formatDebugLog = (entry: CandidateDebugLog) => {
  const top1 = entry.top1Prob !== null ? entry.top1Prob.toFixed(2) : '-';
  const top2 = entry.top2Prob !== null ? entry.top2Prob.toFixed(2) : '-';
  const margin = entry.margin !== null ? entry.margin.toFixed(2) : '-';
  return `label ${entry.labelTargetId} idx ${entry.labelIndex} in ${entry.labelInCandidates ? 'yes' : 'no'} | top1 ${top1} top2 ${top2} margin ${margin} | candidates [${entry.candidateTargetIds.join(', ')}]`;
};

export const DebugPanel = ({
  modelState,
  lastPrediction,
  lastResult,
  clickTimeAccuracy,
  alarmMetrics,
  alarmState,
  alarmStats,
  trainingStats,
  clickMetrics,
  debugCandidatesEnabled,
  onToggleDebugCandidates,
  candidateDebugLogs,
  historyEnabled,
  onToggleHistory,
  historyTop,
  historyLastClickId,
  historyOverrides,
  historyTotalTicks,
}: Props) => {
  const isDev = process.env.NODE_ENV !== 'production';
  const historyTopLabel = historyTop
    ? `${historyTop.id} (${historyTop.score.toFixed(2)})`
    : '-';
  const historyOverrideLabel = historyEnabled && historyTotalTicks
    ? `${historyOverrides}/${historyTotalTicks} (${(
        (historyOverrides / historyTotalTicks) *
        100
      ).toFixed(1)}%)`
    : '-';

  return (
    <Card withBorder shadow="xs" padding="sm" radius="md">
      <Stack gap="xs">
        <Group gap="xs">
          <Text fw={600} size="sm">
            РЎС‚Р°С‚СѓСЃ РјРѕРґРµР»Рё:
          </Text>
          <Badge color={modelState.status === 'ready' ? 'green' : 'gray'}>
            {modelState.status}
          </Badge>
        </Group>
        {modelState.error ? (
          <Text size="xs" c="red">
            {modelState.error}
          </Text>
        ) : null}

        <Stack gap={2}>
          <Text size="sm" fw={600}>
            РџРѕСЃР»РµРґРЅРµРµ РїСЂРµРґСЃРєР°Р·Р°РЅРёРµ:
          </Text>
          <Text size="sm">
            {lastPrediction.predictedTargetId
              ? `target: ${lastPrediction.predictedTargetId} (${(lastPrediction.confidence ?? 0).toFixed(2)})`
              : '-'}
          </Text>
          <Text size="sm">
            history {historyEnabled ? 'on' : 'off'} | top {historyTopLabel} | last click {historyLastClickId ?? '-'}
          </Text>
          <Text size="sm">history overrides {historyOverrideLabel}</Text>
          <Text size="sm">РџРѕСЃР»РµРґРЅРёР№ СЂРµР·СѓР»СЊС‚Р°С‚: {formatLastOutcome(lastResult)}</Text>
          <Text size="sm">
            click-time acc: {formatPercent(clickTimeAccuracy)} ({clickMetrics.correct}/{clickMetrics.total})
          </Text>
          <Text size="sm">
            alarm precision {formatPercent(alarmMetrics.precision)} | recall {formatPercent(alarmMetrics.recall)}
          </Text>
        </Stack>

        {trainingStats ? (
          <Stack gap={2}>
            <Text size="xs">
              train_n {trainingStats.trainCount} | val_n {trainingStats.valCount} | featureSize{' '}
              {trainingStats.featureSize} | outputSize {trainingStats.outputSize}
            </Text>
            {trainingStats.valCount < 30 ? (
              <Text size="xs" c="orange">
                validation noisy
              </Text>
            ) : null}
          </Stack>
        ) : null}

        {isDev ? (
          <Stack gap={2}>
            <Text size="xs">{formatAlarmState(alarmState)}</Text>
            <Text size="xs">
              alarms fired {alarmStats.fired} | resolved TP {alarmStats.resolvedTP} | FP click{' '}
              {alarmStats.resolvedFPClick} | FP expired {alarmStats.resolvedFPExpired}
            </Text>
          </Stack>
        ) : null}

        <Group gap="xs">
          <Switch
            size="sm"
            checked={historyEnabled}
            onChange={(event) => onToggleHistory(event.currentTarget.checked)}
            label="History prior"
          />
          {isDev ? (
            <Switch
              size="sm"
              checked={debugCandidatesEnabled}
              onChange={(event) => onToggleDebugCandidates(event.currentTarget.checked)}
              label="Debug candidates"
            />
          ) : null}
        </Group>

        {isDev && debugCandidatesEnabled ? (
          <Stack gap={4}>
            <Text size="xs" style={{ fontFamily: 'monospace' }}>
              {formatAlarmDebug(alarmState)}
            </Text>
            {candidateDebugLogs.length ? (
              candidateDebugLogs
                .slice()
                .reverse()
                .map((entry) => (
                  <Text key={entry.t} size="xs" style={{ fontFamily: 'monospace' }}>
                    {formatDebugLog(entry)}
                  </Text>
                ))
            ) : (
              <Text size="xs" c="dimmed">
                No candidate logs yet.
              </Text>
            )}
          </Stack>
        ) : null}
      </Stack>
    </Card>
  );
};

