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

const getNow = () => {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
};

export const createWindowEventAdapter = (): EventSourceAdapter => ({
  start(listeners) {
    if (typeof window === 'undefined') {
      return () => undefined;
    }

    const moveHandler = (event: MouseEvent) => {
      listeners.onMove({
        clientX: event.clientX,
        clientY: event.clientY,
        timestamp: getNow(),
      });
    };

    const clickHandler = (event: MouseEvent) => {
      listeners.onClick({
        clientX: event.clientX,
        clientY: event.clientY,
        timestamp: getNow(),
      });
    };

    window.addEventListener('mousemove', moveHandler, { passive: true });
    window.addEventListener('click', clickHandler, { passive: true });

    return () => {
      window.removeEventListener('mousemove', moveHandler);
      window.removeEventListener('click', clickHandler);
    };
  },

  getViewportSize() {
    if (typeof window === 'undefined') {
      return { width: 1, height: 1 };
    }
    return {
      width: window.innerWidth || 1,
      height: window.innerHeight || 1,
    };
  },

  now() {
    return getNow();
  },
});