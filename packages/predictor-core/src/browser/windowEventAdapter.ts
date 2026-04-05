export type PointerSourceEvent = {
  clientX: number;
  clientY: number;
  timestamp?: number;
};

export type EventSourceListeners = {
  onMove: (event: PointerSourceEvent) => void;
  onClick: (event: PointerSourceEvent) => void;
};

export interface EventSourceAdapter {
  start(listeners: EventSourceListeners): () => void;
  getViewportSize(): { width: number; height: number };
  now(): number;
}

type WindowLike = {
  addEventListener?: (
    type: string,
    listener: (event: { clientX: number; clientY: number }) => void,
    options?: { passive?: boolean },
  ) => void;
  removeEventListener?: (
    type: string,
    listener: (event: { clientX: number; clientY: number }) => void,
  ) => void;
  innerWidth?: number;
  innerHeight?: number;
};

const getWindow = (): WindowLike | null => {
  const candidate = globalThis as { window?: WindowLike };
  return candidate.window ?? null;
};

const getNow = () => {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
};

export const createWindowEventAdapter = (): EventSourceAdapter => ({
  start(listeners) {
    const win = getWindow();
    if (!win?.addEventListener || !win?.removeEventListener) {
      return () => undefined;
    }

    const moveHandler = (event: { clientX: number; clientY: number }) => {
      listeners.onMove({
        clientX: event.clientX,
        clientY: event.clientY,
        timestamp: getNow(),
      });
    };

    const clickHandler = (event: { clientX: number; clientY: number }) => {
      listeners.onClick({
        clientX: event.clientX,
        clientY: event.clientY,
        timestamp: getNow(),
      });
    };

    win.addEventListener('mousemove', moveHandler, { passive: true });
    win.addEventListener('click', clickHandler, { passive: true });

    return () => {
      win.removeEventListener?.('mousemove', moveHandler);
      win.removeEventListener?.('click', clickHandler);
    };
  },

  getViewportSize() {
    const win = getWindow();
    if (!win) {
      return { width: 1, height: 1 };
    }

    return {
      width: win.innerWidth || 1,
      height: win.innerHeight || 1,
    };
  },

  now() {
    return getNow();
  },
});
