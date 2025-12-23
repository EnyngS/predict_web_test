import { EVENTS_MAX_BUFFER_MS, EVENTS_MAX_BUFFER_SIZE } from './constants';
import type { RawEvent } from './types';

type BehaviorTrackerOptions = {
  throttleMs: number;
};

export class BehaviorTracker {
  private events: RawEvent[] = [];

  private moveHandler?: (event: MouseEvent) => void;

  private clickHandler?: (event: MouseEvent) => void;

  private isTracking = false;

  private lastMoveTimestamp = 0;

  private readonly options: BehaviorTrackerOptions;

  constructor(options: BehaviorTrackerOptions) {
    this.options = options;
  }

  start() {
    if (this.isTracking) return;

    this.isTracking = true;
    this.moveHandler = (event: MouseEvent) => this.handleMouseMove(event);
    this.clickHandler = (event: MouseEvent) => this.handleClick(event);

    window.addEventListener('mousemove', this.moveHandler, { passive: true });
    window.addEventListener('click', this.clickHandler, { passive: true });
  }

  stop() {
    if (!this.isTracking) return;

    if (this.moveHandler) window.removeEventListener('mousemove', this.moveHandler);
    if (this.clickHandler) window.removeEventListener('click', this.clickHandler);

    this.isTracking = false;
  }

  getRecentEvents(windowMs: number, endTimeMs: number = performance.now()): RawEvent[] {
    const cutoff = endTimeMs - windowMs;
    // Walk from the end backwards to find the first event within the window to avoid full scan.
    let start = this.events.length;
    while (start > 0 && this.events[start - 1].t >= cutoff) {
      start -= 1;
    }
    if (start > 0) {
      this.events.splice(0, start);
    }
    if (!this.events.length) return [];
    if (this.events[this.events.length - 1].t <= endTimeMs) {
      return [...this.events];
    }
    let end = this.events.length;
    while (end > 0 && this.events[end - 1].t > endTimeMs) {
      end -= 1;
    }
    return this.events.slice(0, end);
  }

  clear() {
    this.events = [];
  }

  getStats(windowMs: number) {
    const recent = this.getRecentEvents(windowMs);
    const moves = recent.filter((event) => event.type === 'move').length;
    const movePerSec = windowMs > 0 ? (moves * 1000) / windowMs : 0;
    return {
      total: this.events.length,
      movePerSec,
    };
  }

  private handleMouseMove(event: MouseEvent) {
    const now = performance.now();
    if (now - this.lastMoveTimestamp < this.options.throttleMs) return;
    this.lastMoveTimestamp = now;
    this.pushEvent(event, 'move', now);
  }

  private handleClick(event: MouseEvent) {
    this.pushEvent(event, 'click', performance.now());
  }

  private pushEvent(event: MouseEvent, type: RawEvent['type'], timestamp: number) {
    const width = window.innerWidth || 1;
    const height = window.innerHeight || 1;
    const x = Math.min(Math.max(event.clientX / width, 0), 1);
    const y = Math.min(Math.max(event.clientY / height, 0), 1);

    this.events.push({
      t: timestamp,
      type,
      x,
      y,
      clientX: event.clientX,
      clientY: event.clientY,
    });

    const cutoff = timestamp - EVENTS_MAX_BUFFER_MS;
    while (this.events.length && this.events[0].t < cutoff) {
      this.events.shift();
    }
    if (this.events.length > EVENTS_MAX_BUFFER_SIZE) {
      this.events.splice(0, this.events.length - EVENTS_MAX_BUFFER_SIZE);
    }
  }
}
