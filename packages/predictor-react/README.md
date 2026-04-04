# @diplom/predictor-react

React hook for predicting the next user action from mouse movement, action history, or both.

## Install

```bash
npm install @diplom/predictor-react react react-dom
```

`@diplom/predictor-core` is installed automatically as a dependency.

## Quick Start

```tsx
import { usePredictor } from '@diplom/predictor-react';

export function ProductActions() {
  const predictor = usePredictor({
    strategy: 'hybrid',
    actions: {
      buy: {
        minConfidence: 0.75,
        onIntent: () => {
          // prefetch checkout route, preload data, warm cache
        },
      },
    },
  });

  return (
    <div>
      <button
        ref={predictor.actions.ref('buy')}
        onClick={predictor.actions.commit('buy', () => {
          // actual business action after real click
          // openCheckout();
        })}
      >
        Buy
      </button>

      <button
        ref={predictor.registerTargetRef('wishlist')}
        onClick={() => predictor.recordAction('wishlist')}
      >
        Add to wishlist
      </button>

      <button
        ref={predictor.registerTargetRef('share')}
        onClick={() => predictor.recordAction('share')}
      >
        Share
      </button>
    </div>
  );
}
```

## Hook API

### Input

```ts
usePredictor({
  strategy?: 'mouse' | 'history' | 'hybrid',
  autoStart?: boolean,
  candidateCount?: number,
  actions?: {
    [targetId: string]: {
      minConfidence?: number,
      onIntent?: (context) => void,
    }
  },
  hybrid?: {
    mouseWeight?: number,
    historyWeight?: number,
  },
  history?: {
    storageKey?: string,
    pageKey?: string,
    decay?: number,
    maxTargets?: number,
  },
  behavior?: {
    throttleMs?: number,
    sampleWindowMs?: number,
    predictionIntervalMs?: number,
    clickPredictionLeadMs?: number,
    eventSource?: EventSourceAdapter,
  },
  onPrediction?: (prediction) => void,
  onMetricsChange?: (metrics) => void,
})
```

### Output

- `registerTargetRef(targetId)` binds a DOM element as a candidate target.
- `recordAction(targetId)` records the chosen action and returns click/alarm outcomes.
- `actions.ref(targetId)` is a shortcut to bind refs through the action API.
- `actions.trigger(targetId)` records a real action manually.
- `actions.commit(targetId, fn)` wraps business logic so predictor tracking happens first and the app action runs right after.
- `actions.state(targetId)` returns `{ isPredicted, confidence }` for one target.
- `prediction` is the current prediction snapshot.
- `metrics` is the accumulated runtime metrics object.
- `strategy` is the current active strategy.
- `setStrategy(next)` switches between `mouse`, `history`, and `hybrid`.
- `start()` / `stop()` enable or pause tracking.
- `reset()` clears in-memory prediction and metrics state.
- `resetHistory()` clears persisted history prior.

## Prediction Snapshot

`prediction` contains:

- `predictedTargetId`: top predicted action.
- `confidence`: normalized score of the top action.
- `candidateTargetIds`: current candidate order.
- `rankedCandidates`: ranked list with total score plus `mouseScore` and `historyScore`.
- `mouse`: top prediction from mouse heuristic only.
- `history`: top prediction from history prior only.
- `source`: `mouse`, `history`, `hybrid`, or `none`.

## Metrics

`metrics` contains:

```ts
{
  ticks: number,
  click: {
    total: number,
    correct: number,
    accuracy: number,
  },
  alarm: {
    tp: number,
    fp: number,
    fn: number,
    precision: number,
    recall: number,
    avgLeadTimeMs: number | null,
  },
  history: {
    overrides: number,
    totalTicks: number,
    overrideRate: number,
  },
}
```

Interpretation:

- `click.accuracy`: how often the predicted action at click time matched the actual action.
- `alarm.precision`: among triggered alarms, how many were correct.
- `alarm.recall`: how many real positives were caught by alarms.
- `alarm.avgLeadTimeMs`: average time between alarm fire and actual click for true positives.
- `history.overrideRate`: how often hybrid mode replaced the mouse-only winner with history.

## Example: Send Metrics to Analytics

```tsx
import { useEffect } from 'react';
import { usePredictor } from '@diplom/predictor-react';

export function InstrumentedActions() {
  const predictor = usePredictor({ strategy: 'hybrid' });

  useEffect(() => {
    if (!predictor.metrics.click.total) return;

    void fetch('/api/predictor-metrics', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(predictor.metrics),
    });
  }, [predictor.metrics]);

  return (
    <button
      ref={predictor.registerTargetRef('checkout')}
      onClick={() => predictor.recordAction('checkout')}
    >
      Checkout
    </button>
  );
}
```

## When to Use Each Strategy

- `mouse`: best when current cursor intent matters more than prior behavior.
- `history`: best when users repeatedly choose the same targets or flows.
- `hybrid`: recommended default for product UI because it combines both signals.

## Recommended App Pattern

Use two separate concepts:

- `actions[targetId].onIntent`
  This is called automatically by the hook when the predictor is confident enough before the real click.
  Use it for prefetch, preload, cache warmup, analytics, or soft UI hints.
- `predictor.actions.commit(targetId, appAction)`
  This is the real user action path after the click.
  It records metrics/history and then runs your application code.

Example:

```tsx
const predictor = usePredictor({
  strategy: 'hybrid',
  actions: {
    checkout: {
      minConfidence: 0.8,
      onIntent: () => preloadCheckoutData(),
    },
  },
});

<button
  ref={predictor.actions.ref('checkout')}
  onClick={predictor.actions.commit('checkout', () => openCheckout())}
>
  Checkout
</button>
```

## Typed Actions Across the Tree

If you want action registration lower in the tree with autocomplete for action ids, use the typed context factory.

```tsx
import {
  createPredictorContext,
  definePredictorActionIds,
  usePredictor,
} from '@diplom/predictor-react';

const actionIds = definePredictorActionIds(['buy', 'wishlist', 'share'] as const);
type ShopAction = (typeof actionIds)[number];

const {
  PredictorProvider,
  usePredictorAction,
} = createPredictorContext<ShopAction>();

function ShopPredictorProvider({ children }: { children: React.ReactNode }) {
  const predictor = usePredictor<ShopAction>({
    strategy: 'hybrid',
  });

  return <PredictorProvider value={predictor}>{children}</PredictorProvider>;
}

function BuyButton() {
  const buy = usePredictorAction('buy', {
    minConfidence: 0.75,
    onIntent: () => preloadCheckoutData(),
  });

  return (
    <button
      ref={buy.ref}
      onClick={buy.commit(() => openCheckout())}
    >
      Buy
    </button>
  );
}
```

This gives:

- autocomplete for `'buy' | 'wishlist' | 'share'`
- local registration close to the component that owns the action
- no `useEffect` in app code
- no prop drilling of predictor internals
