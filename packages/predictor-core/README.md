# @diplom/predictor-core

Framework-agnostic core for predictive UI.

Use this package when you want the runtime pipeline without React bindings.

## Supported Strategies

- `mouse`: heuristic scoring from the current pointer position and recent movement
- `history-neural`: next-click scoring from the neural click history model
- `hybrid-neural`: blend of heuristic and neural history scores

## Main Pipeline

The code is now grouped by the real runtime flow:

1. `input/`: event source, event buffer, behavior tracker, target registry
2. `features/`: build feature pack and candidate list
3. `strategies/`: heuristic, history-neural, hybrid scoring
4. `runtime/predictionPipeline.ts`: resolve one prediction snapshot
5. `runtime/intentGate.ts`: optional kinematic gate for early intent
6. `runtime/alarmPolicy.ts`: alarm / early signal state
7. `runtime/predictorController.ts`: full runtime loop, click recording, async neural update
8. `storage/`: browser persistence
9. `metrics/`: click, alarm, and runtime metrics

## Minimal Example

```ts
import {
  TinySasRecHistoryModel,
  buildFeaturePack,
  runPredictionPipeline,
} from '@diplom/predictor-core';

const featurePack = buildFeaturePack(events, layouts, 6);
const historyNeural = new TinySasRecHistoryModel('predictor-history-neural');

const prediction = runPredictionPipeline({
  strategy: 'hybrid-neural',
  featurePack,
  fallbackCandidateIds: layouts.map((item) => item.id),
  historyNeural,
  hybrid: {
    mouseWeight: 0.7,
    historyWeight: 0.3,
  },
});
```

## Main Exports

- `buildFeaturePack(...)`
- `buildCandidateList(...)`
- `runPredictionPipeline(...)`
- `PredictorController`
- `TinySasRecHistoryModel`
- `evaluateIntentGate(...)`
- `AlarmPolicy`
- `computeClickMetrics(...)`
- `computeAlarmMetrics(...)`

`predictor-react` is the recommended package for app integration. `predictor-core` is the lower-level package for custom runtime control.
