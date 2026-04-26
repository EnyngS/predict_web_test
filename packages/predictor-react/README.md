# @diplom/predictor-react

React hook for predictive UI.

Supported strategies:

- `mouse`: heuristic mode
- `history-neural`: neural click history only
- `hybrid-neural`: heuristic + neural history

## Install

```bash
npm install @diplom/predictor-react react react-dom
```

`@diplom/predictor-core` is installed automatically.

## Quick Start

```tsx
import { usePredictor } from '@diplom/predictor-react';

export function ProductActions() {
  const predictor = usePredictor({
    strategy: 'hybrid-neural',
    actions: {
      buy: {
        minConfidence: 0.75,
        onIntent: () => preloadCheckoutData(),
      },
    },
  });

  return (
    <div>
      <button
        ref={predictor.actions.ref('buy')}
        onClick={predictor.actions.commit('buy', () => openCheckout())}
      >
        Buy
      </button>

      <button
        ref={predictor.registerTargetRef('wishlist')}
        onClick={() => predictor.recordAction('wishlist')}
      >
        Add to wishlist
      </button>
    </div>
  );
}
```

## Main Options

```ts
usePredictor({
  strategy?: 'mouse' | 'history-neural' | 'hybrid-neural',
  autoStart?: boolean,
  candidateCount?: number,
  hybrid?: {
    mouseWeight?: number,
    historyWeight?: number,
  },
  history?: {
    storageKey?: string,
    storage?: KeyValueStorage,
    maxSequenceLength?: number,
    embeddingDim?: number,
    gruUnits?: number,
    learningRate?: number,
    trainingStepsPerClick?: number,
    warmupMinObservations?: number,
    hybridHistoryWeightMax?: number,
    maxTargetCount?: number,
  },
  behavior?: {
    throttleMs?: number,
    sampleWindowMs?: number,
    predictionIntervalMs?: number,
    clickPredictionLeadMs?: number,
    kinematicGate?: IntentGateConfig,
    eventSource?: EventSourceAdapter,
  },
})
```

## Main Output

- `prediction`: current prediction snapshot
- `metrics`: runtime metrics
- `registerTargetRef(targetId)`: bind a DOM node to a target id
- `recordAction(targetId)`: record a real click
- `actions.ref(targetId)`: shortcut ref helper
- `actions.commit(targetId, fn)`: record click first, then run app code
- `setStrategy(next)`: switch between `mouse`, `history-neural`, and `hybrid-neural`
- `resetHistory()`: clear persisted neural click history

## Prediction Snapshot

`prediction` contains:

- `predictedTargetId`
- `confidence`
- `candidateTargetIds`
- `rankedCandidates`
- `mouse`: heuristic-only result
- `history`: history-neural result
- `source`: `mouse`, `history-neural`, `hybrid-neural`, or `none`

## Recommended Usage

Use `actions[targetId].onIntent` for early side effects like prefetch or cache warmup.

Use `actions.commit(targetId, appAction)` for the real click path.

This keeps the pipeline clear:

1. predictor sees pointer movement
2. predictor updates the current prediction
3. predictor may fire `onIntent`
4. user clicks
5. predictor records the click and updates neural history

## Typed Actions

If you want typed ids across the tree, use `createPredictorContext(...)` and `definePredictorActionIds(...)`.
