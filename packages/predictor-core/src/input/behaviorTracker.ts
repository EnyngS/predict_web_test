import { EVENTS_MAX_BUFFER_MS, EVENTS_MAX_BUFFER_SIZE } from '../shared/constants';
import type { RawEvent } from '../types';
import { EventBuffer } from './eventBuffer';
import type { EventSourceAdapter, PointerSourceEvent } from './windowEventAdapter';

type BehaviorTrackerOptions = {
  throttleMs: number;
  eventSource: EventSourceAdapter;
  maxBufferMs?: number;
  maxBufferSize?: number;
};

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);

export class BehaviorTracker {
  private readonly eventBuffer: EventBuffer;
  private stopTracking?: () => void;
  private isTracking = false;
  private lastMoveTimestamp = 0;
  private readonly options: Required<BehaviorTrackerOptions>;

  constructor(options: BehaviorTrackerOptions) {
    this.options = {
      maxBufferMs: options.maxBufferMs ?? EVENTS_MAX_BUFFER_MS,
      maxBufferSize: options.maxBufferSize ?? EVENTS_MAX_BUFFER_SIZE,
      throttleMs: options.throttleMs,
      eventSource: options.eventSource,
    };
    this.eventBuffer = new EventBuffer({
      maxBufferMs: this.options.maxBufferMs,
      maxBufferSize: this.options.maxBufferSize,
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

    this.stopTracking?.();
    this.stopTracking = undefined;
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
    const recentEvents = this.getRecentEvents(windowMs);
    const moveCount = recentEvents.filter((event) => event.type === 'move').length;
    const movePerSec = windowMs > 0 ? (moveCount * 1000) / windowMs : 0;

    return {
      total: this.eventBuffer.size,
      movePerSec,
    };
  }

  destroy() {
    this.stop();
    this.clear();
  }

  private handleMove(event: PointerSourceEvent) {
    const timestamp = event.timestamp ?? this.options.eventSource.now();
    if (timestamp - this.lastMoveTimestamp < this.options.throttleMs) {
      return;
    }

    this.lastMoveTimestamp = timestamp;
    this.pushEvent(event, 'move', timestamp);
  }

  private handleClick(event: PointerSourceEvent) {
    const timestamp = event.timestamp ?? this.options.eventSource.now();
    this.pushEvent(event, 'click', timestamp);
  }

  private pushEvent(
    event: PointerSourceEvent,
    type: RawEvent['type'],
    timestamp: number,
  ) {
    const { width, height } = this.options.eventSource.getViewportSize();
    const safeWidth = width || 1;
    const safeHeight = height || 1;

    this.eventBuffer.push({
      t: timestamp,
      type,
      x: clamp01(event.clientX / safeWidth),
      y: clamp01(event.clientY / safeHeight),
      clientX: event.clientX,
      clientY: event.clientY,
    });
  }
}
