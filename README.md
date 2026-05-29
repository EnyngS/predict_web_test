# SmartFront Monorepo

Monorepo with a demo app and two local libraries:

- `@diplom/predictor-core`: pure TypeScript predictor logic (no React/DOM/browser APIs)
- `@diplom/predictor-react`: React wrappers/hooks over core
- `@diplom/demo`: current UI/demo stand

## Structure

```text
apps/
  demo/
packages/
  predictor-core/
  predictor-react/
```

## Install

```bash
npm install
```

## Run demo (with package watch builds)

```bash
npm run dev
```

## Build all

```bash
npm run build
```

## Library usage

Recommended package for app integration:

- `@diplom/predictor-react` for normal React apps
- `@diplom/predictor-core` only if you want to build your own integration layer

### `usePredictor` example

```tsx
import { usePredictor } from '@diplom/predictor-react';

export function PredictorClient() {
  const predictor = usePredictor({
    strategy: 'hybrid',
    actions: {
      buy: {
        minConfidence: 0.75,
        onIntent: () => {
          // prefetch route or data before the real click
        },
      },
    },
  });

  return (
    <>
      <button
        ref={predictor.actions.ref('buy')}
        onClick={predictor.actions.commit('buy', () => {
          // run real application action here
        })}
      >
        Buy
      </button>

      <pre>
        {JSON.stringify(
          {
            strategy: predictor.strategy,
            predictedTargetId: predictor.prediction.predictedTargetId,
            confidence: predictor.prediction.confidence,
            metrics: predictor.metrics,
          },
          null,
          2,
        )}
      </pre>
    </>
  );
}
```

Main hook surface:

- `registerTargetRef(targetId)` wires DOM targets into the predictor
- `recordAction(targetId)` records the chosen action and updates metrics/history
- `actions.ref(targetId)` binds a target into the predictor
- `actions.commit(targetId, fn)` records the actual action and then runs your app logic
- `actions.state(targetId)` returns `isPredicted/confidence` for one target
- `prediction` contains current prediction, ranked candidates, and per-strategy details
- `metrics` contains click accuracy, alarm precision/recall, and history override stats
- `strategy` / `setStrategy` switch between `'mouse'`, `'history'`, and `'hybrid'`

Recommended split:

- use `actions[targetId].onIntent` in hook options for "model is confident before click" side effects
- use `actions.commit(targetId, fn)` in UI event handlers for the real user action

## Typed Actions Lower In The Tree

If you do not want to pass action config directly into `usePredictor`, use a typed provider pattern:

```tsx
import {
  createPredictorContext,
  definePredictorActionIds,
  usePredictor,
} from '@diplom/predictor-react';

const actionIds = definePredictorActionIds(['buy', 'wishlist'] as const);
type ActionId = (typeof actionIds)[number];

const { PredictorProvider, usePredictorAction } =
  createPredictorContext<ActionId>();

function AppPredictorProvider({ children }: { children: React.ReactNode }) {
  const predictor = usePredictor<ActionId>({ strategy: 'hybrid' });
  return <PredictorProvider value={predictor}>{children}</PredictorProvider>;
}

function BuyButton() {
  const buy = usePredictorAction('buy', {
    minConfidence: 0.75,
    onIntent: () => preloadCheckout(),
  });

  return (
    <button ref={buy.ref} onClick={buy.commit(() => openCheckout())}>
      Buy
    </button>
  );
}
```

That gives autocomplete and type safety for action ids everywhere below the provider.

## How To Read Metrics

`predictor.metrics` contains:

```ts
{
  ticks: number,
  click: { total, correct, accuracy },
  alarm: { tp, fp, fn, precision, recall, avgLeadTimeMs },
  history: { overrides, totalTicks, overrideRate },
}
```

- `click.accuracy` answers: "How often did the predicted target match the actual click?"
- `alarm.precision` answers: "How many fired alarms were right?"
- `alarm.recall` answers: "How many real positives were caught?"
- `alarm.avgLeadTimeMs` answers: "How early before the click did we predict correctly?"
- `history.overrideRate` answers: "How often did hybrid mode choose history over mouse-only?"

You can read metrics directly from the hook state or stream them with `onMetricsChange`.

### Manual event adapter example

```ts
import type { EventSourceAdapter } from '@diplom/predictor-react';

export const customAdapter: EventSourceAdapter = {
  start(listeners) {
    const onMove = (event: MouseEvent) =>
      listeners.onMove({ clientX: event.clientX, clientY: event.clientY });
    const onClick = (event: MouseEvent) =>
      listeners.onClick({ clientX: event.clientX, clientY: event.clientY });

    window.addEventListener('mousemove', onMove);
    window.addEventListener('click', onClick);

    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('click', onClick);
    };
  },
  getViewportSize() {
    return { width: window.innerWidth || 1, height: window.innerHeight || 1 };
  },
  now() {
    return performance.now();
  },
};
```

## Pack and test install (`npm pack`)

Build first:

```bash
npm run build:libs
```

Pack each library:

```bash
npm run pack:core
npm run pack:react
```

Install `.tgz` files in another project:

```bash
npm i ../SmartFront/diplom-predictor-core-0.1.0.tgz
npm i ../SmartFront/diplom-predictor-react-0.1.0.tgz
```
# predict_web_test