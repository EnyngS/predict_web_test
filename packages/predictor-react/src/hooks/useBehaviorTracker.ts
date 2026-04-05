import { useMemo } from 'react';

import {
  EventBuffer,
  EVENTS_MAX_BUFFER_MS,
  EVENTS_MAX_BUFFER_SIZE,
  type RawEvent,
} from '@diplom/predictor-core';
import type {
  EventSourceAdapter,
  PointerSourceEvent,
} from '../adapters/windowEventAdapter';

type UseBehaviorTrackerOptions = {
  throttleMs: number;
  eventSource: EventSourceAdapter;
  maxBufferMs?: number;
  maxBufferSize?: number;
};

class BehaviorTracker {
  private readonly eventBuffer: EventBuffer;
  private stopTracking?: () => void;
  private isTracking = false;
  private lastMoveTimestamp = 0;

  constructor(private readonly options: Required<UseBehaviorTrackerOptions>) {
    this.eventBuffer = new EventBuffer({
      maxBufferMs: options.maxBufferMs,
      maxBufferSize: options.maxBufferSize,
    });
  }

  start() {
    if (this.isTracking) return;

    this.isTracking = true;
    this.stopTracking = this.options.eventSource.start({
      onMove: (event) => this.handleMove(event),
      onClick: (event) => this.handleClick(event),
    });
  }

  stop() {
    if (!this.isTracking) return;

    if (this.stopTracking) {
      this.stopTracking();
      this.stopTracking = undefined;
    }

    this.isTracking = false;
  }

  clear() {
    this.eventBuffer.clear();
  }

  getRecentEvents(
    windowMs: number,
    endTimeMs: number = this.options.eventSource.now(),
  ): RawEvent[] {
    return this.eventBuffer.getRecentEvents(windowMs, endTimeMs);
  }

  getStats(windowMs: number) {
    const recent = this.getRecentEvents(windowMs);
    const moves = recent.filter((event) => event.type === 'move').length;
    const movePerSec = windowMs > 0 ? (moves * 1000) / windowMs : 0;

    return {
      total: this.eventBuffer.size,
      movePerSec,
    };
  }

  private handleMove(event: PointerSourceEvent) {
    const now = event.timestamp ?? this.options.eventSource.now();
    if (now - this.lastMoveTimestamp < this.options.throttleMs) return;

    this.lastMoveTimestamp = now;
    this.pushEvent(event, 'move', now);
  }

  private handleClick(event: PointerSourceEvent) {
    const now = event.timestamp ?? this.options.eventSource.now();
    this.pushEvent(event, 'click', now);
  }

  private pushEvent(
    event: PointerSourceEvent,
    type: RawEvent['type'],
    timestamp: number,
  ) {
    const { width, height } = this.options.eventSource.getViewportSize();
    const safeWidth = width || 1;
    const safeHeight = height || 1;
    const x = Math.min(Math.max(event.clientX / safeWidth, 0), 1);
    const y = Math.min(Math.max(event.clientY / safeHeight, 0), 1);

    this.eventBuffer.push({
      t: timestamp,
      type,
      x,
      y,
      clientX: event.clientX,
      clientY: event.clientY,
    });
  }
}

export const useBehaviorTracker = ({
  throttleMs,
  eventSource,
  maxBufferMs = EVENTS_MAX_BUFFER_MS,
  maxBufferSize = EVENTS_MAX_BUFFER_SIZE,
}: UseBehaviorTrackerOptions) => {
  const tracker = useMemo(
    () =>
      new BehaviorTracker({
        throttleMs,
        eventSource,
        maxBufferMs,
        maxBufferSize,
      }),
    [eventSource, maxBufferMs, maxBufferSize, throttleMs],
  );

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
