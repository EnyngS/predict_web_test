export { createBrowserStorage } from './adapters/browserStorage';
export {
  createWindowEventAdapter,
  type EventSourceAdapter,
  type EventSourceListeners,
  type PointerSourceEvent,
} from './adapters/windowEventAdapter';
export { definePredictorActionIds } from './actions/definePredictorActionIds';
export { createPredictorContext } from './context/createPredictorContext';
export { useBehaviorTracker } from './hooks/useBehaviorTracker';
export {
  usePredictor,
  type PredictorActionConfig,
  type PredictorActionsApi,
  type PredictorActionResult,
  type PredictorActionState,
  type PredictorActionsConfig,
  type PredictorHandle,
  type PredictorIntentContext,
  type UsePredictorOptions,
} from './hooks/usePredictor';
export { useTargetsLayout } from './hooks/useTargetsLayout';
export type {
  HybridStrategyOptions,
  HistoryModelKind,
  PredictionSnapshot,
  PredictorRuntimeMetrics,
  PredictorStrategy,
} from '@diplom/predictor-core';
