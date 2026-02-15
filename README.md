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

### `usePredictor` example

```tsx
import { usePredictor, useTargetsLayout } from '@diplom/predictor-react';

export function PredictorClient() {
  const { getLayout, registerTargetRef } = useTargetsLayout();

  const predictor = usePredictor({
    candidateCount: 10,
    getLayout,
  });

  return (
    <button ref={registerTargetRef('A')} onClick={() => predictor.handleChoice('A')}>
      Click A
    </button>
  );
}
```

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