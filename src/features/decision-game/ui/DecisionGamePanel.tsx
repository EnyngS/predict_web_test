import { Stack, Title } from '@mantine/core';

import { useDecisionExperiment } from '../hooks/useDecisionExperiment';
import { ControlBar } from './ControlBar';
import { DebugPanel } from './DebugPanel';
import { ExperimentSummary } from './ExperimentSummary';
import { TargetsGrid } from './TargetsGrid';

const phaseText = (phase: ReturnType<typeof useDecisionExperiment>['phase']) => {
  switch (phase) {
    case 'phase1':
      return {
        label: 'Фаза 1: сбор данных',
        description: 'Выбирайте карточки — мы фиксируем траекторию перед кликом.',
      };
    case 'training':
      return {
        label: 'Обучение модели',
        description: 'Обучаемся на собранных примерах...',
      };
    case 'phase2':
      return {
        label: 'Фаза 2: онлайн-предсказание',
        description: 'Модель пытается угадать ваш выбор до клика.',
      };
    case 'finished':
      return {
        label: 'Эксперимент завершён',
        description: 'Можно начать заново и сравнить результаты.',
      };
    default:
      return {
        label: 'Ожидание старта',
        description: 'Нажмите кнопку, чтобы начать сбор примеров.',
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
    accuracy,
    summary,
    registerTargetRef,
    cardsDisabled,
    handleChoice,
    handlePrimaryAction,
  } = useDecisionExperiment();

  const { label, description } = phaseText(phase);
  const totalTrials = phase === 'phase1' ? totals.phase1 : phase === 'phase2' ? totals.phase2 : totals.phase1;
  const actionLabel =
    phase === 'idle'
      ? 'Начать фазу 1'
      : phase === 'phase2'
        ? 'Завершить эксперимент'
        : phase === 'finished'
          ? 'Повторить эксперимент'
          : 'Идёт процесс...';

  return (
    <Stack gap="md">
      {/* <Title order={3}>Эксперимент: игра принятия решений</Title> */}

      <ControlBar
        phaseLabel={label}
        phaseDescription={description}
        trialIndex={trialIndex}
        totalTrials={totalTrials}
        sampleWindowMs={sampleWindowMs}
        onPrimaryAction={handlePrimaryAction}
        actionLabel={actionLabel}
        actionDisabled={phase === 'training'}
        isTraining={phase === 'training'}
      />

      <TargetsGrid
        targets={targets}
        disabled={cardsDisabled}
        onChoose={handleChoice}
        registerTargetRef={registerTargetRef}
      />

      <DebugPanel
        modelState={modelState}
        lastPrediction={lastPrediction}
        lastResult={lastResult}
        accuracy={accuracy}
      />

      {summary ? (
        <ExperimentSummary
          samples={summary.samples}
          results={summary.results}
          accuracy={summary.accuracy}
        />
      ) : null}
    </Stack>
  );
};
