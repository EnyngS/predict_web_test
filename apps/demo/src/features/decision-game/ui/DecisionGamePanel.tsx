import { Badge, Button, Card, Group, Stack, Text } from '@mantine/core';
import { useDecisionExperiment } from '../model/useDecisionExperiment';

import { saveSession } from '../lib/saveSession';
import { ControlBar } from './ControlBar';
import { DebugPanel } from './DebugPanel';
import { ExperimentSummary } from './ExperimentSummary';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import { TargetsGrid } from './TargetsGrid';

const phaseText = (phase: ReturnType<typeof useDecisionExperiment>['phase']) => {
  switch (phase) {
    case 'phase1':
      return {
        label: 'Р¤Р°Р·Р° 1: РўСЂРµРЅРёСЂРѕРІРєР°',
        // description: 'Р’С‹Р±РёСЂР°Р№С‚Рµ РєР°СЂС‚РѕС‡РєРё вЂ” РјС‹ С„РёРєСЃРёСЂСѓРµРј С‚СЂР°РµРєС‚РѕСЂРёСЋ РїРµСЂРµРґ РєР»РёРєРѕРј.',
      };
    case 'training':
      return {
        label: 'РћР±СѓС‡РµРЅРёРµ РјРѕРґРµР»Рё',
        // description: 'РћР±СѓС‡Р°РµРјСЃСЏ РЅР° СЃРѕР±СЂР°РЅРЅС‹С… РїСЂРёРјРµСЂР°С…...',
      };
    case 'phase2':
      return {
        label: 'Р¤Р°Р·Р° 2: РўРµСЃС‚',
        // description: 'РњРѕРґРµР»СЊ РїС‹С‚Р°РµС‚СЃСЏ СѓРіР°РґР°С‚СЊ РІР°С€ РІС‹Р±РѕСЂ РґРѕ РєР»РёРєР°.',
      };
    case 'finished':
      return {
        label: 'Р­РєСЃРїРµСЂРёРјРµРЅС‚ Р·Р°РІРµСЂС€С‘РЅ',
        // description: 'РњРѕР¶РЅРѕ РЅР°С‡Р°С‚СЊ Р·Р°РЅРѕРІРѕ Рё СЃСЂР°РІРЅРёС‚СЊ СЂРµР·СѓР»СЊС‚Р°С‚С‹.',
      };
    default:
      return {
        label: 'РћР¶РёРґР°РЅРёРµ СЃС‚Р°СЂС‚Р°',
        description: '',
      };
  }
};

export const DecisionGamePanel = () => {
  const {
    targets,
    phase,
    trialIndex,
    totals,
    sampleWindowMs,
    modelState,
    lastPrediction,
    lastResult,
    clickTimeAccuracy,
    alarmMetrics,
    alarmState,
    alarmStats,
    summary,
    phase2Runs,
    runCount,
    currentRunId,
    runMetrics,
    trainingHistory,
    trainingStats,
    phase2Results,
    clickOutcomes,
    clickMetrics,
    debugCandidatesEnabled,
    setDebugCandidatesEnabled,
    candidateDebugLogs,
    historyEnabled,
    setHistoryEnabled,
    historyTop,
    historyLastClickId,
    historyOverrides,
    historyTotalTicks,
    precisionRecallByThreshold,
    clearDiagnostics,
    mode,
    currentTask,
    lastAnswerCorrect,
    startPhase2Run,
    addTrainingRound,
    resetExperiment,
    trainingSamplesCount,
    registerTargetRef,
    cardsDisabled,
    handleChoice,
    handlePrimaryAction,
  } = useDecisionExperiment({ saveSession });

  const { label, description = "" } = phaseText(phase);
  const isRunActive = phase === 'phase2' && Boolean(currentRunId);
  const canStartRun =
    modelState.status === 'ready' &&
    !isRunActive &&
    phase !== 'phase1' &&
    phase !== 'training';
  const canAddRound =
    phase !== 'phase1' && phase !== 'training' && !isRunActive && trainingSamplesCount > 0;
  const totalTrials = phase === 'phase2' || phase === 'finished' ? totals.phase2 : totals.phase1;
  const actionLabel =
    phase === 'idle'
      ? 'РќР°С‡Р°С‚СЊ С‚СЂРµРЅРёСЂРѕРІРєСѓ'
      : phase === 'phase2'
        ? 'РќР°С‡Р°С‚СЊ С‚РµСЃС‚'
        : phase === 'finished'
          ? 'Run Phase 2'
          : 'In progress...';

  const optionLabels =
    currentTask?.options.reduce<Record<string, string>>((acc, option) => {
      acc[option.targetId] = option.label;
      return acc;
    }, {}) ?? undefined;

  return (
    <Stack gap="md">
      {/* <Title order={3}>Р­РєСЃРїРµСЂРёРјРµРЅС‚: РёРіСЂР° РїСЂРёРЅСЏС‚РёСЏ СЂРµС€РµРЅРёР№</Title> */}

      {/* <Card withBorder padding="sm" radius="md">
        <Group justify="space-between" align="center">
          <Stack gap={4}>
            <Text fw={600} size="sm">
              Р РµР¶РёРј РєР»РёРєРѕРІ
            </Text>
            <Text size="xs" c="dimmed">
              РџРµСЂРµРєР»СЋС‡РµРЅРёРµ РґРѕСЃС‚СѓРїРЅРѕ РІ РЅР°С‡Р°Р»Рµ РёР»Рё РїРѕСЃР»Рµ Р·Р°РІРµСЂС€РµРЅРёСЏ СЃРµСЃСЃРёРё.
            </Text>
          </Stack>
          <SegmentedControl
            value={mode}
            onChange={(value) => setMode(value as typeof mode)}
            data={[
              { label: 'Task mode', value: 'task' },
              { label: 'Random choice', value: 'random' },
            ]}
            disabled={phase !== 'idle' && phase !== 'finished'}
          />
        </Group>
      </Card> */}

      <ControlBar
        phaseLabel={label}
        phaseDescription={description}
        trialIndex={trialIndex}
        totalTrials={totalTrials}
        sampleWindowMs={sampleWindowMs}
        onPrimaryAction={handlePrimaryAction}
        actionLabel={actionLabel}
        actionDisabled={
          phase === 'training' ||
          (phase === 'phase2' && !isRunActive) ||
          (phase === 'finished' && !canStartRun)
        }
        isTraining={phase === 'training'}
      />

      <Group justify="space-between" align="center">
        <Text size="sm" c="dimmed">
          РўРµСЃС‚: {runCount || 0}
          {/* {isRunActive && currentRunNumber ? ` (current: #${currentRunNumber})` : ''} */}
        </Text>
        <Group gap="xs">
          <Button
            size="sm"
            variant="light"
            onClick={() => startPhase2Run()}
            disabled={!canStartRun}
          > РўРµСЃС‚
            {/* {runCount ? 'Run again' : 'Run Phase 2'} */}
          </Button>
          <Button
            size="sm"
            variant="light"
            onClick={addTrainingRound}
            disabled={!canAddRound}
          >
            Р”РѕР±Р°РІРёС‚СЊ С‚СЂРµРЅРёСЂРѕРІРєСѓ РјРѕРґРµР»Рё
          </Button>
          <Button
            size="sm"
            variant="outline"
            color="red"
            onClick={resetExperiment}
            disabled={phase === 'training'}
          >
            РЈРґР°Р»РёС‚СЊ РјРѕРґРµР»СЊ
          </Button>
        </Group>
      </Group>

      {mode === 'task' && currentTask ? (
        <Card withBorder padding="md" radius="md">
          <Stack gap="xs">
            <Text fw={700}>Р—Р°РґР°РЅРёРµ</Text>
            <Text>{currentTask.prompt}</Text>
            {typeof lastAnswerCorrect === 'boolean' ? (
              <Badge color={lastAnswerCorrect ? 'green' : 'red'} variant="light" size="sm">
                {lastAnswerCorrect ? 'Р’РµСЂРЅРѕ' : 'РќРµРІРµСЂРЅРѕ'}
              </Badge>
            ) : null}
          </Stack>
        </Card>
      ) : null}

      <TargetsGrid
        targets={targets}
        disabled={cardsDisabled}
        onChoose={handleChoice}
        registerTargetRef={registerTargetRef}
        optionLabels={optionLabels}
      />

      <DebugPanel
        modelState={modelState}
        lastPrediction={lastPrediction}
        lastResult={lastResult}
        clickTimeAccuracy={clickTimeAccuracy}
        alarmMetrics={alarmMetrics}
        alarmState={alarmState}
        alarmStats={alarmStats}
        trainingStats={trainingStats}
        clickMetrics={clickMetrics}
        debugCandidatesEnabled={debugCandidatesEnabled}
        onToggleDebugCandidates={setDebugCandidatesEnabled}
        candidateDebugLogs={candidateDebugLogs}
        historyEnabled={historyEnabled}
        onToggleHistory={setHistoryEnabled}
        historyTop={historyTop}
        historyLastClickId={historyLastClickId}
        historyOverrides={historyOverrides}
        historyTotalTicks={historyTotalTicks}
      />

      {summary ? (
        <ExperimentSummary
          samples={summary.samples}
          results={summary.results}
          clickAccuracy={summary.clickAccuracy}
          clickTotal={summary.clickTotal}
          alarmMetrics={summary.alarmMetrics}
          runNumber={summary.runNumber}
          runs={phase2Runs}
        />
      ) : null}

      <DiagnosticsPanel
        trainingHistory={trainingHistory}
        runMetrics={runMetrics}
        phase2Results={phase2Results}
        clickOutcomes={clickOutcomes}
        precisionRecallByThreshold={precisionRecallByThreshold}
        onClear={clearDiagnostics}
        clearDisabled={phase === 'training' || (phase === 'phase2' && Boolean(currentRunId))}
      />
    </Stack>
  );
};

