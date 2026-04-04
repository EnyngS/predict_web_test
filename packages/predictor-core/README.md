# @diplom/predictor-core

Framework-agnostic core for user action prediction.

Use this package when you want the prediction logic without React bindings.

## Install

```bash
npm install @diplom/predictor-core
```

## Main Building Blocks

- `buildFeaturePack(events, layouts, candidateCount)` builds features from tracked pointer events.
- `HistoryPrior` stores click popularity and transitions.
- `resolvePredictorSnapshot(...)` combines mouse, history, or hybrid strategies into one prediction.
- `computeClickMetrics(clicks)` and `computeAlarmMetrics(outcomes)` calculate runtime metrics.
- `AlarmPolicy` tracks pre-click alarms and lead time.

## Minimal Example

```ts
import {
  HistoryPrior,
  buildFeaturePack,
  resolvePredictorSnapshot,
} from '@diplom/predictor-core';

const featurePack = buildFeaturePack(events, layouts, 10);

const prediction = resolvePredictorSnapshot({
  strategy: 'hybrid',
  featurePack,
  fallbackCandidateIds: layouts.map((item) => item.id),
  historyPrior,
  hybrid: {
    mouseWeight: 0.7,
    historyWeight: 0.3,
  },
});
```

## What Core Does

- extracts cursor-based features
- scores candidates from mouse position and movement
- stores and scores action history
- merges scores into one normalized prediction
- computes click and alarm metrics

`predictor-react` is the recommended package for application use. `predictor-core` is the low-level layer for custom integrations.
