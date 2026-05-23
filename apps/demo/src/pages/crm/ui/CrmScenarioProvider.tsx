import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type PropsWithChildren,
} from 'react';

import {
  useDemoPredictorRuntime,
} from '../../../features/predictor-runtime/model/context';

type CrmScenarioContextValue = {
  currentScenarioTitle: string | null;
  currentTaskText: string;
  progressLabel: string;
  scenarioProgressLabel: string | null;
  isFinished: boolean;
  isRunning: boolean;
};

const CrmScenarioContext = createContext<CrmScenarioContextValue | null>(null);

export const CrmScenarioProvider = ({ children }: PropsWithChildren) => {
  const runtime = useDemoPredictorRuntime();
  const { completeExperimentStep, experiment, openedTargetId } = runtime;
  const completedStepRef = useRef<string | null>(null);

  useEffect(() => {
    if (experiment.status !== 'running') return;
    if (!experiment.currentStep || !openedTargetId) return;
    if (experiment.currentStep.targetId !== openedTargetId) return;
    if (completedStepRef.current === experiment.currentStep.id) return;

    completedStepRef.current = experiment.currentStep.id;
    completeExperimentStep(openedTargetId);
  }, [completeExperimentStep, experiment, openedTargetId]);

  useEffect(() => {
    completedStepRef.current = null;
  }, [experiment.currentStep?.id]);

  const value = useMemo<CrmScenarioContextValue>(() => {
    if (experiment.status === 'idle') {
      return {
        currentScenarioTitle: null,
        currentTaskText: 'Начните эксперимент на странице диагностики.',
        progressLabel: 'не запущен',
        scenarioProgressLabel: null,
        isFinished: false,
        isRunning: false,
      };
    }

    if (experiment.status === 'finished') {
      return {
        currentScenarioTitle: null,
        currentTaskText: 'Эксперимент завершён.',
        progressLabel: `${experiment.completedSteps} из ${experiment.totalSteps}`,
        scenarioProgressLabel: null,
        isFinished: true,
        isRunning: false,
      };
    }

    return {
      currentScenarioTitle: experiment.currentStep?.scenarioTitle ?? null,
      currentTaskText: experiment.currentStep?.text ?? 'Эксперимент завершён.',
      progressLabel: `${experiment.completedSteps + 1} из ${experiment.totalSteps}`,
      scenarioProgressLabel: experiment.currentStep
        ? `${experiment.currentStep.scenarioStepIndex} из ${experiment.currentStep.scenarioStepCount}`
        : null,
      isFinished: false,
      isRunning: true,
    };
  }, [experiment]);

  return (
    <CrmScenarioContext.Provider value={value}>
      {children}
    </CrmScenarioContext.Provider>
  );
};

export const useCrmScenario = () => {
  const value = useContext(CrmScenarioContext);
  if (!value) {
    throw new Error('CRM scenario context is missing.');
  }

  return value;
};
