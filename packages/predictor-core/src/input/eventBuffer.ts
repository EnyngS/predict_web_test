import type { RawEvent } from '../types';

type EventBufferOptions = {
  maxBufferMs: number;
  maxBufferSize: number;
};

export class EventBuffer {
  private events: RawEvent[] = [];

  constructor(private readonly options: EventBufferOptions) {}

  push(event: RawEvent): void {
    this.events.push(event);

    const cutoff = event.t - this.options.maxBufferMs;
    while (this.events.length && this.events[0].t < cutoff) {
      this.events.shift();
    }

    if (this.events.length > this.options.maxBufferSize) {
      this.events.splice(0, this.events.length - this.options.maxBufferSize);
    }
  }

  getRecentEvents(windowMs: number, endTimeMs: number): RawEvent[] {
    const cutoff = endTimeMs - windowMs;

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

  clear(): void {
    this.events = [];
  }

  get size(): number {
    return this.events.length;
  }
}