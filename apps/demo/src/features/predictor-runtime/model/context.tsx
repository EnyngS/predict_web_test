import type { PropsWithChildren } from 'react';

import {
  createPredictorContext,
  definePredictorActionIds,
  usePredictor,
} from '@diplom/predictor-react';

export const demoPredictorActionIds = definePredictorActionIds(
  [
    'catalog-open-1',
    'catalog-open-2',
    'catalog-open-3',
    'catalog-open-4',
    'catalog-open-5',
    'catalog-open-6',
  ] as const,
);

export type DemoPredictorActionId = (typeof demoPredictorActionIds)[number];

const {
  PredictorProvider: BasePredictorProvider,
  usePredictorValue,
  usePredictorAction,
} = createPredictorContext<DemoPredictorActionId>();

export const DemoPredictorProvider = ({ children }: PropsWithChildren) => {
  const predictor = usePredictor<DemoPredictorActionId>({
    strategy: 'hybrid',
  });

  return <BasePredictorProvider value={predictor}>{children}</BasePredictorProvider>;
};

export const useDemoPredictor = usePredictorValue;
export const useDemoPredictorAction = usePredictorAction;

