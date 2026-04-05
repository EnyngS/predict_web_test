import { useEffect, useMemo } from 'react';

import {
  BehaviorTracker,
  EVENTS_MAX_BUFFER_MS,
  EVENTS_MAX_BUFFER_SIZE,
  createWindowEventAdapter,
  type EventSourceAdapter,
} from '@diplom/predictor-core';

type UseBehaviorTrackerOptions = {
  throttleMs: number;
  eventSource?: EventSourceAdapter;
  maxBufferMs?: number;
  maxBufferSize?: number;
};

export const useBehaviorTracker = ({
  throttleMs,
  eventSource,
  maxBufferMs = EVENTS_MAX_BUFFER_MS,
  maxBufferSize = EVENTS_MAX_BUFFER_SIZE,
}: UseBehaviorTrackerOptions) => {
  const defaultEventSource = useMemo(() => createWindowEventAdapter(), []);
  const resolvedEventSource = eventSource ?? defaultEventSource;

  const tracker = useMemo(
    () =>
      new BehaviorTracker({
        throttleMs,
        eventSource: resolvedEventSource,
        maxBufferMs,
        maxBufferSize,
      }),
    [eventSource, maxBufferMs, maxBufferSize, resolvedEventSource, throttleMs],
  );

  useEffect(() => () => tracker.destroy(), [tracker]);

  return useMemo(
    () => ({
      start: () => tracker.start(),
      stop: () => tracker.stop(),
      clear: () => tracker.clear(),
      getRecentEvents: (windowMs: number, endTimeMs?: number) =>
        tracker.getRecentEvents(windowMs, endTimeMs),
      getStats: (windowMs: number) => tracker.getStats(windowMs),
    }),
    [tracker],
  );
};
